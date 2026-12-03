/**
 * 生成一个案子：按 calls 的顺序一步一步调模型，把结果写到案子目录。做完的步骤会跳过，所以断了再跑一次就接着做。
 * 一次调用记一条调用记录。程序不查内容：结果有毛病就改提示词，再用 --from 重做。
 * 模型、存记录的地方都由调用的人传进来，测试时换成假的。
 */
import { existsSync, mkdirSync, renameSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import type { Effort, Model, Reply } from "../common/model.js";
import { StepRecord, type RecordStore, type Settings } from "./call-record.js";
import { Case } from "./case.js";
import { Stop } from "./scene.js";
import { callName, calls, hasOutput, outputFile, outputSchema, scopeOf, segmentMessage, segments, speakerIds, systemPrompt, userMessage, writeOutput } from "./steps.js";

export interface RunOptions {
  settings: Settings;       // 记进调用记录的模型名、思考等级、思考开没开（命令行上怎么写的就怎么记）
  modelName: string;        // 真正调用时用的模型名（短名已经换成完整的）
  redoFrom?: string;        // 步骤[:场次]，从这一步起重做
  model: Model;
  store: RecordStore;
  print?: (line: string) => void;
}

/** 模型回复的文字：用输出结构时是结构化的结果排成的 JSON */
function replyText(reply: Reply): string {
  return typeof reply.output === "string" ? reply.output : JSON.stringify(reply.output);
}

function parseJson(text: string): unknown {
  const fenced = text.trim().match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  return JSON.parse(fenced ? fenced[1] : text);
}

/** 一次要做的调用：调用记录里的名字和发给模型的三样 */
export interface Job {
  step: string; sid: number | null;
  name: string;              // 调用记录里的 call
  system: string; user: string; schema: object;
}

// 交回的东西不合结构、没写完、不是 JSON，这一次的结果用不了；网络、限流这类照旧抛出去
const UNUSABLE = /^(输出不合结构|模型没有正常交回|输出不是 JSON)/;

/** 调一次模型，记一条调用记录。返回交回的 JSON；用不了的返回 null，原因打印出来。 */
export async function callModel(job: Job, folder: string, options: RunOptions): Promise<unknown> {
  const { settings, modelName } = options, print = options.print ?? console.log;
  const record = new StepRecord(options.store, folder, job.step, job.sid, job.name, job.system, settings, job.schema, print);
  const started = Date.now(), done = record.call(job.user);
  const took = () => `${Math.round((Date.now() - started) / 1000)} 秒`;
  let reply: Reply;
  try {
    reply = await options.model(job.user, job.system, job.schema, { model: modelName, effort: settings.effort as Effort, thinking: settings.thinking !== "off" });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!UNUSABLE.test(message)) throw error;
    done({ output: null, usage: {}, model: modelName, cost: null }, null);
    record.finish();
    print(`${job.name}：${message}，${took()}`);
    return null;
  }
  let output: unknown = null;
  try {
    output = parseJson(replyText(reply));
  } catch (error) {
    print(`${job.name}：输出不是合法的 JSON：${(error as Error).message}`);
  }
  done(reply, output ?? replyText(reply));
  record.finish();
  const u = reply.usage, cost = reply.cost == null ? "" : `，$${reply.cost.toFixed(3)}`;
  if (output !== null) print(`${job.name}：输入 ${u.input_tokens ?? "?"}、输出 ${u.output_tokens ?? "?"}、思考 ${u.thinking_tokens ?? "?"} token${cost}，${took()}`);
  return output;
}

/** 这几次调用的结果作废，挪到案子目录的 _作废/<时间>/，不直接删。 */
function discard(kase: Case, redo: [string, number | null][], print: (line: string) => void) {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);
  const trash = join(kase.dir, "_作废", stamp);
  const paths = redo.map(([step, sid]) => outputFile(kase, step, sid));
  if (redo.some(([step]) => scopeOf(step) === "case")) paths.unshift(join(kase.dir, "sessions")); // 设定要重做，各场的对话全部作废
  for (const path of [...new Set(paths)]) {
    if (!existsSync(path)) continue;
    const target = join(trash, relative(kase.dir, path));
    mkdirSync(dirname(target), { recursive: true });
    renameSync(path, target);
    print(`作废：${relative(kase.dir, path)}`);
  }
}

