/** Capability suite; original regression sections are tracked in scripts/test-maintenance/suite-migrations.json. */
import { describe, expect, it, afterEach, vi, beforeEach } from "vitest";
import { IDBFactory, IDBObjectStore } from "fake-indexeddb";
import { type Chart } from "../src/types";
import { type ArchiveRecord, type TrashEntry, summarize, ARCHIVE_MEMO_KINDS } from "../src/archive/types";
import { createArchiveRepository, archiveRepository } from "../src/archive/repository";
import { exportBackup, importBackup } from "../src/archive/backup";
import { applyCaseVerdict, caseVerdictOf, statsExclusionReason } from "../src/archive/caseOutcome";
import { computeCaseOutcomeDashboard } from "../src/verify/caseOutcomeStats";

describe("archive-conflict-recovery", () => {
const chart: Chart = {
  kind: "bazi", name: "合成档案",
  params: { date: "1990-01-02", time: "12:00:00", zone: "+08:00", latitude: 31, longitude: 121, gender: "male" },
  coreVersion: "fixture", calculatedAt: "2026-10-02T00:00:00Z", result: { seed: 17 },
};
const copyId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

async function withStore<T>(factory: IDBFactory, database: string, stores: string[], mode: IDBTransactionMode,
  operation: (tx: IDBTransaction, done: (value: T) => void) => void): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = factory.open(database, 1);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(stores, mode);
      let result: T;
      operation(tx, (value) => { result = value; });
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}
async function putActive(factory: IDBFactory, record: ArchiveRecord): Promise<void> {
  await withStore<void>(factory, "xuanyu.archives", ["records", "summaries"], "readwrite", (tx, done) => {
    tx.objectStore("records").put(record);
    tx.objectStore("summaries").put(summarize(record));
    done();
  });
}
async function reserve(factory: IDBFactory, id: string, reserved: string): Promise<TrashEntry> {
  return withStore<TrashEntry>(factory, "xuanyu.archives.trash", ["trash"], "readwrite", (tx, done) => {
    const store = tx.objectStore("trash");
    const request = store.get(id);
    request.onsuccess = () => {
      const entry = { ...request.result as TrashEntry, restoreAsId: reserved };
      store.put(entry);
      done(entry);
    };
  });
}
async function conflictFixture() {
  const factory = new IDBFactory();
  const repo = createArchiveRepository({ indexedDB: factory });
  const saved = await repo.saveLocal(chart);
  const original = { ...saved, legacy: { format: "horosa-local-charts", raw: { cid: "same", value: 1 }, unmappedFields: [] } };
  await putActive(factory, original);
  await repo.updateLocal(saved.id, { notes: "原始备注" });
  const old = (await repo.getLocal(saved.id))!;
  await repo.deleteLocal(saved.id);
  const active = { ...old, notes: "活动记录已修改" };
  await putActive(factory, active);
  return { factory, repo, old, active };
}

describe("跨库中断后的档案恢复", () => {
  it("counts a case outcome once when a conflicting trash record is restored as a copy", async () => {
    const factory = new IDBFactory();
    const repo = createArchiveRepository({ indexedDB: factory });
    const saved = await repo.saveLocal(chart, { recordType: "case" });
    const prediction = applyCaseVerdict(saved, { judgmentText: "合成断语" }, "2026-10-03 08:00:00");
    if (!prediction.ok) throw new Error(prediction.reason);
    const judged = await repo.updateLocal(saved.id, { memos: prediction.nextMemos });
    const result = applyCaseVerdict(judged, { judgmentText: "合成断语", status: "hit" }, "2026-10-04 08:00:00");
    if (!result.ok) throw new Error(result.reason);
    const answered = await repo.updateLocal(saved.id, { memos: result.nextMemos });
    await repo.deleteLocal(saved.id);
    await putActive(factory, { ...answered, notes: "活动记录已修改" });

    const copy = await repo.restoreLocal(saved.id);
    expect(caseVerdictOf(copy)).toMatchObject({ copyOf: saved.id, outcome: { status: "hit" } });
    expect(statsExclusionReason(caseVerdictOf(copy))).toBe("是另一条事盘的副本（同一次问事只算一次）");
    expect(computeCaseOutcomeDashboard(await repo.listLocal()).overall).toMatchObject({
      totalCases: 2, counted: 1, hit: 1, excluded: 1,
    });
  });

  it("preserves both versions, rejects an ambiguous backup, then exports and imports both independently", async () => {
    const { repo, old, active } = await conflictFixture();
    await expect(exportBackup(repo)).rejects.toThrow(/同编号/);
    expect(await repo.getLocal(old.id)).toEqual(active);
    await expect(repo.deleteLocal(old.id)).rejects.toThrow(/同编号/);
    const copy = await repo.restoreLocal(old.id);
    expect(copy.id).not.toBe(old.id);
    expect(copy.recoveredFromId).toBe(old.id);
    expect(copy.notes).toBe(old.notes);
    expect(await repo.getLocal(old.id)).toEqual(active);
    expect(await repo.listLocal({ trash: true })).toHaveLength(0);
    const backup = await exportBackup(repo);
    const target = createArchiveRepository({ indexedDB: new IDBFactory() });
    expect(await target.importLocal(backup.records)).toMatchObject({ imported: 2, conflicts: [], total: 2 });
    expect((await target.getAllLocal()).map((record) => record.notes).sort()).toEqual([active.notes, old.notes].sort());
  });

  it("reuses a reserved copy after a partial restore and protects active history on purge", async () => {
    const { factory, repo, old, active } = await conflictFixture();
    const entry = await reserve(factory, old.id, copyId);
    const copy = { ...entry.record, id: copyId, recoveredFromId: old.id, deletedAt: null };
    await putActive(factory, copy);
    expect((await repo.restoreLocal(old.id)).id).toBe(copyId);
    expect(await repo.getLocal(old.id)).toEqual(active);
    expect((await repo.getAllLocal()).map((record) => record.id).sort()).toEqual([old.id, copyId].sort());

    const second = await conflictFixture();
    const versions = await second.repo.listVersionsLocal(second.old.id);
    expect(versions.length).toBeGreaterThan(0);
    await second.repo.purgeLocal(second.old.id);
    expect(await second.repo.getLocal(second.old.id)).toEqual(second.active);
    expect(await second.repo.listVersionsLocal(second.old.id)).toEqual(versions);
  });

  it("retains trash records with the same legacy identity under a different ID", async () => {
    const factory = new IDBFactory();
    const repo = createArchiveRepository({ indexedDB: factory });
    const saved = await repo.saveLocal(chart);
    const legacy = { format: "horosa-local-charts", raw: { cid: "same", value: 1 }, unmappedFields: [] };
    await putActive(factory, { ...saved, legacy });
    await repo.deleteLocal(saved.id);
    const incoming = { ...saved, id: copyId, legacy: { ...legacy, raw: { cid: "same", value: 2 } } };
    expect(await repo.importLocal([incoming])).toMatchObject({ imported: 1, total: 2 });
    expect((await repo.listLocal({ trash: true })).map((row) => row.id)).toEqual([saved.id]);
    expect((await repo.getLocal(copyId))?.legacy?.raw).toEqual({ cid: "same", value: 2 });
  });
});
});

