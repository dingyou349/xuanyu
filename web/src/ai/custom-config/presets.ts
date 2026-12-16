import {
  compatibleProviderPresets,
  findCompatibleProviderPreset,
  GENERIC_PROTOCOL_TEMPLATES,
  normalizeProviderFormBase,
  stripEndpointActionSuffix,
  type ConnectionProtocol,
  type ProviderCategory,
  type ProviderIcon,
} from "../../../../shared/ai/provider-setup";
import { resolveProviderIconForConfig } from "../../../../shared/ai/model-capabilities";
import { API_PRESETS, type CustomApiConfig } from "../../aiModelService";
import type { AnthropicAuthStyle } from "../nativeProviders";
import type { ProviderQuotaSnapshot, UpstreamModelMetadata } from "../providerTelemetry";

export interface ProviderPreset {
  protocol: CustomApiConfig["providerPreset"];
  label: string;
  endpoint: string;
  category: ProviderCategory;
  badge?: string;
  keyGuide?: string;
  icon?: ProviderIcon;
  aliases?: readonly string[];
  suggestedModels?: readonly string[];
  keyUrl?: string;
  requiresApiKey?: boolean;
  summary?: string;
}

export const CATEGORY_SECTIONS: readonly { id: ProviderCategory; title: string; subtitle: string }[] = [
  { id: "domestic", title: "国内直连推荐", subtitle: "境内网络直接可用 · 注册即用，多家赠送免费额度" },
  {
    id: "subscription",
    title: "开发者与官方订阅套餐",
    subtitle: "ClinePass / OpenCode Go / CommandCode / Kilo 及国内 Coding Plan 包月套餐",
  },
  { id: "international", title: "国际主流大模型", subtitle: "支持全球旗舰模型与多模型聚合" },
  { id: "local", title: "本地运行（免费 · 免密钥）", subtitle: "模型运行在本地设备，零费用无数据外传" },
];

const builtInPresets: ProviderPreset[] = Object.entries(API_PRESETS).map(
  ([protocol, { label, endpoint, suggestedModels, docUrl }]) => ({
    protocol: protocol as CustomApiConfig["providerPreset"],
    label,
    endpoint,
    category:
      protocol === "ollama"
        ? "local"
        : protocol === "anthropic" || protocol === "gemini" || protocol === "openai"
          ? "international"
          : "domestic",
    badge:
      protocol === "anthropic"
        ? "国际旗舰"
        : protocol === "gemini"
          ? "含免费额度"
          : protocol === "ollama"
            ? "本地免费"
            : undefined,
    icon:
      protocol === "anthropic"
        ? "anthropic"
        : protocol === "gemini"
          ? "gemini"
          : protocol === "ollama"
            ? "ollama"
            : undefined,
    suggestedModels,
    keyUrl: docUrl,
    keyGuide:
      protocol === "anthropic"
        ? "在 Anthropic Console 新建 sk-ant- 开头的 API Key 复制粘贴即可。"
        : protocol === "gemini"
          ? "在 Google AI Studio 免费领取 AIza 开头的密钥，即可使用 Gemini 免费额度。"
          : protocol === "ollama"
            ? "无需 API Key！先在本机打开 Ollama，直接点下方「验证并开始使用」即可。"
            : undefined,
    requiresApiKey: protocol !== "ollama",
    summary:
      protocol === "anthropic"
        ? "Claude 官方原生模型服务，支持高质量中文深度分析"
        : protocol === "gemini"
          ? "Google AI Studio 官方原生模型服务，提供免费体验层"
          : protocol === "ollama"
            ? "本机离线运行，完全免费免密钥"
            : undefined,
    aliases: protocol === "anthropic" ? ["Claude"] : protocol === "gemini" ? ["Google"] : undefined,
  }),
);

export const blankPreset = API_PRESETS.custom.label;

const compatiblePresets = compatibleProviderPresets
  .filter((item) => item.name !== "Ollama")
  .map((item) => {
    const builtIn = builtInPresets.find((preset) => preset.endpoint === item.baseUrl);
    return {
      protocol: builtIn?.protocol ?? "custom",
      label: builtIn?.protocol === "openai" ? "OpenAI 官方" : item.name,
      endpoint: item.baseUrl,
      category: item.category,
      badge: item.badge ?? builtIn?.badge,
      keyGuide: item.keyGuide ?? builtIn?.keyGuide,
      icon: item.icon ?? builtIn?.icon,
      aliases: [...(item.aliases ?? []), ...(builtIn ? [builtIn.label] : [])],
      suggestedModels: item.suggestedModels ?? builtIn?.suggestedModels,
      keyUrl: item.keyUrl ?? builtIn?.keyUrl,
      requiresApiKey: item.requiresApiKey ?? builtIn?.requiresApiKey ?? true,
      summary: item.summary ?? builtIn?.summary,
      featured: item.featured,
    } satisfies ProviderPreset & { featured?: boolean };
  });

