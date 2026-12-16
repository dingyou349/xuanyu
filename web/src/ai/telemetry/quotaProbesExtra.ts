import { buildLocalTrackedQuotaSnapshot } from "./rateLimitAndUsage";
import {
  describeWindowType,
  unwrapDataRecord,
  type QuotaProbeContext,
} from "./quotaProbeHelpers";
import {
  asRecord,
  clampPercent,
  formatMoney,
  numericField,
  type ProviderQuotaSnapshot,
  type ProviderQuotaWindow,
} from "./types";

async function probeBigModelQuota(ctx: QuotaProbeContext): Promise<ProviderQuotaSnapshot> {
  const { origin, pathname, fetchedAt, getJson, attachRateLimit, windowSnapshot, providerId } = ctx;
  const monitorUrl = `${origin}/api/monitor/usage/quota/limit`;
  let res = await getJson(monitorUrl, "bearer").catch(() => null);
  if (!res?.ok && (res?.status === 401 || res?.status === 403)) {
    res = await getJson(monitorUrl, "raw").catch(() => null);
  }
  const root = asRecord(res?.data);
  const inner = asRecord(root?.data);
  const rawLimits = Array.isArray(inner?.limits)
    ? inner.limits
    : Array.isArray(root?.limits)
      ? root.limits
      : [];

  if (res?.ok && rawLimits.length > 0) {
    const windows: ProviderQuotaWindow[] = [];
    const seen = new Set<string>();
    for (const rawItem of rawLimits) {
      const item = asRecord(rawItem);
      if (!item) continue;
      const pct = numericField(item.percentage ?? item.percentUsed ?? item.usedPercent);
      if (pct === undefined) continue;
      const rawType = String(item.type ?? "").toUpperCase();
      const unit = numericField(item.unit);
      const num = numericField(item.number);
      let id = rawType.toLowerCase() || `limit_${windows.length}`;
      let label = "用量窗口";
      let shortLabel = "窗";
      if (rawType === "TOKENS_LIMIT") {
        if (unit === 3 && num === 5) {
          id = "five_hour";
          label = "5 小时";
          shortLabel = "5h";
        } else if (unit === 6 || (unit === 3 && num === 168)) {
          id = "weekly";
          label = "7 天";
          shortLabel = "周";
        } else if (unit === 5) {
          id = "monthly";
          label = "本月";
          shortLabel = "月";
        } else {
          id = `tokens_${windows.length}`;
          label = num && unit === 3 ? `${num} 小时` : "额度";
          shortLabel = num && unit === 3 ? `${num}h` : "额";
        }
      } else if (rawType === "TIME_LIMIT") {
        id = "mcp_time";
        label = "时长额度";
        shortLabel = "时";
      } else {
        const desc = describeWindowType(rawType);
        id = desc.id;
        label = desc.label;
        shortLabel = desc.shortLabel;
      }
      if (seen.has(id)) id = `${id}_${windows.length}`;
      seen.add(id);
      const resetMs = numericField(item.nextResetTime ?? item.resetTime);
      const resetsAt =
        resetMs && resetMs > 1e9
          ? new Date(resetMs > 1e12 ? resetMs : resetMs * 1000).toISOString()
          : typeof item.nextResetTime === "string"
            ? item.nextResetTime
            : undefined;
      windows.push({
        id,
        label,
        shortLabel,
        percentUsed: clampPercent(pct),
        ...(resetsAt ? { resetsAt } : {}),
      });
    }
    if (windows.length > 0) {
      return attachRateLimit(
        windowSnapshot(windows, {
          planName: "智谱 Coding Plan",
          detail: "来自智谱官方 Coding Plan 配额监控",
        }),
      );
    }
  }
  return buildLocalTrackedQuotaSnapshot(
    providerId,
    fetchedAt,
    pathname.includes("/coding")
      ? "智谱 Coding Plan 暂未返回窗口数据（请核对 Coding 专属 Key）"
      : "智谱标准按量 Key 未开放余额查询",
  );
}

