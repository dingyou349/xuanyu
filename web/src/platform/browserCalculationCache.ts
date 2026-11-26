import {
  assetsForGroup,
  calculationCacheName,
  type BrowserAsset,
  type BrowserAssetGroup,
  type BrowserCalculationAssets,
  type HistoricalAsset,
} from "./browserCalculationAssets";

type Bytes = Uint8Array<ArrayBuffer>;

export interface BrowserAssetProgress {
  received: number;
  total: number;
}

export interface BrowserAssetDownloadPlan {
  bytes: number;
  files: string[];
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

export interface BrowserCalculationCacheSummary {
  available: boolean;
  core: BrowserCacheGroup;
  history: BrowserCacheGroup;
  obsoleteBytes: number;
  obsoleteFiles: number;
}

interface LoadOptions {
  authorizeDownload: "user-requested" | ((plan: BrowserAssetDownloadPlan) => boolean | Promise<boolean>);
  signal?: AbortSignal;
  progress?: (progress: BrowserAssetProgress) => void;
  onAsset?: (asset: BrowserAsset, bytes: Bytes) => void;
}

interface CacheScope {
  assetCache?: Cache;
  previousShells: Cache[];
}

function assetKey(root: string, asset: BrowserAsset): string {
  if (!/^[a-f0-9]{64}$/.test(asset.sha256)
      || !/^engine\/[a-f0-9]{24}-[a-zA-Z0-9_.-]+$/.test(asset.url)
      || !asset.url.startsWith(`engine/${asset.sha256.slice(0, 24)}-`)
      || !Number.isSafeInteger(asset.size) || asset.size <= 0) {
    throw new Error("计算资源清单无效");
  }
  return new URL(asset.url, root).href;
}

function ensureActive(signal?: AbortSignal) {
  if (signal?.aborted) throw signal.reason ?? new DOMException("下载已暂停", "AbortError");
}

function withLock<T>(
  name: string,
  mode: LockMode,
  callback: () => Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  ensureActive(signal);
  const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
  return locks ? locks.request(name, { mode, signal }, callback) : callback();
}

async function openScope(root: string): Promise<CacheScope> {
  if (typeof caches === "undefined") return { previousShells: [] };
  try {
    const prefix = "horosa-shell-" + encodeURIComponent(new URL(root).pathname) + "-";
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

async function match(scope: CacheScope, key: string): Promise<{ response: Response; shared: boolean } | undefined> {
  const current = await scope.assetCache?.match(key).catch(() => undefined);
  if (current) return { response: current, shared: true };
  for (const cache of scope.previousShells) {
    const response = await cache.match(key).catch(() => undefined);
    if (response) return { response, shared: false };
  }
}

async function verified(asset: BrowserAsset, bytes: Bytes): Promise<boolean> {
  if (bytes.byteLength !== asset.size) return false;
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest, byte => byte.toString(16).padStart(2, "0")).join("") === asset.sha256;
}

async function persist(scope: CacheScope, key: string, bytes: Bytes): Promise<void> {
  // A quota or permission failure can disable offline storage while the
  // original bytes still work for this computation.
  await scope.assetCache?.put(key, new Response(bytes, {
    headers: { "Content-Length": String(bytes.byteLength) },
  })).catch(() => undefined);
}

async function networkBytes(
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

async function legacyBundleBytes(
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

async function downloadGroup(
  root: string,
  assets: BrowserCalculationAssets,
  group: BrowserAssetGroup,
  { signal, progress, onAsset, authorizeDownload }: LoadOptions,
  loaded: Set<string>,
  approved: ReadonlySet<string>,
): Promise<BrowserAsset[] | undefined> {
  const scope = await openScope(root);
  const expected = assetsForGroup(assets, group);
  const total = expected.reduce((sum, asset) => sum + asset.size, 0);
  let missing: BrowserAsset[] = [];
  const useBytes = (asset: BrowserAsset, bytes: Bytes) => {
    onAsset?.(asset, bytes);
    loaded.add(asset.url);
  };
  for (const asset of expected) {
    ensureActive(signal);
    if (loaded.has(asset.url)) continue;
    const key = assetKey(root, asset);
    const cached = await match(scope, key);
    if (cached) {
      const buffer = await cached.response.arrayBuffer().catch(() => undefined);
      if (buffer) {
        const bytes = new Uint8Array(buffer);
        if (await verified(asset, bytes)) {
          if (!cached.shared) await persist(scope, key, bytes);
          useBytes(asset, bytes);
          continue;
        }
      }
      if (cached.shared) await scope.assetCache?.delete(key).catch(() => false);
    }
    missing.push(asset);
  }
  const legacy = group === "history" && missing.length ? assets.extendedEphemeris?.legacy : undefined;
  const oldPack = legacy && await match(scope, assetKey(root, legacy));
  const legacyBlob = oldPack && await oldPack.response.blob().catch(() => undefined);
  if (legacy && legacyBlob) {
    const bundles = missing;
    missing = [];
    for (const asset of bundles) {
      ensureActive(signal);
      const bytes = await legacyBundleBytes(asset as HistoricalAsset, legacy, legacyBlob);
      if (bytes) {
        await persist(scope, assetKey(root, asset), bytes);
        useBytes(asset, bytes);
      } else {
        missing.push(asset);
      }
    }
  }

  if (authorizeDownload !== "user-requested") {
    const unapproved = missing.filter(asset => !approved.has(asset.url));
    if (unapproved.length) return unapproved;
  }

  let completed = total - missing.reduce((sum, asset) => sum + asset.size, 0);
  let reported = -1;
  let lastUpdate = 0;
  const report = (received: number, force = false) => {
    const now = performance.now();
    if (progress && (force || received - reported >= total / 100 || now - lastUpdate >= 95)) {
      reported = Math.min(total, received);
      lastUpdate = now;
      progress({ received: reported, total });
    }
  };
  for (const asset of missing) {
    ensureActive(signal);
    const key = assetKey(root, asset);
    report(completed, true);
    const bytes = await networkBytes(key, asset, count => report(completed + count), signal);
    ensureActive(signal);
    if (!await verified(asset, bytes)) throw new Error("计算资源校验失败，请重试下载。");
    ensureActive(signal);
    await persist(scope, key, bytes);
    useBytes(asset, bytes);
    completed += asset.size;
    report(completed, true);
  }
}

export async function loadBrowserAssetGroup(
  root: string,
  assets: BrowserCalculationAssets,
  group: BrowserAssetGroup,
  options: LoadOptions,
): Promise<void> {
  const name = calculationCacheName(root);
  const loaded = new Set<string>();
  const approved = new Set<string>();
  const { authorizeDownload, signal } = options;
  while (true) {
    const missing = await withLock(name, "shared", () => withLock(
      `${name}-${group}`, "exclusive", () => downloadGroup(root, assets, group, options, loaded, approved), signal,
    ), signal);
    if (!missing) return;
    // Let other tabs and cache maintenance continue while the user decides.
    ensureActive(signal);
    const plan = { bytes: missing.reduce((sum, asset) => sum + asset.size, 0), files: missing.map(asset => asset.url) };
    if (typeof authorizeDownload !== "function" || !await authorizeDownload(plan)) throw new BrowserDownloadDeferredError();
    for (const asset of missing) approved.add(asset.url);
  }
}

async function groupState(root: string, scope: CacheScope, assets: BrowserAsset[]): Promise<BrowserCacheGroup> {
  const hits = await Promise.all(assets.map(async asset => await match(scope, assetKey(root, asset)) ? asset.size : 0));
  return {
    cachedBytes: hits.reduce((sum, bytes) => sum + bytes, 0),
    totalBytes: assets.reduce((sum, asset) => sum + asset.size, 0),
    cachedFiles: hits.filter(Boolean).length,
    totalFiles: assets.length,
  };
}

async function obsoleteEntries(root: string, scope: CacheScope, current: string[]): Promise<Request[]> {
  const requests = await scope.assetCache?.keys().catch(() => []) ?? [];
  const home = new URL("engine/", root).href;
  const currentKeys = new Set(current);
  return requests.filter(({ url }) => url.startsWith(home)
    && /^[a-f0-9]{24}-[a-zA-Z0-9_.-]+$/.test(url.slice(home.length)) && !currentKeys.has(url));
}

export async function inspectBrowserAssetCache(
  root: string,
  assets: BrowserCalculationAssets,
): Promise<BrowserCalculationCacheSummary> {
  const scope = await openScope(root);
  const baseAssets = assetsForGroup(assets, "core");
  const historyAssets = assetsForGroup(assets, "history");
  const [core, history] = await Promise.all([groupState(root, scope, baseAssets), groupState(root, scope, historyAssets)]);
  const current = [...baseAssets, ...historyAssets].map(asset => assetKey(root, asset));
  const legacy = assets.extendedEphemeris?.legacy;
  if (legacy && history.cachedFiles < history.totalFiles) {
    const key = assetKey(root, legacy);
    if (await match(scope, key)) {
      // A complete legacy package can supply this set locally at first use.
      history.cachedFiles = history.totalFiles;
      history.cachedBytes = history.totalBytes;
      current.push(key);
    }
  }
  const obsolete = await obsoleteEntries(root, scope, current);
  const sizes = await Promise.all(obsolete.map(async request => {
    const entry = await scope.assetCache?.match(request).catch(() => undefined);
    if (!entry) return 0;
    const size = Number(entry.headers.get("Content-Length"));
    return size > 0 ? size : (await entry.blob().catch(() => undefined))?.size ?? 0;
  }));
  return {
    available: Boolean(scope.assetCache),
    core,
    history,
    obsoleteBytes: sizes.reduce((sum, size) => sum + size, 0),
    obsoleteFiles: obsolete.length,
  };
}

export function removeBrowserAssetCache(
  root: string,
  assets: BrowserCalculationAssets,
  group: BrowserAssetGroup | "obsolete",
): Promise<void> {
  return withLock(calculationCacheName(root), "exclusive", async () => {
    const scope = await openScope(root);
    if (!scope.assetCache) throw new Error("这个浏览器暂时无法管理计算缓存。");
    const legacy = assets.extendedEphemeris?.legacy;
    if (group === "obsolete") {
      const core = assetsForGroup(assets, "core");
      const history = assetsForGroup(assets, "history");
      const current = [...core, ...history].map(asset => assetKey(root, asset));
      const state = await groupState(root, scope, history);
      if (legacy && state.cachedFiles < state.totalFiles) current.push(assetKey(root, legacy));
      const obsolete = await obsoleteEntries(root, scope, current);
      await Promise.all(obsolete.map(request => scope.assetCache!.delete(request)));
      return;
    }
    const files = assetsForGroup(assets, group);
    const keys = (group === "history" && legacy ? [...files, legacy] : files).map(asset => assetKey(root, asset));
    await Promise.all([scope.assetCache, ...scope.previousShells].flatMap(cache =>
      keys.map(key => cache.delete(key)),
    ));
  });
}
