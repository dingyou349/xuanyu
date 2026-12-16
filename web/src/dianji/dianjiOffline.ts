import { isTauri } from "../platform/tauriBridge";
import {
  clearReadCacheDb,
  DIANJI_OFFLINE_EVENT,
  emitOfflineChanged,
  getDianjiReadCache,
  inspectReadCacheSummary,
  putDianjiReadCache,
} from "./dianjiReadCache";

export { getDianjiReadCache, putDianjiReadCache };

const DIANJI_OFFLINE_CACHE_NAME = "xuanyu-dianji-offline-v1";
const DIANJI_OFFLINE_META_KEY = "xuanyu.dianji.offline.meta.v1";

const SUPPORT_ASSET_PATHS = [
  "dianji/dianji-worker.js",
  "astrodata/vendor/sql-wasm.js",
  "astrodata/vendor/sql-wasm.wasm",
  "astrodata/vendor/fflate.min.js",
] as const;

const DB_ASSET_PATH = "dianji/dianji.sqlite";

export interface DianjiOfflineProgress {
  stage: "assets" | "database" | "finalizing";
  loadedBytes: number;
  totalBytes: number;
  percent: number;
}

export interface DianjiOfflineStatus {
  mode: "bundled" | "full" | "partial" | "none";
  fullLibraryReady: boolean;
  fullLibraryBytes: number;
  cachedAt: number | null;
  cachedBookCount: number;
  cachedChapterCount: number;
  cachedBookIds: string[];
  cacheSupported: boolean;
  online: boolean;
}

interface OfflineMetaRecord {
  cachedAt: number;
  bytes: number;
}

function resolveAssetUrl(relativePath: string): string {
  if (typeof window === "undefined") return `/${relativePath}`;
  return new URL(relativePath, document.baseURI || window.location.href).href;
}

function isOnline(): boolean {
  if (typeof navigator === "undefined") return true;
  return navigator.onLine !== false;
}

function hasCacheStorage(): boolean {
  return typeof caches !== "undefined" && typeof caches.open === "function";
}

export function subscribeDianjiOffline(fn: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(DIANJI_OFFLINE_EVENT, fn);
  window.addEventListener("online", fn);
  window.addEventListener("offline", fn);
  return () => {
    window.removeEventListener(DIANJI_OFFLINE_EVENT, fn);
    window.removeEventListener("online", fn);
    window.removeEventListener("offline", fn);
  };
}

