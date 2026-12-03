/**
 * 页面（viewer/）和本地服务（serve.ts）之间的接口：给页面的数据长什么样只在这里定一份，两边共用（页面里写成 `@api`）。
 * 只有类型和几个不依赖别的文件的小函数，页面能直接 import。
 *
 *   GET /api/cases            CaseStatus[]    每个案子做到哪了
 *   GET /api/cases/<名字>      CaseView        一个案子的全部内容：案例说明、设定、每一场的情节和对话，和各步跑过的调用
 *   GET /api/records/<id>     RecordView      一条调用记录：系统提示词、用户消息、输出结构、交回的结果
 */

/** 一个案子做到哪了 */
export interface CaseStatus {
  case: string;
  folder: string;
  /** 没有案例说明 / 案例说明读不懂（出场的人那几行排得不对） / 还没做完 / 做完了 */
  state: "no-notes" | "bad-notes" | "running" | "done";
  done: number;
  total: number;
  /** 下一次调用，如 dialogue-第2场 */
  next: string | null;
  /** 案例说明哪里读不懂 */
  error?: string;
  /** 写好对话的每一场：几句、多少字 */
  sessions: { id: number; type: string; turns: number; chars: number }[];
}

/** 某一步跑过的一次调用。同一步重跑过就有好几次，新的在前 */
export interface Run {
  /** 调用记录的 id */
  id: string;
  time: string;
  seconds: number | null;
  /** 现在案子里的结果是不是这一次做出来的 */
  current: boolean;
  /** 这一次的系统提示词和现在的不一样；这一步现在没有了是 null */
  prompt_changed: boolean | null;
}

export interface PersonView {
  id: number;
  name: string;
  /** 角色的叫法：调解员、申请人、被申请人 */
  role: string;
  identity: string;
  /** 主持的人（调解员） */
  host: boolean;
  address?: string;
  speaking_style?: string;
  wants?: string;
}

/** 对话里的一句，带模拟的起止时间（秒，相对本场开始） */
export interface TurnView {
  speaker: number;
  text: string;
  start: number;
  end: number;
}

/** 一场对话分开写的一段：写的是第几到第几个回合，写出来的是第几到第几句（都从 1 起，含两头） */
export interface SegmentView {
  n: number;
  rounds: [number, number];
  /** 对不上调用记录时不知道哪几句是这一段写的，是 null */
  turns: [number, number] | null;
  runs: Run[];
}

export interface SessionView {
  id: number;
  /** 哪一种的叫法：申请人背靠背、面对面 */
  type: string;
  present: number[];
  background: string;
  outline: string;
  /** 这一场谈几分钟（程序定的） */
  minutes: number;
  /** 情节：一个回合一条 */
  story: string[];
  story_runs: Run[];
  chars: number;
  turns: TurnView[];
  segments: SegmentView[];
}

export interface CaseView {
  status: CaseStatus;
  notes: string;
  notes_runs: Run[];
  people: PersonView[];
  /** 案情：一行一件事；还没有设定是 null */
  timeline: string[] | null;
  setting_runs: Run[];
  sessions: SessionView[];
}

/** 输出结构（JSON Schema）里的一个节点 */
export interface SchemaNode {
  type?: string;
  title?: string;
  description?: string;
  enum?: unknown[];
  maxLength?: number;
  minItems?: number;
  maxItems?: number;
  minimum?: number;
  maximum?: number;
  pattern?: string;
  required?: string[];
  properties?: Record<string, SchemaNode>;
  items?: SchemaNode;
  anyOf?: SchemaNode[];
}

/** 一条调用记录给页面看的样子。用户消息按【小节】切开了 */
export interface RecordView {
  id: string;
  step: string;
  case: string | null;
  session: string | null;
  model: string | null;
  effort: string | null;
  time: string;
  commit: string | null;
  system: string;
  schema: SchemaNode | null;
  user: { title: string; body: string }[];
  output: unknown;
  seconds: number | null;
  input_tokens: number | null;
  output_tokens: number | null;
  thinking_tokens: number | null;
  thinking_text: string | null;
  cost: number | null;
}

/** 步骤的叫法 */
export const STEP_LABELS: Record<string, string> = { notes: "案例说明", setting: "设定", story: "情节", dialogue: "对话" };

/** 一条记录在页面上和对话里的叫法：id 的前 8 位 */
export const shortId = (id: string) => id.slice(0, 8);
