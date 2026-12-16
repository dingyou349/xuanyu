import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

class TestCalculationWorker {
  postMessage = vi.fn();
  terminate = vi.fn();
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;

  respond(call: number, json = "{}", status = 200) {
    const { id } = this.postMessage.mock.calls[call][0];
    this.onmessage?.(new MessageEvent("message", { data: { id, status, json } }));
  }

  progress(call: number, received: number, total: number) {
    const { id } = this.postMessage.mock.calls[call][0];
    this.onmessage?.(new MessageEvent("message", {
      data: { id, type: "asset-progress", group: "core", progress: { received, total } },
    }));
  }

  requestDownload(call: number, group: "core" | "history", files: string[], bytes: number) {
    const { id } = this.postMessage.mock.calls[call][0];
    this.onmessage?.(new MessageEvent("message", {
      data: { id, type: "asset-download-request", group, plan: { files, bytes } },
    }));
  }
}

async function withBrowserEngine() {
  const fetch = vi.fn(async () => Response.json({ via: "network" }));
  const workers: TestCalculationWorker[] = [];
  vi.stubGlobal("fetch", fetch);
  vi.stubGlobal("Worker", function () {
    const worker = new TestCalculationWorker();
    workers.push(worker);
    return worker;
  });
  const assets = { wasm: { url: "engine/test.wasm", size: 16, sha256: "a".repeat(64) }, ephemeris: [] };
  vi.stubGlobal("__XUANYU_BROWSER_CALCULATION__", assets);
  const { apiFetch } = await import("../src/platform/apiTransport");
  return { apiFetch, assets, fetch, workers };
}

const body = '{"kind":"astrology","params":{"date":"1990-05-18"}}';
const post = { method: "POST", body };

it("keeps an embedded chart request inside the worker and forwards the exact result bytes", async () => {
  const { apiFetch, fetch, workers } = await withBrowserEngine();
  const result = apiFetch("/charts/calculate", post);
  expect(workers).toHaveLength(1);
  const [worker] = workers;
  expect(worker.postMessage).toHaveBeenCalledOnce();
  const request = worker.postMessage.mock.calls[0][0];
  expect(request).toMatchObject({ path: "/api/v1/charts/calculate", body });
  expect(fetch).not.toHaveBeenCalled();

  const json = '{"largeValue":9007199254740993}';
  worker.respond(0, json);
  expect(await (await result).text()).toBe(json);
});

it("keeps a mobile release's calculation request away from its configured account service", async () => {
  vi.stubGlobal("XUANYU_NATIVE_DEBUG", false);
  vi.stubGlobal("XuanyuNative", {});
  // This is the configuration emitted by older Android and Harmony launchers.
  vi.stubGlobal("XUANYU_API_BASE_URL", "https://account.example.test");
  const { apiFetch, fetch, workers } = await withBrowserEngine();
  const calculation = apiFetch("/charts/calculate", post);
  expect(workers).toHaveLength(1);
  expect(workers[0].postMessage.mock.calls[0][0]).toMatchObject({ path: "/api/v1/charts/calculate", body, bundledAssets: true });
  workers[0].requestDownload(0, "core", ["engine/test.wasm"], 16);
  expect(workers[0].postMessage.mock.calls[1][0]).toMatchObject({ type: "asset-download-decision", approved: true });
  expect(fetch).not.toHaveBeenCalled();
  workers[0].respond(0, '{"calculated":true}');
  await expect((await calculation).json()).resolves.toEqual({ calculated: true });
});

it("reports an unbundled mobile release calculation locally and retains cloud account access", async () => {
  vi.stubGlobal("XUANYU_NATIVE_DEBUG", false);
  vi.stubGlobal("XUANYU_API_BASE_URL", "https://account.example.test");
  vi.stubGlobal("__XUANYU_BROWSER_CALCULATION__", null);
  const fetcher = vi.fn(async (_url: string) => Response.json({ cloud: true }));
  vi.stubGlobal("fetch", fetcher);
  const { apiFetch, apiOrigin } = await import("../src/platform/apiTransport");

  for (const path of ["/charts/calculate", "/pc/operations", "/predict/native"]) {
    const response = await apiFetch(path, post);
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({ code: "BROWSER_CALCULATION_UNAVAILABLE" });
  }
  const misrouted = await apiFetch("/charts/calculate", post, "https://account.example.test/api/v1");
  expect(misrouted.status).toBe(503);
  expect(fetcher).not.toHaveBeenCalled();
  expect(apiOrigin("cloud")).toBe("https://account.example.test");
  await apiFetch("/me", undefined, `${apiOrigin("cloud")}/api/v1`);
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher.mock.calls[0][0]).toBe("https://account.example.test/api/v1/me");
});