describe("archive-lifecycle", () => {
const chart: Chart = {
  kind: "bazi",
  name: "回收站测试盘",
  params: { date: "1990-01-02", time: "12:34:56", zone: "+08:00", latitude: 31.2, longitude: 121.5, gender: "male" },
  coreVersion: "pinned-core-lifecycle",
  calculatedAt: "2026-10-02T04:05:06.123456Z",
  result: { seed: 17, nested: [{ stars: [1, 0, 2] }] },
};
const repository = (indexedDB = new IDBFactory()) => createArchiveRepository({ indexedDB });

/** Raw v1 read of the primary database: pins that records/summaries stay a version-1 store pair. */
async function rawMainStores(indexedDB: IDBFactory) {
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
  } finally {
    db.close();
  }
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("回收站（软删除 / 恢复 / 彻底删除 / 清空）", () => {
  it("moves a deleted record out of both main stores into the trash and restores it without loss", async () => {
    const indexedDB = new IDBFactory();
    const repo = repository(indexedDB);
    const kept = await repo.saveLocal(chart, { name: "保留盘" });
    const removed = await repo.saveLocal({ ...chart, name: "待回收" });
    await repo.deleteLocal(removed.id);
    // 读取路径与既有语义一致：软删除后主读取不再返回该记录。
    expect(await repo.getLocal(removed.id)).toBeUndefined();
    expect((await repo.listLocal()).map((row) => row.id)).toEqual([kept.id]);
    // 主库双表必须搬空（旧调用方按空库判定的行为不变）。
    expect(await rawMainStores(indexedDB)).toEqual({
      records: [expect.objectContaining({ id: kept.id })],
      summaries: [expect.objectContaining({ id: kept.id })],
    });
    const trash = await repo.listLocal({ trash: true });
    expect(trash.map((row) => row.id)).toEqual([removed.id]);
    expect(trash[0].deletedAt).toEqual(expect.any(String));
    expect(Number.isFinite(Date.parse(trash[0].deletedAt!))).toBe(true);
    expect(trash[0].name).toBe("待回收");
    const restored = await repo.restoreLocal(removed.id);
    expect(restored).toMatchObject({ id: removed.id, name: "待回收", deletedAt: null });
    expect(restored.chart).toEqual(removed.chart);
    expect(await repo.listLocal({ trash: true })).toEqual([]);
    expect((await repo.listLocal()).map((row) => row.id).sort()).toEqual([kept.id, removed.id].sort());
    expect((await repo.getLocal(removed.id))?.name).toBe("待回收");
  });

  it("keeps the record intact when the trash write fails, then retries durably", async () => {
    const repo = repository();
    const saved = await repo.saveLocal(chart, { name: "写入失败保护" });
    const put = IDBObjectStore.prototype.put;
    vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(function (this: IDBObjectStore, ...args) {
      if (this.name === "trash") throw new DOMException("storage full", "QuotaExceededError");
      return put.apply(this, args);
    });
    await expect(repo.deleteLocal(saved.id)).rejects.toThrow(/QuotaExceeded.*storage full/i);
    vi.restoreAllMocks();
    // 失败后记录仍在原处，未丢失也未被悄悄搬走。
    expect((await repo.listLocal()).map((row) => row.id)).toEqual([saved.id]);
    expect(await repo.listLocal({ trash: true })).toEqual([]);
    await repo.deleteLocal(saved.id);
    expect(await repo.listLocal()).toEqual([]);
    expect(await repo.listLocal({ trash: true })).toHaveLength(1);
  });

  it("requires the trash for restore and permanent purge, and purges both stores", async () => {
    const repo = repository();
    const saved = await repo.saveLocal(chart);
    await expect(repo.purgeLocal(saved.id)).rejects.toThrow(/not found/i);
    await expect(repo.restoreLocal(saved.id)).rejects.toThrow(/not found/i);
    await repo.deleteLocal(saved.id);
    await expect(repo.updateLocal(saved.id, { notes: "回收站中的档案不可直接编辑" })).rejects.toThrow(/not found/i);
    await repo.restoreLocal(saved.id);
    expect(await repo.listLocal()).toHaveLength(1);
    await repo.deleteLocal(saved.id);
    await repo.purgeLocal(saved.id);
    expect(await repo.listLocal()).toEqual([]);
    expect(await repo.listLocal({ trash: true })).toEqual([]);
    expect(await repo.getAllLocal()).toEqual([]);
    await expect(repo.restoreLocal(saved.id)).rejects.toThrow(/not found/i);
    // 删除不存在的 ID 保持既有幂等语义，不写入回收站。
    await repo.deleteLocal("22222222-2222-4222-8222-222222222222");
    expect(await repo.listLocal({ trash: true })).toEqual([]);
  });

  it("empties the whole trash permanently and reports the purged count", async () => {
    const repo = repository();
    const first = await repo.saveLocal(chart);
    const second = await repo.saveLocal({ ...chart, name: "第二盘" });
    const keep = await repo.saveLocal({ ...chart, name: "保留盘" });
    await repo.deleteLocal(first.id);
    await repo.deleteLocal(second.id);
    expect(await repo.listLocal({ trash: true })).toHaveLength(2);
    expect(await repo.emptyTrashLocal()).toBe(2);
    expect(await repo.emptyTrashLocal()).toBe(0);
    expect(await repo.listLocal({ trash: true })).toEqual([]);
    expect((await repo.listLocal()).map((row) => row.id)).toEqual([keep.id]);
    expect((await repo.getAllLocal()).map((row) => row.id)).toEqual([keep.id]);
  });

  it("persists the trashed state across repository reopen on the same IndexedDB", async () => {
    const indexedDB = new IDBFactory();
    const first = createArchiveRepository({ indexedDB });
    const saved = await first.saveLocal(chart, { name: "跨实例回收" });
    await first.deleteLocal(saved.id);
    const reopened = createArchiveRepository({ indexedDB });
    expect(await reopened.listLocal()).toEqual([]);
    const [row] = await reopened.listLocal({ trash: true });
    expect(row).toMatchObject({ id: saved.id, name: "跨实例回收" });
    expect(await reopened.getAllLocal()).toHaveLength(1);
    await reopened.restoreLocal(saved.id);
    const again = createArchiveRepository({ indexedDB });
    expect((await again.listLocal()).map((item) => item.id)).toEqual([saved.id]);
  });
});
});

