import type { CustomApiConfig, ThinkingLevel } from "../../aiModelService";
import { asRecord, type UpstreamModelMetadata } from "./types";

const VALID_EFFORTS = new Set<ThinkingLevel>(["off", "low", "medium", "high", "xhigh", "max"]);
const EFFORT_ORDER: readonly ThinkingLevel[] = ["off", "low", "medium", "high", "xhigh", "max"];

export function positiveInt(value: unknown, max = 20_000_000): number | undefined {
  const num = typeof value === "string" ? Number(value) : typeof value === "number" ? value : NaN;
  if (!Number.isFinite(num) || num <= 0 || num > max) return undefined;
  return Math.round(num);
}

export function parseReasoningEfforts(raw: unknown): ThinkingLevel[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<ThinkingLevel>();
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const lower = item.trim().toLowerCase();
    let normalized: ThinkingLevel | null = null;
    if (lower === "none" || lower === "disabled" || lower === "off") normalized = "off";
    else if (lower === "minimal" || lower === "low") normalized = "low";
    else if (lower === "medium" || lower === "mid" || lower === "moderate") normalized = "medium";
    else if (lower === "high") normalized = "high";
    else if (lower === "xhigh" || lower === "extra_high" || lower === "extra-high") normalized = "xhigh";
    else if (lower === "max") normalized = "max";
    if (normalized && VALID_EFFORTS.has(normalized)) {
      seen.add(normalized);
    }
  }
  const ordered = EFFORT_ORDER.filter((stop) => seen.has(stop));
  return ordered.length ? ordered : undefined;
}

function parseReasoningOptionsBlock(raw: unknown): {
  efforts?: ThinkingLevel[];
  supportsOff?: boolean;
  supported?: boolean;
} {
  if (!Array.isArray(raw)) return {};
  const rawValues: string[] = [];
  let hasToggle = false;
  let hasBudget = false;
  for (const entry of raw) {
    const rec = asRecord(entry);
    if (!rec) continue;
    const type = typeof rec.type === "string" ? rec.type.trim().toLowerCase() : "";
    if (type === "effort" && Array.isArray(rec.values)) {
      for (const v of rec.values) {
        if (typeof v === "string") rawValues.push(v);
      }
    } else if (type === "toggle") {
      hasToggle = true;
    } else if (type === "budget_tokens" || type === "budget") {
      hasBudget = true;
    }
  }
  let efforts = parseReasoningEfforts(rawValues);
  const supportsOff = Boolean(hasToggle || efforts?.includes("off"));
  const supported = Boolean(efforts?.length || hasToggle || hasBudget);
  if (supported && !efforts?.length) {
    efforts = hasBudget ? ["low", "medium", "high", "max"] : ["low", "medium", "high"];
    if (supportsOff) efforts = ["off", ...efforts];
  } else if (supportsOff && efforts && !efforts.includes("off")) {
    efforts = ["off", ...efforts];
  }
  return {
    ...(efforts ? { efforts } : {}),
    ...(supportsOff ? { supportsOff: true } : {}),
    ...(supported ? { supported: true } : {}),
  };
}

/**
 * Extract structured model metadata (context window, max output, reasoning & vision/tool capabilities)
 * from heterogeneous upstream `/models` responses (OpenAI, OpenRouter, Gemini, Anthropic native
 * `capabilities.effort.values`, models.dev / Vercel `reasoning_options`, OpenCode, vLLM, Ollama).
 */
