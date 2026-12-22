import type { CustomApiConfig, ThinkingLevel } from "../../aiModelService";
import {
  SERVER_CATALOG_META_PROVIDER_ID,
  type ModelReasoningSupport,
  type ReasoningOffWireFormat,
  type UpstreamModelMetadata,
} from "./types";
import { getModelUpstreamMetadata } from "./upstreamModelMeta";

const KNOWN_REASONING_OPENAI_RE = /^(?:o[1-9]\d*(?:\b|[-_.:])|gpt-?[5-9])/i;
const KNOWN_REASONING_ANTHROPIC_RE =
  /(?:claude-(?:3-7|sonnet-[45]|opus-[45]|fable-5|mythos-5)|deepseek-r1|deepseek-reasoner|deepseek-v4|glm-5|kimi-k3)/i;
const KNOWN_REASONING_GEMINI_RE = /gemini-(?:2\.5|3|4)/i;
const KNOWN_REASONING_GENERIC_RE =
  /(?:^|[-_/:.])(r1|qwq|reasoner|thinking|o1|o3|o4|gpt-5|gpt-6|deepseek-r1|deepseek-v3\.[12]|deepseek-v4(?:\.\d+)?|claude-3-7|claude-sonnet-[45]|claude-opus-[45]|claude-fable-5|gemini-2\.5|gemini-[34]|grok-[34]|glm-z1|glm-4\.5|glm-5(?:\.\d+)?|kimi-k2\.5|kimi-k2-thinking|kimi-k3(?:\.\d+)?|k3\.1-pro|qwen3(?:\.\d+)?|qwen4|minimax-m[134]|doubao-seed)(?:$|[-_/:.])/i;
const ALWAYS_ON_REASONING_RE =
  /(?:^|[-_/:.])(r1|qwq|reasoner|kimi-k2-thinking|glm-z1|o1|o3|o4-mini)(?:$|[-_/:.])/i;
const HYBRID_TOGGLE_REASONING_RE =
  /(?:^|[-_/:.])(qwen3(?:\.\d+)?|qwen4|glm-4\.5|glm-5(?:\.\d+)?|deepseek-v3\.[12]|deepseek-v4(?:\.\d+)?|kimi-k2\.5|kimi-k3(?:\.\d+)?|k3\.1-pro|minimax-m[34]|doubao-seed|doubao-1-5-thinking|claude-(?:3-7|sonnet-[45]|opus-[45]|fable-5|mythos-5)|gemini-2\.5-flash|gemini-[34](?:[-_.]flash)?|gpt-5\.[1-9]|gpt-[6-9])(?:$|[-_/:.])/i;

function isOpenAIReasoningId(modelId: string): boolean {
  const base = modelId.trim().toLowerCase().split("/").pop() || "";
  return KNOWN_REASONING_OPENAI_RE.test(base);
}

function buildOrderedLevels(efforts: readonly ThinkingLevel[], includeOff: boolean): ThinkingLevel[] {
  const ordered: ThinkingLevel[] = [];
  if (includeOff || efforts.includes("off")) ordered.push("off");
  ordered.push("default");
  for (const stop of ["low", "medium", "high", "xhigh", "max"] as const) {
    if (efforts.includes(stop)) ordered.push(stop);
  }
  return ordered;
}

function detectOpenAIOfficialLevels(modelId: string): { levels: ThinkingLevel[]; supportsOff: boolean } {
  const base = (modelId.trim().toLowerCase().split("/").pop() || "").replace(/-\d{4}-\d{2}-\d{2}$/, "");
  const maxModels = new Set([
    "gpt-5.6",
    "gpt-5.6-sol",
    "gpt-6-astra",
    "gpt-6-sol",
    "gpt-6-luna",
    "gpt-6.1-sol",
    "gpt-6.1-terra",
    "gpt-6.2-sol",
  ]);
  const xhighModels = new Set(["gpt-5.2", "gpt-5.4", "gpt-5.4-mini", "gpt-5.4-nano", "gpt-5.5"]);
  const supportsOff = /^gpt-(?:5\.[1-9]|[6-9])/.test(base);
  if (maxModels.has(base) || /^gpt-6/.test(base)) {
    return { levels: buildOrderedLevels(["low", "medium", "high", "xhigh", "max"], supportsOff), supportsOff };
  }
  if (xhighModels.has(base)) {
    return { levels: buildOrderedLevels(["low", "medium", "high", "xhigh"], supportsOff), supportsOff };
  }
  return { levels: buildOrderedLevels(["low", "medium", "high"], supportsOff), supportsOff };
}

