import { afterEach, describe, expect, it, vi } from "vitest";
import { IDBFactory, IDBObjectStore } from "fake-indexeddb";
import { createHttpArchiveRepository } from "../src/archive/httpRepository";
import type { SavedCalculation } from "../src/types";

const chart: SavedCalculation = {
  kind: "qimen",
  name: "测试盘",
  params: {
    date: "1990-01-01", time: "12:00:00", zone: "+08:00",
    latitude: 30, longitude: 120, gender: "male",
  },
  coreVersion: "rust-engine",
  result: { pan: "结果" },
  calculatedAt: "2026-10-21T04:00:00.000Z",
} as SavedCalculation;

const record = {
  formatVersion: 1,
  id: "11111111-1111-4111-8111-111111111111",
  createdAt: "2026-10-21T04:00:00.000Z",
  updatedAt: "2026-10-21T04:00:00.000Z",
  recordType: "chart",
  name: "测试盘",
  kind: "qimen",
  notes: "",
  settings: {},
  tags: [],
  pinned: false,
  group: "",
  memos: {},
  deletedAt: null,
  chart,
};

interface Call { url: string; method: string; body: unknown }

function mockFetch(handler: (call: Call) => { status?: number; body: unknown }) {
  const calls: Call[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const call = {
      url: String(input),
      method: init?.method ?? "GET",
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    };
    calls.push(call);
    const result = handler(call);
    return new Response(JSON.stringify(result.body), {
      status: result.status ?? 200,
      headers: { "Content-Type": "application/json" },
    });
  }));
  return calls;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("browser archive handoff", () => {
  const bridgeKey = "xuanyu.archive.sqliteBridge.v1:handoff-test";
  const pendingKey = "xuanyu.archive.browserEditsPending.v1";

  async function openBrowserArchive() {
    vi.resetModules();
    vi.doMock("../src/storage/serviceStorage", () => ({
      getLocalStorageIdentity: () => "handoff-test",
      getLocalStorageMode: () => "sqlite",
      probeLocalStorage: async () => true,
    }));
    vi.stubGlobal("indexedDB", new IDBFactory());
    vi.stubGlobal("navigator", { locks: { request: (_name: string, callback: () => unknown) => callback() } });
    const state = await import("../src/archive/repository");
    return { ...state, browser: state.createArchiveRepository() };
  }

  afterEach(() => {
    localStorage.removeItem(bridgeKey);
    localStorage.removeItem(pendingKey);
    vi.restoreAllMocks();
    vi.doUnmock("../src/storage/serviceStorage");
  });

  it.each([false, true])("keeps recoverable history at first handoff (trashed: %s)", async (trashed) => {
    const { browser, archiveRepository, getArchiveStorageMode, getArchiveStorageWarning } = await openBrowserArchive();
    const saved = await browser.saveLocal(chart);
    await browser.updateLocal(saved.id, { name: "改名" });
    if (trashed) await browser.deleteLocal(saved.id);
    const calls = mockFetch(() => ({ body: { imported: 1, skipped: 0, conflicts: [], total: 1 } }));

    const versions = await archiveRepository.listVersionsLocal(saved.id);
    expect(versions.map(({ record }) => record.name)).toEqual([saved.name]);
    if (trashed) await archiveRepository.restoreLocal(saved.id);
    expect((await archiveRepository.rollbackLocal(saved.id, versions[0].versionId)).name).toBe(saved.name);
    expect(getArchiveStorageMode()).toBe("indexeddb");
    expect(getArchiveStorageWarning()).toContain("历史修改记录");
    expect(localStorage.getItem(bridgeKey)).toBeNull();
    expect(calls).toEqual([]);
  });

  it("refuses a pending handoff when the record committed but its version still needs settlement", async () => {
    const { browser, archiveRepository, switchArchiveToSqlite, getArchiveStorageMode, getArchiveStorageWarning } = await openBrowserArchive();
    const saved = await browser.saveLocal(chart);
    const put = IDBObjectStore.prototype.put;
    const failSettlement = vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(function (this: IDBObjectStore, ...args) {
      if (this.name === "versions") throw new DOMException("storage full", "QuotaExceededError");
      return put.apply(this, args);
    });
    await browser.updateLocal(saved.id, { name: "变更已提交" });
    failSettlement.mockRestore();
    localStorage.setItem(bridgeKey, "1");
    localStorage.setItem(pendingKey, "synthetic-pending");
    const calls = mockFetch(() => ({ body: [] }));

    expect((await archiveRepository.listVersionsLocal(saved.id))[0].record.name).toBe(saved.name);
    expect(getArchiveStorageWarning()).toContain("历史修改记录");
    await expect(switchArchiveToSqlite("synthetic-pending")).rejects.toThrow(/历史修改记录/);
    expect(localStorage.getItem(pendingKey)).toBe("synthetic-pending");
    expect((await archiveRepository.getLocal(saved.id))?.name).toBe("变更已提交");
    expect(getArchiveStorageMode()).toBe("indexeddb");
    expect(calls).toEqual([]);
  });

  it("migrates when the only staged version belongs to an uncommitted edit", async () => {
    const { browser, resolveArchiveRepository, getArchiveStorageMode } = await openBrowserArchive();
    const saved = await browser.saveLocal(chart);
    const put = IDBObjectStore.prototype.put;
    const deleteEntry = IDBObjectStore.prototype.delete;
    vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(function (this: IDBObjectStore, ...args) {
      if (this.name === "records") throw new DOMException("storage full", "QuotaExceededError");
      return put.apply(this, args);
    });
    vi.spyOn(IDBObjectStore.prototype, "delete").mockImplementation(function (this: IDBObjectStore, ...args) {
      if (this.name === "versions") throw new DOMException("storage unavailable", "InvalidStateError");
      return deleteEntry.apply(this, args);
    });
    await expect(browser.updateLocal(saved.id, { name: "未提交" })).rejects.toThrow(/storage full/);
    vi.restoreAllMocks();
    expect(await browser.listVersionsLocal(saved.id)).toEqual([]);
    const calls = mockFetch(() => ({ body: { imported: 1, skipped: 0, conflicts: [], total: 1 } }));

    await resolveArchiveRepository();
    expect(getArchiveStorageMode()).toBe("sqlite");
    expect(localStorage.getItem(bridgeKey)).toBe("1");
    expect(calls).toEqual([expect.objectContaining({
      method: "POST", url: expect.stringContaining("/archives/import"),
      body: { records: [expect.objectContaining({ id: saved.id, name: saved.name })] },
    })]);
  });

  it("keeps a completed SQLite handoff authoritative in the absence of pending browser edits", async () => {
    const { browser, archiveRepository, getArchiveStorageMode } = await openBrowserArchive();
    const saved = await browser.saveLocal(chart);
    await browser.updateLocal(saved.id, { name: "保留的浏览器副本" });
    localStorage.setItem(bridgeKey, "1");
    const calls = mockFetch(() => ({ body: { items: [{ ...record, notesPreview: "" }], total: 1, nextCursor: null } }));

    expect((await archiveRepository.listLocal()).map(({ id }) => id)).toEqual([record.id]);
    expect(getArchiveStorageMode()).toBe("sqlite");
    expect(calls).toHaveLength(1);
  });
});

