/**
 * 调模型、调用记录的数据长什么样。只有类型，不 import 别的文件。
 */

export type Effort = "low" | "medium" | "high" | "xhigh" | "max";

/** 怎么调模型：哪个模型、思考等级、思考开没开 */
export interface How { model: string; effort: Effort; thinking: boolean }

/** 一次调用用了多少 token；模型没报的不写 */
export interface Usage {
  input_tokens?: number; output_tokens?: number; thinking_tokens?: number;
  cache_read_input_tokens?: number; cache_creation_input_tokens?: number;
}

/** 调用记录里记的思考开没开（How 的 thinking 写成 on、off） */
export type Thinking = "on" | "off";

/** 调用记录里的一次模型调用。以前检查没通过会带着问题重做，旧记录里可能有几次 */
export interface RecordCall {
  /** 发给模型的用户消息 */
  user: string;
  output: unknown;
  seconds: number | null;
  model?: string;
  /** 记的时候 input、output 去掉了 _tokens，思考的 token 单列在 thinking_tokens */
  usage?: Record<string, number>;
  /** 读出来时由 usage.output 补上 */
  output_tokens?: number | null;
  /** 输出 token 里有多少是思考；旧记录没有记 */
  thinking_tokens?: number | null;
  /** 模型想的内容，开思考、接口交回来了才有；旧记录没有记 */
  thinking_text?: string;
  cost: number | null;
}

/** 一条调用记录的简况：某一步做了一次 */
export interface RecordBrief {
  /** 存的地方给的编号。页面上和对话里说“哪一次”都用它的前 8 位（shortId） */
  id: string;
  /** 步骤的名字，如 setting、dialogue */
  step: string;
  /** 案子目录的名字 */
  case: string | null;
  call: string | null;
  session: string | null;
  key: string | null;
  commit: string | null;
  system_hash: string | null;
  model: string | null;
  effort: string | null;
  /** 旧记录没记就是 null */
  thinking: Thinking | null;
  time: string;
  seconds: number | null;
}

/** 一条调用记录的全部内容 */
export interface CallRecord extends RecordBrief {
  system: string;
  /** 输出结构；旧记录没存就是 null */
  schema: unknown;
  calls: RecordCall[];
}

/** 存一条记录时给的：id 由存的地方编，没有的字段可以不写 */
export type NewRecord = Partial<Omit<CallRecord, "id" | "calls">> & Pick<CallRecord, "step" | "time" | "calls">;

/** 一条记录在页面上和对话里的叫法：id 的前 8 位 */
export const shortId = (id: string) => id.slice(0, 8);
