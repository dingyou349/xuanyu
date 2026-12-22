/**
 * Concurrent in-flight request deduplication & priority helpers for browser WASM
 * calculations. Identical deterministic calculations triggered concurrently by
 * multiple workbench hooks share a single Worker execution while preserving
 * per-caller AbortSignal isolation and isolated object ownership.
 */
import { canonicalSourceValue } from "../ai/sourceIdentity";

export type BrowserCalculationPriority = "high" | "idle";

const SEARCH_OPERATIONS = new Set([
  "electionscan/scan",
  "indiaelectionscan/scan",
  "qizhengelectionscan/scan",
  "qizheng/election/scan",
  "qizheng/election/scan-partial",
  "qizheng/election/interval-kernel",
  "qizheng/election/minute-rows",
  "qizhengelection/eclipses",
  "qizhengelection/azimuthsearch",
  "qizheng/election/eclipses",
  "qizheng/election/azimuth-search",
  "india/rectify",
  "india/rectification/scan",
]);

export function isBrowserSearchRequest(path: string, body: string): boolean {
  let operation = path.replace(/^\/(?:api\/v1\/)?(?:predict\/)?/, "");
  if (path === "/api/v1/predict/native" || path === "/predict/native") {
    try {
      const endpoint: unknown = JSON.parse(body)?.endpoint;
      if (typeof endpoint !== "string") return false;
      operation = endpoint.replace(/^\/+/, "");
    } catch {
      return false;
    }
  }
  return SEARCH_OPERATIONS.has(operation.replace(/^reference\/(?:java|python)\//, ""));
}

export interface BrowserJsonReply<T = unknown> {
  status: number;
  data: T;
  jsonBytes: number;
}

interface SharedInflightEntry {
  key: string;
  controller: AbortController;
  subscribers: number;
  promise: Promise<BrowserJsonReply<unknown>>;
  deliveredCount: number;
}

const inflightMap = new Map<string, SharedInflightEntry>();

function abortError(): DOMException {
  return new DOMException("请求已取消", "AbortError");
}

function stableBodyKey(body: string): string {
  try {
    const parsed: unknown = JSON.parse(body);
    return canonicalSourceValue(parsed);
  } catch {
    return body;
  }
}

export function buildBrowserCalculationDedupKey(
  path: string,
  body: string,
  query?: Record<string, string>,
  extraTag?: string,
): string {
  const canonicalQuery = query ? canonicalSourceValue(query) : "";
  return `${path}::${canonicalQuery}::${extraTag ?? ""}::${stableBodyKey(body)}`;
}

function cloneForExtraSubscriber<T>(value: T): T {
  if (value === null || typeof value !== "object") return value;
  if (typeof structuredClone === "function") {
    try {
      return structuredClone(value);
    } catch {
      /* fallback below */
    }
  }
  try {
    return JSON.parse(JSON.stringify(value)) as T;
  } catch {
    return value;
  }
}

/**
 * Joins an identical in-flight browser JSON calculation or starts a new one.
 * - Single subscriber receives the Worker-parsed object directly (0 extra clone).
 * - Additional concurrent subscribers receive an isolated clone so downstream
 *   normalizers cannot mutate each other's state.
 * - Cancelling one subscriber never aborts the underlying Worker task while
 *   another subscriber is still awaiting it.
 */
export function runDeduplicatedBrowserJson<T = unknown>(
  key: string,
  signal: AbortSignal | undefined,
  starter: (sharedSignal: AbortSignal) => Promise<BrowserJsonReply<T>>,
): Promise<BrowserJsonReply<T>> {
  if (signal?.aborted) return Promise.reject(abortError());

  let entry = inflightMap.get(key);
  if (!entry) {
    const controller = new AbortController();
    const created: SharedInflightEntry = {
      key,
      controller,
      subscribers: 0,
      deliveredCount: 0,
      promise: Promise.resolve({ status: 500, data: null, jsonBytes: 0 }),
    };
    created.promise = starter(controller.signal).finally(() => {
      if (inflightMap.get(key) === created) inflightMap.delete(key);
    }) as Promise<BrowserJsonReply<unknown>>;
    inflightMap.set(key, created);
    entry = created;
  }

  entry.subscribers += 1;
  const activeEntry = entry;

  return new Promise<BrowserJsonReply<T>>((resolve, reject) => {
    let settled = false;
    const onAbort = () => {
      if (settled) return;
      settled = true;
      activeEntry.subscribers = Math.max(0, activeEntry.subscribers - 1);
      if (activeEntry.subscribers === 0) {
        if (inflightMap.get(key) === activeEntry) inflightMap.delete(key);
        activeEntry.controller.abort();
      }
      reject(abortError());
    };
    signal?.addEventListener("abort", onAbort, { once: true });

    activeEntry.promise.then(
      (reply) => {
        if (settled) return;
        settled = true;
        signal?.removeEventListener("abort", onAbort);
        const deliveryIndex = activeEntry.deliveredCount++;
        const payload = deliveryIndex === 0
          ? (reply.data as T)
          : cloneForExtraSubscriber(reply.data as T);
        resolve({ status: reply.status, data: payload, jsonBytes: reply.jsonBytes });
      },
      (err) => {
        if (settled) return;
        settled = true;
        signal?.removeEventListener("abort", onAbort);
        reject(err);
      },
    );
  });
}

/** Test-only helper to clear any lingering in-flight registry entries. */
export function __resetBrowserCalculationDedupForTest(): void {
  for (const entry of inflightMap.values()) entry.controller.abort();
  inflightMap.clear();
}
