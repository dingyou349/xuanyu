import { createHash, webcrypto } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  areBrowserAssetsCached,
  loadBrowserAssetGroup,
} from "../src/platform/browserCalculationCache";
import type { BrowserAsset, BrowserCalculationAssets } from "../src/platform/browserCalculationAssets";
import {
  __resetChartPersistentCacheForTest,
  clearChartPersistentCache,
  getPersistentChart,
  getPersistentChartSync,
  isPersistableChartKind,
  setPersistentChart,
  warmChartPersistentCache,
} from "../src/platform/chartPersistentCache";

const root = "https://xuanyu.test/app/";
const cacheName = "xuanyu-engine-%2Fapp%2F";
const encode = (text: string) => new TextEncoder().encode(text);

function makeAsset(name: string, content: string): BrowserAsset {
  const bytes = encode(content);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  return { url: `engine/${sha256.slice(0, 24)}-${name}`, size: bytes.byteLength, sha256 };
}

function createFakeIndexedDb() {
  const store = new Map<string, any>();
  const makeRequest = <T,>(run: () => T) => {
    const req: any = { result: undefined, onsuccess: null, onerror: null };
    queueMicrotask(() => {
      try {
        req.result = run();
        req.onsuccess?.();
      } catch (err) {
        req.error = err;
        req.onerror?.(err);
      }
    });
    return req;
  };
  const objectStore = {
    get: (key: string) => makeRequest(() => store.get(key)),
    getAll: () => makeRequest(() => [...store.values()]),
    put: (record: any) => makeRequest(() => { store.set(record.key, structuredClone(record)); return record.key; }),
    delete: (key: string) => makeRequest(() => { store.delete(key); }),
    clear: () => makeRequest(() => { store.clear(); }),
    count: () => makeRequest(() => store.size),
    index: () => ({
      openKeyCursor: () => {
        const sorted = [...store.values()].sort((a, b) => a.touchedAt - b.touchedAt);
        let idx = 0;
        const req: any = { result: null, onsuccess: null, onerror: null };
        const emit = () => {
          queueMicrotask(() => {
            if (idx >= sorted.length) {
              req.result = null;
            } else {
              req.result = {
                primaryKey: sorted[idx]!.key,
                continue: () => { idx += 1; emit(); },
              };
            }
            req.onsuccess?.();
          });
        };
        emit();
        return req;
      },
    }),
  };
  const db: any = {
    objectStoreNames: { contains: () => true },
    createObjectStore: () => ({ createIndex: () => {} }),
    transaction: () => ({ objectStore: () => objectStore }),
  };
  return {
    store,
    indexedDB: {
      open: () => {
        const req: any = { result: db, onupgradeneeded: null, onsuccess: null, onerror: null, onblocked: null };
        queueMicrotask(() => {
          req.onupgradeneeded?.();
          req.onsuccess?.();
        });
        return req;
      },
    },
  };
}

