import { resolveAppAssetUrl } from "../platform/appBaseUrl";
import { usesDeviceBrowserCalculation } from "../platform/apiTransport";
import {
  DianjiServiceError,
  fetchDianjiScanBlob,
  invokeDianjiRpc,
  invokeDianjiService,
  isTauri,
} from "../platform/tauriBridge";
import { normalizeDianjiChapterPayload } from "../platform/boundarySchema";
import { ensureScriptConverter, scriptQueryVariants } from "../locale/scriptMode.js";
import {
  fetchCloudDianjiBook,
  fetchCloudDianjiChapter,
  isCloudBookId,
  stripCloudBookId,
} from "./cloudDianjiClient";
import {
  createCachedDianjiWorker,
  getDianjiReadCache,
  putDianjiReadCache,
  resolveOnlineDianjiDbRelPath,
} from "./dianjiOffline";
import { DIANJI_WORKER_RESET_EVENT, isBundledDianjiClient } from "./dianjiOfflineConfig";
import type {
  DianjiAboutResponse,
  DianjiBookDetail,
  DianjiCatalogResponse,
  DianjiChapterResponse,
  DianjiLayer,
  DianjiSearchOptions,
  DianjiSearchResponse,
} from "./dianjiTypes";

const DIANJI_ERRORS: Record<string, string> = {
  "dianji.data.missing": "典籍书库资料尚未就绪，请刷新页面或重启后重试",
  "dianji.book.not_found": "书库里没有这本书",
  "dianji.chapter.not_found": "这本书没有这一卷",
  "dianji.id.required": "没有指定是哪本书",
  "dianji.scan.offline": "影印页需联网获取（首次查看某页时）；已浏览过的页会缓存在本机",
  "dianji.scan.upstream": "影印页来源暂时无响应，请稍后重试",
  "dianji.scan.busy": "影印页来源正在限速，请稍候几秒再试",
  "dianji.scan.unknown_file": "这份影印本不在书库登记范围内",
  "dianji.scan.bad_page": "没有这一页",
};

export function dianjiErrorText(e: unknown): string {
  const code = e instanceof DianjiServiceError && e.code
    ? e.code
    : e instanceof Error
      ? e.message
      : `${e ?? ""}`;
  if (DIANJI_ERRORS[code]) return DIANJI_ERRORS[code];
  if (!code || code === "dianji.fetch.failed" || /failed to fetch|networkerror|load failed|timeout|aborted|econnrefused|不可达/i.test(code)) {
    return "典籍书库暂时无法连接：请稍候，或在顶栏开启「离线阅读」缓存全库后脱机阅览";
  }
  return "典籍书库暂时无法读取，请稍后重试";
}

export type DianjiBackendMode = "tauri" | "service" | "wasm" | "unknown";

let activeBackendMode: DianjiBackendMode = "unknown";
let workerInstance: Worker | null = null;
let workerBootPromise: Promise<Worker> | null = null;
let workerSeq = 0;
const workerPending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();

export function resetDianjiOfflineWorker(): void {
  if (workerInstance) {
    try { workerInstance.terminate(); } catch { /* ignore */ }
    workerInstance = null;
  }
  workerBootPromise = null;
  for (const slot of workerPending.values()) {
    slot.reject(new Error("dianji.worker.reset"));
  }
  workerPending.clear();
}

function attachWorkerHandlers(worker: Worker): Worker {
  worker.onmessage = (event: MessageEvent) => {
    const { id, result, error } = event.data || {};
    const slot = workerPending.get(id);
    if (!slot) return;
    workerPending.delete(id);
    if (error) {
      slot.reject(new Error(String(error)));
    } else if (result && typeof result === "object" && "err" in result && typeof result.err === "string") {
      slot.reject(new Error(result.err));
    } else {
      slot.resolve(result);
    }
  };
  worker.onerror = (ev) => {
    const err = new Error(ev.message || "dianji.data.missing");
    for (const slot of workerPending.values()) slot.reject(err);
    workerPending.clear();
    workerInstance = null;
    workerBootPromise = null;
  };
  return worker;
}