export function formatOfflineBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${Math.round(bytes)} B`;
}

function readOfflineMeta(): OfflineMetaRecord | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    const raw = window.localStorage.getItem(DIANJI_OFFLINE_META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OfflineMetaRecord>;
    if (typeof parsed.cachedAt === "number" && typeof parsed.bytes === "number") {
      return { cachedAt: parsed.cachedAt, bytes: parsed.bytes };
    }
    return null;
  } catch {
    return null;
  }
}

function writeOfflineMeta(meta: OfflineMetaRecord | null): void {
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    if (!meta) {
      window.localStorage.removeItem(DIANJI_OFFLINE_META_KEY);
    } else {
      window.localStorage.setItem(DIANJI_OFFLINE_META_KEY, JSON.stringify(meta));
    }
  } catch {
    // Ignore storage quota errors.
  }
}

// ── Full 186-Book Library Cache Storage Manager ──

async function isFullDianjiOfflineReady(): Promise<boolean> {
  if (isTauri()) return true;
  if (!hasCacheStorage()) return false;
  try {
    const cache = await caches.open(DIANJI_OFFLINE_CACHE_NAME);
    const dbMatch = await cache.match(resolveAssetUrl(DB_ASSET_PATH));
    if (!dbMatch) return false;
    const workerMatch = await cache.match(resolveAssetUrl(SUPPORT_ASSET_PATHS[0]));
    return Boolean(workerMatch);
  } catch {
    return false;
  }
}

export async function getDianjiOfflineStatus(): Promise<DianjiOfflineStatus> {
  const online = isOnline();
  const cacheSupported = hasCacheStorage();
  if (isTauri()) {
    return {
      mode: "bundled",
      fullLibraryReady: true,
      fullLibraryBytes: 21_750_000,
      cachedAt: null,
      cachedBookCount: 186,
      cachedChapterCount: 0,
      cachedBookIds: [],
      cacheSupported: true,
      online,
    };
  }

  const [readSummary, fullReady] = await Promise.all([
    inspectReadCacheSummary(),
    isFullDianjiOfflineReady(),
  ]);
  const meta = readOfflineMeta();
  let fullBytes = meta?.bytes ?? 0;

  if (fullReady && fullBytes <= 0 && cacheSupported) {
    try {
      const cache = await caches.open(DIANJI_OFFLINE_CACHE_NAME);
      const dbResp = await cache.match(resolveAssetUrl(DB_ASSET_PATH));
      const len = Number(dbResp?.headers.get("content-length") || 0);
      if (len > 0) fullBytes = len;
    } catch {
      // Ignore header inspection errors.
    }
  }

  const mode: DianjiOfflineStatus["mode"] = fullReady
    ? "full"
    : readSummary.chapterCount > 0 || readSummary.bookIds.length > 0
      ? "partial"
      : "none";

  return {
    mode,
    fullLibraryReady: fullReady,
    fullLibraryBytes: fullReady ? fullBytes || 21_750_000 : 0,
    cachedAt: fullReady ? (meta?.cachedAt ?? null) : null,
    cachedBookCount: readSummary.bookIds.length,
    cachedChapterCount: readSummary.chapterCount,
    cachedBookIds: readSummary.bookIds,
    cacheSupported,
    online,
  };
}

export async function downloadFullDianjiOfflineLibrary(opts?: {
  signal?: AbortSignal;
  onProgress?: (progress: DianjiOfflineProgress) => void;
}): Promise<DianjiOfflineStatus> {
  if (isTauri()) return getDianjiOfflineStatus();
  if (!hasCacheStorage()) {
    throw new Error("当前浏览器环境不支持本地离线存储");
  }

  const cache = await caches.open(DIANJI_OFFLINE_CACHE_NAME);
  const report = (p: DianjiOfflineProgress) => opts?.onProgress?.(p);

  // 1. Cache compact offline runtime assets first (~740 KB total)
  report({ stage: "assets", loadedBytes: 0, totalBytes: 22_500_000, percent: 2 });
  let supportBytes = 0;
  for (const rel of SUPPORT_ASSET_PATHS) {
    const url = resolveAssetUrl(rel);
    const resp = await fetch(url, { signal: opts?.signal, cache: "no-cache" });
    if (!resp.ok) {
      throw new Error("离线资源加载失败，请稍后重试");
    }
    const buf = await resp.arrayBuffer();
    supportBytes += buf.byteLength;
    const contentType = rel.endsWith(".wasm")
      ? "application/wasm"
      : "application/javascript; charset=utf-8";
    await cache.put(
      url,
      new Response(buf, {
        status: 200,
        headers: {
          "Content-Type": contentType,
          "Content-Length": String(buf.byteLength),
        },
      }),
    );
  }

  // 2. Stream full 186-book library (~20.74 MB) with real byte progress
  const dbUrl = resolveAssetUrl(DB_ASSET_PATH);
  const dbResp = await fetch(dbUrl, { signal: opts?.signal, cache: "no-cache" });
  if (!dbResp.ok) {
    throw new Error("典籍离线包暂不可用，请稍后重试");
  }

  const headerTotal = Number(dbResp.headers.get("content-length") || 0);
  const estimatedTotal = headerTotal > 0 ? headerTotal : 21_750_000;
  let loadedBytes = 0;
  const chunks: Uint8Array<ArrayBuffer>[] = [];

  if (dbResp.body && typeof dbResp.body.getReader === "function") {
    const reader = dbResp.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value && value.byteLength > 0) {
        const copy = new Uint8Array(value.byteLength);
        copy.set(value);
        chunks.push(copy);
        loadedBytes += value.byteLength;
        const pct = Math.min(97, Math.max(4, Math.round((loadedBytes / estimatedTotal) * 95) + 2));
        report({
          stage: "database",
          loadedBytes,
          totalBytes: Math.max(estimatedTotal, loadedBytes),
          percent: pct,
        });
      }
    }
  } else {
    const buf = await dbResp.arrayBuffer();
    chunks.push(new Uint8Array(buf));
    loadedBytes = buf.byteLength;
  }

  report({
    stage: "finalizing",
    loadedBytes,
    totalBytes: loadedBytes,
    percent: 98,
  });

  const blob = new Blob(chunks, { type: "application/octet-stream" });
  await cache.put(
    dbUrl,
    new Response(blob, {
      status: 200,
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Length": String(blob.size),
      },
    }),
  );

  const totalStored = supportBytes + blob.size;
  writeOfflineMeta({ cachedAt: Date.now(), bytes: totalStored });
  report({ stage: "finalizing", loadedBytes: totalStored, totalBytes: totalStored, percent: 100 });
  emitOfflineChanged();
  return getDianjiOfflineStatus();
}

export async function clearDianjiOfflineLibrary(includeReadCache = false): Promise<DianjiOfflineStatus> {
  if (hasCacheStorage()) {
    await caches.delete(DIANJI_OFFLINE_CACHE_NAME);
  }
  writeOfflineMeta(null);
  if (includeReadCache) {
    await clearReadCacheDb();
  }
  emitOfflineChanged();
  return getDianjiOfflineStatus();
}

/**
 * Spawns the Dianji offline Worker directly from Cache Storage blobs when cached,
 * guaranteeing 100% zero-network boot even without an active Service Worker.
 */
export async function createCachedDianjiWorker(): Promise<Worker | null> {
  if (typeof Worker === "undefined" || !hasCacheStorage()) return null;
  try {
    const cache = await caches.open(DIANJI_OFFLINE_CACHE_NAME);
    const workerUrl = resolveAssetUrl(SUPPORT_ASSET_PATHS[0]);
    const sqlJsUrl = resolveAssetUrl(SUPPORT_ASSET_PATHS[1]);
    const sqlWasmUrl = resolveAssetUrl(SUPPORT_ASSET_PATHS[2]);
    const fflateUrl = resolveAssetUrl(SUPPORT_ASSET_PATHS[3]);
    const dbUrl = resolveAssetUrl(DB_ASSET_PATH);

    const [workerResp, sqlJsResp, fflateResp, dbResp] = await Promise.all([
      cache.match(workerUrl),
      cache.match(sqlJsUrl),
      cache.match(fflateUrl),
      cache.match(dbUrl),
    ]);
    if (!workerResp || !sqlJsResp || !fflateResp || !dbResp) return null;

    let [workerCode, sqlJsCode, fflateCode] = await Promise.all([
      workerResp.text(),
      sqlJsResp.text(),
      fflateResp.text(),
    ]);

    // Auto-heal previously cached worker scripts that predate the meta/baseTexts parity fixes
    if (isOnline() && !workerCode.includes("function baseTexts(")) {
      try {
        const fresh = await fetch(workerUrl, { cache: "no-cache" });
        if (fresh.ok) {
          const freshClone = fresh.clone();
          workerCode = await fresh.text();
          await cache.put(workerUrl, freshClone);
        }
      } catch {
        // Keep cached copy if offline refresh fails
      }
    }

    const bootstrap = [
      `self.__DIANJI_OFFLINE_CONFIG__ = ${JSON.stringify({
        cacheName: DIANJI_OFFLINE_CACHE_NAME,
        dbUrl,
        sqlWasmUrl,
      })};`,
      sqlJsCode,
      fflateCode,
      workerCode,
    ].join("\n;\n");

    const blob = new Blob([bootstrap], { type: "application/javascript" });
    const blobUrl = URL.createObjectURL(blob);
    const worker = new Worker(blobUrl);
    // Revoke after startup tick so memory is reclaimed cleanly
    window.setTimeout(() => {
      try { URL.revokeObjectURL(blobUrl); } catch { /* ignore */ }
    }, 8000);
    return worker;
  } catch {
    return null;
  }
}
