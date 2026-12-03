/**
 * 一场分几段写：回合不重不漏地分到各段，每段只看得到自己的回合。
 */
import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { Case } from "../case.js";
import { segmentMessage, segments } from "../steps.js";
import { materialize } from "./fixtures.js";

function loan(): [Case, string] {
  const root = materialize(["104-民间借贷"]);
  return [new Case(join(root, "104-民间借贷")), root];
}

test("分段：回合不重不漏，每段只看得到自己的回合", () => {
  const [kase, root] = loan();
  try {
    const sid = 2, rounds = Case.rounds(kase.session(sid)), parts = segments(kase, sid);
    assert.ok(parts.length > 1);
    assert.deepEqual(parts.flatMap((p) => Array.from({ length: p.to - p.from + 1 }, (_, i) => p.from + i)), rounds.map((_, i) => i + 1));
    const message = segmentMessage(kase, sid, parts, 1, [{ speaker: 0, text: "前面说的一句" }]);
    const own = message.split("【这一段要谈的回合】\n")[1].split("\n\n")[0].split("\n");
    assert.deepEqual(own, rounds.slice(parts[1].from - 1, parts[1].to).map((r, i) => `${parts[1].from + i}. ${r}`));
    for (const r of rounds.slice(parts[1].to)) assert.ok(!message.includes(r), "后面的回合不该给");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
