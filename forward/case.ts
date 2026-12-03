/**
 * 一个案（`case`）：案例说明和各步的结果，以及从它们算出来、排出来的东西（每一场的对话和模拟时间、给模型和人看的排版）。
 *
 * 一个案子放在一个目录里：
 *   notes.md                        案例说明（人写，或 new 由模型写）
 *   setting.json                    案子的设定：案情、人物、每一场的前情和梗概
 *   sessions/<场次>/story.json       每一场的情节（照梗概展开的回合）
 *   sessions/<场次>/dialogue.json    每一场的对话
 */
import { existsSync } from "node:fs";
import { basename, join, normalize } from "node:path";
import { loadJson, readText } from "./json-file.js";
import { loadProfile, roster, sessionCount, type Person, type Profile } from "./scene.js";
import { seeded, simulateTimes } from "./simulated-time.js";

export interface Turn { speaker: number; text: string }

export class Case {
  dir: string;
  notes: string;
  profile: Profile;
  /** 案子的设定（setting.json），还没写是 null。每一场的编号（id）是程序按先后编的，从 1 起 */
  setting: any;
  personas: Map<number, any>;
  people: Map<number, Person>;

  constructor(folder: string) {
    this.dir = folder;
    this.notes = readText(join(folder, "notes.md"));
    this.profile = loadProfile("mediation");
    this.setting = this.load("setting.json");
    this.setting?.sessions.forEach((s: any, i: number) => { s.id = i + 1; });
    this.personas = new Map((this.setting?.people ?? []).map((p: any) => [p.id, p]));
    this.people = new Map(roster(this.notes, this.profile).map((p: Person) => [p.id, p])); // 出场的人由案例说明给
  }

  load(name: string): any {
    const path = join(this.dir, name);
    return existsSync(path) ? loadJson(path) : null;
  }

  /** 这个案子有哪几场：还没有情节时照案例说明写的场数，没写就是一场。 */
  sessionIds(): number[] {
    if (this.setting) return this.setting.sessions.map((s: any) => s.id);
    return Array.from({ length: sessionCount(this.notes) ?? 1 }, (_, i) => i + 1);
  }

  /** 一场：哪一种、谁在、前情、梗概，写好了情节的再带上情节（story）。 */
  session(sessionId: number): any {
    const found = this.setting.sessions.find((s: any) => s.id === sessionId);
    if (found === undefined) throw new Error(`没有第 ${sessionId} 场`);
    const story = this.load(join("sessions", String(sessionId), "story.json"))?.story;
    return story === undefined ? found : { ...found, story };
  }

  person(personId: number): Person {
    const p = this.people.get(personId);
    if (p === undefined) throw new Error(`没有编号是 ${personId} 的人`);
    return p;
  }

  name(personId: number): string {
    return this.person(personId).name;
  }

  role(personId: number): string {
    return this.profile.roles[this.person(personId).role].label;
  }

  /** 出场的当事人：除了主持的人。 */
  parties(): number[] {
    return [...this.people].filter(([, p]) => !this.profile.roles[p.role].host).map(([i]) => i);
  }

  /** 一场的对话，还没写就是空的。 */
  turns(sessionId: number): Turn[] {
    return this.load(join("sessions", String(sessionId), "dialogue.json"))?.turns ?? [];
  }

  /** 这一场每一句的起止时间 [start, end]，秒，相对本场开始，按字数和语速模拟。 */
  turnTimes(sessionId: number): [number, number][] {
    return simulateTimes(this.turns(sessionId), `${basename(normalize(this.dir))}-${sessionId}`);
  }

  // ---- 给对话那一步的输入 ----

