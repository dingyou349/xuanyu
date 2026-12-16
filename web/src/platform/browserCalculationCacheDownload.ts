import { applyBinaryDelta } from "./binaryDelta";
import {
  assetsForGroup,
  calculationCacheName,
  type BrowserAsset,
  type BrowserAssetGroup,
  type BrowserCalculationAssets,
  type HistoricalAsset,
} from "./browserCalculationAssets";
import {
  BrowserDownloadDeferredError,
  HEADER_SHA256,
  PERSIST_WARNING_MESSAGE,
  assetKey,
  ensureActive,
  findMatchingWasmDelta,
  isAbortError,
  legacyBundleBytes,
  match,
  networkBytes,
  openScope,
  persist,
  pruneExcessObsoleteWasm,
  validateWasmIfSupported,
  verified,
  withLock,
  type BrowserAssetDownloadPlan,
  type Bytes,
  type LoadOptions,
} from "./browserCalculationCacheStore";

async function downloadGroup(
  root: string,
  assets: BrowserCalculationAssets,
  group: BrowserAssetGroup,
  { signal, progress, onAsset, authorizeDownload, skipUrls, onPersistWarning }: LoadOptions,
  loaded: Set<string>,
  approved: ReadonlySet<string>,
): Promise<{ missing: BrowserAsset[]; plan: BrowserAssetDownloadPlan } | undefined> {
  const scope = await openScope(root);
  const expected = assetsForGroup(assets, group).filter(asset => !skipUrls?.has(asset.url));
  const total = expected.reduce((sum, asset) => sum + asset.size, 0);
  let missing: BrowserAsset[] = [];
  const deliverBytes = (asset: BrowserAsset, bytes: Bytes) => {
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
        const isWasm = group === "core" && asset.url === assets.wasm.url;
        if (await verified(asset, bytes) && (!isWasm || validateWasmIfSupported(bytes))) {
          if (!cached.shared || cached.response.headers.get(HEADER_SHA256) !== asset.sha256) {
            await persist(scope, key, asset, bytes);
          }
          deliverBytes(asset, bytes);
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
        await persist(scope, assetKey(root, asset), asset, bytes);
        deliverBytes(asset, bytes);
      } else {
        missing.push(asset);
      }
    }
  }

  const wasmInMissing = group === "core" && missing.some(asset => asset.url === assets.wasm.url);
  const wasmDeltaMatch = wasmInMissing
    ? await findMatchingWasmDelta(root, scope, assets.wasm, true)
    : undefined;

  const computePlan = (targetAssets: BrowserAsset[]): BrowserAssetDownloadPlan => {
    const fullBytes = targetAssets.reduce((sum, item) => sum + item.size, 0);
    if (wasmDeltaMatch && targetAssets.some(item => item.url === assets.wasm.url)) {
      const patchBytes = fullBytes - assets.wasm.size + wasmDeltaMatch.delta.size;
      const savedBytes = Math.max(0, assets.wasm.size - wasmDeltaMatch.delta.size);
      return {
        bytes: patchBytes,
        files: targetAssets.map(item => item.url === assets.wasm.url ? wasmDeltaMatch.delta.url : item.url),
        mode: "delta",
        fullBytes,
        savedBytes,
      };
    }
    return { bytes: fullBytes, files: targetAssets.map(item => item.url) };
  };

  if (authorizeDownload !== "user-requested") {
    const unapproved = missing.filter(asset => !approved.has(asset.url));
    if (unapproved.length) {
      return { missing: unapproved, plan: computePlan(unapproved) };
    }
  }

  const missingTransferTotal = missing.reduce((sum, asset) => {
    if (wasmDeltaMatch && asset.url === assets.wasm.url) return sum + wasmDeltaMatch.delta.size;
    return sum + asset.size;
  }, 0);
  const cachedCompleted = total - missing.reduce((sum, asset) => sum + asset.size, 0);
  const effectiveTotal = cachedCompleted + missingTransferTotal;
  let completed = cachedCompleted;
  let reported = -1;
  let lastUpdate = 0;
  let anyPersistFailed = false;

  const report = (received: number, force = false) => {
    const now = performance.now();
    if (progress && (force || received - reported >= Math.max(1, effectiveTotal / 100) || now - lastUpdate >= 95)) {
      reported = Math.min(effectiveTotal, received);
      lastUpdate = now;
      progress({ received: reported, total: effectiveTotal });
    }
  };

  for (const asset of missing) {
    ensureActive(signal);
    const key = assetKey(root, asset);
    let transferSize = asset.size;
    let bytes: Bytes | undefined;

    if (wasmDeltaMatch && asset.url === assets.wasm.url && wasmDeltaMatch.baseBytes) {
      const { delta, baseBytes } = wasmDeltaMatch;
      const deltaKey = assetKey(root, delta);
      transferSize = delta.size;
      report(completed, true);
      try {
        const patchBytes = await networkBytes(deltaKey, delta, count => report(completed + count), signal);
        ensureActive(signal);
        if (!await verified(delta, patchBytes)) {
          throw new Error("增量补丁摘要校验失败");
        }
        const reconstructed = await applyBinaryDelta(baseBytes, patchBytes, {
          expectedBaseSha256: delta.fromSha256,
          expectedTargetSha256: asset.sha256,
          expectedTargetSize: asset.size,
        });
        ensureActive(signal);
        if (!await verified(asset, reconstructed) || !validateWasmIfSupported(reconstructed)) {
          throw new Error("增量补丁重构校验失败");
        }
        bytes = reconstructed;
      } catch (error) {
        if (isAbortError(error) || signal?.aborted) throw error;
        console.warn("[browserCalculationCache] 增量更新回退至完整引擎下载:", error);
        bytes = undefined;
        transferSize = asset.size;
      }
    }

    if (!bytes) {
      report(completed, true);
      bytes = await networkBytes(key, asset, count => report(completed + count), signal);
      ensureActive(signal);
      if (!await verified(asset, bytes)) throw new Error("计算资源校验失败，请重试下载。");
      if (group === "core" && asset.url === assets.wasm.url && !validateWasmIfSupported(bytes)) {
        throw new Error("计算引擎模块校验失败，请重试下载。");
      }
    }

    ensureActive(signal);
    const persisted = await persist(scope, key, asset, bytes);
    if (!persisted) anyPersistFailed = true;
    deliverBytes(asset, bytes);
    completed += transferSize;
    report(completed, true);
  }

  if (group === "core" && expected.some(asset => asset.url === assets.wasm.url)) {
    await pruneExcessObsoleteWasm(root, scope, assetKey(root, assets.wasm));
  }
  if (anyPersistFailed) {
    onPersistWarning?.(PERSIST_WARNING_MESSAGE);
  }
  return undefined;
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
    const blocked = await withLock(name, "shared", () => withLock(
      `${name}-${group}`, "exclusive", () => downloadGroup(root, assets, group, options, loaded, approved), signal,
    ), signal);
    if (!blocked) return;
    // Let other tabs and cache maintenance continue while the user decides.
    ensureActive(signal);
    if (typeof authorizeDownload !== "function" || !await authorizeDownload(blocked.plan)) {
      throw new BrowserDownloadDeferredError();
    }
    for (const asset of blocked.missing) approved.add(asset.url);
  }
}
