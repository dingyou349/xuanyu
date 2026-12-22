import type { ModelRoute, ModelRouteSlot } from "../ai/modelRouting";
import type { AnthropicAuthStyle, buildNativeRequest, nativeProvider } from "../ai/nativeProviders";
import type { ModelStreamControls } from "../ai/modelSse";
import type { UpstreamModelMetadata } from "../ai/providerTelemetry";

export interface StreamUsageTelemetry {
  promptTokens?: number;
  completionTokens?: number;
  reasoningTokens?: number;
  totalTokens?: number;
  estimated?: boolean;
}

export type AiMode = "platform" | "custom" | "server";
export type ThinkingLevel = "off" | "default" | "low" | "medium" | "high" | "xhigh" | "max";

export interface ChatSampling {
  temperature: number | null;
  topP: number | null;
  stopSequences?: string[];
  frequencyPenalty?: number | null;
  presencePenalty?: number | null;
  jsonOutput?: boolean;
  thinkingLevel?: ThinkingLevel;
}

export interface CustomApiConfig {
  providerPreset:
    | "deepseek"
    | "siliconflow"
    | "openai"
    | "openai-responses"
    | "anthropic"
    | "gemini"
    | "qwen"
    | "moonshot"
    | "ollama"
    | "custom";
  endpoint: string;
  apiKey: string;
  model: string;
  temperature: number;
  maxTokens: number;
  /** Optional auth header strategy for Anthropic-compatible endpoints (defaults to standard `x-api-key`). */
  authStyle?: AnthropicAuthStyle;
  extraHeadersJson?: string;
  extraBodyJson?: string;
  requestTimeoutMs?: number;
  streamStallMs?: number;
  streamMaxMs?: number;
  /** v3.12 utility slot: explicit short calls only; empty model follows main. */
  utility?: { model?: string; temperature?: number; maxTokens?: number };
}

export interface PresetDef {
  label: string;
  endpoint: string;
  defaultModel: string;
  suggestedModels: string[];
  docUrl?: string;
}

export const API_PRESETS: Record<CustomApiConfig["providerPreset"], PresetDef> = {
  deepseek: {
    label: "DeepSeek 官方 API",
    endpoint: "https://api.deepseek.com/v1",
    defaultModel: "deepseek-chat",
    suggestedModels: ["deepseek-chat", "deepseek-reasoner"],
    docUrl: "https://platform.deepseek.com/api_keys",
  },
  siliconflow: {
    label: "硅基流动 (SiliconFlow)",
    endpoint: "https://api.siliconflow.cn/v1",
    defaultModel: "deepseek-ai/DeepSeek-V3",
    suggestedModels: [
      "deepseek-ai/DeepSeek-V3",
      "deepseek-ai/DeepSeek-R1",
      "Qwen/Qwen2.5-72B-Instruct",
      "internlm/internlm2_5-20b-chat",
    ],
    docUrl: "https://cloud.siliconflow.cn/account/ak",
  },
  openai: {
    label: "OpenAI 官方 / 兼容中转",
    endpoint: "https://api.openai.com/v1",
    defaultModel: "gpt-4o",
    suggestedModels: ["gpt-4o", "gpt-4o-mini", "o1", "o3-mini"],
    docUrl: "https://platform.openai.com/api-keys",
  },
  "openai-responses": {
    label: "OpenAI Responses 兼容服务",
    endpoint: "",
    defaultModel: "",
    suggestedModels: ["gpt-4o", "gpt-4o-mini", "o3-mini", "o4-mini"],
    docUrl: "https://platform.openai.com/api-keys",
  },
  anthropic: {
    label: "Anthropic 原生 / 兼容服务",
    endpoint: "https://api.anthropic.com",
    defaultModel: "claude-sonnet-4-5",
    suggestedModels: ["claude-sonnet-4-5", "claude-opus-4-1", "claude-3-7-sonnet-latest"],
    docUrl: "https://console.anthropic.com/settings/keys",
  },
  gemini: {
    label: "Gemini 原生服务",
    endpoint: "https://generativelanguage.googleapis.com/v1beta",
    defaultModel: "gemini-3.8-flash",
    suggestedModels: ["gemini-3.8-flash", "gemini-2.5-pro", "gemini-2.5-flash"],
    docUrl: "https://aistudio.google.com/apikey",
  },
  qwen: {
    label: "阿里通义千问 (百炼平台)",
    endpoint: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    defaultModel: "qwen-plus",
    suggestedModels: ["qwen-plus", "qwen-max", "qwen-turbo"],
    docUrl: "https://bailian.console.aliyun.com/?tab=model#/api-key",
  },
  moonshot: {
    label: "月之暗面 (Moonshot / Kimi)",
    endpoint: "https://api.moonshot.cn/v1",
    defaultModel: "moonshot-v1-8k",
    suggestedModels: ["moonshot-v1-8k", "moonshot-v1-32k", "kimi-k2-0711-preview"],
    docUrl: "https://platform.moonshot.cn/console/api-keys",
  },
  ollama: {
    label: "Ollama 本地私有模型",
    endpoint: "http://localhost:11434/v1",
    defaultModel: "deepseek-r1:latest",
    suggestedModels: ["deepseek-r1:latest", "qwen2.5:latest", "llama3.3:latest"],
  },
  custom: {
    label: "自定义 OpenAI 兼容服务",
    endpoint: "",
    defaultModel: "",
    suggestedModels: [],
  },
};

