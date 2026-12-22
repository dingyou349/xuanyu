import { createHash, webcrypto } from "node:crypto";
import { gzipSync } from "node:zlib";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createBinaryDelta } from "../src/platform/binaryDelta";
import {
  inspectBrowserAssetCache,
  loadBrowserAssetGroup,
  loadBrowserDataPack,
  planRemoteEngineUpdate,
  removeBrowserAssetCache,
  verifyBrowserAssetCache,
} from "../src/platform/browserCalculationCache";
import type { BrowserAsset, BrowserCalculationAssets, DataPackAsset } from "../src/platform/browserCalculationAssets";

const root = "https://xuanyu.test/app/";
const cacheName = "xuanyu-engine-%2Fapp%2F";
const oldShell = "xuanyu-shell-%2Fapp%2F-previous";
const data = (value: string) => new TextEncoder().encode(value);

function asset(name: string, content: string): BrowserAsset {
  const sha256 = createHash("sha256").update(content).digest("hex");
  return { url: `engine/${sha256.slice(0, 24)}-${name}`, size: data(content).length, sha256 };
}

function bytes(content: string): Response {
  return new Response(data(content), { headers: { "Content-Length": String(data(content).length) } });
}

const engine = asset("xuanyu.wasm", "first");
const common = { ...asset("semo_18.se1", "month"), name: "semo_18.se1" };
const older = { ...asset("extended-ephemeris-m1.bin", "older"), files: [{ name: "older", offset: 0, size: 5 }] };
const newer = { ...asset("extended-ephemeris-p1.bin", "newer"), files: [{ name: "newer", offset: 0, size: 5 }] };
const legacy = { ...asset("extended-ephemeris.bin", "newerolder"), files: [
  { name: "newer", offset: 0, size: 5 },
  { name: "older", offset: 5, size: 5 },
] };
const manifest: BrowserCalculationAssets = {
  wasm: engine,
  ephemeris: [common],
  extendedEphemeris: { bundles: [older, newer], legacy },
};

const stores = new Map<string, Map<string, Response>>();
const fetchAsset = vi.fn();
const keyOf = (key: RequestInfo | URL) => key instanceof Request ? key.url : String(key);

function entries(name: string): Map<string, Response> {
  if (!stores.has(name)) stores.set(name, new Map());
  return stores.get(name)!;
}

beforeEach(() => {
  stores.clear();
  fetchAsset.mockReset();
  vi.stubGlobal("crypto", webcrypto);
  vi.stubGlobal("fetch", fetchAsset);
  vi.stubGlobal("caches", {
    keys: async () => [...stores.keys()],
    open: async (name: string) => {
      const rows = entries(name);
      return {
        keys: async () => [...rows.keys()].map(url => new Request(url)),
        match: async (key: RequestInfo | URL) => rows.get(keyOf(key))?.clone(),
        put: async (key: RequestInfo | URL, response: Response) => { rows.set(keyOf(key), response); },
        delete: async (key: RequestInfo | URL) => rows.delete(keyOf(key)),
      };
    },
  });
});

afterEach(() => vi.unstubAllGlobals());

it("asks for the missing bytes before starting the resource request", async () => {
  entries(cacheName).set(root + common.url, bytes("month"));
  fetchAsset.mockResolvedValueOnce(bytes("first"));
  let decide!: (approved: boolean) => void;
  const decision = new Promise<boolean>(resolve => { decide = resolve; });
  const authorizeDownload = vi.fn(() => decision);
  const progress = vi.fn();
  const job = loadBrowserAssetGroup(root, manifest, "core", { authorizeDownload, progress });
  await vi.waitFor(() => expect(authorizeDownload).toHaveBeenCalledExactlyOnceWith({
    bytes: engine.size, files: [engine.url],
  }));
  expect(fetchAsset).not.toHaveBeenCalled();
  expect(progress).not.toHaveBeenCalled();
  decide(true);
  await job;
  expect(fetchAsset).toHaveBeenCalledTimes(1);
  expect(progress).toHaveBeenLastCalledWith({ received: 10, total: 10 });

  await loadBrowserAssetGroup(root, manifest, "core", { authorizeDownload });
  expect(authorizeDownload).toHaveBeenCalledTimes(1);
  expect(fetchAsset).toHaveBeenCalledTimes(1);
});

