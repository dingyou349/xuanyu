import { resolveAppAssetUrl } from "../platform/appBaseUrl";
import type { DianjiReleaseAssets, DianjiReleaseFile } from "../platform/dianjiReleaseAssets";
import {
  DEFAULT_DIANJI_TOTAL_BYTES,
  DIANJI_OFFLINE_CACHE_NAME,
  FALLBACK_DB_ASSET_PATH,
  FALLBACK_RUNTIME_PATHS,
  FALLBACK_WORKER_ASSET_PATH,
  getBundledDianjiAssets,
  getDianjiAutoDownloadEnabled,
  hasCacheStorage,
  HEADER_XUANYU_SHA256,
  HEADER_XUANYU_SIZE,
  inspectStorageProtection,
  isBundledDianjiClient,
  isContentAddressedDbPath,
  isOnline,
  readOfflineMeta,
  requestDianjiPersistentStorage,
  resolveExpectedDbRelPath,
  setDianjiAutoDownloadEnabled,
  sha256Hex,
  verifyBytesIntegrity,
  writeOfflineMeta,
} from "./dianjiOfflineConfig";
import {
  clearReadCacheDb,
  DIANJI_OFFLINE_EVENT,
  emitOfflineChanged,
  getDianjiReadCache,
  inspectReadCacheSummary,
  putDianjiReadCache,
} from "./dianjiReadCache";

export {
  getDianjiAutoDownloadEnabled,
  getDianjiReadCache,
  putDianjiReadCache,
  requestDianjiPersistentStorage,
  setDianjiAutoDownloadEnabled,
};

export interface DianjiOfflineProgress {
  stage: "assets" | "database" | "verifying" | "finalizing";
  loadedBytes: number;
  totalBytes: number;
  percent: number;
}

export interface DianjiOfflineStatus {
  mode: "bundled" | "full" | "partial" | "none";
  fullLibraryReady: boolean;
  fullLibraryBytes: number;
  targetBytes: number;
  booksVersion: string | null;
  cachedAt: number | null;
  verifiedAt: number | null;
  cachedBookCount: number;
  cachedChapterCount: number;
  cachedBookIds: string[];
  cacheSupported: boolean;
  storagePersisted: boolean | null;
  autoDownloadEnabled: boolean;
  online: boolean;
}

export interface DianjiVerifyReport {
  validFiles: number;
  missingFiles: number;
  corruptedFiles: number;
  totalFiles: number;
  bytes: number;
}

interface ResolvedAssetSpec {
  booksVersion: string | null;
  db: { url: string; size?: number; sha256?: string };
  worker: { url: string; size?: number; sha256?: string };
  runtime: Array<{ url: string; size?: number; sha256?: string }>;
  totalBytes: number;
}

function resolveAssetUrl(relativePath: string): string {
  return resolveAppAssetUrl(relativePath);
}

function resolveAssetSpec(explicit?: DianjiReleaseAssets | null): ResolvedAssetSpec {
  const source = explicit ?? getBundledDianjiAssets();
  if (source) {
    return {
      booksVersion: source.booksVersion,
      db: source.db,
      worker: source.worker,
      runtime: source.runtime,
      totalBytes: source.totalBytes,
    };
  }
  return {
    booksVersion: null,
    db: { url: FALLBACK_DB_ASSET_PATH },
    worker: { url: FALLBACK_WORKER_ASSET_PATH },
    runtime: FALLBACK_RUNTIME_PATHS.map((url) => ({ url })),
    totalBytes: DEFAULT_DIANJI_TOTAL_BYTES,
  };
}