export const presets: readonly ProviderPreset[] = [
  ...compatiblePresets.filter((item) => item.featured),
  ...builtInPresets.filter((item) => item.endpoint && !findCompatibleProviderPreset(item.endpoint)),
  ...compatiblePresets.filter((item) => !item.featured),
];

export const quickStartDomesticPresets: readonly ProviderPreset[] = presets
  .filter((item) => item.category === "domestic")
  .slice(0, 7);

export const quickStartSubscriptionPresets: readonly ProviderPreset[] = presets.filter(
  (item) =>
    item.category === "subscription" &&
    (item.label === "ClinePass" ||
      item.label === "OpenCode Go" ||
      item.label === "CommandCode" ||
      item.label === "Kilo Gateway" ||
      item.label === "智谱 Coding Plan" ||
      item.label === "Kimi Coding Plan" ||
      item.label === "阿里云百炼 Coding Plan" ||
      item.label === "火山方舟 Coding Plan"),
);

export const quickStartOtherPresets: readonly ProviderPreset[] = presets.filter(
  (item) =>
    item.label === "OpenRouter" ||
    item.protocol === "openai" ||
    item.protocol === "anthropic" ||
    item.protocol === "gemini" ||
    item.protocol === "ollama" ||
    item.label === "LM Studio",
);

export function resolveProfileBrandIcon(
  endpoint: string,
  protocol: CustomApiConfig["providerPreset"],
  name?: string,
): ProviderIcon | undefined {
  return resolveProviderIconForConfig({ endpoint, protocol, name });
}

export function urlOriginOf(endpoint: string): string | null {
  const base = normalizeProviderFormBase(stripEndpointActionSuffix(endpoint));
  if (!base) return null;
  try {
    return new URL(base).origin;
  } catch {
    return null;
  }
}

export type ProtocolChoice = ConnectionProtocol;

export const PROTOCOL_OPTIONS: readonly { id: ProtocolChoice; label: string; hint: string }[] = [
  { id: "custom", label: "OpenAI 兼容", hint: "/chat/completions（DeepSeek、通义、中转、Ollama 等）" },
  { id: "openai-responses", label: "OpenAI Responses", hint: "/responses（OpenAI 新版推理与兼容网关）" },
  { id: "anthropic", label: "Anthropic 兼容", hint: "/v1/messages（Claude 官方、中转及大厂兼容服务）" },
  { id: "gemini", label: "Gemini 原生", hint: ":streamGenerateContent（Google AI Studio 及兼容代理）" },
];

export const ANTHROPIC_AUTH_STYLE_OPTIONS: readonly {
  value: AnthropicAuthStyle;
  label: string;
  title: string;
}[] = [
  { value: "x-api-key", label: "x-api-key（标准）", title: "Anthropic 官方与主流兼容端点默认使用 x-api-key 请求头" },
  { value: "bearer", label: "Bearer Token", title: "部分第三方中转站仅识别 Authorization: Bearer 鉴权头" },
  { value: "both", label: "双头兼容", title: "同时发送 x-api-key 与 Authorization: Bearer，适配混合网关" },
];

export const PROTOCOL_SHORT_CODE: Record<ConnectionProtocol, string> = {
  custom: "OAI",
  "openai-responses": "RSP",
  anthropic: "ANT",
  gemini: "GEM",
};

export const GENERIC_PROTOCOL_LABELS = new Set(GENERIC_PROTOCOL_TEMPLATES.map((item) => item.label));

export function toProtocolChoice(protocol: CustomApiConfig["providerPreset"]): ProtocolChoice {
  if (protocol === "openai-responses") return "openai-responses";
  if (protocol === "anthropic") return "anthropic";
  if (protocol === "gemini") return "gemini";
  return "custom";
}

export function protocolLabel(protocol: CustomApiConfig["providerPreset"]): string {
  if (protocol === "openai-responses") return "OpenAI Responses";
  if (protocol === "anthropic") return "Anthropic 兼容";
  if (protocol === "gemini") return "Gemini 原生";
  return "OpenAI 兼容";
}

export const PICKER_PAGE_SIZE = 8;
export const MODEL_FAMILY_FILTERS = ["DeepSeek", "Claude", "GPT", "Gemini", "Qwen", "GLM", "Llama"] as const;

export type Directory = { models: string[] } | { error: string } | { loading: true };
export type Probe = { loading: true } | { message: string; ok: boolean };

export interface DraftProviderTelemetry {
  connection: string;
  quota?: ProviderQuotaSnapshot;
  catalog?: { models: UpstreamModelMetadata[]; fetchedAt: number };
}
