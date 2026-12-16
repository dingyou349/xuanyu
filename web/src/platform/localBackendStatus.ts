import { apiOrigin, sendApiRequest, usesBrowserCalculation } from "./apiTransport";

export type LocalBackendStatus = "starting" | "ready" | "unavailable";
type BrowserStorageBackendStatus = LocalBackendStatus | "unmanaged";

const LOOPBACK_HOSTNAMES = new Set(["127.0.0.1", "localhost", "[::1]", "::1"]);

export function isLoopbackLocalBackendHost(): boolean {
  return (
    typeof window !== "undefined" &&
    !Boolean(window.__TAURI_INTERNALS__ || window.__TAURI__) &&
    !apiOrigin() &&
    window.location.protocol === "http:" &&
    LOOPBACK_HOSTNAMES.has(window.location.hostname)
  );
}

/** Separate from business APIs so static deployments keep their normal storage path. */
export async function readLocalBackendStatus(
  signal: AbortSignal,
  wait = false,
  force = false,
): Promise<LocalBackendStatus | null> {
  if (usesBrowserCalculation()) return null;
  const params = new URLSearchParams();
  if (wait) params.set("wait", "1");
  if (force) params.set("force", "1");
  const status = await readBackendStatus(signal, params);
  return status === "unmanaged" ? null : status;
}

/** Detect a loopback Vite gateway eligible for the independent SQLite probe. */
export function readBrowserStorageBackendStatus(signal: AbortSignal): Promise<BrowserStorageBackendStatus | null> {
  return readBackendStatus(signal, new URLSearchParams({ storage: "1", wait: "1" }));
}

async function readBackendStatus(signal: AbortSignal, params: URLSearchParams): Promise<BrowserStorageBackendStatus | null> {
  if (!isLoopbackLocalBackendHost()) return null;
  const query = params.toString();
  const endpoint = "/__xuanyu/local-backend" + (query ? `?${query}` : "");
  const response = await sendApiRequest(endpoint, { signal, cache: "no-store" });
  if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) return null;
  const data = await response.json();
  if (data?.service !== "xuanyu-local-backend") return null;
  return data.status === "starting" || data.status === "ready" || data.status === "unavailable" ||
    (params.has("storage") && data.status === "unmanaged") ? data.status : null;
}

/** Ask Vite's local-backend supervisor to launch/recover the gateway + Rust service and wait until ready. */
export async function wakeLocalBackend(
  signal?: AbortSignal,
  timeoutMs = 38000,
): Promise<LocalBackendStatus | null> {
  if (usesBrowserCalculation() || !isLoopbackLocalBackendHost() || signal?.aborted) return null;
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  signal?.addEventListener("abort", onAbort, { once: true });
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await readLocalBackendStatus(controller.signal, true, true);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}
