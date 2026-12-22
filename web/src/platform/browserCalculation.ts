import { resolveAppRootUrl } from "./appBaseUrl";
import { browserCalculationAssets, type BrowserCalculationAssets } from "./browserCalculationAssets";
import { reportBrowserCacheWarning, reportBrowserDownload } from "./browserCalculationDownloads";
import {
  buildBrowserCalculationDedupKey,
  isBrowserSearchRequest,
  runDeduplicatedBrowserJson,
  type BrowserCalculationPriority,
  type BrowserJsonReply,
} from "./browserCalculationDedup";
import {
  createDownloadConsentCoordinator,
  type BrowserCalculationRequest,
  type BrowserCalculationWorkerMessage,
  type BrowserDownloadDecision,
  type BrowserWarmEngineRequest,
} from "./browserCalculationProtocol";
import { createSearchWorkerController } from "./browserCalculationSearch";

export { browserCalculationAssets } from "./browserCalculationAssets";
export type { BrowserCalculationAssets } from "./browserCalculationAssets";
export type { BrowserCalculationPriority, BrowserJsonReply } from "./browserCalculationDedup";
export type {
  BrowserCalculationRequest,
  BrowserDownloadDecision,
  BrowserWarmEngineRequest,
} from "./browserCalculationProtocol";

type PendingCalculation = {
  request: BrowserCalculationRequest;
  priority?: BrowserCalculationPriority;
  dispatched?: boolean;
  finish?: (response: Response) => void;
  finishJson?: (reply: BrowserJsonReply) => void;
  consent?: AbortController;
  slot?: ChartWorkerSlot;
};

type ChartWorkerSlot = {
  worker: Worker;
  pendingIds: Set<number>;
};

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

export function browserCalculationUnavailable(message = "浏览器计算引擎加载失败，请刷新后重试。"): Response {
  return jsonResponse(503, { code: "BROWSER_CALCULATION_UNAVAILABLE", message });
}

function finishUnavailable(entry: PendingCalculation | undefined, message?: string): void {
  if (!entry) return;
  const text = message ?? "浏览器计算引擎加载失败，请刷新后重试。";
  if (entry.finishJson) {
    entry.finishJson({ status: 503, data: { code: "BROWSER_CALCULATION_UNAVAILABLE", message: text }, jsonBytes: 0 });
  } else {
    entry.finish?.(browserCalculationUnavailable(text));
  }
}

const charts = new Map<number, PendingCalculation>();
const idleChartQueue: PendingCalculation[] = [];
const searches = new Map<number, PendingCalculation>();
const warmRequests = new Map<number, { allowDownload: boolean; slot: ChartWorkerSlot; resolve: (warmed: boolean) => void }>();
let warmInFlight: Promise<boolean> | undefined;
const CHART_DOWNLOAD_KEY = "calculation:chart";
const SEARCH_DOWNLOAD_KEY = "calculation:search";
const chartSlots: ChartWorkerSlot[] = [];
let compiledWasm: { sha256: string; module: WebAssembly.Module } | undefined;
let nextId = 0;

const requestDownloadConsent = createDownloadConsentCoordinator(
  () => nextId,
  (entry) => finishUnavailable(entry as PendingCalculation | undefined),
);

/**
 * 桌面多核且内存充裕（>= 4 核且 >= 4 GiB）允许扩展至 2 个并行排盘 Worker；
 * 移动或低配设备保持 1 个排盘 Worker，避免并行实例化占用双倍线性内存。
 */
function maxChartWorkers(): number {
  if (typeof navigator === "undefined") return 1;
  const cores = typeof navigator.hardwareConcurrency === "number" ? navigator.hardwareConcurrency : 2;
  const memory = typeof (navigator as { deviceMemory?: number }).deviceMemory === "number"
    ? (navigator as { deviceMemory?: number }).deviceMemory!
    : 4;
  return cores >= 4 && memory >= 4 ? 2 : 1;
}

function createWorker(): Worker {
  return new Worker(new URL("./browserCalculation.worker.ts", import.meta.url), { type: "module" });
}