describe("archive-memo", () => {
const chart: Chart = {
  kind: "bazi",
  name: "备注测试盘",
  params: { date: "1990-01-02", time: "12:34:56", zone: "+08:00", latitude: 31.2, longitude: 121.5, gender: "male" },
  coreVersion: "pinned-core-memo",
  calculatedAt: "2026-10-02T04:05:06.123456Z",
  result: { seed: 17 },
};
const repository = (indexedDB = new IDBFactory()) => createArchiveRepository({ indexedDB });

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("ChartMemo 八路技法备注", () => {
  it("registers the eight technique channels of the original ChartMemo selector", () => {
    expect(ARCHIVE_MEMO_KINDS.map((entry) => entry.kind)).toEqual([
      "astrology", "bazi", "ziwei", "qizhengkin", "guazhan", "liureng-gods", "qimen", "suzhan",
    ]);
    expect(ARCHIVE_MEMO_KINDS).toHaveLength(8);
  });

  it("defaults to an empty map and reads back per-technique notes after explicit writes", async () => {
    const indexedDB = new IDBFactory();
    const repo = repository(indexedDB);
    const saved = await repo.saveLocal(chart);
    expect(saved).toMatchObject({ memos: {} });
    const updated = await repo.updateLocal(saved.id, { memos: { bazi: "八字批注", "liureng-gods": "六壬批注" } });
    expect(updated.memos).toEqual({ bazi: "八字批注", "liureng-gods": "六壬批注" });
    const reopened = createArchiveRepository({ indexedDB });
    expect((await reopened.getLocal(saved.id))?.memos).toEqual({ bazi: "八字批注", "liureng-gods": "六壬批注" });
    // 归档备注与综合备注（notes）互不覆盖。
    await repo.updateLocal(saved.id, { notes: "综合备注" });
    const after = await repo.getLocal(saved.id);
    expect(after).toMatchObject({ notes: "综合备注", memos: { bazi: "八字批注", "liureng-gods": "六壬批注" } });
    expect(after?.chart).toEqual(saved.chart);
  });

  it("replaces the whole map on update like other metadata fields", async () => {
    const repo = repository();
    const saved = await repo.saveLocal(chart, { notes: "综合" });
    await repo.updateLocal(saved.id, { memos: { bazi: "一", ziwei: "二" } });
    const replaced = await repo.updateLocal(saved.id, { memos: { ziwei: "二改" } });
    expect(replaced.memos).toEqual({ ziwei: "二改" });
    expect((await repo.getLocal(saved.id))?.memos).toEqual({ ziwei: "二改" });
    const cleared = await repo.updateLocal(saved.id, { memos: {} });
    expect(cleared.memos).toEqual({});
  });

  it("bounds values by Unicode codepoints, caps the map, and validates key shapes before any write", async () => {
    const repo = repository();
    const saved = await repo.saveLocal(chart);
    const original = await repo.getLocal(saved.id);
    await expect(repo.updateLocal(saved.id, { memos: "八字" as unknown as Record<string, string> })).rejects.toThrow(/memos/i);
    await expect(repo.updateLocal(saved.id, { memos: null as unknown as Record<string, string> })).rejects.toThrow(/memos/i);
    await expect(repo.updateLocal(saved.id, { memos: { bazi: 5 as unknown as string } })).rejects.toThrow(/memos/i);
    await expect(repo.updateLocal(saved.id, { memos: { "": "空键" } })).rejects.toThrow(/memos/i);
    await expect(repo.updateLocal(saved.id, { memos: { ["k".repeat(81)]: "超长键" } })).rejects.toThrow(/memos/i);
    await expect(repo.updateLocal(saved.id, { memos: { bazi: "🪐".repeat(20001) } })).rejects.toThrow(/memos/i);
    await expect(repo.updateLocal(saved.id, {
      memos: Object.fromEntries(Array.from({ length: 41 }, (_, index) => [`kind-${index}`, "x"])),
    })).rejects.toThrow(/memos/i);
    const allowed = await repo.updateLocal(saved.id, { memos: { bazi: "🪐".repeat(20000) } });
    expect(allowed.memos).toEqual({ bazi: "🪐".repeat(20000) });
    expect(await repo.getLocal(original!.id)).toEqual({ ...allowed });
    await expect(repo.updateLocal(saved.id, { memos: { bazi: "x".repeat(20001) } })).rejects.toThrow(/memos/i);
  });

  it("persists only own keys and never inherits prototype channels", async () => {
    const repo = repository();
    const saved = await repo.saveLocal(chart);
    const memos = Object.create({ bazi: "继承值" }) as Record<string, string>;
    memos.ziwei = "自有值";
    const updated = await repo.updateLocal(saved.id, { memos });
    expect(updated.memos).toEqual({ ziwei: "自有值" });
    expect(Object.prototype.hasOwnProperty.call(updated.memos, "bazi")).toBe(false);
    expect((await repo.getLocal(saved.id))?.memos).toEqual({ ziwei: "自有值" });
  });

  it("round-trips memos through the version-2 backup and keeps PC import notes out of the map", async () => {
    const source = repository();
    const saved = await source.saveLocal(chart);
    await source.updateLocal(saved.id, { memos: { guazhan: "卦批注" }, tags: ["重要"] });
    const target = repository();
    expect(await importBackup(JSON.stringify(await exportBackup(source)), target)).toMatchObject({ imported: 1, total: 1 });
    expect(await target.getLocal(saved.id)).toMatchObject({ memos: { guazhan: "卦批注" }, tags: ["重要"] });
    const pc = repository();
    const envelope = JSON.stringify({
      format: "horosa-local-charts", version: 1, exportedAt: "2026-10-02 12:00:00", total: 1,
      charts: [{ cid: "memo-pc", name: "PC 盘", memoAstro: "西洋备注", memoBaZi: "八字备注" }],
    });
    expect(await importBackup(envelope, pc)).toMatchObject({ imported: 1, legacyOnly: 1 });
    const [record] = await pc.getAllLocal();
    // 原版 PC 行的八路备注字段继续进入 notes（既有迁移路径），新 memos 默认为空。
    expect(record.notes).toContain("西洋备注");
    expect(record.notes).toContain("八字备注");
    expect(record.memos).toEqual({});
  });
});
});