function inferCompatOffWireFormat(
  protocol: CustomApiConfig["providerPreset"] | "server",
  endpoint?: string,
): ReasoningOffWireFormat {
  if (protocol === "ollama" || protocol === "qwen" || protocol === "siliconflow") {
    return "enable-thinking-false";
  }
  if (endpoint) {
    try {
      const host = new URL(endpoint).hostname.toLowerCase();
      if (
        host === "dashscope.aliyuncs.com" ||
        host === "dashscope-intl.aliyuncs.com" ||
        host === "coding.dashscope.aliyuncs.com" ||
        host === "api.siliconflow.cn" ||
        host === "127.0.0.1" ||
        host === "localhost"
      ) {
        return "enable-thinking-false";
      }
      if (host === "open.bigmodel.cn" || host === "api.z.ai" || host === "ark.cn-beijing.volces.com") {
        return "thinking-disabled";
      }
    } catch {
      // Ignore malformed endpoint preview.
    }
  }
  return "reasoning-effort-none";
}

export function clampThinkingLevelToSupport(
  requested: ThinkingLevel,
  support: ModelReasoningSupport,
): ThinkingLevel {
  if (!support.supported || requested === "default") return "default";
  if (support.levels.includes(requested)) return requested;
  if (requested === "off") return support.supportsOff ? "off" : "default";
  const ladder: readonly ThinkingLevel[] = ["low", "medium", "high", "xhigh", "max"];
  const idx = ladder.indexOf(requested);
  if (idx < 0) return "default";
  for (let i = idx - 1; i >= 0; i -= 1) {
    if (support.levels.includes(ladder[i]!)) return ladder[i]!;
  }
  return "default";
}

export function resolveServerReasoningEffort(
  modelId: string,
  thinkingLevel?: ThinkingLevel,
): string | undefined {
  if (!thinkingLevel || thinkingLevel === "default") return undefined;
  const support = resolveModelReasoningSupport(modelId, "server");
  if (!support.supported) return undefined;
  const clamped = clampThinkingLevelToSupport(thinkingLevel, support);
  if (clamped === "default") return undefined;
  if (clamped === "off") return support.supportsOff ? "none" : undefined;
  return clamped;
}

/**
 * Automatically determine whether the active model supports reasoning / thinking effort control,
 * prioritizing real upstream `/models` metadata and falling back to known reasoning model families
 * across OpenAI, OpenAI Responses, Anthropic, Gemini, cloud gateway, and OpenAI-compatible providers.
 */
