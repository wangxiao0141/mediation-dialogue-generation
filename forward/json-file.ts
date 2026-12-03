/**
 * 读写案子目录里的文件。写 JSON 时排成人读得顺的样子：短的数组、对话的每一句都写在一行里，其余逐层展开。
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

/** 去掉首尾空白的文本 */
export function readText(path: string): string {
  return readFileSync(path, "utf8").trim();
}

export function loadJson<T = any>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8"));
}

// 这些数组每个元素占一行
const ONE_LINE = new Set(["turns"]);

/** 人读得顺的排版：短的数组和每行一个元素的数组不展开，其余逐层展开。 */
export function pretty(value: unknown, indent = 0, key: string | null = null): string {
  const inner = " ".repeat(indent + 2), outer = " ".repeat(indent);
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const entries = Object.entries(value).filter(([, v]) => v !== undefined);
    if (entries.length) return "{\n" + entries.map(([k, v]) => `${inner}${JSON.stringify(k)}: ${pretty(v, indent + 2, k)}`).join(",\n") + "\n" + outer + "}";
  }
  if (Array.isArray(value) && value.length) {
    if (key !== null && ONE_LINE.has(key)) return "[\n" + value.map((v) => inner + JSON.stringify(v)).join(",\n") + "\n" + outer + "]";
    if (value.some((v) => v !== null && typeof v === "object")) return "[\n" + value.map((v) => inner + pretty(v, indent + 2)).join(",\n") + "\n" + outer + "]";
  }
  return JSON.stringify(value);
}

export function writeJson(path: string, data: unknown): void {
  mkdirSync(dirname(resolve(path)), { recursive: true });
  writeFileSync(path, pretty(data) + "\n", "utf8");
}
