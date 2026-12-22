import {
  isOpenAIReasoningModel,
  type ChatSampling,
  type CustomApiConfig,
} from "../aiModelService";
import {
  clampThinkingLevelToSupport,
  resolveModelReasoningSupport,
  type UpstreamModelMetadata,
} from "./providerTelemetry";
import { nativeConnectionHasText, readNativeStream } from "./nativeProviderStream";

export { nativeConnectionHasText, readNativeStream };

export type NativeProvider = "anthropic" | "gemini" | "openai-responses";
export type AnthropicAuthStyle = "x-api-key" | "bearer" | "both";
export const DEFAULT_ANTHROPIC_VERSION = "2023-06-01";

type Message = { role: "system" | "user" | "assistant"; content: string };

export function nativeProvider(config?: CustomApiConfig): NativeProvider | null {
  if (
    config?.providerPreset === "anthropic" ||
    config?.providerPreset === "gemini" ||
    config?.providerPreset === "openai-responses"
  ) {
    return config.providerPreset;
  }
  return null;
}

export function buildAnthropicAuthHeaders(
  apiKey: string,
  authStyle: AnthropicAuthStyle = "x-api-key",
): Record<string, string> {
  const key = apiKey.trim();
  if (!key) return {};
  if (authStyle === "bearer") {
    return { Authorization: `Bearer ${key}` };
  }
  if (authStyle === "both") {
    return { "x-api-key": key, Authorization: `Bearer ${key}` };
  }
  return { "x-api-key": key };
}

function hasHeaderCaseInsensitive(headers: Record<string, string>, target: string): boolean {
  const lower = target.toLowerCase();
  return Object.keys(headers).some((key) => key.toLowerCase() === lower);
}

function defaultAnthropicFallbackMaxTokens(model: string): number {
  const lower = model.trim().toLowerCase();
  if (lower.includes("claude-3-5") || lower.includes("claude-3.5")) return 8192;
  if (
    lower.includes("claude-3-opus") ||
    lower.includes("claude-3-sonnet") ||
    lower.includes("claude-3-haiku") ||
    lower.includes("claude-2")
  ) {
    return 4096;
  }
  return 16384;
}

