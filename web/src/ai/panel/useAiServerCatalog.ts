import { useEffect, useMemo, useRef, useState } from "react";
import { formatCredits, formatMultiplier } from "../../../../shared/ai/subscription-presets.mjs";
import { applicationApiBase } from "../../api";
import type { AiMode } from "../../aiModelService";
import { useXuanyuQuery } from "../../hooks/useXuanyuQuery";
import { isTauri } from "../../platform/tauriBridge";
import type { AiStatus, Session } from "../../types";
import type { AiAdmissionMode } from "../admissionMode";
import {
  aiAdmissionQueryOptions,
  aiCommerceModelsQueryOptions,
  aiServerCatalogQueryOptions,
  type CommerceModelItem,
} from "../serverCatalogQueries";

export interface UseAiServerCatalogArgs {
  session?: Session | null;
  origin: number;
  aiMode: AiMode;
  enabled?: boolean;
}

export interface AiActiveQuotaSummary {
  mode: "commerce" | "legacy";
  freeDailyLimit: number;
  freeUsed: number;
  freeRemaining: number;
  benefitRemaining: number;
  modelUnitsRequired: number;
  canAfford: boolean;
  totalRemaining: number;
}

/**
 * Manages server AI admission state, published model catalog (legacy v1 or commerce v2 via TanStack Query v5),
 * server model preference, real-time daily point quota summary, and public trial Turnstile token lifecycle.
 */
