import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { ApiError, api, apiV2, isSessionCurrent } from "../api";
import { queryKeys } from "../platform/queryClient";
import type { AiStatus } from "../types";
import { readAiAdmissionMode, type AiAdmissionMode } from "./admissionMode";
import { readServerCatalogSnapshot, writeServerCatalogSnapshot } from "./serverCatalogCache";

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
  supportsReasoning?: boolean;
  supportsOff?: boolean;
  reasoningEfforts?: string[];
  contextLength?: number;
  capabilitySource?: string;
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
    value.models.some(
      (model) =>
        typeof model !== "string" ||
        !model ||
        model !== model.trim() ||
        model.length > 160 ||
        /[\u0000-\u001f\u007f\t\r\n\v\f\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]|:\/\//.test(model),
    )
  ) {
    return { state: "error", models: [], status: publishedStatus, message: "服务端返回的模型列表无效" };
  }
  return {
    state: "ready",
    models: [...new Set(value.models as string[])],
    status: publishedStatus,
  };
}

function isVitestEnv(): boolean {
  try {
    return (import.meta as { env?: { MODE?: string } }).env?.MODE === "test";
  } catch {
    return false;
  }
}

function shouldRetryTransientCatalogError(failureCount: number, error: unknown): boolean {
  if (isVitestEnv() || failureCount >= 3) return false;
  if (error instanceof DOMException && error.name === "AbortError") return false;
  if (error instanceof ApiError) {
    return (
      error.status === 408 ||
      error.status === 429 ||
      error.status === 502 ||
      error.status === 503 ||
      error.status === 504
    );
  }
  return error instanceof TypeError || (error instanceof Error && /network|fetch|timeout|连接/i.test(error.message));
}

function catalogRetryDelay(attemptIndex: number): number {
  return [250, 600, 1200][attemptIndex] ?? 1200;
}

export function aiAdmissionQueryOptions(
  origin: number,
  userId: string | null,
  refresh: number,
  enabled = true,
) {
  const cached = refresh === 0 ? readServerCatalogSnapshot(userId)?.admission : undefined;
  return queryOptions<AiAdmissionMode>({
    queryKey: queryKeys.ai.admission(origin, userId, refresh),
    enabled,
    retry: shouldRetryTransientCatalogError,
    retryDelay: catalogRetryDelay,
    staleTime: refresh === 0 ? 30_000 : 0,
    gcTime: 5 * 60_000,
    ...(cached ? { initialData: cached, initialDataUpdatedAt: 0 } : {}),
    queryFn: async ({ signal }) => {
      const value = await readAiAdmissionMode(signal);
      if (!isSessionCurrent(origin)) {
        throw new DOMException("Stale AI session origin", "AbortError");
      }
      writeServerCatalogSnapshot(userId, { admission: value });
      return value;
    },
  });
}

export function aiServerCatalogQueryOptions(origin: number, userId: string | null, refresh: number, enabled = true) {
  const cached = refresh === 0 ? readServerCatalogSnapshot(userId)?.legacyCatalog : undefined;
  return queryOptions<ServerCatalogResult>({
    queryKey: queryKeys.ai.serverCatalog(origin, userId, refresh),
    enabled: Boolean(userId) && enabled,
    retry: shouldRetryTransientCatalogError,
    retryDelay: catalogRetryDelay,
    staleTime: refresh === 0 ? 15_000 : 0,
    gcTime: 5 * 60_000,
    ...(cached ? { initialData: cached, initialDataUpdatedAt: 0 } : {}),
    queryFn: async () => {
      const path = `/ai/status?includeModels=1${refresh ? "&refresh=1" : ""}`;
      const value = await api<AiStatus & { models?: unknown }>(path);
      if (!isSessionCurrent(origin)) {
        throw new DOMException("Stale AI session origin", "AbortError");
      }
      const parsed = parseServerCatalogPayload(value);
      if (parsed.state === "ready") {
        writeServerCatalogSnapshot(userId, { legacyCatalog: parsed });
      }
      return parsed;
    },
  });
}

export function aiCommerceModelsQueryOptions(origin: number, userId: string | null, refresh: number, enabled = true) {
  const cached = refresh === 0 ? readServerCatalogSnapshot(userId)?.commercePage : undefined;
  return queryOptions<CommerceModelsPage>({
    queryKey: [...queryKeys.ai.serverCatalog(origin, userId, refresh), "commerce-models"] as const,
    enabled: Boolean(userId) && enabled,
    retry: shouldRetryTransientCatalogError,
    retryDelay: catalogRetryDelay,
    staleTime: refresh === 0 ? 15_000 : 0,
    gcTime: 5 * 60_000,
    ...(cached ? { initialData: cached, initialDataUpdatedAt: 0 } : {}),
    queryFn: async ({ signal }) => {
      const page = await apiV2<CommerceModelsPage>("/ai/models?limit=100", "GET", undefined, signal);
      if (!isSessionCurrent(origin)) {
        throw new DOMException("Stale AI session origin", "AbortError");
      }
      if (!page || !Array.isArray(page.items)) {
        throw new Error("服务端订阅模型目录响应无效");
      }
      writeServerCatalogSnapshot(userId, { commercePage: page });
      return page;
    },
  });
}

/**
 * Warms cloud AI admission and (when known commerce + signed-in) the user model catalog in parallel
 * during early app boot so switching to `#home` renders the real cloud model on frame 0.
 */
export function prefetchServerAiCatalog(
  queryClient: QueryClient,
  origin: number,
  userId: string | null,
): void {
  const cached = readServerCatalogSnapshot(userId);
  void queryClient.prefetchQuery(aiAdmissionQueryOptions(origin, userId, 0, true)).catch(() => {});
  if (userId && cached?.admission?.mode === "commerce") {
    void queryClient.prefetchQuery(aiCommerceModelsQueryOptions(origin, userId, 0, true)).catch(() => {});
  }
}
