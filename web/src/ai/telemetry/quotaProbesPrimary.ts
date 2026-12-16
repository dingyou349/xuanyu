import { buildLocalTrackedQuotaSnapshot } from "./rateLimitAndUsage";
import {
  extractQuotaWindows,
  unwrapDataRecord,
  type QuotaProbeContext,
} from "./quotaProbeHelpers";
import { asRecord, formatMoney, numericField, type ProviderQuotaSnapshot } from "./types";

async function probeClineQuota(ctx: QuotaProbeContext): Promise<ProviderQuotaSnapshot> {
  const { fetchedAt, getJson, windowSnapshot, formatPeriodLabel, providerId } = ctx;
  let transportHintError: string | undefined;
  const captureTransportError = (err: unknown) => {
    if (err instanceof Error && /虚拟网卡|代理直连白名单|Fake-IP/.test(err.message)) {
      transportHintError = err.message;
    }
    return null;
  };
  const [limitsRes, planRes, meRes] = await Promise.all([
    getJson("https://api.cline.bot/api/v1/users/me/plan/usage-limits").catch(captureTransportError),
    getJson("https://api.cline.bot/api/v1/users/me/plan").catch(captureTransportError),
    getJson("https://api.cline.bot/api/v1/users/me").catch(captureTransportError),
  ]);
  if (!limitsRes && !planRes && !meRes && transportHintError) {
    return {
      status: "error",
      fetchedAt,
      headline: "本机代理拦截了连接",
      detail: transportHintError,
    };
  }

  const authFailed =
    (limitsRes?.status === 401 || limitsRes?.status === 403) &&
    (planRes?.status === 401 || planRes?.status === 403 || !planRes) &&
    (meRes?.status === 401 || meRes?.status === 403 || !meRes);
  if (authFailed) {
    return {
      status: "error",
      fetchedAt,
      headline: "密钥验证失败",
      detail: "请核对所填密钥是否有效，或前往平台重新生成。",
    };
  }

  const limitsData = limitsRes?.ok ? unwrapDataRecord(limitsRes.data) : null;
  const windows = extractQuotaWindows(limitsData);

  const planPayload = planRes?.ok ? unwrapDataRecord(planRes.data) : null;
  const planObj = asRecord(planPayload?.plan);
  const planName =
    typeof planObj?.displayName === "string" && planObj.displayName.trim()
      ? planObj.displayName.trim()
      : typeof planObj?.name === "string" && planObj.name.trim()
        ? planObj.name.trim()
        : undefined;
  const periodEnd =
    typeof planPayload?.currentPeriodEnd === "string" && planPayload.currentPeriodEnd.trim()
      ? planPayload.currentPeriodEnd.trim()
      : undefined;

  let balanceUsd: number | undefined;
  const mePayload = meRes?.ok ? unwrapDataRecord(meRes.data) : null;
  const userId = typeof mePayload?.id === "string" ? mePayload.id.trim() : "";
  if (userId) {
    const balRes = await getJson(`https://api.cline.bot/api/v1/users/${encodeURIComponent(userId)}/balance`).catch(
      () => null,
    );
    if (balRes?.ok && balRes.data) {
      const balObj = unwrapDataRecord(balRes.data);
      const rawBal = numericField(balObj?.balance);
      if (rawBal !== undefined) {
        balanceUsd = rawBal / 1_000_000;
      }
    }
  }
  const balanceLabel = balanceUsd !== undefined ? `预付余额 ${formatMoney(balanceUsd, "USD")}` : undefined;
  const periodLabel = formatPeriodLabel(periodEnd);

  if (windows.length > 0) {
    return windowSnapshot(windows, {
      currency: "USD",
      detail: [planName ?? "ClinePass 订阅", periodLabel, balanceLabel].filter(Boolean).join(" · "),
      ...(planName ? { planName } : {}),
      ...(periodEnd ? { periodEnd } : {}),
      ...(balanceLabel ? { balanceLabel } : {}),
    });
  }

  const flatBal = numericField(
    limitsData?.remaining_usd ?? limitsData?.balance ?? limitsData?.remainingCredits ?? limitsData?.credits,
  );
  const flatLim = numericField(limitsData?.limit_usd ?? limitsData?.limit ?? limitsData?.total_usd);
  const flatUsed = numericField(limitsData?.used_usd ?? limitsData?.used);
  if (flatBal !== undefined) {
    const usedPercent =
      flatLim && flatLim > 0
        ? Math.min(100, Math.max(0, Math.round(((flatUsed ?? Math.max(0, flatLim - flatBal)) / flatLim) * 100)))
        : undefined;
    return {
      status: "ok",
      fetchedAt,
      currency: "USD",
      headline: `余 ${formatMoney(flatBal, "USD")}`,
      detail: [planName, flatLim !== undefined ? `限额 ${formatMoney(flatLim, "USD")}` : "ClinePass 订阅有效"]
        .filter(Boolean)
        .join(" · "),
      ...(planName ? { planName } : {}),
      ...(periodEnd ? { periodEnd } : {}),
      ...(usedPercent !== undefined ? { usedPercent } : {}),
    };
  }

  if (balanceUsd !== undefined || planName) {
    return {
      status: "ok",
      fetchedAt,
      currency: "USD",
      headline: balanceUsd !== undefined ? `余 ${formatMoney(balanceUsd, "USD")}` : `${planName}`,
      detail: [planName, periodLabel, "暂未返回滚动窗口占用"].filter(Boolean).join(" · "),
      ...(planName ? { planName } : {}),
      ...(periodEnd ? { periodEnd } : {}),
      ...(balanceLabel ? { balanceLabel } : {}),
    };
  }

  return buildLocalTrackedQuotaSnapshot(providerId, fetchedAt, "暂无额度数据");
}