export function useAiServerCatalog({ session, origin, aiMode, enabled = true }: UseAiServerCatalogArgs) {
  const trialSiteKey =
    typeof import.meta.env.VITE_TRIAL_SITEKEY === "string" && !isTauri()
      ? import.meta.env.VITE_TRIAL_SITEKEY.trim()
      : "";
  const [trialToken, setTrialToken] = useState<string | null>(null);
  const trialTokenRef = useRef<string | null>(null);
  const [trialChallengeVersion, setTrialChallengeVersion] = useState(0);

  const [initialStatus, setInitialStatus] = useState<AiStatus | null>(null);
  const [serverUncertainty, setServerUncertainty] = useState("");
  const [showGatewayCatalog, setShowGatewayCatalog] = useState(false);

  const userId = session?.user.id ?? null;
  const serverModelKey = session ? `xuanyu.ai.server-model.v1:${applicationApiBase}:${session.user.id}` : "";
  const [serverModelPreference, setServerModelPreference] = useState(() => {
    try {
      return serverModelKey ? localStorage.getItem(serverModelKey) || "" : "";
    } catch {
      return "";
    }
  });

  const [serverCatalogRefresh, setServerCatalogRefresh] = useState(0);
  const [retainedStatus, setRetainedStatus] = useState<{ userId: string; status: AiStatus } | null>(null);

  const admissionQuery = useXuanyuQuery(aiAdmissionQueryOptions(origin, userId, serverCatalogRefresh, enabled));
  const isCommerceMode = admissionQuery.data?.mode === "commerce";
  const devSandboxPay = admissionQuery.data?.devSandboxPay === true;

  const catalogQuery = useXuanyuQuery(
    aiServerCatalogQueryOptions(
      origin,
      userId,
      serverCatalogRefresh,
      Boolean(session) && enabled && !admissionQuery.isPending && !isCommerceMode,
    ),
  );
  const commerceModelsQuery = useXuanyuQuery(
    aiCommerceModelsQueryOptions(origin, userId, serverCatalogRefresh, enabled && isCommerceMode),
  );

  const guestTrial = admissionQuery.data?.guestTrial;
  const trialDailyLimit = guestTrial?.dailyLimit ?? 50;
  const trialRequiresTurnstile = guestTrial ? guestTrial.requireTurnstile : Boolean(trialSiteKey);
  const trialAvailable =
    !session &&
    !admissionQuery.isError &&
    !admissionQuery.data?.paused &&
    ((Boolean(guestTrial?.enabled) && (!guestTrial!.requireTurnstile || Boolean(trialSiteKey))) ||
      (!guestTrial && Boolean(trialSiteKey) && !isCommerceMode));
  const trialActive = aiMode === "server" && trialAvailable;

  function updateTrialToken(value: string | null) {
    trialTokenRef.current = value;
    setTrialToken(value);
  }

  useEffect(() => {
    updateTrialToken(null);
  }, [aiMode, session?.user.id]);

  const latestPublishedStatus = catalogQuery.data?.status;
  useEffect(() => {
    if (userId && latestPublishedStatus) {
      setRetainedStatus({ userId, status: latestPublishedStatus });
    }
  }, [userId, latestPublishedStatus]);

  const fallbackStatus = userId && retainedStatus?.userId === userId ? retainedStatus.status : undefined;

  const serverAdmission: { state: "loading" | "ready" | "error"; value?: AiAdmissionMode } = admissionQuery.isPending
    ? { state: "loading" }
    : admissionQuery.isError
      ? { state: "error" }
      : { state: "ready", value: admissionQuery.data };

  const commerceItems: CommerceModelItem[] =
    session && isCommerceMode && commerceModelsQuery.data ? commerceModelsQuery.data.items : [];

  const commerceCatalog: {
    state: "loading" | "ready" | "error";
    models: string[];
    status?: AiStatus;
    message?: string;
  } | null =
    !session || !isCommerceMode
      ? null
      : commerceModelsQuery.isPending
        ? { state: "loading", models: [], status: fallbackStatus }
        : commerceModelsQuery.isError
          ? {
              state: "error",
              models: [],
              status: fallbackStatus,
              message: commerceModelsQuery.error instanceof Error ? commerceModelsQuery.error.message : "无法获取订阅模型列表",
            }
          : (() => {
              const items = commerceModelsQuery.data.items;
              const usable = items.filter((item) => item.available !== false && item.supportsChat !== false);
              const modelList = (usable.length ? usable : items).map((item) => item.id);
              const defaultItem = items.find((item) => item.isDefault) ?? usable[0] ?? items[0];
              return {
                state: modelList.length ? ("ready" as const) : ("error" as const),
                models: modelList,
                status: {
                  configured: modelList.length > 0,
                  providerLabel: fallbackStatus?.providerLabel ?? "玄语云端模型",
                  model: defaultItem?.id ?? fallbackStatus?.model,
                },
                message: modelList.length ? undefined : "当前暂无可用的云端订阅模型",
              };
            })();

  const legacyCatalog: {
    state: "loading" | "ready" | "error";
    models: string[];
    status?: AiStatus;
    message?: string;
  } = !session
    ? { state: "loading", models: [] }
    : catalogQuery.isPending
      ? { state: "loading", models: [], status: fallbackStatus }
      : catalogQuery.isError
        ? {
            state: "error",
            models: [],
            status: fallbackStatus,
            message: catalogQuery.error instanceof Error ? catalogQuery.error.message : "无法获取服务端模型列表",
          }
        : {
            state: catalogQuery.data.state,
            models: catalogQuery.data.models,
            status: catalogQuery.data.status ?? fallbackStatus,
            message: catalogQuery.data.message,
          };

  // In commerce mode, prefer v2 /ai/models when it returns models; fall back to legacy status models if v2 route metadata isn't fully populated yet.
  const serverCatalog =
    commerceCatalog && (commerceCatalog.state === "ready" || legacyCatalog.state !== "ready")
      ? commerceCatalog
      : legacyCatalog;

  const status = (session ? serverCatalog.status : undefined) ?? initialStatus;
  const serverModels = session && serverCatalog.state === "ready" ? serverCatalog.models : [];
  const followsServerDefault = !serverModels.includes(serverModelPreference);
  const publishedDefault = serverCatalog.status?.model || "";
  const availableServerDefault = publishedDefault
    ? serverModels.includes(publishedDefault)
      ? publishedDefault
      : ""
    : serverModels[0] || "";
  const activeServerModel = followsServerDefault ? availableServerDefault : serverModelPreference;
  const serverCatalogState: "loading" | "ready" | "error" | "signed-out" = session ? serverCatalog.state : "signed-out";

  const modelWeights = useMemo<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    for (const item of commerceItems) {
      const paidMin = item.benefits.length
        ? Math.min(...item.benefits.map((b) => b.unitsRequired))
        : undefined;
      map[item.id] = item.creditMultiplier ?? item.freeUnitsRequired ?? paidMin ?? 1;
    }
    return map;
  }, [commerceItems]);

  const quotaSummary = useMemo<AiActiveQuotaSummary | null>(() => {
    if (!session || !isCommerceMode || !commerceItems.length) return null;
    const item = commerceItems.find((entry) => entry.id === activeServerModel) ?? commerceItems[0];
    if (!item) return null;
    const freeDailyLimit = item.freeDailyLimit ?? 0;
    const freeUsed = item.freeUsed ?? 0;
    const freeRemaining = item.freeRemaining ?? Math.max(0, freeDailyLimit - freeUsed);
    const freeCost = item.creditMultiplier ?? item.freeUnitsRequired ?? 1;
    const benefitRemaining = item.benefits.reduce((sum, right) => sum + Math.max(0, right.remainingUnits), 0);
    const bonusCredits = commerceModelsQuery.data?.creditSummary?.bonusCredits ?? commerceModelsQuery.data?.bonusUnits ?? 0;
    const canAffordFree = item.freeAllowed && (freeCost === 0 || freeRemaining >= freeCost);
    const canAffordBenefit = item.benefits.some((right) => right.unitsRequired === 0 || right.remainingUnits >= right.unitsRequired);
    const paidMinCost = item.benefits.length
      ? Math.min(...item.benefits.map((right) => right.unitsRequired))
      : freeCost;
    const modelUnitsRequired = canAffordFree ? freeCost : paidMinCost;
    const canAffordBonus = modelUnitsRequired > 0 && bonusCredits >= Math.max(1, Math.ceil(modelUnitsRequired));
    return {
      mode: "commerce",
      freeDailyLimit,
      freeUsed,
      freeRemaining,
      benefitRemaining,
      modelUnitsRequired,
      canAfford: canAffordFree || canAffordBenefit || canAffordBonus,
      totalRemaining: freeRemaining + benefitRemaining + bonusCredits,
    };
  }, [session, isCommerceMode, commerceItems, commerceModelsQuery.data, activeServerModel]);

  const admissionAvailable =
    serverAdmission.state === "ready" &&
    !serverAdmission.value?.paused &&
    (serverAdmission.value?.mode === "legacy" ||
      (serverAdmission.value?.mode === "commerce" && (Boolean(session) || trialAvailable)));

  const admissionUnavailableReason =
    !enabled
      ? ""
      : serverAdmission.state === "loading"
        ? "正在检查平台 AI 状态…"
        : serverAdmission.state === "error"
          ? "无法连接玄语云端 AI 服务，请重新检测或使用自定义模型"
          : serverAdmission.value?.paused
            ? "平台 AI 当前维护暂停，请稍后重试或使用自定义模型"
            : serverAdmission.value?.mode === "commerce" && !session && !trialAvailable
              ? "请先登录后使用玄语云端模型服务"
              : "";

  const quotaExhausted = Boolean(quotaSummary && !quotaSummary.canAfford);

  const serverModelUnavailable =
    aiMode === "server" &&
    (!admissionAvailable ||
      quotaExhausted ||
      (trialActive
        ? trialRequiresTurnstile && !trialToken
        : !session || serverCatalogState !== "ready" || !activeServerModel));

  const serverModelUnavailableReason =
    admissionUnavailableReason ||
    (quotaExhausted && quotaSummary
      ? `本月云端积分不足（当前模型需 ${quotaSummary.modelUnitsRequired === 0 ? "0x 限免" : `${formatMultiplier(quotaSummary.modelUnitsRequired)} 积分/次`}，免费剩余 ${formatCredits(quotaSummary.freeRemaining)} 积分、套餐剩余 ${formatCredits(quotaSummary.benefitRemaining)} 积分）`
      : trialActive && trialRequiresTurnstile
        ? "请先完成人机验证后发送"
        : !session && !trialActive
          ? "请先登录后使用玄语云端模型"
          : serverCatalogState === "loading"
            ? "正在获取服务端模型…"
            : serverCatalogState === "error"
              ? serverCatalog.message || "无法获取服务端模型，请刷新后重试"
              : serverModels.length
                ? "服务端默认模型不可用，请选择其他型号"
                : "服务器暂无可用模型");

  return {
    trialSiteKey,
    trialToken,
    trialTokenRef,
    trialChallengeVersion,
    setTrialChallengeVersion,
    trialAvailable,
    trialDailyLimit,
    trialRequiresTurnstile,
    trialActive,
    updateTrialToken,
    initialStatus,
    setInitialStatus,
    serverUncertainty,
    setServerUncertainty,
    showGatewayCatalog,
    setShowGatewayCatalog,
    serverModelKey,
    serverModelPreference,
    setServerModelPreference,
    serverCatalog,
    status,
    serverCatalogRefresh,
    setServerCatalogRefresh,
    refreshServerCatalog: () => setServerCatalogRefresh((count) => count + 1),
    serverModels,
    commerceItems,
    modelWeights,
    quotaSummary,
    quotaExhausted,
    devSandboxPay,
    followsServerDefault,
    availableServerDefault,
    activeServerModel,
    serverCatalogState,
    serverAdmission,
    legacyAdmissionAvailable: admissionAvailable,
    admissionUnavailableReason,
    serverModelUnavailable,
    serverModelUnavailableReason,
  };
}