function finishReply(worker: Worker, pending: Map<number, PendingCalculation>, reply: BrowserCalculationWorkerMessage, downloadKey: string): void {
  if ("type" in reply && reply.type === "wasm-module-compiled") {
    compiledWasm = { sha256: reply.sha256, module: reply.module };
    return;
  }
  if ("type" in reply && reply.type === "warm-engine-done") {
    const warm = warmRequests.get(reply.id);
    if (warm) {
      warmRequests.delete(reply.id);
      if (charts.size === 0) reportBrowserDownload(CHART_DOWNLOAD_KEY, "core", "calculation", null);
      warm.resolve(reply.warmed);
    }
    return;
  }
  if ("type" in reply && reply.type === "persist-warning") {
    reportBrowserCacheWarning(reply.message);
    return;
  }
  if ("type" in reply && reply.type === "asset-download-request") {
    const warm = warmRequests.get(reply.id);
    if (warm) {
      try {
        worker.postMessage({
          id: reply.id,
          type: "asset-download-decision",
          approved: warm.allowDownload && reply.group === "core",
        } satisfies BrowserDownloadDecision);
      } catch {
        warmRequests.delete(reply.id);
        warm.resolve(false);
      }
      return;
    }
    requestDownloadConsent(worker, pending, reply);
    return;
  }
  if ("type" in reply) {
    // The chart worker can still be loading the engine for the next queued chart or warm-up.
    const warm = warmRequests.get(reply.id);
    if (pending.size || (warm && warm.allowDownload)) {
      reportBrowserDownload(downloadKey, reply.group, "calculation", reply.progress);
    }
    return;
  }
  const calculation = pending.get(reply.id);
  if (!calculation) return;
  if (calculation.finishJson) {
    if ("data" in reply) {
      calculation.finishJson({ status: reply.status, data: reply.data, jsonBytes: reply.jsonBytes });
    } else {
      let data: unknown = null;
      if (![204, 205, 304].includes(reply.status) && reply.json) {
        try { data = JSON.parse(reply.json); } catch { data = null; }
      }
      calculation.finishJson({ status: reply.status, data, jsonBytes: reply.json.length });
    }
    return;
  }
  const jsonText = "json" in reply ? reply.json : JSON.stringify(reply.data ?? null);
  const body = [204, 205, 304].includes(reply.status) ? null : jsonText;
  calculation.finish?.(new Response(body, { status: reply.status, headers: { "Content-Type": "application/json" } }));
}

function spawnChartSlot(): ChartWorkerSlot {
  const instance = createWorker();
  const slot: ChartWorkerSlot = { worker: instance, pendingIds: new Set() };
  instance.onmessage = (event: MessageEvent<BrowserCalculationWorkerMessage>) => {
    if (chartSlots.includes(slot)) finishReply(instance, charts, event.data, CHART_DOWNLOAD_KEY);
  };
  const failed = (event: Event) => {
    event.preventDefault();
    const index = chartSlots.indexOf(slot);
    if (index === -1) return;
    chartSlots.splice(index, 1);
    instance.terminate();
    for (const id of [...slot.pendingIds]) {
      finishUnavailable(charts.get(id));
    }
    for (const [id, warm] of [...warmRequests.entries()]) {
      if (warm.slot === slot) {
        warmRequests.delete(id);
        warm.resolve(false);
      }
    }
  };
  instance.onerror = failed;
  instance.onmessageerror = failed;
  chartSlots.push(slot);
  return slot;
}

function selectChartSlot(assets: BrowserCalculationAssets): ChartWorkerSlot {
  if (chartSlots.length === 0) return spawnChartSlot();
  let leastLoaded = chartSlots[0];
  for (const slot of chartSlots) {
    if (slot.pendingIds.size < leastLoaded.pendingIds.size) leastLoaded = slot;
  }
  // 仅当首份 WebAssembly.Module 已编译就绪且当前 Worker 繁忙时，才懒启动第 2 个并行排盘 Worker，
  // 杜绝冷启动阶段重复下载或重复编译 44MB WASM。
  const canScaleOut =
    leastLoaded.pendingIds.size > 0 &&
    chartSlots.length < maxChartWorkers() &&
    compiledWasm?.sha256 === assets.wasm.sha256;
  if (canScaleOut) {
    return spawnChartSlot();
  }
  return leastLoaded;
}

