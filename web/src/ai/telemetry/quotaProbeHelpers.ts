import {
  asRecord,
  clampPercent,
  formatMoney,
  formatPeriodEndDate,
  numericField,
  type ProviderQuotaSnapshot,
  type ProviderQuotaWindow,
} from "./types";

export const LOCAL_TRACKED_ONLY_HOSTS = new Set([
  "api.openai.com",
  "api.anthropic.com",
  "generativelanguage.googleapis.com",
  "opencode.ai",
  "dashscope.aliyuncs.com",
  "dashscope-intl.aliyuncs.com",
  "coding.dashscope.aliyuncs.com",
  "ark.cn-beijing.volces.com",
  "api.lkeap.cloud.tencent.com",
  "api.x.ai",
  "api.groq.com",
  "api.mistral.ai",
  "api.together.xyz",
]);

export interface QuotaJsonResponse {
  ok: boolean;
  status: number;
  data: unknown;
}

export interface QuotaProbeContext {
  host: string;
  origin: string;
  pathname: string;
  providerPreset: string;
  providerId?: string;
  fetchedAt: number;
  getJson: (url: string, authMode?: "bearer" | "raw") => Promise<QuotaJsonResponse>;
  attachRateLimit: (snapshot: ProviderQuotaSnapshot) => ProviderQuotaSnapshot;
  balanceError: (res: { status: number }) => ProviderQuotaSnapshot;
  missingBalance: () => ProviderQuotaSnapshot;
  balanceSnapshot: (
    currency: "CNY" | "USD",
    total: number,
    parts: [string, number | undefined][],
    fallbackDetail: string,
  ) => ProviderQuotaSnapshot;
  windowSnapshot: (
    windows: NonNullable<ProviderQuotaSnapshot["windows"]>,
    extra: Partial<ProviderQuotaSnapshot>,
  ) => ProviderQuotaSnapshot;
  formatPeriodLabel: (end?: string) => string | undefined;
}

export function unwrapDataRecord(payload: unknown): Record<string, unknown> | null {
  const rec = asRecord(payload);
  if (!rec) return null;
  return asRecord(rec.data) ?? rec;
}

export function describeWindowType(rawType: string): { id: string; label: string; shortLabel: string } {
  const normalized = rawType.trim().toLowerCase();
  if (normalized === "five_hour" || normalized === "fivehour" || normalized === "5h" || normalized === "hourly") {
    return { id: "five_hour", label: "5 小时", shortLabel: "5h" };
  }
  if (normalized === "weekly" || normalized === "seven_day" || normalized === "7d" || normalized === "week") {
    return { id: "weekly", label: "7 天", shortLabel: "周" };
  }
  if (normalized === "monthly" || normalized === "thirty_day" || normalized === "30d" || normalized === "month") {
    return { id: "monthly", label: "本月", shortLabel: "月" };
  }
  if (normalized === "daily" || normalized === "1d" || normalized === "day") {
    return { id: "daily", label: "今日", shortLabel: "日" };
  }
  return { id: normalized || "window", label: rawType.trim() || "周期", shortLabel: rawType.trim() || "期" };
}

