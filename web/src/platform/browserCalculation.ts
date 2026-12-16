import type { BrowserAssetGroup, BrowserCalculationAssets } from "./browserCalculationAssets";
import type { BrowserAssetDownloadPlan, BrowserAssetProgress } from "./browserCalculationCache";
import {
  browserDownloadPromptKey,
  reportBrowserCacheWarning,
  reportBrowserDownload,
  requestBrowserDownloadConsent,
} from "./browserCalculationDownloads";

export { browserCalculationAssets } from "./browserCalculationAssets";
export type { BrowserCalculationAssets } from "./browserCalculationAssets";

export interface BrowserCalculationRequest {
  id: number;
  path: string;
  body: string;
  query?: Record<string, string>;
  root: string;
  assets: BrowserCalculationAssets;
  bundledAssets?: boolean;
  compiledWasm?: WebAssembly.Module;
}

export type BrowserDownloadDecision = {
  id: number;
  type: "asset-download-decision";
  approved: boolean;
};

type DownloadRequest = {
  id: number;
  type: "asset-download-request";
  group: BrowserAssetGroup;
  plan: BrowserAssetDownloadPlan;
};

type CompiledModuleMessage = {
  type: "wasm-module-compiled";
  sha256: string;
  module: WebAssembly.Module;
};

type PersistWarningMessage = {
  id: number;
  type: "persist-warning";
  message: string;
};

type Reply = { id: number; status: number; json: string };
type WorkerMessage = Reply | DownloadRequest | CompiledModuleMessage | PersistWarningMessage | {
  id: number;
  type: "asset-progress";
  group: BrowserAssetGroup;
  progress: BrowserAssetProgress | null;
};