function dispatchChartEntry(entry: PendingCalculation): void {
  const { assets } = entry.request;
  if (compiledWasm?.sha256 === assets.wasm.sha256 && !entry.request.compiledWasm) {
    entry.request = { ...entry.request, compiledWasm: compiledWasm.module };
  }
  try {
    const slot = selectChartSlot(assets);
    entry.slot = slot;
    entry.dispatched = true;
    slot.pendingIds.add(entry.request.id);
    slot.worker.postMessage(entry.request);
  } catch {
    finishUnavailable(entry);
  }
}

function flushIdleChartQueue(): void {
  if (idleChartQueue.length === 0) return;
  // Never start an idle prewarm job while any foreground chart is active on a worker.
  if (chartSlots.some(slot => slot.pendingIds.size > 0)) return;
  while (idleChartQueue.length > 0) {
    const next = idleChartQueue.shift()!;
    if (!charts.has(next.request.id)) continue;
    dispatchChartEntry(next);
    return;
  }
}

const searchController = createSearchWorkerController({
  createWorker,
  getCompiledModule: (sha256) => (compiledWasm?.sha256 === sha256 ? compiledWasm.module : undefined),
  onWorkerMessage: (instance, rawData, activeId) => {
    const data = rawData as BrowserCalculationWorkerMessage;
    if ("type" in data && data.type === "wasm-module-compiled") {
      finishReply(instance, searches, data, SEARCH_DOWNLOAD_KEY);
      return;
    }
    if ("id" in data && data.id === activeId) {
      finishReply(instance, searches, data, SEARCH_DOWNLOAD_KEY);
    }
  },
  getPending: (id) => {
    const entry = searches.get(id);
    return entry ? { request: entry.request, onUnavailable: () => finishUnavailable(entry) } : undefined;
  },
  nextPending: () => {
    const next = searches.values().next().value;
    return next ? { request: next.request, onUnavailable: () => finishUnavailable(next) } : undefined;
  },
});

export function warmBrowserCalculationEngine(
  options: { allowDownload?: boolean; bundledAssets?: boolean } = {},
): Promise<boolean> {
  if (typeof window === "undefined" || typeof Worker === "undefined" || !browserCalculationAssets) {
    return Promise.resolve(false);
  }
  if (compiledWasm?.sha256 === browserCalculationAssets.wasm.sha256 && chartSlots.length > 0) {
    return Promise.resolve(true);
  }
  if (warmInFlight) return warmInFlight;
  const assets = browserCalculationAssets;
  const allowDownload = Boolean(options.allowDownload);
  const bundledAssets = Boolean(options.bundledAssets);
  warmInFlight = new Promise<boolean>((resolve) => {
    const id = ++nextId;
    const slot = chartSlots[0] ?? spawnChartSlot();
    const finish = (warmed: boolean) => {
      warmInFlight = undefined;
      resolve(warmed);
    };
    warmRequests.set(id, { allowDownload, slot, resolve: finish });
    try {
      const request: BrowserWarmEngineRequest = {
        id,
        type: "warm-engine",
        root: resolveAppRootUrl(),
        assets,
        ...(bundledAssets ? { bundledAssets } : {}),
        onlyIfCached: !allowDownload,
      };
      slot.worker.postMessage(request);
    } catch {
      warmRequests.delete(id);
      finish(false);
    }
  });
  return warmInFlight;
}

export function isBrowserCalculationEngineReady(): boolean {
  return Boolean(
    browserCalculationAssets &&
    compiledWasm?.sha256 === browserCalculationAssets.wasm.sha256 &&
    chartSlots.length > 0,
  );
}

