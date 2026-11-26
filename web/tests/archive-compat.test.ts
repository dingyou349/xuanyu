import { afterEach, describe, expect, it, vi } from "vitest";
import { IDBFactory } from "fake-indexeddb";
import type { Chart } from "../src/types";
import type { ArchiveRecord, ArchiveSummary } from "../src/archive/types";
import { createArchiveRepository } from "../src/archive/repository";
import { exportBackup, importBackup, parseBackup } from "../src/archive/backup";

const chart: Chart = {
  kind: "bazi",
  name: "兼容测试盘",
  params: { date: "1990-01-02", time: "12:34:56", zone: "+08:00", latitude: 31.2, longitude: 121.5, gender: "male" },
  coreVersion: "pinned-core-compat",
  calculatedAt: "2026-10-02T04:05:06.123456Z",
  result: { seed: 17 },
};
const repository = (indexedDB = new IDBFactory()) => createArchiveRepository({ indexedDB });
const timestamp = "2026-10-02T00:00:00.000Z";
const legacyId = "11111111-1111-4111-8111-111111111111";
/** 旧版存档：没有 deletedAt/tags/pinned/group/memos 任何新字段。 */
const legacyRecord: ArchiveRecord = {
  formatVersion: 1, id: legacyId, createdAt: timestamp, updatedAt: timestamp,
  recordType: "chart", name: "旧档案", kind: "bazi", notes: "旧备注", settings: {},
  chart: {
    kind: "bazi", name: "旧档案",
    params: { date: "1990-01-02", time: "12:34:56", zone: "+08:00", latitude: 31.2, longitude: 121.5, gender: "male" },
    coreVersion: "old-core", calculatedAt: timestamp, result: { seed: 1 },
  },
};