export function resolveModelReasoningSupport(
  modelId: string,
  protocol: CustomApiConfig["providerPreset"] | "server",
  meta?: UpstreamModelMetadata,
  endpoint?: string,
): ModelReasoningSupport {
  const cleanId = modelId.trim();
  if (!cleanId) {
    return {
      supported: false,
      supportsOff: false,
      source: "none",
      levels: [],
      wireFormat: "none",
      hint: "当前模型暂不支持调节思考深度",
    };
  }

  const effectiveMeta =
    meta ??
    getModelUpstreamMetadata(
      protocol === "server" ? SERVER_CATALOG_META_PROVIDER_ID : undefined,
      cleanId,
    );

  const upstreamSupported = effectiveMeta?.supportsReasoning;
  if (upstreamSupported === false) {
    return {
      supported: false,
      supportsOff: false,
      source: "upstream",
      levels: [],
      wireFormat: "none",
      hint: "当前模型暂不支持调节思考深度",
    };
  }

  const baseOpenAIReasoning = isOpenAIReasoningId(cleanId);
  const hasUpstreamEfforts = Boolean(effectiveMeta?.reasoningEfforts?.length);
  const explicitSupportsOff = effectiveMeta?.supportsOff;
  const upstreamAllowsOff =
    explicitSupportsOff !== undefined
      ? explicitSupportsOff
      : Boolean(effectiveMeta?.reasoningEfforts?.includes("off"));
  const registrySyncedHint =
    effectiveMeta?.capabilitySource === "models.dev" || effectiveMeta?.capabilitySource === "openrouter"
      ? "已自动同步该模型支持的思考档位"
      : undefined;
  const mkSupported = (
    supportsOff: boolean,
    levels: ThinkingLevel[],
    wireFormat: ModelReasoningSupport["wireFormat"],
    offWireFormat: ModelReasoningSupport["offWireFormat"],
    upstreamHint: string,
    idHint: string,
  ): ModelReasoningSupport => ({
    supported: true,
    supportsOff,
    source: upstreamSupported === true ? "upstream" : "model-id",
    levels,
    wireFormat,
    ...(offWireFormat ? { offWireFormat } : {}),
    hint: upstreamSupported === true ? (registrySyncedHint ?? upstreamHint) : idHint,
  });

  if (protocol === "anthropic" || (protocol === "server" && /claude-/i.test(cleanId))) {
    if (!(upstreamSupported === true || KNOWN_REASONING_ANTHROPIC_RE.test(cleanId))) {
      return {
        supported: false,
        supportsOff: false,
        source: "none",
        levels: [],
        wireFormat: "none",
        hint: "当前模型暂不支持调节思考深度",
      };
    }
    const supportsOff =
      explicitSupportsOff !== undefined ? explicitSupportsOff : !ALWAYS_ON_REASONING_RE.test(cleanId);
    const levels = buildOrderedLevels(
      hasUpstreamEfforts ? effectiveMeta!.reasoningEfforts! : ["low", "medium", "high", "max"],
      supportsOff,
    );
    return mkSupported(
      supportsOff,
      levels,
      protocol === "server" ? "openai-compatible-effort" : "anthropic-thinking",
      supportsOff ? (protocol === "server" ? "reasoning-effort-none" : "anthropic-disabled") : undefined,
      "已自动识别思考深度调节能力",
      "已自动识别思考模型，支持调节思考深度",
    );
  }

  if (protocol === "gemini" || (protocol === "server" && /gemini-/i.test(cleanId))) {
    if (!(upstreamSupported === true || KNOWN_REASONING_GEMINI_RE.test(cleanId))) {
      return {
        supported: false,
        supportsOff: false,
        source: "none",
        levels: [],
        wireFormat: "none",
        hint: "当前模型暂不支持调节思考深度",
      };
    }
    const supportsOff =
      explicitSupportsOff !== undefined
        ? explicitSupportsOff
        : upstreamAllowsOff || !/gemini-2\.5-pro/i.test(cleanId);
    const levels = buildOrderedLevels(
      hasUpstreamEfforts ? effectiveMeta!.reasoningEfforts! : ["low", "medium", "high", "max"],
      supportsOff,
    );
    return mkSupported(
      supportsOff,
      levels,
      protocol === "server" ? "openai-compatible-effort" : "gemini-thinking",
      supportsOff ? (protocol === "server" ? "reasoning-effort-none" : "gemini-zero") : undefined,
      "已自动识别思考深度调节能力",
      "已自动识别思考模型，支持调节思考深度",
    );
  }

  if (baseOpenAIReasoning) {
    const detected = detectOpenAIOfficialLevels(cleanId);
    const supportsOff =
      explicitSupportsOff !== undefined ? explicitSupportsOff : upstreamAllowsOff || detected.supportsOff;
    const levels = hasUpstreamEfforts
      ? buildOrderedLevels(effectiveMeta!.reasoningEfforts!, supportsOff)
      : detected.levels;
    return mkSupported(
      supportsOff,
      levels,
      "openai-reasoning",
      supportsOff ? "reasoning-effort-none" : undefined,
      "已从上游自动识别推理强度档位",
      "已自动识别 OpenAI 推理模型",
    );
  }

  if (upstreamSupported === true || KNOWN_REASONING_GENERIC_RE.test(cleanId)) {
    const alwaysOn = ALWAYS_ON_REASONING_RE.test(cleanId);
    const supportsOff =
      explicitSupportsOff !== undefined
        ? explicitSupportsOff
        : upstreamAllowsOff || (!alwaysOn && HYBRID_TOGGLE_REASONING_RE.test(cleanId));
    const levels = buildOrderedLevels(
      hasUpstreamEfforts ? effectiveMeta!.reasoningEfforts! : ["low", "medium", "high"],
      supportsOff,
    );
    const offWireFormat = supportsOff ? inferCompatOffWireFormat(protocol, endpoint) : undefined;
    return mkSupported(
      supportsOff,
      levels,
      "openai-compatible-effort",
      offWireFormat,
      "已从模型目录自动识别推理能力",
      "已自动识别推理模型（支持思考深度调节）",
    );
  }

  return {
    supported: false,
    supportsOff: false,
    source: "none",
    levels: [],
    wireFormat: "none",
    hint: "当前模型不支持调节推理程度",
  };
}
