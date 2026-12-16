import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { buildBackup, importBackup, parseBackup } from "../src/archive/backup";
import { createHttpArchiveRepository } from "../src/archive/httpRepository";
import { IDBFactory } from "fake-indexeddb";
import * as files from "../src/archive/files";
import { type UseArchiveActionsArgs, useArchiveActions } from "../src/archive/panel/useArchiveActions";
import { archiveRepository, createArchiveRepository } from "../src/archive/repository";
import type { ArchiveRecord } from "../src/archive/types";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function setup() {
  const records: ArchiveRecord[] = Array.from({ length: 1001 }, (_, i) => ({
    formatVersion: 1,
    id: `${i.toString(16).padStart(8, "0")}-0000-4000-8000-000000000000`,
    createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z",
    recordType: "chart", name: "示例", kind: "pc-legacy", notes: "", settings: {},
    legacy: { format: "horosa-local-charts", raw: { cid: i }, unmappedFields: [] },
  }));
  vi.spyOn(archiveRepository, "getAllLocal").mockResolvedValue(records);
  const write = vi.spyOn(files, "exportTextFile").mockResolvedValue("saved");
  const error = vi.fn();
  const args = {
    tab: "local", view: "active", setError: error, setBusy: vi.fn(), setNotice: vi.fn(),
    alive: { current: true }, inFlight: { current: false }, fileOwner: { current: null },
  } as unknown as UseArchiveActionsArgs;
  const { result } = renderHook(() => useArchiveActions(args));
  return { records, ids: records.map(({ id }) => id), write, error, actions: result.current };
}

it("stops a 1001-record JSON selection before writing a file", async () => {
  const { ids, write, error, actions } = setup();
  await act(async () => actions.exportRecordsAs("json", ids));
  expect(error).toHaveBeenLastCalledWith(expect.stringMatching(/1,?000/));
  expect(write).not.toHaveBeenCalled();
});

it.each(["ndjson", "csv", "md"] as const)("allows a 1001-record %s selection independently of JSON backup limits", async (format) => {
  const { ids, write, actions } = setup();
  await act(async () => actions.exportRecordsAs(format, ids));
  expect(write).toHaveBeenCalledOnce();
  expect(write.mock.calls[0][1]).toMatch(new RegExp(`\\.${format}$`));
});

it("reads only the selected records including trash when the full native repository exceeds the bridge limit", async () => {
  const { records, write, actions } = setup();
  const trash = { ...records[1], deletedAt: "2026-02-02T00:00:00Z" };
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    const row = [records[0], trash].find((item) => url.endsWith(`/archives/${item.id}`));
    if (!row) throw new Error("本机响应数据过大");
    return new Response(JSON.stringify(row), { headers: { "Content-Type": "application/json" } });
  }));
  vi.mocked(archiveRepository.getAllLocal).mockImplementation(createHttpArchiveRepository().getAllLocal);
  await act(async () => actions.exportRecordsAs("json", [records[0].id, trash.id]));
  expect(write).toHaveBeenCalledOnce();
  const parsed = parseBackup(write.mock.calls[0][0]);
  expect(parsed.records.map(({ id }) => id)).toEqual([records[0].id, trash.id]);
  expect(parsed.trashed).toBe(1);
});

it("explains how to back up existing case-only duplicates without rewriting either", () => {
  const { records } = setup();
  const first = records[10];
  const second = { ...first, id: first.id.toUpperCase() };
  expect(() => buildBackup([first, second])).toThrow(/分别导出/);
  expect(buildBackup([first]).records[0].id).toBe(first.id);
  expect(buildBackup([second]).records[0].id).toBe(second.id);
});

it("identifies browser-converted PC imports without changing the native backup contract", async () => {
  const requests: unknown[] = [];
  vi.stubGlobal("fetch", vi.fn(async (_input: RequestInfo | URL, init: RequestInit) => {
    requests.push(JSON.parse(String(init.body)));
    return new Response(JSON.stringify({ imported: 1, skipped: 0, total: 1, conflicts: [] }), {
      headers: { "Content-Type": "application/json" },
    });
  }));
  const repo = createHttpArchiveRepository();
  const pc = '{"format":"horosa-local-charts","version":1,"charts":[{"cid":45.0,"name":"甲"}]}';
  await importBackup(pc, repo);
  await importBackup(JSON.stringify(buildBackup(parseBackup(pc).records)), repo);
  expect(requests[0]).toMatchObject({ sourceFormat: "horosa-local-charts", records: [{ legacy: { raw: { cid: 45 } } }] });
  expect(requests[1]).not.toHaveProperty("sourceFormat");
});

it.each([[false, false], [false, true], [true, false], [true, true]])(
  "refuses casing-only collisions across IndexedDB batches (stored trash %s, incoming trash %s)",
  async (storedTrash, incomingTrash) => {
    const { records } = setup();
    const repo = createArchiveRepository({ indexedDB: new IDBFactory() });
    const original = { ...records[10], deletedAt: storedTrash ? "2026-02-02T00:00:00Z" : null };
    const incoming = { ...records[11], id: original.id.toUpperCase(), deletedAt: incomingTrash ? "2026-02-02T00:00:00Z" : null };
    await repo.importLocal([original]);
    const result = await repo.importLocal([incoming]);
    expect(result).toMatchObject({ imported: 0, total: 1, conflicts: [{ id: incoming.id, existingId: original.id, reason: "id" }] });
    expect((await repo.getAllLocal()).map(({ id }) => id)).toEqual([original.id]);
  },
);

it("restores a 1000-record selection from a larger local repository", async () => {
  const { ids, write, actions } = setup();
  await act(async () => actions.exportRecordsAs("json", ids.slice(1)));
  const backup = parseBackup(write.mock.calls[0][0]);
  expect(backup.records.map(({ id }) => id)).toEqual(ids.slice(1));
});
