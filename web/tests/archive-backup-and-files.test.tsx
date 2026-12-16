import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { IDBFactory, IDBObjectStore } from "fake-indexeddb";
import { createArchiveRepository, archiveRepository } from "../src/archive/repository";
import { exportBackup, importBackup, parseBackup } from "../src/archive/backup";
import { exportArchiveFile, readArchiveFile } from "../src/archive/files";
import { bridgeCall } from "../src/bridge";
import { ArchivePanel } from "../src/archive/ArchivePanel";
import type { Chart } from "../src/types";
import type { ArchiveRecord, ArchiveSummary } from "../src/archive/types";
import completePc from "../../pc-contract/fixtures/complete-natal.json";

const backupChart: Chart = {
  kind: "bazi", name: "备份盘",
  params: { date: "2000-02-03", time: "10:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "female" },
  coreVersion: "core-pinned", calculatedAt: "2026-10-02T10:00:00.123456Z",
  result: { deep: [{ seed: 17, choices: [6, 0, 2], text: "原始" }] },
};
const compatChart: Chart = {
  kind: "bazi", name: "兼容测试盘",
  params: { date: "1990-01-02", time: "12:34:56", zone: "+08:00", latitude: 31.2, longitude: 121.5, gender: "male" },
  coreVersion: "pinned-core-compat", calculatedAt: "2026-10-02T04:05:06.123456Z", result: { seed: 17 },
};
const pcChart = {
  cid: "local-123", name: "PC 命盘", birth: "1990-01-01 10:00:00", zone: "+08:00",
  lat: "31n12", lon: "121e30", gender: 1, hsys: 2, indiaDashaSeed: [9, 3], memoAstro: "西洋备注",
  memo: "综合备注", orbs: { Sun: 6 }, futureField: { preserve: [false, 0] }, payload: JSON.stringify({ seed: 991, chosen: [2, 5] }),
};
const pcCase = {
  cid: "local-case-456", event: "PC 事盘", caseType: "tarot", divTime: "2026-09-30 20:00:00",
  zone: "+08:00", lat: 32, lon: 118, sourceModule: "tarot", memo: "事盘备注", payload: JSON.stringify({ cards: [7, 11, 21], seed: 321 }),
};
const pcEnvelope = (format: string, records: unknown[]) =>
  JSON.stringify({ format, version: 1, exportedAt: "2026-10-02 12:00:00", total: records.length,
    [format === "horosa-local-charts" ? "charts" : "cases"]: records });
const repository = (indexedDB = new IDBFactory()) => createArchiveRepository({ indexedDB });

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("archive backup", () => {
  it("preserves duplicate/conflict and PC note rules without newer Object.hasOwn", async () => {
    const source = repository();
    const saved = await source.saveLocal(backupChart);
    const text = JSON.stringify(await exportBackup(source));
    const hasOwn = Object.hasOwn;
    for (const method of ["get", "count"] as const) {
      const original = IDBObjectStore.prototype[method];
      vi.spyOn(IDBObjectStore.prototype, method).mockImplementation(function (this: IDBObjectStore, key?: IDBValidKey | IDBKeyRange) {
        const prior = Object.hasOwn;
        let request: IDBRequest;
        try { Object.hasOwn = hasOwn; request = original.call(this, key as IDBValidKey); }
        finally { Object.hasOwn = prior; }
        let callback: IDBRequest["onsuccess"] = null;
        Object.defineProperty(request, "onsuccess", { configurable: true,
          get: () => callback && function (this: IDBRequest, event: Event) {
            const before = Object.hasOwn;
            try { Object.hasOwn = undefined as unknown as typeof Object.hasOwn; return callback!.call(this, event); }
            finally { Object.hasOwn = before; }
          }, set: (value: IDBRequest["onsuccess"]) => { callback = value; } });
        return request;
      });
    }
    let duplicate, conflict, mapped;
    try {
      duplicate = await importBackup(text, source);
      conflict = await importBackup(JSON.stringify({ format: "xuanyu-archive", version: 1, exportedAt: saved.createdAt,
        records: [{ ...saved, notes: "conflict" }] }), source);
      Object.hasOwn = undefined as unknown as typeof Object.hasOwn;
      mapped = parseBackup(pcEnvelope("horosa-local-charts", [{ ...pcChart, hasOwnProperty: "preserve", notes: "own note" }]));
    } finally { Object.hasOwn = hasOwn; }
    expect(duplicate).toMatchObject({ imported: 0, skipped: 1, conflicts: [], total: 1 });
    expect(conflict).toMatchObject({ imported: 0, skipped: 0, conflicts: [{ id: saved.id, existingId: saved.id, reason: "id" }] });
    expect(await source.getAllLocal()).toEqual([saved]);
    expect(mapped!.records[0].notes).toContain("own note");
    expect(mapped!.records[0].legacy!.raw).toEqual({ ...pcChart, hasOwnProperty: "preserve", notes: "own note" });
  });

  it("ignores inherited PC notes while preserving shadowed own-property names on older engines", () => {
    const hasOwn = Object.hasOwn;
    const inherited = Object.getOwnPropertyDescriptor(Object.prototype, "memoBaZi");
    let mapped;
    try {
      Object.hasOwn = undefined as unknown as typeof Object.hasOwn;
      Object.defineProperty(Object.prototype, "memoBaZi", { value: "inherited note", configurable: true });
      mapped = parseBackup(pcEnvelope("horosa-local-charts", [{ ...pcChart, hasOwnProperty: null }]));
    } finally {
      Object.hasOwn = hasOwn;
      if (inherited) Object.defineProperty(Object.prototype, "memoBaZi", inherited);
      else Reflect.deleteProperty(Object.prototype, "memoBaZi");
    }
    expect(mapped!.records[0].notes).not.toContain("inherited note");
    expect(mapped!.records[0].notes).toContain(pcChart.memo);
    expect(mapped!.records[0].legacy!.raw).toEqual({ ...pcChart, hasOwnProperty: null });
  });

  it("exports and restores complete records with the versioned archive envelope", async () => {
    const source = repository();
    const saved = await source.saveLocal(backupChart, { recordType: "case", notes: "备份备注", settings: { theme: { key: "value" } } });
    const persistedBytes = JSON.stringify(saved);
    const envelope = await exportBackup(source);
    expect(envelope).toEqual({ format: "xuanyu-archive", version: 2, exportedAt: expect.any(String), records: [saved] });
    const target = repository();
    const result = await importBackup(JSON.stringify(envelope), target);
    expect(result).toMatchObject({ imported: 1, skipped: 0, conflicts: [], warnings: [], total: 1 });
    expect(await target.getLocal(saved.id)).toEqual(saved);
    expect(JSON.stringify(envelope.records[0])).toBe(persistedBytes);
    expect(JSON.stringify(await target.getLocal(saved.id))).toBe(persistedBytes);
    expect((await target.getLocal(saved.id))?.chart).not.toHaveProperty("calculationFormat");
    expect(await importBackup(JSON.stringify(envelope), target)).toMatchObject({ imported: 0, skipped: 1, total: 1 });
  });

  it("exports all 1000 records at the count boundary and restores them without truncation", async () => {
    const source = repository();
    const first = await source.saveLocal(backupChart);
    const batch = Array.from({ length: 999 }, (_, index) => ({ ...first,
      id: `${index.toString(16).padStart(8, "0")}-0000-4000-8000-000000000000`, name: `盘 ${index}` }));
    await source.importLocal(batch);
    const envelope = await exportBackup(source);
    expect(envelope.records).toHaveLength(1000);
    expect(parseBackup(JSON.stringify(envelope)).records).toHaveLength(1000);
    const target = repository();
    expect(await importBackup(JSON.stringify(envelope), target)).toMatchObject({ imported: 1000, total: 1000 });
    expect(await target.getLocal(first.id)).toEqual(first);
    expect(await target.getLocal(batch[998].id)).toEqual(batch[998]);
  });

  it("rejects an all-record export over 1000 with an actionable error and leaves all records intact", async () => {
    const source = repository();
    const first = await source.saveLocal(backupChart);
    const batch = Array.from({ length: 1000 }, (_, index) => ({ ...first,
      id: `${index.toString(16).padStart(8, "0")}-0000-4000-8000-000000000000` }));
    await source.importLocal(batch);
    const error = await exportBackup(source).then(() => null, (failure: Error) => failure.message);
    expect(error).toMatch(/导出.*1000.*减少.*重试/);
    expect(await source.listLocal()).toHaveLength(1001);
    expect(await source.getLocal(batch[999].id)).toEqual(batch[999]);
  });

  it.each([-1, 0, 1])("preflights the complete 50 MiB envelope with byte offset %i, including overhead", async (offset) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-02T12:00:00.000Z"));
    const source = repository();
    const timestamp = "2026-10-02T12:00:00.000Z";
    const record: ArchiveRecord = { formatVersion: 1, id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      createdAt: timestamp, updatedAt: timestamp, recordType: "chart", name: "字节边界", kind: "pc-legacy",
      notes: "", settings: {}, legacy: { format: "boundary-fixture", raw: "", unmappedFields: [] } };
    const emptyEnvelope = { format: "xuanyu-archive", version: 1, exportedAt: timestamp, records: [record] };
    const limit = 50 * 1024 * 1024;
    const overhead = new TextEncoder().encode(JSON.stringify(emptyEnvelope)).byteLength;
    const marker = "完整原文结尾";
    const markerBytes = new TextEncoder().encode(marker).byteLength;
    record.legacy.raw = "x".repeat(limit + offset - overhead - markerBytes) + marker;
    expect(new TextEncoder().encode(JSON.stringify([record])).byteLength).toBeLessThan(limit);
    await source.importLocal([record]);
    if (offset > 0) {
      const error = await exportBackup(source).then(() => null, (failure: Error) => failure.message);
      expect(error).toMatch(/导出.*50 MB.*减少.*重试/);
      expect(await source.listLocal()).toHaveLength(1);
    } else {
      const envelope = await exportBackup(source);
      const text = JSON.stringify(envelope);
      expect(new TextEncoder().encode(text).byteLength).toBe(limit + offset);
      const parsed = parseBackup(text);
      expect(parsed.records).toHaveLength(1);
      expect((parsed.records[0].legacy?.raw as string).endsWith(marker)).toBe(true);
      expect(parsed.records[0].legacy?.raw).toEqual(record.legacy.raw);
      if (offset === 0) {
        const target = repository();
        expect(await importBackup(text, target)).toMatchObject({ imported: 1, total: 1 });
        expect((await target.getLocal(record.id))?.legacy?.raw).toEqual(record.legacy.raw);
      }
    }
  }, 20000);

  it("parses without writes and preserves actual PC chart fields and every unmapped top-level key", async () => {
    const target = repository();
    const text = pcEnvelope("horosa-local-charts", [pcChart]);
    const parsed = parseBackup(text);
    expect(await target.listLocal()).toEqual([]);
    expect(parsed.records).toHaveLength(1);
    const record = parsed.records[0];
    expect(record.id).not.toBe(pcChart.cid);
    expect(record).toMatchObject({ name: "PC 命盘", recordType: "chart", kind: "pc-legacy",
      settings: { pcInput: { birth: pcChart.birth, lat: "31n12", lon: "121e30", hsys: 2, indiaDashaSeed: [9, 3], orbs: { Sun: 6 } } },
      legacy: { format: "horosa-local-charts", raw: pcChart, unmappedFields: ["futureField", "payload"] } });
    expect(record.chart).toBeUndefined();
    expect(record.notes).toContain("综合备注");
    expect(record.notes).toContain("西洋备注");
    expect(parsed.warnings).toEqual(expect.arrayContaining([
      expect.objectContaining({ code: "unmapped-fields", fields: ["futureField", "payload"] }),
      expect.objectContaining({ code: "legacy-only", message: expect.stringContaining("旧版桌面档案") }),
    ]));
    const result = await importBackup(text, target);
    expect(result).toMatchObject({ imported: 1, total: 1, legacyOnly: 1 });
    const summary = (await target.listLocal())[0];
    expect(summary.restoreLabel).toBe("旧版桌面档案");
    expect(summary.legacy).not.toHaveProperty("raw");
    const restored = await target.getLocal(summary.id);
    expect(restored?.legacy?.raw).toEqual(pcChart);
    const envelope = await exportBackup(target);
    const second = repository();
    await importBackup(JSON.stringify(envelope), second);
    expect((await second.getAllLocal())[0].legacy?.raw).toEqual(pcChart);
  });

  it("supports the actual PC case envelope without inventing results or random choices", async () => {
    const target = repository();
    const result = await importBackup(pcEnvelope("horosa-local-cases", [pcCase]), target);
    expect(result).toMatchObject({ imported: 1, legacyOnly: 1 });
    const [record] = await target.getAllLocal();
    expect(record).toMatchObject({ name: "PC 事盘", kind: "tarot", recordType: "case", notes: "事盘备注" });
    expect(record.chart).toBeUndefined();
    expect(record.legacy?.raw).toEqual(pcCase);
    expect(record.legacy?.unmappedFields).toEqual(["payload"]);
  });

  it("maps only explicitly complete Chart-shaped PC payloads and retains the original", async () => {
    const target = repository();
    const row = { cid: "complete-payload", name: "PC 完整盘", payload: JSON.stringify(backupChart), settings: { zoom: 2 } };
    const result = await importBackup(pcEnvelope("horosa-local-charts", [row]), target);
    expect(result).toMatchObject({ imported: 1, legacyOnly: 0 });
    const [record] = await target.getAllLocal();
    expect(record.chart).toEqual(backupChart);
    expect(record.kind).toBe("bazi");
    expect(record.settings).toMatchObject({ pcSettings: { zoom: 2 } });
    expect(record.legacy?.raw).toEqual(row);
    expect(record.legacy?.unmappedFields).toEqual([]);
  });

  it("preserves 3.13 primary direction settings through PC import and backup", async () => {
    const target = repository();
    const values = { pdTradConverse: 0, pdAspectSide: 2, pdIgnoreSigLat: 1,
      pdIgnorePromLat: 1, pdLunarParallax: 1, pdTruePosition: 1 };
    const row = { ...pcChart, cid: "pc-primary-settings", ...values };
    await importBackup(pcEnvelope("horosa-local-charts", [row]), target);
    const [record] = await target.getAllLocal();
    expect(record.settings).toMatchObject({ pcInput: values });
    expect(record.legacy?.unmappedFields).not.toContain("pdTradConverse");
    const restored = repository();
    await importBackup(JSON.stringify(await exportBackup(target)), restored);
    expect((await restored.getLocal(record.id))?.settings).toMatchObject({ pcInput: values });
  });

  it("maps a complete tagged PC payload without changing the raw legacy row or encoded context", async () => {
    const target = repository();
    const row = { cid: "complete-pc-payload", name: "PC 标签", payload: JSON.stringify(completePc) };
    expect(await importBackup(pcEnvelope("horosa-local-charts", [row]), target)).toMatchObject({ imported: 1, legacyOnly: 0 });
    const [record] = await target.getAllLocal();
    expect(record.chart).toEqual(completePc);
    expect(record.legacy?.raw).toEqual(row);
    const restored = repository();
    await importBackup(JSON.stringify(await exportBackup(target)), restored);
    expect(await restored.getLocal(record.id)).toEqual(record);
  });

  it.each([null, "future-v2"])("preserves malformed present %j markers in legacy payloads without manufacturing normalized charts", async (marker) => {
    const target = repository();
    const row = { cid: "invalid-marker", payload: JSON.stringify({ ...backupChart, calculationFormat: marker }) };
    expect(await importBackup(pcEnvelope("horosa-local-charts", [row]), target)).toMatchObject({ imported: 1, legacyOnly: 1 });
    const [record] = await target.getAllLocal();
    expect(record.chart).toBeUndefined();
    expect(record.legacy?.raw).toEqual(row);
  });

  it.each([
    { label: "invalid timestamp", changes: { calculatedAt: "invalid" } },
    { label: "null result", changes: { result: null } },
    { label: "empty object result", changes: { result: {} } },
    { label: "array result", changes: { result: [] } },
    { label: "number result", changes: { result: 7 } },
    { label: "string result", changes: { result: "not a calculation" } },
  ].flatMap((scenario) => ["horosa-local-charts", "horosa-local-cases"].map((format) => ({ ...scenario, format }))))(
    "preserves $label in $format as legacy-only with raw, warnings and pending label", async ({ changes, format }) => {
      const target = repository();
      const raw = { cid: "bad-payload", payload: JSON.stringify({ ...backupChart, ...changes }) };
      const text = pcEnvelope(format, [raw]);
      const parsed = parseBackup(text);
      expect(parsed.records[0].chart).toBeUndefined();
      expect(parsed.records[0].legacy?.raw).toEqual(raw);
      expect(parsed.records[0].legacy?.unmappedFields).toEqual(["payload"]);
      expect(parsed.legacyOnly).toBe(1);
      expect(parsed.warnings).toEqual(expect.arrayContaining([
        expect.objectContaining({ code: "legacy-only", message: expect.stringContaining("旧版桌面档案") }),
        expect.objectContaining({ code: "unmapped-fields", fields: ["payload"] }),
      ]));
      const result = await importBackup(text, target);
      expect(result).toMatchObject({ imported: 1, total: 1, legacyOnly: 1 });
      const [summary] = await target.listLocal();
      expect(summary.restoreLabel).toBe("旧版桌面档案");
      expect((await target.getLocal(summary.id))?.legacy?.raw).toEqual(raw);
      expect((await target.getLocal(summary.id))?.chart).toBeUndefined();
    });

  it("deduplicates PC format/cid and reports changed rows without overwriting", async () => {
    const target = repository();
    const text = pcEnvelope("horosa-local-cases", [pcCase]);
    await importBackup(text, target);
    const [before] = await target.getAllLocal();
    expect(await importBackup(text, target)).toMatchObject({ imported: 0, skipped: 1, conflicts: [], total: 1 });
    const conflict = await importBackup(pcEnvelope("horosa-local-cases", [{ ...pcCase, memo: "different" }]), target);
    expect(conflict).toMatchObject({ imported: 0, skipped: 0, conflicts: [{ existingId: before.id, reason: "legacy-identity" }], total: 1 });
    expect(await target.getLocal(before.id)).toEqual(before);
    await importBackup(pcEnvelope("horosa-local-charts", [{ ...pcChart, cid: pcCase.cid }]), target);
    expect(await target.listLocal()).toHaveLength(2);
  });

  it("warns when missing cid makes repeat-import identification impossible", async () => {
    const target = repository();
    const text = pcEnvelope("horosa-local-cases", [{ event: "无 cid", payload: "{unadapted}" }]);
    const result = await importBackup(text, target);
    expect(result.warnings).toEqual(expect.arrayContaining([expect.objectContaining({ code: "missing-cid", message: expect.stringContaining("重复导入") })]));
    await importBackup(text, target);
    expect(await target.listLocal()).toHaveLength(2);
  });

  it.each([
    { text: "{broken", error: /malformed JSON/i },
    { text: JSON.stringify({ format: "unknown", version: 1, records: [] }), error: /unsupported.*format/i },
    { text: JSON.stringify({ format: "xuanyu-archive", version: 3, exportedAt: "2026-10-02T00:00:00Z", records: [] }), error: /version/i },
    { text: JSON.stringify({ format: "horosa-local-charts", version: 1, cases: [] }), error: /charts.*array/i },
    { text: JSON.stringify({ format: "horosa-local-cases", version: "1", cases: [] }), error: /version/i },
    { text: JSON.stringify({ format: "horosa-local-cases", version: 1, cases: [pcCase, null] }), error: /PC row.*object/i },
  ])("rejects malformed or unsupported backups before any write: $text", async ({ text, error }) => {
    const target = repository();
    await expect(importBackup(text, target)).rejects.toThrow(error);
    expect(await target.listLocal()).toEqual([]);
  });

  it("validates archive record content atomically", async () => {
    const source = repository();
    const saved = await source.saveLocal(backupChart);
    const target = repository();
    const envelope = { format: "xuanyu-archive", version: 1, exportedAt: "2026-10-02T00:00:00Z",
      records: [saved, { ...saved, id: "44444444-4444-4444-8444-444444444444", chart: undefined, legacy: undefined }] };
    await expect(importBackup(JSON.stringify(envelope), target)).rejects.toThrow(/chart or legacy/i);
    expect(await target.listLocal()).toEqual([]);
  });

  it("rejects count/byte limits and oversized PC settings without truncation", async () => {
    const target = repository();
    await expect(importBackup(pcEnvelope("horosa-local-cases", Array(1001).fill(pcCase)), target)).rejects.toThrow(/1000/);
    await expect(importBackup(" ".repeat(50 * 1024 * 1024 + 1), target)).rejects.toThrow(/50 MB/);
    await expect(importBackup(pcEnvelope("horosa-local-charts", [{ ...pcChart, orbs: { big: "x".repeat(256 * 1024) } }]), target)).rejects.toThrow(/settings/);
    expect(await target.listLocal()).toEqual([]);
  });

  it("rolls back an entire backup when a later row hits a quota-like failure", async () => {
    const target = repository();
    const put = IDBObjectStore.prototype.put;
    let summaries = 0;
    vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(function (this: IDBObjectStore, ...args) {
      if (this.name === "summaries" && ++summaries === 2) throw new DOMException("disk full", "QuotaExceededError");
      return put.apply(this, args);
    });
    await expect(importBackup(pcEnvelope("horosa-local-cases", [pcCase, { ...pcCase, cid: "second" }]), target)).rejects.toThrow(/QuotaExceededError/);
    expect(await target.getAllLocal()).toEqual([]);
    expect(await target.listLocal()).toEqual([]);
  });
});