it("can defer a download and use previously cached files on the next attempt", async () => {
  entries(cacheName).set(root + older.url, bytes("older"));
  await expect(loadBrowserAssetGroup(root, manifest, "history", {
    authorizeDownload: () => false,
  })).rejects.toMatchObject({ name: "BrowserDownloadDeferredError" });
  expect(fetchAsset).not.toHaveBeenCalled();
  expect(entries(cacheName).has(root + older.url)).toBe(true);

  fetchAsset.mockResolvedValueOnce(bytes("newer"));
  const authorizeDownload = vi.fn(() => true);
  await loadBrowserAssetGroup(root, manifest, "history", { authorizeDownload });
  expect(authorizeDownload).toHaveBeenCalledExactlyOnceWith({ bytes: newer.size, files: [newer.url] });
  expect(fetchAsset).toHaveBeenCalledTimes(1);
});

it("releases the cache locks while asking and reuses resources saved meanwhile", async () => {
  let locksHeld = 0;
  vi.stubGlobal("navigator", { locks: {
    async request(_name: string, _options: LockOptions, load: () => Promise<unknown>) {
      locksHeld++;
      try { return await load(); } finally { locksHeld--; }
    },
  } });
  const authorizeDownload = vi.fn(() => {
    expect(locksHeld).toBe(0);
    entries(cacheName).set(root + engine.url, bytes("first"));
    entries(cacheName).set(root + common.url, bytes("month"));
    return true;
  });
  await loadBrowserAssetGroup(root, manifest, "core", { authorizeDownload });
  expect(authorizeDownload).toHaveBeenCalledOnce();
  expect(fetchAsset).not.toHaveBeenCalled();
});

it("reports real stream bytes before completion and validates the shared permanent cache", async () => {
  entries(cacheName).set(root + common.url, bytes("month"));
  let active!: ReadableStreamDefaultController<Uint8Array>;
  fetchAsset.mockResolvedValueOnce(new Response(new ReadableStream({
    start(controller) {
      active = controller;
      controller.enqueue(data("fi"));
    },
  })));
  const progress = vi.fn();
  const job = loadBrowserAssetGroup(root, manifest, "core", { authorizeDownload: "user-requested", progress });
  await vi.waitFor(() => expect(progress).toHaveBeenCalledWith({ received: 7, total: 10 }));
  expect(entries(cacheName).has(root + engine.url)).toBe(false);
  active.enqueue(data("rst"));
  active.close();
  await job;
  expect(progress).toHaveBeenLastCalledWith({ received: 10, total: 10 });
  await loadBrowserAssetGroup(root, manifest, "core", { authorizeDownload: "user-requested" });
  expect(fetchAsset).toHaveBeenCalledTimes(1);
  const request = new URL(String(fetchAsset.mock.calls[0][0]));
  expect(request.pathname).toBe("/app/" + engine.url);
  expect(request.searchParams.size).toBeLessThanOrEqual(1);
  expect(fetchAsset.mock.calls[0][1]).toMatchObject({ credentials: "omit", referrerPolicy: "no-referrer" });
});

it("downloads only changed historical bundles and scopes stale removal to calculation entries", async () => {
  const alternate = { ...asset("extended-ephemeris-m1.bin", "fixed"), files: older.files };
  entries(cacheName).set(root + older.url, bytes("older"));
  entries(cacheName).set(root + newer.url, bytes("newer"));
  entries("xuanyu-shell-%2Fapp%2F-current").set(root + "index.html", bytes("shell"));
  entries("xuanyu-engine-%2Fother%2F").set("https://xuanyu.test/other/" + older.url, bytes("other"));
  entries(cacheName).set(root + "profile/local", bytes("private"));
  const changed = { ...manifest, extendedEphemeris: { bundles: [alternate, newer] } };
  fetchAsset.mockResolvedValueOnce(bytes("fixed"));
  await loadBrowserAssetGroup(root, changed, "history", { authorizeDownload: "user-requested" });
  expect(fetchAsset).toHaveBeenCalledTimes(1);
  expect(new URL(String(fetchAsset.mock.calls[0][0])).pathname).toBe("/app/" + alternate.url);
  expect(await inspectBrowserAssetCache(root, changed)).toMatchObject({
    available: true,
    history: { cachedBytes: 10, totalBytes: 10, cachedFiles: 2, totalFiles: 2 },
    obsoleteBytes: 5,
    obsoleteFiles: 1,
  });
  await removeBrowserAssetCache(root, changed, "obsolete");
  expect(entries(cacheName).has(root + older.url)).toBe(false);
  expect(entries(cacheName).has(root + newer.url)).toBe(true);
  expect(entries(cacheName).has(root + "profile/local")).toBe(true);
  expect(entries("xuanyu-shell-%2Fapp%2F-current").has(root + "index.html")).toBe(true);
  expect(entries("xuanyu-engine-%2Fother%2F").size).toBe(1);
});