/** Build requests from explicit text messages; no native tool is enabled by this adapter. */
export function buildNativeRequest(
  config: CustomApiConfig,
  messages: Message[],
  extra: { headers: Record<string, string>; body: Record<string, unknown> },
  sampling: ChatSampling | undefined,
  stream: boolean,
  upstreamMeta?: UpstreamModelMetadata,
): { url: string; headers: Record<string, string>; body: Record<string, unknown> } {
  const provider = nativeProvider(config);
  if (!provider) throw new Error("原生模型服务类型无效");
  const endpoint = config.endpoint.trim().replace(/\/+$/, "");
  const model = config.model.trim().replace(/^models\//, "");
  if (!endpoint || !model) throw new Error("请填写服务地址和模型名称");
  if (
    Object.keys(extra.body).some((key) =>
      ["tools", "tool_choice", "toolConfig", "tool_config"].includes(key),
    )
  ) {
    throw new Error("当前原生模型服务尚未接入工具调用，请移除额外请求体中的工具配置");
  }

  const system = messages
    .filter((message) => message.role === "system")
    .map((message) => message.content)
    .join("\n\n");
  const conversation = messages
    .filter((message) => message.role !== "system")
    .map((message) => ({ role: message.role, content: message.content }));
  if (!conversation.some((message) => message.role === "user")) {
    throw new Error("模型请求需要用户消息");
  }

  const body = { ...extra.body };
  const stop = sampling?.stopSequences;
  const explicitMaxTokens = config.maxTokens > 0 ? config.maxTokens : 0;
  const probeMaxTokens = explicitMaxTokens > 0 ? Math.min(explicitMaxTokens, 64) : 64;

  if (provider === "openai-responses") {
    const reasoning = isOpenAIReasoningModel(model);
    for (const key of [
      "model",
      "input",
      "messages",
      "instructions",
      "stream",
      "max_output_tokens",
      "max_tokens",
      "max_completion_tokens",
    ]) {
      delete body[key];
    }
    if (reasoning) {
      delete body.temperature;
      delete body.top_p;
    }
    const effort = sampling?.thinkingLevel;
    const reasoningSupport = resolveModelReasoningSupport(model, "openai-responses", upstreamMeta, endpoint);
    const clampedEffort = effort ? clampThinkingLevelToSupport(effort, reasoningSupport) : "default";
    const responseBody: Record<string, unknown> = {
      ...body,
      model,
      input: conversation,
      ...(system ? { instructions: system } : {}),
      ...(stream
        ? explicitMaxTokens > 0
          ? { max_output_tokens: explicitMaxTokens }
          : {}
        : { max_output_tokens: Math.max(16, probeMaxTokens) }),
      stream,
      ...(!reasoning
        ? {
            temperature: sampling?.temperature ?? config.temperature ?? 0.7,
            ...(sampling?.topP != null ? { top_p: sampling.topP } : {}),
          }
        : {}),
      ...((reasoning || reasoningSupport.supported) && clampedEffort !== "default"
        ? { reasoning: { effort: clampedEffort === "off" ? "none" : clampedEffort } }
        : {}),
    };
    return {
      url: `${endpoint}/responses`,
      headers: {
        ...extra.headers,
        "Content-Type": "application/json",
        ...(config.apiKey.trim() ? { Authorization: `Bearer ${config.apiKey.trim()}` } : {}),
      },
      body: responseBody,
    };
  }

  if (provider === "anthropic") {
    for (const key of [
      "model",
      "messages",
      "system",
      "max_tokens",
      "stream",
      "temperature",
      "top_p",
      "top_k",
      "frequency_penalty",
      "presence_penalty",
      "response_format",
      "stop_sequences",
    ]) {
      delete body[key];
    }
    const authHeaders = buildAnthropicAuthHeaders(config.apiKey, config.authStyle ?? "x-api-key");
    const headers: Record<string, string> = {
      ...extra.headers,
      "Content-Type": "application/json",
      ...authHeaders,
      ...(hasHeaderCaseInsensitive(extra.headers, "anthropic-version")
        ? {}
        : { "anthropic-version": DEFAULT_ANTHROPIC_VERSION }),
      ...(hasHeaderCaseInsensitive(extra.headers, "anthropic-dangerous-direct-browser-access")
        ? {}
        : { "anthropic-dangerous-direct-browser-access": "true" }),
    };
    const effort = sampling?.thinkingLevel;
    const anthropicSupport = resolveModelReasoningSupport(model, "anthropic", upstreamMeta, endpoint);
    const clampedAnthropic = effort ? clampThinkingLevelToSupport(effort, anthropicSupport) : "default";
    const anthropicThinkingOff = stream && clampedAnthropic === "off" && anthropicSupport.supportsOff;
    const anthropicReasoning =
      stream && clampedAnthropic !== "default" && clampedAnthropic !== "off" && anthropicSupport.supported;
    const anthropicMaxTokens = stream
      ? explicitMaxTokens > 0
        ? explicitMaxTokens
        : defaultAnthropicFallbackMaxTokens(model)
      : probeMaxTokens;
    const anthropicThinkingBudget = anthropicReasoning
      ? Math.min(
          clampedAnthropic === "low" ? 2048 : clampedAnthropic === "medium" ? 6144 : clampedAnthropic === "high" ? 12288 : 20480,
          Math.max(1024, anthropicMaxTokens - 512),
        )
      : null;
    return {
      url: `${endpoint.endsWith("/v1") ? endpoint : `${endpoint}/v1`}/messages`,
      headers,
      body: {
        ...body,
        model,
        messages: conversation,
        ...(system ? { system } : {}),
        max_tokens: anthropicMaxTokens,
        stream,
        ...(stop?.length ? { stop_sequences: stop } : {}),
        ...(anthropicThinkingOff && !body.thinking
          ? { thinking: { type: "disabled" } }
          : anthropicThinkingBudget && anthropicMaxTokens >= 1536 && !body.thinking
            ? { thinking: { type: "enabled", budget_tokens: anthropicThinkingBudget } }
            : {}),
      },
    };
  }

  // Gemini native / compatible
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(model)) {
    throw new Error("Gemini 模型名称格式无效");
  }
  const previousGeneration = body.generationConfig;
  if (
    previousGeneration !== undefined &&
    (!previousGeneration || typeof previousGeneration !== "object" || Array.isArray(previousGeneration))
  ) {
    throw new Error("Gemini generationConfig 必须为对象");
  }
  for (const key of [
    "model",
    "messages",
    "contents",
    "systemInstruction",
    "system_instruction",
    "generationConfig",
    "generation_config",
    "stream",
  ]) {
    delete body[key];
  }
  const generation: Record<string, unknown> = {
    ...(previousGeneration as Record<string, unknown> | undefined),
    ...(stream
      ? explicitMaxTokens > 0
        ? { maxOutputTokens: explicitMaxTokens }
        : {}
      : { maxOutputTokens: probeMaxTokens }),
    temperature: sampling?.temperature ?? config.temperature,
  };
  if (sampling?.topP != null) generation.topP = sampling.topP;
  if (stop?.length) generation.stopSequences = stop;
  if (sampling?.jsonOutput) generation.responseMimeType = "application/json";
  const geminiEffort = sampling?.thinkingLevel;
  const geminiSupport = resolveModelReasoningSupport(model, "gemini", upstreamMeta, endpoint);
  const clampedGemini = geminiEffort ? clampThinkingLevelToSupport(geminiEffort, geminiSupport) : "default";
  if (stream && !generation.thinkingConfig && geminiSupport.supported) {
    if (clampedGemini === "off" && geminiSupport.supportsOff) {
      generation.thinkingConfig = { thinkingBudget: 0 };
    } else if (clampedGemini !== "default" && clampedGemini !== "off") {
      const budget = clampedGemini === "low" ? 1024 : clampedGemini === "medium" ? 4096 : clampedGemini === "high" ? 10240 : 20480;
      generation.thinkingConfig = { thinkingBudget: budget };
    }
  }
  return {
    url: `${endpoint}/models/${encodeURIComponent(model)}:${stream ? "streamGenerateContent?alt=sse" : "generateContent"}`,
    headers: {
      ...extra.headers,
      "Content-Type": "application/json",
      ...(config.apiKey.trim() ? { "x-goog-api-key": config.apiKey.trim() } : {}),
    },
    body: {
      ...body,
      ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
      contents: conversation.map((message) => ({
        role: message.role === "assistant" ? "model" : "user",
        parts: [{ text: message.content }],
      })),
      generationConfig: generation,
    },
  };
}