it("keeps explicitly configured backends, native hosts and account routes on the regular transport", async () => {
  const { apiFetch, fetch, workers } = await withBrowserEngine();
  await apiFetch("/charts/calculate", post, "https://example.test/api/v1");
  await apiFetch("/charts", post);
  vi.stubGlobal("__TAURI_INTERNALS__", {});
  await apiFetch("/pc/operations", post);
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(workers).toHaveLength(0);
});

it("uses the local worker for reference catalogues and preserves query precedence inputs", async () => {
  const { apiFetch, fetch, workers } = await withBrowserEngine();
  const directory = apiFetch("/reference/python/electionscan/conditiontypes");
  expect(workers[0].postMessage.mock.calls[0][0]).toMatchObject({
    path: "/api/v1/reference/python/electionscan/conditiontypes", body: "{}",
  });
  workers[0].respond(0, '{"ResultCode":0,"Result":["in_sign"]}');
  expect((await (await directory).json()).Result).toEqual(["in_sign"]);
  const probe = apiFetch("/reference/python/electionscan/scan?ping=1", {
    method: "POST", body: '{"ping":false}',
  });
  expect(workers[1].postMessage.mock.calls[0][0]).toMatchObject({
    path: "/api/v1/reference/python/electionscan/scan", body: '{"ping":false}', query: { ping: "1" },
  });
  workers[1].respond(0, '{"ResultCode":0,"Result":"ok"}');
  expect((await (await probe).json()).Result).toBe("ok");
  expect(fetch).not.toHaveBeenCalled();
});

it("ignores a worker result if its chart request has been cancelled", async () => {
  const { apiFetch, fetch, workers } = await withBrowserEngine();
  const controller = new AbortController();
  const result = apiFetch("/charts/calculate", { ...post, signal: controller.signal });
  controller.abort();
  workers[0].respond(0);
  await expect(result).rejects.toMatchObject({ name: "AbortError" });
  expect(workers[0].terminate).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
});

it("publishes worker byte progress without completing the request, and clears it on cancellation", async () => {
  const { apiFetch, workers } = await withBrowserEngine();
  const { getBrowserDownloads } = await import("../src/platform/browserCalculationDownloads");
  const controller = new AbortController();
  const calculation = apiFetch("/charts/calculate", { ...post, signal: controller.signal });
  const result = expect(calculation).rejects.toMatchObject({ name: "AbortError" });
  workers[0].progress(0, 9, 16);
  expect(getBrowserDownloads()).toMatchObject([
    { group: "core", received: 9, total: 16, source: "calculation" },
  ]);
  controller.abort();
  await result;
  workers[0].progress(0, 16, 16);
  expect(getBrowserDownloads()).toEqual([]);
});

it("keeps a shared chart download visible when the first request is replaced", async () => {
  const { apiFetch, workers } = await withBrowserEngine();
  const { getBrowserDownloads } = await import("../src/platform/browserCalculationDownloads");
  const controller = new AbortController();
  const first = apiFetch("/charts/calculate", { ...post, signal: controller.signal });
  const cancelled = expect(first).rejects.toMatchObject({ name: "AbortError" });
  const second = apiFetch("/charts/calculate", post);
  workers[0].progress(0, 4, 16);
  controller.abort();
  await cancelled;

  workers[0].progress(0, 12, 16);
  expect(getBrowserDownloads()).toMatchObject([{ group: "core", received: 12, total: 16 }]);
  workers[0].respond(0);
  workers[0].respond(1);
  await second;
  expect(getBrowserDownloads()).toEqual([]);
});

