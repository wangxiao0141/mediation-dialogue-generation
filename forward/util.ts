/** 字数：按字符数，不按 UTF-16 单元 */
export function charCount(text: string): number {
  return [...text].length;
}

/** 出现了不止一次的值，按第一次出现的先后 */
export function duplicates<T>(values: T[]): T[] {
  const seen = new Set<string>(), twice = new Set<string>(), out: T[] = [];
  for (const v of values) {
    const k = JSON.stringify(v);
    if (seen.has(k) && !twice.has(k)) { twice.add(k); out.push(v); }
    seen.add(k);
  }
  return out;
}
