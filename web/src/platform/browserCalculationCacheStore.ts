import { canApplyBinaryDelta, sha256Hex } from "./binaryDelta";
import {
  calculationCacheName,
  type BrowserAsset,
  type BrowserAssetDelta,
  type BrowserAssetGroup,
  type BrowserCalculationAssets,
  type HistoricalAsset,
} from "./browserCalculationAssets";

export type Bytes = Uint8Array<ArrayBuffer>;

export const HEADER_SHA256 = "X-Xuanyu-Sha256";
export const HEADER_CACHED_AT = "X-Xuanyu-Cached-At";
export const PERSIST_WARNING_MESSAGE = "部分计算资源未能写入浏览器持久化缓存，本次计算仍可继续，下次打开时可能需要重新下载。";

const persistedStorageObjects = new WeakSet<object>();

export interface BrowserAssetProgress {
  received: number;
  total: number;
}

export interface BrowserAssetDownloadPlan {
  bytes: number;
  files: string[];
  mode?: "full" | "delta";
  fullBytes?: number;
  savedBytes?: number;
}

export class BrowserDownloadDeferredError extends Error {
  constructor() {
    super("已暂缓下载计算资源。可在「设置 → 本地计算资源」中下载后重试。");
    this.name = "BrowserDownloadDeferredError";
  }
}

export interface BrowserCacheGroup {
  cachedBytes: number;
  totalBytes: number;
  cachedFiles: number;
  totalFiles: number;
}

export type BrowserCachedFileState =
  | "cached"
  | "missing"
  | "size-mismatch"
  | "legacy-available"
  | "corrupted";

export interface BrowserCachedFileStatus {
  url: string;
  name: string;
  group: BrowserAssetGroup;
  size: number;
  sha256: string;
  state: BrowserCachedFileState;
}

export interface BrowserAvailableDeltaSummary {
  fromSha256: string;
  patchBytes: number;
  fullBytes: number;
  savedBytes: number;
}

export interface BrowserCalculationCacheSummary {
  available: boolean;
  core: BrowserCacheGroup;
  history: BrowserCacheGroup;
  obsoleteBytes: number;
  obsoleteFiles: number;
  engineVersion?: string;
  wasmSha256?: string;
  storagePersisted?: boolean | null;
  storageEstimate?: { usage: number; quota: number };
  files?: BrowserCachedFileStatus[];
  availableDelta?: BrowserAvailableDeltaSummary;
}

export interface BrowserCacheVerificationReport {
  available: boolean;
  checkedFiles: number;
  validFiles: number;
  missingFiles: number;
  corruptedFiles: number;
  wasmValid: boolean | null;
  checkedAt: number;
  files: BrowserCachedFileStatus[];
}

export interface BrowserEngineUpdatePlan {
  kind: "up-to-date" | "ui-only" | "engine-update";
  remoteVersion: string;
  remoteEngineVersion?: string;
  changedFiles: string[];
  reusedFiles: number;
  reusedBytes: number;
  downloadBytes: number;
  fullBytes: number;
  usesDelta: boolean;
  alreadyPrepared: boolean;
  remoteAssets?: BrowserCalculationAssets;
}

export interface LoadOptions {
  authorizeDownload: "user-requested" | ((plan: BrowserAssetDownloadPlan) => boolean | Promise<boolean>);
  signal?: AbortSignal;
  progress?: (progress: BrowserAssetProgress) => void;
  onAsset?: (asset: BrowserAsset, bytes: Bytes) => void;
  skipUrls?: ReadonlySet<string>;
  onPersistWarning?: (message: string) => void;
}

export interface CacheScope {
  assetCache?: Cache;
  previousShells: Cache[];
}

export interface MatchedWasmDelta {
  delta: BrowserAssetDelta;
  baseKey: string;
  baseBytes?: Bytes;
}

export function assetKey(root: string, asset: BrowserAsset): string {
  if (!/^[a-f0-9]{64}$/.test(asset.sha256)
      || !/^engine\/[a-f0-9]{24}-[a-zA-Z0-9_.-]+$/.test(asset.url)
      || !asset.url.startsWith(`engine/${asset.sha256.slice(0, 24)}-`)
      || !Number.isSafeInteger(asset.size) || asset.size <= 0) {
    throw new Error("计算资源清单无效");
  }
  return new URL(asset.url, root).href;
}

export function assetDisplayName(asset: BrowserAsset & { name?: string }, isWasm: boolean): string {
  if (isWasm) return "核心计算引擎";
  if (typeof asset.name === "string" && asset.name) return asset.name;
  const slash = asset.url.lastIndexOf("/");
  const file = slash >= 0 ? asset.url.slice(slash + 1) : asset.url;
  const dash = file.indexOf("-");
  return dash === 24 ? file.slice(25) : file;
}

export function ensureActive(signal?: AbortSignal) {
  if (signal?.aborted) throw signal.reason ?? new DOMException("下载已暂停", "AbortError");
}

