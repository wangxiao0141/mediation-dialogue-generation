/**
 * 调用记录：每做一步记一条，写进仓库根目录的 records.sqlite（不进 git，可用环境变量 RECORDS_DB 改），看对话的页面点开一步的提示词时读它（caseRecords、getRecord）。
 * 只有一张表 records，一条记录一行，可以直接用 sqlite3 查；schema、calls 两列里放的是 JSON。以前的表里还有 attempts、check_errors 两列（检查和重做删掉了），新记录不写。
 */
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import type { CallRecord, NewRecord, Usage } from "./types.js";

export const ROOT = join(import.meta.dirname, "..");

const HEAD = ["case", "call", "session", "key", "commit", "system_hash", "model", "effort", "thinking"];
const COLUMNS = ["id", "step", ...HEAD, "time", "seconds", "system", "schema", "calls"];
const IN_JSON = new Set(["schema", "calls"]);

let db: DatabaseSync | undefined;

function open(): DatabaseSync {
  if (!db) {
    db = new DatabaseSync(process.env.RECORDS_DB ?? join(ROOT, "records.sqlite"), { timeout: 30000 });
    db.exec("pragma journal_mode=wal");
    db.exec(`create table if not exists records (${COLUMNS.map((c) => `"${c}"`).join(", ")}, primary key (id))`);
  }
  return db;
}

/** 这几个路径所在的 git 提交；它们有没提交的改动时带上“+改动”。paths 是相对仓库根目录的路径。
 * 取不到提交（还没有提交、不在 git 里）时写“无提交”，不让生成停下。 */
export function codeVersion(paths: string[]): string {
  const git = (...args: string[]) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  let head: string;
  try {
    head = git("rev-parse", "--short", "HEAD");
  } catch {
    return "无提交";
  }
  return head + (git("status", "--porcelain", "--", ...paths) ? "+改动" : "");
}

export function textHash(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex").slice(0, 8);
}

/** 用量按原来 models.py 写的先后：input、output、cache_read、thinking、cache_creation，没有的不列 */
export function orderedUsage(usage: Usage): Record<string, number> {
  const u = usage as Record<string, number | undefined>;
  const order = ["input_tokens", "output_tokens", "cache_read_input_tokens", "thinking_tokens", "cache_creation_input_tokens"];
  const out: Record<string, number> = {};
  for (const k of [...order, ...Object.keys(u).filter((k) => !order.includes(k))]) if (u[k] !== undefined && u[k] !== null) out[k] = u[k]!;
  return out;
}

/** 用量换成调用记录里的样子：input、output 去掉 _tokens，别的原样，思考的 token 单列（RecordCall 的 usage 和 thinking_tokens） */
export function recordUsage(usage: Usage): { usage: Record<string, number>; thinking_tokens: number | null } {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(orderedUsage(usage))) {
    if (k === "thinking_tokens") continue;
    out[k === "input_tokens" || k === "output_tokens" ? k.replace(/_tokens$/, "") : k] = v;
  }
  return { usage: out, thinking_tokens: usage.thinking_tokens ?? null };
}

/** 存一条记录，返回它的 id。记不上不影响试跑，返回 null。 */
export function save(record: NewRecord): string | null {
  const id = randomUUID().replaceAll("-", "");
  const row: Record<string, unknown> = { ...record, id };
  const values = COLUMNS.map((c) => {
    const v = row[c];
    if (IN_JSON.has(c)) return JSON.stringify(v ?? null);
    if (HEAD.includes(c)) return v === undefined || v === null || v === "" ? null : String(v);
    return (v ?? null) as string | number | null;
  });
  try {
    open().prepare(`insert or replace into records (${COLUMNS.map((c) => `"${c}"`).join(", ")}) values (${COLUMNS.map(() => "?").join(", ")})`).run(...values);
    return id;
  } catch (error) {
    console.error(`调用记录没存上：${error}`);
    return null;
  }
}

/** 读出来的一行：JSON 的几列解开，seconds 换成数 */
function parseRow(row: Record<string, unknown>): CallRecord {
  const out: Record<string, unknown> = { ...row };
  for (const c of IN_JSON) if (c in row) out[c] = row[c] == null ? null : JSON.parse(String(row[c]));
  if (row.seconds != null) out.seconds = Number(row.seconds);
  return out as unknown as CallRecord;
}

/** 一个案子（案子目录的名字）的全部调用记录，按时间先后；不带每次调用的用户消息和输出（calls），要看全部用 getRecord */
export function caseRecords(caseName: string): Omit<CallRecord, "calls">[] {
  const columns = COLUMNS.filter((c) => c !== "calls").map((c) => `"${c}"`).join(", ");
  return open().prepare(`select ${columns} from records where "case" = ? order by time`).all(caseName).map((row) => parseRow(row as Record<string, unknown>));
}

/** 一个案子里写对话的每一次调用各交回了几句（调用记录的 id → 句数），不用把整条记录读出来。交回的不是句子的不在里面 */
export function dialogueTurnCounts(caseName: string): Map<string, number> {
  const rows = open().prepare(`select id, json_array_length(calls, '$[#-1].output.turns') as n from records where "case" = ? and step = 'dialogue'`).all(caseName);
  return new Map(rows.filter((r) => r.n != null).map((r) => [String(r.id), Number(r.n)]));
}

/** 按 id 取一条的全部内容，id 写前几位就行；没有、或者前几位对上不止一条，返回 null */
export function getRecord(id: string): CallRecord | null {
  if (!/^[0-9a-f]+$/.test(id)) return null;
  const rows = open().prepare(`select * from records where id like ? limit 2`).all(`${id}%`);
  return rows.length === 1 ? parseRow(rows[0] as Record<string, unknown>) : null;
}
