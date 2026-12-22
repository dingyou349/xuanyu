import type {
  BrowserCalculationRequest,
  BrowserDownloadDecision,
  BrowserWarmEngineRequest,
} from "./browserCalculation";
import type { BrowserAssetGroup, BrowserCalculationAssets, DataPackAsset } from "./browserCalculationAssets";
import {
  areBrowserAssetsCached,
  BrowserDownloadDeferredError,
  loadBrowserAssetGroup,
  loadBrowserDataPack,
  type BrowserAssetDownloadPlan,
  type BrowserAssetProgress,
} from "./browserCalculationCache";
import { loadWasmCore, type WasmCore } from "./wasmCore";

function showProgress(id: number, group: BrowserAssetGroup, progress: BrowserAssetProgress | null): void {
  self.postMessage({ id, type: "asset-progress", group, progress });
}

let waitingForConsent: { id: number; resolve: (approved: boolean) => void } | undefined;

function requestDownloadConsent(id: number, group: BrowserAssetGroup, plan: BrowserAssetDownloadPlan): Promise<boolean> {
  return new Promise(resolve => {
    waitingForConsent = { id, resolve };
    self.postMessage({ id, type: "asset-download-request", group, plan });
  });
}

const needExtendedEphemeris = new Error("需要下载历史星历");
let historicalFiles: Map<string, Uint8Array> | undefined;

class NeedDataPackError extends Error {
  readonly packId: string;
  constructor(packId: string) {
    super(`需要加载排盘资料: ${packId}`);
    this.packId = packId;
  }
}

const loadedDataPacks = new Map<string, { sha256: string; entries: { name: string; bytes: Uint8Array }[] }>();

let sharedModule: { sha256: string; module: WebAssembly.Module } | undefined;
const cachedCoreEphemeris = new Map<string, Uint8Array<ArrayBuffer>>();

async function loadEngine(
  root: string,
  assets: BrowserCalculationAssets,
  id: number,
  providedModule?: WebAssembly.Module,
  forceVerifyWasm = false,
  bundledAssets = false,
): Promise<WasmCore> {
  const available = new Map<string, Uint8Array<ArrayBuffer>>();
  let streamedWasmResponse: Response | undefined;
  let coldCompiledModule: WebAssembly.Module | undefined;
  const skipUrls = new Set<string>();
  const historical = new Set(assets.extendedEphemeris?.bundles.flatMap(bundle => bundle.files.map(file => file.name)));
  const existingModule = providedModule ?? (sharedModule?.sha256 === assets.wasm.sha256 ? sharedModule.module : undefined);
  if (existingModule) {
    skipUrls.add(assets.wasm.url);
  }
  for (const ephe of assets.ephemeris) {
    const cached = cachedCoreEphemeris.get(ephe.url);
    if (cached && cached.byteLength === ephe.size) {
      available.set(ephe.url, cached);
      skipUrls.add(ephe.url);
    }
  }
  try {
    await loadBrowserAssetGroup(root, assets, "core", {
      authorizeDownload: bundledAssets ? "user-requested" : plan => requestDownloadConsent(id, "core", plan),
      progress: bundledAssets ? undefined : progress => showProgress(id, "core", progress),
      bundledAssets,
      skipUrls: skipUrls.size > 0 ? skipUrls : undefined,
      forceVerifyUrls: forceVerifyWasm ? new Set([assets.wasm.url]) : undefined,
      onPersistWarning: bundledAssets ? undefined : message => self.postMessage({ id, type: "persist-warning", message }),
      onAssetResponse: (asset, response) => {
        if (asset.url !== assets.wasm.url || forceVerifyWasm) return false;
        streamedWasmResponse = response;
        return true;
      },
      onCompiledWasm: (asset, module) => {
        if (asset.url === assets.wasm.url) coldCompiledModule = module;
      },
      onAsset: (asset, bytes) => {
        available.set(asset.url, bytes);
        if (asset.url !== assets.wasm.url) {
          cachedCoreEphemeris.set(asset.url, bytes);
        }
      },
    });
    const wasm = available.get(assets.wasm.url);
    const readyModule = existingModule ?? coldCompiledModule;
    if (!wasm && !streamedWasmResponse && !readyModule) throw new Error("浏览器计算引擎缺失");
    let core: WasmCore;
    try {
      core = await loadWasmCore({
        wasmUrl: new URL(assets.wasm.url, root),
        wasmBytes: readyModule || streamedWasmResponse ? undefined : wasm?.buffer,
        wasmResponse: readyModule ? undefined : streamedWasmResponse,
        wasmByteLength: readyModule || streamedWasmResponse ? assets.wasm.size : undefined,
        wasmModule: readyModule,
        loadEphemeris(name) {
          if (!historical.has(name)) return undefined;
          if (!historicalFiles) throw needExtendedEphemeris;
          return historicalFiles.get(name);
        },
        loadDataPack(packId) {
          const descriptor = assets.dataPacks?.find(item => item.id === packId);
          if (!descriptor) return undefined;
          const cached = loadedDataPacks.get(packId);
          if (cached && cached.sha256 === descriptor.sha256) return cached.entries;
          throw new NeedDataPackError(packId);
        },
      });
    } catch (compileError) {
      // Self-heal if a trusted cached `.wasm` entry became corrupted on disk.
      if (!existingModule && !forceVerifyWasm) {
        return await loadEngine(root, assets, id, undefined, true, bundledAssets);
      }
      throw compileError;
    }
    if (!existingModule) {
      sharedModule = { sha256: assets.wasm.sha256, module: core.compiledModule };
      try {
        self.postMessage({ type: "wasm-module-compiled", sha256: assets.wasm.sha256, module: core.compiledModule });
      } catch {
        // Older environments that cannot structured-clone WebAssembly.Module still work via cache.
      }
    }
    for (const { name, url } of assets.ephemeris) {
      const bytes = available.get(url);
      if (!bytes) throw new Error("浏览器星历文件缺失");
      core.addEphemeris(name, bytes);
    }
    return core;
  } finally {
    if (!bundledAssets) showProgress(id, "core", null);
  }
}

