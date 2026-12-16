import {
  clampPercent,
  formatTokenCount,
  LEGACY_RESPONSE_HEADERS_PLAN_NAME,
  LOCAL_RATELIMIT_CHANGED_EVENT,
  LOCAL_RATELIMIT_STORAGE_KEY,
  LOCAL_USAGE_CHANGED_EVENT,
  LOCAL_USAGE_STORAGE_KEY,
  numericField,
  PROVIDER_QUOTA_CHANGED_EVENT,
  PROVIDER_QUOTA_STORAGE_KEY,
  readJsonRecord,
  RESPONSE_HEADERS_PLAN_NAME,
  UPSTREAM_META_CHANGED_EVENT,
  UPSTREAM_META_STORAGE_KEY,
  type LocalProviderUsageStats,
  type ProviderQuotaSnapshot,
  type ProviderQuotaWindow,
  type ProviderRateLimitInfo,
} from "./types";
import { loadUpstreamModelMetaMap } from "./upstreamModelMeta";

function loadProviderQuotaMap(): Record<string, ProviderQuotaSnapshot> {
  return readJsonRecord<ProviderQuotaSnapshot>(PROVIDER_QUOTA_STORAGE_KEY);
}

export function saveProviderQuotaSnapshot(providerId: string, snapshot: ProviderQuotaSnapshot): void {
  if (!providerId) return;
  try {
    const current = loadProviderQuotaMap();
    current[providerId] = snapshot;
    localStorage.setItem(PROVIDER_QUOTA_STORAGE_KEY, JSON.stringify(current));
    window.dispatchEvent(new Event(PROVIDER_QUOTA_CHANGED_EVENT));
  } catch {
    // Best-effort cache.
  }
}

export function getProviderQuotaSnapshot(providerId?: string): ProviderQuotaSnapshot | null {
  if (!providerId) return null;
  return loadProviderQuotaMap()[providerId] ?? null;
}

function loadLocalProviderUsageMap(): Record<string, LocalProviderUsageStats> {
  return readJsonRecord<LocalProviderUsageStats>(LOCAL_USAGE_STORAGE_KEY);
}

function getLocalProviderUsage(providerId?: string): LocalProviderUsageStats | null {
  if (!providerId) return null;
  return loadLocalProviderUsageMap()[providerId] ?? null;
}

function loadLocalProviderRateLimitMap(): Record<string, ProviderRateLimitInfo> {
  return readJsonRecord<ProviderRateLimitInfo>(LOCAL_RATELIMIT_STORAGE_KEY);
}

export function getProviderRateLimitInfo(providerId?: string): ProviderRateLimitInfo | null {
  if (!providerId) return null;
  return loadLocalProviderRateLimitMap()[providerId] ?? null;
}

export function clearProviderConnectionTelemetry(providerId: string): void {
  for (const [key, event, load] of [
    [UPSTREAM_META_STORAGE_KEY, UPSTREAM_META_CHANGED_EVENT, loadUpstreamModelMetaMap],
    [PROVIDER_QUOTA_STORAGE_KEY, PROVIDER_QUOTA_CHANGED_EVENT, loadProviderQuotaMap],
    [LOCAL_RATELIMIT_STORAGE_KEY, LOCAL_RATELIMIT_CHANGED_EVENT, loadLocalProviderRateLimitMap],
  ] as const) {
    try {
      const map = load();
      if (!Object.hasOwn(map, providerId)) continue;
      delete map[providerId];
      localStorage.setItem(key, JSON.stringify(map));
      window.dispatchEvent(new Event(event));
    } catch {
      // Best-effort cache.
    }
  }
}

