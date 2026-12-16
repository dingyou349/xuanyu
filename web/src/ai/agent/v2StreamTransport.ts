import type { Session } from "../../types";

export interface ApiV2StreamOptions {
  signal?: AbortSignal;
  method?: string;
  trial?: { device: string; token?: string };
  headers?: Record<string, string>;
}

export interface ApiV2StreamDeps {
  getSession: () => Session | null;
  setSession: (value: Session | null) => void;
  getSessionGeneration: () => number;
  requireCurrent: (generation: number) => void;
  requireApplicationApiBase: () => string;
  apiFetch: (path: string, init?: RequestInit, apiBase?: string) => Promise<Response>;
  refreshSession: (
    session: Session,
    v1Origin: string,
    generation: number,
    signal?: AbortSignal,
  ) => Promise<void>;
  createApiError: (message: string, status: number, code?: string, retryAfter?: number) => Error;
  createTransportError: (message: string, failure: "unreachable") => Error;
}

export async function executeApiV2Stream(
  path: string,
  body: unknown,
  options: ApiV2StreamOptions,
  deps: ApiV2StreamDeps,
): Promise<Response> {
  const { signal, method = "POST", trial, headers: extraHeaders } = options;
  if (signal?.aborted) throw new DOMException("请求已取消", "AbortError");
  const generation = deps.getSessionGeneration();
  const v1Origin = deps.requireApplicationApiBase();
  const cloudOrigin = v1Origin.replace(/\/api\/v1$/, "/api/v2");
  const payload =
    trial && body && typeof body === "object" && !Array.isArray(body) && !("trial" in body)
      ? { ...(body as Record<string, unknown>), trial }
      : body;
  const bodyJson = payload === undefined ? undefined : JSON.stringify(payload);

  const runAttempt = async (session: Session | null): Promise<Response> => {
    const headers = new Headers(extraHeaders);
    if (!headers.has("Accept")) headers.set("Accept", "text/event-stream");
    if (bodyJson !== undefined && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    if (session?.accessToken && !trial) {
      headers.set("Authorization", `Bearer ${session.accessToken}`);
    }
    try {
      return await deps.apiFetch(
        path,
        {
          method,
          signal,
          cache: "no-store",
          credentials: "omit",
          headers,
          ...(bodyJson === undefined ? {} : { body: bodyJson }),
        },
        cloudOrigin,
      );
    } catch (error) {
      if (signal?.aborted) throw new DOMException("请求已取消", "AbortError");
      if (error instanceof TypeError) {
        throw deps.createTransportError("无法连接服务，请检查网络后重试", "unreachable");
      }
      throw error;
    }
  };

  let session = trial ? null : deps.getSession();
  let response = await runAttempt(session);
  deps.requireCurrent(generation);
  if (signal?.aborted) throw new DOMException("请求已取消", "AbortError");

  if (response.status === 401 && session && !trial) {
    await deps.refreshSession(session, v1Origin, generation, signal);
    session = deps.getSession();
    response = await runAttempt(session);
    deps.requireCurrent(generation);
    if (signal?.aborted) throw new DOMException("请求已取消", "AbortError");
  }

  if (!response.ok) {
    let data: { message?: string; code?: string; error?: { message?: string; code?: string } } | null = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }
    if (response.status === 401 && session && !trial && deps.getSession()?.accessToken === session.accessToken) {
      deps.setSession(null);
    }
    const retryAfter = Number(response.headers?.get("Retry-After"));
    const message = data?.message || data?.error?.message || "服务请求暂未完成，请稍后重试";
    const code = data?.code || data?.error?.code;
    throw deps.createApiError(
      message,
      response.status,
      code,
      Number.isSafeInteger(retryAfter) && retryAfter > 0 ? retryAfter : undefined,
    );
  }
  return response;
}