let workerResetListenerBound = false;

function ensureWorkerResetListener(): void {
  if (workerResetListenerBound || typeof window === "undefined") return;
  workerResetListenerBound = true;
  window.addEventListener(DIANJI_WORKER_RESET_EVENT, () => {
    resetDianjiOfflineWorker();
  });
}

async function getWasmWorker(): Promise<Worker> {
  if (typeof Worker === "undefined") {
    throw new Error("dianji.data.missing");
  }
  ensureWorkerResetListener();
  if (workerInstance) return workerInstance;
  if (!workerBootPromise) {
    workerBootPromise = (async () => {
      if (!isBundledDianjiClient()) {
        const cachedWorker = await createCachedDianjiWorker();
        if (cachedWorker) {
          workerInstance = attachWorkerHandlers(cachedWorker);
          return workerInstance;
        }
      }
      const dbRel = resolveOnlineDianjiDbRelPath();
      const dbBaseName = dbRel.split("/").pop() || "dianji.sqlite";
      const workerBaseUrl = resolveAppAssetUrl("dianji/dianji-worker.js");
      const workerUrl = dbBaseName !== "dianji.sqlite"
        ? `${workerBaseUrl}?db=${encodeURIComponent(dbBaseName)}`
        : workerBaseUrl;
      workerInstance = attachWorkerHandlers(new Worker(workerUrl));
      return workerInstance;
    })().catch((err) => {
      workerBootPromise = null;
      throw err;
    });
  }
  return workerBootPromise;
}

async function queryViaWasm<T>(action: string, payload: Record<string, unknown>): Promise<T> {
  let w: Worker;
  try {
    w = await getWasmWorker();
  } catch (e) {
    throw e instanceof Error ? e : new Error("dianji.data.missing");
  }
  return new Promise<T>((resolve, reject) => {
    const id = ++workerSeq;
    workerPending.set(id, {
      resolve: (value) => resolve(value as T),
      reject,
    });
    w.postMessage({ id, action, payload });
  });
}

function shouldFallbackToWasm(err: unknown): boolean {
  if (err instanceof DianjiServiceError) {
    // Domain errors (book not found, chapter not found, invalid input) must NOT silently fallback.
    if (err.code && err.code.startsWith("dianji.") && err.code !== "dianji.data.missing") {
      return false;
    }
    return err.status === 404 || err.status === 502 || err.status === 503 || err.status === 504;
  }
  return true;
}

let customTransportForTests:
  | ((action: string, payload: Record<string, unknown>) => Promise<unknown>)
  | null = null;

export function __setDianjiTransportForTests(
  fn: ((action: string, payload: Record<string, unknown>) => Promise<unknown>) | null,
): void {
  customTransportForTests = fn;
  cache.clear();
  bigCache.clear();
  activeBackendMode = "unknown";
}

async function dispatchDianji<T>(
  action: string,
  payload: Record<string, unknown> = {},
  signal?: AbortSignal,
): Promise<T> {
  if (customTransportForTests) {
    const res = await customTransportForTests(action, payload);
    if (res && typeof res === "object" && "err" in res && typeof (res as { err?: unknown }).err === "string") {
      throw new Error((res as { err: string }).err);
    }
    return res as T;
  }

  if (isTauri()) {
    activeBackendMode = "tauri";
    const res = await invokeDianjiRpc<unknown>(action, payload);
    if (res && typeof res === "object" && "err" in res && typeof (res as { err?: unknown }).err === "string") {
      throw new Error((res as { err: string }).err);
    }
    return res as T;
  }

  const browserOffline = typeof navigator !== "undefined" && navigator.onLine === false;
  const browserWasmDirect = usesDeviceBrowserCalculation();
  if (activeBackendMode === "wasm" || browserOffline || browserWasmDirect) {
    try {
      const wasmRes = await queryViaWasm<T>(action, payload);
      activeBackendMode = "wasm";
      return wasmRes;
    } catch (err) {
      if (!browserOffline) throw err;
      // Offline without full library downloaded yet: fall through to IndexedDB read cache in cached().
      throw err;
    }
  }

  try {
    const res = await invokeDianjiService<T>(action, payload, { signal });
    activeBackendMode = "service";
    return res;
  } catch (err) {
    if (signal?.aborted) throw err;
    if (!shouldFallbackToWasm(err)) {
      if (err instanceof DianjiServiceError && err.code) throw new Error(err.code);
      throw err;
    }
    // Pure Web / PWA fallback: run exact local SQLite + zlib queries inside persistent offline Worker.
    const wasmRes = await queryViaWasm<T>(action, payload);
    activeBackendMode = "wasm";
    return wasmRes;
  }
}

