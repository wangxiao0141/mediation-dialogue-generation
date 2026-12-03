/**
 * 调模型，三种：
 *  - Claude：走 Anthropic API（Vercel AI SDK 加 @ai-sdk/anthropic），不走 Claude Code 的登录。短名 haiku、sonnet、opus 也认。
 *  - 走订阅的 Claude（sub-haiku、sub-sonnet、sub-opus）：用 Claude Agent SDK 调本机 Claude Code，用它登录的账号（订阅），
 *    不带 API key、不给工具、不读任何设置和 CLAUDE.md，系统提示词整个换成这一步的提示词，按输出结构交。只给写案例说明用，见 models.ts。
 *  - OpenAI 兼容接口的模型（@ai-sdk/openai-compatible）：智谱的 GLM、千问平台、魔搭、
 *    DeepSeek 官方和火山方舟上的 DeepSeek。清单和各家的脾气在 models.ts，2026-11-17 从原来 Python 版的 models.py 搬过来。
 *
 * 2026-11-13 用户定的：批量跑走 API，Claude Code 的登录连着跑一小时左右会被限流（403）。
 * 密钥都用 secrets.ts 按名字从环境变量取，Anthropic 的是 ANTHROPIC_API_KEY。
 *
 * Haiku 5.5 在 API 上思考可以关（effort 在 high 及以下）；开思考是 adaptive，深浅只能靠 effort 调。
 * OpenAI 兼容接口的模型一律用流式（streamText），读完再取最终结果，免得回得久的时候连接被中间的代理断开。
 * 输出结构：schema 给 null 就不要输出结构，交回模型回复的文字。给了的话，Claude 和火山方舟上的 DeepSeek 发之前去掉
 * maxLength、minItems 这类约束，交回来只查必填、类型和可选值（字数写在字段说明里给模型看，不卡）；别的模型照 models.ts 里写的
 * 去掉接口不认的关键字（unsupported），或者把结构写进提示词只要求交 JSON（prompted），交回来由程序查。
 */
import { tmpdir } from "node:os";
import { createAnthropic, type AnthropicLanguageModelOptions } from "@ai-sdk/anthropic";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { query, type SDKResultMessage } from "@anthropic-ai/claude-agent-sdk";
import { generateText, jsonSchema, Output, streamText, type LanguageModelUsage, type SystemModelMessage } from "ai";
import { Ajv } from "ajv";
import { secret } from "./secrets.js";
import { CLAUDE, CLAUDE_CODE, LOOSE, OPENAI_COMPATIBLE, type Compatible } from "./models.js";
import type { How, Usage } from "./types.js";

export type { Effort, How, Usage } from "./types.js";

export interface Reply {
  /** 用了输出结构时是解析好的结果；schema 是 null 时是模型回复的文字 */
  output: unknown;
  usage: Usage;
  model: string;
  cost: number | null;
  /** 模型想的内容：接口把它和答案分开交回来时才有（Claude 交的是摘要） */
  thinking?: string;
}

// 每百万 token 的美元价（输入、输出）
const PRICE: Record<string, [number, number]> = {
  "claude-haiku-5-5": [0.1, 0.5], "claude-sonnet-5-5": [2, 10], "claude-opus-5-5": [4, 20],
};

/** 去掉这几样关键字（默认是 LOOSE：字数、条数、取值范围），$schema 总是去掉；和原来 Python 版的 models.py 的 loose 一样 */
export function loose(schema: unknown, keys: readonly string[] = LOOSE): unknown {
  if (Array.isArray(schema)) return schema.map((x) => loose(x, keys));
  if (schema && typeof schema === "object") {
    return Object.fromEntries(Object.entries(schema)
      .filter(([k]) => k !== "$schema" && !keys.includes(k)).map(([k, v]) => [k, loose(v, keys)]));
  }
  return schema;
}

let anthropic: ReturnType<typeof createAnthropic> | undefined;
const compatible = new Map<string, ReturnType<typeof createOpenAICompatible>>();
const ajv = new Ajv({ strict: false, allErrors: true });
// 放请求里额外字段的 providerOptions 键名，就是 createOpenAICompatible 的 name
const NAME = "compatible";

/** 调一次模型的函数的样子。各处拿它当参数传，测试时换成假的。 */
export type Model = (user: string, system: string, schema: object | null, how: How) => Promise<Reply>;

export async function call(user: string, system: string, schema: object | null, how: How): Promise<Reply> {
  const other = OPENAI_COMPATIBLE[how.model];
  if (other) return callCompatible(user, system, schema, how, other);
  if (CLAUDE_CODE[how.model]) return callClaudeCode(user, system, schema, how, CLAUDE_CODE[how.model]);
  return callClaude(user, system, schema, how);
}

function check(output: unknown, schema: unknown) {
  const ok = ajv.compile(schema as object);
  if (!ok(output)) {
    throw new Error("输出不合结构：" + (ok.errors ?? []).slice(0, 3).map((e) => `${e.instancePath} ${e.message}`).join("；"));
  }
}

