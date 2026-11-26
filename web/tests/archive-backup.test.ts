import { afterEach, expect, it, vi } from "vitest";
import { IDBFactory, IDBObjectStore } from "fake-indexeddb";
import { createArchiveRepository } from "../src/archive/repository";
import { exportBackup, importBackup, parseBackup } from "../src/archive/backup";
import type { Chart } from "../src/types";
import type { ArchiveRecord } from "../src/archive/types";
import completePc from "../../pc-contract/fixtures/complete-natal.json";

const chart: Chart = { kind: "bazi", name: "备份盘", params: { date: "2000-02-03", time: "10:00:00",
  zone: "+08:00", latitude: 30, longitude: 120, gender: "female" }, coreVersion: "core-pinned",
  calculatedAt: "2026-10-02T10:00:00.123456Z", result: { deep: [{ seed: 17, choices: [6, 0, 2], text: "原始" }] } };
const pcChart = { cid: "local-123", name: "PC 命盘", birth: "1990-01-01 10:00:00", zone: "+08:00",
  lat: "31n12", lon: "121e30", gender: 1, hsys: 2, indiaDashaSeed: [9, 3], memoAstro: "西洋备注",
  memo: "综合备注", orbs: { Sun: 6 }, futureField: { preserve: [false, 0] }, payload: JSON.stringify({ seed: 991, chosen: [2, 5] }) };
const pcCase = { cid: "local-case-456", event: "PC 事盘", caseType: "tarot", divTime: "2026-09-30 20:00:00",
  zone: "+08:00", lat: 32, lon: 118, sourceModule: "tarot", memo: "事盘备注", payload: JSON.stringify({ cards: [7, 11, 21], seed: 321 }) };
function pcEnvelope(format: string, records: unknown[]) {
  return JSON.stringify({ format, version: 1, exportedAt: "2026-10-02 12:00:00", total: records.length,
    [format === "horosa-local-charts" ? "charts" : "cases"]: records });
}
const repository = () => createArchiveRepository({ indexedDB: new IDBFactory() });
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

