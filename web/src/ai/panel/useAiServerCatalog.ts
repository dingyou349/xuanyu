import { useEffect, useMemo, useRef, useState } from "react";
import { applicationApiBase } from "../../api";
import type { AiMode } from "../../aiModelService";
import { useXuanyuQuery } from "../../hooks/useXuanyuQuery";
import { appQueryClient } from "../../platform/queryClient";
import { isTauri } from "../../platform/tauriBridge";
import type { AiStatus, Session } from "../../types";
import type { AiAdmissionMode } from "../admissionMode";
import {
  parseReasoningEfforts,
  saveProviderUpstreamModelMeta,
  SERVER_CATALOG_META_PROVIDER_ID,
  type UpstreamModelMetadata,
} from "../providerTelemetry";
import { readServerCatalogSnapshot } from "../serverCatalogCache";
import {
  aiAdmissionQueryOptions,
  aiCommerceModelsQueryOptions,
  aiServerCatalogQueryOptions,
  type CommerceModelItem,
} from "../serverCatalogQueries";
import {
  buildCommerceCatalog,
  buildLegacyCatalog,
  buildServerModelMetaMap,
  computeQuotaSummary,
  extractUsablePublicModels,
  formatServerUnavailableReason,
  type ServerModelDisplayMeta,
} from "./serverCatalogHelpers";

export type { ServerModelDisplayMeta };

export interface UseAiServerCatalogArgs {
  session?: Session | null;
  origin: number;
  aiMode: AiMode;
  enabled?: boolean;
}

export interface AiActiveQuotaSummary {
  mode: "commerce" | "legacy";
  unlimited?: boolean;
  freeDailyLimit: number;
  freeUsed: number;
  freeRemaining: number;
  benefitRemaining: number;
  modelUnitsRequired: number;
  canAfford: boolean;
  totalRemaining: number;
}

/**
 * Manages server AI admission state, SWR-hydrated cloud model catalog (legacy v1 or commerce v2),
 * guest/unlimited public models, server model preference auto-healing, and real-time quota summary.
 */
