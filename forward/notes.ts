/**
 * 写出案例说明（notes.md）：整个案子唯一的源头。模型照用户的种子和附的原始案例写出骨架（每笔钱、争的每件事两边怎么说、
 * 每场谈定什么和谁让了什么换来什么、结局、出场的人），交回 JSON（prompts/steps/notes.schema.json），程序排成 notes.md，
 * 所以排出来的一定是后面读得懂的格式（出场的人、谈几场）。这一步要算账、理清各方的利害，默认思考等级 high（cli.ts）。
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadJson, readText } from "./json-file.js";
import { callModel, type RunOptions } from "./run.js";
import { loadProfile, PROMPTS, ROOT, Stop, type Profile } from "./scene.js";
import { renderSource } from "./source.js";
import { fillPrompt, renderSections, sceneValues, type Sections } from "./steps.js";
import { charCount } from "./util.js";

const STEP = "notes";
export const NOTES_EXAMPLES = join(ROOT, "prompts", "examples", "notes.json");
const COUNT = ["", "一", "两", "三", "四", "五", "六"], ORDINAL = ["", "一", "二", "三", "四", "五", "六"];

// 名字池：模型自己起名会抄示例里的、各案撞名，所以由程序随机给一份，让它从里面挑
const SURNAMES = "王李张刘陈杨黄赵吴周徐孙马朱胡郭何高林罗郑梁谢宋唐许韩冯邓曹彭曾肖田董袁潘蒋蔡余杜叶程苏魏吕丁任沈姚卢姜崔钟谭陆汪范金石廖贾夏韦付方白邹孟熊秦邱江尹薛闫段雷侯龙史陶黎贺顾毛郝龚邵万钱严覃武戴莫孔向汤";
const GIVEN = ["建华", "秀英", "志强", "桂芳", "海燕", "国庆", "丽娟", "文斌", "春梅", "德明", "晓东", "玉兰", "立新", "雅琴", "卫东", "红霞", "永刚", "淑珍", "俊杰", "美玲",
  "振华", "翠萍", "宏伟", "凤英", "金生", "慧敏", "志军", "雪梅", "家豪", "素芬", "长江", "晓燕", "明亮", "佩玲", "国栋", "秋月", "学军", "爱华", "子涵", "思远",
  "敏", "勇", "静", "磊", "芳", "军", "娜", "涛", "霞", "斌", "颖", "峰", "琳", "超", "婷", "鹏", "洁", "浩", "倩", "宇"];
const ORGS = ["鼎泽", "博远", "华庭", "康泰", "福润", "安居", "恒信", "瑞丰", "宏达", "金桥", "汇通", "众诚", "嘉禾", "天成", "永安", "盛世", "联创", "新元", "远航", "锦程",
  "德隆", "祥和", "信达", "启明", "通达", "万家", "青松", "长兴", "顺发", "广源"];

/** 随机挑一份名字：count 个人名（不重复）和 orgs 个单位的简称 */
export function namePool(count = 16, orgs = 6, random: () => number = Math.random): [string[], string[]] {
  const pick = <T>(list: T[], n: number) => {
    const copy = [...list], out: T[] = [];
    while (out.length < n && copy.length) out.push(copy.splice(Math.floor(random() * copy.length), 1)[0]);
    return out;
  };
  const names = new Set<string>();
  while (names.size < count) names.add(pick([...SURNAMES], 1)[0] + pick(GIVEN, 1)[0]);
  return [[...names], pick(ORGS, orgs)];
}

/** 这一步的输入：种子，附上的原始案例（可以没有），可以用的名字，和程序写的要求（多长、多厚、没写场数谈几场） */
export function notesInputs(seed: string, source: string | undefined, pool: [string[], string[]]): Sections {
  return [["种子", seed], ...(source ? [["原始案例", renderSource(source)] as [string, string]] : []),
    ["名字", `人名：${pool[0].join("、")}\n单位的简称：${pool[1].join("、")}`],
    ["要求", "骨架一共写 800 字上下。把案子编厚：争的事至少三件，每一件两边都有说法、都有说不清的地方。种子没写谈几场的，谈三到五场。"]];
}

/** 模型交回的 JSON 排成 notes.md：概要（钱和争的每件事）、调解过程（每一场和结局）、人物（出场的人按交回的先后编号，调解员是 0） */
export function renderNotes(out: any): string {
  const plans: string[] = out.sessions;
  const people = out.people.map((p: any, i: number) => `${i} ${p.name}，${p.role}，${p.identity}`);
  return [
    "## 概要", out.summary.trim(), ...out.issues.map((x: string) => `- ${x.trim()}`), "",
    "## 调解过程", `谈${COUNT[plans.length] ?? plans.length}场。` + plans.map((p, i) => `第${ORDINAL[i + 1] ?? i + 1}场，${p.trim()}`).join(""), out.ending.trim(), "",
    "## 人物", "出场的人：", ...people,
  ].join("\n") + "\n";
}

/** 这一步的系统提示词：提示词填上几种场次和示例 */
export function notesSystemPrompt(profile: Profile): string {
  const example = () => loadJson(NOTES_EXAMPLES).examples.map((x: any) =>
    `<example>\n<input>\n${renderSections(notesInputs(x.seed, undefined, [x.names, x.orgs]))}\n</input>\n<output>\n${JSON.stringify(x.output, null, 2)}\n</output>\n</example>`).join("\n\n");
  return fillPrompt(readText(join(PROMPTS, `${STEP}.md`)), { ...sceneValues(profile), example });
}

/**
 * 新建一个案子：调模型写出案例说明，存成 folder/notes.md。folder 里已经有 notes.md 就停下，不盖掉。
 * 返回写好没有。
 */
export async function newCase(folder: string, seed: string, source: string | undefined, options: RunOptions): Promise<boolean> {
  const print = options.print ?? ((line: string) => console.log(line));
  const path = join(folder, "notes.md");
  if (existsSync(path)) throw new Stop(`${path} 已经有了，不盖掉；要重写先把它挪走`);
  mkdirSync(folder, { recursive: true });
  const profile = loadProfile("mediation");
  const schema = loadJson(join(PROMPTS, `${STEP}.schema.json`));
  const names = namePool(), user = renderSections(notesInputs(seed, source, names));
  const output = await callModel({ step: STEP, sid: null, name: `00-${STEP}`, system: notesSystemPrompt(profile), user, schema }, folder, options);
  if (output === null) {
    print("交回的结果用不了，没有写 notes.md；再跑一次会重新调");
    return false;
  }
  const notes = renderNotes(output);
  writeFileSync(path, notes, "utf8");
  print(`写好了 ${path}（${charCount(notes)} 字）。照 docs/preparing-cases.md 第二节读一遍，再 run`);
  return true;
}
