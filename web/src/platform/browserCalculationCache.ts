import {
  assetsForGroup,
  calculationCacheName,
  type BrowserAsset,
  type BrowserAssetGroup,
  type BrowserCalculationAssets,
} from "./browserCalculationAssets";
import {
  BrowserDownloadDeferredError,
  HEADER_SHA256,
  assetDisplayName,
  assetKey,
  ensureActive,
  findMatchingWasmDelta,
  hasValidHeaderMetadata,
  match,
  openScope,
  persist,
  requestPersistentEngineStorage,
  validateWasmIfSupported,
  verified,
  withLock,
  type BrowserAssetDownloadPlan,
  type BrowserAssetProgress,
  type BrowserAvailableDeltaSummary,
  type BrowserCacheGroup,
  type BrowserCacheVerificationReport,
  type BrowserCachedFileState,
  type BrowserCachedFileStatus,
  type BrowserCalculationCacheSummary,
  type BrowserEngineUpdatePlan,
  type CacheScope,
} from "./browserCalculationCacheStore";
import { loadBrowserAssetGroup, loadBrowserDataPack } from "./browserCalculationCacheDownload";

export {
  BrowserDownloadDeferredError,
  loadBrowserAssetGroup,
  loadBrowserDataPack,
  requestPersistentEngineStorage,
  type BrowserAssetDownloadPlan,
  type BrowserAssetProgress,
  type BrowserAvailableDeltaSummary,
  type BrowserCacheGroup,
  type BrowserCacheVerificationReport,
  type BrowserCachedFileState,
  type BrowserCachedFileStatus,
  type BrowserCalculationCacheSummary,
  type BrowserEngineUpdatePlan,
};

async function groupStateWithFiles(
  root: string,
  scope: CacheScope,
  assets: (BrowserAsset & { name?: string })[],
  group: BrowserAssetGroup,
  wasmUrl: string,
): Promise<{ stats: BrowserCacheGroup; files: BrowserCachedFileStatus[] }> {
  const files: BrowserCachedFileStatus[] = [];
  let cachedBytes = 0;
  let cachedFiles = 0;
  let totalBytes = 0;

  for (const asset of assets) {
    totalBytes += asset.size;
    const key = assetKey(root, asset);
    const hit = await match(scope, key);
    let state: BrowserCachedFileState = "missing";
    if (hit) {
      if (hasValidHeaderMetadata(hit.response, asset)) {
        state = "cached";
        cachedBytes += asset.size;
        cachedFiles += 1;
      } else {
        state = "size-mismatch";
      }
    }
    files.push({
      url: asset.url,
      name: assetDisplayName(asset, group === "core" && asset.url === wasmUrl),
      group,
      size: asset.size,
      sha256: asset.sha256,
      state,
    });
  }

  return {
    stats: {
      cachedBytes,
      totalBytes,
      cachedFiles,
      totalFiles: assets.length,
    },
    files,
  };
}

async function obsoleteEntries(root: string, scope: CacheScope, current: string[]): Promise<Request[]> {
  const requests = await scope.assetCache?.keys().catch(() => []) ?? [];
  const home = new URL("engine/", root).href;
  const currentKeys = new Set(current);
  return requests.filter(({ url }) => url.startsWith(home)
    && /^[a-f0-9]{24}-[a-zA-Z0-9_.-]+$/.test(url.slice(home.length)) && !currentKeys.has(url));
}

async function readStorageDiagnostics(): Promise<{
  storagePersisted: boolean | null;
  storageEstimate?: { usage: number; quota: number };
}> {
  const storage = typeof navigator !== "undefined" ? navigator.storage : undefined;
  let storagePersisted: boolean | null = null;
  let storageEstimate: { usage: number; quota: number } | undefined;
  if (storage) {
    if (typeof storage.persisted === "function") {
      try {
        storagePersisted = await storage.persisted();
      } catch {
        storagePersisted = null;
      }
    }
    if (typeof storage.estimate === "function") {
      try {
        const estimate = await storage.estimate();
        if (typeof estimate?.usage === "number" && typeof estimate?.quota === "number") {
          storageEstimate = { usage: estimate.usage, quota: estimate.quota };
        }
      } catch {
        storageEstimate = undefined;
      }
    }
  }
  return { storagePersisted, storageEstimate };
}

