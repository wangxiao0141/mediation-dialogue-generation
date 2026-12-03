/**
 * 命令行各命令的实现（入口在 cli.ts）：caseStatus 看做到哪了，caseData 给页面的整个案子，recordView 给页面的一条调用记录，exportDialogue 导出对话，
 * preview 写出每一次调用要发给模型的内容。
 */
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { caseRecords, dialogueTurnCounts, getRecord } from "../common/records.js";
import type { CaseStatus, CaseView, RecordView, Run, SchemaNode, SegmentView } from "./api.js";
import { Case } from "./case.js";
import { writeJson } from "./json-file.js";
import { notesSystemPrompt } from "./notes.js";
import { loadProfile, Stop } from "./scene.js";
import { callName, calls, hasOutput, segments, STEPS, systemPrompt, userMessage } from "./steps.js";
import { charCount } from "./util.js";

export type { CaseStatus } from "./api.js";

export function caseStatus(folder: string): CaseStatus {
  const base = { case: basename(resolve(folder)), folder, done: 0, total: 0, next: null, sessions: [] };
  if (!existsSync(join(folder, "notes.md"))) return { ...base, state: "no-notes" };
  let kase: Case;
  try {
    kase = new Case(folder);
  } catch (error) {
    if (!(error instanceof Stop)) throw error;
    return { ...base, state: "bad-notes", error: error.message };
  }
  const order = calls(kase);
  let done = 0, next: string | null = null;
  for (const [step, sid] of order) {
    if (!hasOutput(kase, step, sid)) { next = callName(step, sid); break; }
    done++;
  }
  const sessions = (kase.setting?.sessions ?? []).filter((s: any) => kase.turns(s.id).length).map((s: any) => {
    const turns = kase.turns(s.id);
    return { id: s.id, type: kase.profile.session_types[s.session_type], turns: turns.length, chars: turns.reduce((n, t) => n + charCount(t.text), 0) };
  });
  return { ...base, state: next === null ? "done" : "running", done, total: order.length, next, sessions };
}

/** 一个案子的状态排成一行（案例说明读不懂的再跟一行） */
export function renderStatus(s: CaseStatus): string[] {
  const label = { "no-notes": "没有案例说明", "bad-notes": "案例说明读不懂", running: "没做完", done: "做完了" }[s.state];
  const progress = s.total ? ` ${s.done}/${s.total}` : "";
  const next = s.next ? `，下一步 ${s.next}` : "";
  const talk = s.sessions.length ? `，对话 ${s.sessions.map((x) => `第${x.id}场 ${x.turns} 句`).join("、")}` : "";
  return [`${s.case}：${label}${progress}${next}${talk}`, ...(s.error ? [`  - ${s.error}`] : [])];
}

/** 一个目录下的案子：有 notes.md 的子目录 */
export function listCases(root: string): string[] {
  if (!existsSync(root)) return [];
  return readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(join(root, d.name, "notes.md")))
    .map((d) => join(root, d.name)).sort();
}

/**
 * 给页面看的整个案子：案例说明、设定、每一场的情节和对话（带模拟时间），和各步跑过的调用（点开看提示词用）。还没做的部分是 null 或空的。
 * 对话是分段写的：每一段写的是哪几个回合照 segments 算，写出来的是哪几句照现在的结果用的那几次调用各交回几句算；
 * 句数加起来和这一场的对话对不上（没有调用记录、手改过）就不知道哪几句是哪一段的，turns 是 null。
 */
