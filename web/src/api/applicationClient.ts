import type { Session } from "../types";
import { isTauri } from "../platform/tauriBridge";
import { apiFetch, apiOrigin } from "../platform/apiTransport";
import { executeApiV2Stream, type ApiV2StreamOptions } from "../ai/agent/v2StreamTransport";
import {
  ApiError,
  isNativeDebugEnabled,
  PublicTransportError,
  readApiErrorPayload,
} from "./errors";
import { rawApiRequest, type AccountCredentials } from "./httpTransport";
import {
  getSession,
  getSessionGeneration,
  refreshSessionSingleFlight,
  requireCurrent,
  setSession,
} from "./sessionState";

export type { ApiV2StreamOptions };
export type AccountAuthorization = "default" | "anonymous" | "required";

const configuredCloud = apiOrigin("cloud");

/** The authenticated application API origin, including its version prefix. */
export const applicationApiBase = configuredCloud + "/api/v1";

/** Native apps have no same-origin cloud API: require an explicit remote origin. */
export function requireApplicationApiBase(): string {
  if (isTauri()) {
    if (!configuredCloud) throw new Error("当前客户端尚未配置云端服务地址，请联系支持或重新安装");
    let url: URL;
    try {
      url = new URL(configuredCloud);
    } catch {
      throw new Error("云端服务地址配置异常，请检查设置");
    }
    if (
      (!isNativeDebugEnabled() && url.protocol !== "https:") ||
      !["https:", "http:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    ) {
      throw new Error("云端服务地址配置异常，请联系支持或重新安装");
    }
  }
  return applicationApiBase;
}

export async function api<T = unknown>(
  path: string,
  method = "GET",
  body?: unknown,
  retry = true,
  signal?: AbortSignal,
): Promise<T> {
  return applicationRequest<T>(path, method, body, retry, 1, signal);
}

/** Authenticated v2 business API, using the same account and refresh boundary as v1. */
export async function apiV2<T = unknown>(
  path: string,
  method = "GET",
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  return applicationRequest<T>(path, method, body, true, 2, signal);
}

/** Anonymous v2 business API (never attaches Authorization; parses non-2xx JSON into ApiError). */
export function apiV2Anonymous<T = unknown>(
  path: string,
  method = "GET",
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  return applicationRequest<T>(path, method, body, false, 2, signal, "anonymous");
}

/** Streaming v2 SSE request with single-flight 401 refresh retry, trial passthrough & ApiError JSON parsing. */
export function apiV2Stream(path: string, body?: unknown, options: ApiV2StreamOptions = {}): Promise<Response> {
  return executeApiV2Stream(path, body, options, {
    getSession,
    setSession,
    getSessionGeneration,
    requireCurrent,
    requireApplicationApiBase,
    apiFetch,
    refreshSession: refreshSessionSingleFlight,
    createApiError: (msg, status, code, retryAfter) => new ApiError(msg, status, code, retryAfter),
    createTransportError: (msg, failure) => new PublicTransportError(msg, failure),
  });
}

/** Authenticated raw v2 fetch (used for binary cloud-drive uploads & blob downloads). */
export async function apiV2RawResponse(
  path: string,
  init: RequestInit = {},
  signal?: AbortSignal,
): Promise<Response> {
  const generation = getSessionGeneration();
  const v1Origin = requireApplicationApiBase();
  const cloudOrigin = v1Origin.replace(/\/api\/v1$/, "/api/v2");

  const runAttempt = async (session: Session | null): Promise<Response> => {
    const headers = new Headers(init.headers);
    if (session?.accessToken) {
      headers.set("Authorization", `Bearer ${session.accessToken}`);
    }
    return apiFetch(
      path,
      {
        ...init,
        signal: signal ?? init.signal,
        cache: "no-store",
        credentials: "omit",
        headers,
      },
      cloudOrigin,
    );
  };

  let session = getSession();
  let response = await runAttempt(session);
  requireCurrent(generation);
  if (signal?.aborted) throw new DOMException("请求已取消", "AbortError");

  if (response.status === 401 && session) {
    await api("/me", "GET", undefined, true, signal);
    requireCurrent(generation);
    session = getSession();
    response = await runAttempt(session);
    requireCurrent(generation);
  }

  if (!response.ok) {
    let data: { message?: string; code?: string } | null = null;
    try {
      data = (await response.json()) as { message?: string; code?: string };
    } catch {
      data = null;
    }
    throw new ApiError(
      data?.message || "云盘服务请求暂未完成，请稍后重试",
      response.status,
      data?.code,
    );
  }
  return response;
}

export const COOKIE_AUTH_TRANSPORT_HEADER = "X-Xuanyu-Auth-Transport";

/** Routes that issue, rotate, or clear the browser HttpOnly refresh cookie. */
export function isCookieAuthExchangePath(path: string): boolean {
  const clean = path.split("?", 1)[0];
  if (
    clean === "/auth/login" ||
    clean === "/auth/register" ||
    clean === "/auth/refresh" ||
    clean === "/auth/logout" ||
    clean === "/auth/logout-all" ||
    clean === "/auth/email/complete" ||
    clean === "/auth/sms/complete" ||
    clean === "/auth/password"
  ) {
    return true;
  }
  return /^\/auth\/oauth\/[a-z0-9_-]+\/finish$/.test(clean);
}

/** In standard web browsers (non-Tauri), auth exchange routes opt into HttpOnly cookie refresh transport. */
export function cookieAuthRequestOptions(
  path: string,
  explicitCredentials: AccountCredentials = "omit",
): { credentials: AccountCredentials; extraHeaders?: Record<string, string> } {
  if (!isTauri() && isCookieAuthExchangePath(path)) {
    return {
      credentials: "include",
      extraHeaders: { [COOKIE_AUTH_TRANSPORT_HEADER]: "cookie" },
    };
  }
  return { credentials: explicitCredentials };
}

export async function applicationRequest<T>(
  path: string,
  method: string,
  body: unknown,
  retry: boolean,
  version: 1 | 2,
  signal?: AbortSignal,
  authorization: AccountAuthorization = "default",
  credentials: AccountCredentials = "omit",
): Promise<T> {
  const generation = getSessionGeneration();
  const refreshable = !path.startsWith("/auth/") || authorization === "required";
  const authExchange = path === "/auth/login" || path === "/auth/register" || path === "/auth/refresh";
  const session = authExchange || authorization === "anonymous" ? null : getSession();
  if (authorization === "required" && !session) throw new ApiError("请先登录后操作。", 401, "UNAUTHORIZED");
  const v1Origin = requireApplicationApiBase();
  const cloudOrigin = version === 2 ? v1Origin.replace(/\/api\/v1$/, "/api/v2") : v1Origin;
  const transport = version === 1 ? cookieAuthRequestOptions(path, credentials) : { credentials };
  const { response, data } = await rawApiRequest(
    path,
    method,
    session,
    body,
    signal,
    cloudOrigin,
    true,
    transport.credentials,
    transport.extraHeaders,
  );
  requireCurrent(generation);
  if (signal?.aborted) throw new DOMException("请求已取消", "AbortError");
  if (response.status === 401 && session && retry && refreshable) {
    await refreshSessionSingleFlight(session, v1Origin, generation, signal);
    return applicationRequest<T>(path, method, body, false, version, signal, authorization, credentials);
  }
  if (response.status === 204) return undefined as T;
  if (!response.ok) {
    if (
      response.status === 401 &&
      session &&
      getSession()?.accessToken === session.accessToken &&
      !path.startsWith("/auth/")
    ) {
      setSession(null);
    }
    const retryAfter = Number(response.headers?.get("Retry-After"));
    const errorPayload = readApiErrorPayload(data);
    throw new ApiError(
      errorPayload.message || "请求暂未完成，请稍后重试",
      response.status,
      errorPayload.code,
      Number.isSafeInteger(retryAfter) && retryAfter > 0 ? retryAfter : undefined,
    );
  }
  return data as T;
}
