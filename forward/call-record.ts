/**
 * 调用记录：一次调用记一条（字段见 common/types.ts 的 NewRecord）。存在哪由 common/records.ts 管。
 */
import { basename, resolve } from "node:path";
import type { Reply } from "../common/model.js";
import { recordUsage } from "../common/records.js";
import { shortId, type NewRecord, type RecordCall, type Thinking } from "../common/types.js";

/** 怎么调模型：命令行上给的模型名、思考等级、思考开没开 */
export interface Settings { model: string; effort: string; thinking: Thinking }

/** 存记录、取提交号、算指纹：平时用 common/records.ts 的，测试时换掉 */
export interface RecordStore {
  save(record: NewRecord): string | null;
  codeVersion(): string;
  textHash(text: string): string;
}

const seconds = (ms: number) => Math.round(ms / 100) / 10;

/** 正在做的一步 */
export class StepRecord {
  private started = Date.now();
  private calls: RecordCall[] = [];
  private head: Omit<NewRecord, "time" | "calls">;

  constructor(private store: RecordStore, caseDir: string, step: string, sid: number | null, call: string,
    private system: string, settings: Settings, private schema: unknown, private print: (line: string) => void) {
    this.head = {
      step, case: basename(resolve(caseDir)), call, session: sid ? String(sid) : null, key: null,
      commit: store.codeVersion(),
      system_hash: store.textHash(system + JSON.stringify(schema)), // 字段说明写在输出结构里，改了它也算换了一版
      model: settings.model, effort: settings.effort, thinking: settings.thinking,
    } as Omit<NewRecord, "time" | "calls">;
  }

  /** 一次模型调用开始了；拿到结果后调用返回的函数记下回复和用量。 */
  call(user: string): (reply: Reply, output: unknown) => void {
    const started = Date.now();
    return (reply, output) => {
      this.calls.push({ user, output, seconds: seconds(Date.now() - started), model: reply.model, ...recordUsage(reply.usage), cost: reply.cost });
    };
  }

  finish(): void {
    if (!this.calls.length) return;
    const record: NewRecord = {
      ...this.head, time: new Date(this.started).toISOString(), seconds: seconds(Date.now() - this.started),
      system: this.system, schema: this.schema, calls: this.calls,
    } as NewRecord;
    const id = this.store.save(record);
    if (id) this.print(`  调用记录 ${shortId(id)}`);
  }
}