export function caseData(folder: string): CaseView {
  const kase = new Case(folder), status = caseStatus(folder);
  const records = caseCalls(folder).records, counts = dialogueTurnCounts(status.case);
  const runs = (step: string, sid: number, segment: number | null): Run[] => records
    .filter((r) => r.step === step && Number(r.session ?? 0) === sid && (segment === null || r.segment === segment))
    .sort((a, b) => b.time.localeCompare(a.time))
    .map((r) => ({ id: r.id, time: r.time, seconds: r.seconds, current: r.current, prompt_changed: r.prompt_changed }));
  return {
    status,
    notes: kase.notes,
    notes_runs: runs("notes", 0, null),
    people: [...kase.people.values()].map((p) => ({
      id: p.id, name: p.name, role: kase.profile.roles[p.role].label, identity: p.identity ?? "",
      host: !!kase.profile.roles[p.role].host, ...(kase.personas.get(p.id) ? { speaking_style: kase.personas.get(p.id).speaking_style, wants: kase.personas.get(p.id).wants, address: kase.personas.get(p.id).address } : {}),
    })),
    timeline: kase.setting ? kase.setting.timeline.split("\n").filter(Boolean) : null,
    setting_runs: runs("setting", 0, null),
    sessions: (kase.setting?.sessions ?? []).map((x: any) => kase.session(x.id)).map((s: any) => {
      const turns = kase.turns(s.id), times = turns.length ? kase.turnTimes(s.id) : [];
      const parts: SegmentView[] = (s.story ? segments(kase, s.id) : []).map((p, i) => ({ n: i + 1, rounds: [p.from, p.to], turns: null, runs: runs("dialogue", s.id, i + 1) }));
      const wrote = parts.map((p) => counts.get(p.runs.find((r) => r.current)?.id ?? "") ?? null);
      if (turns.length && wrote.every((n) => n !== null) && wrote.reduce((sum, n) => sum! + n!, 0) === turns.length) {
        let from = 1;
        for (const [i, p] of parts.entries()) { p.turns = [from, from + wrote[i]! - 1]; from += wrote[i]!; }
      }
      return {
        id: s.id, type: kase.profile.session_types[s.session_type], present: s.present_people, background: s.background ?? "", outline: s.outline ?? "", minutes: kase.length(s.session_type)[0],
        story: Case.rounds(s), story_runs: runs("story", s.id, null),
        chars: charCount(turns.map((t) => t.text).join("")),
        turns: turns.map((t, i) => ({ speaker: t.speaker, text: t.text, start: times[i][0], end: times[i][1] })),
        segments: parts,
      };
    }),
  };
}

/** 一条调用记录给页面看的样子：用户消息按【小节】切开，用量摊平。id 写前几位就行；没有这条返回 null */
export function recordView(id: string): RecordView | null {
  const record = getRecord(id);
  if (!record) return null;
  const call = record.calls.at(-1); // 以前带着检查的问题重做过的旧记录有几次，看最后一次
  const parts = (call?.user ?? "").split(/^【([^】]+)】\n/m), user: RecordView["user"] = [];
  if (parts[0].trim()) user.push({ title: "", body: parts[0].trim() });
  for (let i = 1; i + 1 < parts.length; i += 2) user.push({ title: parts[i], body: parts[i + 1].trim() });
  return {
    id: record.id, step: record.step, case: record.case, session: record.session, model: record.model, effort: record.effort, time: record.time, commit: record.commit,
    system: record.system, schema: (record.schema ?? null) as SchemaNode | null, user,
    output: call?.output ?? null, seconds: call?.seconds ?? null,
    input_tokens: call?.usage?.input ?? null, output_tokens: call?.usage?.output ?? null, thinking_tokens: call?.thinking_tokens ?? null,
    thinking_text: call?.thinking_text ?? null, cost: call?.cost ?? null,
  };
}

/**
 * 这个案子每一次调用的简况（不带用户消息和输出），按流程的先后排。caseData 拿它排出各步跑过的调用。
 * - name：去掉序号的调用名，如 dialogue-第1场-第2段，同一个名字重跑过就有好几条；
 * - current：现在案子里的结果是不是这一条做出来的。结果文件得还在（作废挪走了就不算）；同名的只有最新的一条算；
 *   上游（案子级的步骤，同一场前面的步骤和段）在它之后又跑过的也不算，比如设定重做了，旧设定上写的对话都不算；
 * - prompt_changed：这一次的系统提示词和现在 prompts/steps/ 填出来的不一样，就是后来改过。这一步现在没有了是 null。
 */
