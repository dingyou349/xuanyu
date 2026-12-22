/** HTTP transport shared by application APIs and explicit external integrations. */
import {
  browserCalculationAssets,
  browserCalculationUnavailable,
  calculateInBrowser,
  calculateJsonInBrowser,
  type BrowserCalculationPriority,
  type BrowserJsonReply,
} from "./browserCalculation";

export type { BrowserCalculationPriority, BrowserJsonReply } from "./browserCalculation";

export interface BrowserJsonRequestOptions {
  priority?: BrowserCalculationPriority;
  enrichBaziParams?: unknown;
}

export type ApiScope = "local" | "cloud";

export function isBundledMobileClient(): boolean {
  return typeof window !== "undefined" && "XUANYU_NATIVE_DEBUG" in window && window.XUANYU_NATIVE_DEBUG === false;
}

function isMobileRelease(): boolean {
  return isBundledMobileClient();
}

export function apiOrigin(scope: ApiScope = "local"): string {
  const local = typeof window !== "undefined" && typeof window.XUANYU_API_BASE_URL === "string"
    ? window.XUANYU_API_BASE_URL
    : import.meta.env.VITE_API_BASE_URL || "";
  const cloud = typeof window !== "undefined" && typeof window.XUANYU_CLOUD_API_BASE_URL === "string"
    ? window.XUANYU_CLOUD_API_BASE_URL
    : import.meta.env.VITE_CLOUD_API_BASE_URL || local;
  // Older Android and Harmony launchers injected the account URL as the
  // local URL. Keep it available for account requests and isolate the core.
  return (scope === "cloud" ? cloud : isMobileRelease() ? "" : local).trim().replace(/\/+$/, "");
}

function isBrowserCalculationRequest(path: string, method: string): boolean {
  const pathname = path.split("?", 1)[0];
  const reference = /^\/api\/v1\/reference\/(?:java|python)\//.test(pathname);
  if (method === "GET") return reference && pathname.endsWith("/conditiontypes");
  return method === "POST" && (reference ||
    /^\/(?:api\/v1\/)?predict\//.test(pathname) ||
    /^\/api\/v1\/(?:calculate|chart-rpc|pc\/operations|charts\/calculate(?:\/bazi)?)$/.test(pathname));
}

export function usesBrowserCalculation(): boolean {
  return Boolean(browserCalculationAssets && typeof window !== "undefined" && !apiOrigin("local") &&
    !["__TAURI_INTERNALS__", "__TAURI__", "XuanyuNative", "XuanyuBridge", "XUANYU_NATIVE_DEBUG"].some(flag => flag in window));
}

export function usesDeviceBrowserCalculation(): boolean {
  return Boolean(browserCalculationAssets && (isMobileRelease() || usesBrowserCalculation()));
}

export function sendApiRequest(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const mobile = isMobileRelease();
  if (typeof input === "string" && (mobile || usesBrowserCalculation())) {
    const accountOrigin = mobile ? apiOrigin("cloud") : "";
    const path = accountOrigin && input.startsWith(accountOrigin + "/") ? input.slice(accountOrigin.length) : input;
    if (isBrowserCalculationRequest(path, init?.method ?? "GET")) {
      if (browserCalculationAssets) return calculateInBrowser(path, browserCalculationAssets, init, mobile);
      return Promise.resolve(browserCalculationUnavailable("此安装包缺少本机计算资源，请更新到包含计算引擎的版本。"));
    }
  }
  return typeof window === "undefined"
    ? globalThis.fetch(input, init)
    : window.fetch.call(window, input, init);
}

/** Paths are relative to the versioned API; callers retain response/error handling. */
export function apiFetch(path: string, init?: RequestInit, apiBase = `${apiOrigin()}/api/v1`): Promise<Response> {
  return sendApiRequest(`${apiBase.replace(/\/+$/, "")}${path}`, init);
}

/**
 * Direct Worker-parsed JSON transport for browser WASM calculation requests.
 * Returns null when the request should use regular HTTP/fetch instead.
 */
export function trySendBrowserJsonRequest<T = unknown>(
  path: string,
  init?: RequestInit,
  apiBase = `${apiOrigin()}/api/v1`,
  options: BrowserJsonRequestOptions = {},
): Promise<BrowserJsonReply<T>> | null {
  const input = `${apiBase.replace(/\/+$/, "")}${path}`;
  const mobile = isMobileRelease();
  if (!mobile && !usesBrowserCalculation()) return null;
  const accountOrigin = mobile ? apiOrigin("cloud") : "";
  const resolvedPath = accountOrigin && input.startsWith(accountOrigin + "/")
    ? input.slice(accountOrigin.length)
    : input;
  if (!isBrowserCalculationRequest(resolvedPath, init?.method ?? "GET")) return null;
  if (browserCalculationAssets) {
    return calculateJsonInBrowser<T>(resolvedPath, browserCalculationAssets, init, {
      bundledAssets: mobile,
      priority: options.priority,
      enrichBaziParams: options.enrichBaziParams,
    });
  }
  return Promise.resolve({
    status: 503,
    data: {
      code: "BROWSER_CALCULATION_UNAVAILABLE",
      message: "此安装包缺少本机计算资源，请更新到包含计算引擎的版本。",
    } as T,
    jsonBytes: 0,
  });
}
