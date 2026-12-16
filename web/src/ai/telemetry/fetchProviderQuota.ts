import {
  normalizeProviderFormBase,
  stripEndpointActionSuffix,
} from "../../../../shared/ai/provider-setup";
import type { CustomApiConfig } from "../../aiModelService";
import {
  createQuotaSnapshotBuilders,
  LOCAL_TRACKED_ONLY_HOSTS,
  type QuotaJsonResponse,
  type QuotaProbeContext,
} from "./quotaProbeHelpers";
import { probeExtraProviderQuota } from "./quotaProbesExtra";
import { probePrimaryProviderQuota } from "./quotaProbesPrimary";
import { buildLocalTrackedQuotaSnapshot, getProviderRateLimitInfo } from "./rateLimitAndUsage";
import type { ProviderQuotaSnapshot } from "./types";

/**
 * Fetch live quota / balance for the configured provider using its official read-only key endpoint.
 * Never throws and never redirects users to external consoles: renders real upstream quota/windows
 * or falls back to strictly local offline usage tracking (`local-tracked`).
 */
export async function fetchProviderQuota(
  config: CustomApiConfig,
  options: {
    providerId?: string;
    signal?: AbortSignal;
    fetcher: (url: string, init: RequestInit) => Promise<Response>;
  },
): Promise<ProviderQuotaSnapshot> {
  const fetchedAt = Date.now();
  const base = normalizeProviderFormBase(stripEndpointActionSuffix(config.endpoint));
  if (!base) {
    return { status: "error", fetchedAt, headline: "未填写服务地址" };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(base);
  } catch {
    return { status: "error", fetchedAt, headline: "服务地址无效" };
  }

  const host = parsedUrl.hostname.toLowerCase();
  const origin = parsedUrl.origin;

  if (
    config.providerPreset === "ollama" ||
    host === "127.0.0.1" ||
    host === "localhost" ||
    host === "::1"
  ) {
    return {
      status: "local-free",
      fetchedAt,
      headline: "本地免费 · 不限额",
      detail: "模型运行在本机，无远程额度消耗",
    };
  }

  if (LOCAL_TRACKED_ONLY_HOSTS.has(host)) {
    return buildLocalTrackedQuotaSnapshot(options.providerId, fetchedAt);
  }

  const apiKey = config.apiKey.trim();
  if (!apiKey) {
    return {
      status: "error",
      fetchedAt,
      headline: "请先填写 API Key",
    };
  }

  const controller = new AbortController();
  const abort = () => controller.abort();
  if (options.signal?.aborted) abort();
  else options.signal?.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(abort, Math.min(config.requestTimeoutMs ?? 8000, 8000));

  const getJson = async (
    url: string,
    authMode: "bearer" | "raw" = "bearer",
  ): Promise<QuotaJsonResponse> => {
    const res = await options.fetcher(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: authMode === "raw" ? apiKey : `Bearer ${apiKey}`,
      },
      signal: controller.signal,
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
    });
    const data: unknown = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, data };
  };

  const existingRateLimit = getProviderRateLimitInfo(options.providerId) ?? undefined;
  const attachRateLimit = (snapshot: ProviderQuotaSnapshot): ProviderQuotaSnapshot =>
    existingRateLimit && !snapshot.rateLimit ? { ...snapshot, rateLimit: existingRateLimit } : snapshot;

  const ctx: QuotaProbeContext = {
    host,
    origin,
    pathname: parsedUrl.pathname,
    providerPreset: config.providerPreset,
    providerId: options.providerId,
    fetchedAt,
    getJson,
    attachRateLimit,
    ...createQuotaSnapshotBuilders(fetchedAt),
  };

  try {
    const primary = await probePrimaryProviderQuota(ctx);
    if (primary) return primary;
    const extra = await probeExtraProviderQuota(ctx);
    if (extra) return extra;
    return buildLocalTrackedQuotaSnapshot(options.providerId, fetchedAt);
  } catch {
    if (controller.signal.aborted) {
      return { status: "error", fetchedAt, headline: "配额查询超时", detail: "请检查网络后重试。" };
    }
    return {
      status: "error",
      fetchedAt,
      headline: "配额查询失败",
      detail: "请检查网络设置，或改用桌面客户端避免浏览器访问限制。",
    };
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", abort);
  }
}