function stopped(name: string, print: (line: string) => void): false {
  print(`${name}：交回的结果用不了，停在这一步；再跑一次会重新调`);
  return false;
}

/** 生成一个案子，做完返回 true，停在某一步返回 false。 */
export async function runCase(folder: string, options: RunOptions): Promise<boolean> {
  const print = options.print ?? console.log;
  if (!existsSync(join(folder, "notes.md"))) throw new Stop(`${folder} 里没有 notes.md（案例说明）：先用 new 写出来（做法见 docs/preparing-cases.md）`);
  if (options.redoFrom) {
    const kase = new Case(folder), order = calls(kase);
    // 设定重做，情节和对话全部跟着重做；给了场次就只重做那一场的这一步和它后面的步骤（情节重做，这一场的对话跟着重做）
    const [step, where] = options.redoFrom.split(":");
    const at = order.findIndex(([s, sid]) => s === step && (where === undefined || where === String(sid)));
    if (at < 0) throw new Stop(`--from ${options.redoFrom} 不在这个案子的调用里：` + order.map(([s, i]) => s + (i ? `:${i}` : "")).join("、"));
    discard(kase, where === undefined ? order.slice(at) : order.slice(at).filter(([, sid]) => String(sid) === where), print);
  }
  for (let number = 0; ; number++) {
    const kase = new Case(folder); // 每一步都重新读，上一步刚写的结果才看得到
    const order = calls(kase);
    if (number === order.length) {
      print(`做完了。排成文字看：npm run gen -- show ${folder}`);
      return true;
    }
    const [step, sid] = order[number];
    const name = `${String(number + 1).padStart(2, "0")}-${callName(step, sid)}`;
    if (hasOutput(kase, step, sid)) continue;
    const system = systemPrompt(step, kase.profile), schema = outputSchema(step, kase.profile, kase, sid);
    if (step === "dialogue") {
      // 一场分几段写，一段一次调用，接着前面写好的往下写；几段都写完了才存
      const parts = segments(kase, sid!), turns: any[] = [];
      for (const i of parts.keys()) {
        const output = await callModel({ step, sid, name: `${name}-第${i + 1}段`, system, user: segmentMessage(kase, sid!, parts, i, turns), schema }, folder, options);
        if (output === null) return stopped(name, print);
        turns.push(...speakerIds(kase, sid!, (output as any).turns));
      }
      writeOutput(kase, step, sid, { turns });
    } else {
      const output = await callModel({ step, sid, name, system, user: userMessage(kase, step, sid), schema }, folder, options);
      if (output === null) return stopped(name, print);
      writeOutput(kase, step, sid, output);
    }
  }
}

/** 一个案子跑完的样子：做完了、停在某一步，或者出了错（接口一直失败这类） */
export interface CaseOutcome { folder: string; ok: boolean; error?: string; seconds: number }

/** 最多 jobs 个一起做 */
export async function pool<T>(items: T[], jobs: number, work: (item: T) => Promise<void>) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.max(1, Math.min(jobs, items.length)) }, async () => {
    while (next < items.length) await work(items[next++]);
  }));
}

/** 同时跑几个案子，最多 jobs 个一起跑，一个出错不影响别的。不止一个案子时，打印的行前面带上案子的名字。 */
export async function runCases(folders: string[], options: RunOptions, jobs: number): Promise<CaseOutcome[]> {
  const print = options.print ?? console.log;
  const outcomes = new Map<string, CaseOutcome>();
  await pool(folders, jobs, async (folder) => {
    const tag = basename(resolve(folder)), started = Date.now();
    const say = folders.length > 1 ? (line: string) => print(`[${tag}] ${line}`) : print;
    const outcome: CaseOutcome = { folder, ok: false, seconds: 0 };
    try {
      outcome.ok = await runCase(folder, { ...options, print: say });
    } catch (error) {
      outcome.error = error instanceof Error ? error.message : String(error);
      say(`出错，停下：${outcome.error}`);
    }
    outcome.seconds = Math.round((Date.now() - started) / 1000);
    outcomes.set(folder, outcome);
  });
  return folders.map((f) => outcomes.get(f)!);
}