type PendingCalculation = {
  request: BrowserCalculationRequest;
  finish: (response: Response) => void;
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

function isSearch(path: string, body: string): boolean {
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

const charts = new Map<number, PendingCalculation>();
const searches = new Map<number, PendingCalculation>();
const downloadDecisions = new Map<BrowserAssetGroup, { key: string; throughId: number; approved: boolean }>();
const CHART_DOWNLOAD_KEY = "calculation:chart";
const SEARCH_DOWNLOAD_KEY = "calculation:search";
const SEARCH_WORKER_IDLE_MS = 10_000;
const chartSlots: ChartWorkerSlot[] = [];
let compiledWasm: { sha256: string; module: WebAssembly.Module } | undefined;
let searchWorker: Worker | undefined;
let activeSearch: number | undefined;
let searchIdleTimer: ReturnType<typeof setTimeout> | undefined;
let nextId = 0;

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

function requestDownloadConsent(worker: Worker, pending: Map<number, PendingCalculation>, reply: DownloadRequest): void {
  const { id, group, plan } = reply;
  const calculation = pending.get(id);
  const send = (approved: boolean) => {
    try {
      worker.postMessage({ id, type: "asset-download-decision", approved } satisfies BrowserDownloadDecision);
    } catch {
      pending.get(id)?.finish(browserCalculationUnavailable());
    }
  };
  if (!calculation) { send(false); return; }
  // 核心排盘引擎（WASM + 现代星历）免弹窗静默下载并仅在顶栏显示进度；
  // 仅超远历史星历（>100MB，group === "history"）保留用户显式确认弹窗。
  if (calculation.request.bundledAssets || group === "core") { send(true); return; }

  const key = browserDownloadPromptKey(group, plan);
  const previous = downloadDecisions.get(group);
  if (previous && (!previous.approved || id <= previous.throughId && previous.key === key)) {
    send(previous.approved);
    return;
  }

  const controller = new AbortController();
  calculation.consent = controller;
  void requestBrowserDownloadConsent(group, plan, controller.signal).then(approved => {
    if (approved !== undefined && !controller.signal.aborted) {
      // Approval covers this batch. Deferral also stops later background retries in this tab.
      downloadDecisions.set(group, { key, throughId: nextId, approved });
      send(approved);
    } else {
      send(false);
    }
  });
}

function finishReply(worker: Worker, pending: Map<number, PendingCalculation>, reply: WorkerMessage, downloadKey: string): void {
  if ("type" in reply && reply.type === "wasm-module-compiled") {
    compiledWasm = { sha256: reply.sha256, module: reply.module };
    return;
  }
  if ("type" in reply && reply.type === "persist-warning") {
    reportBrowserCacheWarning(reply.message);
    return;
  }
  if ("type" in reply && reply.type === "asset-download-request") {
    requestDownloadConsent(worker, pending, reply);
    return;
  }
  if ("type" in reply) {
    // The chart worker can still be loading the engine for the next queued chart.
    if (pending.size) reportBrowserDownload(downloadKey, reply.group, "calculation", reply.progress);
    return;
  }
  const calculation = pending.get(reply.id);
  if (!calculation) return;
  const body = [204, 205, 304].includes(reply.status) ? null : reply.json;
  calculation.finish(new Response(body, { status: reply.status, headers: { "Content-Type": "application/json" } }));
}

function spawnChartSlot(): ChartWorkerSlot {
  const instance = createWorker();
  const slot: ChartWorkerSlot = { worker: instance, pendingIds: new Set() };
  instance.onmessage = (event: MessageEvent<WorkerMessage>) => {
    if (chartSlots.includes(slot)) finishReply(instance, charts, event.data, CHART_DOWNLOAD_KEY);
  };
  const failed = (event: Event) => {
    event.preventDefault();
    const index = chartSlots.indexOf(slot);
    if (index === -1) return;
    chartSlots.splice(index, 1);
    instance.terminate();
    for (const id of [...slot.pendingIds]) {
      charts.get(id)?.finish(browserCalculationUnavailable());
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

function clearSearchIdleTimer(): void {
  if (searchIdleTimer !== undefined) clearTimeout(searchIdleTimer);
  searchIdleTimer = undefined;
}

function stopSearchWorker(): void {
  clearSearchIdleTimer();
  searchWorker?.terminate();
  searchWorker = undefined;
}

function getSearchWorker(): Worker {
  if (searchWorker) return searchWorker;
  const instance = createWorker();
  instance.onmessage = (event: MessageEvent<WorkerMessage>) => {
    if (searchWorker !== instance) return;
    if ("type" in event.data && event.data.type === "wasm-module-compiled") {
      finishReply(instance, searches, event.data, SEARCH_DOWNLOAD_KEY);
      return;
    }
    if ("id" in event.data && event.data.id === activeSearch) {
      finishReply(instance, searches, event.data, SEARCH_DOWNLOAD_KEY);
    }
  };
  const failed = (event: Event) => {
    event.preventDefault();
    if (searchWorker !== instance) return;
    stopSearchWorker();
    if (activeSearch !== undefined) searches.get(activeSearch)?.finish(browserCalculationUnavailable());
  };
  instance.onerror = failed;
  instance.onmessageerror = failed;
  searchWorker = instance;
  return instance;
}

/** Run one search at a time. The short idle window reuses the initialized
 * engine between calendar segments and releases it after the search ends. */
function runNextSearch(): void {
  if (activeSearch !== undefined) return;
  const next = searches.values().next().value;
  if (!next) {
    if (searchWorker && searchIdleTimer === undefined) {
      searchIdleTimer = setTimeout(stopSearchWorker, SEARCH_WORKER_IDLE_MS);
    }
    return;
  }
  clearSearchIdleTimer();
  activeSearch = next.request.id;
  try {
    const payload =
      compiledWasm?.sha256 === next.request.assets.wasm.sha256 && !next.request.compiledWasm
        ? { ...next.request, compiledWasm: compiledWasm.module }
        : next.request;
    getSearchWorker().postMessage(payload);
  } catch {
    stopSearchWorker();
    next.finish(browserCalculationUnavailable());
  }
}

export function calculateInBrowser(
  path: string,
  assets: BrowserCalculationAssets,
  init?: RequestInit,
  bundledAssets = false,
): Promise<Response> {
  const signal = init?.signal;
  const abortError = () => new DOMException("请求已取消", "AbortError");
  if (signal?.aborted) return Promise.reject(abortError());
  const method = init?.method ?? "GET";
  if (method !== "GET" && (method !== "POST" || typeof init?.body !== "string")) {
    return Promise.resolve(jsonResponse(400, { code: "INVALID_INPUT", message: "请求参数不正确" }));
  }
  const url = new URL(path, document.baseURI);
  const body = typeof init?.body === "string" ? init.body : "{}";
  const search = isSearch(url.pathname, body);
  const pending = search ? searches : charts;
  return new Promise((resolve, reject) => {
    const id = ++nextId;
    const query = url.search ? Object.fromEntries(url.searchParams) : undefined;
    const sharedModule = compiledWasm?.sha256 === assets.wasm.sha256 ? compiledWasm.module : undefined;
    const request: BrowserCalculationRequest = {
      id, path: url.pathname, body, query, assets,
      root: new URL(".", bundledAssets ? window.location.href : document.baseURI).href,
      ...(bundledAssets ? { bundledAssets } : {}),
      ...(sharedModule ? { compiledWasm: sharedModule } : {}),
    };
    const cleanup = () => {
      const entry = pending.get(id);
      entry?.consent?.abort();
      entry?.slot?.pendingIds.delete(id);
      pending.delete(id);
      if (search ? activeSearch === id : pending.size === 0) {
        reportBrowserDownload(search ? SEARCH_DOWNLOAD_KEY : CHART_DOWNLOAD_KEY, "core", "calculation", null);
      }
      signal?.removeEventListener("abort", abort);
      if (search) {
        if (activeSearch === id) activeSearch = undefined;
        runNextSearch();
      }
    };
    const abort = () => {
      // A busy Worker cannot handle a cancellation message until WASM returns.
      if (search && activeSearch === id) stopSearchWorker();
      cleanup();
      reject(abortError());
    };
    const finish = (response: Response) => { cleanup(); resolve(response); };
    const entry: PendingCalculation = { request, finish };
    pending.set(id, entry);
    signal?.addEventListener("abort", abort, { once: true });
    try {
      if (search) {
        runNextSearch();
      } else {
        const slot = selectChartSlot(assets);
        entry.slot = slot;
        slot.pendingIds.add(id);
        slot.worker.postMessage(request);
      }
    } catch {
      finish(browserCalculationUnavailable());
    }
  });
}
