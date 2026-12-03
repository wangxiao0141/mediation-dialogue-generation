/**
 * 生成流程的回放：在复制出来的案子目录上用假模型（fake-model.ts）跑 runCase，几种情形——从头做（中间有两次带着问题重做）、
 * 断了接着做、--from 重做（对话、情节、设定）、已有的结果没通过、都做完了——跑完以后目录里的每一个文件（含 _作废/）、打印的每一行、
 * 每一条调用记录都要和基准一样（golden/generate.json.gz）。比的时候去掉了每次不一样的：记录的 id、时间、用时、提交号，作废目录的时间。
 */
import assert from "node:assert/strict";
import { cpSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { join, relative, sep } from "node:path";
import { test } from "node:test";
import { textHash } from "../../common/records.js";
import { runCase } from "../run.js";
import { ROOT } from "../scene.js";
import { fakeModel } from "./fake-model.js";
import { materialize, scratchDir } from "./fixtures.js";
import { expand, inputsChanged, readGolden } from "./golden.js";

const SCENARIOS: Record<string, { start: string; redo?: string }> = {
  "从头做": { start: "借贷-只有说明" },
  "断了接着做": { start: "借贷-断了" },
  "从第二场的对话重做": { start: "104-民间借贷", redo: "dialogue:2" },
  "从第二场的情节重做": { start: "104-民间借贷", redo: "story:2" },
  "从设定重做": { start: "104-民间借贷", redo: "setting" },
  "都做完了": { start: "104-民间借贷" },
};

function collect(folder: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (base: string) => {
    for (const name of readdirSync(base)) {
      const path = join(base, name);
      if (statSync(path).isDirectory()) walk(path);
      else out[relative(folder, path).split(sep).join("/").replace(/^_作废\/\d{8}-\d{6}\//, "_作废/STAMP/")] = readFileSync(path, "utf8");
    }
  };
  walk(folder);
  return out;
}

function normalizePrinted(lines: string[], work: string): string[] {
  return lines.map((line) => line.replaceAll(work, "<案子目录>").replace(/，\d+ 秒，/, "，N 秒，"));
}

function normalizeRecords(saved: Record<string, any>[]): unknown[] {
  return saved.map((r) => {
    const { id, time, seconds, commit, ...rest } = r;
    return { ...rest, calls: rest.calls.map(({ seconds: _, ...c }: any) => c) };
  });
}

// 带着 UPDATE_GOLDEN=1 跑：不比，把这一次的结果写成新的基准（行为改了、确认过以后用）
const UPDATE = process.env.UPDATE_GOLDEN === "1";
const golden = readGolden("generate");
const fresh: Record<string, unknown> = {};
const stale = inputsChanged();

for (const [name, scenario] of Object.entries(SCENARIOS)) {
  test(`生成流程：${name}`, { skip: stale }, async () => {
    const cases = materialize([scenario.start, "104-民间借贷"]);
    const work = join(scratchDir("run-"), "104-民间借贷");
    try {
      cpSync(join(cases, scenario.start), work, { recursive: true });
      const printed: string[] = [], saved: Record<string, any>[] = [];
      const ok = await runCase(work, {
        settings: { model: "haiku", effort: "low", thinking: "on" }, modelName: "claude-haiku-5-5",
        redoFrom: scenario.redo, model: fakeModel(join(cases, "104-民间借贷")),
        store: { save: (r) => { saved.push(structuredClone(r)); return "0123456789abcdef"; }, codeVersion: () => "测试", textHash },
        print: (line) => printed.push(...line.split("\n")),
      });
      const lines = normalizePrinted(printed, work);
      const files = collect(work);
      const records = normalizeRecords(saved) as any[];
      if (UPDATE) {
        fresh[name] = { ok, printed: lines, files, records };
        if (Object.keys(fresh).length === Object.keys(SCENARIOS).length) {
          writeFileSync(join(ROOT, "forward", "test", "golden", "generate.json.gz"), gzipSync(JSON.stringify({ scenarios: fresh, texts: {} })));
        }
        return;
      }
      const want = expand(golden.scenarios[name], golden.texts);
      assert.equal(ok, want.ok);
      lines.forEach((line, i) => assert.equal(line, want.printed[i], `打印的第 ${i + 1} 行不一样`));
      assert.equal(lines.length, want.printed.length, "打印的行数不一样");
      assert.deepEqual(Object.keys(files).sort(), Object.keys(want.files).sort(), "文件不一样");
      for (const [path, text] of Object.entries(want.files)) assert.equal(files[path], text, `文件内容不一样：${path}`);
      assert.equal(records.length, want.records.length, "调用记录的条数不一样");
      records.forEach((r, i) => assert.deepEqual(r, want.records[i], `第 ${i + 1} 条调用记录不一样`));
    } finally {
      rmSync(join(work, ".."), { recursive: true, force: true });
      rmSync(cases, { recursive: true, force: true });
    }
  });
}