export function extractUpstreamModelMetadata(
  item: unknown,
  protocol: CustomApiConfig["providerPreset"],
): UpstreamModelMetadata | null {
  const obj = asRecord(item);
  if (!obj) return null;
  const rawId = protocol === "gemini" ? obj.name : obj.id;
  if (typeof rawId !== "string") return null;
  let id = rawId.trim();
  if (protocol === "gemini") id = id.replace(/^models\//, "");
  if (!id || id.length > 200) return null;

  const topProvider = asRecord(obj.top_provider);
  const limit = asRecord(obj.limit);
  const capabilities = asRecord(obj.capabilities);
  const capThinking = asRecord(capabilities?.thinking);
  const capThinkingTypes = asRecord(capThinking?.types);
  const capThinkingDisabled = asRecord(capThinkingTypes?.disabled);
  const capEffort = asRecord(capabilities?.effort);
  const architecture = asRecord(obj.architecture);
  const pricing = asRecord(obj.pricing);

  const contextLength =
    positiveInt(obj.context_length) ??
    positiveInt(obj.context_window) ??
    positiveInt(obj.max_context_length) ??
    positiveInt(obj.max_model_len) ??
    positiveInt(obj.inputTokenLimit) ??
    positiveInt(obj.input_token_limit) ??
    positiveInt(obj.max_input_tokens) ??
    positiveInt(topProvider?.context_length) ??
    positiveInt(limit?.context);

  const maxOutputTokens =
    positiveInt(obj.max_output_tokens) ??
    positiveInt(obj.max_completion_tokens) ??
    positiveInt(obj.outputTokenLimit) ??
    positiveInt(obj.output_token_limit) ??
    positiveInt(obj.max_tokens) ??
    positiveInt(topProvider?.max_completion_tokens) ??
    positiveInt(limit?.output);

  const supportedParams: string[] = Array.isArray(obj.supported_parameters)
    ? obj.supported_parameters
        .filter((v: unknown): v is string => typeof v === "string")
        .map((v: string) => v.toLowerCase())
    : [];

  const reasoningOpts = parseReasoningOptionsBlock(obj.reasoning_options);
  const reasoningEfforts =
    parseReasoningEfforts(obj.supported_reasoning_efforts) ??
    parseReasoningEfforts(obj.reasoning_efforts) ??
    parseReasoningEfforts(obj.reasoning_effort_levels) ??
    parseReasoningEfforts(capabilities?.reasoning_efforts) ??
    parseReasoningEfforts(capabilities?.reasoning_effort_levels) ??
    parseReasoningEfforts(capEffort?.values) ??
    reasoningOpts.efforts;

  const supportsOff =
    capThinkingDisabled?.supported === true
      ? true
      : capThinkingDisabled?.supported === false
        ? false
        : reasoningOpts.supportsOff !== undefined
          ? reasoningOpts.supportsOff
          : reasoningEfforts?.includes("off")
            ? true
            : undefined;

  const supportsReasoning =
    capabilities?.reasoning === true ||
    capabilities?.thinking === true ||
    capThinking?.supported === true ||
    capEffort?.supported === true ||
    obj.reasoning === true ||
    obj.thinking === true ||
    reasoningOpts.supported === true ||
    Boolean(reasoningEfforts?.length) ||
    supportedParams.some((p) => p === "reasoning" || p === "include_reasoning" || p === "reasoning_effort")
      ? true
      : capabilities?.reasoning === false || capThinking?.supported === false || obj.reasoning === false
        ? false
        : undefined;

  const inputModalities: unknown[] = Array.isArray(architecture?.input_modalities)
    ? architecture.input_modalities
    : Array.isArray(obj.input_modalities)
      ? obj.input_modalities
      : [];
  const supportsVision =
    capabilities?.vision === true ||
    asRecord(capabilities?.vision)?.supported === true ||
    inputModalities.some((m) => typeof m === "string" && m.toLowerCase() === "image")
      ? true
      : undefined;

  const supportsTools =
    capabilities?.tools === true ||
    asRecord(capabilities?.tool_use)?.supported === true ||
    supportedParams.includes("tools") ||
    supportedParams.includes("tool_choice")
      ? true
      : undefined;

  const isFree =
    /(?:[:/-]free)$/i.test(id) ||
    (pricing !== null && String(pricing.prompt) === "0" && String(pricing.completion) === "0")
      ? true
      : undefined;

  const supportedEndpoints = Array.isArray(obj.supported_endpoints)
    ? obj.supported_endpoints.filter((v: unknown): v is string => typeof v === "string")
    : undefined;

  const displayName =
    typeof obj.display_name === "string" && obj.display_name.trim()
      ? obj.display_name.trim()
      : typeof obj.name === "string" && obj.name.trim() && obj.name.trim() !== id && protocol !== "gemini"
        ? obj.name.trim()
        : undefined;

  return {
    id,
    ...(displayName ? { name: displayName } : {}),
    ...(contextLength ? { contextLength } : {}),
    ...(maxOutputTokens ? { maxOutputTokens } : {}),
    ...(supportsReasoning !== undefined ? { supportsReasoning } : {}),
    ...(supportsOff !== undefined ? { supportsOff } : {}),
    ...(reasoningEfforts ? { reasoningEfforts } : {}),
    ...(supportsVision ? { supportsVision } : {}),
    ...(supportsTools ? { supportsTools } : {}),
    ...(isFree ? { isFree } : {}),
    ...(supportedEndpoints?.length ? { supportedEndpoints } : {}),
  };
}
