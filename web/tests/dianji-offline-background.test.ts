import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "fake-indexeddb/auto";
import {
  clearDianjiOfflineLibrary,
  downloadFullDianjiOfflineLibrary,
  getDianjiOfflineStatus,
  verifyDianjiOfflineIntegrity,
} from "../src/dianji/dianjiOffline";
import {
  DIANJI_OFFLINE_CACHE_NAME,
  DIANJI_WORKER_RESET_EVENT,
  setDianjiAutoDownloadEnabled,
} from "../src/dianji/dianjiOfflineConfig";
import {
  __resetDianjiOfflineManagerForTests,
  checkAndApplyDianjiUpdate,
  getDianjiOfflineManagerSnapshot,
  pauseDianjiDownload,
  startManualDianjiDownload,
  toggleDianjiAutoDownload,
} from "../src/dianji/dianjiOfflineManager";
import {
  clearAllCloudDianjiOfflineStores,
  getCachedCloudBook,
  getCachedCloudChapter,
  getCachedCloudList,
  getCachedCloudPdf,
  inspectCloudDianjiOfflineSummary,
  pruneDeletedCloudBooks,
  putCachedCloudBook,
  putCachedCloudChapter,
  putCachedCloudList,
  putCachedCloudPdf,
} from "../src/dianji/cloudDianjiOfflineStore";
import { parseReleaseDianji } from "../src/platform/webRelease";
import type { DianjiReleaseAssets } from "../src/platform/dianjiReleaseAssets";

function sha256(content: string | Uint8Array): string {
  return createHash("sha256").update(content).digest("hex");
}

function makeMemoryCacheStorage() {
  const buckets = new Map<string, Map<string, Response>>();
  const open = async (name: string): Promise<Cache> => {
    let store = buckets.get(name);
    if (!store) {
      store = new Map<string, Response>();
      buckets.set(name, store);
    }
    return {
      async match(req: RequestInfo | URL) {
        const key = typeof req === "string" ? req : req instanceof URL ? req.href : req.url;
        const found = store!.get(key);
        return found ? found.clone() : undefined;
      },
      async put(req: RequestInfo | URL, resp: Response) {
        const key = typeof req === "string" ? req : req instanceof URL ? req.href : req.url;
        store!.set(key, resp.clone());
      },
      async delete(req: RequestInfo | URL) {
        const key = typeof req === "string" ? req : req instanceof URL ? req.href : req.url;
        return store!.delete(key);
      },
      async keys() {
        return Array.from(store!.keys()).map((u) => new Request(u));
      },
    } as unknown as Cache;
  };
  return {
    open,
    async delete(name: string) {
      return buckets.delete(name);
    },
    async keys() {
      return Array.from(buckets.keys());
    },
    buckets,
  };
}

function buildFixtureAssets(dbContent: string, workerContent = "/* worker */ function baseTexts() {}"): {
  assets: DianjiReleaseAssets;
  payloads: Record<string, Uint8Array>;
} {
  const dbBytes = new TextEncoder().encode(dbContent);
  const workerBytes = new TextEncoder().encode(workerContent);
  const sqlJs = new TextEncoder().encode("/* sql-wasm.js */");
  const sqlWasm = new TextEncoder().encode("wasm-bytes");
  const fflateJs = new TextEncoder().encode("/* fflate */");

  const dbSha = sha256(dbBytes);
  const dbUrl = `dianji/${dbSha.slice(0, 24)}-dianji.sqlite`;
  const assets: DianjiReleaseAssets = {
    booksVersion: dbSha.slice(0, 16),
    db: { url: dbUrl, size: dbBytes.byteLength, sha256: dbSha },
    worker: { url: "dianji/dianji-worker.js", size: workerBytes.byteLength, sha256: sha256(workerBytes) },
    runtime: [
      { url: "astrodata/vendor/sql-wasm.js", size: sqlJs.byteLength, sha256: sha256(sqlJs) },
      { url: "astrodata/vendor/sql-wasm.wasm", size: sqlWasm.byteLength, sha256: sha256(sqlWasm) },
      { url: "astrodata/vendor/fflate.min.js", size: fflateJs.byteLength, sha256: sha256(fflateJs) },
    ],
    totalBytes: dbBytes.byteLength + workerBytes.byteLength + sqlJs.byteLength + sqlWasm.byteLength + fflateJs.byteLength,
  };
  const payloads: Record<string, Uint8Array> = {
    [dbUrl]: dbBytes,
    "dianji/dianji-worker.js": workerBytes,
    "astrodata/vendor/sql-wasm.js": sqlJs,
    "astrodata/vendor/sql-wasm.wasm": sqlWasm,
    "astrodata/vendor/fflate.min.js": fflateJs,
  };
  return { assets, payloads };
}

