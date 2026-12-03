/**
 * 能用的模型清单：Claude 的短名，和 OpenAI 兼容接口的模型各自怎么连、思考怎么传、输出结构怎么交。
 * 怎么调在 model.ts。从原来 Python 版的 models.py 的 OPENAI_COMPATIBLE 搬过来（2026-11-17），各家模型的脾气记在每一项的注释里。
 *
 * 加一个 OpenAI 兼容接口的模型：在 OPENAI_COMPATIBLE 里加一项。密钥不写在这里，用 secrets.ts 按名字从环境变量取。
 */
import type { Effort } from "./model.js";

/** Claude 的短名 -> Anthropic API 上的模型名。不在这里的名字原样当模型名用 */
export const CLAUDE: Record<string, string> = {
  haiku: "claude-haiku-5-5", sonnet: "claude-sonnet-5-5", opus: "claude-opus-5-5",
};

/**
 * 走本机 Claude Code 登录（用户的订阅）的 Claude：名字 -> 模型名。用 Claude Agent SDK 调，不花 API 的钱，
 * 用的是订阅的额度。2026-11-13 试过整条流程走 Claude Code 登录，连着跑一小时左右会被限流（403），
 * 所以只给一案一次的写案例说明用（2026-11-20 用户定：骨架用订阅里更好的模型写），后面三步还走 API。
 */
export const CLAUDE_CODE: Record<string, string> = {
  "sub-haiku": "claude-haiku-5-5", "sub-sonnet": "claude-sonnet-5-5", "sub-opus": "claude-opus-5-5",
};

/** 交回来由程序查的时候不卡的约束（字数、条数、取值范围写在字段说明里给模型看），只查必填、类型、可选值 */
export const LOOSE = ["maxLength", "minLength", "minItems", "maxItems", "uniqueItems", "minimum", "maximum"];

export interface Compatible {
  baseURL: string;
  /** 对方服务里的模型名，不给就是清单里的名字 */
  model?: string;
  /** API key 的密钥名 */
  apiKey: string;
  /** 额外的请求头 -> 密钥名 */
  headers?: Record<string, string>;
  /** 缺密钥时告诉人怎么补上 */
  hint?: string;
  /** 思考等级只认这几档，别的报错 */
  efforts: Effort[];
  /**
   * 思考的开关和等级怎么传：
   *  template（默认）放在对话模板参数 chat_template_kwargs 里（enable_thinking、reasoning_effort）；
   *  param 是 thinking: {type: enabled|disabled} 加 reasoning_effort（智谱、DeepSeek）；
   *  enable 是 enable_thinking 加 reasoning_effort（千问平台、魔搭）
   */
  thinking?: "template" | "param" | "enable";
  /** 思考关不掉，要关就报错 */
  alwaysThinks?: boolean;
  /**
   * 要输出结构时怎么交：native（默认）按输出结构交（json_schema）；
   * prompted 是接口不认输出结构，把结构写进系统提示词、只要求交 JSON（json_object），交回来由程序按结构查（字数、条数不卡）
   */
  output?: "native" | "prompted";
  /** 接口不认的 schema 关键字：发之前去掉，交回来由程序按完整的结构查 */
  unsupported?: string[];
  /**
   * 和 Claude 一样的宽松做法：发之前去掉 LOOSE 那几样，交回来也只查必填、类型、可选值。
   * 只有 deepseek-flash-ark 是这样（搬清单之前 TS 里就这么调它，原来 Python 版的 models.py 是整份结构发过去、交回来不查）
   */
  lenient?: boolean;
  /** 发 max_tokens（开思考 16000，不开 4000）。原来 Python 版的 models.py 不发，只有 deepseek-flash-ark 照搬清单之前的 TS 做法发 */
  maxTokens?: boolean;
  /** 按输出结构交时带 strict: true。原来 Python 版的 models.py 发的是 false，只有 deepseek-flash-ark 照搬清单之前的 TS 做法发 true */
  strict?: boolean;
}

export const OPENAI_COMPATIBLE: Record<string, Compatible> = {
  // 智谱开放平台上的 GLM（open.bigmodel.cn 的 OpenAI 兼容接口）。2026-11-14 实测：一直思考，关思考会报 400；
  // 思考等级用 reasoning_effort，只认 low、high、max（low、high 都只想几十到一百多个 token，max 一下想上千）
  "glm-5.3-flash": {
    baseURL: "https://open.bigmodel.cn/api/paas/v4/",
    apiKey: "ZHIPU_API_KEY",
    hint: "智谱开放平台的 API key",
    efforts: ["low", "high", "max"],
    thinking: "param",
    alwaysThinks: true,
  },
  // 千问平台（阿里云）上的 qwen3.8-flash：基于开源的 Qwen3.8-Flash-Next 改的正式版，权重是不是一样官方没说。
  // 地址照千问给的示例（北京）；思考用 enable_thinking 开关，2026-11-14 实测关掉能正常回答
  "qwen3.8-flash": {
    baseURL: "https://cn-beijing.maas.qianwenaiapi.com/compatible-mode/v1",
    apiKey: "DASHSCOPE_API_KEY",
    hint: "千问平台的 API key",
    efforts: ["low", "medium", "xhigh"],
    thinking: "enable",
    unsupported: ["uniqueItems"], // 数组上带 uniqueItems 会报 400（2026-11-14 实测）
  },
  // 魔搭（ModelScope）API 推理上的 Qwen3.8-Flash-Next，就是开源的那份权重（千问平台上只有基于它改的正式版 qwen3.8-flash）。
  // 令牌要魔搭账号绑定阿里云并实名才有免费额度。思考开关、等级按模型卡写的 enable_thinking、reasoning_effort，接口认不认还没实测
  "qwen3.8-flash-next": {
    baseURL: "https://api-inference.modelscope.cn/v1",
    model: "Qwen/Qwen3.8-Flash-Next",
    apiKey: "MODELSCOPE_API_KEY",
    hint: "魔搭的访问令牌",
    efforts: ["low", "medium", "xhigh"],
    thinking: "enable",
  },
  // DeepSeek 官方接口（api.deepseek.com）。2026-11-14 实测：默认思考，认 reasoning_effort；
  // 不认按输出结构交（json_schema 报 400），只认交 JSON（json_object），所以用 prompted
  "deepseek-flash": {
    baseURL: "https://api.deepseek.com",
    apiKey: "DEEPSEEK_API_KEY",
    hint: "DeepSeek 开放平台的 API key",
    efforts: ["low", "high", "max"],
    thinking: "param",
    output: "prompted",
  },
  // 火山方舟上的 DeepSeek（不是官方接口）。
  // 2026-11-17 实测：思考能关（thinking disabled，思考 0 token）；reasoning_effort 认 low、high、max，
  // low 和 high 都只想一百多个 token，max 一千多；和官方接口不一样，按输出结构交（json_schema）是认的
  "deepseek-flash-ark": {
    baseURL: "https://ark.cn-beijing.volces.com/api/v3",
    model: "deepseek-v4-1-flash-economy-261017",
    apiKey: "ARK_API_KEY",
    hint: "火山方舟的 API key",
    efforts: ["low", "high", "max"],
    thinking: "param",
    lenient: true,
    maxTokens: true,
    strict: true,
  },
};
