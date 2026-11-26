import { expect, it } from "vitest";
import { IDBFactory } from "fake-indexeddb";
import { createArchiveRepository } from "../src/archive/repository";
import { fromCloud, toCloudSave } from "../src/archive/cloudDto";
import type { Chart } from "../src/types";

const chart: Chart = { id: "cloud-row-1", kind: "tarot", name: "云事盘", params: { date: "2026-10-02", time: "08:00:00",
  zone: "+08:00", latitude: 20, longitude: 110, gender: "unknown", options: { seed: 101 } },
  result: { cards: [{ card: 17, reversed: true }], random: { seed: 101, choices: [1, 4, 6] } },
  coreVersion: "pinned", calculatedAt: "2026-10-02T00:01:02.987654Z", createdAt: "2026-10-02T00:02:00Z",
  updatedAt: "2026-10-02T00:03:00Z", revision: 3, recordType: "case", notes: "云批注", settings: { nested: { array: [false, 0, null] } } };
const operation = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

it("whitelists only cloud save fields, retaining Chart metadata and exact calculation", () => {
  const dto = toCloudSave({ ...chart, localSecret: "never" } as Chart, undefined, operation);
  expect(Object.keys(dto).sort()).toEqual(["calculatedAt", "clientSaveId", "coreVersion", "kind", "name", "notes", "params", "recordType", "result", "settings"]);
  expect(dto).toMatchObject({ kind: "tarot", name: "云事盘", params: chart.params, result: chart.result,
    coreVersion: "pinned", calculatedAt: "2026-10-02T00:01:02.987654Z", recordType: "case", notes: "云批注", settings: chart.settings, clientSaveId: operation });
  for (const field of ["id", "createdAt", "updatedAt", "revision", "legacy", "cloudSource", "localSecret"]) expect(dto).not.toHaveProperty(field);
});

it("excludes local calculation identity from the cloud payload without changing the calculation", () => {
  const direction = { ...chart, kind: "astrology" as const, calculationId: "native-generation-a" };
  const dto = toCloudSave(direction, undefined, operation);
  expect(dto).not.toHaveProperty("calculationId");
  expect(dto).toMatchObject({ kind: direction.kind, params: direction.params, result: direction.result });
  expect(direction.calculationId).toBe("native-generation-a");
});

it("builds an independent local UUID and cloudSource, then persists the metadata and result", async () => {
  const local = fromCloud(chart, "requesting-user");
  expect(local.id).not.toBe(chart.id);
  expect(local.id).toMatch(/^[0-9a-f-]{36}$/i);
  expect(fromCloud(chart, "requesting-user").id).not.toBe(local.id);
  expect(local).toMatchObject({ recordType: "case", notes: "云批注", settings: chart.settings,
    cloudSource: { userId: "requesting-user", id: "cloud-row-1", revision: 3 } });
  expect(local.chart).toMatchObject({ params: chart.params, result: chart.result, coreVersion: "pinned", calculatedAt: chart.calculatedAt });
  const repository = createArchiveRepository({ indexedDB: new IDBFactory() });
  await repository.importLocal([local]);
  const persisted = await repository.getLocal(local.id);
  expect(persisted).toEqual(local);
  expect(toCloudSave(persisted!, undefined, operation)).toMatchObject({ recordType: "case", notes: "云批注", settings: chart.settings, result: chart.result });
});

it("never leaks local/legacy/source identity when copying to cloud, with explicit overrides taking precedence", () => {
  const local = fromCloud(chart, "u");
  const withLegacy = { ...local, legacy: { format: "pc", raw: { cid: "local-secret", seed: 8 }, unmappedFields: ["seed"] } };
  const dto = toCloudSave(withLegacy, { name: "重命名", recordType: "chart", notes: "", settings: { replaced: true } }, operation);
  expect(dto).toMatchObject({ name: "重命名", recordType: "chart", notes: "", settings: { replaced: true }, result: chart.result });
  expect(JSON.stringify(dto)).not.toContain("local-secret");
  expect(JSON.stringify(dto)).not.toContain(local.id);
  expect(dto).not.toHaveProperty("cloudSource");
  expect(dto).not.toHaveProperty("createdAt");
});

it("normalizes legacy missing metadata and permits saves without an operation UUID", () => {
  const { recordType: _type, notes: _notes, settings: _settings, revision: _revision, ...legacy } = chart;
  const dto = toCloudSave(legacy);
  expect(dto).toMatchObject({ recordType: "chart", notes: "", settings: {} });
  expect(dto).not.toHaveProperty("clientSaveId");
  expect(fromCloud(legacy, "u").cloudSource?.revision).toBe(0);
});

it("local saves retain Chart metadata defaults with explicit local overrides", async () => {
  const repo = createArchiveRepository({ indexedDB: new IDBFactory() });
  const original = await repo.saveLocal(chart);
  expect(original).toMatchObject({ recordType: "case", notes: "云批注", settings: chart.settings });
  const override = await repo.saveLocal(chart, { notes: "", settings: {}, recordType: "chart" });
  expect(override).toMatchObject({ recordType: "chart", notes: "", settings: {} });
});

it("rejects legacy-only uploads, invalid operation UUIDs and malformed metadata", () => {
  const local = fromCloud(chart, "u");
  const { chart: _chart, ...fields } = local;
  const legacyOnly = { ...fields, legacy: { format: "horosa-local-cases", raw: { cid: "pc" }, unmappedFields: [] } };
  expect(() => toCloudSave(legacyOnly)).toThrow(/complete calculation/i);
  expect(() => toCloudSave(chart, undefined, "local-pc-id")).toThrow(/clientSaveId.*UUID/i);
  expect(() => toCloudSave(chart, { notes: "x".repeat(20001) })).toThrow(/notes/i);
  // @ts-expect-error an explicit null metadata override must fail validation
  expect(() => toCloudSave(chart, { notes: null })).toThrow(/notes/i);
  expect(() => toCloudSave({ ...chart, result: [] })).toThrow(/result.*object/i);
  expect(() => toCloudSave({ ...chart, result: {} })).toThrow(/result.*object/i);
  expect(() => fromCloud({ ...chart, id: undefined }, "u")).toThrow(/cloud.*id/i);
  expect(() => fromCloud(chart, "")).toThrow(/user/i);
});

it("returns detached DTO data so caller mutations cannot change a saved local calculation", () => {
  const local = fromCloud(chart, "u");
  const dto = toCloudSave(local);
  (dto.result as { random: { choices: number[] } }).random.choices.push(99);
  expect((local.chart?.result as { random: { choices: number[] } }).random.choices).toEqual([1, 4, 6]);
});

it.each([null, {}, [], 7, "not a calculation"])("rejects unsupported complete-result shape %j at the cloud boundary", (result) => {
  expect(() => toCloudSave({ ...chart, result })).toThrow(/result.*nonempty object/i);
});
