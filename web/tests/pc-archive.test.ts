import { afterEach, expect, it, vi } from "vitest";
import { IDBFactory, IDBDatabase as FakeDatabase, IDBObjectStore } from "fake-indexeddb";
import complete from "../../pc-contract/fixtures/complete-natal.json";
import type { Chart, SavedCalculation } from "../src/types";
import type { PcChart } from "../src/pc/contract";
import { encodePcContext } from "../../pc-contract/codec";
import { createArchiveRepository } from "../src/archive/repository";
import { exportBackup, importBackup } from "../src/archive/backup";
import { fromCloud, toCloudSave } from "../src/archive/cloudDto";
import { calculationFields, cloneJson, createArchiveRecord, validateCalculation } from "../src/archive/types";

const pcFixture = complete as unknown as PcChart;
// The existing real local-archive calculation, including its exact nested result and timestamp.
const normalizedFixture: Chart = {
  kind: "bazi", name: "完整命盘",
  params: { date: "1990-01-02", time: "12:34:56", zone: "+08:00", latitude: 31.2,
    longitude: 121.5, gender: "male", hsys: 0, zodiacal: 0, options: { seed: 123, enabled: true } },
  coreVersion: "pinned-core-55c75c5", calculatedAt: "2026-10-02T04:05:06.123456Z",
  result: { nested: [{ stars: ["紫微", null, 0, false], random: { seed: 123, choices: [3, 1, 2] } }] },
};
const repository = (indexedDB = new IDBFactory()) => createArchiveRepository({ indexedDB });
const makePcArchiveFixture = () => cloneJson(createArchiveRecord(pcFixture));
const backupText = (records: unknown[]) => JSON.stringify({
  format: "xuanyu-archive", version: 1, exportedAt: "2026-10-03T00:00:00Z", records,
});
afterEach(() => vi.restoreAllMocks());

it("empty PC archive labels survive save edit reopen cloud copy and backup without changing source names", async () => {
  const indexedDB = new IDBFactory();
  const source = repository(indexedDB);
  const empty = { ...pcFixture, name: "" };
  const direct = await source.saveLocal(empty);
  const edited = await source.saveLocal(pcFixture);
  await source.updateLocal(edited.id, { name: "", notes: "清空父标签" });
  const reopened = repository(indexedDB);
  expect((await reopened.getLocal(direct.id))?.chart).toEqual(empty);
  const row = (await reopened.getLocal(edited.id))!;
  expect(row.name).toBe("");
  expect(row.chart).toEqual(pcFixture);
  const dto = toCloudSave(row);
  expect(dto.name).toBe("");
  expect(dto.params).toEqual(pcFixture.params);
  expect(dto.result).toEqual(pcFixture.result);
  const copied = fromCloud({ ...empty, id: "empty-cloud", revision: 2 }, "A");
  expect(copied).toMatchObject({ name: "", cloudSource: { id: "empty-cloud", userId: "A", revision: 2 } });
  expect(copied.chart).toEqual(empty);
  await reopened.importLocal([copied]);
  const target = repository();
  await importBackup(JSON.stringify(await exportBackup(reopened)), target);
  expect((await target.getLocal(direct.id))?.chart).toEqual(empty);
  expect((await target.getLocal(edited.id))?.chart).toEqual(pcFixture);
  expect((await target.getLocal(copied.id))?.chart).toEqual(empty);
  expect(() => toCloudSave({ ...empty, name: "🙂".repeat(81) })).toThrow();
  await expect(source.updateLocal(edited.id, { name: "🙂".repeat(81) })).rejects.toThrow();
}, 15000);