export function caseCalls(folder: string) {
  const order = ["notes", ...STEPS], profile = loadProfile("mediation"), prompts = new Map<string, string>();
  const promptOf = (step: string) => {
    if (!prompts.has(step)) prompts.set(step, step === "notes" ? notesSystemPrompt(profile) : systemPrompt(step, profile));
    return prompts.get(step)!;
  };
  const rows = caseRecords(basename(resolve(folder))).map(({ system, schema, ...r }) => ({
    ...r, name: (r.call ?? r.step).replace(/^\d+-/, ""), segment: Number((r.call ?? "").match(/第(\d+)段$/)?.[1] ?? 0),
    prompt_changed: order.includes(r.step) ? system !== promptOf(r.step) : null, current: false,
  }));
  const rank = (r: (typeof rows)[number]) => [order.indexOf(r.step) < 0 ? order.length : order.indexOf(r.step), Number(r.session ?? 0), r.segment];
  const byOrder = (a: (typeof rows)[number], b: (typeof rows)[number]) => {
    const [x, y] = [rank(a), rank(b)];
    return x[0] - y[0] || x[1] - y[1] || x[2] - y[2] || a.time.localeCompare(b.time);
  };
  let kase: Case | null = null;
  try {
    kase = new Case(folder);
  } catch { /* 案例说明读不懂，除了 notes 都不算现在的 */ }
  const saved = (step: string, session: string | null) =>
    step === "notes" ? existsSync(join(folder, "notes.md")) : !!kase && hasOutput(kase, step, session ? Number(session) : null);
  const latest = new Map(rows.map((r) => [r.name, r])); // 按时间先后读的，留下的是最新的
  let caseFloor = "", caseGone = false;
  const sessionFloor = new Map<string, string>(), sessionGone = new Set<string>();
  for (const r of [...latest.values()].sort(byOrder)) {
    if (!order.includes(r.step) || caseGone || (r.session && sessionGone.has(r.session))) continue;
    const floor = r.session ? [caseFloor, sessionFloor.get(r.session) ?? ""].sort().at(-1)! : caseFloor;
    if (r.time < floor) continue;
    // 结果作废挪走了，它和下游都不算。一场分几段写的对话几段都写完才存文件，正在写的段不看文件
    if (!r.segment && !saved(r.step, r.session)) {
      if (r.session) sessionGone.add(r.session);
      else caseGone = true;
      continue;
    }
    r.current = true;
    if (r.session) sessionFloor.set(r.session, r.time);
    else caseFloor = r.time;
  }
  return { steps: order, records: rows.sort(byOrder) };
}

/**
 * 导出一个案子的对话，和线上真实进来的数据一个样：每句只有 id、speaker、start、end、text，时间是模拟的（秒，相对本场开始）。
 * 写到 out（默认案子目录下的 dialogue.json），返回写到的路径。还有哪一场没写好对话就停下。
 */
export function exportDialogue(folder: string, out?: string): string {
  const kase = new Case(folder);
  if (!kase.setting) throw new Stop(`${folder}：还没有设定，没有对话可导`);
  const missing = kase.sessionIds().filter((sid) => !kase.turns(sid).length);
  if (missing.length) throw new Stop(`${folder}：第 ${missing.join("、")} 场还没写好对话`);
  const data = {
    case: basename(resolve(folder)),
    people: [...kase.people.values()].map((p) => ({ id: p.id, name: p.name, role: kase.profile.roles[p.role].label })),
    sessions: kase.setting.sessions.map((s: any) => {
      const times = kase.turnTimes(s.id);
      return {
        id: s.id, type: kase.profile.session_types[s.session_type], present_people: s.present_people,
        turns: kase.turns(s.id).map((t, i) => ({ id: i + 1, speaker: t.speaker, start: times[i][0], end: times[i][1], text: t.text })),
      };
    }),
  };
  const path = out ?? join(folder, "dialogue.json");
  writeJson(path, data);
  return path;
}

/** 每一次调用要发给模型的内容写到 out 下面，返回要打印的几行 */
export function preview(folder: string, out: string): string[] {
  const kase = new Case(folder), printed: string[] = [];
  mkdirSync(out, { recursive: true });
  calls(kase).forEach(([step, sid], i) => {
    const name = `${String(i + 1).padStart(2, "0")}-${callName(step, sid)}.md`;
    let user: string;
    try {
      user = userMessage(kase, step, sid);
    } catch {
      user = "〔要用到前面步骤的结果，这个案子现在还没有〕";
    }
    const system = systemPrompt(step, kase.profile);
    writeFileSync(join(out, name), `════════ 系统提示词 ════════\n\n${system}\n\n════════ 用户消息 ════════\n\n${user}\n`, "utf8");
    printed.push(`${name}：系统提示词 ${charCount(system)} 字，用户消息 ${charCount(user)} 字`);
  });
  return printed;
}
