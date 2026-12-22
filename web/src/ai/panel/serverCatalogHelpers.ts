import { formatCredits, formatMultiplier } from "../../../../shared/ai/subscription-presets.mjs";
import type { AiStatus } from "../../types";
import type { AiAdmissionMode, PublicCloudModelSummary } from "../admissionMode";
import type { CommerceModelItem, CommerceModelsPage, ServerCatalogResult } from "../serverCatalogQueries";
import type { AiActiveQuotaSummary } from "./useAiServerCatalog";

export interface ServerModelDisplayMeta {
  displayName: string;
  description?: string;
  isDefault?: boolean;
  available?: boolean;
}

export interface NormalizedServerCatalog {
  state: "loading" | "ready" | "error";
  models: string[];
  status?: AiStatus;
  message?: string;
}

export function extractUsablePublicModels(admission?: AiAdmissionMode): PublicCloudModelSummary[] {
  const raw = admission?.publicModels ?? [];
  const usable = raw.filter((item) => item.available !== false && item.supportsChat !== false);
  return usable.length ? usable : raw;
}

export function buildCommerceCatalog(opts: {
  signedIn: boolean;
  isCommerceMode: boolean;
  isPending: boolean;
  isError: boolean;
  error: unknown;
  data?: CommerceModelsPage;
  publicModels: PublicCloudModelSummary[];
  defaultModel?: string;
  fallbackStatus?: AiStatus;
}): NormalizedServerCatalog | null {
  const { signedIn, isCommerceMode, isPending, isError, error, data, publicModels, defaultModel, fallbackStatus } = opts;
  if (!signedIn || !isCommerceMode) return null;
  if (isPending) {
    if (publicModels.length > 0) {
      return {
        state: "ready",
        models: publicModels.map((item) => item.id),
        status: {
          configured: true,
          providerLabel: fallbackStatus?.providerLabel ?? "玄语云端模型",
          model: defaultModel ?? publicModels.find((item) => item.isDefault)?.id ?? publicModels[0]?.id,
        },
      };
    }
    return { state: "loading", models: [], status: fallbackStatus };
  }
  if (isError && (!data || data.items.length === 0)) {
    return {
      state: "error",
      models: [],
      status: fallbackStatus,
      message: error instanceof Error ? error.message : "无法获取订阅模型列表",
    };
  }
  if (!data) {
    return {
      state: "error",
      models: [],
      status: fallbackStatus,
      message: "无法获取订阅模型列表",
    };
  }
  const items = data.items;
  const usable = items.filter((item) => item.available !== false && item.supportsChat !== false);
  const modelList = (usable.length ? usable : items).map((item) => item.id);
  const defaultItem = items.find((item) => item.isDefault) ?? usable[0] ?? items[0];
  return {
    state: modelList.length ? "ready" : "error",
    models: modelList,
    status: {
      configured: modelList.length > 0,
      providerLabel: fallbackStatus?.providerLabel ?? "玄语云端模型",
      model: defaultItem?.id ?? fallbackStatus?.model,
    },
    message: modelList.length ? undefined : "当前暂无可用的云端订阅模型",
  };
}

export function buildLegacyCatalog(opts: {
  signedIn: boolean;
  isPending: boolean;
  isError: boolean;
  error: unknown;
  data?: ServerCatalogResult;
  fallbackStatus?: AiStatus;
}): NormalizedServerCatalog {
  const { signedIn, isPending, isError, error, data, fallbackStatus } = opts;
  if (!signedIn) return { state: "loading", models: [] };
  if (isPending) return { state: "loading", models: [], status: fallbackStatus };
  if (isError || !data) {
    return {
      state: "error",
      models: [],
      status: fallbackStatus,
      message: error instanceof Error ? error.message : "无法获取服务端模型列表",
    };
  }
  return {
    state: data.state,
    models: data.models,
    status: data.status ?? fallbackStatus,
    message: data.message,
  };
}

export function buildServerModelMetaMap(
  publicModels: PublicCloudModelSummary[],
  commerceItems: CommerceModelItem[],
  defaultModel?: string,
): Record<string, ServerModelDisplayMeta> {
  const map: Record<string, ServerModelDisplayMeta> = {};
  for (const item of publicModels) {
    map[item.id] = {
      displayName: item.displayName || item.id,
      isDefault: item.isDefault || item.id === defaultModel,
      available: item.available,
    };
  }
  for (const item of commerceItems) {
    map[item.id] = {
      displayName: item.displayName?.trim() || item.id,
      ...(item.description ? { description: item.description } : {}),
      isDefault: item.isDefault,
      available: item.available,
    };
  }
  return map;
}