async function loadHistoricalFiles(
  root: string,
  assets: BrowserCalculationAssets,
  id: number,
  bundledAssets = false,
): Promise<void> {
  const bundles = new Map(assets.extendedEphemeris?.bundles.map(bundle => [bundle.url, bundle]));
  const files = new Map<string, Uint8Array>();
  try {
    await loadBrowserAssetGroup(root, assets, "history", {
      authorizeDownload: bundledAssets ? "user-requested" : plan => requestDownloadConsent(id, "history", plan),
      progress: bundledAssets ? undefined : progress => showProgress(id, "history", progress),
      bundledAssets,
      onPersistWarning: bundledAssets ? undefined : message => self.postMessage({ id, type: "persist-warning", message }),
      onAsset: (asset, bytes) => {
        for (const file of bundles.get(asset.url)!.files) {
          files.set(file.name, bytes.subarray(file.offset, file.offset + file.size));
        }
      },
    });
    historicalFiles = files;
  } finally {
    if (!bundledAssets) showProgress(id, "history", null);
  }
}

async function ensureDataPack(root: string, pack: DataPackAsset, bundledAssets = false): Promise<void> {
  const existing = loadedDataPacks.get(pack.id);
  if (existing && existing.sha256 === pack.sha256) return;
  const bytes = await loadBrowserDataPack(root, pack, undefined, bundledAssets);
  const entries = pack.files.map(file => ({
    name: file.name,
    bytes: bytes.subarray(file.offset, file.offset + file.size),
  }));
  loadedDataPacks.set(pack.id, { sha256: pack.sha256, entries });
}

/** Retain the visitor's local date when the desktop engine would use the
 * operating system's local date. The offset still identifies the exact instant. */
function localNow(date: Date): string {
  const offsetMinutes = -date.getTimezoneOffset();
  const offset = Math.abs(offsetMinutes);
  const hours = String(Math.floor(offset / 60)).padStart(2, "0");
  const minutes = String(offset % 60).padStart(2, "0");
  const local = new Date(date.getTime() + offsetMinutes * 60000).toISOString().slice(0, -1);
  return `${local}${offsetMinutes < 0 ? "-" : "+"}${hours}:${minutes}`;
}

function localRequestId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), value => value.toString(16).padStart(2, "0")).join("");
}

let initialization: Promise<WasmCore> | undefined;