export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException
    ? error.name === "AbortError"
    : Boolean(error && typeof error === "object" && (error as { name?: string }).name === "AbortError");
}

export function withLock<T>(
  name: string,
  mode: LockMode,
  callback: () => Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  ensureActive(signal);
  const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
  return locks ? locks.request(name, { mode, signal }, callback) : callback();
}

export async function openScope(root: string): Promise<CacheScope> {
  if (typeof caches === "undefined") return { previousShells: [] };
  try {
    const prefix = "xuanyu-shell-" + encodeURIComponent(new URL(root).pathname) + "-";
    const keys = await caches.keys();
    return {
      assetCache: await caches.open(calculationCacheName(root)),
      previousShells: await Promise.all(keys.filter(name => name.slice(0, name.lastIndexOf("-") + 1) === prefix)
        .map(name => caches.open(name))),
    };
  } catch {
    return { previousShells: [] };
  }
}

export async function match(scope: CacheScope, key: string): Promise<{ response: Response; shared: boolean } | undefined> {
  const current = await scope.assetCache?.match(key).catch(() => undefined);
  if (current) return { response: current, shared: true };
  for (const cache of scope.previousShells) {
    const response = await cache.match(key).catch(() => undefined);
    if (response) return { response, shared: false };
  }
  return undefined;
}

export async function verified(asset: BrowserAsset, bytes: Bytes): Promise<boolean> {
  if (bytes.byteLength !== asset.size) return false;
  return await sha256Hex(bytes) === asset.sha256;
}

export function validateWasmIfSupported(bytes: Bytes): boolean {
  const isWasmBinary = bytes.byteLength >= 4
    && bytes[0] === 0x00 && bytes[1] === 0x61 && bytes[2] === 0x73 && bytes[3] === 0x6d;
  if (!isWasmBinary) return true;
  if (typeof WebAssembly?.validate === "function") {
    try {
      return WebAssembly.validate(bytes);
    } catch {
      return false;
    }
  }
  return true;
}

export function hasValidHeaderMetadata(response: Response, asset: BrowserAsset): boolean {
  const rawLength = response.headers.get("Content-Length");
  if (rawLength !== null) {
    const length = Number(rawLength);
    if (!Number.isFinite(length) || length <= 0 || length !== asset.size) {
      return false;
    }
  }
  const headerSha = response.headers.get(HEADER_SHA256);
  if (headerSha !== null && headerSha !== asset.sha256) {
    return false;
  }
  return true;
}

export async function requestPersistentEngineStorage(): Promise<boolean> {
  try {
    const storage = typeof navigator !== "undefined" ? navigator.storage : undefined;
    if (!storage) return false;
    if (typeof storage.persisted === "function" && await storage.persisted()) {
      return true;
    }
    if (typeof storage.persist === "function") {
      return await storage.persist();
    }
  } catch {
    // Browser denied or environment lacks storage persistence API.
  }
  return false;
}

function requestPersistentStorageOnce(): void {
  const storage = typeof navigator !== "undefined" ? navigator.storage : undefined;
  if (!storage || persistedStorageObjects.has(storage)) return;
  persistedStorageObjects.add(storage);
  void requestPersistentEngineStorage();
}

export async function persist(scope: CacheScope, key: string, asset: BrowserAsset, bytes: Bytes): Promise<boolean> {
  if (!scope.assetCache) return false;
  try {
    await scope.assetCache.put(key, new Response(bytes, {
      headers: {
        "Content-Length": String(bytes.byteLength),
        [HEADER_SHA256]: asset.sha256,
        [HEADER_CACHED_AT]: String(Date.now()),
      },
    }));
    requestPersistentStorageOnce();
    return true;
  } catch {
    return false;
  }
}

export async function networkBytes(
  key: string,
  asset: BrowserAsset,
  onBytes: (bytes: number) => void,
  signal?: AbortSignal,
): Promise<Bytes> {
  // Older app shells owned these URLs. The fixed query bypasses that worker
  // so it can't buffer the response before the progress bar sees any bytes.
  const url = new URL(key);
  url.searchParams.set("asset", "1");
  const response = await fetch(url.href, { credentials: "omit", redirect: "error", referrerPolicy: "no-referrer", signal });
  if (!response.ok) throw new Error("计算资源下载失败，请检查网络后重试。");
  const reader = response.body?.getReader();
  if (!reader) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    onBytes(bytes.byteLength);
    return bytes;
  }
  const bytes = new Uint8Array(asset.size);
  let received = 0;
  let finished = false;
  try {
    while (true) {
      ensureActive(signal);
      const next = await reader.read();
      if (next.done) {
        finished = true;
        break;
      }
      if (received + next.value.byteLength > bytes.byteLength) throw new Error("计算资源大小校验失败。");
      bytes.set(next.value, received);
      received += next.value.byteLength;
      onBytes(received);
    }
  } finally {
    if (!finished) await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
  if (received !== bytes.byteLength) throw new Error("计算资源下载不完整，请继续下载。");
  return bytes;
}