describe("archive-organize", () => {
const chart: Chart = {
  kind: "bazi",
  name: "整理测试盘",
  params: { date: "1990-01-02", time: "12:34:56", zone: "+08:00", latitude: 31.2, longitude: 121.5, gender: "male" },
  coreVersion: "pinned-core-organize",
  calculatedAt: "2026-10-02T04:05:06.123456Z",
  result: { seed: 17 },
};
const repository = (indexedDB = new IDBFactory()) => createArchiveRepository({ indexedDB });

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("标签 / 置顶 / 分组", () => {
  it("defaults new records to empty organization and writes tags, group and pinned durably", async () => {
    const indexedDB = new IDBFactory();
    const repo = repository(indexedDB);
    const saved = await repo.saveLocal(chart);
    expect(saved).toMatchObject({ tags: [], pinned: false, group: "" });
    const updated = await repo.updateLocal(saved.id, { tags: ["重要", "事业"], pinned: true, group: "甲组" });
    expect(updated).toMatchObject({ tags: ["重要", "事业"], pinned: true, group: "甲组", name: chart.name, notes: "" });
    expect(updated.updatedAt >= saved.updatedAt).toBe(true);
    const reopened = createArchiveRepository({ indexedDB });
    expect(await reopened.getLocal(saved.id)).toMatchObject({ tags: ["重要", "事业"], pinned: true, group: "甲组" });
    // 只改标签不动其它字段，也不动计算内容。
    await repo.updateLocal(saved.id, { tags: ["事业"] });
    const afterTagsOnly = await repo.getLocal(saved.id);
    expect(afterTagsOnly).toMatchObject({ tags: ["事业"], pinned: true, group: "甲组" });
    expect(afterTagsOnly?.chart).toEqual(saved.chart);
    await repo.updateLocal(saved.id, { pinned: false, group: "" });
    expect(await repo.getLocal(saved.id)).toMatchObject({ tags: ["事业"], pinned: false, group: "" });
  });

  it("deduplicates tags on write and validates tag/group/pinned shapes before any write", async () => {
    const repo = repository();
    const saved = await repo.saveLocal(chart);
    const deduped = await repo.updateLocal(saved.id, { tags: ["重要", "重要", "事业"] });
    expect(deduped.tags).toEqual(["重要", "事业"]);
    const original = await repo.getLocal(saved.id);
    await expect(repo.updateLocal(saved.id, { tags: "重要" as unknown as string[] })).rejects.toThrow(/tags/i);
    await expect(repo.updateLocal(saved.id, { tags: [""] })).rejects.toThrow(/tags/i);
    await expect(repo.updateLocal(saved.id, { tags: ["x".repeat(41)] })).rejects.toThrow(/tags/i);
    await expect(repo.updateLocal(saved.id, { tags: Array.from({ length: 21 }, (_, index) => `标签${index}`) })).rejects.toThrow(/tags/i);
    await expect(repo.updateLocal(saved.id, { pinned: "yes" as unknown as boolean })).rejects.toThrow(/pinned/i);
    await expect(repo.updateLocal(saved.id, { group: 5 as unknown as string })).rejects.toThrow(/group/i);
    await expect(repo.updateLocal(saved.id, { group: "组".repeat(61) })).rejects.toThrow(/group/i);
    await expect(repo.updateLocal(saved.id, { revision: 3 } as unknown as { notes: string })).rejects.toThrow(/accept only/i);
    expect(await repo.getLocal(saved.id)).toEqual(original);
  });

  it("filters by every requested tag and by group while keeping search, kind and record type filters", async () => {
    const repo = repository();
    const both = await repo.saveLocal(chart, { name: "甲乙" });
    await repo.updateLocal(both.id, { tags: ["甲", "乙"], group: "G1" });
    const onlyA = await repo.saveLocal({ ...chart, name: "仅甲" }, { name: "仅甲" });
    await repo.updateLocal(onlyA.id, { tags: ["甲"], group: "G2" });
    const plain = await repo.saveLocal({ ...chart, name: "无标签" });
    const asCase = await repo.saveLocal({ ...chart, name: "案例组" }, { name: "案例组", recordType: "case" });
    expect((await repo.listLocal({ tags: ["甲"] })).map((row) => row.id).sort()).toEqual([both.id, onlyA.id].sort());
    expect((await repo.listLocal({ tags: ["甲", "乙"] })).map((row) => row.id)).toEqual([both.id]);
    expect((await repo.listLocal({ tags: ["乙"] })).map((row) => row.id)).toEqual([both.id]);
    expect((await repo.listLocal({ group: "G2" })).map((row) => row.id)).toEqual([onlyA.id]);
    expect((await repo.listLocal({ tags: ["甲"], group: "G1" })).map((row) => row.id)).toEqual([both.id]);
    expect((await repo.listLocal({ tags: ["不存在"] }))).toEqual([]);
    expect((await repo.listLocal({ search: "无标签" })).map((row) => row.id)).toEqual([plain.id]);
    expect((await repo.listLocal({ recordType: "case" })).map((row) => row.id)).toEqual([asCase.id]);
    expect((await repo.listLocal({ recordType: "chart" })).map((row) => row.id)).toHaveLength(3);
    expect((await repo.listLocal()).map((row) => row.id)).toHaveLength(4);
  });

  it("sorts pinned records first, then by latest update, without breaking the existing order", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const repo = repository();
    vi.setSystemTime(new Date("2026-10-02T00:00:00Z"));
    const first = await repo.saveLocal(chart, { name: "第一" });
    vi.setSystemTime(new Date("2026-10-02T01:00:00Z"));
    const second = await repo.saveLocal({ ...chart, name: "第二" });
    vi.setSystemTime(new Date("2026-10-02T02:00:00Z"));
    const third = await repo.saveLocal({ ...chart, name: "第三" });
    expect((await repo.listLocal()).map((row) => row.id)).toEqual([third.id, second.id, first.id]);
    vi.setSystemTime(new Date("2026-10-02T03:00:00Z"));
    await repo.updateLocal(first.id, { pinned: true });
    expect((await repo.listLocal()).map((row) => row.id)).toEqual([first.id, third.id, second.id]);
    expect((await repo.listLocal())[0].pinned).toBe(true);
    vi.setSystemTime(new Date("2026-10-02T04:00:00Z"));
    await repo.updateLocal(second.id, { pinned: true });
    expect((await repo.listLocal()).map((row) => row.id)).toEqual([second.id, first.id, third.id]);
    vi.setSystemTime(new Date("2026-10-02T05:00:00Z"));
    await repo.updateLocal(second.id, { pinned: false });
    // 取消置顶同样是一次更新：置顶组只剩 first，其余按最新更新排序。
    expect((await repo.listLocal()).map((row) => row.id)).toEqual([first.id, second.id, third.id]);
  });

  it("keeps trashed records out of organization filters until restored", async () => {
    const repo = repository();
    const saved = await repo.saveLocal(chart);
    await repo.updateLocal(saved.id, { tags: ["重要"], pinned: true, group: "G1" });
    await repo.deleteLocal(saved.id);
    expect(await repo.listLocal({ tags: ["重要"] })).toEqual([]);
    expect(await repo.listLocal({ group: "G1" })).toEqual([]);
    expect((await repo.listLocal({ tags: ["重要"], trash: true })).map((row) => row.id)).toEqual([saved.id]);
    expect((await repo.listLocal({ trash: true }))[0].pinned).toBe(true);
    await repo.restoreLocal(saved.id);
    expect((await repo.listLocal({ tags: ["重要"] })).map((row) => row.id)).toEqual([saved.id]);
    expect((await repo.listLocal())[0]).toMatchObject({ tags: ["重要"], pinned: true, group: "G1" });
  });
});
});

