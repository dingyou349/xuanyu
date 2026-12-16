import { estimateModelContextWindow } from "../aiHistoryWindow";
import type { CustomApiConfig, ThinkingLevel } from "../../aiModelService";
import {
  asRecord,
  MODEL_THINKING_STORAGE_KEY,
  readJsonRecord,
  UPSTREAM_META_CHANGED_EVENT,
  UPSTREAM_META_STORAGE_KEY,
  type ProviderModelMetaCache,
  type UpstreamModelMetadata,
} from "./types";

const VALID_EFFORTS = new Set<ThinkingLevel>(["off", "low", "medium", "high", "xhigh", "max"]);
const VALID_THINKING_LEVELS = new Set<ThinkingLevel>(["off", "default", "low", "medium", "high", "xhigh", "max"]);

function positiveInt(value: unknown, max = 20_000_000): number | undefined {
  const num = typeof value === "string" ? Number(value) : typeof value === "number" ? value : NaN;
  if (!Number.isFinite(num) || num <= 0 || num > max) return undefined;
  return Math.round(num);
}

function parseReasoningEfforts(raw: unknown): ThinkingLevel[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const levels: ThinkingLevel[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const rawLower = item.trim().toLowerCase();
    const normalized = (rawLower === "none" || rawLower === "disabled" ? "off" : rawLower) as ThinkingLevel;
    if (VALID_EFFORTS.has(normalized) && !levels.includes(normalized)) {
      levels.push(normalized);
    }
  }
  return levels.length ? levels : undefined;
}

/**
 * Extract structured model metadata (context window, max output, reasoning & vision/tool capabilities)
 * from heterogeneous upstream `/models` responses (OpenAI, OpenRouter, Gemini, Anthropic, OpenCode,
 * CommandCode, Kilo, ZenMux, vLLM, Ollama).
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

  const reasoningEfforts =
    parseReasoningEfforts(obj.supported_reasoning_efforts) ??
    parseReasoningEfforts(obj.reasoning_efforts) ??
    parseReasoningEfforts(capabilities?.reasoning_efforts);

  const supportsReasoning =
    capabilities?.reasoning === true ||
    capabilities?.thinking === true ||
    obj.reasoning === true ||
    obj.thinking === true ||
    Boolean(reasoningEfforts?.length) ||
    supportedParams.some((p) => p === "reasoning" || p === "include_reasoning" || p === "reasoning_effort")
      ? true
      : capabilities?.reasoning === false || obj.reasoning === false
        ? false
        : undefined;

  const inputModalities: unknown[] = Array.isArray(architecture?.input_modalities)
    ? architecture.input_modalities
    : Array.isArray(obj.input_modalities)
      ? obj.input_modalities
      : [];
  const supportsVision =
    capabilities?.vision === true ||
    inputModalities.some((m) => typeof m === "string" && m.toLowerCase() === "image")
      ? true
      : undefined;

  const supportsTools =
    capabilities?.tools === true ||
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
    ...(reasoningEfforts ? { reasoningEfforts } : {}),
    ...(supportsVision ? { supportsVision } : {}),
    ...(supportsTools ? { supportsTools } : {}),
    ...(isFree ? { isFree } : {}),
    ...(supportedEndpoints?.length ? { supportedEndpoints } : {}),
  };
}

export function loadUpstreamModelMetaMap(): Record<string, ProviderModelMetaCache> {
  return readJsonRecord<ProviderModelMetaCache>(UPSTREAM_META_STORAGE_KEY);
}

export function saveProviderUpstreamModelMeta(
  providerId: string,
  models: readonly UpstreamModelMetadata[],
  fetchedAt = Date.now(),
): void {
  if (!providerId) return;
  try {
    const current = loadUpstreamModelMetaMap();
    const record: Record<string, UpstreamModelMetadata> = {};
    for (const entry of models.slice(0, 600)) {
      if (!entry.id) continue;
      record[entry.id] = entry;
    }
    current[providerId] = { fetchedAt, models: record };
    localStorage.setItem(UPSTREAM_META_STORAGE_KEY, JSON.stringify(current));
    window.dispatchEvent(new Event(UPSTREAM_META_CHANGED_EVENT));
  } catch {
    // Ignore storage quota errors — metadata cache is purely best-effort.
  }
}

export function getProviderUpstreamModelMeta(providerId?: string): ProviderModelMetaCache | null {
  if (!providerId) return null;
  const map = loadUpstreamModelMetaMap();
  return map[providerId] ?? null;
}

export function lookupUpstreamModelMetadata(
  cache: ProviderModelMetaCache | null | undefined,
  modelId: string,
): UpstreamModelMetadata | undefined {
  const clean = modelId.trim();
  if (!cache || !clean) return undefined;
  const direct = cache.models[modelId] ?? cache.models[clean];
  if (direct) return direct;
  const lower = clean.toLowerCase();
  const slug = lower.split("/").pop() || lower;
  let slugMatch: UpstreamModelMetadata | undefined;
  for (const entry of Object.values(cache.models)) {
    const entryLower = entry.id.toLowerCase();
    if (entryLower === lower) return entry;
    if (!slugMatch && (entryLower.split("/").pop() || entryLower) === slug) {
      slugMatch = entry;
    }
  }
  return slugMatch;
}

export function getModelUpstreamMetadata(
  providerId: string | undefined,
  modelId: string,
): UpstreamModelMetadata | undefined {
  if (!providerId || !modelId.trim()) return undefined;
  return lookupUpstreamModelMetadata(getProviderUpstreamModelMeta(providerId), modelId);
}

function modelThinkingPreferenceKey(providerId: string | undefined, modelId: string): string | null {
  const cleanModel = modelId.trim();
  if (!cleanModel) return null;
  return `${providerId?.trim() || "custom"}::${cleanModel}`;
}

export function getRememberedModelThinkingLevel(
  providerId: string | undefined,
  modelId: string,
): ThinkingLevel | null {
  const key = modelThinkingPreferenceKey(providerId, modelId);
  if (!key) return null;
  try {
    const raw = localStorage.getItem(MODEL_THINKING_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const value = (parsed as Record<string, unknown>)[key];
    return typeof value === "string" && VALID_THINKING_LEVELS.has(value as ThinkingLevel)
      ? (value as ThinkingLevel)
      : null;
  } catch {
    return null;
  }
}

export function rememberModelThinkingLevel(
  providerId: string | undefined,
  modelId: string,
  level: ThinkingLevel,
): void {
  const key = modelThinkingPreferenceKey(providerId, modelId);
  if (!key || !VALID_THINKING_LEVELS.has(level)) return;
  try {
    const raw = localStorage.getItem(MODEL_THINKING_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    const current: Record<string, ThinkingLevel> =
      parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, ThinkingLevel>)
        : {};
    delete current[key];
    current[key] = level;
    const entries = Object.entries(current);
    const trimmed = entries.length > 100 ? Object.fromEntries(entries.slice(-100)) : current;
    localStorage.setItem(MODEL_THINKING_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Strictly best-effort local storage.
  }
}

export function resolveModelContextWindow(
  modelId: string,
  meta?: UpstreamModelMetadata,
): { tokens: number; source: "upstream" | "estimated" } {
  if (meta?.contextLength && meta.contextLength > 0) {
    return { tokens: meta.contextLength, source: "upstream" };
  }
  return { tokens: estimateModelContextWindow(modelId), source: "estimated" };
}