it("silently approves core calculation assets without blocking on a confirmation dialog", async () => {
  const { apiFetch, assets, workers } = await withBrowserEngine();
  const { getBrowserDownloadPrompt } = await import("../src/platform/browserCalculationDownloads");
  const chart = apiFetch("/charts/calculate", post);
  workers[0].requestDownload(0, "core", [assets.wasm.url], 16);
  expect(getBrowserDownloadPrompt()).toBeNull();
  expect(workers[0].postMessage).toHaveBeenLastCalledWith({
    id: workers[0].postMessage.mock.calls[0][0].id,
    type: "asset-download-decision",
    approved: true,
  });
  workers[0].respond(0);
  expect((await chart).ok).toBe(true);
});

it("scales out to a second parallel chart worker once the compiled WASM module is shared", async () => {
  const origCores = navigator.hardwareConcurrency;
  Object.defineProperty(navigator, "hardwareConcurrency", { value: 8, configurable: true });
  try {
    const { apiFetch, assets, workers } = await withBrowserEngine();
    const fakeModule = {} as WebAssembly.Module;
    const first = apiFetch("/charts/calculate", post);
    expect(workers).toHaveLength(1);
    workers[0].onmessage?.({ data: { type: "wasm-module-compiled", sha256: assets.wasm.sha256, module: fakeModule } } as MessageEvent);
    const second = apiFetch("/charts/calculate", post);
    expect(workers).toHaveLength(2);
    expect(workers[1].postMessage.mock.calls[0][0]).toMatchObject({ compiledWasm: fakeModule });
    workers[0].respond(0, '{"slot":1}');
    workers[1].respond(0, '{"slot":2}');
    expect(await (await first).json()).toEqual({ slot: 1 });
    expect(await (await second).json()).toEqual({ slot: 2 });
  } finally {
    Object.defineProperty(navigator, "hardwareConcurrency", { value: origCores, configurable: true });
  }
});

it("shares one confirmation between calculating and searching for historical ephemeris resources", async () => {
  const { apiFetch, assets, workers } = await withBrowserEngine();
  const { getBrowserDownloadPrompt, answerBrowserDownloadPrompt } = await import("../src/platform/browserCalculationDownloads");
  const chart = apiFetch("/charts/calculate", post);
  const search = apiFetch("/predict/native", scan("electionscan/scan"));
  const files = [assets.wasm.url];
  for (const worker of workers) worker.requestDownload(0, "history", files, 16);
  const prompt = getBrowserDownloadPrompt();
  expect(prompt).toMatchObject({ group: "history", bytes: 16 });
  expect(workers.every(worker => worker.postMessage.mock.calls.length === 1)).toBe(true);

  answerBrowserDownloadPrompt(prompt!, true);
  await vi.waitFor(() => {
    for (const worker of workers) expect(worker.postMessage).toHaveBeenLastCalledWith({
      id: worker.postMessage.mock.calls[0][0].id, type: "asset-download-decision", approved: true,
    });
  });
  expect(getBrowserDownloadPrompt()).toBeNull();
  workers.forEach(worker => worker.respond(0));
  expect((await chart).ok && (await search).ok).toBe(true);
});

it("defers queued and later background requests for the same historical resources in this tab", async () => {
  const { apiFetch, assets, workers } = await withBrowserEngine();
  const { getBrowserDownloadPrompt, answerBrowserDownloadPrompt } = await import("../src/platform/browserCalculationDownloads");
  const first = apiFetch("/charts/calculate", post);
  const second = apiFetch("/charts/calculate", post);
  const [worker] = workers;
  const files = [assets.wasm.url];
  worker.requestDownload(0, "history", files, 16);
  answerBrowserDownloadPrompt(getBrowserDownloadPrompt()!, false);
  await vi.waitFor(() => expect(worker.postMessage).toHaveBeenLastCalledWith(expect.objectContaining({ approved: false })));
  worker.respond(0, '{}', 409);
  worker.requestDownload(1, "history", files, 16);
  expect(getBrowserDownloadPrompt()).toBeNull();
  expect(worker.postMessage).toHaveBeenLastCalledWith(expect.objectContaining({
    id: worker.postMessage.mock.calls[1][0].id, approved: false,
  }));
  worker.respond(1, '{}', 409);
  expect((await first).status).toBe(409);
  expect((await second).status).toBe(409);

  const retryCall = worker.postMessage.mock.calls.length;
  const retry = apiFetch("/charts/calculate", post);
  worker.requestDownload(retryCall, "history", files, 16);
  expect(getBrowserDownloadPrompt()).toBeNull();
  expect(worker.postMessage).toHaveBeenLastCalledWith(expect.objectContaining({ approved: false }));
  worker.respond(retryCall, '{}', 409);
  expect((await retry).status).toBe(409);
});

