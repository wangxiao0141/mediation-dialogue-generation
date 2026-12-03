/**
 * 仓库里的几个固定位置、场景配置，和案例说明（notes.md）怎么读。
 */
import { join } from "node:path";
import { loadJson } from "./json-file.js";
import { schemaErrors } from "./schema-errors.js";

export const ROOT = join(import.meta.dirname, "..");
export const PROMPTS = join(ROOT, "prompts", "steps");

/** 要原样告诉人的错：案例说明读不懂、参数不对这类。命令行接住它只打印这句话 */
export class Stop extends Error {}

export type Profile = Record<string, any>;

export function loadProfile(scene: string): Profile {
  const profile = loadJson(join(ROOT, "scenes", scene, "profile.json"));
  const errs = schemaErrors(profile, loadJson(join(ROOT, "schema", "profile.schema.json")), "场景配置");
  if (errs.length) throw new Stop(errs.join("\n"));
  return profile;
}

export interface Person { id: number; name: string; role: string; identity?: string; [key: string]: unknown }

/** 案例说明里“出场的人：”下面一人一行：编号 人名，角色，身份。没有这一节就返回空。 */
export function roster(notes: string, profile: Profile): Person[] {
  if (!notes.includes("出场的人：")) return [];
  const roles: Record<string, string> = {};
  for (const [key, r] of Object.entries<any>(profile.roles)) roles[r.label] = key;
  const people: Person[] = [];
  for (const m of notes.split("出场的人：")[1].matchAll(/^(\d+) (.+)$/gm)) {
    const [, number, rest] = m;
    const [name, role, ...more] = rest.split("，");
    if (!(role in roles) || !more.length) {
      throw new Stop(`案例说明里出场的人这一行读不懂：${number} ${rest}\n要写成：编号 人名，角色，身份；角色只能是${Object.keys(roles).join("、")}`);
    }
    people.push({ id: Number(number), name, role: roles[role], identity: more.join("，") });
  }
  return people;
}

/** 案例说明按“## 标题”分成几节：[标题, 内容]。没有分节的整份算一节，标题是“案例说明”。 */
export function notesSections(notes: string): [string, string][] {
  const parts = notes.split(/^## *(.+?) *\n/m);
  if (parts.length === 1) return [["案例说明", notes]];
  const out: [string, string][] = [];
  for (let i = 1; i + 1 < parts.length; i += 2) out.push([parts[i], parts[i + 1].trim()]);
  return out;
}

const CHINESE_NUMBERS = "一二三四五六七八九十";

/** 案例说明“调解过程”一节里写的谈几场（第一行是“谈三场。……”），没写返回 null。 */
export function sessionCount(notes: string): number | null {
  const process = notesSections(notes).filter(([title]) => title === "调解过程").at(-1)?.[1];
  if (process === undefined) return null;
  const m = process.match(/^谈([一二两三四五六七八九十]|\d+)场/m);
  if (!m) return null;
  return /^\d+$/.test(m[1]) ? Number(m[1]) : CHINESE_NUMBERS.indexOf(m[1].replace("两", "二")) + 1;
}
