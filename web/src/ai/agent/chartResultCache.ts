import type { Chart } from "../../types";

const MAX_CACHE_ENTRIES = 64;
const DEFAULT_NATAL_TTL_MS = 5 * 60_000;
const INSTANT_DIVINATION_TTL_MS = 30_000;
const INSTANT_KINDS = new Set(["qimen", "guazhan", "liureng-gods", "taiyi"]);

interface CacheEntry {
  chart: Chart;
  expiresAt: number;
}

interface InflightEntry {
  promise: Promise<Chart>;
  controller: AbortController;
  waiters: number;
}

const chartCache = new Map<string, CacheEntry>();
const inflightMap = new Map<string, InflightEntry>();

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(",")}}`;
}

export function buildChartCacheKey(
  canonicalKind: string,
  name: string,
  params: Record<string, unknown>,
): string {
  return `${canonicalKind}|${name}|${stableStringify(params)}`;
}

function readCachedChart(key: string): Chart | null {
  const entry = chartCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    chartCache.delete(key);
    return null;
  }
  // Refresh LRU recency order.
  chartCache.delete(key);
  chartCache.set(key, entry);
  return entry.chart;
}

function writeCachedChart(canonicalKind: string, key: string, chart: Chart): void {
  const ttl = INSTANT_KINDS.has(canonicalKind) ? INSTANT_DIVINATION_TTL_MS : DEFAULT_NATAL_TTL_MS;
  chartCache.delete(key);
  chartCache.set(key, { chart, expiresAt: Date.now() + ttl });
  while (chartCache.size > MAX_CACHE_ENTRIES) {
    const oldest = chartCache.keys().next().value;
    if (oldest === undefined) break;
    chartCache.delete(oldest);
  }
}

/**
 * Memoizes authoritative chart calculations by canonical `(kind, name, params)` and coalesces
 * concurrent identical requests (e.g. precompute + immediate user submit) with ref-counted aborts:
 * an underlying compute is only aborted when ALL attached callers have aborted.
 */
export async function getCachedOrComputeChart(
  canonicalKind: string,
  name: string,
  params: Record<string, unknown>,
  signal: AbortSignal | undefined,
  compute: (sharedSignal: AbortSignal) => Promise<Chart>,
): Promise<Chart> {
  if (signal?.aborted) {
    throw new DOMException("请求已取消", "AbortError");
  }
  const key = buildChartCacheKey(canonicalKind, name, params);
  const hit = readCachedChart(key);
  if (hit) return hit;

  let entry = inflightMap.get(key);
  if (!entry) {
    const controller = new AbortController();
    let rawPromise: Promise<Chart>;
    try {
      rawPromise = compute(controller.signal);
    } catch (syncErr) {
      rawPromise = Promise.reject(syncErr);
    }
    const created: InflightEntry = {
      controller,
      waiters: 0,
      promise: rawPromise,
    };
    created.promise = created.promise.then(
      (chart) => {
        if (inflightMap.get(key) === created) inflightMap.delete(key);
        writeCachedChart(canonicalKind, key, chart);
        return chart;
      },
      (error) => {
        if (inflightMap.get(key) === created) inflightMap.delete(key);
        throw error;
      },
    );
    inflightMap.set(key, created);
    entry = created;
  }

  entry.waiters += 1;
  if (!signal) {
    try {
      return await entry.promise;
    } finally {
      entry.waiters -= 1;
    }
  }

  return await new Promise<Chart>((resolve, reject) => {
    const onAbort = () => {
      cleanup();
      reject(new DOMException("请求已取消", "AbortError"));
    };
    const cleanup = () => {
      signal.removeEventListener("abort", onAbort);
      entry!.waiters -= 1;
      if (entry!.waiters <= 0 && inflightMap.get(key) === entry) {
        entry!.controller.abort();
      }
    };
    if (signal.aborted) {
      onAbort();
      return;
    }
    signal.addEventListener("abort", onAbort, { once: true });
    entry!.promise.then(
      (chart) => {
        if (signal.aborted) return;
        signal.removeEventListener("abort", onAbort);
        entry!.waiters -= 1;
        resolve(chart);
      },
      (err) => {
        if (signal.aborted) return;
        signal.removeEventListener("abort", onAbort);
        entry!.waiters -= 1;
        reject(err);
      },
    );
  });
}

export function clearAgentChartCache(): void {
  chartCache.clear();
  for (const entry of inflightMap.values()) {
    entry.controller.abort();
  }
  inflightMap.clear();
}
