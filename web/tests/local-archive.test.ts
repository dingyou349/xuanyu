import { afterEach, describe, expect, it, vi } from "vitest";
import { IDBFactory, IDBObjectStore, IDBDatabase as FakeDatabase } from "fake-indexeddb";
import type { Chart } from "../src/types";
import { createArchiveRepository, saveLocal, getLocal, listLocal } from "../src/archive/repository";

const chart: Chart = {
  kind: "bazi", name: "完整命盘",
  params: { date: "1990-01-02", time: "12:34:56", zone: "+08:00", latitude: 31.2,
    longitude: 121.5, gender: "male", hsys: 0, zodiacal: 0, options: { seed: 123, enabled: true } },
  coreVersion: "pinned-core-55c75c5", calculatedAt: "2026-10-02T04:05:06.123456Z",
  result: { nested: [{ stars: ["紫微", null, 0, false], random: { seed: 123, choices: [3, 1, 2] } }] },
};
function setup() {
  const indexedDB = new IDBFactory();
  return { indexedDB, repo: createArchiveRepository({ indexedDB }) };
}
async function readStores(indexedDB: IDBFactory) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("xuanyu.archives", 1);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<{ records: unknown[]; summaries: unknown[] }>((resolve, reject) => {
      const transaction = db.transaction(["records", "summaries"], "readonly");
      const records = transaction.objectStore("records").getAll();
      const summaries = transaction.objectStore("summaries").getAll();
      transaction.oncomplete = () => resolve({ records: records.result, summaries: summaries.result });
      transaction.onabort = () => reject(transaction.error);
    });
  } finally { db.close(); }
}
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("durable anonymous local archive", () => {
  it("preserves the full calculation after a new connection and repository instance", async () => {
    const { indexedDB, repo } = setup();
    const saved = await repo.saveLocal(chart, { recordType: "case", notes: "批注", settings: { nested: [false, 0, { seed: 123 }] } });
    expect(saved.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    expect(saved).toMatchObject({ formatVersion: 1, recordType: "case", notes: "批注" });
    // The predecessor's deliberate persisted whitelist order, independent of the caller's insertion order.
    const establishedProjection = { kind: chart.kind, name: chart.name, params: chart.params,
      coreVersion: chart.coreVersion, result: chart.result, calculatedAt: chart.calculatedAt };
    expect(JSON.stringify(saved.chart)).toBe(JSON.stringify(establishedProjection));
    const reopened = createArchiveRepository({ indexedDB });
    expect(await reopened.getLocal(saved.id)).toEqual(saved);
    expect((await reopened.getLocal(saved.id))?.chart).toEqual(chart);
    expect(JSON.stringify((await reopened.getLocal(saved.id))?.chart)).toBe(JSON.stringify(saved.chart));
    expect((await reopened.listLocal())[0].chart).not.toHaveProperty("calculationFormat");
    const stores = await readStores(indexedDB);
    expect(stores.records).toHaveLength(1);
    expect(stores.summaries).toHaveLength(1);
  });

  it("retains distinct calculation identities for same-input direction charts without changing ordinary charts", async () => {
    const { indexedDB, repo } = setup();
    const direction = { ...chart, kind: "astrology" as const };
    const first = await repo.saveLocal({ ...direction, calculationId: "native-generation-a" });
    const second = await repo.saveLocal({ ...direction, calculationId: "native-generation-b" });
    const ordinary = await repo.saveLocal(chart);
    const reopened = createArchiveRepository({ indexedDB });

    expect((await reopened.getLocal(first.id))?.chart).toMatchObject({
      params: direction.params, result: direction.result, calculationId: "native-generation-a",
    });
    expect((await reopened.getLocal(second.id))?.chart).toMatchObject({
      params: direction.params, result: direction.result, calculationId: "native-generation-b",
    });
    expect((await reopened.getLocal(ordinary.id))?.chart).not.toHaveProperty("calculationId");
  });

  it.each([undefined, null, "", 42, "x".repeat(161)])("rejects malformed calculation identity metadata %j", async (calculationId) => {
    const { repo } = setup();
    await expect(repo.saveLocal({ ...chart, calculationId } as unknown as Chart)).rejects.toThrow(/chart\.calculationId/);
  });

  it("needs no session and retains data through identity and logout changes", async () => {
    const { repo } = setup();
    const saved = await repo.saveLocal(chart);
    vi.stubGlobal("session", { user: { id: "first-account" } });
    expect(await repo.getLocal(saved.id)).toEqual(saved);
    vi.stubGlobal("session", null);
    expect(await repo.getLocal(saved.id)).toEqual(saved);
    expect(saved).toMatchObject({ recordType: "chart", notes: "", settings: {} });
  });

  it("resolves the default IndexedDB factory after module import and closes completed connections", async () => {
    const indexedDB = new IDBFactory();
    vi.stubGlobal("indexedDB", indexedDB);
    const saved = await saveLocal(chart);
    expect(await getLocal(saved.id)).toEqual(saved);
    expect(await listLocal()).toHaveLength(1);
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.deleteDatabase("xuanyu.archives");
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error("completed archive connection was left open"));
    });
    expect(await listLocal()).toEqual([]);
    vi.stubGlobal("indexedDB", undefined);
    await expect(saveLocal(chart)).rejects.toThrow(/IndexedDB.*unavailable/i);
  });

  it("generates durable UUIDs when WebView exposes getRandomValues without randomUUID", async () => {
    vi.stubGlobal("crypto", { getRandomValues: crypto.getRandomValues.bind(crypto) });
    const { repo } = setup();
    const first = await repo.saveLocal(chart);
    const second = await repo.saveLocal(chart);
    expect(first.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    expect(first.id).not.toBe(second.id);
    expect(await repo.getLocal(first.id)).toEqual(first);
  });

  it("searches all notes and kind while reading only summaries without result or raw", async () => {
    const { repo } = setup();
    const saved = await repo.saveLocal(chart, { notes: "a".repeat(600) + "远端搜索词" });
    const transaction = FakeDatabase.prototype.transaction;
    vi.spyOn(FakeDatabase.prototype, "transaction").mockImplementation(function(this: IDBDatabase, ...args) {
      const names = typeof args[0] === "string" ? [args[0]] : Array.from(args[0]);
      if (names.includes("records")) throw new Error("listing accessed full calculations");
      return transaction.apply(this, args);
    });
    const summaries = await repo.listLocal("远端搜索词");
    expect(summaries).toHaveLength(1);
    expect(summaries[0]).toMatchObject({ id: saved.id, name: "完整命盘", kind: "bazi", recordType: "chart" });
    expect(summaries[0].notesPreview.length).toBeLessThan(600);
    expect(JSON.stringify(summaries[0])).not.toContain('"result"');
    expect(JSON.stringify(summaries[0])).not.toContain('"raw"');
    expect(await repo.listLocal("BAZI")).toHaveLength(1);
    expect(await repo.listLocal("完整")).toHaveLength(1);
    expect(await repo.listLocal("不匹配")).toHaveLength(0);
  });

  it("rejects a real request ConstraintError and rolls back the records and summaries", async () => {
    const indexedDB = new IDBFactory();
    const db = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open("xuanyu.archives", 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore("records", { keyPath: "id" });
        const summaries = request.result.createObjectStore("summaries", { keyPath: "id" });
        summaries.createIndex("legacyIdentity", "legacyIdentity");
        summaries.createIndex("uniqueName", "name", { unique: true });
      };
      request.onsuccess = () => resolve(request.result);
    });
    db.close();
    const repo = createArchiveRepository({ indexedDB });
    const first = await repo.saveLocal(chart);
    await expect(repo.saveLocal(chart)).rejects.toThrow(/ConstraintError/i);
    const stores = await readStores(indexedDB);
    expect(stores.records).toEqual([first]);
    expect(stores.summaries).toHaveLength(1);
  });

  it("updates metadata atomically, preserves the calculation, and sorts by latest update", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-02T00:00:00Z"));
    const { repo } = setup();
    const first = await repo.saveLocal(chart);
    vi.setSystemTime(new Date("2026-10-02T01:00:00Z"));
    const second = await repo.saveLocal({ ...chart, name: "第二盘" });
    expect((await repo.listLocal()).map((row: { id: string }) => row.id)).toEqual([second.id, first.id]);
    vi.setSystemTime(new Date("2026-10-02T02:00:00Z"));
    const updated = await repo.updateLocal(first.id, { name: "改名", notes: "新批注" });
    expect(updated).toMatchObject({ name: "改名", notes: "新批注", createdAt: first.createdAt });
    expect(updated.chart).toEqual(chart);
    expect((await repo.listLocal()).map((row: { id: string }) => row.id)).toEqual([first.id, second.id]);
    expect(await repo.listLocal("新批注")).toHaveLength(1);
    // @ts-expect-error explicit null updates must fail before any transaction writes
    await expect(repo.updateLocal(first.id, { notes: null })).rejects.toThrow(/notes/i);
    await repo.deleteLocal(first.id);
    expect(await repo.getLocal(first.id)).toBeUndefined();
    expect(await repo.listLocal()).toHaveLength(1);
    await expect(repo.updateLocal(first.id, { notes: "missing" })).rejects.toThrow(/not found/i);
  });

  it("waits for commit and rejects an abort even after write requests succeed", async () => {
    const { indexedDB, repo } = setup();
    const put = IDBObjectStore.prototype.put;
    vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(function(this: IDBObjectStore, ...args) {
      const request = put.apply(this, args);
      if (this.name === "summaries") request.addEventListener("success", () => this.transaction.abort());
      return request;
    });
    await expect(repo.saveLocal(chart)).rejects.toThrow(/abort/i);
    expect(await readStores(indexedDB)).toEqual({ records: [], summaries: [] });
  });

  it("rejects quota-like failures without either half of a record", async () => {
    const { indexedDB, repo } = setup();
    const put = IDBObjectStore.prototype.put;
    vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(function(this: IDBObjectStore, ...args) {
      if (this.name === "summaries") throw new DOMException("storage full", "QuotaExceededError");
      return put.apply(this, args);
    });
    await expect(repo.saveLocal(chart)).rejects.toThrow(/QuotaExceededError.*storage full/i);
    expect(await readStores(indexedDB)).toEqual({ records: [], summaries: [] });
  });

  it("validates the entire import before any write", async () => {
    const { indexedDB, repo } = setup();
    const saved = await repo.saveLocal(chart);
    await repo.deleteLocal(saved.id);
    await expect(repo.importLocal([saved, { ...saved, id: "not-a-uuid" }])).rejects.toThrow(/id.*UUID/i);
    expect(await readStores(indexedDB)).toEqual({ records: [], summaries: [] });
  });

  it("skips identical IDs semantically and reports conflicts without overwriting", async () => {
    const { repo } = setup();
    const saved = await repo.saveLocal(chart, { settings: { b: { flag: true }, a: 1 } });
    const identical = { ...saved, settings: { a: 1, b: { flag: true } } };
    expect(await repo.importLocal([identical])).toMatchObject({ imported: 0, skipped: 1, conflicts: [], total: 1 });
    const result = await repo.importLocal([{ ...saved, notes: "conflict" }]);
    expect(result).toMatchObject({ imported: 0, skipped: 0, conflicts: [{ id: saved.id, reason: "id" }], total: 1 });
    expect(await repo.getLocal(saved.id)).toEqual(saved);
    const newId = "33333333-3333-4333-8333-333333333333";
    const repeated = await repo.importLocal([{ ...saved, id: newId }, { ...saved, id: newId }, { ...saved, id: newId, notes: "different" }]);
    expect(repeated).toMatchObject({ imported: 1, skipped: 1, conflicts: [{ id: newId, reason: "id" }], total: 2 });
  });

  it("rejects ambiguous active and trash copies of an ID before importing either", async () => {
    const { repo } = setup();
    const saved = await repo.saveLocal(chart);
    const active = { ...saved, id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" };
    const trash = { ...active, deletedAt: "2026-10-03T00:00:00.000Z" };
    await expect(repo.importLocal([active, trash])).rejects.toThrow(/同编号/);
    await expect(repo.importLocal([active, { ...active, id: active.id.toUpperCase() }])).rejects.toThrow(/同编号/);
    expect(await repo.getAllLocal()).toEqual([saved]);
  });

  it("bounds notes by Unicode codepoints and rejects oversized settings and results", async () => {
    const { repo } = setup();
    await expect(repo.saveLocal(chart, { notes: "🪐".repeat(20000) })).resolves.toMatchObject({ notes: "🪐".repeat(20000) });
    await expect(repo.saveLocal(chart, { notes: "🪐".repeat(20001) })).rejects.toThrow(/notes/i);
    await expect(repo.saveLocal(chart, { name: "x".repeat(81) })).rejects.toThrow(/name/i);
    await expect(repo.saveLocal(chart, { settings: { big: "x".repeat(256 * 1024) } })).rejects.toThrow(/settings/i);
    await expect(repo.saveLocal({ ...chart, result: { big: "x".repeat(8 * 1024 * 1024) } })).rejects.toThrow(/result/i);
    await expect(repo.saveLocal(chart, { settings: { undefinedValue: undefined } })).rejects.toThrow(/JSON/i);
    // @ts-expect-error malformed runtime metadata must be rejected
    await expect(repo.saveLocal(chart, { recordType: "other" })).rejects.toThrow(/recordType/i);
    // @ts-expect-error an explicit null override is not a JSON settings object
    await expect(repo.saveLocal(chart, { settings: null })).rejects.toThrow(/settings/i);
    expect(await repo.listLocal()).toHaveLength(1);
  });

  it("preserves valid deeply nested JSON settings while rejecting cyclic data", async () => {
    const { repo } = setup();
    let nested: Record<string, unknown> = { leaf: [0, false, null, "深层"] };
    for (let depth = 0; depth < 150; depth++) nested = { child: nested };
    const saved = await repo.saveLocal(chart, { settings: nested });
    expect((await repo.getLocal(saved.id))?.settings).toEqual(nested);
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    await expect(repo.saveLocal(chart, { settings: cyclic })).rejects.toThrow(/acyclic JSON/i);
  });

  it("bounds import count and total UTF-8 bytes before opening a transaction", async () => {
    const { repo } = setup();
    const saved = await repo.saveLocal(chart);
    await expect(repo.importLocal(Array(1001).fill(saved))).rejects.toThrow(/1000/);
    const large = { ...saved, legacy: { format: "original", raw: "x".repeat(6 * 1024 * 1024), unmappedFields: [] } };
    await expect(repo.importLocal(Array(9).fill(large))).rejects.toThrow(/50 MiB/);
    expect(await repo.listLocal()).toHaveLength(1);
  });

  it("reports open failures and never degrades to memory", async () => {
    const indexedDB = new IDBFactory();
    const newer = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open("xuanyu.archives", 2);
      request.onsuccess = () => resolve(request.result);
    });
    newer.close();
    await expect(createArchiveRepository({ indexedDB }).saveLocal(chart)).rejects.toThrow(/open.*VersionError/i);
    const denied = new IDBFactory();
    vi.spyOn(denied, "open").mockImplementation(() => { throw new DOMException("denied", "SecurityError"); });
    await expect(createArchiveRepository({ indexedDB: denied }).saveLocal(chart)).rejects.toThrow(/SecurityError.*denied/i);
  });

  it("rejects a blocked open and closes any later successful connection", async () => {
    const indexedDB = new IDBFactory();
    const open = indexedDB.open.bind(indexedDB);
    const block = vi.spyOn(indexedDB, "open").mockImplementation((name, version) => {
      const request = open(name, version);
      queueMicrotask(() => request.onblocked?.({} as IDBVersionChangeEvent));
      return request;
    });
    await expect(createArchiveRepository({ indexedDB }).saveLocal(chart)).rejects.toThrow(/open blocked/i);
    block.mockRestore();
    expect(await readStores(indexedDB)).toEqual({ records: [], summaries: [] });
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.deleteDatabase("xuanyu.archives");
      request.onsuccess = () => resolve();
      request.onblocked = () => reject(new Error("late connection was not closed"));
      request.onerror = () => reject(request.error);
    });
  });
});
