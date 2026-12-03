/**
 * 测试用的案子：fixtures/cases/ 下面是一个完整的底子，fixtures/derived.json 里是从底子改出来的（只做到某一步的、故意改坏的、
 * 断在半路的），只存和底子不一样的文件（删掉的写 null）。materialize 把它们全拼到 .scratch/forward-ts/ 下面一个新目录里。
 * 目录名（案子的名字）要和当初一样：模拟时间的随机数种子带着它。
 */
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { ROOT } from "../scene.js";

export const FIXTURES = join(ROOT, "forward", "test", "fixtures");

function removeEmpty(folder: string) {
  for (const name of readdirSync(folder)) {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) removeEmpty(path);
  }
  if (!readdirSync(folder).length) rmdirSync(folder);
}

/** 临时目录：放在 .scratch/forward-ts/test-runs/ 下面（项目不用 /tmp） */
export function scratchDir(prefix: string): string {
  const parent = join(ROOT, ".scratch", "forward-ts", "test-runs");
  mkdirSync(parent, { recursive: true });
  return mkdtempSync(join(parent, prefix));
}

/** 把全部测试用的案子拼到一个新的临时目录，返回它；names 给了就只拼这几个 */
export function materialize(names?: string[]): string {
  const target = scratchDir("cases-");
  const derived: Record<string, { base: string; files: Record<string, string | null> }> =
    JSON.parse(readFileSync(join(FIXTURES, "derived.json"), "utf8"));
  for (const name of readdirSync(join(FIXTURES, "cases"))) {
    if (!names || names.includes(name)) cpSync(join(FIXTURES, "cases", name), join(target, name), { recursive: true });
  }
  for (const [name, d] of Object.entries(derived)) {
    if (names && !names.includes(name)) continue;
    const folder = join(target, name);
    cpSync(join(FIXTURES, "cases", d.base), folder, { recursive: true });
    for (const [rel, text] of Object.entries(d.files)) {
      const path = join(folder, rel);
      if (text === null) rmSync(path);
      else {
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, text, "utf8");
      }
    }
    removeEmpty(folder);
  }
  return target;
}