it("reuses cached legacy history and core resources without refetching", async () => {
  const nestedShell = "xuanyu-shell-%2Fapp%2F-nested%2F-previous";
  entries(oldShell).set(root + legacy.url, bytes("newerolder"));
  entries(nestedShell).set(root + legacy.url, bytes("newerolder"));
  entries(oldShell).set(root + engine.url, bytes("first"));
  entries(oldShell).set(root + common.url, bytes("month"));
  expect((await inspectBrowserAssetCache(root, manifest)).history.cachedBytes).toBe(10);
  const received = new Map<string, string>();
  const authorizeDownload = vi.fn(() => false);
  for (const group of ["core", "history"] as const) {
    await loadBrowserAssetGroup(root, manifest, group, {
      authorizeDownload,
      onAsset: (item, value) => received.set(item.url, new TextDecoder().decode(value)),
    });
  }
  expect(received).toEqual(new Map([
    [engine.url, "first"], [common.url, "month"], [older.url, "older"], [newer.url, "newer"],
  ]));
  expect(authorizeDownload).not.toHaveBeenCalled();
  expect(fetchAsset).not.toHaveBeenCalled();
  expect(entries(cacheName).has(root + older.url)).toBe(true);
  await removeBrowserAssetCache(root, manifest, "history");
  expect(entries(oldShell).has(root + legacy.url)).toBe(false);
  expect(entries(nestedShell).has(root + legacy.url)).toBe(true);
  expect((await inspectBrowserAssetCache(root, manifest)).core.cachedBytes).toBe(10);
});

it("rejects corrupted downloads, forgets corrupted cache entries, and retries the missing file", async () => {
  entries(cacheName).set(root + common.url, bytes("month"));
  entries(cacheName).set(root + engine.url, bytes("wrong"));
  fetchAsset.mockResolvedValueOnce(bytes("wrong")).mockResolvedValueOnce(bytes("first"));
  await expect(loadBrowserAssetGroup(root, manifest, "core", { authorizeDownload: "user-requested" })).rejects.toThrow(/校验/);
  expect(entries(cacheName).has(root + engine.url)).toBe(false);
  await expect(loadBrowserAssetGroup(root, manifest, "core", { authorizeDownload: "user-requested" })).resolves.toBeUndefined();
  expect(fetchAsset).toHaveBeenCalledTimes(2);
});

it("remembers complete assets and never saves an interrupted file", async () => {
  entries(cacheName).set(root + older.url, bytes("older"));
  const abort = new AbortController();
  fetchAsset.mockResolvedValueOnce(bytes("newer")).mockResolvedValueOnce(bytes("newer"));
  await expect(loadBrowserAssetGroup(root, manifest, "history", {
    authorizeDownload: "user-requested",
    signal: abort.signal,
    progress: ({ received }) => { if (received > 5) abort.abort(); },
  })).rejects.toMatchObject({ name: "AbortError" });
  expect(entries(cacheName).has(root + newer.url)).toBe(false);
  expect(entries(cacheName).has(root + older.url)).toBe(true);
  await loadBrowserAssetGroup(root, manifest, "history", { authorizeDownload: "user-requested" });
  expect(fetchAsset).toHaveBeenCalledTimes(2);
});