async function probeKimiCodingQuota(ctx: QuotaProbeContext): Promise<ProviderQuotaSnapshot> {
  const { origin, fetchedAt, getJson, attachRateLimit, providerId } = ctx;
  const res = await getJson(`${origin}/coding/v1/usages`).catch(() => null);
  if (res?.status === 401 || res?.status === 403) {
    return {
      status: "error",
      fetchedAt,
      headline: "密钥验证失败",
      detail: "请核对 sk-kimi- 开头的 Kimi Code 专属密钥。",
    };
  }
  if (res?.ok && res.data) {
    const d = unwrapDataRecord(res.data);
    const windows: ProviderQuotaWindow[] = [];
    const rawLimits = Array.isArray(d?.limits) ? d.limits : [];
    for (const rawEntry of rawLimits) {
      const entry = asRecord(rawEntry);
      if (!entry) continue;
      const detail = asRecord(entry.detail) ?? entry;
      const limit = numericField(detail.limit);
      const used = numericField(detail.used);
      const remaining = numericField(detail.remaining);
      if (!limit || limit <= 0) continue;
      const pct =
        used !== undefined
          ? (used / limit) * 100
          : remaining !== undefined
            ? ((limit - remaining) / limit) * 100
            : undefined;
      if (pct === undefined) continue;
      const winObj = asRecord(entry.window);
      const duration = numericField(winObj?.duration);
      const timeUnit = String(winObj?.timeUnit ?? "").toUpperCase();
      let id = `window_${windows.length}`;
      let label = "周期";
      let shortLabel = "期";
      if (timeUnit.includes("MINUTE") && duration === 300) {
        id = "five_hour";
        label = "5 小时";
        shortLabel = "5h";
      } else if (timeUnit.includes("HOUR") && duration === 5) {
        id = "five_hour";
        label = "5 小时";
        shortLabel = "5h";
      } else if (timeUnit.includes("DAY") && duration === 7) {
        id = "weekly";
        label = "7 天";
        shortLabel = "周";
      } else if (duration) {
        const hrs = timeUnit.includes("MINUTE") ? Math.round(duration / 60) : duration;
        id = `win_${hrs}h`;
        label = `${hrs} 小时`;
        shortLabel = `${hrs}h`;
      }
      const resetsAt = typeof detail.resetTime === "string" ? detail.resetTime : undefined;
      windows.push({
        id,
        label,
        shortLabel,
        percentUsed: clampPercent(pct),
        ...(resetsAt ? { resetsAt } : {}),
      });
    }
    const usageObj = asRecord(d?.usage);
    const macroLimit = numericField(usageObj?.limit);
    const macroRemaining = numericField(usageObj?.remaining);
    const macroUsed = numericField(usageObj?.used);
    if (macroLimit && macroLimit > 0 && (macroRemaining !== undefined || macroUsed !== undefined)) {
      const pct =
        macroUsed !== undefined
          ? (macroUsed / macroLimit) * 100
          : ((macroLimit - (macroRemaining ?? 0)) / macroLimit) * 100;
      const resetsAt = typeof usageObj?.resetTime === "string" ? usageObj.resetTime : undefined;
      windows.push({
        id: "cycle",
        label: "周期总配额",
        shortLabel: "周期",
        percentUsed: clampPercent(pct),
        ...(resetsAt ? { resetsAt } : {}),
      });
    }
    if (windows.length > 0) {
      const userObj = asRecord(d?.user);
      const membershipObj = asRecord(userObj?.membership);
      const parallelObj = asRecord(d?.parallel);
      const rawTier = String(membershipObj?.level ?? "").replace(/^LEVEL_/i, "");
      const planName = rawTier ? `Kimi Code · ${rawTier}` : "Kimi Coding Plan";
      const parallelLimit = numericField(parallelObj?.limit);
      const maxPct = Math.round(Math.max(...windows.map((w) => w.percentUsed)));
      const headline = windows
        .slice(0, 2)
        .map((w) => `${w.shortLabel} ${Math.round(w.percentUsed)}%`)
        .join(" · ");
      return attachRateLimit({
        status: "ok",
        fetchedAt,
        planName,
        headline,
        detail: [planName, parallelLimit ? `并发上限 ${parallelLimit}` : undefined].filter(Boolean).join(" · "),
        usedPercent: maxPct,
        windows,
      });
    }
  }
  return buildLocalTrackedQuotaSnapshot(providerId, fetchedAt, "暂无额度数据");
}

