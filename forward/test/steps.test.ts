/**
 * 每一步发给模型的东西、输出的检查、几个查看命令的输出，都要和基准逐字一样。
 *   golden/cases.json.gz  每个测试用的案子：每一次调用的用户消息和输出结构、show、preview
 *   golden/prompts.json   每一步的系统提示词和不带案子的输出结构
 * 改了提示词、示例或输出以后，确认过行为再带着 UPDATE_GOLDEN=1 跑一遍换基准。
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { after, test } from "node:test";
import { Case } from "../case.js";
import { preview } from "../commands.js";
import { loadProfile, ROOT, Stop } from "../scene.js";
import { calls, outputSchema, STEPS, systemPrompt, userMessage } from "../steps.js";
import { materialize, scratchDir } from "./fixtures.js";
import { expand, inputsChanged, inputsFingerprint, readGolden } from "./golden.js";

const UPDATE = process.env.UPDATE_GOLDEN === "1";
const GOLDEN = join(ROOT, "forward", "test", "golden");

/** 做一件事，记下结果，或者出错了（不比是什么错） */
function attempt(work: () => unknown): Record<string, unknown> {
  try {
    return { value: work() };
  } catch (error) {
    if (error instanceof Stop) return { stop: error.message };
    return { error: true };
  }
}

const plain = (value: unknown) => JSON.parse(JSON.stringify(value ?? null));

/** 先比内容，再比排成 JSON 以后一字不差（键的先后也要一样） */
function sameJson(actual: unknown, expected: unknown, message: string) {
  assert.deepEqual(plain(actual), expected, message);
  assert.equal(JSON.stringify(plain(actual)), JSON.stringify(expected), `${message}（键的先后不一样）`);
}

/** 一个测试用的案子现在的样子：每一次调用、show、preview */
function snapshot(folder: string): Record<string, unknown> {
  const kase = new Case(folder);
  const got: Record<string, unknown>[] = [];
  for (const [step, sid] of calls(kase)) {
    got.push({ step, session: sid, user: attempt(() => userMessage(kase, step, sid)), schema: attempt(() => outputSchema(step, kase.profile, kase, sid)) });
  }
  const out = scratchDir("preview-");
  try {
    let code = 0, printed = "";
    try {
      printed = preview(folder, out).map((line) => line + "\n").join("");
    } catch (error) {
      if (!(error instanceof Stop)) throw error;
      code = 1;
    }
    const files = Object.fromEntries(readdirSync(out).sort().map((f) => [f, readFileSync(join(out, f), "utf8")]));
    return plain({ calls: got, show: attempt(() => new Case(folder).renderCaseText()), preview: { printed, code }, preview_files: files });
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

/** 系统提示词、不带案子的输出结构 */
function promptsSnapshot(): Record<string, unknown> {
  const profile = loadProfile("mediation");
  return plain({
    system: Object.fromEntries(STEPS.map((step) => [step, systemPrompt(step, profile)])),
    schema: Object.fromEntries(STEPS.map((step) => [step, outputSchema(step, profile)])),
  });
}

const stale = UPDATE ? false : inputsChanged();
const cases = stale ? "" : materialize();
after(() => { if (cases) rmSync(cases, { recursive: true, force: true }); });

if (UPDATE) {
  test("重出基准", () => {
    const names = readdirSync(cases).sort();
    const all = Object.fromEntries(names.map((name) => [name, snapshot(join(cases, name))]));
    writeFileSync(join(GOLDEN, "cases.json.gz"), gzipSync(JSON.stringify({ cases: all, texts: {} })));
    writeFileSync(join(GOLDEN, "prompts.json"), JSON.stringify(promptsSnapshot(), null, 1) + "\n");
    writeFileSync(join(GOLDEN, "inputs.json"), JSON.stringify({ fingerprint: inputsFingerprint(), note: "基准依赖的输入的指纹，见 forward/test/golden.ts" }, null, 1) + "\n");
  });
} else {
  const golden = stale ? null : (({ cases: all, texts }) => expand(all, texts))(readGolden("cases"));
  for (const name of golden ? Object.keys(golden) : ["（跳过）"]) {
    test(`案子 ${name}`, { skip: stale }, () => {
      const want = golden[name], got = snapshot(join(cases, name));
      for (const key of Object.keys(want)) sameJson(got[key], want[key], `${name} 的 ${key}`);
    });
  }
  test("系统提示词、不带案子的输出结构", { skip: stale }, () => {
    const want = readGolden("prompts"), got = promptsSnapshot() as any;
    for (const step of STEPS) {
      assert.equal(got.system[step], want.system[step], `${step} 的系统提示词`);
      sameJson(got.schema[step], want.schema[step], `${step} 的输出结构`);
    }
  });
}

