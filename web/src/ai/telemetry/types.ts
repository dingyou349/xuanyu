import type { ThinkingLevel } from "../../aiModelService";

export interface UpstreamModelMetadata {
  id: string;
  name?: string;
  contextLength?: number;
  maxOutputTokens?: number;
  supportsReasoning?: boolean;
  supportsOff?: boolean;
  reasoningEfforts?: ThinkingLevel[];
  capabilitySource?: string;
  supportsVision?: boolean;
  supportsTools?: boolean;
  isFree?: boolean;
  supportedEndpoints?: string[];
}

export interface ProviderModelMetaCache {
  fetchedAt: number;
  models: Record<string, UpstreamModelMetadata>;
}

export interface ProviderQuotaWindow {
  id: string;
  label: string;
  shortLabel: string;
  percentUsed: number;
  resetsAt?: string;
}

export interface LocalProviderUsageStats {
  requests: number;
  promptTokens: number;
  completionTokens: number;
  updatedAt: number;
}

export interface ProviderRateLimitInfo {
  capturedAt: number;
  requestsLimit?: number;
  requestsRemaining?: number;
  requestsResetAt?: string;
  tokensLimit?: number;
  tokensRemaining?: number;
  tokensResetAt?: string;
  windows?: ProviderQuotaWindow[];
}

export interface ProviderQuotaSnapshot {
  status: "ok" | "local-free" | "local-tracked" | "error";
  fetchedAt: number;
  headline: string;
  detail?: string;
  planName?: string;
  periodEnd?: string;
  balanceLabel?: string;
  usedPercent?: number;
  windows?: ProviderQuotaWindow[];
  currency?: "CNY" | "USD" | "PTS";
  localUsage?: LocalProviderUsageStats;
  rateLimit?: ProviderRateLimitInfo;
  source?: "response-headers";
}

export type ReasoningOffWireFormat =
  | "anthropic-disabled"
  | "gemini-zero"
  | "enable-thinking-false"
  | "thinking-disabled"
  | "reasoning-effort-none";

export interface ModelReasoningSupport {
  supported: boolean;
  supportsOff: boolean;
  source: "upstream" | "model-id" | "none";
  levels: readonly ThinkingLevel[];
  wireFormat:
    | "openai-reasoning"
    | "openai-compatible-effort"
    | "anthropic-thinking"
    | "gemini-thinking"
    | "none";
  offWireFormat?: ReasoningOffWireFormat;
  hint: string;
}

export const RESPONSE_HEADERS_PLAN_NAME = "实时额度";
export const LEGACY_RESPONSE_HEADERS_PLAN_NAME = "实时响应头窗口";

export const UPSTREAM_META_STORAGE_KEY = "xuanyu.ai.upstream.meta.v1";
export const SERVER_CATALOG_META_PROVIDER_ID = "server";
export const PUBLIC_REGISTRY_META_PROVIDER_ID = "__public_registry__";
export const PROVIDER_QUOTA_STORAGE_KEY = "xuanyu.ai.provider.quota.v1";
export const LOCAL_USAGE_STORAGE_KEY = "xuanyu.ai.provider.local_usage.v1";
export const LOCAL_RATELIMIT_STORAGE_KEY = "xuanyu.ai.provider.ratelimit.v1";
export const MODEL_THINKING_STORAGE_KEY = "xuanyu.ai.model.thinking.v1";
export const UPSTREAM_META_CHANGED_EVENT = "xuanyu:ai-upstream-meta-changed";
export const PROVIDER_QUOTA_CHANGED_EVENT = "xuanyu:ai-provider-quota-changed";
export const LOCAL_USAGE_CHANGED_EVENT = "xuanyu:ai-local-usage-changed";
export const LOCAL_RATELIMIT_CHANGED_EVENT = "xuanyu:ai-local-ratelimit-changed";

export function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function readJsonRecord<T>(key: string): Record<string, T> {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, T>)
      : {};
  } catch {
    return {};
  }
}

export function numericField(value: unknown): number | undefined {
  const n = typeof value === "string" ? Number(value) : typeof value === "number" ? value : NaN;
  return Number.isFinite(n) ? n : undefined;
}

export function clampPercent(value: number): number {
  return Math.min(100, Math.max(0, Math.round(value * 10) / 10));
}

export function formatMoney(value: number, currency: "CNY" | "USD"): string {
  const symbol = currency === "CNY" ? "¥" : "$";
  if (!Number.isFinite(value)) return `${symbol}0.00`;
  return `${symbol}${value.toFixed(2)}`;
}

export function formatTokenCount(tokens?: number): string {
  if (tokens === undefined || !Number.isFinite(tokens) || tokens < 0) return "0";
  const rounded = Math.round(tokens);
  if (rounded >= 1_000_000) {
    const m = rounded / 1_000_000;
    return `${m >= 10 || Number.isInteger(m) ? Math.round(m) : m.toFixed(1)}M`;
  }
  if (rounded >= 10_000) {
    return `${Math.round(rounded / 1000)}K`;
  }
  if (rounded >= 1_000) {
    return `${(rounded / 1000).toFixed(1)}K`;
  }
  return String(rounded);
}

export function formatTokenSpeed(tokensPerSecond?: number): string | null {
  if (tokensPerSecond === undefined || !Number.isFinite(tokensPerSecond) || tokensPerSecond <= 0) {
    return null;
  }
  return tokensPerSecond >= 100
    ? `${Math.round(tokensPerSecond)} tok/s`
    : `${tokensPerSecond.toFixed(1)} tok/s`;
}

export function computeTokensPerSecond(tokens: number, elapsedMs: number): number | undefined {
  if (!Number.isFinite(tokens) || tokens <= 0 || !Number.isFinite(elapsedMs) || elapsedMs < 80) {
    return undefined;
  }
  return Number((tokens / (elapsedMs / 1000)).toFixed(1));
}

export function formatResetCountdown(iso?: string, nowMs = Date.now()): string | null {
  if (!iso || typeof iso !== "string") return null;
  const target = Date.parse(iso);
  if (!Number.isFinite(target)) return null;
  const diffMs = target - nowMs;
  if (diffMs <= 60_000) return "即将重置";
  const totalMinutes = Math.round(diffMs / 60_000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  if (days >= 1) return hours > 0 ? `${days}天${hours}h 后重置` : `${days}天后重置`;
  if (hours >= 1) return minutes > 0 ? `${hours}h ${minutes}m 后重置` : `${hours}h 后重置`;
  return `${minutes}m 后重置`;
}

export function formatPeriodEndDate(iso?: string): string | null {
  if (!iso || typeof iso !== "string") return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}
