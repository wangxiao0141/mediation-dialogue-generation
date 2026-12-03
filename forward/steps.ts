/**
 * 生成的步骤表：每一步给模型什么（用户消息的几个小节）、输出结构怎么按这个案子收紧、结果存在哪几个文件。
 * 现在有三步：案子的设定（setting，一案一次）、每场的情节（story，一场一次）和每场的对话（dialogue，一场分几段，一段一次）；写出案例说明在 notes.ts，不在这里。
 *
 * 系统提示词是 prompts/steps/<步骤>.md 填上场景配置和示例，输出结构是 prompts/steps/<步骤>.schema.json。
 * 每一步的小节就是它的上下文边界，一项信息只给用得上它的那一步（见 docs/layers.md）。
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { Case, type Turn } from "./case.js";
import { loadJson, pretty, readText, writeJson } from "./json-file.js";
import { notesSections, PROMPTS, ROOT, sessionCount, type Profile } from "./scene.js";

export type Sections = [string, string][];

interface Step {
  /** 一案一次，还是一场一次 */
  scope: "case" | "session";
  /** 用户消息的几个小节 */
  inputs(kase: Case, sid: number | null): Sections;
  /** 按场景配置和这个案子收紧输出结构（直接改传进来的那份） */
  tighten(schema: any, profile: Profile, kase: Case | null, sid: number | null): void;
}

// 对话多长跟着剧本走：要求里写一个回合 CHARS_PER_ROUND 字上下、不少于 MIN_SHARE。
// 原来按“谈多久 × 一分钟 220 字”定字数，可一个回合只有一两句的事，haiku 只能靠盘问、复述、整段重抄来凑（2026-11-19），
// 所以字数改成按回合给，给它写得出实在内容的量。
const CHARS_PER_ROUND = 400, MIN_SHARE = 0.7;

// 一场太长，一次调用写不完：haiku 一次只写一两千字，回合给得越多每个回合写得越薄（2026-11-19 试的），
// 所以按回合切成几段，一段 ROUNDS_PER_SEGMENT 个回合上下，一段一次调用，接着前面写好的往下写。
// 每一段只看得到它自己的那几个回合：看得到后面的回合和结果，haiku 会一口气谈到底，下一段再重演一遍（2026-11-19）。
// 要求里同时写字数和句数（一句平均 CHARS_PER_TURN 字），模型数句子比数字准。
const ROUNDS_PER_SEGMENT = 3, CHARS_PER_TURN = 20;

/** 对话的一段：写第几到第几个回合（从 1 起，含两头），要多少字 */
export interface Segment { from: number; to: number; chars: number }

/** 这一场的对话分几段写 */
export function segments(kase: Case, sid: number): Segment[] {
  const rounds = Case.rounds(kase.session(sid)).length, count = Math.max(1, Math.ceil(rounds / ROUNDS_PER_SEGMENT)), out: Segment[] = [];
  // 回合匀到各段，前面的段多分一个
  for (let i = 0, from = 1; i < count; i++) {
    const to = from + Math.floor(rounds / count) + (i < rounds % count ? 1 : 0) - 1;
    out.push({ from, to, chars: (to - from + 1) * CHARS_PER_ROUND });
    from = to + 1;
  }
  return out;
}

/** 写某一段时的用户消息：这一场、在场的人、案情、前面几场、这一场的前情、前面已经写好的对话、这一段的回合，和这一段的要求 */
export function segmentMessage(kase: Case, sid: number, all: Segment[], index: number, before: { speaker: number; text: string }[]): string {
  return renderSections(segmentSections(kase, sid, all, index, before));
}

function segmentSections(kase: Case, sid: number, all: Segment[], index: number, before: { speaker: number; text: string }[]): Sections {
  const seg = all[index], last = index === all.length - 1, s = kase.session(sid);
  const rounds = Case.rounds(s).slice(seg.from - 1, seg.to).map((r, i) => `${seg.from + i}. ${r}`).join("\n");
  const what = [
    `这一场分 ${all.length} 段写，现在写第 ${index + 1} 段，只写上面这 ${seg.to - seg.from + 1} 个回合：${Math.round(seg.chars / CHARS_PER_TURN)} 句上下、${seg.chars} 字上下，不少于 ${Math.round(seg.chars * MIN_SHARE)} 字。`,
    "字数靠把这几个回合谈实：说清具体的事（哪天、在哪、谁在场、怎么说的、手里有什么），各人顺着自己的脾气和心思接话、顶嘴、讨价还价。谈过的事不再翻来覆去地谈。",
    `从第 ${seg.from} 个回合的头一句写起，回合里写到的话都要有人当场说出来，不跳过谁的话直接写别人的反应。`,
    index ? "接着前面的最后一句往下说，不再打招呼；前面已经说过的话不再说一遍，前面没说过的话不要说成“刚才您说过”。" : "这是这一场的开头。",
    last ? "这是最后一段，把这一场收住。" : "这一场还没完，这几个回合谈完就停，不要收尾、不要告别，也不要替后面的事下结论。",
  ].join("\n");
  const earlier = kase.renderEarlier(sid);
  return [["这一场", kase.renderSessionLine(sid)],
    ["在场的人", kase.renderPeople(s.present_people, ["identity", "address", "speaking_style", "wants"])],
    ["案情", kase.renderTimeline()],
    ...(earlier ? [["前面几场", earlier] as [string, string]] : []),
    ["这一场的前情", s.background],
    ...(before.length ? [["前面已经写好的对话", before.map((t) => `${kase.name(t.speaker)}：${t.text}`).join("\n")] as [string, string]] : []),
    ["这一段要谈的回合", rounds], ["这一段", what]];
}