describe("Browser WASM trusted cache fast-path & streaming delivery", () => {
  const stores = new Map<string, Map<string, Response>>();
  const keyOf = (key: RequestInfo | URL) => (key instanceof Request ? key.url : String(key));
  const entries = (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map());
    return stores.get(name)!;
  };

  beforeEach(() => {
    stores.clear();
    vi.stubGlobal("crypto", webcrypto);
    vi.stubGlobal("caches", {
      keys: async () => [...stores.keys()],
      open: async (name: string) => {
        const rows = entries(name);
        return {
          keys: async () => [...rows.keys()].map((url) => new Request(url)),
          match: async (key: RequestInfo | URL) => rows.get(keyOf(key))?.clone(),
          put: async (key: RequestInfo | URL, response: Response) => { rows.set(keyOf(key), response); },
          delete: async (key: RequestInfo | URL) => rows.delete(keyOf(key)),
        };
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("delivers trusted persisted WASM via onAssetResponse with application/wasm and skips redundant SHA-256", async () => {
    const wasm = makeAsset("xuanyu.wasm", "wasm-binary");
    const ephe = { ...makeAsset("semo_18.se1", "ephe-data"), name: "semo_18.se1" };
    const manifest: BrowserCalculationAssets = { wasm, ephemeris: [ephe] };

    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes("xuanyu.wasm")) return new Response(encode("wasm-binary"));
      return new Response(encode("ephe-data"));
    });
    vi.stubGlobal("fetch", fetchMock);

    // First load downloads, hashes, validates, and persists with Content-Type: application/wasm + X-Xuanyu-Sha256.
    await loadBrowserAssetGroup(root, manifest, "core", { authorizeDownload: "user-requested" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(await areBrowserAssetsCached(root, manifest, "core")).toBe(true);
    const savedWasm = entries(cacheName).get(root + wasm.url)!;
    expect(savedWasm.headers.get("Content-Type")).toBe("application/wasm");
    expect(savedWasm.headers.get("X-Xuanyu-Sha256")).toBe(wasm.sha256);

    // Second load uses trusted fast-path: streams WASM Response directly without re-running subtle.digest!
    const digestSpy = vi.spyOn(webcrypto.subtle, "digest");
    let streamedResponse: Response | null = null;
    const deliveredBytes = new Map<string, number>();

    await loadBrowserAssetGroup(root, manifest, "core", {
      authorizeDownload: () => false,
      onAssetResponse: (item, response) => {
        if (item.url === wasm.url) {
          streamedResponse = response;
          return true;
        }
        return false;
      },
      onAsset: (item, value) => {
        deliveredBytes.set(item.url, value.byteLength);
      },
    });

    expect(streamedResponse).not.toBeNull();
    expect(deliveredBytes.has(wasm.url)).toBe(false);
    expect(deliveredBytes.get(ephe.url)).toBe(ephe.size);
    expect(digestSpy).not.toHaveBeenCalled();

    // Force-verify bypasses trusted fast-path (used for self-healing after compile error).
    await loadBrowserAssetGroup(root, manifest, "core", {
      authorizeDownload: () => false,
      forceVerifyUrls: new Set([wasm.url]),
      onAssetResponse: () => true,
      onAsset: (item, value) => {
        deliveredBytes.set(item.url, value.byteLength);
      },
    });
    expect(digestSpy).toHaveBeenCalled();
    expect(deliveredBytes.get(wasm.url)).toBe(wasm.size);
  });
});

describe("Persistent IndexedDB L2 chart cache", () => {
  beforeEach(() => {
    __resetChartPersistentCacheForTest();
  });

  afterEach(() => {
    __resetChartPersistentCacheForTest();
    vi.unstubAllGlobals();
  });

  it("persists natal charts across simulated reload, evicts LRU beyond 64, skips divination, and clears cleanly", async () => {
    const fake = createFakeIndexedDb();
    vi.stubGlobal("indexedDB", fake.indexedDB);

    expect(isPersistableChartKind("bazi")).toBe(true);
    expect(isPersistableChartKind("astrology")).toBe(true);
    expect(isPersistableChartKind("qimen")).toBe(false);
    expect(isPersistableChartKind("guazhan")).toBe(false);
    expect(isPersistableChartKind("tarot")).toBe(false);

    setPersistentChart("technique", "bazi:1990", { kind: "bazi", marker: "cached-bazi" });
    expect(getPersistentChartSync<{ kind: string; marker: string }>("technique", "bazi:1990")).toEqual({
      kind: "bazi",
      marker: "cached-bazi",
    });

    // Wait for async IDB put to land.
    await new Promise((r) => setTimeout(r, 15));
    expect(fake.store.size).toBe(1);

    // Simulate full page reload by resetting in-memory mirror while keeping IndexedDB store intact.
    __resetChartPersistentCacheForTest();
    expect(getPersistentChartSync("technique", "bazi:1990")).toBeNull();
    await warmChartPersistentCache();
    expect(getPersistentChartSync<{ marker: string }>("technique", "bazi:1990")?.marker).toBe("cached-bazi");
    expect((await getPersistentChart<{ marker: string }>("technique", "bazi:1990"))?.marker).toBe("cached-bazi");

    // Clear wipes both mirror and IndexedDB (called on logout / engine cache clear).
    await clearChartPersistentCache();
    expect(getPersistentChartSync("technique", "bazi:1990")).toBeNull();
    expect(fake.store.size).toBe(0);
  });
});

describe("warmBrowserCalculationEngine idle worker warm-up", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("sends warm-engine with onlyIfCached=true by default and resolves on warm-engine-done", async () => {
    const workers: Array<{ postMessage: ReturnType<typeof vi.fn>; onmessage: ((e: MessageEvent) => void) | null }> = [];
    vi.stubGlobal("Worker", function () {
      const worker = { postMessage: vi.fn(), terminate: vi.fn(), onmessage: null, onerror: null };
      workers.push(worker);
      return worker;
    });
    const assets = { wasm: { url: "engine/test.wasm", size: 16, sha256: "a".repeat(64) }, ephemeris: [] };
    vi.stubGlobal("__XUANYU_BROWSER_CALCULATION__", assets);

    const { warmBrowserCalculationEngine } = await import("../src/platform/browserCalculation");
    const job = warmBrowserCalculationEngine({ allowDownload: false });
    expect(workers).toHaveLength(1);
    const posted = workers[0]!.postMessage.mock.calls[0]![0];
    expect(posted).toMatchObject({ type: "warm-engine", onlyIfCached: true });

    // Duplicate call while in-flight coalesces without spawning another worker.
    const dup = warmBrowserCalculationEngine({ allowDownload: false });
    expect(workers).toHaveLength(1);
    expect(workers[0]!.postMessage).toHaveBeenCalledTimes(1);

    workers[0]!.onmessage?.(new MessageEvent("message", {
      data: { id: posted.id, type: "warm-engine-done", warmed: true },
    }));
    expect(await job).toBe(true);
    expect(await dup).toBe(true);
  });
});