function enqueueCalculation<T>(
  path: string,
  assets: BrowserCalculationAssets,
  init: RequestInit | undefined,
  bundledAssets: boolean,
  options: {
    parseJson: boolean;
    priority: BrowserCalculationPriority;
    enrichBaziParams?: unknown;
    wrapReply: (resolve: (value: T) => void) => Pick<PendingCalculation, "finish" | "finishJson">;
    invalidInput: () => T;
  },
): Promise<T> {
  const signal = init?.signal;
  const abortError = () => new DOMException("请求已取消", "AbortError");
  if (signal?.aborted) return Promise.reject(abortError());
  const method = init?.method ?? "GET";
  if (method !== "GET" && (method !== "POST" || typeof init?.body !== "string")) {
    return Promise.resolve(options.invalidInput());
  }
  const url = new URL(path, resolveAppRootUrl());
  const body = typeof init?.body === "string" ? init.body : "{}";
  const search = isBrowserSearchRequest(url.pathname, body);
  const pending = search ? searches : charts;
  return new Promise<T>((resolve, reject) => {
    const id = ++nextId;
    const query = url.search ? Object.fromEntries(url.searchParams) : undefined;
    const sharedModule = compiledWasm?.sha256 === assets.wasm.sha256 ? compiledWasm.module : undefined;
    const request: BrowserCalculationRequest = {
      id, path: url.pathname, body, query, assets,
      root: resolveAppRootUrl(),
      ...(bundledAssets ? { bundledAssets } : {}),
      ...(sharedModule ? { compiledWasm: sharedModule } : {}),
      ...(options.parseJson ? { parseJson: true } : {}),
      ...(options.enrichBaziParams !== undefined ? { enrichBaziParams: options.enrichBaziParams } : {}),
    };
    const cleanup = () => {
      const entry = pending.get(id);
      entry?.consent?.abort();
      entry?.slot?.pendingIds.delete(id);
      pending.delete(id);
      if (entry?.priority === "idle" && !entry.dispatched) {
        const idx = idleChartQueue.indexOf(entry);
        if (idx !== -1) idleChartQueue.splice(idx, 1);
      }
      if (search ? searchController.getActiveId() === id : pending.size === 0) {
        reportBrowserDownload(search ? SEARCH_DOWNLOAD_KEY : CHART_DOWNLOAD_KEY, "core", "calculation", null);
      }
      signal?.removeEventListener("abort", abort);
      if (search) {
        searchController.clearActiveIf(id);
        searchController.runNext();
      } else {
        flushIdleChartQueue();
      }
    };
    const abort = () => {
      // A busy Worker cannot handle a cancellation message until WASM returns.
      if (search) searchController.abortIfActive(id);
      cleanup();
      reject(abortError());
    };
    const wrapped = options.wrapReply((value) => { cleanup(); resolve(value); });
    const entry: PendingCalculation = { request, priority: options.priority, ...wrapped };
    pending.set(id, entry);
    signal?.addEventListener("abort", abort, { once: true });
    if (search) {
      searchController.runNext();
    } else if (options.priority === "idle" && chartSlots.some(slot => slot.pendingIds.size > 0)) {
      idleChartQueue.push(entry);
    } else {
      dispatchChartEntry(entry);
    }
  });
}

export function calculateInBrowser(
  path: string,
  assets: BrowserCalculationAssets,
  init?: RequestInit,
  bundledAssets = false,
): Promise<Response> {
  return enqueueCalculation<Response>(path, assets, init, bundledAssets, {
    parseJson: false,
    priority: "high",
    wrapReply: (resolve) => ({ finish: resolve }),
    invalidInput: () => jsonResponse(400, { code: "INVALID_INPUT", message: "请求参数不正确" }),
  });
}

export function calculateJsonInBrowser<T = unknown>(
  path: string,
  assets: BrowserCalculationAssets,
  init?: RequestInit,
  options: {
    bundledAssets?: boolean;
    priority?: BrowserCalculationPriority;
    enrichBaziParams?: unknown;
  } = {},
): Promise<BrowserJsonReply<T>> {
  const url = new URL(path, resolveAppRootUrl());
  const body = typeof init?.body === "string" ? init.body : "{}";
  const query = url.search ? Object.fromEntries(url.searchParams) : undefined;
  const dedupKey = buildBrowserCalculationDedupKey(
    url.pathname,
    body,
    query,
    options.enrichBaziParams !== undefined ? "bazi-enriched" : undefined,
  );
  return runDeduplicatedBrowserJson<T>(dedupKey, init?.signal ?? undefined, (sharedSignal) =>
    enqueueCalculation<BrowserJsonReply<T>>(
      path,
      assets,
      { ...init, signal: sharedSignal },
      Boolean(options.bundledAssets),
      {
        parseJson: true,
        priority: options.priority ?? "high",
        enrichBaziParams: options.enrichBaziParams,
        wrapReply: (resolve) => ({ finishJson: resolve as (reply: BrowserJsonReply) => void }),
        invalidInput: () => ({ status: 400, data: { code: "INVALID_INPUT", message: "请求参数不正确" } as T, jsonBytes: 0 }),
      },
    ),
  );
}