it("dismisses the confirmation when the calculation that needs historical resources is cancelled", async () => {
  const { apiFetch, assets, workers } = await withBrowserEngine();
  const { getBrowserDownloadPrompt } = await import("../src/platform/browserCalculationDownloads");
  const controller = new AbortController();
  const calculation = apiFetch("/charts/calculate", { ...post, signal: controller.signal });
  const failure = expect(calculation).rejects.toMatchObject({ name: "AbortError" });
  workers[0].requestDownload(0, "history", [assets.wasm.url], 16);
  expect(getBrowserDownloadPrompt()).toBeTruthy();
  controller.abort();
  await failure;
  expect(getBrowserDownloadPrompt()).toBeNull();
  expect(workers[0].postMessage).toHaveBeenLastCalledWith(expect.objectContaining({ approved: false }));
});

function scan(endpoint: string, signal?: AbortSignal): RequestInit {
  return { method: "POST", body: JSON.stringify({ endpoint, params: { startDate: "2026-01-31" } }), signal };
}

it.each([
  "electionscan/scan", "reference/python/electionscan/scan", "/reference/python/indiaelectionscan/scan",
  "qizhengelectionscan/scan", "reference/python/qizhengelectionscan/scan", "qizheng/election/scan", "qizheng/election/scan-partial",
  "india/rectification/scan", "reference/java/india/rectify",
])("runs %s separately from a chart while keeping both requests on the device", async (endpoint) => {
  const { apiFetch, fetch, workers } = await withBrowserEngine();
  const controller = new AbortController();
  const input = scan(endpoint, controller.signal);
  const scanResult = apiFetch("/predict/native", input);
  const chart = apiFetch("/charts/calculate", post);
  expect(workers).toHaveLength(2);
  const [search, chartWorker] = workers;
  expect(search.postMessage.mock.calls[0][0]).toMatchObject({ path: "/api/v1/predict/native", body: input.body });
  chartWorker.respond(0, '{"chart":true}');
  expect(await (await chart).json()).toEqual({ chart: true });
  controller.abort();
  await expect(scanResult).rejects.toMatchObject({ name: "AbortError" });
  expect(search.terminate).toHaveBeenCalledOnce();
  expect(chartWorker.terminate).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
});

it("uses the same scan queue for native and direct calculation paths", async () => {
  const { apiFetch, assets, fetch, workers } = await withBrowserEngine();
  const { calculateInBrowser } = await import("../src/platform/browserCalculation");
  vi.useFakeTimers();
  const path = "/api/v1/qizhengelectionscan/scan";
  const search = apiFetch("/predict/native", scan("electionscan/scan"));
  const direct = calculateInBrowser(path, assets, post);
  expect(workers).toHaveLength(1);
  expect(workers[0].postMessage).toHaveBeenCalledOnce();
  workers[0].respond(0);
  await search;
  expect(workers[0].postMessage.mock.calls[1][0]).toMatchObject({ path, body });
  workers[0].respond(1);
  expect((await direct).ok).toBe(true);
  expect(fetch).not.toHaveBeenCalled();
});

it("queues searches and restarts an interrupted worker before it runs the next request", async () => {
  const { apiFetch, workers } = await withBrowserEngine();
  vi.useFakeTimers();
  const first = new AbortController();
  const queued = new AbortController();
  const last = new AbortController();
  const firstResult = apiFetch("/predict/native", scan("electionscan/scan", first.signal));
  const queuedResult = apiFetch("/predict/native", scan("indiaelectionscan/scan", queued.signal));
  const lastResult = apiFetch("/predict/native", scan("qizheng/election/scan", last.signal));
  expect(workers).toHaveLength(1);
  expect(workers[0].postMessage).toHaveBeenCalledOnce();

  queued.abort();
  await expect(queuedResult).rejects.toMatchObject({ name: "AbortError" });
  expect(workers[0].terminate).not.toHaveBeenCalled();
  first.abort();
  await expect(firstResult).rejects.toMatchObject({ name: "AbortError" });
  expect(workers[0].terminate).toHaveBeenCalledOnce();
  expect(workers).toHaveLength(2);
  expect(workers[1].postMessage.mock.calls[0][0].body).toContain("qizheng/election/scan");
  workers[0].respond(0);
  workers[1].respond(0, '{"ResultCode":-1}');
  expect(await (await lastResult).text()).toBe('{"ResultCode":-1}');
});