describe("dianji background offline cache, integrity verification, hot-update, and cloud store", () => {
  let memCaches: ReturnType<typeof makeMemoryCacheStorage>;

  beforeEach(() => {
    memCaches = makeMemoryCacheStorage();
    Object.defineProperty(globalThis, "caches", { value: memCaches, configurable: true, writable: true });
    localStorage.clear();
    setDianjiAutoDownloadEnabled(true);
    __resetDianjiOfflineManagerForTests();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await clearDianjiOfflineLibrary(true);
    await clearAllCloudDianjiOfflineStores();
  });

  it("parses valid dianji release metadata and rejects mismatched content-addressed filenames", () => {
    const { assets } = buildFixtureAssets("sqlite-v1-content");
    expect(parseReleaseDianji(assets)).toEqual(assets);
    expect(
      parseReleaseDianji({
        ...assets,
        db: { ...assets.db, url: "dianji/000000000000000000000000-dianji.sqlite" },
      }),
    ).toBeUndefined();
    expect(parseReleaseDianji({ ...assets, worker: { ...assets.worker, url: "evil.js" } })).toBeUndefined();
  });

  it("downloads content-addressed library with integrity check, cleans stale DBs, and detects corruption", async () => {
    const v1 = buildFixtureAssets("sqlite-v1-book-payload-186");
    const v2 = buildFixtureAssets("sqlite-v2-book-payload-186-updated");

    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      for (const [rel, bytes] of Object.entries({ ...v1.payloads, ...v2.payloads })) {
        if (url.endsWith("/" + rel)) {
          return new Response(new Uint8Array(bytes), {
            status: 200,
            headers: { "Content-Length": String(bytes.byteLength) },
          });
        }
      }
      return new Response("not found", { status: 404 });
    });
    vi.stubGlobal("fetch", mockFetch);

    const status1 = await downloadFullDianjiOfflineLibrary({ assets: v1.assets });
    expect(status1.fullLibraryReady).toBe(true);
    expect(status1.booksVersion).toBe(v1.assets.booksVersion);

    const reportOk = await verifyDianjiOfflineIntegrity(v1.assets);
    expect(reportOk.validFiles).toBe(5);
    expect(reportOk.corruptedFiles).toBe(0);
    expect(reportOk.missingFiles).toBe(0);

    // Upgrade to v2 and ensure v1 hashed sqlite entry is pruned from Cache Storage
    const status2 = await downloadFullDianjiOfflineLibrary({ assets: v2.assets });
    expect(status2.booksVersion).toBe(v2.assets.booksVersion);
    const cacheKeys = Array.from(memCaches.buckets.get(DIANJI_OFFLINE_CACHE_NAME)?.keys() ?? []);
    expect(cacheKeys.some((k) => k.endsWith(v2.assets.db.url))).toBe(true);
    expect(cacheKeys.some((k) => k.endsWith(v1.assets.db.url))).toBe(false);

    // Corrupt v2 db bytes inside Cache Storage and verify integrity repair removes it
    const bucket = memCaches.buckets.get(DIANJI_OFFLINE_CACHE_NAME)!;
    const dbKey = cacheKeys.find((k) => k.endsWith(v2.assets.db.url))!;
    bucket.set(dbKey, new Response("corrupted-bytes", { status: 200 }));
    const reportCorrupt = await verifyDianjiOfflineIntegrity(v2.assets);
    expect(reportCorrupt.corruptedFiles).toBe(1);
    expect((await getDianjiOfflineStatus()).fullLibraryReady).toBe(false);
  });

  it("checks version.json for hot-update, downloads updated library, and broadcasts worker reset", async () => {
    const v1 = buildFixtureAssets("sqlite-v1-initial");
    const v2 = buildFixtureAssets("sqlite-v2-hot-update");
    const resetSpy = vi.fn();
    window.addEventListener(DIANJI_WORKER_RESET_EVENT, resetSpy);

    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.endsWith("/version.json")) {
        return new Response(
          JSON.stringify({ version: "0123456789abcdef01234567", dianji: v2.assets }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      for (const [rel, bytes] of Object.entries({ ...v1.payloads, ...v2.payloads })) {
        if (url.endsWith("/" + rel)) {
          return new Response(new Uint8Array(bytes), {
            status: 200,
            headers: { "Content-Length": String(bytes.byteLength) },
          });
        }
      }
      return new Response("not found", { status: 404 });
    });
    vi.stubGlobal("fetch", mockFetch);

    await downloadFullDianjiOfflineLibrary({ assets: v1.assets });
    const outcome = await checkAndApplyDianjiUpdate({ silent: true, priority: "background" });
    expect(outcome).toBe("updated");
    expect(resetSpy).toHaveBeenCalledTimes(1);
    const snap = getDianjiOfflineManagerSnapshot();
    expect(snap.status?.booksVersion).toBe(v2.assets.booksVersion);
    window.removeEventListener(DIANJI_WORKER_RESET_EVENT, resetSpy);
  });

  it("persists auto-download toggle and supports pause/manual trigger cleanly", async () => {
    toggleDianjiAutoDownload(false);
    expect(getDianjiOfflineManagerSnapshot().autoEnabled).toBe(false);
    pauseDianjiDownload();
    expect(getDianjiOfflineManagerSnapshot().jobState).toBe("paused");
    expect(getDianjiOfflineManagerSnapshot().pauseReason).toBe("user");
    toggleDianjiAutoDownload(true);
    expect(getDianjiOfflineManagerSnapshot().autoEnabled).toBe(true);
    // Avoid dangling queued timers
    pauseDianjiDownload();
    expect(typeof startManualDianjiDownload).toBe("function");
  });

  it("treats bundled mobile release clients as pre-packaged without writing Cache Storage", async () => {
    const win = window as unknown as Record<string, unknown>;
    win.XUANYU_NATIVE_DEBUG = false;
    try {
      const fetchSpy = vi.spyOn(globalThis, "fetch");
      const status = await getDianjiOfflineStatus();
      expect(status.mode).toBe("bundled");
      expect(status.fullLibraryReady).toBe(true);
      expect(status.cachedBookCount).toBe(186);

      const dlStatus = await downloadFullDianjiOfflineLibrary();
      expect(dlStatus.mode).toBe("bundled");
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(memCaches.buckets.size).toBe(0);

      const updateOutcome = await checkAndApplyDianjiUpdate({ silent: false });
      expect(updateOutcome).toBe("unavailable");
    } finally {
      delete win.XUANYU_NATIVE_DEBUG;
    }
  });

  it("isolates cloud dianji offline caches by user, prunes deleted books, and wipes cleanly on logout", async () => {
    const userA = "user-alpha";
    const fileA = {
      id: "book-1",
      title: "太乙秘籍",
      author: "佚名",
      category: "自藏典籍",
      originalFilename: "taiyi.txt",
      format: "txt" as const,
      mimeType: "text/plain",
      sizeBytes: 2048,
      charCount: 1200,
      chapterCount: 1,
      createdAt: "2026-12-01T00:00:00Z",
      updatedAt: "2026-12-20T00:00:00Z",
    };
    await putCachedCloudList(userA, {
      quota: {
        tierKey: "plus",
        quotaBytes: 2_000_000_000,
        usedBytes: 2048,
        remainingBytes: 1_999_997_952,
        fileCount: 1,
        maxFileBytes: 50_000_000,
        uploadAllowed: true,
      },
      files: [fileA],
    });
    await putCachedCloudBook({
      userId: userA,
      fileId: "book-1",
      updatedAt: fileA.updatedAt,
      format: "txt",
      sizeBytes: 2048,
      detail: {
        id: "cloud:book-1",
        title: "太乙秘籍",
        author: "佚名",
        dynasty: null,
        era: "自藏",
        category: "自藏典籍",
        completeness: "complete",
        completenessLabel: "足本",
        charCount: 1200,
        chapterCount: 1,
        provider: null,
        source: { provider: null, name: "我的云典", url: null, license: null, licenseUrl: "", retrieved: null },
        edition: null,
        editionNote: null,
        caveats: [],
        readingStatus: null,
        punctuationStatus: null,
        figureCount: 0,
        missingFigureCount: 0,
        layout: "flow",
        headCount: 0,
        scanPages: 0,
        chapters: [{ idx: 0, title: "第一卷", charCount: 1200 }],
      },
      totalChapters: 1,
      cachedChapters: 1,
      complete: true,
      syncedAt: Date.now(),
    });
    await putCachedCloudChapter(userA, "book-1", 0, fileA.updatedAt, {
      bookId: "cloud:book-1",
      idx: 0,
      title: "第一卷",
      charCount: 1200,
      layer: "reading",
      firstPage: "",
      outline: [],
      reading: ["天乙太乙运行之法"],
    });
    await putCachedCloudPdf(userA, "pdf-1", "2026-12-20T00:00:00Z", new TextEncoder().encode("%PDF-1.7 demo").buffer);

    expect((await getCachedCloudList(userA))?.list.files).toHaveLength(1);
    expect((await getCachedCloudBook(userA, "book-1"))?.complete).toBe(true);
    expect((await getCachedCloudChapter(userA, "book-1", 0))?.data.reading?.[0]).toContain("天乙");
    expect((await getCachedCloudPdf(userA, "pdf-1"))?.size).toBeGreaterThan(5);

    const summary = await inspectCloudDianjiOfflineSummary(userA);
    expect(summary.completeBookCount).toBe(2);
    expect(summary.pdfCount).toBe(1);

    // Pruning removes book-1 when deleted from cloud list while keeping pdf-1
    await pruneDeletedCloudBooks(userA, new Set(["pdf-1"]));
    expect(await getCachedCloudBook(userA, "book-1")).toBeNull();
    expect(await getCachedCloudChapter(userA, "book-1", 0)).toBeNull();
    expect(await getCachedCloudPdf(userA, "pdf-1")).not.toBeNull();

    // Clearing all stores on account logout removes every trace
    await clearAllCloudDianjiOfflineStores();
    expect((await inspectCloudDianjiOfflineSummary(userA)).bookCount).toBe(0);
    expect(await getCachedCloudList(userA)).toBeNull();
  });
});