async function probeZenMuxQuota(ctx: QuotaProbeContext): Promise<ProviderQuotaSnapshot> {
  const { fetchedAt, getJson, windowSnapshot, formatPeriodLabel, providerId } = ctx;
  const [subRes, paygRes] = await Promise.all([
    getJson("https://zenmux.ai/api/v1/management/subscription/detail").catch(() => null),
    getJson("https://zenmux.ai/api/v1/management/payg/balance").catch(() => null),
  ]);
  const subData = subRes?.ok ? unwrapDataRecord(subRes.data) : null;
  const paygData = paygRes?.ok ? unwrapDataRecord(paygRes.data) : null;
  const windows = extractQuotaWindows(subData?.quota ?? subData?.usage ?? subData);
  const totalBal = numericField(
    paygData?.total_balance ?? paygData?.totalBalance ?? paygData?.balance ?? paygData?.available_balance,
  );
  const planName =
    typeof subData?.plan_name === "string"
      ? subData.plan_name.trim()
      : typeof subData?.planName === "string"
        ? subData.planName.trim()
        : typeof subData?.tier === "string"
          ? subData.tier.trim()
          : undefined;
  const periodEnd =
    typeof subData?.current_period_end === "string"
      ? subData.current_period_end
      : typeof subData?.expires_at === "string"
        ? subData.expires_at
        : undefined;
  const balanceLabel = totalBal !== undefined ? `按量余额 ${formatMoney(totalBal, "USD")}` : undefined;

  if (windows.length > 0) {
    return windowSnapshot(windows, {
      currency: "USD",
      detail: [planName ?? "ZenMux 订阅", formatPeriodLabel(periodEnd), balanceLabel].filter(Boolean).join(" · "),
      ...(planName ? { planName } : {}),
      ...(periodEnd ? { periodEnd } : {}),
      ...(balanceLabel ? { balanceLabel } : {}),
    });
  }
  if (totalBal !== undefined) {
    const topUp = numericField(paygData?.top_up_balance ?? paygData?.topUpBalance);
    const bonus = numericField(paygData?.bonus_balance ?? paygData?.bonusBalance);
    const parts: string[] = [];
    if (topUp !== undefined) parts.push(`充值 ${formatMoney(topUp, "USD")}`);
    if (bonus !== undefined) parts.push(`赠送 ${formatMoney(bonus, "USD")}`);
    return {
      status: "ok",
      fetchedAt,
      currency: "USD",
      headline: `余 ${formatMoney(totalBal, "USD")}`,
      detail: parts.join(" · ") || "ZenMux 按量余额可用",
    };
  }
  const needsMgmtKey =
    subRes?.status === 401 || subRes?.status === 403 || paygRes?.status === 401 || paygRes?.status === 403;
  return buildLocalTrackedQuotaSnapshot(
    providerId,
    fetchedAt,
    needsMgmtKey ? "ZenMux 查询余额需使用管理密钥；已启用本机离线统计" : "该服务商暂不支持自动查询余额",
  );
}