function contentTypeForRel(rel: string): string {
  if (rel.endsWith(".wasm")) return "application/wasm";
  if (rel.endsWith(".js") || rel.endsWith(".mjs")) return "application/javascript; charset=utf-8";
  return "application/octet-stream";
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

async function matchCachedDb(cache: Cache): Promise<{ url: string; relPath: string; response: Response } | null> {
  const meta = readOfflineMeta();
  const candidates = new Set<string>([
    resolveExpectedDbRelPath(meta),
    ...(getBundledDianjiAssets()?.db.url ? [getBundledDianjiAssets()!.db.url] : []),
    FALLBACK_DB_ASSET_PATH,
  ]);
  for (const rel of candidates) {
    const url = resolveAssetUrl(rel);
    const resp = await cache.match(url);
    if (resp) return { url, relPath: rel, response: resp };
  }
  return null;
}

async function isFullDianjiOfflineReady(): Promise<{ ready: boolean; dbBytes: number; dbRelPath: string | null }> {
  if (isBundledDianjiClient()) {
    return { ready: true, dbBytes: getBundledDianjiAssets()?.totalBytes ?? DEFAULT_DIANJI_TOTAL_BYTES, dbRelPath: null };
  }
  if (!hasCacheStorage()) return { ready: false, dbBytes: 0, dbRelPath: null };
  try {
    const cache = await caches.open(DIANJI_OFFLINE_CACHE_NAME);
    const dbHit = await matchCachedDb(cache);
    if (!dbHit) return { ready: false, dbBytes: 0, dbRelPath: null };
    const workerMatch = await cache.match(resolveAssetUrl(FALLBACK_WORKER_ASSET_PATH));
    if (!workerMatch) return { ready: false, dbBytes: 0, dbRelPath: null };
    const len = Number(dbHit.response.headers.get(HEADER_XUANYU_SIZE) || dbHit.response.headers.get("content-length") || 0);
    return { ready: true, dbBytes: len, dbRelPath: dbHit.relPath };
  } catch {
    return { ready: false, dbBytes: 0, dbRelPath: null };
  }
}

export async function getDianjiOfflineStatus(): Promise<DianjiOfflineStatus> {
  const online = isOnline();
  const cacheSupported = hasCacheStorage();
  const autoDownloadEnabled = getDianjiAutoDownloadEnabled();
  const bundled = getBundledDianjiAssets();
  const targetBytes = bundled?.totalBytes ?? DEFAULT_DIANJI_TOTAL_BYTES;

  if (isBundledDianjiClient()) {
    return {
      mode: "bundled",
      fullLibraryReady: true,
      fullLibraryBytes: targetBytes,
      targetBytes,
      booksVersion: bundled?.booksVersion ?? null,
      cachedAt: null,
      verifiedAt: null,
      cachedBookCount: 186,
      cachedChapterCount: 0,
      cachedBookIds: [],
      cacheSupported: true,
      storagePersisted: true,
      autoDownloadEnabled,
      online,
    };
  }

  const [readSummary, fullCheck, storageInfo] = await Promise.all([
    inspectReadCacheSummary(),
    isFullDianjiOfflineReady(),
    inspectStorageProtection(),
  ]);
  const meta = readOfflineMeta();
  const fullReady = fullCheck.ready;
  const fullBytes = fullReady ? (meta?.bytes || fullCheck.dbBytes || targetBytes) : 0;

  const mode: DianjiOfflineStatus["mode"] = fullReady
    ? "full"
    : readSummary.chapterCount > 0 || readSummary.bookIds.length > 0
      ? "partial"
      : "none";

  return {
    mode,
    fullLibraryReady: fullReady,
    fullLibraryBytes: fullBytes,
    targetBytes,
    booksVersion: fullReady ? (meta?.booksVersion ?? bundled?.booksVersion ?? null) : (bundled?.booksVersion ?? null),
    cachedAt: fullReady ? (meta?.cachedAt ?? null) : null,
    verifiedAt: fullReady ? (meta?.verifiedAt ?? null) : null,
    cachedBookCount: readSummary.bookIds.length,
    cachedChapterCount: readSummary.chapterCount,
    cachedBookIds: readSummary.bookIds,
    cacheSupported,
    storagePersisted: storageInfo.persisted,
    autoDownloadEnabled,
    online,
  };
}

function responseHasMatchingHeader(resp: Response, file: { size?: number; sha256?: string }): boolean {
  if (file.sha256) {
    const hdrSha = resp.headers.get(HEADER_XUANYU_SHA256);
    if (hdrSha !== file.sha256) return false;
  }
  if (typeof file.size === "number" && file.size > 0) {
    const hdrSize = Number(resp.headers.get(HEADER_XUANYU_SIZE) || resp.headers.get("content-length") || 0);
    if (hdrSize !== file.size) return false;
  }
  return true;
}

async function cleanupObsoleteCachedDbs(cache: Cache, activeDbUrl: string): Promise<void> {
  try {
    const keys = await cache.keys();
    for (const req of keys) {
      if (req.url === activeDbUrl) continue;
      if (/\/dianji\/(?:[a-f0-9]{24}-)?dianji\.sqlite(?:\?.*)?$/i.test(req.url)) {
        await cache.delete(req);
      }
    }
  } catch {
    // Best-effort cleanup of stale DB entries.
  }
}

export async function downloadFullDianjiOfflineLibrary(opts?: {
  signal?: AbortSignal;
  assets?: DianjiReleaseAssets | null;
  forceRefresh?: boolean;
  onProgress?: (progress: DianjiOfflineProgress) => void;
}): Promise<DianjiOfflineStatus> {
  if (isBundledDianjiClient()) return getDianjiOfflineStatus();
  if (!hasCacheStorage()) {
    throw new Error("当前浏览器环境不支持本机离线存储");
  }

  const spec = resolveAssetSpec(opts?.assets);
  const cache = await caches.open(DIANJI_OFFLINE_CACHE_NAME);
  const report = (p: DianjiOfflineProgress) => opts?.onProgress?.(p);
  const supportSpecs = [spec.worker, ...spec.runtime];
  const estimatedAll = spec.totalBytes || DEFAULT_DIANJI_TOTAL_BYTES;

  // 1. Download and verify compact runtime & worker scripts (~740 KB total)
  report({ stage: "assets", loadedBytes: 0, totalBytes: estimatedAll, percent: 2 });
  let supportBytes = 0;
  let actualWorkerSha = spec.worker.sha256;

  for (const item of supportSpecs) {
    const url = resolveAssetUrl(item.url);
    if (!opts?.forceRefresh) {
      const existing = await cache.match(url);
      if (existing && item.sha256 && responseHasMatchingHeader(existing, item)) {
        supportBytes += item.size ?? 0;
        continue;
      }
    }
    const resp = await fetch(url, { signal: opts?.signal, cache: "no-cache" });
    if (!resp.ok) {
      throw new Error("离线组件加载失败，请稍后重试");
    }
    const buf = await resp.arrayBuffer();
    const ok = await verifyBytesIntegrity(buf, item.size, item.sha256);
    if (!ok) {
      throw new Error("离线组件完整性校验未通过，请稍后重试");
    }
    const digest = item.sha256 ?? (await sha256Hex(buf)) ?? undefined;
    if (item.url === spec.worker.url && digest) actualWorkerSha = digest;
    supportBytes += buf.byteLength;
    const headers: Record<string, string> = {
      "Content-Type": contentTypeForRel(item.url),
      "Content-Length": String(buf.byteLength),
      [HEADER_XUANYU_SIZE]: String(buf.byteLength),
    };
    if (digest) headers[HEADER_XUANYU_SHA256] = digest;
    await cache.put(url, new Response(buf, { status: 200, headers }));
  }

  // 2. Download or reuse content-addressed 186-book library (~20.74 MB, gzip ~18 MB)
  const dbUrl = resolveAssetUrl(spec.db.url);
  let dbSize = spec.db.size ?? 0;
  let dbSha = spec.db.sha256;
  let reusedDb = false;

  if (!opts?.forceRefresh && spec.db.sha256) {
    const existingDb = await cache.match(dbUrl);
    if (existingDb && responseHasMatchingHeader(existingDb, spec.db)) {
      reusedDb = true;
      dbSize = spec.db.size ?? Number(existingDb.headers.get(HEADER_XUANYU_SIZE) || 0);
      report({
        stage: "finalizing",
        loadedBytes: supportBytes + dbSize,
        totalBytes: Math.max(estimatedAll, supportBytes + dbSize),
        percent: 96,
      });
    }
  }

  if (!reusedDb) {
    const dbFetchCache: RequestCache =
      !opts?.forceRefresh && isContentAddressedDbPath(spec.db.url) ? "default" : "no-cache";
    const dbResp = await fetch(dbUrl, { signal: opts?.signal, cache: dbFetchCache });
    if (!dbResp.ok) {
      throw new Error("典籍离线书库暂不可用，请稍后重试");
    }

    const headerTotal = Number(dbResp.headers.get("content-length") || 0);
    const estimatedTotal = spec.db.size ?? (headerTotal > 0 ? headerTotal : 21_750_000);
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
          const pct = Math.min(93, Math.max(4, Math.round((loadedBytes / estimatedTotal) * 89) + 4));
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
      stage: "verifying",
      loadedBytes,
      totalBytes: Math.max(estimatedTotal, loadedBytes),
      percent: 95,
    });

    const combined = new Uint8Array(loadedBytes);
    let offset = 0;
    for (const chunk of chunks) {
      combined.set(chunk, offset);
      offset += chunk.byteLength;
    }

    const valid = await verifyBytesIntegrity(combined, spec.db.size, spec.db.sha256);
    if (!valid) {
      throw new Error("典籍书库完整性校验未通过，请重试下载");
    }
    const actualSha = spec.db.sha256 ?? (await sha256Hex(combined)) ?? undefined;
    dbSha = actualSha;
    dbSize = combined.byteLength;

    report({
      stage: "finalizing",
      loadedBytes: dbSize,
      totalBytes: dbSize,
      percent: 98,
    });

    const dbHeaders: Record<string, string> = {
      "Content-Type": "application/octet-stream",
      "Content-Length": String(dbSize),
      [HEADER_XUANYU_SIZE]: String(dbSize),
    };
    if (actualSha) dbHeaders[HEADER_XUANYU_SHA256] = actualSha;

    await cache.put(dbUrl, new Response(combined, { status: 200, headers: dbHeaders }));
  }

  // 3. Clean up superseded hashed sqlite copies and request browser persistent storage
  await cleanupObsoleteCachedDbs(cache, dbUrl);
  void requestDianjiPersistentStorage();

  const now = Date.now();
  const totalStored = supportBytes + dbSize;
  writeOfflineMeta({
    cachedAt: now,
    verifiedAt: now,
    bytes: totalStored,
    booksVersion: spec.booksVersion ?? (dbSha ? dbSha.slice(0, 16) : undefined),
    dbUrl: spec.db.url,
    dbSha256: dbSha,
    workerSha256: actualWorkerSha,
  });

  report({ stage: "finalizing", loadedBytes: totalStored, totalBytes: totalStored, percent: 100 });
  emitOfflineChanged();
  return getDianjiOfflineStatus();
}