describe("archive-recovery", () => {
const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("启动恢复（上次打开的命盘）", () => {
  it("persists the last opened id in real localStorage across repository instances", () => {
    const repo = createArchiveRepository({ indexedDB: new IDBFactory() });
    expect(repo.getLastOpenedId()).toBeNull();
    repo.setLastOpenedId(id);
    expect(repo.getLastOpenedId()).toBe(id);
    // 真实持久化：值确实落在 localStorage 的固定键里，而不是实例内存。
    expect(localStorage.getItem("xuanyu.archive.lastOpenedId")).toBe(id);
    const reopened = createArchiveRepository({ indexedDB: new IDBFactory() });
    expect(reopened.getLastOpenedId()).toBe(id);
    expect(archiveRepository.getLastOpenedId()).toBe(id);
  });

  it("updates the recorded id and returns null for missing or corrupted values", () => {
    const repo = createArchiveRepository({ indexedDB: new IDBFactory() });
    const second = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    repo.setLastOpenedId(id);
    repo.setLastOpenedId(second);
    expect(repo.getLastOpenedId()).toBe(second);
    localStorage.setItem("xuanyu.archive.lastOpenedId", "not-a-uuid");
    expect(repo.getLastOpenedId()).toBeNull();
    localStorage.setItem("xuanyu.archive.lastOpenedId", "");
    expect(repo.getLastOpenedId()).toBeNull();
    localStorage.removeItem("xuanyu.archive.lastOpenedId");
    expect(repo.getLastOpenedId()).toBeNull();
  });

  it("rejects non-UUID ids before writing anything", () => {
    const repo = createArchiveRepository({ indexedDB: new IDBFactory() });
    expect(() => repo.setLastOpenedId("not-a-uuid")).toThrow(/UUID/i);
    expect(() => repo.setLastOpenedId("")).toThrow(/UUID/i);
    expect(localStorage.getItem("xuanyu.archive.lastOpenedId")).toBeNull();
  });
});
});