export async function areBrowserAssetsCached(
  root: string,
  assets: BrowserCalculationAssets,
  group: BrowserAssetGroup,
): Promise<boolean> {
  const scope = await openScope(root);
  if (!scope.assetCache && scope.previousShells.length === 0) return false;
  const items = assetsForGroup(assets, group);
  if (items.length === 0) return true;
  const hits = await Promise.all(items.map(async (asset) => {
    const hit = await match(scope, assetKey(root, asset));
    return Boolean(hit && hasValidHeaderMetadata(hit.response, asset));
  }));
  return hits.every(Boolean);
}

export async function inspectBrowserAssetCache(
  root: string,
  assets: BrowserCalculationAssets,
): Promise<BrowserCalculationCacheSummary> {
  const scope = await openScope(root);
  const baseAssets = assetsForGroup(assets, "core");
  const historyAssets = assetsForGroup(assets, "history");
  const [coreResult, historyResult, storageDiag] = await Promise.all([
    groupStateWithFiles(root, scope, baseAssets, "core", assets.wasm.url),
    groupStateWithFiles(root, scope, historyAssets, "history", assets.wasm.url),
    readStorageDiagnostics(),
  ]);
  const core = coreResult.stats;
  const history = historyResult.stats;
  const current = [...baseAssets, ...historyAssets, ...(assets.dataPacks ?? [])].map(asset => assetKey(root, asset));
  const legacy = assets.extendedEphemeris?.legacy;
  if (legacy && history.cachedFiles < history.totalFiles) {
    const key = assetKey(root, legacy);
    const legacyHit = await match(scope, key);
    if (legacyHit && hasValidHeaderMetadata(legacyHit.response, legacy)) {
      history.cachedFiles = history.totalFiles;
      history.cachedBytes = history.totalBytes;
      for (const file of historyResult.files) {
        if (file.state === "missing") file.state = "legacy-available";
      }
      current.push(key);
    }
  }

  let availableDelta: BrowserAvailableDeltaSummary | undefined;
  const wasmFileStatus = coreResult.files.find(file => file.url === assets.wasm.url);
  if (wasmFileStatus && wasmFileStatus.state !== "cached" && assets.wasm.deltas?.length) {
    const matched = await findMatchingWasmDelta(root, scope, assets.wasm, false);
    if (matched) {
      availableDelta = {
        fromSha256: matched.delta.fromSha256,
        patchBytes: matched.delta.size,
        fullBytes: assets.wasm.size,
        savedBytes: Math.max(0, assets.wasm.size - matched.delta.size),
      };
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
    engineVersion: assets.engineVersion,
    wasmSha256: assets.wasm.sha256,
    storagePersisted: storageDiag.storagePersisted,
    ...(storageDiag.storageEstimate ? { storageEstimate: storageDiag.storageEstimate } : {}),
    files: [...coreResult.files, ...historyResult.files],
    ...(availableDelta ? { availableDelta } : {}),
  };
}

/**
 * Verify full byte lengths, SHA-256 digests, and WebAssembly validity across cached entries.
 * Corrupted entries are automatically purged so retries download only damaged/missing files.
 */
export async function verifyBrowserAssetCache(
  root: string,
  assets: BrowserCalculationAssets,
  options?: { signal?: AbortSignal },
): Promise<BrowserCacheVerificationReport> {
  return withLock(calculationCacheName(root), "exclusive", async () => {
    const scope = await openScope(root);
    const available = Boolean(scope.assetCache);
    const groups: Array<[BrowserAssetGroup, (BrowserAsset & { name?: string })[]]> = [
      ["core", assetsForGroup(assets, "core")],
      ["history", assetsForGroup(assets, "history")],
    ];
    const reportFiles: BrowserCachedFileStatus[] = [];
    let checkedFiles = 0;
    let validFiles = 0;
    let missingFiles = 0;
    let corruptedFiles = 0;
    let wasmValid: boolean | null = null;

    for (const [group, items] of groups) {
      for (const asset of items) {
        ensureActive(options?.signal);
        const isWasm = group === "core" && asset.url === assets.wasm.url;
        const name = assetDisplayName(asset, isWasm);
        const key = assetKey(root, asset);
        const hit = await match(scope, key);
        if (!hit) {
          missingFiles += 1;
          reportFiles.push({ url: asset.url, name, group, size: asset.size, sha256: asset.sha256, state: "missing" });
          continue;
        }
        checkedFiles += 1;
        const buffer = await hit.response.arrayBuffer().catch(() => undefined);
        const bytes = buffer ? new Uint8Array(buffer) : undefined;
        const hashOk = bytes ? await verified(asset, bytes) : false;
        const isRealWasm = Boolean(
          bytes && bytes.byteLength >= 4 && bytes[0] === 0x00 && bytes[1] === 0x61 && bytes[2] === 0x73 && bytes[3] === 0x6d,
        );
        const wasmOk = !isWasm || !isRealWasm || (bytes ? validateWasmIfSupported(bytes) : false);
        if (isWasm) wasmValid = isRealWasm ? wasmOk : null;

        if (bytes && hashOk && wasmOk) {
          if (!hit.shared || hit.response.headers.get(HEADER_SHA256) !== asset.sha256) {
            await persist(scope, key, asset, bytes);
          }
          validFiles += 1;
          reportFiles.push({ url: asset.url, name, group, size: asset.size, sha256: asset.sha256, state: "cached" });
        } else {
          corruptedFiles += 1;
          await scope.assetCache?.delete(key).catch(() => false);
          for (const shell of scope.previousShells) {
            await shell.delete(key).catch(() => false);
          }
          reportFiles.push({ url: asset.url, name, group, size: asset.size, sha256: asset.sha256, state: "corrupted" });
        }
      }
    }

    return {
      available,
      checkedFiles,
      validFiles,
      missingFiles,
      corruptedFiles,
      wasmValid,
      checkedAt: Date.now(),
      files: reportFiles,
    };
  }, options?.signal);
}

function sameCoreManifest(a: BrowserCalculationAssets, b: BrowserCalculationAssets): boolean {
  if (a.wasm.sha256 !== b.wasm.sha256) return false;
  if (a.catalogVersion && b.catalogVersion && a.catalogVersion !== b.catalogVersion) return false;
  if (a.ephemeris.length !== b.ephemeris.length) return false;
  const localMap = new Map(a.ephemeris.map(item => [item.name, item.sha256]));
  return b.ephemeris.every(item => localMap.get(item.name) === item.sha256);
}

export async function planRemoteEngineUpdate(
  root: string,
  currentAssets: BrowserCalculationAssets,
  remoteVersion: string,
  remoteEngine?: BrowserCalculationAssets,
  localWebVersion?: string | null,
): Promise<BrowserEngineUpdatePlan> {
  if (!remoteEngine || sameCoreManifest(currentAssets, remoteEngine)) {
    const kind = localWebVersion && remoteVersion === localWebVersion ? "up-to-date" : "ui-only";
    return {
      kind,
      remoteVersion,
      remoteEngineVersion: remoteEngine?.engineVersion ?? currentAssets.engineVersion,
      changedFiles: [],
      reusedFiles: 1 + currentAssets.ephemeris.length,
      reusedBytes: currentAssets.wasm.size + currentAssets.ephemeris.reduce((s, f) => s + f.size, 0),
      downloadBytes: 0,
      fullBytes: 0,
      usesDelta: false,
      alreadyPrepared: true,
      remoteAssets: remoteEngine,
    };
  }

  const scope = await openScope(root);
  const remoteCore = assetsForGroup(remoteEngine, "core");
  const fullBytes = remoteCore.reduce((sum, item) => sum + item.size, 0);
  const changedFiles: string[] = [];
  let reusedFiles = 0;
  let reusedBytes = 0;
  let downloadBytes = 0;
  let usesDelta = false;

  for (const asset of remoteCore) {
    const key = assetKey(root, asset);
    const hit = await match(scope, key);
    if (hit && hasValidHeaderMetadata(hit.response, asset)) {
      reusedFiles += 1;
      reusedBytes += asset.size;
      continue;
    }
    changedFiles.push(asset.url);
    if (asset.url === remoteEngine.wasm.url) {
      const matched = await findMatchingWasmDelta(root, scope, remoteEngine.wasm, false);
      if (matched) {
        usesDelta = true;
        downloadBytes += matched.delta.size;
        continue;
      }
    }
    downloadBytes += asset.size;
  }

  return {
    kind: "engine-update",
    remoteVersion,
    remoteEngineVersion: remoteEngine.engineVersion,
    changedFiles,
    reusedFiles,
    reusedBytes,
    downloadBytes,
    fullBytes,
    usesDelta,
    alreadyPrepared: changedFiles.length === 0,
    remoteAssets: remoteEngine,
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
      const current = [...core, ...history, ...(assets.dataPacks ?? [])].map(asset => assetKey(root, asset));
      const state = await groupStateWithFiles(root, scope, history, "history", assets.wasm.url);
      if (legacy && state.stats.cachedFiles < state.stats.totalFiles) current.push(assetKey(root, legacy));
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