it("roundtrips complete PC context through new repository and backup", async () => {
  const indexedDB = new IDBFactory();
  const source = repository(indexedDB);
  const saved = await source.saveLocal(pcFixture, { name: "档案标签", notes: "备注🙂", settings: { custom: [0, false] } });
  const reopened = repository(indexedDB);
  expect((await reopened.getLocal(saved.id))?.chart).toEqual(pcFixture);
  const summary = (await reopened.listLocal())[0];
  expect(summary.chart).toMatchObject({ calculationFormat: "pc-v1", kind: "pc-astro-natal" });
  expect(summary.chart).not.toHaveProperty("result");
  expect(summary.chart).not.toHaveProperty("restore");
  const target = repository();
  expect(await importBackup(JSON.stringify(await exportBackup(source)), target))
    .toMatchObject({ imported: 1, skipped: 0, total: 1 });
  expect((await target.getLocal(saved.id))?.chart).toEqual(pcFixture);
  await target.updateLocal(saved.id, { name: "新标签", notes: "新备注" });
  const restored = (await target.getLocal(saved.id))!;
  expect(restored.chart).toEqual(pcFixture);
  expect(restored).toMatchObject({ name: "新标签", notes: "新备注", settings: { custom: [0, false] } });
  expect((restored.chart as PcChart).result.primary.receivedAt).toBe("2026-10-02T21:04:27.401583+00:00");
  expect((restored.chart as PcChart).result.supplemental).toHaveLength(3);
});

it("invalid later PC record leaves both durable stores untouched", async () => {
  const target = repository();
  const before = await target.saveLocal(normalizedFixture);
  const valid = makePcArchiveFixture();
  const invalid = cloneJson(valid);
  invalid.id = crypto.randomUUID();
  (invalid.chart as PcChart).result.primary.input.lon = "changed";
  await expect(importBackup(backupText([valid, invalid]), target)).rejects.toThrow();
  expect(await target.getAllLocal()).toEqual([before]);
  expect(await target.listLocal()).toHaveLength(1);
});

it.each([['normalized', normalizedFixture], ['PC', pcFixture]] as const)(
  "%s duplicates and conflicts preserve both stores and list without loading full results", async (_format, chart) => {
    const target = repository();
    const saved = await target.saveLocal(chart);
    expect(await target.importLocal([cloneJson(saved)])).toMatchObject({ imported: 0, skipped: 1, conflicts: [], total: 1 });
    expect(await target.importLocal([{ ...saved, notes: "different" }])).toMatchObject({
      imported: 0, skipped: 0, conflicts: [{ id: saved.id, existingId: saved.id, reason: "id" }], total: 1,
    });
    expect(await target.getAllLocal()).toEqual([saved]);
    const transaction = FakeDatabase.prototype.transaction;
    vi.spyOn(FakeDatabase.prototype, "transaction").mockImplementation(function (this: IDBDatabase, ...args) {
      const names = typeof args[0] === "string" ? [args[0]] : Array.from(args[0]);
      if (names.includes("records")) throw new Error("summary query loaded full records");
      return transaction.apply(this, args);
    });
    const [summary] = await target.listLocal(chart.kind);
    expect(summary.id).toBe(saved.id);
    expect(summary.chart).not.toHaveProperty("result");
    expect(summary.chart).not.toHaveProperty("restore");
    expect(summary.chart?.calculatedAt).toBe(chart.calculatedAt);
    expect(Object.prototype.hasOwnProperty.call(summary.chart, "calculationFormat")).toBe(_format === "PC");
  },
);

it("PC backup transaction abort after successful write requests preserves both prior stores", async () => {
  const target = repository();
  const before = await target.saveLocal(normalizedFixture);
  const incoming = makePcArchiveFixture();
  const put = IDBObjectStore.prototype.put;
  vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(function (this: IDBObjectStore, ...args) {
    const request = put.apply(this, args);
    if (this.name === "summaries") request.addEventListener("success", () => this.transaction.abort());
    return request;
  });
  await expect(importBackup(backupText([incoming]), target)).rejects.toThrow(/abort/i);
  expect(await target.getAllLocal()).toEqual([before]);
  expect(await target.listLocal()).toHaveLength(1);
});

it.each([null, "future-v2", "pc-v1"])("rejects a present %j marker on normalized input before field selection or storage", async (marker) => {
  const invalid = { ...normalizedFixture, calculationFormat: marker } as unknown as SavedCalculation;
  const target = repository();
  expect(() => calculationFields(invalid)).toThrow();
  await expect(target.saveLocal(invalid)).rejects.toThrow();
  expect(await target.listLocal()).toEqual([]);
});

it("never drops a hidden calculation marker to manufacture a normalized record", () => {
  const hidden = cloneJson(normalizedFixture);
  Object.defineProperty(hidden, "calculationFormat", { value: "pc-v1", enumerable: false });
  expect(() => calculationFields(hidden)).toThrow();
});

