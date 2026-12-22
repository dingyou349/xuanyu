import { applyBinaryDelta } from "./binaryDelta";
import { downloadAssetStream } from "./browserCalculationNetwork";
import {
  assetsForGroup,
  calculationCacheName,
  type BrowserAsset,
  type BrowserAssetGroup,
  type BrowserCalculationAssets,
  type DataPackAsset,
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
  isTrustedCachedAsset,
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
  { signal, progress, onAsset, onAssetResponse, onCompiledWasm, forceVerifyUrls, authorizeDownload, skipUrls, bundledAssets, onPersistWarning }: LoadOptions,
  loaded: Set<string>,
  approved: ReadonlySet<string>,
): Promise<{ missing: BrowserAsset[]; plan: BrowserAssetDownloadPlan } | undefined> {
  const scope = bundledAssets ? { previousShells: [] } : await openScope(root);
  const expected = assetsForGroup(assets, group).filter(asset => !skipUrls?.has(asset.url));
  const total = expected.reduce((sum, asset) => sum + asset.size, 0);
  let missing: BrowserAsset[] = [];
  const deliverBytes = (asset: BrowserAsset, bytes: Bytes) => {
    onAsset?.(asset, bytes);
    loaded.add(asset.url);
  };
  const pendingCheck = expected.filter(asset => !loaded.has(asset.url));
  if (bundledAssets) {
    missing = pendingCheck;
  } else {
    const checkResults = await Promise.all(pendingCheck.map(async (asset) => {
      ensureActive(signal);
      const key = assetKey(root, asset);
      const cached = await match(scope, key);
      if (!cached) return { asset, hit: false as const };
      const isWasm = group === "core" && asset.url === assets.wasm.url;
      const forceVerify = Boolean(forceVerifyUrls?.has(asset.url));
      const trusted = !forceVerify && isTrustedCachedAsset(cached, asset);

      if (trusted) {
        const contentType = cached.response.headers.get("Content-Type")?.split(";", 1)[0].trim().toLowerCase();
        if (isWasm && contentType === "application/wasm" && onAssetResponse?.(asset, cached.response) === true) {
          return { asset, hit: true as const, streamed: true as const };
        }
        const buffer = await cached.response.arrayBuffer().catch(() => undefined);
        if (buffer && buffer.byteLength === asset.size) {
          const bytes = new Uint8Array(buffer);
          if (isWasm && contentType !== "application/wasm") {
            // Upgrade previously persisted `.wasm` cache headers so subsequent boots can stream-compile.
            void persist(scope, key, asset, bytes);
          }
          return { asset, hit: true as const, bytes };
        }
      } else {
        const buffer = await cached.response.arrayBuffer().catch(() => undefined);
        if (buffer) {
          const bytes = new Uint8Array(buffer);
          if (await verified(asset, bytes) && (!isWasm || validateWasmIfSupported(bytes))) {
            const contentType = cached.response.headers.get("Content-Type")?.split(";", 1)[0].trim().toLowerCase();
            if (!cached.shared || cached.response.headers.get(HEADER_SHA256) !== asset.sha256 || (isWasm && contentType !== "application/wasm")) {
              await persist(scope, key, asset, bytes);
            }
            return { asset, hit: true as const, bytes };
          }
        }
      }
      if (cached.shared) await scope.assetCache?.delete(key).catch(() => false);
      return { asset, hit: false as const };
    }));
    ensureActive(signal);
    for (const item of checkResults) {
      if (!item.hit) {
        missing.push(item.asset);
        continue;
      }
      if ("streamed" in item && item.streamed) {
        loaded.add(item.asset.url);
      } else if ("bytes" in item && item.bytes) {
        deliverBytes(item.asset, item.bytes);
      }
    }
  }
  const legacy = !bundledAssets && group === "history" && missing.length ? assets.extendedEphemeris?.legacy : undefined;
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

  const wasmInMissing = !bundledAssets && group === "core" && missing.some(asset => asset.url === assets.wasm.url);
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

  if (!bundledAssets && authorizeDownload !== "user-requested") {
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
  const assetReceived = new Map<string, number>();
  let reported = -1;
  let lastUpdate = 0;
  let anyPersistFailed = false;

  const currentTotalReceived = () => {
    let sum = cachedCompleted;
    for (const value of assetReceived.values()) sum += value;
    return sum;
  };

  const report = (force = false) => {
    const received = currentTotalReceived();
    const now = performance.now();
    if (progress && (force || received - reported >= Math.max(1, effectiveTotal / 100) || now - lastUpdate >= 95)) {
      reported = Math.min(effectiveTotal, received);
      lastUpdate = now;
      progress({ received: reported, total: effectiveTotal });
    }
  };

  const downloadOne = async (asset: BrowserAsset): Promise<void> => {
    ensureActive(signal);
    const key = assetKey(root, asset);
    const isCoreWasm = group === "core" && asset.url === assets.wasm.url;
    let transferSize = asset.size;
    let bytes: Bytes | undefined;
    let streamedModule: WebAssembly.Module | undefined;

    if (wasmDeltaMatch && isCoreWasm && wasmDeltaMatch.baseBytes) {
      const { delta, baseBytes } = wasmDeltaMatch;
      const deltaKey = assetKey(root, delta);
      transferSize = delta.size;
      report(true);
      try {
        const patchBytes = await networkBytes(
          deltaKey,
          delta,
          (count) => {
            assetReceived.set(asset.url, count);
            report();
          },
          signal,
        );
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
        assetReceived.set(asset.url, 0);
      }
    }

    if (!bytes) {
      report(true);
      const streamed = await downloadAssetStream(
        key,
        asset,
        (count) => {
          assetReceived.set(asset.url, count);
          report();
        },
        signal,
        isCoreWasm && Boolean(onCompiledWasm),
      );
      bytes = streamed.bytes;
      streamedModule = streamed.compiledModule;
      ensureActive(signal);
      if (!await verified(asset, bytes)) throw new Error("计算资源校验失败，请重试下载。");
      if (isCoreWasm && !streamedModule && !validateWasmIfSupported(bytes)) {
        throw new Error("计算引擎模块校验失败，请重试下载。");
      }
    }

    ensureActive(signal);
    if (!bundledAssets) {
      const persisted = await persist(scope, key, asset, bytes);
      if (!persisted) anyPersistFailed = true;
    }
    if (isCoreWasm && streamedModule) {
      onCompiledWasm?.(asset, streamedModule);
    }
    deliverBytes(asset, bytes);
    assetReceived.set(asset.url, transferSize);
    report(true);
  };

  // Bounded parallel fetch (up to 4 concurrent files) eliminates sequential RTT stalls across WASM + 6 ephemeris files.
  const MAX_CONCURRENCY = group === "core" ? 4 : 2;
  let nextIndex = 0;
  let firstError: unknown;
  const runWorker = async () => {
    while (true) {
      if (firstError !== undefined || signal?.aborted) return;
      const index = nextIndex++;
      if (index >= missing.length) return;
      try {
        await downloadOne(missing[index]!);
      } catch (error) {
        if (firstError === undefined) firstError = error;
        return;
      }
    }
  };
  if (missing.length > 0) {
    const workerCount = Math.min(MAX_CONCURRENCY, missing.length);
    await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
    if (firstError !== undefined) throw firstError;
  }

  if (!bundledAssets && group === "core" && expected.some(asset => asset.url === assets.wasm.url)) {
    await pruneExcessObsoleteWasm(root, scope, assetKey(root, assets.wasm));
  }
  if (!bundledAssets && anyPersistFailed) {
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

export async function loadBrowserDataPack(
  root: string,
  pack: DataPackAsset,
  signal?: AbortSignal,
  bundledAssets = false,
): Promise<Bytes> {
  if (bundledAssets) {
    ensureActive(signal);
    const key = assetKey(root, pack);
    const { bytes } = await downloadAssetStream(key, pack, () => {}, signal, false);
    ensureActive(signal);
    if (!await verified(pack, bytes)) {
      throw new Error("内置排盘资料校验失败，请重试。");
    }
    return bytes;
  }
  const name = calculationCacheName(root);
  return withLock(name, "shared", () => withLock(
    `${name}-datapack-${pack.id}`,
    "exclusive",
    async () => {
      ensureActive(signal);
      const scope = await openScope(root);
      const key = assetKey(root, pack);
      const cached = await match(scope, key);
      if (cached) {
        const buffer = await cached.response.arrayBuffer().catch(() => undefined);
        if (buffer) {
          const bytes = new Uint8Array(buffer);
          const trusted = isTrustedCachedAsset(cached, pack) && bytes.byteLength === pack.size;
          if (trusted || await verified(pack, bytes)) {
            if (!trusted || !cached.shared || cached.response.headers.get(HEADER_SHA256) !== pack.sha256) {
              await persist(scope, key, pack, bytes);
            }
            return bytes;
          }
        }
        if (cached.shared) await scope.assetCache?.delete(key).catch(() => false);
      }
      ensureActive(signal);
      const { bytes } = await downloadAssetStream(key, pack, () => {}, signal, false);
      ensureActive(signal);
      if (!await verified(pack, bytes)) {
        throw new Error("排盘资料校验失败，请重试。");
      }
      await persist(scope, key, pack, bytes);
      return bytes;
    },
    signal,
  ), signal);
}
