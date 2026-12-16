import type { BrowserCalculationRequest, BrowserDownloadDecision } from "./browserCalculation";
import type { BrowserAssetGroup, BrowserCalculationAssets } from "./browserCalculationAssets";
import {
  BrowserDownloadDeferredError,
  loadBrowserAssetGroup,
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

let sharedModule: { sha256: string; module: WebAssembly.Module } | undefined;
const cachedCoreEphemeris = new Map<string, Uint8Array<ArrayBuffer>>();

async function loadEngine(
  root: string,
  assets: BrowserCalculationAssets,
  id: number,
  providedModule?: WebAssembly.Module,
): Promise<WasmCore> {
  const available = new Map<string, Uint8Array<ArrayBuffer>>();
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
      authorizeDownload: plan => requestDownloadConsent(id, "core", plan),
      progress: progress => showProgress(id, "core", progress),
      skipUrls: skipUrls.size > 0 ? skipUrls : undefined,
      onPersistWarning: message => self.postMessage({ id, type: "persist-warning", message }),
      onAsset: (asset, bytes) => {
        available.set(asset.url, bytes);
        if (asset.url !== assets.wasm.url) {
          cachedCoreEphemeris.set(asset.url, bytes);
        }
      },
    });
    const wasm = available.get(assets.wasm.url);
    if (!wasm && !existingModule) throw new Error("浏览器计算引擎缺失");
    const core = await loadWasmCore({
      wasmUrl: new URL(assets.wasm.url, root),
      wasmBytes: existingModule ? undefined : wasm?.buffer,
      wasmModule: existingModule,
      loadEphemeris(name) {
        if (!historical.has(name)) return undefined;
        if (!historicalFiles) throw needExtendedEphemeris;
        return historicalFiles.get(name);
      },
    });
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
    showProgress(id, "core", null);
  }
}

async function loadHistoricalFiles(root: string, assets: BrowserCalculationAssets, id: number): Promise<void> {
  const bundles = new Map(assets.extendedEphemeris?.bundles.map(bundle => [bundle.url, bundle]));
  const files = new Map<string, Uint8Array>();
  try {
    await loadBrowserAssetGroup(root, assets, "history", {
      authorizeDownload: plan => requestDownloadConsent(id, "history", plan),
      progress: progress => showProgress(id, "history", progress),
      onPersistWarning: message => self.postMessage({ id, type: "persist-warning", message }),
      onAsset: (asset, bytes) => {
        for (const file of bundles.get(asset.url)!.files) {
          files.set(file.name, bytes.subarray(file.offset, file.offset + file.size));
        }
      },
    });
    historicalFiles = files;
  } finally {
    showProgress(id, "history", null);
  }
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
  const context = JSON.stringify({
    path, query, engineVersion: assets.engineVersion, catalogVersion: assets.catalogVersion,
    requestId: path === "/api/v1/calculate" ? localRequestId() : undefined,
  });
  const json = `${context.slice(0, -1)},"body":${body}}`;
  const now = localNow(new Date());
  const getCore = () => initialization ??= loadEngine(root, assets, id, compiledWasm);
  let core: WasmCore;
  try {
    core = await getCore();
  } catch (error) {
    initialization = undefined;
    replyAssetFailure(id, error, "浏览器计算引擎加载失败，请刷新后重试。");
    return;
  }
  try {
    core.setNow(now);
    let response: string;
    try {
      response = core.request(json);
    } catch (error) {
      if (error !== needExtendedEphemeris || !assets.extendedEphemeris) throw error;
      // The synchronous import interrupted WASM. Retry in a fresh instance so
      // a partial search or Swiss fallback cannot leak into the next result.
      initialization = undefined;
      try {
        await loadHistoricalFiles(root, assets, id);
        core = await getCore();
      } catch (error) {
        initialization = undefined;
        replyAssetFailure(id, error, "历史星历下载失败，请联网后重试。");
        return;
      }
      core.setNow(now);
      response = core.request(json);
    }
    const status = Number(response.slice(0, 3));
    if (!Number.isInteger(status) || status < 200 || status > 599 || response[3] !== "\n") {
      throw new Error("无效的浏览器计算响应");
    }
    self.postMessage({ id, status, json: response.slice(4) });
  } catch {
    // A WASM trap can leave Swiss state incomplete. Reinitialize on retry.
    initialization = undefined;
    self.postMessage({ id, status: 500, json: JSON.stringify({ code: "ENGINE_ERROR", message: "浏览器本地计算失败，请重试。" }) });
  }
}

function replyAssetFailure(id: number, error: unknown, message: string): void {
  if (error instanceof BrowserDownloadDeferredError) {
    self.postMessage({ id, status: 409, json: JSON.stringify({ code: "BROWSER_CALCULATION_DOWNLOAD_DEFERRED", message: error.message }) });
  } else {
    self.postMessage({ id, status: 503, json: JSON.stringify({ code: "BROWSER_CALCULATION_UNAVAILABLE", message }) });
  }
}

// Serialize calls to one WASM instance, including the retry after asset I/O.
let pending = Promise.resolve();
self.addEventListener("message", (event: MessageEvent<BrowserCalculationRequest | BrowserDownloadDecision>) => {
  const message = event.data;
  if ("type" in message) {
    if (waitingForConsent?.id === message.id) {
      const { resolve } = waitingForConsent;
      waitingForConsent = undefined;
      resolve(message.approved);
    }
    return;
  }
  pending = pending.then(() => calculate(message));
});