/**
 * Probes 1–7: DeepSeek, SiliconFlow, Moonshot/Kimi, OpenRouter, Cline, ZenMux, CommandCode.
 */
export async function probePrimaryProviderQuota(ctx: QuotaProbeContext): Promise<ProviderQuotaSnapshot | null> {
  const { host, origin, fetchedAt, getJson, attachRateLimit, balanceError, missingBalance, balanceSnapshot, windowSnapshot, providerId } = ctx;

  // 1. DeepSeek
  if (host === "api.deepseek.com") {
    const res = await getJson("https://api.deepseek.com/user/balance");
    if (!res.ok) return balanceError(res);
    const dataRec = asRecord(res.data);
    const infos = Array.isArray(dataRec?.balance_infos) ? dataRec.balance_infos : [];
    const primary =
      infos.map(asRecord).find((item) => item?.currency === "CNY") ?? asRecord(infos[0]);
    const total = numericField(primary?.total_balance);
    if (total === undefined) return missingBalance();
    const currency: "CNY" | "USD" = primary?.currency === "USD" ? "USD" : "CNY";
    return balanceSnapshot(
      currency,
      total,
      [
        ["充值", numericField(primary?.topped_up_balance)],
        ["赠送", numericField(primary?.granted_balance)],
      ],
      dataRec?.is_available === false ? "余额已耗尽" : "账户可用",
    );
  }

  // 2. SiliconFlow
  if (host === "api.siliconflow.cn") {
    const res = await getJson("https://api.siliconflow.cn/v1/user/info");
    if (!res.ok) return balanceError(res);
    const info = unwrapDataRecord(res.data);
    const total = numericField(info?.totalBalance ?? info?.balance);
    if (total === undefined) return missingBalance();
    return balanceSnapshot(
      "CNY",
      total,
      [
        ["充值", numericField(info?.chargeBalance)],
        ["赠送", numericField(info?.balance)],
      ],
      "硅基流动账户可用",
    );
  }

  // 3. Moonshot / Kimi
  if (host === "api.moonshot.cn" || host === "api.moonshot.ai") {
    const res = await getJson(`${origin}/v1/users/me/balance`);
    if (!res.ok) return balanceError(res);
    const info = unwrapDataRecord(res.data);
    const avail = numericField(info?.available_balance);
    if (avail === undefined) return missingBalance();
    return balanceSnapshot(
      host.endsWith(".ai") ? "USD" : "CNY",
      avail,
      [
        ["现金", numericField(info?.cash_balance)],
        ["代金券", numericField(info?.voucher_balance)],
      ],
      "Kimi 账户可用",
    );
  }

  // 4. OpenRouter
  if (host === "openrouter.ai") {
    const keyRes = await getJson("https://openrouter.ai/api/v1/key");
    const d = keyRes.ok ? asRecord(asRecord(keyRes.data)?.data) : null;
    if (d) {
      const limit = numericField(d.limit);
      const remaining = numericField(d.limit_remaining);
      const usage = numericField(d.usage) ?? 0;
      if (remaining !== undefined && limit !== undefined && limit > 0) {
        const usedPercent = Math.min(100, Math.max(0, Math.round((usage / limit) * 100)));
        return {
          status: "ok",
          fetchedAt,
          currency: "USD",
          headline: `余 ${formatMoney(remaining, "USD")}`,
          detail: `已用 ${formatMoney(usage, "USD")} / 限额 ${formatMoney(limit, "USD")}${d.is_free_tier ? " · 免费层" : ""}`,
          usedPercent,
        };
      }
      const creditsRes = await getJson("https://openrouter.ai/api/v1/credits").catch(() => null);
      const creditData = creditsRes?.ok ? asRecord(asRecord(creditsRes.data)?.data) : null;
      if (creditData) {
        const totalCredits = numericField(creditData.total_credits);
        const totalUsage = numericField(creditData.total_usage) ?? 0;
        if (totalCredits !== undefined) {
          const left = Math.max(0, totalCredits - totalUsage);
          const usedPercent = totalCredits > 0 ? Math.min(100, Math.round((totalUsage / totalCredits) * 100)) : undefined;
          return {
            status: "ok",
            fetchedAt,
            currency: "USD",
            headline: `余 ${formatMoney(left, "USD")}`,
            detail: `已用 ${formatMoney(totalUsage, "USD")} / 总额 ${formatMoney(totalCredits, "USD")}`,
            ...(usedPercent !== undefined ? { usedPercent } : {}),
          };
        }
      }
      return {
        status: "ok",
        fetchedAt,
        currency: "USD",
        headline: d.is_free_tier ? `免费层 · 已用 ${formatMoney(usage, "USD")}` : `已用 ${formatMoney(usage, "USD")}`,
        detail: typeof d.label === "string" && d.label ? `密钥 ${d.label}（未设限额）` : "OpenRouter 密钥有效",
      };
    }
    return balanceError(keyRes);
  }

  // 5. Cline / ClinePass
  if (host === "api.cline.bot") return probeClineQuota(ctx);

  // 6. ZenMux
  if (host === "zenmux.ai") return probeZenMuxQuota(ctx);

  // 7. CommandCode
  if (host === "api.commandcode.ai") {
    const res = await getJson("https://api.commandcode.ai/alpha/billing/credits");
    if (res.ok && res.data) {
      const d = unwrapDataRecord(res.data);
      const windows = extractQuotaWindows(d);
      const remaining = numericField(d?.remaining ?? d?.balance ?? d?.creditsRemaining ?? d?.available);
      const total = numericField(d?.total ?? d?.limit ?? d?.creditsTotal);
      if (windows.length > 0) {
        return attachRateLimit(
          windowSnapshot(windows, {
            currency: "USD",
            planName: "CommandCode 订阅",
            ...(remaining !== undefined ? { balanceLabel: `余 ${formatMoney(remaining, "USD")}` } : {}),
            detail: remaining !== undefined ? `剩余额度 ${formatMoney(remaining, "USD")}` : "CommandCode 滚动配额",
          }),
        );
      }
      if (remaining !== undefined) {
        const usedPercent =
          total && total > 0 ? Math.min(100, Math.max(0, Math.round(((total - remaining) / total) * 100))) : undefined;
        return attachRateLimit({
          status: "ok",
          fetchedAt,
          currency: "USD",
          headline: `余 ${formatMoney(remaining, "USD")}`,
          detail: total !== undefined ? `总额度 ${formatMoney(total, "USD")}` : "CommandCode 额度有效",
          ...(usedPercent !== undefined ? { usedPercent } : {}),
        });
      }
    }
    return buildLocalTrackedQuotaSnapshot(providerId, fetchedAt, "该服务商暂不支持自动查询余额");
  }

  return null;
}