describe("archive-versions", () => {
const chart: Chart = {
  kind: "bazi",
  name: "版本测试盘",
  params: { date: "1990-01-02", time: "12:34:56", zone: "+08:00", latitude: 31.2, longitude: 121.5, gender: "male" },
  coreVersion: "pinned-core-versions",
  calculatedAt: "2026-10-02T04:05:06.123456Z",
  result: { seed: 17 },
};
const repository = (indexedDB = new IDBFactory()) => createArchiveRepository({ indexedDB });
const missing = "99999999-9999-4999-8999-999999999999";

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("版本史与回滚", () => {
  it("preserves independent edits and version order across repository instances", async () => {
    const indexedDB = new IDBFactory();
    const first = repository(indexedDB);
    const second = repository(indexedDB);
    const saved = await first.saveLocal(chart, { name: "初始" });
    await Promise.all([
      first.updateLocal(saved.id, { name: "改名" }),
      second.updateLocal(saved.id, { notes: "独立备注" }),
    ]);

    expect(await second.getLocal(saved.id)).toMatchObject({ name: "改名", notes: "独立备注" });
    const history = await first.listVersionsLocal(saved.id);
    expect(history.map(({ record }) => [record.name, record.notes])).toEqual([
      ["改名", ""], ["初始", ""],
    ]);
  });

  it("does not recreate an archive that moved to the recycle bin during an edit", async () => {
    const indexedDB = new IDBFactory();
    const first = repository(indexedDB);
    const second = repository(indexedDB);
    const saved = await first.saveLocal(chart, { name: "初始" });
    const outcome = await Promise.allSettled([
      second.deleteLocal(saved.id),
      first.updateLocal(saved.id, { name: "冲突修改" }),
    ]);

    expect(outcome[0]?.status).toBe("fulfilled");
    expect(outcome[1]?.status).toBe("rejected");
    expect(await first.getLocal(saved.id)).toBeUndefined();
    expect(await first.listLocal({ trash: true })).toMatchObject([{ id: saved.id, name: "初始" }]);
    expect(await first.listVersionsLocal(saved.id)).toEqual([]);
  });

  it("saves the previous snapshot on every update and lists newest first", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-02T00:00:00Z"));
    const repo = repository();
    const saved = await repo.saveLocal(chart, { name: "初始" });
    expect(await repo.listVersionsLocal(saved.id)).toEqual([]);
    vi.setSystemTime(new Date("2026-10-02T01:00:00Z"));
    await repo.updateLocal(saved.id, { name: "甲", notes: "第一版备注" });
    vi.setSystemTime(new Date("2026-10-02T02:00:00Z"));
    await repo.updateLocal(saved.id, { name: "乙", notes: "第二版备注" });
    const versions = await repo.listVersionsLocal(saved.id);
    expect(versions).toHaveLength(2);
    expect(versions.map((entry) => entry.record.name)).toEqual(["甲", "初始"]);
    expect(versions[0]).toMatchObject({ recordId: saved.id, savedAt: "2026-10-02T02:00:00.000Z" });
    expect(versions[0].versionId).toMatch(/^[0-9a-f-]{36}$/i);
    expect(versions[0].seq).toBeGreaterThan(versions[1].seq);
    // 快照保存的是“前一版”（update 之前的状态）。
    expect(versions[0].record.notes).toBe("第一版备注");
    expect(versions[1].record.notes).toBe("");
    // 快照保留计算内容而当前记录保持最新。
    expect(versions[1].record.chart).toEqual(saved.chart);
    expect(await repo.getLocal(saved.id)).toMatchObject({ name: "乙", notes: "第二版备注" });
  });

  it("reopens the confirmed version if its final cleanup did not finish", async () => {
    const indexedDB = new IDBFactory();
    const repo = repository(indexedDB);
    const saved = await repo.saveLocal(chart, { name: "初始" });
    const put = IDBObjectStore.prototype.put;
    vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(function (this: IDBObjectStore, ...args) {
      if (this.name === "versions") throw new DOMException("storage unavailable", "AbortError");
      return put.apply(this, args);
    });
    await expect(repo.updateLocal(saved.id, { name: "已更新" })).resolves.toMatchObject({ name: "已更新" });
    vi.restoreAllMocks();

    const reopened = repository(indexedDB);
    expect((await reopened.listVersionsLocal(saved.id)).map(({ record }) => record.name)).toEqual(["初始"]);
    expect((await reopened.listLocal())[0]).not.toHaveProperty("archiveVersionReceipt");
    await reopened.deleteLocal(saved.id);
    expect((await reopened.listVersionsLocal(saved.id)).map(({ record }) => record.name)).toEqual(["初始"]);
    await reopened.restoreLocal(saved.id);
    expect(await reopened.getLocal(saved.id)).toMatchObject({ name: "已更新" });
  });

  it("rolls back to a chosen snapshot and records the pre-rollback state as a new version", async () => {
    const repo = repository();
    const saved = await repo.saveLocal(chart, { name: "初始" });
    await repo.updateLocal(saved.id, { name: "甲", tags: ["一"] });
    await repo.updateLocal(saved.id, { name: "乙", tags: ["二"], pinned: true });
    const versions = await repo.listVersionsLocal(saved.id);
    const restored = await repo.rollbackLocal(saved.id, versions[1].versionId);
    expect(restored).toMatchObject({ id: saved.id, name: "初始", pinned: false, tags: [] });
    expect(restored.chart).toEqual(saved.chart);
    expect(await repo.getLocal(saved.id)).toMatchObject({ name: "初始", pinned: false });
    // 回滚本身也记一版：回滚前的“乙”进入历史，被回滚到的快照仍保留。
    const after = await repo.listVersionsLocal(saved.id);
    expect(after.map((entry) => entry.record.name)).toEqual(["乙", "甲", "初始"]);
    await repo.rollbackLocal(saved.id, after[2].versionId);
    expect(await repo.getLocal(saved.id)).toMatchObject({ name: "初始" });
    const latest = await repo.listVersionsLocal(saved.id);
    expect(latest[0].record.name).toBe("初始");
    expect(latest).toHaveLength(4);
  });

  it("caps each record's history at 20 snapshots, evicting the oldest", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-02T00:00:00Z"));
    const repo = repository();
    const saved = await repo.saveLocal(chart, { name: "版本0" });
    for (let index = 1; index <= 21; index++) {
      vi.setSystemTime(new Date(Date.parse("2026-10-02T00:00:00Z") + index * 3600_000));
      await repo.updateLocal(saved.id, { name: `版本${index}` });
    }
    const versions = await repo.listVersionsLocal(saved.id);
    expect(versions).toHaveLength(20);
    expect(versions[0].record.name).toBe("版本20");
    expect(versions[19].record.name).toBe("版本1");
    expect(versions.some((entry) => entry.record.name === "版本0")).toBe(false);
    expect((await repo.getLocal(saved.id))?.name).toBe("版本21");
    // 每盘的 20 上限互不影响。
    const other = await repo.saveLocal({ ...chart, name: "另一盘" });
    await repo.updateLocal(other.id, { name: "另一盘改" });
    expect(await repo.listVersionsLocal(other.id)).toHaveLength(1);
    expect(await repo.listVersionsLocal(saved.id)).toHaveLength(20);
  });

  it("keeps versions durable across reopen, survives trashing, and clears them on permanent purge", async () => {
    const indexedDB = new IDBFactory();
    const repo = repository(indexedDB);
    const saved = await repo.saveLocal(chart, { name: "初始" });
    await repo.updateLocal(saved.id, { name: "甲" });
    const reopened = createArchiveRepository({ indexedDB });
    expect((await reopened.listVersionsLocal(saved.id)).map((entry) => entry.record.name)).toEqual(["初始"]);
    await reopened.deleteLocal(saved.id);
    expect(await reopened.listVersionsLocal(saved.id)).toHaveLength(1);
    await reopened.purgeLocal(saved.id);
    expect(await reopened.listVersionsLocal(saved.id)).toEqual([]);
  });

  it("rejects unknown records and versions without changing any state", async () => {
    const repo = repository();
    const saved = await repo.saveLocal(chart, { name: "初始" });
    await repo.updateLocal(saved.id, { name: "甲" });
    const before = await repo.getLocal(saved.id);
    const versions = await repo.listVersionsLocal(saved.id);
    await expect(repo.rollbackLocal(saved.id, missing)).rejects.toThrow(/not found/i);
    await expect(repo.rollbackLocal(missing, versions[0].versionId)).rejects.toThrow(/not found/i);
    const other = await repo.saveLocal({ ...chart, name: "另一盘" });
    const otherVersions = await repo.listVersionsLocal(other.id);
    expect(otherVersions).toEqual([]);
    await expect(repo.rollbackLocal(saved.id, "not-a-uuid")).rejects.toThrow(/UUID/i);
    expect(await repo.getLocal(saved.id)).toEqual(before);
    expect(await repo.listVersionsLocal(saved.id)).toEqual(versions);
  });

  it("does not lose the current record when a rollback write fails", async () => {
    const repo = repository();
    const saved = await repo.saveLocal(chart, { name: "初始" });
    await repo.updateLocal(saved.id, { name: "甲" });
    const versions = await repo.listVersionsLocal(saved.id);
    const put = IDBObjectStore.prototype.put;
    vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(function (this: IDBObjectStore, ...args) {
      if (this.name === "summaries") throw new DOMException("storage full", "QuotaExceededError");
      return put.apply(this, args);
    });
    await expect(repo.rollbackLocal(saved.id, versions[0].versionId)).rejects.toThrow(/QuotaExceeded/);
    vi.restoreAllMocks();
    expect((await repo.getLocal(saved.id))?.name).toBe("甲");
    expect(await repo.listVersionsLocal(saved.id)).toEqual(versions);
  });

  it("does not evict the previous version limit when an update is aborted", async () => {
    const repo = repository();
    const saved = await repo.saveLocal(chart, { name: "版本0" });
    for (let index = 1; index <= 20; index++) await repo.updateLocal(saved.id, { name: `版本${index}` });
    const before = await repo.listVersionsLocal(saved.id);
    const put = IDBObjectStore.prototype.put;
    vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(function (this: IDBObjectStore, ...args) {
      if (this.name === "summaries") throw new DOMException("storage full", "QuotaExceededError");
      return put.apply(this, args);
    });
    const remove = IDBObjectStore.prototype.delete;
    vi.spyOn(IDBObjectStore.prototype, "delete").mockImplementation(function (this: IDBObjectStore, ...args) {
      if (this.name === "versions") throw new DOMException("storage unavailable", "AbortError");
      return remove.apply(this, args);
    });
    await expect(repo.updateLocal(saved.id, { notes: "尚未保存" })).rejects.toThrow(/QuotaExceeded/);
    vi.restoreAllMocks();
    expect(await repo.getLocal(saved.id)).toMatchObject({ name: "版本20", notes: "" });
    expect(await repo.listVersionsLocal(saved.id)).toEqual(before);

    // A leftover staged row must not use a slot or evict a committed snapshot.
    await repo.updateLocal(saved.id, { name: "版本21" });
    expect((await repo.listVersionsLocal(saved.id)).map(({ record }) => record.name)).toEqual(
      Array.from({ length: 20 }, (_, index) => `版本${20 - index}`),
    );
  });
});
});