async function callClaude(user: string, system: string, schema: object | null, how: How): Promise<Reply> {
  const model = CLAUDE[how.model] ?? how.model;
  anthropic ??= createAnthropic({ apiKey: secret("ANTHROPIC_API_KEY") });
  const sent = schema === null ? null : loose(schema) as Parameters<typeof jsonSchema>[0];
  const result = await generateText({
    model: anthropic(model),
    providerOptions: {
      anthropic: {
        effort: how.effort,
        thinking: how.thinking ? { type: "adaptive" } : { type: "disabled" },
        structuredOutputMode: "outputFormat",
      } satisfies AnthropicLanguageModelOptions,
    },
    instructions: system,
    prompt: user,
    // 一场对话要谈一个小时上下，一万多字，JSON 带上说话人和情绪要两三万 token；haiku 5.5 最多能出 128K
    // 一场对话要谈一个小时上下，一万多字，JSON 带上说话人和情绪要两三万 token；haiku 5.5 最多能出 128K
    maxOutputTokens: how.thinking ? 64000 : 48000,
    maxRetries: 3,
    ...(sent ? { output: Output.object({ schema: jsonSchema(sent) }) } : {}),
  });
  if (result.finishReason !== "stop") throw new Error(`模型没有正常交回：${result.finishReason}`);
  const output = sent ? result.output : result.text;
  if (sent) check(output, sent);
  const u = result.usage;
  const price = PRICE[model];
  return {
    output,
    usage: {
      ...usage(u, how),
      ...(u.inputTokenDetails?.cacheWriteTokens ? { cache_creation_input_tokens: u.inputTokenDetails.cacheWriteTokens } : {}),
    },
    model: result.response.modelId ?? model,
    cost: price ? ((u.inputTokens ?? 0) * price[0] + (u.outputTokens ?? 0) * price[1]) / 1e6 : null,
    ...(result.reasoningText ? { thinking: result.reasoningText } : {}),
  };
}

/**
 * 走订阅调 Claude：Claude Agent SDK 起本机的 Claude Code，用它登录的账号。环境里去掉 API key（有的话 Claude Code 会改用它、按 API 计费）
 * 和嵌套会话的标记；不给工具，不接本机配的 MCP、插件和 Chrome，不读设置和 CLAUDE.md（settingSources 为空，工作目录放在临时目录），系统提示词整个换掉。
 * 花的是订阅额度，记成 0 美元。
 */
async function callClaudeCode(user: string, system: string, schema: object | null, how: How, model: string): Promise<Reply> {
  const sent = schema === null ? null : loose(schema) as Record<string, unknown>;
  const { ANTHROPIC_API_KEY: _key, ANTHROPIC_AUTH_TOKEN: _token, CLAUDECODE: _nested, ...env } = process.env;
  let result: SDKResultMessage | null = null;
  try {
    for await (const message of query({
      prompt: user,
      options: {
        model, systemPrompt: system, tools: [], settingSources: [], mcpServers: {}, strictMcpConfig: true, plugins: [], cwd: tmpdir(), env,
        extraArgs: { "no-chrome": null, "no-session-persistence": null }, // 不接 Chrome 那一套工具；一次调用不留会话文件
        thinking: how.thinking ? { type: "adaptive" } : { type: "disabled" }, effort: how.effort,
        ...(sent ? { outputFormat: { type: "json_schema" as const, schema: sent } } : {}),
      },
    })) {
      if (message.type === "result") result = message;
    }
  } catch (error) {
    if (!result) throw error; // 没交回结果就出错的（没登录、网络），原样报
  }
  if (!result) throw new Error("模型没有正常交回：Claude Code 没有交回结果");
  if (result.subtype !== "success") throw new Error(`模型没有正常交回：${result.subtype} ${result.errors.join("；")}`);
  const output = sent ? result.structured_output : result.result;
  if (sent && output === undefined) throw new Error("模型没有正常交回：没有按输出结构交回");
  if (sent) check(output, sent);
  const u = result.usage;
  return {
    output,
    usage: {
      input_tokens: u.input_tokens, output_tokens: u.output_tokens,
      ...(u.cache_read_input_tokens ? { cache_read_input_tokens: u.cache_read_input_tokens } : {}),
      ...(u.cache_creation_input_tokens ? { cache_creation_input_tokens: u.cache_creation_input_tokens } : {}),
    },
    model: Object.keys(result.modelUsage ?? {})[0] ?? model,
    cost: 0,
  };
}

/** 各家都有的几项用量。思考的 token 数：接口没报就不写（关思考时写 0） */
function usage(u: LanguageModelUsage, how: How, reported = true): Reply["usage"] {
  return {
    input_tokens: u.inputTokens, output_tokens: u.outputTokens,
    thinking_tokens: (reported ? u.outputTokenDetails?.reasoningTokens : undefined) ?? (how.thinking ? undefined : 0),
    ...(u.inputTokenDetails?.cacheReadTokens ? { cache_read_input_tokens: u.inputTokenDetails.cacheReadTokens } : {}),
  };
}