/** 写设定的要求：谈几场，整个案子要编厚 */
function settingRules(kase: Case): string {
  const count = sessionCount(kase.notes);
  return [
    count ? `谈 ${count} 场，照案例说明的安排。` : "",
    "发挥想象力，把这件事想成真的：每个人手里有什么、心里怕什么、哪句话会让他炸，谈的时候冒出什么之前没说的事，钱和条件一步一步怎么磨出来。每一场至少有一处波折。",
  ].filter(Boolean).join("\n");
}

/** 写一场情节的要求：这一场谈多久、至少几个回合（Case.length 算） */
function storyRules(kase: Case, sid: number): string {
  const [minutes, rounds] = kase.length(kase.session(sid).session_type);
  return `这一场谈 ${minutes} 分钟左右，情节至少 ${rounds} 个回合。回合要细，一个回合是两三分钟里谈的一件小事：一次翻证据、一次顶回去、一次还价、一次吵起来再劝住。`;
}

const TABLE: Record<string, Step> = {
  // 案子的设定：案情、人物、每一场的前情和梗概，一次写完。整个案子怎么走、每一场谈定哪些数，在这一步定
  "setting": {
    scope: "case",
    inputs: (kase) => [...notesSections(kase.notes), ["要求", settingRules(kase)]],
    tighten(schema, profile, kase) {
      const props = schema.properties, session = props.sessions.items.properties;
      session.session_type.enum = Object.keys(profile.session_types);
      if (!kase) return;
      // 人物设定和出场的人一一对应
      const everyone = [...kase.people.keys()];
      props.people.items.properties.id.enum = everyone;
      Object.assign(props.people, { minItems: everyone.length, maxItems: everyone.length });
      session.present_people.items.enum = everyone;
      const count = sessionCount(kase.notes);
      if (count) Object.assign(props.sessions, { minItems: count, maxItems: count }); // 谈几场是案例说明定的
    },
  },
  // 每场的情节：照这一场的梗概展开成回合。看得到各场的梗概（知道前后怎么接）和前面几场写好的情节，一场一次，按场次先后写
  "story": {
    scope: "session",
    inputs: (kase, sid) => {
      const earlier = kase.renderEarlier(sid!);
      return [["这一场", kase.renderSessionLine(sid!)],
        ["在场的人", kase.renderPeople(kase.session(sid!).present_people, ["identity", "address", "speaking_style", "wants"])],
        ["案情", kase.renderTimeline()], ["各场的梗概", kase.renderOutlines()],
        ...(earlier ? [["前面几场的情节", earlier] as [string, string]] : []),
        ["要求", storyRules(kase, sid!)]];
    },
    tighten() {},
  },
  // 每场的对话：一场按回合分几段写，一段一次调用（run.ts），每段的输入是 segmentMessage；这里的 inputs 是第 1 段的，给 preview 看
  "dialogue": {
    scope: "session",
    inputs: (kase, sid) => segmentSections(kase, sid!, segments(kase, sid!), 0, []),
    tighten(schema, _profile, kase, sid) { // 说话人只能是这一场在场的人的名字
      if (kase && sid) schema.properties.turns.items.properties.speaker.enum = kase.session(sid).present_people.map((id: number) => kase.name(id));
    },
  },
};

/**
 * 模型交回的一段对话，说话人从名字换成编号再存。说话人原来让模型写编号，可它看到的前文是名字，要自己对着换，
 * 夫妻两个被申请人（编号 2 和 3）整段对调过（106、107，2026-11-20），所以让模型写名字，编号由程序换。
 */
export function speakerIds(kase: Case, sid: number, turns: { speaker: string; text: string }[]): Turn[] {
  const ids = new Map<string, number>(kase.session(sid).present_people.map((id: number) => [kase.name(id), id]));
  return turns.map((t) => {
    const id = ids.get(t.speaker);
    if (id === undefined) throw new Error(`第 ${sid} 场在场的人里没有 ${t.speaker}`);
    return { speaker: id, text: t.text };
  });
}

/** 全部步骤，按做的先后 */
export const STEPS = Object.keys(TABLE);
// 示例用一个特意写得很小的案子（二手房定金）
export const EXAMPLE_CASE = join(ROOT, "prompts", "examples", "二手房定金");

