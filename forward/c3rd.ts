/**
 * C3RD 数据集（huggingface.co/datasets/yefd/C3RD，MIT）：9 万多篇民事一审判决书，拿来当编案子的素材。
 * 下载好的文件放在 data/c3rd/documents/*.jsonl.gz（不进 git）。每篇有标题、案由、审理经过（case_record）、
 * 事实（facts，原告诉称、被告辩称、查明的事实，数据集里截在 700 字）、本院认为（reasoning）、判决（judgment）。
 * 能用的：被告到庭答辩了（事实里有“辩称”），也写了查明的事实，这样两边都有说法。
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { ROOT, Stop } from "./scene.js";

export const C3RD = join(ROOT, "data", "c3rd", "documents");
export const PREFIX = "c3rd:";

export interface Judgment {
  case_id: string; case_title: string; case_causes: string[]; procedure: string;
  case_record: string | null; facts: string | null; reasoning: string | null; judgment: string | null;
  parties?: { name: string; role: string }[];
}

let cache: Judgment[] | undefined;

/** 全部判决书（第一次读要几秒） */
export function judgments(): Judgment[] {
  if (cache) return cache;
  if (!existsSync(C3RD)) throw new Stop(`没有 C3RD 数据：要先下载到 ${C3RD}（见 AGENTS.md 的“素材”）`);
  cache = readdirSync(C3RD).filter((f) => f.endsWith(".jsonl.gz")).sort()
    .flatMap((f) => gunzipSync(readFileSync(join(C3RD, f))).toString("utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line) as Judgment));
  return cache;
}

/** 能拿来编调解的：两边都有说法（有辩称），有查明的事实 */
export function usable(j: Judgment): boolean {
  return !!j.facts && j.facts.includes("辩称") && j.facts.includes("查明");
}

/** 各案由能用的篇数，多的在前 */
export function causeCounts(): [string, number][] {
  const counts = new Map<string, number>();
  for (const j of judgments()) if (usable(j)) for (const c of j.case_causes) counts.set(c, (counts.get(c) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]);
}

/** 某个案由能用的判决书，事实写得长的在前；skip 跳过前几篇（同一案由取下一批用） */
export function pick(cause: string, count: number, skip = 0): Judgment[] {
  return judgments().filter((j) => usable(j) && j.case_causes.includes(cause))
    .sort((a, b) => (b.facts!.length + (b.reasoning ?? "").length) - (a.facts!.length + (a.reasoning ?? "").length) || a.case_id.localeCompare(b.case_id))
    .slice(skip, skip + count);
}

/** 按编号取一篇：c3rd:<case_id>，编号可以只写前 8 位 */
export function byId(ref: string): Judgment {
  const id = ref.startsWith(PREFIX) ? ref.slice(PREFIX.length) : ref;
  const found = judgments().filter((j) => j.case_id.startsWith(id));
  if (found.length !== 1) throw new Stop(found.length ? `编号 ${id} 对上了不止一篇，多写几位` : `C3RD 里没有编号是 ${id} 的判决书`);
  return found[0];
}

/** 一篇判决书排成给模型看的文字 */
export function renderJudgment(j: Judgment): string {
  const part = (title: string, body: string | null) => body ? `${title}：\n${body.trim()}` : "";
  return [`${j.case_title}（案由：${j.case_causes.join("、")}）`, part("审理经过", j.case_record), part("诉辩和查明的事实（数据集里截在 700 字）", j.facts),
    part("法院认为", j.reasoning), part("判决", j.judgment)].filter(Boolean).join("\n\n");
}
