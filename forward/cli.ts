/**
 * 生成调解对话的命令行，一个入口：npm run gen -- <命令> ...。给人用，也给 agent 用（做法见 .claude/skills/mediation-gen/SKILL.md）。
 *
 *   sources [--cause 物业服务合同纠纷] [--count 10] [--skip 0] [--json]        C3RD 里能拿来编案子的判决书：不给案由列各案由的篇数
 *   source <c3rd:编号 | 调解记录.json>                          打出一个原始案例的全文（判决书或调解记录）
 *   new <案子目录> --seed "谈几场、成没成" [--source c3rd:<编号> | 调解记录.json]   模型写出案例说明 notes.md
 *   new --seeds <种子文件.json> [--jobs 4]                                     一次新建好几个案子
 *   run <案子目录>... [--jobs 4] [--from 步骤[:场次]]                           生成设定和对话，做完的步骤跳过，断了再跑接着做
 *   status <案子目录>... [--json]                                              每个案子做到哪了、案例说明读不读得懂、每场对话几句
 *   show <案子目录>                                                            整个案子排成文字看
 *   export <案子目录>... [--out <目录>]                                         导出对话（dialogue.json）
 *   serve [--root rewrites] [--port 8830]                                      打开看对话的页面：对话、情节、设定并排，点开看每一步的提示词和交回的结果
 *   preview <案子目录> --out <目录>                                             写出每一次调用要发给模型的内容
 *
 * 步骤：setting（案子的设定：案情、人物、每场的前情和梗概）→ story（每场的情节）→ dialogue（每场的对话），
 * --from 用这三个名字，一场一次的可以带场次，如 --from story:2（重做第 2 场的情节和对话）。
 * 调模型的命令（new、run）都认：--model（haiku、sonnet、opus 走 API；sub-haiku、sub-sonnet、sub-opus 走本机 Claude Code 登录的订阅；
 * 还有 common/models.ts 里配的别家模型）、--effort、--thinking on|off。new 默认 sub-sonnet、思考等级 high（写骨架要算账、
 * 理清各方的利害，走订阅不花 API 的钱）；run 默认 haiku、low，走 API（订阅连着跑一小时左右会被限流）。
 * 程序不查生成的内容，结果有毛病就改提示词，再用 --from 重做。
 * 种子文件是一个数组，每项 {"dir": 案子目录, "seed": 种子, "source"?: 原始案例}。
 */
import { readFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { call } from "../common/model.js";
import { codeVersion, save, textHash } from "../common/records.js";
import { causeCounts, pick, PREFIX } from "./c3rd.js";
import { Case } from "./case.js";
import { caseStatus, exportDialogue, preview, renderStatus } from "./commands.js";
import { newCase } from "./notes.js";
import { pool, runCases, type RunOptions } from "./run.js";
import { renderSource } from "./source.js";
import { Stop } from "./scene.js";
import { serve } from "./serve.js";

// 命令行上的短名 → 完整的模型名
const MODEL_NAMES: Record<string, string> = { haiku: "claude-haiku-5-5", sonnet: "claude-sonnet-5-5", opus: "claude-opus-5-5" };
// 提交号后面带不带“+改动”看这几处：提示词、场景配置、结构，和生成、调模型的程序
const CODE_PATHS = ["prompts", "scenes", "schema", "forward", "common"];
const USAGE = "用法：npm run gen -- sources|source|new|run|status|show|export|serve|preview ...（说明见 forward/cli.ts 开头）";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    model: { type: "string" },
    effort: { type: "string" },
    thinking: { type: "string", default: "on" },
    jobs: { type: "string", default: "4" },
    from: { type: "string" },
    seed: { type: "string" },
    seeds: { type: "string" },
    source: { type: "string" },
    cause: { type: "string" },
    count: { type: "string", default: "10" },
    skip: { type: "string", default: "0" },
    out: { type: "string" },
    root: { type: "string", default: "rewrites" },
    port: { type: "string", default: "8830" },
    json: { type: "boolean", default: false },
  },
});
const [command, ...folders] = positionals;

function need<T>(value: T | undefined, what: string): T {
  if (value === undefined || (Array.isArray(value) && !value.length)) throw new Stop(`${command} 要给${what}`);
  return value;
}

function count(name: "jobs" | "port" | "count" | "skip", min: number): number {
  const n = Number(values[name]);
  if (!Number.isInteger(n) || n < min) throw new Stop(`--${name} 要是不小于 ${min} 的整数`);
  return n;
}