function stepOf(step: string): Step {
  const found = TABLE[step];
  if (!found) throw new Error(`没有这一步：${step}`);
  return found;
}

export function scopeOf(step: string): "case" | "session" {
  return stepOf(step).scope;
}

export function renderSections(sections: Sections): string {
  return sections.map(([title, body]) => `【${title}】\n${body}`).join("\n\n");
}

/** 这一步的用户消息。真实调用和示例用的是同一份。 */
export function userMessage(kase: Case, step: string, sid: number | null = null): string {
  return renderSections(stepOf(step).inputs(kase, sid));
}

export function callName(step: string, sid: number | null = null): string {
  return step + (sid ? `-第${sid}场` : "");
}

/** 这一步的结果存在哪个文件：<步骤>.json，一场一次的放在 sessions/<场次>/ 下面 */
export function outputFile(kase: Case, step: string, sid: number | null = null): string {
  return sid ? join(kase.dir, "sessions", String(sid), `${step}.json`) : join(kase.dir, `${step}.json`);
}

export function hasOutput(kase: Case, step: string, sid: number | null = null): boolean {
  return existsSync(outputFile(kase, step, sid));
}

export function writeOutput(kase: Case, step: string, sid: number | null, data: any): void {
  writeJson(outputFile(kase, step, sid), data);
}

// 写对话的示例是示例案子第 1 场的最后一段（第 4、5 个回合），前面已经写好的对话是这一场的前 EXAMPLE_BEFORE 句：
// 真实的调用全是分段写的，示例也照这个样子给，模型才看得到怎么接着前面的对话往下写（2026-11-19）
const EXAMPLE_SESSION = 1, EXAMPLE_BEFORE = 56;

/** 写对话的示例那一段：[分段, 第几段, 前面已经写好的对话, 这一段的对话] */
function exampleSegment(): [Segment[], number, Turn[], Turn[]] {
  const kase = new Case(EXAMPLE_CASE), all = segments(kase, EXAMPLE_SESSION), turns = kase.turns(EXAMPLE_SESSION);
  return [all, all.length - 1, turns.slice(0, EXAMPLE_BEFORE), turns.slice(EXAMPLE_BEFORE)];
}

/** 示例：示例案子在这一步的输入和输出，排成 <example> */
export function examples(step: string): string {
  const kase = new Case(EXAMPLE_CASE);
  if (step === "dialogue") {
    const [all, index, before, own] = exampleSegment();
    const kind = `（第 ${EXAMPLE_SESSION} 场，${kase.profile.session_types[kase.session(EXAMPLE_SESSION).session_type]}，分 ${all.length} 段写的第 ${index + 1} 段）\n`;
    const output = { turns: own.map((t) => ({ speaker: kase.name(t.speaker), text: t.text })) }; // 和真实的输出一样写名字
    return `<example>\n${kind}<input>\n${segmentMessage(kase, EXAMPLE_SESSION, all, index, before)}\n</input>\n<output>\n${pretty(output)}\n</output>\n</example>`;
  }
  return `<example>\n<input>\n${userMessage(kase, step)}\n</input>\n<output>\n${readText(outputFile(kase, step))}\n</output>\n</example>`;
}

/** 提示词里的占位符各填什么。都来自场景配置，和具体的案子无关。 */
export function sceneValues(profile: Profile): Record<string, () => string> {
  return {
    sessions_brief: () => readText(join(ROOT, "scenes", profile.scene, "sessions_brief.md")),
  };
}

/** 把提示词文件里的 {{占位符}} 填上 */
export function fillPrompt(text: string, values: Record<string, () => string>): string {
  return text.replace(/\{\{([\p{L}\p{N}_]+)\}\}/gu, (_, name) => {
    if (!(name in values)) throw new Error(`提示词里的占位符 {{${name}}} 没有内容可填`);
    return values[name]();
  });
}

/** 这一步的系统提示词：prompts/steps/<步骤>.md，把场景配置和示例填进去。和具体的案子无关。 */
export function systemPrompt(step: string, profile: Profile): string {
  return fillPrompt(readText(join(PROMPTS, `${step}.md`)), {
    ...sceneValues(profile), example: () => examples(step),
    story_examples: () => readText(join(ROOT, "prompts", "examples", "情节.md")).trim(),
  });
}

/** 这一步输出的结构，按场景配置收紧；给了案子时再按这个案子收紧（人只能是出场的、场数照案例说明等）。 */
export function outputSchema(step: string, profile: Profile, kase: Case | null = null, sid: number | null = null): any {
  const schema = loadJson(join(PROMPTS, `${step}.schema.json`));
  stepOf(step).tighten(schema, profile, kase, sid);
  return schema;
}

/** 这个案子要调用哪些步骤、按什么顺序：[步骤, 场次]，一案一次的场次是 null。 */
export function calls(kase: Case): [string, number | null][] {
  return STEPS.flatMap((step): [string, number | null][] => scopeOf(step) === "case" ? [[step, null]] : kase.sessionIds().map((sid) => [step, sid]));
}
