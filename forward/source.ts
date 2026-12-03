/**
 * 原始案例排成文字，给 agent 照着写案例说明（npm run gen -- source <原始案例>）。两种：c3rd:<编号> 是 C3RD 里的一篇判决书；
 * 别的是自己准备的调解记录（JSON：title、participants、sessions），排成标题加每一场的句子，一句一行。
 */
import { existsSync } from "node:fs";
import { byId, PREFIX, renderJudgment } from "./c3rd.js";
import { loadJson } from "./json-file.js";
import { Stop } from "./scene.js";

export function renderSource(source: string): string {
  if (source.startsWith(PREFIX)) return renderJudgment(byId(source));
  if (!existsSync(source)) throw new Stop(`没有这个原始案例：${source}`);
  const raw = loadJson(source);
  const names = new Map<number, string>(raw.participants.map((p: any) => [p.id, p.name]));
  const sessions = raw.sessions.map((s: any) => `${s.title}\n` + s.turns.map((t: any) => `${names.get(t.speaker) ?? t.speaker}：${t.text}`).join("\n"));
  return `${raw.title}\n\n${sessions.join("\n\n")}`;
}