// 80-item LRU cache for immutable catalog/book/chapter/about responses,
// backed by silent IndexedDB read-cache persistence for offline continuation.
const CACHE_MAX = 80;
const cache = new Map<string, unknown>();

// Dedicated small LRU cache (max 8) for large `texts > 0` search responses (co-occurrence graph),
// isolated from `cache` so multi-hundred-KB payloads never evict chapter/book entries.
const BIG_CACHE_MAX = 8;
const bigCache = new Map<string, DianjiSearchResponse>();

async function dispatchSearchBig(
  payload: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<DianjiSearchResponse> {
  const key = `search:${JSON.stringify(payload)}`;
  if (bigCache.has(key)) {
    const existing = bigCache.get(key)!;
    bigCache.delete(key);
    bigCache.set(key, existing);
    return existing;
  }
  const res = await dispatchDianji<DianjiSearchResponse>("search", payload, signal);
  bigCache.set(key, res);
  while (bigCache.size > BIG_CACHE_MAX) {
    const oldest = bigCache.keys().next().value;
    if (oldest !== undefined) bigCache.delete(oldest);
  }
  return res;
}

async function cached<T>(action: "catalog" | "book" | "chapter" | "about", payload: Record<string, unknown> = {}): Promise<T> {
  const key = `${action}:${JSON.stringify(payload)}`;
  if (cache.has(key)) {
    const val = cache.get(key) as T;
    cache.delete(key);
    cache.set(key, val);
    return val;
  }
  try {
    const rawRes = await dispatchDianji<T>(action, payload);
    const res = action === "chapter" && rawRes && typeof rawRes === "object"
      ? normalizeDianjiChapterPayload(rawRes as object) as T
      : rawRes;
    cache.set(key, res);
    if (cache.size > CACHE_MAX) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    if (!customTransportForTests && !isBundledDianjiClient()) {
      const bookId = typeof payload.id === "string" ? payload.id : "";
      void putDianjiReadCache(key, action, bookId, res);
    }
    return res;
  } catch (err) {
    if (!customTransportForTests) {
      const rawPersisted = await getDianjiReadCache<T>(key);
      if (rawPersisted !== null) {
        const persisted = action === "chapter" && typeof rawPersisted === "object"
          ? normalizeDianjiChapterPayload(rawPersisted as object) as T
          : rawPersisted;
        cache.set(key, persisted);
        return persisted;
      }
    }
    throw err;
  }
}

export function __resetDianjiCacheForTests(): void {
  cache.clear();
  bigCache.clear();
  activeBackendMode = "unknown";
}

export const fetchDianjiCatalog = (): Promise<DianjiCatalogResponse> =>
  cached<DianjiCatalogResponse>("catalog", {});

export const fetchDianjiBook = (id: string): Promise<DianjiBookDetail> => {
  const cleanId = `${id || ""}`.trim();
  if (isCloudBookId(cleanId)) {
    return fetchCloudDianjiBook(stripCloudBookId(cleanId));
  }
  return cached<DianjiBookDetail>("book", { id: cleanId });
};

export const fetchDianjiChapter = (
  id: string,
  idx: number,
  layer: DianjiLayer = "reading",
): Promise<DianjiChapterResponse> => {
  const cleanId = `${id || ""}`.trim();
  if (isCloudBookId(cleanId)) {
    return fetchCloudDianjiChapter(stripCloudBookId(cleanId), idx);
  }
  return cached<DianjiChapterResponse>("chapter", { id: cleanId, idx, layer });
};

export const fetchDianjiAbout = (): Promise<DianjiAboutResponse> =>
  cached<DianjiAboutResponse>("about", {});

export async function searchDianji(
  opts: DianjiSearchOptions,
  signal?: AbortSignal,
): Promise<DianjiSearchResponse> {
  const text = `${opts.q || ""}`.trim();
  if (!text) {
    return {
      queries: [],
      totalHits: 0,
      bookHits: 0,
      books: [],
      hits: [],
      facets: { category: [], era: [], book: [] },
      titleHits: [],
      truncated: false,
      offset: 0,
      elapsedMs: 0,
    };
  }
  if (!opts.exact) {
    try {
      await ensureScriptConverter();
    } catch {
      // Fallback to raw query if converter chunk fails to load.
    }
  }
  const variantsOf = (word: string): string[] => {
    if (opts.exact) return [];
    try {
      const variants = scriptQueryVariants(word, { anyScript: true });
      return Array.isArray(variants) ? variants.filter(Boolean) : [];
    } catch {
      return [];
    }
  };
  const alts = variantsOf(text);
  const cleanList = (arr?: string[]) => (Array.isArray(arr) ? arr.filter(Boolean) : []);
  const alsoGroups = cleanList(opts.also)
    .map((w) => `${w}`.trim())
    .filter(Boolean)
    .map((w) => [w, ...variantsOf(w).filter((v) => v !== w)]);
  const wantTexts = typeof opts.texts === "number" && Number.isFinite(opts.texts) && opts.texts > 0
    ? Math.floor(opts.texts)
    : 0;
  const payload: Record<string, unknown> = {
    q: text,
    ...(alts.length ? { q_any: alts } : {}),
    ...(opts.category ? { category: opts.category } : {}),
    ...(opts.book ? { book: opts.book } : {}),
    ...(cleanList(opts.books).length ? { books: cleanList(opts.books) } : {}),
    ...(cleanList(opts.categories).length ? { categories: cleanList(opts.categories) } : {}),
    ...(cleanList(opts.eras).length ? { eras: cleanList(opts.eras) } : {}),
    ...(opts.sort ? { sort: opts.sort } : {}),
    ...(opts.bodyOnly ? { body_only: true } : {}),
    ...(opts.offset ? { offset: opts.offset } : {}),
    ...(alsoGroups.length ? { also: alsoGroups } : {}),
    ...(wantTexts > 0 ? { texts: wantTexts } : {}),
    limit: opts.limit || 60,
    per_book: opts.perBook || 5,
  };
  return wantTexts > 0
    ? dispatchSearchBig(payload, signal)
    : dispatchDianji<DianjiSearchResponse>("search", payload, signal);
}

// 40-page LRU cache for proxied Wikimedia Commons scan blobs.
const scanUrls = new Map<string, string>();
const SCAN_KEEP = 40;

export function wikimediaCommonsFileUrl(file: string): string {
  const clean = `${file || ""}`.replace(/^File:/i, "").trim();
  return `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(clean)}`;
}

export async function fetchDianjiScanPage(
  file: string,
  page: number,
  width = 1200,
  signal?: AbortSignal,
): Promise<string> {
  const key = `${file}#${page}@${width}`;
  if (scanUrls.has(key)) {
    const existing = scanUrls.get(key)!;
    scanUrls.delete(key);
    scanUrls.set(key, existing);
    return existing;
  }
  if (activeBackendMode === "wasm") {
    throw new Error("dianji.scan.offline");
  }
  const blob = await fetchDianjiScanBlob(file, page, width, { signal });
  const url = URL.createObjectURL(blob);
  scanUrls.set(key, url);
  while (scanUrls.size > SCAN_KEEP) {
    const oldest = scanUrls.keys().next().value;
    if (oldest !== undefined) {
      try {
        URL.revokeObjectURL(scanUrls.get(oldest)!);
      } catch {
        // Ignore already-revoked object URLs.
      }
      scanUrls.delete(oldest);
    }
  }
  return url;
}
