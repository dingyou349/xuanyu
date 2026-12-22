/**
 * Xuanyu Service RPC Bridges (XuanShi / DianJi / Chart RPC / PC Operations)
 * Split from tauriBridge.ts (zero explicit any).
 */
import { apiFetch, trySendBrowserJsonRequest } from "./apiTransport";
import { apiFetchWithLocalWake, invokeRustBackend, isTauriRuntime } from "./tauriWindowBridge";

/** HTTP error returned by the local Rust XuanShi service. */
export class XuanShiServiceError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(action: string, status: number, code?: string, detail?: string) {
    console.error(`[XuanShiBackend] 玄学史服务返回错误（${action}，HTTP ${status}）`, code, detail);
    super("玄学史资料读取失败，请重试");
    this.name = "XuanShiServiceError";
    this.status = status;
    this.code = code;
  }
}

/**
 * Explicit Rust HTTP transport. The service returns the reference endpoint's
 * raw JSON, including null; non-success responses and malformed JSON throw.
 */
export async function invokeXuanShiService<T = unknown>(
  action: string,
  payload: unknown = {},
  options: { apiBase?: string; signal?: AbortSignal } = {},
): Promise<T> {
  let response: Response;
  try {
    response = await apiFetch(`/xuanshi/${encodeURIComponent(action)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      ...(options.signal ? { signal: options.signal } : {}),
    }, options.apiBase);
  } catch (reason) {
    console.error(`[XuanShiBackend] 玄学史服务不可达（${action}）:`, reason);
    throw new Error("玄学史资料读取失败，请重试", { cause: reason });
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    if (!response.ok) throw new XuanShiServiceError(action, response.status);
    console.error(`[XuanShiBackend] 玄学史服务返回了无效 JSON（${action}）`);
    throw new Error("玄学史资料读取失败，请重试");
  }
  if (!response.ok) {
    const error = data && typeof data === "object" ? (data as { code?: unknown; message?: unknown }) : {};
    const code = typeof error.code === "string" ? error.code : undefined;
    const detail = typeof error.message === "string" ? error.message : undefined;
    throw new XuanShiServiceError(action, response.status, code, detail);
  }
  return data as T;
}

/** Invokes native Rust DianJi RPC endpoint (186-book classical library). */
export async function invokeDianjiRpc<T = unknown>(
  action: string,
  payload: unknown = {},
): Promise<T> {
  return await invokeRustBackend<T>("dianji_rpc", { action, payload });
}

export async function invokeDianjiImage(
  action: "figure" | "scan",
  payload: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<Blob> {
  signal?.throwIfAborted();
  const image = await invokeDianjiRpc<{ mime: string; data: string }>(action, payload);
  signal?.throwIfAborted();
  const data = Uint8Array.from(atob(image.data), (character) => character.charCodeAt(0));
  return new Blob([data], { type: image.mime });
}

/** HTTP error returned by the local Rust DianJi service. */
export class DianjiServiceError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(action: string, status: number, code?: string, detail?: string) {
    console.error(`[DianjiBackend] 典籍服务返回错误（${action}，HTTP ${status}）`, code, detail);
    super("典籍书库读取失败，请重试");
    this.name = "DianjiServiceError";
    this.status = status;
    this.code = code;
  }
}

/**
 * Explicit Rust HTTP transport for DianJi (`/api/v1/dianji/{action}`).
 * Returns the raw reference-compatible JSON; non-success responses and transport failures throw.
 */
export async function invokeDianjiService<T = unknown>(
  action: string,
  payload: unknown = {},
  options: { apiBase?: string; signal?: AbortSignal } = {},
): Promise<T> {
  let response: Response;
  try {
    response = await apiFetch(`/dianji/${encodeURIComponent(action)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      ...(options.signal ? { signal: options.signal } : {}),
    }, options.apiBase);
  } catch (reason) {
    console.error(`[DianjiBackend] 典籍服务不可达（${action}）:`, reason);
    throw new Error("典籍书库读取失败，请重试", { cause: reason });
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    if (!response.ok) throw new DianjiServiceError(action, response.status);
    console.error(`[DianjiBackend] 典籍服务返回了无效 JSON（${action}）`);
    throw new Error("典籍书库读取失败，请重试");
  }
  if (!response.ok) {
    const error = data && typeof data === "object"
      ? (data as { err?: unknown; code?: unknown; message?: unknown })
      : {};
    const code = typeof error.err === "string"
      ? error.err
      : typeof error.code === "string" ? error.code : undefined;
    const detail = typeof error.message === "string" ? error.message : undefined;
    throw new DianjiServiceError(action, response.status, code, detail);
  }
  if (data && typeof data === "object" && "err" in data && typeof (data as { err?: unknown }).err === "string") {
    throw new DianjiServiceError(action, response.status, (data as { err: string }).err);
  }
  return data as T;
}