describe("SQLite HTTP archive repository", () => {
  it("maps save/list/update/import to the service contract", async () => {
    const calls = mockFetch((call) => {
      if (call.url.includes("/archives?") && call.method === "GET")
        return { body: { items: [{ ...record, notesPreview: "" }], total: 1, nextCursor: null } };
      if (call.url.endsWith("/archives/import")) return {
        body: { imported: 1, skipped: 0, conflicts: [], total: 1, warnings: [] },
      };
      if (call.method === "PATCH") return { body: { ...record, name: "改名" } };
      return { body: record };
    });
    const repository = createHttpArchiveRepository();
    await repository.saveLocal(chart, { name: "测试盘" });
    const saved = calls.find((call) => call.method === "POST" && call.url.endsWith("/archives"));
    expect(saved?.body).toMatchObject({
      recordType: "chart", name: "测试盘", kind: "qimen", chart: { kind: "qimen" },
    });
    expect((saved?.body as any).chart.result).toEqual({ pan: "结果" });

    const list = await repository.listLocal({ search: "测试", tags: ["工作"] });
    expect(list).toHaveLength(1);
    expect(calls.at(-1)?.url).toContain("search=%E6%B5%8B%E8%AF%95");
    expect(calls.at(-1)?.url).toContain("tags=%E5%B7%A5%E4%BD%9C");
    expect(calls.at(-1)?.url).toContain("limit=200");

    const updated = await repository.updateLocal(record.id, { name: "改名" });
    expect(updated.name).toBe("改名");
    const patch = calls.find((call) => call.method === "PATCH");
    expect(patch?.body).toEqual({ name: "改名" });

    const imported = await repository.importLocal([record as any]);
    expect(imported).toEqual({ imported: 1, skipped: 0, conflicts: [], total: 1 });
  });

  it("treats a missing record as undefined and maps export/versions", async () => {
    mockFetch((call) => {
      if (call.url.includes("/backups/export")) return { body: { records: [record] } };
      if (call.url.includes("/versions")) return {
        body: [{
          versionId: "22222222-2222-4222-8222-222222222222",
          recordId: record.id, seq: 2, savedAt: record.updatedAt, record,
        }],
      };
      return { status: 404, body: { code: "NOT_FOUND", message: "archive not found" } };
    });
    const repository = createHttpArchiveRepository();
    expect(await repository.getLocal(record.id)).toBeUndefined();
    expect((await repository.getAllLocal())[0].id).toBe(record.id);
    const versions = await repository.listVersionsLocal(record.id);
    expect(versions[0].seq).toBe(2);
  });

  it("surfaces server errors instead of returning an empty success", async () => {
    mockFetch(() => ({ status: 503, body: { code: "DB_BUSY", message: "database is locked" } }));
    const repository = createHttpArchiveRepository();
    await expect(repository.listLocal()).rejects.toThrow(/database is locked/);
  });

  it("reads the entire repository including trash even when a complete backup would be too large", async () => {
    const trashed = { ...record, deletedAt: "2026-10-22T04:00:00.000Z" };
    const records = Array.from({ length: 1000 }, (_, i) => ({
      ...record, id: `${i.toString(16).padStart(8, "0")}-0000-4000-8000-000000000000`,
    }));
    mockFetch(({ url }) => {
      if (url.endsWith("/backups/export?format=records")) return { body: { records: [...records, trashed] } };
      if (url.endsWith("/backups/export")) return { status: 413, body: { code: "EXPORT_LIMIT_EXCEEDED" } };
      return { body: trashed };
    });
    const repository = createHttpArchiveRepository();
    await expect(repository.getLocal(record.id)).resolves.toBeUndefined();
    expect(await repository.getAllLocal()).toEqual([...records, trashed]);
  });

  it("rejects successful HTTP responses that omit records or fail to acknowledge every import", async () => {
    mockFetch(({ url }) => ({ body: url.endsWith("/archives/import")
      ? { imported: 0, skipped: 0, conflicts: [], total: 0 }
      : { status: "ok" } }));
    const repository = createHttpArchiveRepository();
    await expect(repository.importLocal([record as any])).rejects.toThrow(/未确认全部/);
    await expect(repository.getAllLocal()).rejects.toThrow(/备份数据/);
    await expect(repository.listLocal()).rejects.toThrow(/档案列表/);
  });
});