async function probeMiniMaxQuota(ctx: QuotaProbeContext): Promise<ProviderQuotaSnapshot> {
  const { host, fetchedAt, getJson, attachRateLimit, providerId } = ctx;
  const minimaxOrigin = host === "api.minimax.io" ? "https://api.minimax.io" : "https://api.minimaxi.com";
  let res = await getJson(`${minimaxOrigin}/v1/api/openplatform/coding_plan/remains`).catch(() => null);
  if (!res?.ok && res?.status === 404) {
    res = await getJson(`${minimaxOrigin}/v1/token_plan/remains`).catch(() => null);
  }
  const root = asRecord(res?.data);
  const baseResp = asRecord(root?.base_resp);
  const inner = asRecord(root?.data);
  const statusCode = numericField(baseResp?.status_code);
  const list = Array.isArray(root?.model_remains)
    ? root.model_remains
    : Array.isArray(inner?.model_remains)
      ? inner.model_remains
      : [];

  if (res?.ok && (statusCode === undefined || statusCode === 0) && list.length > 0) {
    const records = list.map(asRecord).filter((item): item is Record<string, unknown> => item !== null);
    const target =
      records.find((item) => (numericField(item.current_interval_total_count) ?? 0) > 0) ?? records[0];
    const windows: ProviderQuotaWindow[] = [];
    const total = numericField(target?.current_interval_total_count);
    const reportedRem = numericField(target?.current_interval_usage_count);
    const remPct = numericField(target?.current_interval_remaining_percent);
    let pct5h: number | undefined;
    if (remPct !== undefined) {
      pct5h = 100 - remPct;
    } else if (total && total > 0 && reportedRem !== undefined) {
      pct5h = ((total - Math.min(total, reportedRem)) / total) * 100;
    }
    if (pct5h !== undefined) {
      const endTime = numericField(target?.end_time);
      const remainsTime = numericField(target?.remains_time);
      const resetsAt =
        endTime && endTime > 1e9
          ? new Date(endTime > 1e12 ? endTime : endTime * 1000).toISOString()
          : remainsTime && remainsTime > 0
            ? new Date(fetchedAt + (remainsTime > 1e5 ? remainsTime : remainsTime * 1000)).toISOString()
            : undefined;
      windows.push({
        id: "five_hour",
        label: "5 小时",
        shortLabel: "5h",
        percentUsed: clampPercent(pct5h),
        ...(resetsAt ? { resetsAt } : {}),
      });
    }
    const weekTotal = numericField(target?.current_weekly_total_count);
    const weekRem = numericField(target?.current_weekly_usage_count);
    if (weekTotal && weekTotal > 0 && weekRem !== undefined) {
      const weekEnd = numericField(target?.weekly_end_time);
      const weekReset =
        weekEnd && weekEnd > 1e9 ? new Date(weekEnd > 1e12 ? weekEnd : weekEnd * 1000).toISOString() : undefined;
      windows.push({
        id: "weekly",
        label: "7 天",
        shortLabel: "周",
        percentUsed: clampPercent(((weekTotal - Math.min(weekTotal, weekRem)) / weekTotal) * 100),
        ...(weekReset ? { resetsAt: weekReset } : {}),
      });
    }
    if (windows.length > 0) {
      const maxPct = Math.round(Math.max(...windows.map((w) => w.percentUsed)));
      const headline = windows
        .slice(0, 2)
        .map((w) => `${w.shortLabel} ${Math.round(w.percentUsed)}%`)
        .join(" · ");
      const modelLabel =
        typeof target?.model_name === "string" && target.model_name.trim()
          ? target.model_name.trim()
          : "MiniMax Coding Plan";
      return attachRateLimit({
        status: "ok",
        fetchedAt,
        planName: "MiniMax Coding Plan",
        headline,
        detail: [
          modelLabel,
          total && reportedRem !== undefined ? `当前窗口余 ${Math.round(reportedRem)}/${Math.round(total)}` : undefined,
        ]
          .filter(Boolean)
          .join(" · "),
        usedPercent: maxPct,
        windows,
      });
    }
  }
  return buildLocalTrackedQuotaSnapshot(
    providerId,
    fetchedAt,
    "MiniMax 标准按量 Key 未开放余额查询（Coding Plan Key 自动查窗口）",
  );
}

/**
 * Probes 8–12: BigModel/Z.ai, Kimi Coding Plan, MiniMax Coding/Token Plan,
 * Kilo Gateway, and generic One-API/New-API billing endpoints.
 */