/** Fetches a whitelisted Wikimedia scan page proxied and locally cached by the Rust service. */
export async function fetchDianjiScanBlob(
  file: string,
  page: number,
  width = 1200,
  options: { apiBase?: string; signal?: AbortSignal } = {},
): Promise<Blob> {
  if (isTauriRuntime()) return invokeDianjiImage("scan", { file, page, w: width }, options.signal);
  const response = await apiFetch("/dianji/scan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ file, page, w: width }),
    ...(options.signal ? { signal: options.signal } : {}),
  }, options.apiBase);
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("json")) {
    const body = (await response.json().catch(() => null)) as { err?: string; message?: string } | null;
    throw new Error(body?.err || body?.message || "dianji.scan.upstream");
  }
  if (!response.ok || (contentType && !contentType.startsWith("image/"))) {
    throw new Error("dianji.scan.upstream");
  }
  const blob = await response.blob();
  if (blob.type && !blob.type.startsWith("image/")) {
    throw new Error("dianji.scan.upstream");
  }
  return blob;
}

/** Invokes native Rust Chart RPC endpoint. */
export async function invokeChartRpc<T = unknown>(
  action: string,
  payload: unknown = {},
): Promise<T> {
  if (!isTauriRuntime()) {
    const requestInit: RequestInit = {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, payload }),
    };
    const direct = trySendBrowserJsonRequest("/chart-rpc", requestInit);
    if (direct) {
      let reply;
      try {
        reply = await direct;
      } catch (reason) {
        console.error(`[TauriBridge] 本地数算服务不可达（chart_rpc·${action}）:`, reason);
        throw new Error("本机排盘引擎暂未响应，请稍后重试", { cause: reason });
      }
      const data = reply.data as { message?: unknown; code?: unknown } | null;
      if (reply.status < 200 || reply.status >= 300) {
        const message = data && typeof data.message === "string" && data.message ? data.message : "";
        const code = data && typeof data.code === "string" ? data.code : "";
        console.error(`[TauriBridge] 本地数算服务返回错误（chart_rpc·${action}，HTTP ${reply.status}）:`, message || code);
        throw new Error(message || "本机排盘引擎暂未响应，请稍后重试");
      }
      if (data === null) {
        console.error(`[TauriBridge] 本地数算服务返回空响应（chart_rpc·${action}）`);
        throw new Error("本机排盘引擎暂未响应，请稍后重试");
      }
      return data as T;
    }
    let response: Response;
    try {
      response = await apiFetchWithLocalWake("/chart-rpc", requestInit);
    } catch (reason) {
      console.error(`[TauriBridge] 本地数算服务不可达（chart_rpc·${action}）:`, reason);
      throw new Error("本机排盘引擎暂未响应，请稍后重试", { cause: reason });
    }
    const data = (await response.json().catch(() => null)) as { message?: unknown; code?: unknown } | null;
    if (!response.ok) {
      const message = data && typeof data.message === "string" && data.message ? data.message : "";
      const code = data && typeof data.code === "string" ? data.code : "";
      console.error(`[TauriBridge] 本地数算服务返回错误（chart_rpc·${action}，HTTP ${response.status}）:`, message || code);
      throw new Error(message || "本机排盘引擎暂未响应，请稍后重试");
    }
    if (data === null) {
      console.error(`[TauriBridge] 本地数算服务返回空响应（chart_rpc·${action}）`);
      throw new Error("本机排盘引擎暂未响应，请稍后重试");
    }
    return data as T;
  }
  return await invokeRustBackend<T>("chart_rpc", { action, payload });
}

/** Invokes native Rust PC contract operation (astro.chart, astro.analysis, calendar.jdn-date). */
export async function pcOperationNative<T = unknown>(request: unknown): Promise<T> {
  return await invokeRustBackend<T>("pc_operation", { request });
}

/** Invoke the same PC operation through Tauri or the local browser service. */
export async function pcOperation<T = unknown>(request: unknown): Promise<T> {
  if (isTauriRuntime()) return pcOperationNative<T>(request);
  const requestInit: RequestInit = {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  };
  const direct = trySendBrowserJsonRequest("/pc/operations", requestInit);
  if (direct) {
    const reply = await direct;
    const body = reply.data as { message?: unknown } | null;
    if (reply.status < 200 || reply.status >= 300) {
      const message = typeof body?.message === "string" ? body.message : "";
      console.error(`[TauriBridge] 本地计算失败（HTTP ${reply.status}）:`, message);
      throw new Error(message || "排盘计算暂未完成，请稍后重试");
    }
    return body as T;
  }
  const response = await apiFetchWithLocalWake("/pc/operations", requestInit);
  const body = (await response.json().catch(() => null)) as { message?: unknown } | null;
  if (!response.ok) {
    const message = typeof body?.message === "string" ? body.message : "";
    console.error(`[TauriBridge] 本地计算失败（HTTP ${response.status}）:`, message);
    throw new Error(message || "排盘计算暂未完成，请稍后重试");
  }
  return body as T;
}