function parseResetHeaderValue(raw: string | null | undefined, nowMs = Date.now()): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) {
    const parsed = Date.parse(trimmed);
    return Number.isFinite(parsed) ? new Date(parsed).toISOString() : undefined;
  }
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    const num = Number(trimmed);
    if (!Number.isFinite(num) || num <= 0) return undefined;
    if (num > 1e12) return new Date(num).toISOString();
    if (num > 1e9) return new Date(num * 1000).toISOString();
    return new Date(nowMs + num * 1000).toISOString();
  }
  let deltaMs = 0;
  let matched = false;
  const re = /(\d+(?:\.\d+)?)(ms|s|m|h|d)/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(trimmed)) !== null) {
    const val = Number(m[1]);
    const unit = m[2].toLowerCase();
    if (!Number.isFinite(val)) continue;
    matched = true;
    if (unit === "ms") deltaMs += val;
    else if (unit === "s") deltaMs += val * 1000;
    else if (unit === "m") deltaMs += val * 60_000;
    else if (unit === "h") deltaMs += val * 3_600_000;
    else if (unit === "d") deltaMs += val * 86_400_000;
  }
  return matched && deltaMs > 0 ? new Date(nowMs + deltaMs).toISOString() : undefined;
}

function normalizeUtilizationHeaderPercent(raw: string | null | undefined): number | undefined {
  if (!raw) return undefined;
  const num = Number(raw.trim().replace(/%$/, ""));
  if (!Number.isFinite(num) || num < 0) return undefined;
  const pct = num <= 1 && !raw.includes("%") ? num * 100 : num;
  return clampPercent(pct);
}

export function parseRateLimitHeaders(
  headers: Headers | Record<string, string | undefined>,
  nowMs = Date.now(),
): ProviderRateLimitInfo | null {
  const read = (name: string): string | null => {
    if (typeof Headers !== "undefined" && headers instanceof Headers) {
      return headers.get(name);
    }
    const lower = name.toLowerCase();
    for (const [k, v] of Object.entries(headers as Record<string, string | undefined>)) {
      if (k.toLowerCase() === lower && typeof v === "string") return v;
    }
    return null;
  };

  const requestsLimit = numericField(
    read("x-ratelimit-limit-requests") ??
      read("anthropic-ratelimit-requests-limit") ??
      read("x-ratelimit-limit") ??
      read("ratelimit-limit"),
  );
  const requestsRemaining = numericField(
    read("x-ratelimit-remaining-requests") ??
      read("anthropic-ratelimit-requests-remaining") ??
      read("x-ratelimit-remaining") ??
      read("ratelimit-remaining"),
  );
  const requestsResetAt = parseResetHeaderValue(
    read("x-ratelimit-reset-requests") ??
      read("anthropic-ratelimit-requests-reset") ??
      read("x-ratelimit-reset") ??
      read("ratelimit-reset"),
    nowMs,
  );
  const tokensLimit = numericField(
    read("x-ratelimit-limit-tokens") ??
      read("anthropic-ratelimit-tokens-limit") ??
      read("anthropic-ratelimit-input-tokens-limit"),
  );
  const tokensRemaining = numericField(
    read("x-ratelimit-remaining-tokens") ??
      read("anthropic-ratelimit-tokens-remaining") ??
      read("anthropic-ratelimit-input-tokens-remaining"),
  );
  const tokensResetAt = parseResetHeaderValue(
    read("x-ratelimit-reset-tokens") ??
      read("anthropic-ratelimit-tokens-reset") ??
      read("anthropic-ratelimit-input-tokens-reset"),
    nowMs,
  );

  const windows: ProviderQuotaWindow[] = [];
  const u5h = normalizeUtilizationHeaderPercent(read("anthropic-ratelimit-unified-5h-utilization"));
  if (u5h !== undefined) {
    const resetsAt = parseResetHeaderValue(read("anthropic-ratelimit-unified-5h-reset"), nowMs);
    windows.push({
      id: "five_hour",
      label: "5 小时",
      shortLabel: "5h",
      percentUsed: u5h,
      ...(resetsAt ? { resetsAt } : {}),
    });
  }
  const u7d = normalizeUtilizationHeaderPercent(read("anthropic-ratelimit-unified-7d-utilization"));
  if (u7d !== undefined) {
    const resetsAt = parseResetHeaderValue(read("anthropic-ratelimit-unified-7d-reset"), nowMs);
    windows.push({
      id: "weekly",
      label: "7 天",
      shortLabel: "周",
      percentUsed: u7d,
      ...(resetsAt ? { resetsAt } : {}),
    });
  }

  if (
    requestsLimit === undefined &&
    requestsRemaining === undefined &&
    tokensLimit === undefined &&
    tokensRemaining === undefined &&
    windows.length === 0
  ) {
    return null;
  }

  return {
    capturedAt: nowMs,
    ...(requestsLimit !== undefined ? { requestsLimit } : {}),
    ...(requestsRemaining !== undefined ? { requestsRemaining } : {}),
    ...(requestsResetAt ? { requestsResetAt } : {}),
    ...(tokensLimit !== undefined ? { tokensLimit } : {}),
    ...(tokensRemaining !== undefined ? { tokensRemaining } : {}),
    ...(tokensResetAt ? { tokensResetAt } : {}),
    ...(windows.length ? { windows } : {}),
  };
}

