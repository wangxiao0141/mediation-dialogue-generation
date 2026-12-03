/**
 * 句子的模拟时间：按字数和语速算每一句的起止（秒，1 位小数，相对本场开始）。
 * 随机数用种子（案子名-场次）定下来，同一场每次算出来一样。
 */
import { createHash } from "node:crypto";

/** 按种子出随机数（mulberry32），0 到 1 */
export function seeded(seed: string): () => number {
  let a = createHash("sha256").update(seed).digest().readUInt32LE(0);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const round1 = (x: number) => Math.round(x * 10) / 10;

/** 给一场的句子模拟起止时间。每个说话人在 cpsRange（每秒几个字）里随机取一个语速，换人时停顿长一点。 */
export function simulateTimes(turns: { speaker: number; text: string }[], seed: string, cpsRange: [number, number] = [4.0, 5.5]): [number, number][] {
  const random = seeded(seed), uniform = (low: number, high: number) => low + (high - low) * random();
  const rate = new Map<number, number>();
  let prevEnd = 0, prevSpeaker: number | null = null;
  return turns.map((t, i) => {
    if (!rate.has(t.speaker)) rate.set(t.speaker, uniform(...cpsRange));
    const duration = Math.max(0.6, [...t.text].length / (rate.get(t.speaker)! * uniform(0.9, 1.1)));
    const start = i === 0 ? 0 : prevEnd + (t.speaker === prevSpeaker ? uniform(0.3, 0.8) : uniform(0.2, 1.2));
    prevEnd = start + duration;
    prevSpeaker = t.speaker;
    return [round1(start), round1(prevEnd)];
  });
}