  /**
   * 这一种场谈几分钟、情节至少几个回合。谈多久不让模型填（多一个字段，setting 的输出结构就超了接口编结构的上限，2026-11-19），
   * 程序按案子名随机定：背靠背 15 到 30 分钟，面对面 45 到 80 分钟，取整到 5 分钟。同一个案子每次算出来一样。
   * 大约 2.5 分钟一个回合：对话照回合写，模型一个回合只写四五百字（2026-11-19 试的），回合少对话就短。
   */
  length(sessionType: string): [minutes: number, rounds: number] {
    const joint = sessionType === "joint", [low, high] = joint ? [45, 80] : [15, 30];
    const minutes = low + 5 * Math.floor(seeded(`${basename(normalize(this.dir))}-${joint ? "joint" : "caucus"}`)() * ((high - low) / 5 + 1));
    return [minutes, Math.max(joint ? 8 : 5, Math.ceil(minutes / 2.5))];
  }

  /** 一场情节的回合：情节一行一个回合；还没写情节的是空的 */
  static rounds(s: any): string[] {
    return (s.story ?? "").split("\n").map((r: string) => r.trim()).filter(Boolean);
  }

  /** 一场的情节，前面带上前情，没写前情的只有情节。 */
  static storyText(s: any): string {
    return (s.background ? `前情：${s.background}\n` : "") + Case.rounds(s).map((r, i) => `${i + 1}. ${r}`).join("\n");
  }

  /** 这是第几场、哪一种、一共几场。 */
  renderSessionLine(sessionId: number): string {
    const s = this.session(sessionId), count = this.setting.sessions.length;
    return `第 ${sessionId} 场，${this.profile.session_types[s.session_type]}，一共 ${count} 场` + (sessionId === count ? "，是最后一场。" : "。");
  }

  /** 人物名单：id、人名、角色。fields 是另外要带的几项，一项一行。 */
  renderPeople(ids: number[] | null = null, fields: string[] = []): string {
    const labels: Record<string, string> = { identity: "身份", address: "称呼", speaking_style: "说话方式", wants: "想要" };
    const lines: string[] = [];
    for (const p of this.people.values()) {
      if (ids !== null && !ids.includes(p.id)) continue;
      lines.push(`- ${p.id} ${p.name}（${this.role(p.id)}）`);
      const mine: any = { ...p, ...(this.personas.get(p.id) ?? {}) };
      for (const key of Object.keys(labels)) {
        if (fields.includes(key) && key in mine) lines.push(`  - ${labels[key]}：${mine[key]}`);
      }
    }
    return lines.join("\n") || "无";
  }

  /** 案情：来调解之前事情的经过（timeline），给写情节、写对话的 */
  renderTimeline(): string {
    return this.setting.timeline;
  }

  /** 前面几场各谈了什么：前情和情节，给写情节、写对话的接上前面的事 */
  renderEarlier(sessionId: number): string {
    return this.sessionIds().filter((id) => id < sessionId).map((id) => this.session(id))
      .map((s: any) => `第 ${s.id} 场，${this.profile.session_types[s.session_type]}\n${Case.storyText(s)}`).join("\n\n");
  }

  /** 各场的梗概：哪一种、谁在、前情、梗概，给写情节的看清整个案子怎么走 */
  renderOutlines(): string {
    return this.setting.sessions.map((s: any) => `第 ${s.id} 场，${this.profile.session_types[s.session_type]}，在场：`
      + `${s.present_people.map((i: number) => this.name(i)).join("、")}\n前情：${s.background}\n梗概：${s.outline}`).join("\n\n");
  }

  /** 整个案子排成给人看的文字：一场一段，这一场的情节、对话。 */
  renderCaseText(): string {
    const out: string[] = [];
    for (const s of this.setting.sessions.map((x: any) => this.session(x.id))) {
      out.push(`【第 ${s.id} 场】${this.profile.session_types[s.session_type]}，在场：${s.present_people.map((i: number) => this.name(i)).join("、")}`);
      out.push(`梗概：${s.outline}`);
      if (s.story) out.push(`情节（谈 ${this.length(s.session_type)[0]} 分钟）：\n${Case.storyText(s)}`);
      const turns = this.turns(s.id);
      if (turns.length) {
        out.push("对话：");
        turns.forEach((t, i) => out.push(`${i + 1}. ${this.name(t.speaker)}：${t.text}`));
      }
      out.push("");
    }
    return out.join("\n");
  }
}
