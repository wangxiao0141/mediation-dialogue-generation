/**
 * 案例说明的骨架：模型交回的 JSON 排成 notes.md，后面读得懂（出场的人、谈几场）；示例案子的 notes.md 就是示例输出排出来的。
 */
import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { loadJson, readText } from "../json-file.js";
import { NOTES_EXAMPLES, notesSystemPrompt, renderNotes } from "../notes.js";
import { loadProfile, roster, ROOT, sessionCount } from "../scene.js";

test("案例说明：排成三节，读得回出场的人和场数", () => {
  const notes = renderNotes({
    summary: "借款纠纷。2025年1月5日，甲转给乙1万元。",
    issues: ["还没还：乙说还了，甲说没还。"],
    sessions: ["申请人背靠背，丙和甲：摸底。", "面对面，三人都在：乙从5000元加到8000元。"],
    ending: "调解成功：乙2月1日前付8000元。",
    people: [
      { name: "丙建华", role: "调解员", identity: "社区的调解员" },
      { name: "甲秀英", role: "申请人", identity: "借出钱的一方，开小店" },
      { name: "乙志强", role: "被申请人", identity: "借钱的一方" },
    ],
  });
  assert.match(notes, /^## 概要\n借款纠纷。.*\n- 还没还：/);
  assert.match(notes, /\n## 调解过程\n谈两场。第一场，申请人背靠背，丙和甲：摸底。第二场，面对面/);
  const profile = loadProfile("mediation");
  assert.equal(sessionCount(notes), 2);
  assert.deepEqual(roster(notes, profile).map((p) => [p.id, p.name, p.role, p.identity]),
    [[0, "丙建华", "mediator", "社区的调解员"], [1, "甲秀英", "applicant", "借出钱的一方，开小店"], [2, "乙志强", "respondent", "借钱的一方"]]);
});

test("案例说明：示例案子的 notes.md 是示例输出排出来的，系统提示词填全了", () => {
  const example = loadJson(NOTES_EXAMPLES).examples[0].output;
  assert.equal(readText(join(ROOT, "prompts", "examples", "二手房定金", "notes.md")).trim(), renderNotes(example).trim());
  const system = notesSystemPrompt(loadProfile("mediation"));
  assert.ok(!system.includes("{{"), "占位符都填上了");
  assert.ok(system.includes(example.sessions[1]));
});
