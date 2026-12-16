import { queryOptions } from "@tanstack/react-query";
import { api, apiV2, isSessionCurrent } from "../api";
import { queryKeys } from "../platform/queryClient";
import type { AiStatus } from "../types";
import { readAiAdmissionMode, type AiAdmissionMode } from "./admissionMode";

export interface ServerCatalogResult {
  state: "ready" | "error";
  models: string[];
  status?: AiStatus;
  message?: string;
}

export interface CommerceModelBenefitRight {
  benefitId: string;
  unitsRequired: number;
  remainingUnits: number;
  monthlyQuota?: number;
  periodEndsAt?: string;
}

export interface CommerceCreditSummary {
  period: "monthly";
  freePromoLabel: string;
  freeMonthlyQuota: number;
  freeRemaining: number;
  freeResetsAt: string;
  benefitMonthlyQuota: number;
  benefitRemaining: number;
  benefitPeriodEndsAt: string | null;
  bonusCredits: number;
  activeTier: "free" | "go" | "plus" | "pro";
  cloudStorageQuotaBytes: number;
  cloudStorageUsedBytes: number;
}

export interface CommerceModelItem {
  id: string;
  displayName: string;
  description: string | null;
  available: boolean;
  supportsChat: boolean | null;
  supportsAnalysis: boolean | null;
  maxOutputTokens: number | null;
  isDefault: boolean;
  freeAllowed: boolean;
  creditMultiplier?: number;
  freeUnitsRequired?: number;
  freeDailyLimit: number | null;
  freeUsed: number | null;
  freeRemaining: number | null;
  bonusUnits?: number;
  benefits: CommerceModelBenefitRight[];
}

export interface CommerceModelsPage {
  items: CommerceModelItem[];
  nextCursor: string | null;
  bonusUnits?: number;
  creditSummary?: CommerceCreditSummary;
}

/**
 * Pure parser/validator for `/ai/status?includeModels=1` payloads.
 */
export function parseServerCatalogPayload(value: (AiStatus & { models?: unknown }) | null | undefined): ServerCatalogResult {
  if (!value || typeof value.configured !== "boolean") {
    throw new Error("服务端返回的模型配置无效");
  }
  const publishedStatus: AiStatus = {
    configured: value.configured,
    providerLabel: typeof value.providerLabel === "string" ? value.providerLabel.trim() : undefined,
    model: typeof value.model === "string" ? value.model : undefined,
  };
  if (!publishedStatus.configured) {
    return { state: "error", models: [], status: publishedStatus, message: "服务端模型尚未配置" };
  }
  if (
    !Array.isArray(value.models) ||
    value.models.some((model) => typeof model !== "string" || !model || model.length > 160 || /\s|:\/\//.test(model))
  ) {
    return { state: "error", models: [], status: publishedStatus, message: "服务端返回的模型列表无效" };
  }
  return {
    state: "ready",
    models: [...new Set(value.models as string[])],
    status: publishedStatus,
  };
}

export function aiAdmissionQueryOptions(
  origin: number,
  userId: string | null,
  refresh: number,
  enabled = true,
) {
  return queryOptions<AiAdmissionMode>({
    queryKey: queryKeys.ai.admission(origin, userId, refresh),
    enabled,
    retry: false,
    staleTime: refresh === 0 ? 300_000 : 0,
    gcTime: 300_000,
    queryFn: async ({ signal }) => {
      const value = await readAiAdmissionMode(signal);
      if (!isSessionCurrent(origin)) {
        throw new DOMException("Stale AI session origin", "AbortError");
      }
      return value;
    },
  });
}

export function aiServerCatalogQueryOptions(origin: number, userId: string | null, refresh: number, enabled = true) {
  return queryOptions<ServerCatalogResult>({
    queryKey: queryKeys.ai.serverCatalog(origin, userId, refresh),
    enabled: Boolean(userId) && enabled,
    staleTime: 0,
    gcTime: 60_000,
    queryFn: async () => {
      const path = `/ai/status?includeModels=1${refresh ? "&refresh=1" : ""}`;
      const value = await api<AiStatus & { models?: unknown }>(path);
      if (!isSessionCurrent(origin)) {
        throw new DOMException("Stale AI session origin", "AbortError");
      }
      return parseServerCatalogPayload(value);
    },
  });
}

export function aiCommerceModelsQueryOptions(origin: number, userId: string | null, refresh: number, enabled = true) {
  return queryOptions<CommerceModelsPage>({
    queryKey: [...queryKeys.ai.serverCatalog(origin, userId, refresh), "commerce-models"] as const,
    enabled: Boolean(userId) && enabled,
    staleTime: 0,
    gcTime: 60_000,
    queryFn: async ({ signal }) => {
      const page = await apiV2<CommerceModelsPage>("/ai/models?limit=100", "GET", undefined, signal);
      if (!isSessionCurrent(origin)) {
        throw new DOMException("Stale AI session origin", "AbortError");
      }
      if (!page || !Array.isArray(page.items)) {
        throw new Error("服务端订阅模型目录响应无效");
      }
      return page;
    },
  });
}