export const MODE_STORAGE_KEY = "xuanyu.ai.mode";
export const CUSTOM_CFG_STORAGE_KEY = "xuanyu.ai.custom_config";
// Keep the original key so a successful v2 write replaces the v1 data atomically.
export const CUSTOM_PROFILES_STORAGE_KEY = "xuanyu.ai.custom_profiles.v1";
export const SESSIONS_STORAGE_KEY = "xuanyu.ai.sessions.v2";

export interface CustomApiProfile {
  id: string;
  name: string;
  config: CustomApiConfig;
  models: string[];
}

export interface CustomModelSelection {
  providerId: string;
  modelId: string;
  legacyFinal?: true;
}

export interface CustomApiProfiles {
  version: 2;
  selection: CustomModelSelection | null;
  profiles: CustomApiProfile[];
}

export interface CustomApiProfilesRead {
  valid: boolean;
  state: CustomApiProfiles;
  snapshot: string;
  legacyRetained: boolean;
}

export interface DetectedLocalAiProvider {
  name: string;
  endpoint: string;
  protocol: CustomApiConfig["providerPreset"];
  models: string[];
}

export interface ChatMessageModelInfo {
  provider: AiMode;
  model?: string;
  providerName?: string;
  providerIcon?: import("../../../shared/ai/provider-setup").ProviderIcon;
  providerId?: string;
  durationMs?: number;
  reasoningDurationMs?: number;
  firstTokenMs?: number;
  promptTokens?: number;
  completionTokens?: number;
  reasoningTokens?: number;
  tokensPerSecond?: number;
  usageEstimated?: boolean;
}

export interface ChatMessageVariant {
  id: string;
  content: string;
  reasoning?: string;
  createdAt: number;
  modelInfo?: ChatMessageModelInfo;
  agentSteps?: { label: string; state: "sent" | "approved" | "denied" | "error" }[];
  partial?: boolean;
  interruption?: ChatMessage["interruption"];
  errorDetail?: string;
  /** Optional turn provenance light index for per-variant transparency. */
  provenance?: import("../ai/provenanceContracts").TurnProvenanceRecord;
}

export interface ChatMessage {
  agentSteps?: { label: string; state: "sent" | "approved" | "denied" | "error" }[];
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  reasoning?: string;
  /** This answer ended before completion. Older messages may only have this flag. */
  partial?: boolean;
  interruption?: {
    userId: string;
    state: "failed" | "partial" | "stopped" | "uncertain" | "invalidated";
    askMode?: import("../ai/AiAgentModeMenu").AskMode;
    annualYear?: number;
  };
  /** Raw diagnostic string captured on turn failure to power inline plain-Chinese recovery actions. */
  errorDetail?: string;
  createdAt: number;
  /** Immutable display labels for the sources actually attached to this turn. */
  mountedSources?: { self: string; partner?: string };
  /** Request source, model, brand, and duration captured at send/finish time; absent for older messages. */
  modelInfo?: ChatMessageModelInfo;
  /** Regenerated / cross-model alternative replies (`< 1/2 >` switcher). Top-level fields always mirror the active variant. */
  variants?: ChatMessageVariant[];
  activeVariantIndex?: number;
  turnContext?: import("../ai/followupQuestions").AnswerContext;
  /** Comparison candidates remain with the message; only content enters later history. */
  comparison?: import("../ai/aiComparison").ComparisonData;
  /** Only the synthesized content is used in later turns. */
  orchestration?: import("../ai/orchestration").OrchestrationData;
  /** Review annotations and rewrite links remain with the conversation. */
  review?: import("../ai/aiReview").AnswerReview;
  rewriteOf?: string;
  supersededBy?: string;
  /** Turn provenance light index (chart premise, mounted layers, tool trace refs). */
  provenance?: import("../ai/provenanceContracts").TurnProvenanceRecord;
}