it("applies WASM binary delta updates against cached bases and falls back to full download on corrupt delta", async () => {
  const baseBytes = new TextEncoder().encode("0123456789abcdefghijklmnopqrstuvwxyz".repeat(40));
  const targetBytes = new Uint8Array(baseBytes.length + 12);
  targetBytes.set(baseBytes.subarray(0, 500), 0);
  targetBytes.set(new TextEncoder().encode("--MODIFIED--"), 500);
  targetBytes.set(baseBytes.subarray(500), 512);

  const oldWasm = {
    url: `engine/${createHash("sha256").update(baseBytes).digest("hex").slice(0, 24)}-xuanyu.wasm`,
    size: baseBytes.byteLength,
    sha256: createHash("sha256").update(baseBytes).digest("hex"),
  };
  const newWasmBase = {
    url: `engine/${createHash("sha256").update(targetBytes).digest("hex").slice(0, 24)}-xuanyu.wasm`,
    size: targetBytes.byteLength,
    sha256: createHash("sha256").update(targetBytes).digest("hex"),
  };

  vi.stubGlobal("crypto", webcrypto);
  const patchBytes = await createBinaryDelta(baseBytes, targetBytes, raw => gzipSync(raw, { level: 9 }));
  const patchSha = createHash("sha256").update(patchBytes).digest("hex");
  const deltaEntry = {
    fromSha256: oldWasm.sha256,
    fromSize: oldWasm.size,
    url: `engine/${patchSha.slice(0, 24)}-xuanyu.wasm.xydelta`,
    size: patchBytes.byteLength,
    sha256: patchSha,
  };
  const deltaManifest: BrowserCalculationAssets = {
    wasm: { ...newWasmBase, deltas: [deltaEntry] },
    ephemeris: [common],
    engineVersion: `wasm+${newWasmBase.sha256.slice(0, 16)}`,
  };

  entries(cacheName).set(root + oldWasm.url, new Response(baseBytes, {
    headers: { "Content-Length": String(baseBytes.byteLength), "X-Xuanyu-Sha256": oldWasm.sha256 },
  }));
  entries(cacheName).set(root + common.url, bytes("month"));

  const summaryBefore = await inspectBrowserAssetCache(root, deltaManifest);
  expect(summaryBefore.availableDelta).toMatchObject({
    fromSha256: oldWasm.sha256,
    patchBytes: patchBytes.byteLength,
    fullBytes: newWasmBase.size,
  });

  const authorizeDownload = vi.fn(() => true);
  fetchAsset.mockResolvedValueOnce(new Response(patchBytes, { headers: { "Content-Length": String(patchBytes.byteLength) } }));
  const received = new Map<string, Uint8Array>();
  await loadBrowserAssetGroup(root, deltaManifest, "core", {
    authorizeDownload,
    onAsset: (item, val) => received.set(item.url, val),
  });
  expect(authorizeDownload).toHaveBeenCalledWith(expect.objectContaining({
    mode: "delta",
    bytes: deltaEntry.size,
    files: [deltaEntry.url],
  }));
  expect(fetchAsset).toHaveBeenCalledTimes(1);
  expect(new URL(String(fetchAsset.mock.calls[0]![0])).pathname).toBe("/app/" + deltaEntry.url);
  expect(received.get(newWasmBase.url)).toEqual(targetBytes);
  expect(entries(cacheName).has(root + newWasmBase.url)).toBe(true);

  // Subsequent load hits cached canonical target WASM with 0 network calls
  await loadBrowserAssetGroup(root, deltaManifest, "core", { authorizeDownload });
  expect(fetchAsset).toHaveBeenCalledTimes(1);

  // Corrupted delta response falls back seamlessly to full target download
  await entries(cacheName).delete(root + newWasmBase.url);
  fetchAsset
    .mockResolvedValueOnce(new Response(new TextEncoder().encode("corrupt-delta")))
    .mockResolvedValueOnce(new Response(targetBytes, { headers: { "Content-Length": String(targetBytes.byteLength) } }));
  await loadBrowserAssetGroup(root, deltaManifest, "core", { authorizeDownload: "user-requested" });
  expect(fetchAsset).toHaveBeenCalledTimes(3);
  expect(new URL(String(fetchAsset.mock.calls[2]![0])).pathname).toBe("/app/" + newWasmBase.url);
  expect(entries(cacheName).has(root + newWasmBase.url)).toBe(true);
});