describe("迁移与兼容", () => {
  const timestamp = "2026-10-02T00:00:00.000Z";
  const legacyId = "11111111-1111-4111-8111-111111111111";
  const legacyRecord: ArchiveRecord = {
    formatVersion: 1, id: legacyId, createdAt: timestamp, updatedAt: timestamp,
    recordType: "chart", name: "旧档案", kind: "bazi", notes: "旧备注", settings: {},
    chart: { kind: "bazi", name: "旧档案",
      params: { date: "1990-01-02", time: "12:34:56", zone: "+08:00", latitude: 31.2, longitude: 121.5, gender: "male" },
      coreVersion: "old-core", calculatedAt: timestamp, result: { seed: 1 } },
  };

  async function writeRawLegacy(indexedDB: IDBFactory) {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("xuanyu.archives", 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      const summary: ArchiveSummary = {
        formatVersion: 1, id: legacyId, createdAt: timestamp, updatedAt: timestamp,
        recordType: "chart", name: "旧档案", kind: "bazi", notes: "旧备注", settings: {}, notesPreview: "旧备注",
        chart: { kind: "bazi", name: "旧档案", params: legacyRecord.chart!.params as Chart["params"], coreVersion: "old-core", calculatedAt: timestamp },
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
    const text = JSON.stringify({ format: "xuanyu-archive", version: 1, exportedAt: timestamp, records: [legacyRecord] });
    expect(await importBackup(text, target)).toMatchObject({ imported: 1, skipped: 0, total: 1, trashed: 0 });
    expect(await target.getLocal(legacyId)).toMatchObject({ tags: [], pinned: false, group: "", memos: {}, deletedAt: null });
    const envelope = await exportBackup(target);
    expect(envelope).toMatchObject({ format: "xuanyu-archive", version: 2 });
    expect(envelope.records[0]).toMatchObject({ tags: [], pinned: false, group: "", memos: {}, deletedAt: null });
    const fresh = repository();
    expect(await importBackup(JSON.stringify(envelope), fresh)).toMatchObject({ imported: 1, total: 1 });
    await expect(importBackup(JSON.stringify({ format: "xuanyu-archive", version: 3, exportedAt: timestamp, records: [] }), fresh))
      .rejects.toThrow(/version/i);
    expect(await fresh.listLocal()).toHaveLength(1);
  });

  it("round-trips a version-2 backup including trash, tags, pinned, group and memos", async () => {
    const source = repository();
    const active = await source.saveLocal(compatChart, { name: "往返甲", notes: "备注甲" });
    await source.updateLocal(active.id, { tags: ["重要", "事业"], pinned: true, group: "甲组", memos: { bazi: "八字批注" } });
    const removed = await source.saveLocal({ ...compatChart, name: "往返乙" });
    await source.deleteLocal(removed.id);
    const envelope = await exportBackup(source);
    expect(envelope).toMatchObject({ format: "xuanyu-archive", version: 2 });
    expect(envelope.records).toHaveLength(2);
    const trashedExport = envelope.records.find((record) => record.id === removed.id);
    expect(trashedExport?.deletedAt).toEqual(expect.any(String));
    const target = repository();
    expect(await importBackup(JSON.stringify(envelope), target)).toMatchObject({ imported: 2, skipped: 0, conflicts: [], total: 2, trashed: 1 });
    expect((await target.listLocal()).map((row) => row.id)).toEqual([active.id]);
    expect((await target.listLocal())[0]).toMatchObject({ tags: ["重要", "事业"], pinned: true, group: "甲组" });
    expect((await target.getLocal(active.id))?.memos).toEqual({ bazi: "八字批注" });
    const [trashRow] = await target.listLocal({ trash: true });
    expect(trashRow).toMatchObject({ id: removed.id, name: "往返乙" });
    expect(trashRow.deletedAt).toBe(trashedExport!.deletedAt);
    expect(await importBackup(JSON.stringify(envelope), target)).toMatchObject({ imported: 0, skipped: 2, conflicts: [], total: 2 });
    await target.restoreLocal(removed.id);
    expect((await target.listLocal()).map((row) => row.id).sort()).toEqual([active.id, removed.id].sort());
    expect(await importBackup(JSON.stringify(envelope), target))
      .toMatchObject({ imported: 0, skipped: 1, conflicts: [{ id: removed.id, existingId: removed.id, reason: "id" }], total: 2 });
    expect((await target.listLocal()).map((row) => row.id).sort()).toEqual([active.id, removed.id].sort());
  });

  it("preserves a different same-id trash record when importing an active copy", async () => {
    const repo = repository();
    const saved = await repo.saveLocal(compatChart, { name: "原始" });
    const other = await repo.saveLocal({ ...compatChart, name: "另一盘" });
    await repo.deleteLocal(saved.id);
    await repo.deleteLocal(other.id);
    expect(await repo.listLocal({ trash: true })).toHaveLength(2);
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
    const saved = await repo.saveLocal(compatChart, { name: "甲" });
    await repo.deleteLocal(saved.id);
    const [trashRow] = await repo.listLocal({ trash: true });
    const identical = { ...saved, deletedAt: trashRow.deletedAt };
    expect(await repo.importLocal([identical])).toMatchObject({ imported: 0, skipped: 1, conflicts: [], total: 1 });
    const different = { ...identical, notes: "不同内容" };
    expect(await repo.importLocal([different]))
      .toMatchObject({ imported: 0, skipped: 0, conflicts: [{ id: saved.id, existingId: saved.id, reason: "id" }], total: 1 });
    expect((await repo.listLocal({ trash: true }))[0].notesPreview).toBe("");
    const active = await repo.saveLocal({ ...compatChart, name: "活动盘" });
    const staleTrashed = { ...saved, id: active.id, name: "保留", deletedAt: trashRow.deletedAt };
    expect(await repo.importLocal([staleTrashed]))
      .toMatchObject({ imported: 0, skipped: 0, conflicts: [{ id: active.id, existingId: active.id, reason: "id" }], total: 2 });
    expect((await repo.getLocal(active.id))?.name).toBe("活动盘");
  });

  it("rejects malformed new fields before any write and keeps v1 field-free records valid", async () => {
    const repo = repository();
    const bad = { ...legacyRecord, tags: [""] };
    await expect(repo.importLocal([bad as ArchiveRecord])).rejects.toThrow(/tags/i);
    await expect(repo.importLocal([{ ...legacyRecord, memos: { bazi: 7 } } as unknown as ArchiveRecord])).rejects.toThrow(/memos/i);
    await expect(repo.importLocal([{ ...legacyRecord, deletedAt: "not-a-time" } as unknown as ArchiveRecord])).rejects.toThrow(/deletedAt/i);
    expect(await repo.listLocal()).toEqual([]);
    await expect(importBackup(JSON.stringify({ format: "xuanyu-archive", version: 1, exportedAt: timestamp, records: [bad] }), repo)).rejects.toThrow(/tags/i);
    expect(await repo.getAllLocal()).toEqual([]);
    expect(parseBackup(JSON.stringify({ format: "xuanyu-archive", version: 1, exportedAt: timestamp, records: [legacyRecord] })).records).toHaveLength(1);
  });
});

describe("archive files", () => {
  const capabilities = { platform: "android", archive: { version: 1, actions: ["import", "export"], maxBytes: 52428800, chunkBytes: 24576 } };
  let requests: any[];

  function native(handler: (request: any) => unknown | Promise<unknown>) {
    vi.stubGlobal("XuanyuNative", {
      postMessage(raw: string) {
        const request = JSON.parse(raw);
        requests.push({ ...request, wireLength: raw.length });
        Promise.resolve().then(() => handler(request)).then((data) => {
          if (data === undefined) return;
          (window as any).xuanyuReceive({ id: request.id, ok: true, data });
        }, (error) => (window as any).xuanyuReceive({ id: request.id, ok: false, error: { message: error.message } }));
      },
    });
  }

  beforeEach(() => {
    requests = [];
    window.history.replaceState(null, "", "/#archive");
  });

  it("exports ordered bounded byte chunks preserving Unicode and waits for native close", async () => {
    const backup = { text: "甲😀".repeat(13000) };
    const bytes: number[] = [];
    let closed = false;
    native(({ type, payload }) => {
      if (type === "getPlatform") return capabilities;
      if (type === "archiveExportStart") return { handle: "picked" };
      if (type === "archiveWrite") {
        expect(payload.index).toBe(requests.filter((r) => r.type === "archiveWrite").length - 1);
        bytes.push(...Uint8Array.from(atob(payload.base64), (c) => c.charCodeAt(0)));
        return { bytes: bytes.length };
      }
      if (type === "archiveFinish") { closed = true; return { saved: true }; }
      return {};
    });
    expect(await exportArchiveFile(backup)).toBe("saved");
    expect(closed).toBe(true);
    expect(new TextDecoder().decode(new Uint8Array(bytes))).toBe(JSON.stringify(backup));
    expect(requests.filter((r) => r.type === "archiveWrite").length).toBeGreaterThan(1);
    expect(requests.every((r) => r.wireLength < 65536)).toBe(true);
  });

  it("uses a safe suggested JSON filename for other exports", async () => {
    native(({ type, payload }) => type === "getPlatform" ? capabilities : type === "archiveExportStart" ? { handle: "picked" } :
      type === "archiveWrite" ? { bytes: atob(payload.base64).length } : type === "archiveFinish" ? { saved: true } : {});
    await exportArchiveFile({ sessions: [] }, undefined, "xuanyu-ai-conversations-2026-11-09.json");
    expect(requests.find((request) => request.type === "archiveExportStart").payload.filename).toBe("xuanyu-ai-conversations-2026-11-09.json");
  });

  it("strictly decodes a Unicode codepoint split between import chunks", async () => {
    native(({ type, payload }) => {
      if (type === "getPlatform") return capabilities;
      if (type === "archiveImportStart") return { handle: "picked", bytes: 9 };
      if (type === "archiveRead") return payload.index === 0
        ? { index: 0, base64: "IueU", done: false, bytes: 3 }
        : { index: 1, base64: "svCfmIAi", done: true, bytes: 9 };
      return {};
    });
    expect(await readArchiveFile()).toBe('"甲😀"');
  });

  it("flushes UTF-8 without explicit undefined for older WebView decoders", async () => {
    const Decoder = TextDecoder;
    vi.stubGlobal("TextDecoder", class extends Decoder {
      decode(input?: AllowSharedBufferSource, options?: TextDecodeOptions) {
        if (arguments.length && input === undefined) throw new TypeError("Expected ArrayBuffer or ArrayBufferView");
        return arguments.length ? super.decode(input, options) : super.decode();
      }
    });
    native(({ type }) => type === "getPlatform" ? capabilities : type === "archiveImportStart" ? { handle: "picked" } :
      type === "archiveRead" ? { index: 0, base64: "IueUsvCfmIAi", bytes: 9, done: true } : {});
    expect(await readArchiveFile()).toBe('"甲😀"');
    vi.stubGlobal("XuanyuNative", undefined);
    expect(await readArchiveFile(new File(['"甲😀"'], "unicode.json"))).toBe('"甲😀"');
    await expect(readArchiveFile(new File([new Uint8Array([0xe7, 0x94])], "truncated.json"))).rejects.toThrow(/编码不支持或已损坏/);
    vi.stubGlobal("indexedDB", new IDBFactory());
    const existing = await archiveRepository.saveLocal({ kind: "astrology", name: "preserved",
      params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", gender: "male", latitude: 39.9, longitude: 116.4 },
      coreVersion: "fixture", calculatedAt: "2026-10-02T00:00:00Z", result: { retained: "中文🙂" } });
    native(({ type }) => type === "getPlatform" ? capabilities : type === "archiveImportStart" ? { handle: "picked" } :
      type === "archiveRead" ? { index: 0, base64: "55Q=", bytes: 2, done: true } : {});
    render(createElement(ArchivePanel, { session: null, generation: 0, onLogin() {}, onOpen() {}, onSave() {} }));
    fireEvent.click(screen.getByRole("button", { name: "导入备份" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/编码不支持或已损坏/);
    expect(await archiveRepository.getAllLocal()).toEqual([existing]);
  });

  it("export stays pending until the native file is closed and confirmed", async () => {
    let close!: (value: any) => void;
    native(({ type, payload }) => type === "getPlatform" ? capabilities : type === "archiveExportStart" ? { handle: "picked" } :
      type === "archiveWrite" ? { bytes: atob(payload.base64).length } : type === "archiveFinish" ? new Promise((resolve) => { close = resolve; }) : {});
    let settled = false;
    const pending = exportArchiveFile({ records: [] }).then((result) => { settled = true; return result; });
    await vi.waitFor(() => expect(close).toBeTypeOf("function"));
    expect(settled).toBe(false);
    close({ saved: true });
    expect(await pending).toBe("saved");
  });

  it("rejects malformed UTF-8 instead of silently replacing preserved fields", async () => {
    native(({ type }) => type === "getPlatform" ? capabilities : type === "archiveImportStart" ? { handle: "picked" } :
      type === "archiveRead" ? { index: 0, base64: "wyg=", done: true, bytes: 2 } : {});
    await expect(readArchiveFile()).rejects.toThrow(/编码不支持或已损坏/);
    expect(requests.some((r) => r.type === "archiveCancel" && r.payload.handle === "picked")).toBe(true);
  });

  it("browser byte reads reject malformed UTF-8 too", async () => {
    vi.stubGlobal("XuanyuNative", undefined);
    await expect(readArchiveFile(new File([new Uint8Array([0xc3, 0x28])], "invalid.json"))).rejects.toThrow(/编码不支持或已损坏/);
  });

  it("native without advertised file actions cannot claim browser export success", async () => {
    native(() => ({ platform: "harmony", version: "0.2.0" }));
    await expect(exportArchiveFile({ records: [] })).rejects.toThrow(/不支持.*备份/);
    expect(requests.map((r) => r.type)).toEqual(["getPlatform"]);
  });

  it("unsupported native import displays an upgrade action and leaves the database untouched", async () => {
    vi.stubGlobal("indexedDB", new IDBFactory());
    native(() => ({ platform: "android" }));
    render(createElement(ArchivePanel, { session: null, generation: 0, onLogin() {}, onOpen() {}, onSave() {} }));
    fireEvent.click(screen.getByRole("button", { name: "导入备份" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/不支持备份文件.*升级/);
    expect(await archiveRepository.getAllLocal()).toEqual([]);
  });

  it("picker cancellation never becomes a saved export", async () => {
    native(({ type }) => type === "getPlatform" ? capabilities : { cancelled: true });
    await expect(exportArchiveFile({ records: [] })).rejects.toThrow(/已取消/);
    expect(requests.some((r) => r.type === "archiveWrite")).toBe(false);
  });

  it("native write failure cancels its handle and never finishes", async () => {
    native(({ type }) => { if (type === "getPlatform") return capabilities; if (type === "archiveExportStart") return { handle: "picked" }; if (type === "archiveWrite") throw new Error("文件写入失败"); return {}; });
    await expect(exportArchiveFile({ records: [] })).rejects.toThrow(/写入失败/);
    expect(requests.some((r) => r.type === "archiveCancel" && r.payload.handle === "picked")).toBe(true);
    expect(requests.some((r) => r.type === "archiveFinish")).toBe(false);
  });

  it("rejects files above 50 MiB before starting any read", async () => {
    vi.stubGlobal("XuanyuNative", undefined);
    const file = new File(["{}"], "huge.json"); Object.defineProperty(file, "size", { value: 52428801 });
    await expect(readArchiveFile(file)).rejects.toThrow(/50 MB/);
  });

  it("rejects a native declared oversized file before requesting data", async () => {
    native(({ type }) => type === "getPlatform" ? capabilities : type === "archiveImportStart" ? { handle: "picked", bytes: 52428801 } : {});
    await expect(readArchiveFile()).rejects.toThrow(/50 MB/);
    expect(requests.some((r) => r.type === "archiveRead")).toBe(false);
  });

  it("rejects out-of-order native chunks and releases the handle", async () => {
    native(({ type }) => type === "getPlatform" ? capabilities : type === "archiveImportStart" ? { handle: "picked" } : type === "archiveRead" ? { index: 1, base64: "e30=", bytes: 2, done: true } : {});
    await expect(readArchiveFile()).rejects.toThrow(/读取异常/);
    expect(requests.some((r) => r.type === "archiveCancel")).toBe(true);
  });

  it.each([1, 3])("rejects native data that differs from its declared %i-byte length", async (expectedBytes) => {
    native(({ type }) => type === "getPlatform" ? capabilities
      : type === "archiveImportStart" ? { handle: "picked", bytes: expectedBytes, byteCountVerified: true }
        : type === "archiveRead" ? { index: 0, base64: "e30=", bytes: 2, done: true } : {});
    await expect(readArchiveFile()).rejects.toThrow(/读取不完整/);
    expect(requests.some((request) => request.type === "archiveCancel" && request.payload.handle === "picked")).toBe(true);
  });

  it("keeps optional provider size hints compatible with Android document streams", async () => {
    native(({ type }) => type === "getPlatform" ? capabilities
      : type === "archiveImportStart" ? { handle: "picked", bytes: 1 }
        : type === "archiveRead" ? { index: 0, base64: "e30=", bytes: 2, done: true } : {});
    expect(await readArchiveFile()).toBe("{}");
  });

  it("page change while a picker is pending cancels before import can start", async () => {
    let release!: (value: any) => void;
    native(({ type }) => type === "getPlatform" ? capabilities : type === "archiveImportStart" ? new Promise((resolve) => { release = resolve; }) : {});
    const pending = readArchiveFile();
    await vi.waitFor(() => expect(release).toBeTypeOf("function"));
    window.history.pushState(null, "", "/#other");
    release({ handle: "picked" });
    await expect(pending).rejects.toThrow(/取消|页面/);
    expect(requests.some((r) => r.type === "archiveRead")).toBe(false);
  });

  it("timeout cancels the native request and ignores a late response", async () => {
    vi.useFakeTimers();
    native(() => undefined);
    const pending = bridgeCall("archiveImportStart", {}, { timeoutMs: 100 });
    const outcome = expect(pending).rejects.toThrow(/备份.*超时/);
    await vi.advanceTimersByTimeAsync(101); await outcome;
    expect(requests[1].type).toBe("archiveCancel");
    expect(requests[1].payload.requestId).toBe(requests[0].id);
    (window as any).xuanyuReceive({ id: requests[0].id, ok: true, data: { handle: "late" } });
  });

  it("component abort cancels an outstanding native picker", async () => {
    const owner = new AbortController();
    native(({ type }) => type === "getPlatform" ? capabilities : undefined);
    const pending = readArchiveFile(undefined, owner.signal);
    await vi.waitFor(() => expect(requests.some((r) => r.type === "archiveImportStart")).toBe(true));
    owner.abort();
    await expect(pending).rejects.toThrow(/已取消/);
    expect(requests.some((r) => r.type === "archiveCancel" && r.payload.requestId)).toBe(true);
  });

  it("leaving ArchivePanel during native selection cannot later write archive records", async () => {
    vi.stubGlobal("indexedDB", new IDBFactory());
    let release!: (value: any) => void;
    native(({ type }) => type === "getPlatform" ? capabilities : type === "archiveImportStart" ? new Promise((resolve) => { release = resolve; }) : {});
    const panel = render(createElement(ArchivePanel, { session: null, generation: 0, onLogin() {}, onOpen() {}, onSave() {} }));
    fireEvent.click(screen.getByRole("button", { name: "导入备份" }));
    await vi.waitFor(() => expect(release).toBeTypeOf("function"));
    panel.unmount(); release({ handle: "late-picker" });
    await vi.waitFor(() => expect(requests.some((r) => r.type === "archiveCancel")).toBe(true));
    expect(await archiveRepository.getAllLocal()).toEqual([]);
    expect(requests.some((r) => r.type === "archiveRead")).toBe(false);
  });
});