async function writeRawLegacy(indexedDB: IDBFactory) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("horosa.archives", 1);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    const summary: ArchiveSummary = {
      formatVersion: 1, id: legacyId, createdAt: timestamp, updatedAt: timestamp,
      recordType: "chart", name: "旧档案", kind: "bazi", notes: "旧备注", settings: {},
      notesPreview: "旧备注",
      chart: { kind: "bazi", name: "旧档案", params: legacyRecord.chart!.params as Chart["params"],
        coreVersion: "old-core", calculatedAt: timestamp },
    };
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(["records", "summaries"], "readwrite");
      transaction.objectStore("records").put(legacyRecord);
      transaction.objectStore("summaries").put(summary);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("迁移与兼容", () => {
  it("default-fills legacy records and stored legacy summaries on read without rewriting storage", async () => {
    const indexedDB = new IDBFactory();
    const repo = repository(indexedDB);
    await repo.listLocal();
    await writeRawLegacy(indexedDB);
    const read = await repo.getLocal(legacyId);
    expect(read).toMatchObject({ deletedAt: null, tags: [], pinned: false, group: "", memos: {} });
    expect(read?.chart).toEqual(legacyRecord.chart);
    const [summary] = await repo.listLocal();
    expect(summary).toMatchObject({ id: legacyId, deletedAt: null, tags: [], pinned: false, group: "", memos: {} });
    expect((await repo.listLocal({ tags: ["任意"] }))).toEqual([]);
    expect((await repo.listLocal({ group: "" })).map((row) => row.id)).toEqual([legacyId]);
    expect(await repo.listLocal({ trash: true })).toEqual([]);
    expect((await repo.listLocal())[0].notesPreview).toBe("旧备注");
    // 之后一次真实更新把补齐后的字段落盘（读时补齐 + 写时迁移）。
    await repo.updateLocal(legacyId, { tags: ["迁移"] });
    expect((await repo.getLocal(legacyId))?.tags).toEqual(["迁移"]);
  });

  it("imports version-1 envelopes through direct importLocal and fills defaults on read", async () => {
    const repo = repository();
    expect(await repo.importLocal([legacyRecord])).toMatchObject({ imported: 1, skipped: 0, conflicts: [], total: 1 });
    const read = await repo.getLocal(legacyId);
    expect(read).toMatchObject({ name: "旧档案", deletedAt: null, tags: [], pinned: false, group: "", memos: {} });
    expect(read?.chart).toEqual(legacyRecord.chart);
  });

  it("accepts version-1 backup envelopes, upgrades them to version 2 on export, and rejects unknown versions", async () => {
    const target = repository();
    const text = JSON.stringify({ format: "horosa-archive", version: 1, exportedAt: timestamp, records: [legacyRecord] });
    expect(await importBackup(text, target)).toMatchObject({ imported: 1, skipped: 0, total: 1, trashed: 0 });
    expect(await target.getLocal(legacyId)).toMatchObject({ tags: [], pinned: false, group: "", memos: {}, deletedAt: null });
    const envelope = await exportBackup(target);
    expect(envelope).toMatchObject({ format: "horosa-archive", version: 2 });
    // 导入时迁移落盘：导出的 v2 记录已带全部新字段。
    expect(envelope.records[0]).toMatchObject({ tags: [], pinned: false, group: "", memos: {}, deletedAt: null });
    const fresh = repository();
    expect(await importBackup(JSON.stringify(envelope), fresh)).toMatchObject({ imported: 1, total: 1 });
    await expect(importBackup(JSON.stringify({ format: "horosa-archive", version: 3, exportedAt: timestamp, records: [] }), fresh))
      .rejects.toThrow(/version/i);
    expect(await fresh.listLocal()).toHaveLength(1);
  });

  it("round-trips a version-2 backup including trash, tags, pinned, group and memos", async () => {
    const source = repository();
    const active = await source.saveLocal(chart, { name: "往返甲", notes: "备注甲" });
    await source.updateLocal(active.id, { tags: ["重要", "事业"], pinned: true, group: "甲组", memos: { bazi: "八字批注" } });
    const removed = await source.saveLocal({ ...chart, name: "往返乙" });
    await source.deleteLocal(removed.id);
    const envelope = await exportBackup(source);
    expect(envelope).toMatchObject({ format: "horosa-archive", version: 2 });
    expect(envelope.records).toHaveLength(2);
    const trashedExport = envelope.records.find((record) => record.id === removed.id);
    expect(trashedExport?.deletedAt).toEqual(expect.any(String));
    const target = repository();
    const first = await importBackup(JSON.stringify(envelope), target);
    expect(first).toMatchObject({ imported: 2, skipped: 0, conflicts: [], total: 2, trashed: 1 });
    expect((await target.listLocal()).map((row) => row.id)).toEqual([active.id]);
    expect((await target.listLocal())[0]).toMatchObject({ tags: ["重要", "事业"], pinned: true, group: "甲组" });
    expect((await target.getLocal(active.id))?.memos).toEqual({ bazi: "八字批注" });
    const [trashRow] = await target.listLocal({ trash: true });
    expect(trashRow).toMatchObject({ id: removed.id, name: "往返乙" });
    expect(trashRow.deletedAt).toBe(trashedExport!.deletedAt);
    // 重复导入按状态幂等：活动与回收站中的完全一致记录都跳过。
    expect(await importBackup(JSON.stringify(envelope), target)).toMatchObject({ imported: 0, skipped: 2, conflicts: [], total: 2 });
    // 恢复后，再导入旧备份不得把活动记录悄悄挪回回收站，而是报告冲突。
    await target.restoreLocal(removed.id);
    expect((await target.listLocal()).map((row) => row.id).sort()).toEqual([active.id, removed.id].sort());
    expect(await importBackup(JSON.stringify(envelope), target))
      .toMatchObject({ imported: 0, skipped: 1, conflicts: [{ id: removed.id, existingId: removed.id, reason: "id" }], total: 2 });
    expect((await target.listLocal()).map((row) => row.id).sort()).toEqual([active.id, removed.id].sort());
  });

  it("preserves a different same-id trash record when importing an active copy", async () => {
    const repo = repository();
    const saved = await repo.saveLocal(chart, { name: "原始" });
    const other = await repo.saveLocal({ ...chart, name: "另一盘" });
    await repo.deleteLocal(saved.id);
    await repo.deleteLocal(other.id);
    expect(await repo.listLocal({ trash: true })).toHaveLength(2);
    // 旧备份没有 deletedAt 字段（不是显式 null），导入即恢复为活动档案。
    const { deletedAt: _dropped, ...restoredFields } = saved;
    void _dropped;
    const revived = { ...restoredFields, name: "导入版本" };
    expect(await repo.importLocal([revived])).toMatchObject({ imported: 0, skipped: 0, conflicts: [{ id: saved.id, existingId: saved.id, reason: "id" }], total: 2 });
    expect(await repo.getLocal(saved.id)).toBeUndefined();
    expect((await repo.listLocal({ trash: true })).map((row) => row.id).sort()).toEqual([other.id, saved.id].sort());
    expect(await repo.importLocal([restoredFields])).toMatchObject({ imported: 1, skipped: 0, conflicts: [], total: 2 });
    expect((await repo.getLocal(saved.id))?.name).toBe("原始");
    expect((await repo.listLocal({ trash: true })).map((row) => row.id)).toEqual([other.id]);
  });

  it("keeps trashed imports in the trash, skips identical rows, and reports conflicts without overwrites", async () => {
    const repo = repository();
    const saved = await repo.saveLocal(chart, { name: "甲" });
    await repo.deleteLocal(saved.id);
    const [trashRow] = await repo.listLocal({ trash: true });
    const identical = { ...saved, deletedAt: trashRow.deletedAt };
    expect(await repo.importLocal([identical])).toMatchObject({ imported: 0, skipped: 1, conflicts: [], total: 1 });
    const different = { ...identical, notes: "不同内容" };
    expect(await repo.importLocal([different]))
      .toMatchObject({ imported: 0, skipped: 0, conflicts: [{ id: saved.id, existingId: saved.id, reason: "id" }], total: 1 });
    expect((await repo.listLocal({ trash: true }))[0].notesPreview).toBe("");
    // 活动记录与回收站记录互不覆盖。
    const active = await repo.saveLocal({ ...chart, name: "活动盘" });
    const staleTrashed = { ...saved, id: active.id, name: "保留", deletedAt: trashRow.deletedAt };
    expect(await repo.importLocal([staleTrashed]))
      .toMatchObject({ imported: 0, skipped: 0, conflicts: [{ id: active.id, existingId: active.id, reason: "id" }], total: 2 });
    expect((await repo.getLocal(active.id))?.name).toBe("活动盘");
  });

  it("rejects malformed new fields before any write and keeps v1 field-free records valid", async () => {
    const repo = repository();
    const bad = { ...legacyRecord, tags: [""] };
    await expect(repo.importLocal([bad as ArchiveRecord])).rejects.toThrow(/tags/i);
    const badMemo = { ...legacyRecord, memos: { bazi: 7 } };
    await expect(repo.importLocal([badMemo as unknown as ArchiveRecord])).rejects.toThrow(/memos/i);
    const badDeleted = { ...legacyRecord, deletedAt: "not-a-time" };
    await expect(repo.importLocal([badDeleted as unknown as ArchiveRecord])).rejects.toThrow(/deletedAt/i);
    expect(await repo.listLocal()).toEqual([]);
    const backup = JSON.stringify({ format: "horosa-archive", version: 1, exportedAt: timestamp, records: [bad] });
    await expect(importBackup(backup, repo)).rejects.toThrow(/tags/i);
    expect(await repo.getAllLocal()).toEqual([]);
    // 合法的旧记录（无任何新字段）仍然可以解析。
    expect(parseBackup(JSON.stringify({ format: "horosa-archive", version: 1, exportedAt: timestamp, records: [legacyRecord] })).records)
      .toHaveLength(1);
  });
});