/** 思考的开关和等级放进请求的哪几个字段 */
function thinkingFields(how: How, other: Compatible): Record<string, unknown> {
  if (how.thinking && !other.efforts.includes(how.effort)) {
    throw new Error(other.efforts.length
      ? `${how.model} 的思考等级只有 ${other.efforts.join("、")}，没有 ${how.effort}`
      : `${how.model} 的思考等级没有核实过，现在只能关思考用`);
  }
  if (!how.thinking && other.alwaysThinks) throw new Error(`${how.model} 一直思考，关不掉。要它少想，用 effort low`);
  const effort = how.thinking ? { reasoning_effort: how.effort } : {};
  switch (other.thinking ?? "template") {
    case "param": return { thinking: { type: how.thinking ? "enabled" : "disabled" }, ...effort };
    case "enable": return { enable_thinking: how.thinking, ...effort };
    case "template": return { chat_template_kwargs: { enable_thinking: how.thinking, ...effort } };
  }
}

function provider(name: string, other: Compatible) {
  if (!compatible.has(name)) {
    compatible.set(name, createOpenAICompatible({
      name: NAME, baseURL: other.baseURL,
      apiKey: secret(other.apiKey, other.hint),
      headers: Object.fromEntries(Object.entries(other.headers ?? {}).map(([header, key]) => [header, secret(key, other.hint)])),
      supportsStructuredOutputs: true,
      includeUsage: true, // 流式时要它在最后一块里报用量
    }));
  }
  return compatible.get(name)!;
}

/** 和 pydantic-ai 的 PromptedOutput 一样的说法：接口不认输出结构时，把结构写进系统提示词 */
function promptedInstruction(schema: unknown): string {
  return "\nAlways respond with a JSON object that's compatible with this schema:\n\n"
    + JSON.stringify({ ...(schema as object), title: "output" })
    + "\n\nDon't include any text or Markdown fencing before or after.\n";
}

async function callCompatible(user: string, system: string, schema: object | null, how: How, other: Compatible): Promise<Reply> {
  const prompted = schema !== null && other.output === "prompted";
  // 发出去的结构：宽松的去掉 LOOSE；别的只去掉接口不认的（unsupported）
  const sent = schema === null ? null : loose(schema, other.lenient ? LOOSE : other.unsupported ?? []) as Parameters<typeof jsonSchema>[0];
  // 交回来拿什么查：宽松的和 prompted 只查必填、类型、可选值；去掉过关键字的按完整的结构查；接口全按结构约束了的不查
  const checkWith = schema === null ? null
    : other.lenient || prompted ? loose(schema)
    : other.unsupported?.length ? loose(schema, []) : null;

  const instructions: SystemModelMessage[] = [
    ...(system ? [{ role: "system" as const, content: system }] : []),
    ...(prompted ? [{ role: "system" as const, content: promptedInstruction(sent) }] : []),
  ];
  const result = streamText({
    model: provider(how.model, other)(other.model ?? how.model),
    providerOptions: {
      [NAME]: {
        ...thinkingFields(how, other),
        // 不是这个包认识的字段会原样放进请求里；response_format 写在这里会盖掉它自己生成的
        ...(prompted ? { response_format: { type: "json_object" } } : {}),
        ...(sent && !prompted ? { strictJsonSchema: other.strict ?? false } : {}),
      },
    },
    ...(instructions.length ? { instructions } : {}),
    prompt: user,
    ...(other.maxTokens ? { maxOutputTokens: how.thinking ? 16000 : 4000 } : {}),
    maxRetries: 3,
    ...(sent && !prompted ? { output: Output.object({ schema: jsonSchema(sent), name: "output" }) } : {}),
    // 不让它自己把错误连同响应头（里面有 Cloudflare 的登录 cookie）打到终端；错误在下面读流时抛出去
    onError: () => {},
  });
  // 读完整个流；出错的那一块直接抛出去
  for await (const part of result.fullStream) {
    if (part.type === "error") throw part.error;
  }
  const finishReason = await result.finishReason;
  if (finishReason !== "stop") throw new Error(`模型没有正常交回：${finishReason}`);
  const text = await result.text;
  const output = schema === null ? text : prompted ? parseJson(text) : await result.output;
  if (checkWith) check(output, checkWith);
  const u = await result.usage;
  // 接口没报思考的 token 数时，这个包会写成 0；看原始的用量分清是 0 还是没报
  const raw = u.raw as { completion_tokens_details?: { reasoning_tokens?: number } } | undefined;
  const reported = raw === undefined || raw.completion_tokens_details?.reasoning_tokens != null;
  const thinking = await result.reasoningText;
  return {
    output, usage: usage(u, how, reported), model: (await result.response).modelId ?? how.model, cost: null,
    ...(thinking ? { thinking } : {}),
  };
}

/** prompted 交回来的文字当 JSON 读；模型还是包了 ``` 的话剥掉 */
function parseJson(text: string): unknown {
  const fenced = text.trim().match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  try {
    return JSON.parse(fenced ? fenced[1] : text);
  } catch {
    throw new Error(`输出不是 JSON：${text.slice(0, 200)}`);
  }
}