export interface ChatSession {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
  /** User-controlled organization flags, synchronized with the conversation. */
  favorite?: boolean;
  archived?: boolean;
  compact?: { summary: string; throughId: string; coveredCount: number; model: string; auto?: boolean; createdAt?: number };
  /** Optional personal instructions bound to this conversation. */
  persona?: string;
  /** References are identifiers for locally stored materials and bundles. */
  mountReferenceIds?: string[];
  sessionSystemPrompt?: string;
  /** Stable signature binding this conversation to a specific calculated chart. */
  sourceSignature?: string;
  /** The source conversation remains independent after a branch is created. */
  parentConversationId?: string;
  chartInfo?: {
    name: string;
    kind: string;
    techniques: string[];
  };
}

/** The server may already have sent the request; never replay it automatically. */
export class AiOutcomeUncertainError extends Error {
  constructor() {
    super("模型请求结果未知，可能已发送至上游；额度结算状态未确认。请先查看用量记录，勿重复发送。");
    this.name = "AiOutcomeUncertainError";
  }
}

/** The backend deterministically rejected the request before touching upstream or charging quota. */
export class AiPreDispatchError extends Error {
  readonly code: string;
  readonly status: number;
  readonly retryable: boolean;

  constructor(code: string, status: number, message: string, retryable: boolean) {
    super(message);
    this.name = "AiPreDispatchError";
    this.code = code;
    this.status = status;
    this.retryable = retryable;
  }
}

const PRE_DISPATCH_SERVER_ERRORS: Readonly<Record<string, boolean>> = {
  AI_MODEL_CATALOG_UNAVAILABLE: true,
  AI_QUOTA_UNAVAILABLE: true,
  AI_TRIAL_UNAVAILABLE: true,
  AI_THROTTLED: true,
  AI_NOT_CONFIGURED: false,
  AI_TRIAL_DISABLED: false,
};

export function extractServerErrorFields(bodyJson: unknown): { code: string; message: string } {
  const bodyRec = asRecord(bodyJson);
  const nestedErr = asRecord(bodyRec?.error);
  const code =
    typeof nestedErr?.code === "string" && nestedErr.code
      ? nestedErr.code
      : typeof bodyRec?.code === "string" && bodyRec.code
        ? bodyRec.code
        : "";
  const message =
    typeof nestedErr?.message === "string" && nestedErr.message
      ? nestedErr.message
      : typeof bodyRec?.message === "string" && bodyRec.message
        ? bodyRec.message
        : "";
  return { code, message };
}

export function classifyPreDispatchServerError(
  code: string,
  status: number,
  message: string,
): AiPreDispatchError | null {
  if (!code || !(code in PRE_DISPATCH_SERVER_ERRORS)) return null;
  return new AiPreDispatchError(code, status, message, PRE_DISPATCH_SERVER_ERRORS[code]);
}

export interface RemoteModelRequestOptions {
  mode: "custom" | "server";
  serverModel?: string;
  /** Single-use challenge or device identity for an explicitly selected anonymous trial. */
  trial?: { device: string; token?: string };
  customConfig?: CustomApiConfig;
  /** Use null for draft requests that cannot read or write saved provider telemetry. */
  providerId?: string | null;
  accessToken?: string;
  acquireAccessToken?: (signal?: AbortSignal) => Promise<string>;
  signal?: AbortSignal;
  task?: ModelRouteSlot;
  /** Snapshot of the route for multi-request operations. */
  routeOverride?: ModelRoute;
  sampling?: ChatSampling;
  /** Recheck call scope immediately before a data-bearing request. */
  beforeDispatch?: () => void;
}

export interface RemoteModelProtocol<T> {
  serverBody: Record<string, unknown>;
  customBody: (body: Record<string, unknown>, config: CustomApiConfig) => Record<string, unknown>;
  nativeRequest: (
    config: CustomApiConfig,
    extra: { headers: Record<string, string>; body: Record<string, unknown> },
    sampling: ChatSampling,
    upstreamMeta?: UpstreamModelMetadata,
  ) => ReturnType<typeof buildNativeRequest>;
  read: (response: Response, provider: ReturnType<typeof nativeProvider>, controls: ModelStreamControls) => Promise<T>;
}

export function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