export function formatRateLimitSummary(rateLimit?: ProviderRateLimitInfo | null): string | null {
  if (!rateLimit) return null;
  const parts: string[] = [];
  if (rateLimit.requestsRemaining !== undefined) {
    parts.push(
      rateLimit.requestsLimit !== undefined
        ? `请求余 ${Math.round(rateLimit.requestsRemaining)}/${Math.round(rateLimit.requestsLimit)}`
        : `请求余 ${Math.round(rateLimit.requestsRemaining)}`,
    );
  }
  if (rateLimit.tokensRemaining !== undefined) {
    parts.push(
      rateLimit.tokensLimit !== undefined
        ? `容量余 ${formatTokenCount(rateLimit.tokensRemaining)}/${formatTokenCount(rateLimit.tokensLimit)}`
        : `容量余 ${formatTokenCount(rateLimit.tokensRemaining)}`,
    );
  }
  return parts.length ? parts.join(" · ") : null;
}

export function buildLocalTrackedQuotaSnapshot(
  providerId: string | undefined,
  fetchedAt = Date.now(),
  reason?: string,
): ProviderQuotaSnapshot {
  const usage = getLocalProviderUsage(providerId);
  const rateLimit = getProviderRateLimitInfo(providerId);
  const rateSummary = formatRateLimitSummary(rateLimit);

  if (rateLimit?.windows && rateLimit.windows.length > 0) {
    const maxPct = Math.round(Math.max(...rateLimit.windows.map((w) => w.percentUsed)));
    const headline = rateLimit.windows
      .slice(0, 2)
      .map((w) => `${w.shortLabel} ${Math.round(w.percentUsed)}%`)
      .join(" · ");
    const localNote = usage && usage.requests > 0 ? `本机 ${usage.requests} 次` : undefined;
    return {
      status: "ok",
      fetchedAt,
      headline,
      planName: RESPONSE_HEADERS_PLAN_NAME,
      source: "response-headers",
      detail: [rateSummary, localNote, "仅存本机"].filter(Boolean).join(" · "),
      usedPercent: maxPct,
      windows: rateLimit.windows,
      ...(usage ? { localUsage: usage } : {}),
      rateLimit,
    };
  }

  if (rateLimit && rateSummary) {
    const shortChip =
      rateLimit.tokensRemaining !== undefined && rateLimit.tokensLimit
        ? `每分钟剩余容量 ${formatTokenCount(rateLimit.tokensRemaining)}`
        : rateLimit.requestsRemaining !== undefined && rateLimit.requestsLimit
          ? `每分钟剩余请求 ${Math.round(rateLimit.requestsRemaining)}/${Math.round(rateLimit.requestsLimit)}`
          : rateSummary;
    const localNote =
      usage && usage.requests > 0
        ? `本机累计 ${usage.requests} 次 · ${formatTokenCount(usage.promptTokens + usage.completionTokens)} 用量`
        : "本机离线计数已就绪";
    const pct =
      rateLimit.tokensLimit && rateLimit.tokensRemaining !== undefined && rateLimit.tokensLimit > 0
        ? Math.min(100, Math.max(0, Math.round(((rateLimit.tokensLimit - rateLimit.tokensRemaining) / rateLimit.tokensLimit) * 100)))
        : rateLimit.requestsLimit && rateLimit.requestsRemaining !== undefined && rateLimit.requestsLimit > 0
          ? Math.min(100, Math.max(0, Math.round(((rateLimit.requestsLimit - rateLimit.requestsRemaining) / rateLimit.requestsLimit) * 100)))
          : undefined;
    return {
      status: "local-tracked",
      fetchedAt,
      headline: shortChip,
      detail: [rateSummary, localNote, reason].filter(Boolean).join(" · "),
      ...(pct !== undefined ? { usedPercent: pct } : {}),
      ...(usage ? { localUsage: usage } : {}),
      rateLimit,
    };
  }

  if (usage && usage.requests > 0) {
    const total = usage.promptTokens + usage.completionTokens;
    return {
      status: "local-tracked",
      fetchedAt,
      headline: `本机 ${usage.requests} 次 · ${formatTokenCount(total)} 用量`,
      detail: `${reason ? `${reason} · ` : ""}累计输入 ${formatTokenCount(usage.promptTokens)} / 输出 ${formatTokenCount(usage.completionTokens)}（仅存本机，不上传）`,
      localUsage: usage,
    };
  }
  return {
    status: "local-tracked",
    fetchedAt,
    headline: "本机离线统计 · 0 次",
    detail: reason
      ? `${reason}；对话后将自动记录可用余量并在本机累计用量（不上传）`
      : "该服务商暂不支持自动查询余额；对话后将自动记录可用余量并在本机累计用量（永不上传）",
    ...(usage ? { localUsage: usage } : {}),
  };
}