async function calculate(request: BrowserCalculationRequest): Promise<void> {
  const { id, path, body, query, root, assets, compiledWasm } = request;
  const bundled = Boolean(request.bundledAssets);
  const context = JSON.stringify({
    path, query, engineVersion: assets.engineVersion, catalogVersion: assets.catalogVersion,
    requestId: path === "/api/v1/calculate" ? localRequestId() : undefined,
  });
  const json = `${context.slice(0, -1)},"body":${body}}`;
  const now = localNow(new Date());
  const getCore = () => initialization ??= loadEngine(root, assets, id, compiledWasm, false, bundled);
  let core: WasmCore;
  try {
    core = await getCore();
  } catch (error) {
    initialization = undefined;
    replyAssetFailure(
      id,
      error,
      bundled ? "本机内置计算引擎加载失败，请重试。" : "浏览器计算引擎加载失败，请刷新后重试。",
      request.parseJson,
    );
    return;
  }
  try {
    let response = "";
    for (let attempt = 0; attempt < 8; attempt += 1) {
      core.setNow(now);
      try {
        response = core.request(json);
        break;
      } catch (error) {
        if (error === needExtendedEphemeris && assets.extendedEphemeris) {
          // The synchronous import interrupted WASM. Retry in a fresh instance so
          // a partial search or Swiss fallback cannot leak into the next result.
          initialization = undefined;
          try {
            await loadHistoricalFiles(root, assets, id, bundled);
            core = await getCore();
          } catch (loadError) {
            initialization = undefined;
            replyAssetFailure(
              id,
              loadError,
              bundled ? "内置历史星历加载失败，请重试。" : "历史星历下载失败，请联网后重试。",
              request.parseJson,
            );
            return;
          }
          continue;
        }
        if (error instanceof NeedDataPackError) {
          const pack = assets.dataPacks?.find(item => item.id === error.packId);
          if (!pack) throw error;
          initialization = undefined;
          try {
            await ensureDataPack(root, pack, bundled);
            core = await getCore();
          } catch (loadError) {
            initialization = undefined;
            replyAssetFailure(
              id,
              loadError,
              bundled ? "内置排盘资料加载失败，请重试。" : "所需排盘资料暂不可用，请联网后重试。",
              request.parseJson,
            );
            return;
          }
          continue;
        }
        throw error;
      }
    }
    const status = Number(response.slice(0, 3));
    if (!Number.isInteger(status) || status < 200 || status > 599 || response[3] !== "\n") {
      throw new Error("无效的浏览器计算响应");
    }
    const payloadText = response.slice(4);
    if (request.parseJson) {
      let data: unknown = null;
      if (![204, 205, 304].includes(status) && payloadText.length > 0) {
        try {
          data = JSON.parse(payloadText);
        } catch {
          data = null;
        }
      }
      if (status >= 200 && status < 300 && request.enrichBaziParams && data && typeof data === "object") {
        try {
          const { enrichBaziChart } = await import("./bazi/baziChartEnrich");
          data = enrichBaziChart(data, request.enrichBaziParams);
        } catch {
          /* Preserve core result; main thread can still fall back cleanly if needed. */
        }
      }
      self.postMessage({ id, status, data, jsonBytes: payloadText.length });
      return;
    }
    self.postMessage({ id, status, json: payloadText });
  } catch {
    // A WASM trap can leave Swiss state incomplete. Reinitialize on retry.
    initialization = undefined;
    const errorPayload = { code: "ENGINE_ERROR", message: "浏览器本地计算失败，请重试。" };
    if (request.parseJson) {
      self.postMessage({ id, status: 500, data: errorPayload, jsonBytes: 0 });
    } else {
      self.postMessage({ id, status: 500, json: JSON.stringify(errorPayload) });
    }
  }
}

function replyAssetFailure(id: number, error: unknown, message: string, parseJson = false): void {
  const status = error instanceof BrowserDownloadDeferredError ? 409 : 503;
  const payload = error instanceof BrowserDownloadDeferredError
    ? { code: "BROWSER_CALCULATION_DOWNLOAD_DEFERRED", message: error.message }
    : { code: "BROWSER_CALCULATION_UNAVAILABLE", message };
  if (parseJson) {
    self.postMessage({ id, status, data: payload, jsonBytes: 0 });
  } else {
    self.postMessage({ id, status, json: JSON.stringify(payload) });
  }
}

async function warmEngine(request: BrowserWarmEngineRequest): Promise<void> {
  const { id, root, assets, onlyIfCached } = request;
  const bundled = Boolean(request.bundledAssets);
  try {
    if (!initialization && onlyIfCached && !bundled) {
      const cached = await areBrowserAssetsCached(root, assets, "core");
      if (!cached) {
        self.postMessage({ id, type: "warm-engine-done", warmed: false });
        return;
      }
    }
    initialization ??= loadEngine(root, assets, id, request.compiledWasm, false, bundled);
    await initialization;
    self.postMessage({ id, type: "warm-engine-done", warmed: true });
  } catch {
    initialization = undefined;
    self.postMessage({ id, type: "warm-engine-done", warmed: false });
  }
}

// Serialize calls to one WASM instance, including the retry after asset I/O.
let pending = Promise.resolve();
self.addEventListener("message", (event: MessageEvent<BrowserCalculationRequest | BrowserDownloadDecision | BrowserWarmEngineRequest>) => {
  const message = event.data;
  if ("type" in message && message.type === "asset-download-decision") {
    if (waitingForConsent?.id === message.id) {
      const { resolve } = waitingForConsent;
      waitingForConsent = undefined;
      resolve(message.approved);
    }
    return;
  }
  if ("type" in message && message.type === "warm-engine") {
    pending = pending.then(() => warmEngine(message));
    return;
  }
  pending = pending.then(() => calculate(message));
});