export function computeQuotaSummary(opts: {
  signedIn: boolean;
  isCommerceMode: boolean;
  isUnlimitedMode: boolean;
  commerceItems: CommerceModelItem[];
  commercePage?: CommerceModelsPage;
  activeServerModel: string;
}): AiActiveQuotaSummary | null {
  const { signedIn, isCommerceMode, isUnlimitedMode, commerceItems, commercePage, activeServerModel } = opts;
  if (isUnlimitedMode && signedIn) {
    return {
      mode: isCommerceMode ? "commerce" : "legacy",
      unlimited: true,
      freeDailyLimit: 0,
      freeUsed: 0,
      freeRemaining: 0,
      benefitRemaining: 0,
      modelUnitsRequired: 0,
      canAfford: true,
      totalRemaining: 0,
    };
  }
  if (!signedIn || !isCommerceMode || !commerceItems.length) return null;
  const item = commerceItems.find((entry) => entry.id === activeServerModel) ?? commerceItems[0];
  if (!item) return null;
  const freeDailyLimit = item.freeDailyLimit ?? 0;
  const freeUsed = item.freeUsed ?? 0;
  const freeRemaining = item.freeRemaining ?? Math.max(0, freeDailyLimit - freeUsed);
  const freeCost = item.creditMultiplier ?? item.freeUnitsRequired ?? 1;
  const benefitRemaining = item.benefits.reduce((sum, right) => sum + Math.max(0, right.remainingUnits), 0);
  const bonusCredits = commercePage?.creditSummary?.bonusCredits ?? commercePage?.bonusUnits ?? 0;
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
}

export function formatServerUnavailableReason(opts: {
  serverPathUnavailable: boolean;
  admissionUnavailableReason: string;
  quotaExhausted: boolean;
  quotaSummary: AiActiveQuotaSummary | null;
  trialActive: boolean;
  trialRequiresTurnstile: boolean;
  signedIn: boolean;
  serverCatalogState: "loading" | "ready" | "error" | "signed-out";
  serverCatalogMessage?: string;
  serverModelsCount: number;
}): string {
  const {
    serverPathUnavailable, admissionUnavailableReason, quotaExhausted, quotaSummary,
    trialActive, trialRequiresTurnstile, signedIn, serverCatalogState, serverCatalogMessage, serverModelsCount,
  } = opts;
  if (!serverPathUnavailable) return "";
  if (admissionUnavailableReason) return admissionUnavailableReason;
  if (quotaExhausted && quotaSummary) {
    const costLabel =
      quotaSummary.modelUnitsRequired === 0 ? "0x 限免" : `${formatMultiplier(quotaSummary.modelUnitsRequired)} 积分/次`;
    return `本月云端积分不足（当前模型需 ${costLabel}，免费剩余 ${formatCredits(quotaSummary.freeRemaining)} 积分、套餐剩余 ${formatCredits(quotaSummary.benefitRemaining)} 积分）`;
  }
  if (trialActive && trialRequiresTurnstile) return "请先完成人机验证后发送";
  if (!signedIn && !trialActive) return "请先登录后使用玄语云端模型";
  if (serverCatalogState === "loading") return "正在获取服务端模型…";
  if (serverCatalogState === "error") return serverCatalogMessage || "无法获取服务端模型，请刷新后重试";
  if (serverModelsCount > 0) return "服务端默认模型不可用，请选择其他型号";
  return "服务器暂无可用模型";
}

export function resolveHubActiveModelLabel(opts: {
  aiMode: string;
  executionMode: string;
  customProfilesCount: number;
  customProviderName?: string;
  hasCustomSelection: boolean;
  activeModelId: string;
  activeServerModel: string;
  serverModelMeta: Record<string, ServerModelDisplayMeta>;
  signedIn: boolean;
  trialActive: boolean;
  isUnlimitedMode: boolean;
  isBootstrappingServerCatalog: boolean;
}): string {
  if (opts.aiMode === "custom") {
    if (opts.customProfilesCount > 0 && !opts.hasCustomSelection) return "请重新选择模型";
    if (opts.executionMode === "offline") return "离线真盘速览";
    if (opts.customProviderName && opts.activeModelId) return `${opts.customProviderName} · ${opts.activeModelId}`;
    return opts.activeModelId || "自定义模型";
  }
  const friendlyServerLabel = opts.activeServerModel
    ? (opts.serverModelMeta[opts.activeServerModel]?.displayName || opts.activeServerModel)
    : "";
  if (opts.trialActive && !opts.signedIn) {
    if (friendlyServerLabel) return friendlyServerLabel;
    return opts.isUnlimitedMode ? "玄语云端模型" : "免登录试用";
  }
  if (opts.executionMode === "offline") {
    return "离线真盘速览";
  }
  return friendlyServerLabel || "云端默认模型";
}