/**
 * Capture live upstream rate-limit / rolling-window headers from an inference response.
 * Stored strictly offline in localStorage and merged into the provider's quota snapshot.
 */
export function recordProviderRateLimitHeaders(
  providerId: string | undefined,
  headers: Headers | Record<string, string | undefined>,
): ProviderRateLimitInfo | null {
  if (!providerId) return null;
  const info = parseRateLimitHeaders(headers);
  if (!info) return null;
  try {
    const map = loadLocalProviderRateLimitMap();
    map[providerId] = info;
    localStorage.setItem(LOCAL_RATELIMIT_STORAGE_KEY, JSON.stringify(map));
    window.dispatchEvent(new Event(LOCAL_RATELIMIT_CHANGED_EVENT));

    const existing = getProviderQuotaSnapshot(providerId);
    if (
      !existing ||
      existing.status === "local-tracked" ||
      existing.source === "response-headers" ||
      existing.planName === RESPONSE_HEADERS_PLAN_NAME ||
      existing.planName === LEGACY_RESPONSE_HEADERS_PLAN_NAME
    ) {
      saveProviderQuotaSnapshot(providerId, buildLocalTrackedQuotaSnapshot(providerId, info.capturedAt));
    } else if (existing.status === "ok") {
      saveProviderQuotaSnapshot(providerId, { ...existing, rateLimit: info });
    }
  } catch {
    // Best-effort offline cache.
  }
  return info;
}

/**
 * Record custom provider token usage strictly in local browser storage.
 * Never transmitted to any remote server.
 */
export function recordLocalProviderUsage(
  providerId: string | undefined,
  delta: { promptTokens?: number; completionTokens?: number },
): void {
  if (!providerId) return;
  try {
    const map = loadLocalProviderUsageMap();
    const prev = map[providerId] ?? { requests: 0, promptTokens: 0, completionTokens: 0, updatedAt: 0 };
    const next: LocalProviderUsageStats = {
      requests: prev.requests + 1,
      promptTokens: prev.promptTokens + Math.max(0, Math.round(delta.promptTokens ?? 0)),
      completionTokens: prev.completionTokens + Math.max(0, Math.round(delta.completionTokens ?? 0)),
      updatedAt: Date.now(),
    };
    map[providerId] = next;
    localStorage.setItem(LOCAL_USAGE_STORAGE_KEY, JSON.stringify(map));
    window.dispatchEvent(new Event(LOCAL_USAGE_CHANGED_EVENT));

    const existingQuota = getProviderQuotaSnapshot(providerId);
    if (
      existingQuota?.status === "local-tracked" ||
      existingQuota?.source === "response-headers" ||
      existingQuota?.planName === RESPONSE_HEADERS_PLAN_NAME ||
      existingQuota?.planName === LEGACY_RESPONSE_HEADERS_PLAN_NAME
    ) {
      saveProviderQuotaSnapshot(providerId, buildLocalTrackedQuotaSnapshot(providerId, next.updatedAt));
    }
  } catch {
    // Local offline stats are strictly best-effort.
  }
}