const EMPTY_COMMERCE_ITEMS: CommerceModelItem[] = [];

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
  const cachedSnapshot = useMemo(() => readServerCatalogSnapshot(userId), [userId]);
  const [serverCatalogRefresh, setServerCatalogRefresh] = useState(0);
  const [retainedStatus, setRetainedStatus] = useState<{ userId: string; status: AiStatus } | null>(null);

  const admissionQuery = useXuanyuQuery(aiAdmissionQueryOptions(origin, userId, serverCatalogRefresh, enabled));
  const isCommerceMode = admissionQuery.data?.mode === "commerce";
  const isUnlimitedMode = admissionQuery.data?.unlimited === true;
  const devSandboxPay = admissionQuery.data?.devSandboxPay === true;
  const assumeCommerceInFlight = admissionQuery.isPending && cachedSnapshot?.admission?.mode === "commerce";

  const serverModelKey = session
    ? `xuanyu.ai.server-model.v1:${applicationApiBase}:${session.user.id}`
    : isUnlimitedMode
      ? `xuanyu.ai.server-model.v1:${applicationApiBase}:guest`
      : "";
  const [serverModelPreference, setServerModelPreference] = useState(() => {
    try {
      const initKey = session
        ? `xuanyu.ai.server-model.v1:${applicationApiBase}:${session.user.id}`
        : `xuanyu.ai.server-model.v1:${applicationApiBase}:guest`;
      return localStorage.getItem(initKey) || "";
    } catch {
      return "";
    }
  });
  useEffect(() => {
    try {
      setServerModelPreference(serverModelKey ? localStorage.getItem(serverModelKey) || "" : "");
    } catch {
      setServerModelPreference("");
    }
  }, [serverModelKey]);

  const catalogQuery = useXuanyuQuery(
    aiServerCatalogQueryOptions(
      origin,
      userId,
      serverCatalogRefresh,
      Boolean(session) && enabled && !admissionQuery.isPending && !isCommerceMode,
    ),
  );
  const commerceModelsQuery = useXuanyuQuery(
    aiCommerceModelsQueryOptions(
      origin,
      userId,
      serverCatalogRefresh,
      enabled && (isCommerceMode || assumeCommerceInFlight),
    ),
  );

  // Silently re-sync cloud models when returning from Admin Console or regaining network (throttled >= 15s).
  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;
    let lastSyncAt = Date.now();
    const syncIfStale = () => {
      if (document.visibilityState === "hidden") return;
      const now = Date.now();
      if (now - lastSyncAt < 15_000) return;
      lastSyncAt = now;
      void appQueryClient.invalidateQueries({ queryKey: ["ai"] });
    };
    window.addEventListener("focus", syncIfStale);
    window.addEventListener("online", syncIfStale);
    document.addEventListener("visibilitychange", syncIfStale);
    return () => {
      window.removeEventListener("focus", syncIfStale);
      window.removeEventListener("online", syncIfStale);
      document.removeEventListener("visibilitychange", syncIfStale);
    };
  }, [enabled]);

  const guestTrial = admissionQuery.data?.guestTrial;
  const trialDailyLimit = guestTrial?.dailyLimit ?? 50;
  const trialRequiresTurnstile = isUnlimitedMode
    ? false
    : guestTrial
      ? guestTrial.requireTurnstile
      : Boolean(trialSiteKey);
  const trialAvailable =
    !session &&
    (!admissionQuery.isError || Boolean(admissionQuery.data)) &&
    !admissionQuery.data?.paused &&
    (isUnlimitedMode ||
      (Boolean(guestTrial?.enabled) && (!guestTrial!.requireTurnstile || Boolean(trialSiteKey))) ||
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
  // Retain known-good admission data if a background revalidation transiently fails (stale-if-error).
  const serverAdmission: { state: "loading" | "ready" | "error"; value?: AiAdmissionMode } = admissionQuery.isPending
    ? { state: "loading" }
    : admissionQuery.data
      ? { state: "ready", value: admissionQuery.data }
      : { state: "error" };

  const publicModels = useMemo(
    () => extractUsablePublicModels(admissionQuery.data),
    [admissionQuery.data],
  );
  const commerceItems: CommerceModelItem[] =
    session && isCommerceMode && commerceModelsQuery.data ? commerceModelsQuery.data.items : EMPTY_COMMERCE_ITEMS;

  const commerceCatalog = buildCommerceCatalog({
    signedIn: Boolean(session),
    isCommerceMode,
    isPending: commerceModelsQuery.isPending,
    isError: commerceModelsQuery.isError,
    error: commerceModelsQuery.error,
    data: commerceModelsQuery.data,
    publicModels,
    defaultModel: admissionQuery.data?.defaultModel,
    fallbackStatus,
  });
  const legacyCatalog = buildLegacyCatalog({
    signedIn: Boolean(session),
    isPending: catalogQuery.isPending,
    isError: catalogQuery.isError,
    error: catalogQuery.error,
    data: catalogQuery.data,
    fallbackStatus,
  });

  // Prefer commerce /ai/models when ready; fall back to legacy status models if v2 route metadata isn't populated.
  const serverCatalog =
    commerceCatalog && (commerceCatalog.state === "ready" || legacyCatalog.state !== "ready")
      ? commerceCatalog
      : legacyCatalog;

  const guestPublicCatalogReady = !session && (isUnlimitedMode || trialAvailable) && publicModels.length > 0;
  const status =
    (session
      ? serverCatalog.status
      : guestPublicCatalogReady
        ? {
            configured: true,
            providerLabel: "玄语云端模型",
            model:
              admissionQuery.data?.defaultModel ??
              publicModels.find((item) => item.isDefault)?.id ??
              publicModels[0]?.id,
          }
        : undefined) ?? initialStatus;
  const serverModels = session
    ? serverCatalog.state === "ready"
      ? serverCatalog.models
      : []
    : guestPublicCatalogReady
      ? publicModels.map((item) => item.id)
      : [];
  const followsServerDefault = !serverModels.includes(serverModelPreference);
  const publishedDefault = status?.model || "";
  const availableServerDefault = publishedDefault
    ? serverModels.includes(publishedDefault)
      ? publishedDefault
      : ""
    : serverModels[0] || "";
  const activeServerModel = followsServerDefault ? availableServerDefault : serverModelPreference;
  const serverCatalogState: "loading" | "ready" | "error" | "signed-out" = session ? serverCatalog.state : "signed-out";

  const isSyncingServerCatalog =
    admissionQuery.isFetching || commerceModelsQuery.isFetching || catalogQuery.isFetching;
  const isBootstrappingServerCatalog =
    enabled &&
    (serverAdmission.state === "loading" ||
      (Boolean(session) && serverCatalogState === "loading"));

  // Auto-heal stale saved preference when backend disables or removes a previously selected model.
  useEffect(() => {
    if (isSyncingServerCatalog || !serverModelPreference || serverModels.length === 0) return;
    if (!serverModels.includes(serverModelPreference)) {
      setServerModelPreference("");
      if (serverModelKey) {
        try {
          localStorage.removeItem(serverModelKey);
        } catch {
          // ignore storage error
        }
      }
    }
  }, [isSyncingServerCatalog, serverModelKey, serverModelPreference, serverModels]);

  const serverModelMeta = useMemo(
    () => buildServerModelMetaMap(publicModels, commerceItems, admissionQuery.data?.defaultModel),
    [admissionQuery.data?.defaultModel, commerceItems, publicModels],
  );

  // Persist server-discovered reasoning capabilities (models.dev / OpenRouter / runtime caps)
  // so both UI reasoning pickers and wire effort resolution immediately adopt real effort ladders.
  useEffect(() => {
    const entriesById = new Map<string, UpstreamModelMetadata>();
    for (const pm of publicModels) {
      if (pm.supportsReasoning === undefined && !pm.reasoningEfforts?.length && !pm.contextLength) continue;
      entriesById.set(pm.id, {
        id: pm.id,
        name: pm.displayName,
        ...(pm.supportsReasoning !== undefined ? { supportsReasoning: pm.supportsReasoning } : {}),
        ...(pm.supportsOff !== undefined ? { supportsOff: pm.supportsOff } : {}),
        ...(pm.reasoningEfforts?.length ? { reasoningEfforts: pm.reasoningEfforts } : {}),
        ...(pm.contextLength ? { contextLength: pm.contextLength } : {}),
        ...(pm.capabilitySource ? { capabilitySource: pm.capabilitySource } : {}),
      });
    }
    for (const item of commerceItems) {
      const efforts = parseReasoningEfforts(item.reasoningEfforts);
      if (item.supportsReasoning === undefined && !efforts?.length && !item.contextLength && !item.maxOutputTokens) {
        continue;
      }
      const prev = entriesById.get(item.id);
      entriesById.set(item.id, {
        ...prev,
        id: item.id,
        name: item.displayName || prev?.name,
        ...(item.supportsReasoning !== undefined ? { supportsReasoning: item.supportsReasoning } : {}),
        ...(item.supportsOff !== undefined ? { supportsOff: item.supportsOff } : {}),
        ...(efforts?.length ? { reasoningEfforts: efforts } : {}),
        ...(item.contextLength ? { contextLength: item.contextLength } : {}),
        ...(item.maxOutputTokens ? { maxOutputTokens: item.maxOutputTokens } : {}),
        ...(item.capabilitySource ? { capabilitySource: item.capabilitySource } : {}),
      });
    }
    if (entriesById.size > 0) {
      saveProviderUpstreamModelMeta(SERVER_CATALOG_META_PROVIDER_ID, Array.from(entriesById.values()));
    }
  }, [commerceItems, publicModels]);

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

  const quotaSummary = useMemo<AiActiveQuotaSummary | null>(
    () =>
      computeQuotaSummary({
        signedIn: Boolean(session),
        isCommerceMode,
        isUnlimitedMode,
        commerceItems,
        commercePage: commerceModelsQuery.data,
        activeServerModel,
      }),
    [session, isCommerceMode, isUnlimitedMode, commerceItems, commerceModelsQuery.data, activeServerModel],
  );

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
  const serverPathUnavailable =
    !admissionAvailable ||
    quotaExhausted ||
    (trialActive
      ? trialRequiresTurnstile && !trialToken
      : !session || serverCatalogState !== "ready" || !activeServerModel);

  const serverModelUnavailable = aiMode === "server" && serverPathUnavailable;
  const serverModelUnavailableReason = formatServerUnavailableReason({
    serverPathUnavailable,
    admissionUnavailableReason,
    quotaExhausted,
    quotaSummary,
    trialActive,
    trialRequiresTurnstile,
    signedIn: Boolean(session),
    serverCatalogState,
    serverCatalogMessage: serverCatalog.message,
    serverModelsCount: serverModels.length,
  });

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
    serverModelMeta,
    isSyncingServerCatalog,
    isBootstrappingServerCatalog,
    commerceItems,
    modelWeights,
    quotaSummary,
    quotaExhausted,
    isUnlimitedMode,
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