export function extractQuotaWindows(source: unknown): ProviderQuotaWindow[] {
  if (!source || typeof source !== "object") return [];
  const sourceRec = asRecord(source);
  const windows: ProviderQuotaWindow[] = [];
  const seenIds = new Set<string>();

  const pushWindow = (
    rawType: string,
    rawPct: unknown,
    resetsAtRaw?: unknown,
    usedRaw?: unknown,
    limitRaw?: unknown,
  ) => {
    const pct =
      numericField(rawPct) ??
      (numericField(usedRaw) !== undefined && numericField(limitRaw) && Number(limitRaw) > 0
        ? (Number(usedRaw) / Number(limitRaw)) * 100
        : undefined);
    if (pct === undefined) return;
    const meta = describeWindowType(rawType);
    if (seenIds.has(meta.id)) return;
    seenIds.add(meta.id);
    const resetsAt = typeof resetsAtRaw === "string" && resetsAtRaw.trim() ? resetsAtRaw.trim() : undefined;
    windows.push({
      id: meta.id,
      label: meta.label,
      shortLabel: meta.shortLabel,
      percentUsed: clampPercent(pct),
      ...(resetsAt ? { resetsAt } : {}),
    });
  };

  const listCandidate: unknown[] | null = Array.isArray(sourceRec?.limits)
    ? sourceRec.limits
    : Array.isArray(sourceRec?.windows)
      ? sourceRec.windows
      : Array.isArray(sourceRec?.quotas)
        ? sourceRec.quotas
        : Array.isArray(source)
          ? source
          : null;

  if (listCandidate) {
    for (const rawItem of listCandidate) {
      const item = asRecord(rawItem);
      if (!item) continue;
      const wType = String(item.type ?? item.window ?? item.period ?? item.name ?? "");
      if (!wType) continue;
      pushWindow(
        wType,
        item.percentUsed ??
          item.percent_used ??
          item.utilizationPercent ??
          item.utilization_percent ??
          item.utilization ??
          item.usedPercent ??
          item.used_percent ??
          item.percentage,
        item.resetsAt ?? item.resets_at ?? item.resetAt ?? item.reset_at ?? item.nextResetAt,
        item.used ?? item.currentUsage ?? item.current_usage,
        item.limit ?? item.maxUsage ?? item.max_usage ?? item.quota,
      );
    }
  }

  if (sourceRec) {
    for (const key of [
      "five_hour",
      "fiveHour",
      "5h",
      "hourly",
      "daily",
      "weekly",
      "seven_day",
      "7d",
      "monthly",
      "thirty_day",
      "30d",
    ]) {
      const entry = asRecord(sourceRec[key]);
      if (!entry) continue;
      pushWindow(
        key,
        entry.percentUsed ??
          entry.percent_used ??
          entry.utilizationPercent ??
          entry.utilization ??
          entry.usedPercent ??
          entry.used_percent ??
          entry.percentage,
        entry.resetsAt ?? entry.resets_at ?? entry.resetAt ?? entry.reset_at,
        entry.used ?? entry.currentUsage,
        entry.limit ?? entry.maxUsage ?? entry.quota,
      );
    }
  }

  return windows;
}

export function createQuotaSnapshotBuilders(fetchedAt: number) {
  return {
    balanceError: (res: { status: number }): ProviderQuotaSnapshot => ({
      status: "error",
      fetchedAt,
      headline: res.status === 401 || res.status === 403 ? "密钥无效或已过期" : "余额查询失败",
    }),
    missingBalance: (): ProviderQuotaSnapshot => ({
      status: "error",
      fetchedAt,
      headline: "未返回余额数据",
    }),
    balanceSnapshot: (
      currency: "CNY" | "USD",
      total: number,
      parts: [string, number | undefined][],
      fallbackDetail: string,
    ): ProviderQuotaSnapshot => ({
      status: "ok",
      fetchedAt,
      currency,
      headline: `余 ${formatMoney(total, currency)}`,
      detail:
        parts
          .flatMap(([label, val]) => (val !== undefined ? [`${label} ${formatMoney(val, currency)}`] : []))
          .join(" · ") || fallbackDetail,
    }),
    windowSnapshot: (
      windows: NonNullable<ProviderQuotaSnapshot["windows"]>,
      extra: Partial<ProviderQuotaSnapshot>,
    ): ProviderQuotaSnapshot => ({
      status: "ok",
      fetchedAt,
      usedPercent: Math.round(Math.max(...windows.map((w) => w.percentUsed))),
      headline: windows
        .slice(0, 2)
        .map((w) => `${w.shortLabel} ${Math.round(w.percentUsed)}%`)
        .join(" · "),
      windows,
      ...extra,
    }),
    formatPeriodLabel: (end?: string) => (end ? `周期至 ${formatPeriodEndDate(end) ?? end}` : undefined),
  };
}