export async function verifyDianjiOfflineIntegrity(
  explicitAssets?: DianjiReleaseAssets | null,
): Promise<DianjiVerifyReport> {
  const spec = resolveAssetSpec(explicitAssets);
  const allFiles: Array<{ url: string; size?: number; sha256?: string }> = [
    spec.db,
    spec.worker,
    ...spec.runtime,
  ];
  if (isBundledDianjiClient()) {
    return {
      validFiles: allFiles.length,
      missingFiles: 0,
      corruptedFiles: 0,
      totalFiles: allFiles.length,
      bytes: spec.totalBytes,
    };
  }
  if (!hasCacheStorage()) {
    return { validFiles: 0, missingFiles: allFiles.length, corruptedFiles: 0, totalFiles: allFiles.length, bytes: 0 };
  }

  const cache = await caches.open(DIANJI_OFFLINE_CACHE_NAME);
  let validFiles = 0;
  let missingFiles = 0;
  let corruptedFiles = 0;
  let bytes = 0;

  for (const item of allFiles) {
    const url = resolveAssetUrl(item.url);
    const hit = await cache.match(url);
    if (!hit) {
      missingFiles += 1;
      continue;
    }
    try {
      const buf = await hit.arrayBuffer();
      const ok = await verifyBytesIntegrity(buf, item.size, item.sha256);
      if (ok) {
        validFiles += 1;
        bytes += buf.byteLength;
      } else {
        corruptedFiles += 1;
        await cache.delete(url);
      }
    } catch {
      corruptedFiles += 1;
      await cache.delete(url).catch(() => {});
    }
  }

  const meta = readOfflineMeta();
  if (corruptedFiles === 0 && missingFiles === 0 && meta) {
    writeOfflineMeta({ ...meta, verifiedAt: Date.now(), bytes: bytes || meta.bytes });
  } else if (corruptedFiles > 0) {
    writeOfflineMeta(null);
  }
  emitOfflineChanged();
  return { validFiles, missingFiles, corruptedFiles, totalFiles: allFiles.length, bytes };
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

export function isDianjiCacheOutdated(remote: DianjiReleaseAssets): boolean {
  const meta = readOfflineMeta();
  if (!meta) return true;
  if (meta.dbSha256 && meta.dbSha256 !== remote.db.sha256) return true;
  if (meta.dbUrl && meta.dbUrl !== remote.db.url) return true;
  if (meta.workerSha256 && meta.workerSha256 !== remote.worker.sha256) return true;
  if (!meta.dbSha256) return true;
  return false;
}

export function resolveOnlineDianjiDbRelPath(): string {
  return getBundledDianjiAssets()?.db.url ?? FALLBACK_DB_ASSET_PATH;
}

/**
 * Spawns the Dianji offline Worker directly from Cache Storage blobs when cached,
 * guaranteeing 100% zero-network boot even without an active Service Worker.
 */
export async function createCachedDianjiWorker(): Promise<Worker | null> {
  if (typeof Worker === "undefined" || !hasCacheStorage()) return null;
  try {
    const cache = await caches.open(DIANJI_OFFLINE_CACHE_NAME);
    const workerUrl = resolveAssetUrl(FALLBACK_WORKER_ASSET_PATH);
    const sqlJsUrl = resolveAssetUrl(FALLBACK_RUNTIME_PATHS[0]);
    const sqlWasmUrl = resolveAssetUrl(FALLBACK_RUNTIME_PATHS[1]);
    const fflateUrl = resolveAssetUrl(FALLBACK_RUNTIME_PATHS[2]);
    const dbHit = await matchCachedDb(cache);
    if (!dbHit) return null;

    const [workerResp, sqlJsResp, fflateResp] = await Promise.all([
      cache.match(workerUrl),
      cache.match(sqlJsUrl),
      cache.match(fflateUrl),
    ]);
    if (!workerResp || !sqlJsResp || !fflateResp) return null;

    let [workerCode, sqlJsCode, fflateCode] = await Promise.all([
      workerResp.text(),
      sqlJsResp.text(),
      fflateResp.text(),
    ]);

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
        dbUrl: dbHit.url,
        sqlWasmUrl,
      })};`,
      sqlJsCode,
      fflateCode,
      workerCode,
    ].join("\n;\n");

    const blob = new Blob([bootstrap], { type: "application/javascript" });
    const blobUrl = URL.createObjectURL(blob);
    const worker = new Worker(blobUrl);
    window.setTimeout(() => {
      try { URL.revokeObjectURL(blobUrl); } catch { /* ignore */ }
    }, 8000);
    return worker;
  } catch {
    return null;
  }
}

export type { DianjiReleaseAssets, DianjiReleaseFile };
