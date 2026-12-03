/**
 * 基准文件（golden/）的公共部分。基准依赖的输入（提示词、示例、场景配置）改过以后，基准就不再作数：
 * inputsChanged 发现指纹对不上时返回一句话，测试跳过；确认过行为以后带着 UPDATE_GOLDEN=1 跑测试重出基准。
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { join, relative, sep } from "node:path";
import { ROOT } from "../scene.js";

// 基准依赖的输入：这几处任何一个文件变了，指纹就变
const INPUTS = ["prompts/steps", "prompts/examples", "scenes/mediation", "schema/profile.schema.json"];

/** 输入的指纹：相对路径和内容按路径排好一起算 sha256 */
export function inputsFingerprint(): string {
  const files: string[] = [];
  const walk = (path: string) => {
    if (statSync(path).isDirectory()) for (const name of readdirSync(path)) walk(join(path, name));
    else files.push(relative(ROOT, path).split(sep).join("/"));
  };
  for (const p of INPUTS) walk(join(ROOT, p));
  const hash = createHash("sha256");
  for (const rel of files.sort()) hash.update(rel + "\0").update(readFileSync(join(ROOT, rel))).update("\0");
  return hash.digest("hex");
}

/** 输入变了返回一句说明（测试据此跳过），没变返回 false */
export function inputsChanged(): string | false {
  const want = JSON.parse(readFileSync(join(ROOT, "forward", "test", "golden", "inputs.json"), "utf8")).fingerprint;
  return inputsFingerprint() === want ? false
    : "提示词、示例或场景配置改过了，基准不再作数：确认过行为以后带着 UPDATE_GOLDEN=1 跑测试重出基准";
}

/** 把基准里“@指纹”（长的字符串）、“@@指纹”（大的对象和数组）换回原文 */
export function expand(value: any, texts: Record<string, any>): any {
  if (typeof value === "string") {
    if (value.startsWith("@@") && value.slice(2) in texts) return expand(texts[value.slice(2)], texts);
    return value.startsWith("@") && value.slice(1) in texts ? texts[value.slice(1)] : value;
  }
  if (Array.isArray(value)) return value.map((v) => expand(v, texts));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, expand(v, texts)]));
  return value;
}

/** 读一份基准：golden/<名字>.json，大的压成了 .json.gz */
export function readGolden(name: string): any {
  const path = join(ROOT, "forward", "test", "golden", `${name}.json`);
  const text = existsSync(path) ? readFileSync(path, "utf8") : gunzipSync(readFileSync(path + ".gz")).toString("utf8");
  return JSON.parse(text);
}