export async function probeExtraProviderQuota(ctx: QuotaProbeContext): Promise<ProviderQuotaSnapshot | null> {
  const { host, origin, providerPreset, fetchedAt, getJson, attachRateLimit, providerId } = ctx;

  // 8. 智谱 Coding Plan / BigModel / Z.ai
  if (host === "open.bigmodel.cn" || host === "api.z.ai") {
    return probeBigModelQuota(ctx);
  }

  // 9. Kimi Coding Plan
  if (host === "api.kimi.com" || host === "api.kimi.ai") {
    return probeKimiCodingQuota(ctx);
  }

  // 10. MiniMax Coding / Token Plan
  if (host === "api.minimax.cn" || host === "api.minimaxi.com" || host === "api.minimax.io") {
    return probeMiniMaxQuota(ctx);
  }

  // 11. Kilo Gateway
  if (host === "api.kilo.ai" || host === "ai-gateway.kilo.ai") {
    const res = await getJson("https://api.kilo.ai/api/profile/balance").catch(() => null);
    if (res?.ok && res.data) {
      const d = unwrapDataRecord(res.data);
      const balance = numericField(d?.balance ?? d?.credits ?? d?.remaining ?? d?.available);
      const total = numericField(d?.total ?? d?.limit ?? d?.totalCredits);
      if (balance !== undefined) {
        const usedPercent =
          total && total > 0 ? Math.min(100, Math.max(0, Math.round(((total - balance) / total) * 100))) : undefined;
        return attachRateLimit({
          status: "ok",
          fetchedAt,
          currency: "USD",
          headline: `余 ${formatMoney(balance, "USD")}`,
          detail: total !== undefined ? `总额度 ${formatMoney(total, "USD")}` : "Kilo Gateway 余额可用",
          ...(usedPercent !== undefined ? { usedPercent } : {}),
        });
      }
    }
    return buildLocalTrackedQuotaSnapshot(providerId, fetchedAt, "Kilo Gateway 暂未返回余额数据");
  }

  // 12. Generic One-API / New-API / OpenAI-compatible billing endpoints
  if (providerPreset !== "anthropic" && providerPreset !== "gemini") {
    const subRes = await getJson(`${origin}/v1/dashboard/billing/subscription`).catch(() => null);
    const subData = subRes?.ok ? asRecord(subRes.data) : null;
    if (subData) {
      const hardLimit = numericField(subData.hard_limit_usd ?? subData.system_hard_limit_usd);
      if (hardLimit !== undefined && hardLimit > 0) {
        const now = new Date();
        const start = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-01`;
        const end = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-${String(now.getUTCDate()).padStart(2, "0")}`;
        const usageRes = await getJson(
          `${origin}/v1/dashboard/billing/usage?start_date=${start}&end_date=${end}`,
        ).catch(() => null);
        const usageData = usageRes?.ok ? asRecord(usageRes.data) : null;
        const rawTotalUsage = numericField(usageData?.total_usage);
        const usedUsd = rawTotalUsage !== undefined ? rawTotalUsage / 100 : undefined;
        const remaining = usedUsd !== undefined ? Math.max(0, hardLimit - usedUsd) : hardLimit;
        const usedPercent =
          usedUsd !== undefined ? Math.min(100, Math.max(0, Math.round((usedUsd / hardLimit) * 100))) : undefined;
        return {
          status: "ok",
          fetchedAt,
          currency: "USD",
          headline: `余 ${formatMoney(remaining, "USD")}`,
          detail:
            usedUsd !== undefined
              ? `已用 ${formatMoney(usedUsd, "USD")} / 总额 ${formatMoney(hardLimit, "USD")}`
              : `总额度 ${formatMoney(hardLimit, "USD")}`,
          ...(usedPercent !== undefined ? { usedPercent } : {}),
        };
      }
    }
    const grantsRes = await getJson(`${origin}/v1/dashboard/billing/credit_grants`).catch(() => null);
    const grantsData = grantsRes?.ok ? asRecord(grantsRes.data) : null;
    if (grantsData) {
      const available = numericField(grantsData.total_available);
      const granted = numericField(grantsData.total_granted);
      const used = numericField(grantsData.total_used);
      if (available !== undefined) {
        const usedPercent =
          granted && granted > 0 && used !== undefined
            ? Math.min(100, Math.max(0, Math.round((used / granted) * 100)))
            : undefined;
        return {
          status: "ok",
          fetchedAt,
          currency: "USD",
          headline: `余 ${formatMoney(available, "USD")}`,
          detail:
            granted !== undefined && used !== undefined
              ? `已用 ${formatMoney(used, "USD")} / 总额 ${formatMoney(granted, "USD")}`
              : "中转站余额可用",
          ...(usedPercent !== undefined ? { usedPercent } : {}),
        };
      }
    }
  }

  return null;
}
