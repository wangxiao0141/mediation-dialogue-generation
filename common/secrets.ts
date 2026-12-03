/** 密钥：按名字从同名环境变量取。只读进内存，不打印、不落盘。 */
import { join } from "node:path";

export const ROOT = join(import.meta.dirname, "..");

/** 取一个密钥；没有就报错，hint 写去哪里拿 */
export function secret(name: string, hint = ""): string {
  const value = process.env[name];
  if (!value) throw new Error(`缺密钥 ${name}：设同名环境变量${hint && `（${hint}）`}`);
  return value;
}