it("verifies integrity, purges only corrupted entries, skips in-memory URLs, and plans remote updates", async () => {
  const persistSpy = vi.fn(async () => true);
  let persisted = false;
  vi.stubGlobal("navigator", {
    storage: {
      persist: async () => {
        persisted = true;
        return persistSpy();
      },
      persisted: async () => persisted,
      estimate: async () => ({ usage: 500, quota: 10_000 }),
    },
  });

  // Skip already-held URLs cleanly
  fetchAsset.mockResolvedValueOnce(bytes("month"));
  await loadBrowserAssetGroup(root, manifest, "core", {
    authorizeDownload: "user-requested",
    skipUrls: new Set([engine.url]),
  });
  expect(fetchAsset).toHaveBeenCalledTimes(1);
  expect(new URL(String(fetchAsset.mock.calls[0]![0])).pathname).toBe("/app/" + common.url);
  await vi.waitFor(() => expect(persistSpy).toHaveBeenCalled());

  // Header length mismatch flags entry as size-mismatch in inspectBrowserAssetCache
  entries(cacheName).set(root + engine.url, bytes("first-corrupt"));
  const badInspect = await inspectBrowserAssetCache(root, manifest);
  expect(badInspect.core.cachedFiles).toBe(1);
  expect(badInspect.files?.find(f => f.url === engine.url)?.state).toBe("size-mismatch");
  expect(badInspect.storagePersisted).toBe(true);

  // Deep verification removes only corrupted engine while keeping healthy ephemeris intact
  const report = await verifyBrowserAssetCache(root, manifest);
  expect(report.validFiles).toBe(1);
  expect(report.corruptedFiles).toBe(1);
  expect(entries(cacheName).has(root + engine.url)).toBe(false);
  expect(entries(cacheName).has(root + common.url)).toBe(true);

  // Remote update planning: UI-only vs engine update
  const uiOnlyPlan = await planRemoteEngineUpdate(root, manifest, "b".repeat(24), manifest, "a".repeat(24));
  expect(uiOnlyPlan.kind).toBe("ui-only");
  expect(uiOnlyPlan.downloadBytes).toBe(0);

  const nextEngine = asset("xuanyu.wasm", "second-engine");
  const nextManifest: BrowserCalculationAssets = { ...manifest, wasm: nextEngine, engineVersion: "wasm+next" };
  const engineUpdatePlan = await planRemoteEngineUpdate(root, manifest, "c".repeat(24), nextManifest, "a".repeat(24));
  expect(engineUpdatePlan.kind).toBe("engine-update");
  expect(engineUpdatePlan.reusedFiles).toBe(1);
  expect(engineUpdatePlan.downloadBytes).toBe(nextEngine.size);
});

it("downloads, caches, protects from obsolete pruning, and heals external Data Packs", async () => {
  const packPayload = "tarot-entry-a|tarot-entry-b";
  const tarotPack: DataPackAsset = {
    id: "tarot",
    ...asset("datapack-tarot.bin", packPayload),
    files: [
      { name: "a.json", offset: 0, size: 13 },
      { name: "b.json", offset: 14, size: 13 },
    ],
  };
  const manifestWithPack: BrowserCalculationAssets = { ...manifest, dataPacks: [tarotPack] };

  fetchAsset.mockResolvedValueOnce(bytes(packPayload));
  const first = await loadBrowserDataPack(root, tarotPack);
  expect(new TextDecoder().decode(first)).toBe(packPayload);
  expect(fetchAsset).toHaveBeenCalledTimes(1);

  // Second load hits persisted cache with 0 network calls.
  const second = await loadBrowserDataPack(root, tarotPack);
  expect(new TextDecoder().decode(second)).toBe(packPayload);
  expect(fetchAsset).toHaveBeenCalledTimes(1);

  // Active Data Packs are not flagged or deleted as obsolete entries.
  const summary = await inspectBrowserAssetCache(root, manifestWithPack);
  expect(summary.obsoleteFiles).toBe(0);
  await removeBrowserAssetCache(root, manifestWithPack, "obsolete");
  expect(entries(cacheName).has(root + tarotPack.url)).toBe(true);

  // Corrupted cached bytes are evicted and re-fetched cleanly.
  entries(cacheName).set(root + tarotPack.url, bytes("corrupted-tarot-pack-payload"));
  fetchAsset.mockResolvedValueOnce(bytes(packPayload));
  const healed = await loadBrowserDataPack(root, tarotPack);
  expect(new TextDecoder().decode(healed)).toBe(packPayload);
  expect(fetchAsset).toHaveBeenCalledTimes(2);
});