it.each([
  ["null marker", (chart: any) => { chart.calculationFormat = null; }],
  ["unknown marker", (chart: any) => { chart.calculationFormat = "future-v2"; }],
  ["partial bundle", (chart: any) => { chart.result.supplemental.pop(); }],
  ["changed primary input", (chart: any) => { chart.result.primary.input.lon = "118e19"; }],
  ["primary core mismatch", (chart: any) => { chart.result.primary.coreVersion = "other"; }],
  ["analysis core mismatch", (chart: any) => { chart.result.supplemental[0].coreVersion = "other"; }],
  ["non-UTC chart timestamp", (chart: any) => { chart.calculatedAt = "2026-10-03T05:04:27+08:00"; }],
  ["invalid Gregorian operation timestamp", (chart: any) => { chart.result.primary.receivedAt = "2026-02-30T00:00:00Z"; }],
  ["overlarge params", (chart: any) => { chart.params.group = Array(1000).fill("界".repeat(1000)); }],
  ["overlarge result", (chart: any) => { chart.result.primary.response.Result.extra = "x".repeat(8 * 1024 * 1024); }],
  ["restore depth", (chart: any) => {
    let tree: any = null;
    for (let depth = 0; depth < 32; depth++) tree = [tree];
    chart.result.restore.fields = { t: "array", v: [encodePcContext(tree)] };
  }],
  ["restore aggregate bytes", (chart: any) => {
    for (const key of ["fields", "app", "view"]) chart.result.restore[key] = { t: "string", v: "界".repeat(250000) };
  }],
  ["restore aggregate nodes", (chart: any) => {
    for (const key of ["fields", "app", "view"]) chart.result.restore[key] = { t: "array", v: Array(34000).fill({ t: "null" }) };
  }],
] as const)("rejects %s at the archive boundary without any durable write", async (_label, change) => {
  const invalid = cloneJson(pcFixture);
  change(invalid);
  const target = repository();
  await expect(target.saveLocal(invalid)).rejects.toThrow();
  expect(await target.getAllLocal()).toEqual([]);
  expect(await target.listLocal()).toEqual([]);
});

it.each([normalizedFixture, pcFixture])("validates optional metadata before selecting calculation fields", (chart) => {
  for (const changes of [{ notes: null }, { recordType: "other" }, { revision: -1 }, { settings: null }, { createdAt: "invalid" }]) {
    const invalid = { ...chart, ...changes } as unknown as SavedCalculation;
    expect(() => validateCalculation(invalid)).toThrow();
    expect(() => calculationFields(invalid)).toThrow();
    expect(() => toCloudSave(invalid, { notes: "replacement" })).toThrow();
  }
});

it("PC cloud DTO retains the discriminator and full source data with independent local IDs and revisions", async () => {
  const cloud: SavedCalculation = { ...pcFixture, id: "cloud-pc", revision: 4, createdAt: "2026-10-03T00:00:00Z",
    updatedAt: "2026-10-03T01:00:00Z", recordType: "case", notes: "cloud notes", settings: { custom: [0, false] } };
  const first = fromCloud(cloud, "A"), second = fromCloud(cloud, "A");
  expect(first.id).not.toBe(second.id);
  expect(first.id).not.toBe("cloud-pc");
  expect(first.cloudSource).toEqual({ id: "cloud-pc", userId: "A", revision: 4 });
  const target = repository();
  await target.importLocal([first]);
  await target.updateLocal(first.id, { name: "父档案标签", notes: "父备注" });
  const dto = toCloudSave((await target.getLocal(first.id))!, {}, "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
  expect(Object.keys(dto).sort()).toEqual(["calculatedAt", "calculationFormat", "clientSaveId", "coreVersion", "kind", "name", "notes", "params", "recordType", "result", "settings"]);
  expect(dto).toMatchObject({ calculationFormat: "pc-v1", name: "父档案标签", notes: "父备注", params: pcFixture.params, result: pcFixture.result });
  for (const key of ["id", "revision", "createdAt", "updatedAt", "formatVersion", "cloudSource", "legacy"]) expect(dto).not.toHaveProperty(key);
  (dto.result as PcChart["result"]).restore.baselineDate.jdn = 99;
  expect((first.chart as PcChart).result.restore.baselineDate.jdn).toBe(0);
});