it("preserves duplicate/conflict and PC note rules without newer Object.hasOwn", async () => {
  const source = repository();
  const saved = await source.saveLocal(chart);
  const text = JSON.stringify(await exportBackup(source));
  const hasOwn = Object.hasOwn;
  // fake-indexeddb itself requires Object.hasOwn. Keep its implementation intact,
  // but expose the old engine to the application's actual request-success handlers.
  for (const method of ["get", "count"] as const) {
    const original = IDBObjectStore.prototype[method];
    vi.spyOn(IDBObjectStore.prototype, method).mockImplementation(function(this: IDBObjectStore, key?: IDBValidKey | IDBKeyRange) {
      const prior = Object.hasOwn;
      let request: IDBRequest;
      try { Object.hasOwn = hasOwn; request = original.call(this, key as IDBValidKey); }
      finally { Object.hasOwn = prior; }
      let callback: IDBRequest["onsuccess"] = null;
      Object.defineProperty(request, "onsuccess", { configurable: true,
        get: () => callback && function(this: IDBRequest, event: Event) {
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
    conflict = await importBackup(JSON.stringify({ format: "horosa-archive", version: 1, exportedAt: saved.createdAt,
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
  const saved = await source.saveLocal(chart, { recordType: "case", notes: "备份备注", settings: { theme: { key: "value" } } });
  const persistedBytes = JSON.stringify(saved);
  const envelope = await exportBackup(source);
  expect(envelope).toEqual({ format: "horosa-archive", version: 2, exportedAt: expect.any(String), records: [saved] });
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
  const first = await source.saveLocal(chart);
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
  const first = await source.saveLocal(chart);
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
  const emptyEnvelope = { format: "horosa-archive", version: 1, exportedAt: timestamp, records: [record] };
  const limit = 50 * 1024 * 1024;
  const overhead = new TextEncoder().encode(JSON.stringify(emptyEnvelope)).byteLength;
  const marker = "完整原文结尾";
  const markerBytes = new TextEncoder().encode(marker).byteLength;
  record.legacy.raw = "x".repeat(limit + offset - overhead - markerBytes) + marker;
  // The records alone fit; offset +1 must fail solely because the envelope also counts.
  expect(new TextEncoder().encode(JSON.stringify([record])).byteLength).toBeLessThan(limit);
  await source.importLocal([record]);
  if (offset > 0) {
    const error = await exportBackup(source).then(() => null, (failure: Error) => failure.message);
    expect(error).toMatch(/导出.*50 MiB.*减少.*重试/);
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
    expect.objectContaining({ code: "legacy-only", message: expect.stringContaining("待适配 PC 档案") }),
  ]));
  const result = await importBackup(text, target);
  expect(result).toMatchObject({ imported: 1, total: 1, legacyOnly: 1 });
  const summary = (await target.listLocal())[0];
  expect(summary.restoreLabel).toBe("待适配 PC 档案");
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
  const row = { cid: "complete-payload", name: "PC 完整盘", payload: JSON.stringify(chart), settings: { zoom: 2 } };
  const result = await importBackup(pcEnvelope("horosa-local-charts", [row]), target);
  expect(result).toMatchObject({ imported: 1, legacyOnly: 0 });
  const [record] = await target.getAllLocal();
  expect(record.chart).toEqual(chart);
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
  const row = { cid: "invalid-marker", payload: JSON.stringify({ ...chart, calculationFormat: marker }) };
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
    const raw = { cid: "bad-payload", payload: JSON.stringify({ ...chart, ...changes }) };
    const text = pcEnvelope(format, [raw]);
    const parsed = parseBackup(text);
    expect(parsed.records[0].chart).toBeUndefined();
    expect(parsed.records[0].legacy?.raw).toEqual(raw);
    expect(parsed.records[0].legacy?.unmappedFields).toEqual(["payload"]);
    expect(parsed.legacyOnly).toBe(1);
    expect(parsed.warnings).toEqual(expect.arrayContaining([
      expect.objectContaining({ code: "legacy-only", message: expect.stringContaining("待适配 PC 档案") }),
      expect.objectContaining({ code: "unmapped-fields", fields: ["payload"] }),
    ]));
    const result = await importBackup(text, target);
    expect(result).toMatchObject({ imported: 1, total: 1, legacyOnly: 1 });
    const [summary] = await target.listLocal();
    expect(summary.restoreLabel).toBe("待适配 PC 档案");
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
  { text: JSON.stringify({ format: "horosa-archive", version: 3, exportedAt: "2026-10-02T00:00:00Z", records: [] }), error: /version/i },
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
  const saved = await source.saveLocal(chart);
  const target = repository();
  const envelope = { format: "horosa-archive", version: 1, exportedAt: "2026-10-02T00:00:00Z",
    records: [saved, { ...saved, id: "44444444-4444-4444-8444-444444444444", chart: undefined, legacy: undefined }] };
  await expect(importBackup(JSON.stringify(envelope), target)).rejects.toThrow(/chart or legacy/i);
  expect(await target.listLocal()).toEqual([]);
});

it("rejects count/byte limits and oversized PC settings without truncation", async () => {
  const target = repository();
  await expect(importBackup(pcEnvelope("horosa-local-cases", Array(1001).fill(pcCase)), target)).rejects.toThrow(/1000/);
  await expect(importBackup(" ".repeat(50 * 1024 * 1024 + 1), target)).rejects.toThrow(/50 MiB/);
  await expect(importBackup(pcEnvelope("horosa-local-charts", [{ ...pcChart, orbs: { big: "x".repeat(256 * 1024) } }]), target)).rejects.toThrow(/settings/);
  expect(await target.listLocal()).toEqual([]);
});

it("rolls back an entire backup when a later row hits a quota-like failure", async () => {
  const target = repository();
  const put = IDBObjectStore.prototype.put;
  let summaries = 0;
  vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(function(this: IDBObjectStore, ...args) {
    if (this.name === "summaries" && ++summaries === 2) throw new DOMException("disk full", "QuotaExceededError");
    return put.apply(this, args);
  });
  await expect(importBackup(pcEnvelope("horosa-local-cases", [pcCase, { ...pcCase, cid: "second" }]), target)).rejects.toThrow(/QuotaExceededError/);
  expect(await target.getAllLocal()).toEqual([]);
  expect(await target.listLocal()).toEqual([]);
});