it.each(["fetchElectionScan", "fetchIndiaElectionScan"] as const)("passes a scan cancellation from %s to its worker", async (method) => {
  const { fetch, workers } = await withBrowserEngine();
  const shim = await import("../src/platform/zeri/shims/electionScan.js");
  const controller = new AbortController();
  const result = shim[method]({ startDate: "2026-01-31" }, { signal: controller.signal });
  expect(workers).toHaveLength(1);
  controller.abort();
  workers[0].respond(0, '{"ResultCode":0,"Result":{"intervals":[]}}');
  await expect(result).rejects.toMatchObject({ name: "AbortError" });
  expect(workers[0].terminate).toHaveBeenCalledOnce();
  expect(fetch).not.toHaveBeenCalled();
});

it("recovers from a worker error without interrupting an unrelated chart", async () => {
  const { apiFetch, workers } = await withBrowserEngine();
  vi.useFakeTimers();
  const first = apiFetch("/predict/native", scan("electionscan/scan"));
  const chart = apiFetch("/charts/calculate", post);
  const retry = apiFetch("/predict/native", scan("electionscan/scan"));
  workers[0].onerror?.(new Event("error", { cancelable: true }));
  expect((await first).status).toBe(503);
  expect(workers).toHaveLength(3);
  expect(workers[0].terminate).toHaveBeenCalledOnce();
  expect(workers[1].terminate).not.toHaveBeenCalled();
  workers[1].respond(0);
  workers[2].respond(0);
  expect((await chart).ok).toBe(true);
  expect((await retry).ok).toBe(true);
});

it("reuses one search worker across month boundaries and retires it after being idle", async () => {
  const { apiFetch, workers } = await withBrowserEngine();
  vi.useFakeTimers();
  const first = apiFetch("/predict/native", scan("electionscan/scan"));
  workers[0].respond(0);
  await first;
  const second = apiFetch("/predict/native", scan("electionscan/scan"));
  expect(workers).toHaveLength(1);
  workers[0].respond(1);
  await second;
  expect(workers[0].terminate).not.toHaveBeenCalled();
  await vi.runOnlyPendingTimersAsync();
  expect(workers[0].terminate).toHaveBeenCalledOnce();
});

it("short-circuits /modules and /health in publicApi without network probes in browser-calculation mode", async () => {
  const { fetch } = await withBrowserEngine();
  const { publicApi } = await import("../src/api");
  const modules: any = await publicApi("/modules", "GET");
  const health: any = await publicApi("/health", "GET");
  expect(Array.isArray(modules) && modules.length > 0).toBe(true);
  expect(health).toMatchObject({ status: "ok", offline: true, engine: "browser-wasm" });
  expect(fetch).not.toHaveBeenCalled();
});

it("skips /api/v1/health storage probe and selects indexeddb directly in browser-calculation mode", async () => {
  const { fetch } = await withBrowserEngine();
  const storage = await import("../src/storage/serviceStorage");
  expect(await storage.probeLocalStorage()).toBe(false);
  expect(storage.getLocalStorageMode()).toBe("indexeddb");
  expect(fetch).not.toHaveBeenCalled();
});

it("defers AI admission query when disabled and caches anonymous admission for 5 minutes", async () => {
  const { aiAdmissionQueryOptions } = await import("../src/ai/serverCatalogQueries");
  const disabled = aiAdmissionQueryOptions(1, null, 0, false);
  const enabled = aiAdmissionQueryOptions(1, null, 0, true);
  const refreshed = aiAdmissionQueryOptions(1, null, 1, true);
  expect(disabled.enabled).toBe(false);
  expect(enabled.enabled).toBe(true);
  expect(enabled.staleTime).toBe(300_000);
  expect(refreshed.staleTime).toBe(0);
});