/** 调模型的命令共用的设置 */
function modelOptions(): RunOptions {
  if (values.thinking !== "on" && values.thinking !== "off") throw new Stop("--thinking 只能是 on 或 off");
  // 写骨架默认用订阅里的 Sonnet、思考等级 high（走本机 Claude Code 的登录，不花 API 的钱）；后面三步默认 haiku、low，走 API
  const model = values.model ?? (command === "new" ? "sub-sonnet" : "haiku");
  const effort = values.effort ?? (command === "new" ? "high" : "low");
  if (!["low", "medium", "high", "xhigh", "max"].includes(effort)) throw new Stop("--effort 只能是 low、medium、high、xhigh、max");
  return {
    settings: { model, effort, thinking: values.thinking },
    modelName: MODEL_NAMES[model] ?? model,
    redoFrom: values.from,
    model: call,
    store: { save, textHash, codeVersion: () => codeVersion(CODE_PATHS) },
  };
}

async function main(): Promise<boolean> {
  switch (command) {
    case "source":
      console.log(renderSource(need(folders[0], "原始案例")));
      return true;
    case "new": {
      const options = modelOptions();
      const items: { dir: string; seed?: string; source?: string }[] = values.seeds
        ? JSON.parse(readFileSync(values.seeds, "utf8"))
        : [{ dir: need(folders[0], "案子目录"), seed: values.seed, source: values.source }];
      for (const item of items) if (!item.seed) throw new Stop(`${item.dir}：要给种子（--seed），至少写谈几场、成没成`);
      let ok = true;
      await pool(items, count("jobs", 1), async (item) => {
        const tag = basename(resolve(item.dir));
        const print = items.length > 1 ? (line: string) => console.log(`[${tag}] ${line}`) : undefined;
        try {
          ok = await newCase(item.dir, item.seed!, item.source, { ...options, print }) && ok;
        } catch (error) {
          ok = false;
          console.error(`[${tag}] ${error instanceof Error ? error.message : error}`);
        }
      });
      return ok;
    }
    case "run": {
      const outcomes = await runCases(need(folders, "案子目录"), modelOptions(), count("jobs", 1));
      if (outcomes.length > 1) {
        console.log("\n汇总：");
        for (const o of outcomes) console.log(`${o.ok ? "✓" : "✗"} ${basename(resolve(o.folder))}（${o.seconds} 秒）` + (o.error ? `：${o.error}` : o.ok ? "" : "：停在某一步，见上面"));
      }
      return outcomes.every((o) => o.ok);
    }
    case "status": {
      const all = need(folders, "案子目录").map((f) => caseStatus(f));
      if (values.json) console.log(JSON.stringify(all, null, 2));
      else for (const s of all) console.log(renderStatus(s).join("\n"));
      return all.every((s) => s.state === "running" || s.state === "done");
    }
    case "sources": {
      if (!values.cause) {
        const all = causeCounts();
        if (values.json) console.log(JSON.stringify(all));
        else for (const [cause, n] of all) console.log(`${cause} ${n}`);
        return true;
      }
      const found = pick(values.cause, count("count", 1), count("skip", 0));
      if (values.json) console.log(JSON.stringify(found.map((j) => ({ source: PREFIX + j.case_id.slice(0, 12), title: j.case_title, facts: j.facts }))));
      else for (const j of found) console.log(`${PREFIX}${j.case_id.slice(0, 12)}  ${j.case_title}\n    ${j.facts!.replace(/\s+/g, " ").slice(0, 120)}……`);
      return true;
    }
    case "show":
      console.log(new Case(need(folders[0], "案子目录")).renderCaseText());
      return true;
    case "export":
      for (const folder of need(folders, "案子目录")) {
        const out = values.out ? join(values.out, `${basename(resolve(folder))}.json`) : undefined;
        console.log(`导出了 ${exportDialogue(folder, out)}`);
      }
      return true;
    case "serve":
      await serve(values.root!, count("port", 1));
      return true;
    case "preview":
      for (const line of preview(need(folders[0], "案子目录"), need(values.out, " --out 输出目录"))) console.log(line);
      return true;
    default:
      throw new Stop(USAGE);
  }
}

main().then((ok) => { if (command !== "serve") process.exitCode = ok ? 0 : 1; }, (error) => {
  if (!(error instanceof Stop)) throw error;
  console.error(error.message);
  process.exitCode = 1;
});
