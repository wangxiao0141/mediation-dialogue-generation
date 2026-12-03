/**
 * 测试用的假模型：不调模型，交回原来的案子目录里存着的结果。对话是分段要的，把存着的整场对话按各段该有的字数切开，交回这一段的。
 */
import { readdirSync } from "node:fs";
import { join } from "node:path";
import type { Model, Reply } from "../../common/model.js";
import { Case } from "../case.js";
import { loadJson } from "../json-file.js";
import { loadProfile } from "../scene.js";
import { segments, STEPS, systemPrompt } from "../steps.js";
import { charCount } from "../util.js";

export function fakeModel(source: string): Model {
  const profile = loadProfile("mediation");
  const systems = new Map(STEPS.map((step) => [systemPrompt(step, profile), step]));

  const answer = (user: string, system: string): unknown => {
    if (systems.get(system) === "setting") return loadJson(join(source, "setting.json"));
    const sid = Number(user.match(/【这一场】\n第 (\d+) 场/)![1]);
    if (!readdirSync(join(source, "sessions")).includes(String(sid))) throw new Error(`没有第 ${sid} 场`);
    if (systems.get(system) === "story") return loadJson(join(source, "sessions", String(sid), "story.json"));
    return { turns: segmentTurns(source, sid, Number(user.match(/现在写第 (\d+) 段/)![1]) - 1) };
  };

  return async (user, system): Promise<Reply> => ({
    output: answer(user, system),
    usage: { input_tokens: charCount(user), output_tokens: 10, thinking_tokens: 0 },
    model: "fake-model",
    cost: 0.001,
  });
}

/** 存着的整场对话切成各段：第 index 段的句子，各段的字数按各段要的字数占的比例 */
function segmentTurns(source: string, sid: number, index: number) {
  const kase = new Case(source), parts = segments(kase, sid), turns = kase.turns(sid);
  const total = charCount(turns.map((t) => t.text).join("")), want = parts.reduce((n, p) => n + p.chars, 0);
  const from = parts.slice(0, index).reduce((n, p) => n + p.chars, 0) / want * total, to = from + parts[index].chars / want * total;
  let at = 0;
  return turns.filter((t) => {
    const mid = at + charCount(t.text) / 2;
    at += charCount(t.text);
    return mid >= from && (mid < to || index === parts.length - 1);
  }).map((t) => ({ speaker: kase.name(t.speaker), text: t.text })); // 模型交回的说话人是名字
}