export async function legacyBundleBytes(
  bundle: HistoricalAsset,
  legacy: HistoricalAsset,
  blob: Blob,
): Promise<Bytes | undefined> {
  if (blob.size !== legacy.size) return undefined;
  const sourceFiles = new Map(legacy.files.map(file => [file.name, file]));
  const slices = [];
  for (const wanted of bundle.files) {
    const file = sourceFiles.get(wanted.name);
    if (!file || file.size !== wanted.size) return undefined;
    slices.push(blob.slice(file.offset, file.offset + file.size));
  }
  const bytes = new Uint8Array(await new Blob(slices).arrayBuffer());
  return await verified(bundle, bytes) ? bytes : undefined;
}

async function listCachedWasmEntries(root: string, scope: CacheScope): Promise<Array<{ url: string; prefix: string; cache: Cache; shared: boolean }>> {
  const home = new URL("engine/", root).href;
  const pattern = /^([a-f0-9]{24})-xuanyu\.wasm$/;
  const results: Array<{ url: string; prefix: string; cache: Cache; shared: boolean }> = [];
  const seen = new Set<string>();
  const scan = async (cache: Cache | undefined, shared: boolean) => {
    if (!cache) return;
    const keys = await cache.keys().catch(() => []);
    for (const req of keys) {
      if (!req.url.startsWith(home)) continue;
      const matchName = pattern.exec(req.url.slice(home.length));
      if (!matchName || seen.has(req.url)) continue;
      seen.add(req.url);
      results.push({ url: req.url, prefix: matchName[1]!, cache, shared });
    }
  };
  await scan(scope.assetCache, true);
  for (const shellCache of scope.previousShells) {
    await scan(shellCache, false);
  }
  return results;
}

export async function findMatchingWasmDelta(
  root: string,
  scope: CacheScope,
  wasmAsset: BrowserCalculationAssets["wasm"],
  readBytes: boolean,
): Promise<MatchedWasmDelta | undefined> {
  const deltas = wasmAsset.deltas;
  if (!deltas?.length || !canApplyBinaryDelta()) return undefined;
  const cachedWasms = await listCachedWasmEntries(root, scope);
  if (!cachedWasms.length) return undefined;

  const sortedDeltas = [...deltas].sort((a, b) => a.size - b.size);
  for (const delta of sortedDeltas) {
    if (!/^[a-f0-9]{64}$/.test(delta.fromSha256) || !Number.isSafeInteger(delta.fromSize) || delta.fromSize <= 0) {
      continue;
    }
    const targetPrefix = delta.fromSha256.slice(0, 24);
    for (const entry of cachedWasms) {
      if (entry.prefix !== targetPrefix) continue;
      const response = await entry.cache.match(entry.url).catch(() => undefined);
      if (!response) continue;
      const rawLength = response.headers.get("Content-Length");
      if (rawLength !== null && Number(rawLength) !== delta.fromSize) continue;
      const headerSha = response.headers.get(HEADER_SHA256);
      if (headerSha !== null && headerSha !== delta.fromSha256) continue;
      if (!readBytes) {
        return { delta, baseKey: entry.url };
      }
      const buffer = await response.arrayBuffer().catch(() => undefined);
      if (!buffer) continue;
      const baseBytes = new Uint8Array(buffer);
      if (baseBytes.byteLength !== delta.fromSize) continue;
      if (await sha256Hex(baseBytes) !== delta.fromSha256) continue;
      return { delta, baseKey: entry.url, baseBytes };
    }
  }
  return undefined;
}

export async function pruneExcessObsoleteWasm(root: string, scope: CacheScope, activeWasmKey: string): Promise<void> {
  if (!scope.assetCache) return;
  const home = new URL("engine/", root).href;
  const pattern = /^[a-f0-9]{24}-xuanyu\.wasm$/;
  const keys = await scope.assetCache.keys().catch(() => []);
  const obsoleteWasms: Array<{ url: string; cachedAt: number }> = [];
  for (const req of keys) {
    if (req.url === activeWasmKey || !req.url.startsWith(home)) continue;
    if (!pattern.test(req.url.slice(home.length))) continue;
    const resp = await scope.assetCache.match(req).catch(() => undefined);
    const cachedAt = Number(resp?.headers.get(HEADER_CACHED_AT) ?? 0);
    obsoleteWasms.push({ url: req.url, cachedAt: Number.isFinite(cachedAt) ? cachedAt : 0 });
  }
  if (obsoleteWasms.length <= 1) return;
  obsoleteWasms.sort((a, b) => b.cachedAt - a.cachedAt);
  await Promise.all(obsoleteWasms.slice(1).map(item => scope.assetCache!.delete(item.url).catch(() => false)));
}
