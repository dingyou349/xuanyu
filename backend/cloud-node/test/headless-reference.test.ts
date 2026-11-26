import { describe, expect, it, vi } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHeadlessServer } from "../src/headless/server.js";
import { createLocalStore, ensureCollection } from "../src/headless/store.js";
import { createReferenceTools, putZeriImport } from "../src/headless/tools/reference.js";
import type { ToolArgs, ToolContext } from "../src/headless/toolTypes.js";

function fixture() {
  const raw = vi.fn<(path: string, body?: ToolArgs) => Promise<unknown>>();
  const read = vi.fn();
  const list = vi.fn((_collection: string): unknown[] => []);
  const ctx = {
    requestCore: raw,
    web: vi.fn(async (operation: string, args: ToolArgs) => {
      if (operation !== "scriptMatch") throw Error("Unexpected Web operation");
      return (args.texts as string[]).map(entry => entry.replace("盤", "盘").includes(String(args.query)));
    }),
    store: { read, list },
    now: () => new Date("2026-11-24T03:02:01Z"),
    signal: new AbortController().signal,
    schedulerEnabled: false,
    goalTasksEnabled: true,
    techniques: () => [
      { key: "bazi", label: "四柱八字", chart: true, case: false, compute: true, settings: 3 },
      { key: "qimen", label: "奇門遁甲", chart: false, case: true, compute: true, timepoint: true },
      { key: "sixyao", label: "六爻", chart: false, case: true, compute: false },
      { key: "relative", label: "合盤", chart: true, case: false, compute: false, requiresSaved: true },
      { key: "huangli", label: "老黃曆", chart: false, case: false, compute: true, timepoint: true },
    ],
  } as unknown as ToolContext;
  const fetchRelease = vi.fn<typeof fetch>();
  const tools = createReferenceTools({ fetchImpl: fetchRelease, currentVersion: "3.15.0" });
  const tool = (name: string) => tools.find(entry => entry.name === name)!;
  async function run<T>(name: string, args: ToolArgs = {}): Promise<T> { return await tool(name).run(args, ctx) as T; }
  return { raw, read, list, run, tool, tools, ctx, fetchRelease };
}

describe("headless reference and health tools", () => {
  it("uses the cast catalogue to distinguish saved results, temporary births and event times", async () => {
    const { run } = fixture();
    expect(await run("list_techniques", { source: "timepoint", group: "case" })).toMatchObject({
      total: 2, items: [
        { key: "qimen", group: "case", sources: ["record", "timepoint"], compute: "compute", settings: 0 },
        { key: "huangli", group: "case", sources: ["timepoint"], compute: "compute" },
      ],
    });
    expect(await run("list_techniques", { source: "natal", query: "八字" })).toMatchObject({
      total: 1, items: [{ key: "bazi", group: "chart", sources: ["record", "natal"], settings: 3 }],
    });
    expect(await run("list_techniques", { query: "合盘" })).toMatchObject({
      total: 1, items: [{ key: "relative", sources: ["record"], compute: "stored" }],
    });
  });

  it("formats only the requested month as a lunar almanac with a civil weekday and moon phase", async () => {
    const { raw, run, tool } = fixture();
    raw.mockResolvedValue({ ResultCode: 0, Result: { days: [
      ...Array.from({ length: 29 }, (_, i) => ({ date: `2024-02-${String(i + 1).padStart(2, "0")}`, day: i === 0 ? "初一" : "初二",
        dayInt: i + 1, month: "正月", dayGanZi: "甲子", dayOfWeek: 5,
        ...(i === 0 ? { jieqi: "立春", jieqiTime: "10:01:00", moonTime: "11:02:00" } : {}) })),
      { date: "2024-03-01", day: "补位" },
    ] } });
    const data = await run<{ month: string; days: number; content: string; truncated?: boolean }>("get_lunar_month", { month: "2024-02" });
    expect(raw).toHaveBeenCalledWith("/api/v1/calendar/month", { date: "2024-02-01", ad: 1, zone: "+08:00", lon: "120e00" });
    expect(data).toMatchObject({ month: "2024-02", days: 29 });
    expect(data.content).toContain("| 02-01 | 周四 | 正月初一 | 甲子 | 立春 10:01:00；朔 11:02:00 |");
    expect(data.content).not.toContain("补位");
    expect(tool("get_lunar_month").inputSchema).toMatchObject({ properties: { maxChars: { maximum: 60000, default: 12000 } } });
    raw.mockResolvedValue({ ResultCode: 0, Result: { days: [{ date: "2024-02-01" }] } });
    await expect(run("get_lunar_month", { month: "2024-02" })).rejects.toMatchObject({ code: "E_CAST_BACKEND_FAILED" });
  });

  it("takes the exact eight hexagrams from the reference table and bounds long reference text", async () => {
    const { raw, run } = fixture();
    raw.mockResolvedValue({ ResultCode: "0", Result: { "111000": { name: "泰", text: "𠮷".repeat(350) } } });
    const first = await run<{ table: string; content: string; nextOffset: number; truncated: boolean }>(
      "get_reference", { table: "guasym", yao: "111000", maxChars: 500 },
    );
    expect(raw).toHaveBeenCalledWith("/api/v1/gua/desc", { name: ["111000", "110100", "100000", "110000", "111100", "111110", "000111", "000111"] });
    expect(first).toMatchObject({ table: "guasym", truncated: true });
    expect(first.content).toContain('"本卦":{"name":"泰"');
    expect(first.content.length).toBeLessThanOrEqual(500);
    const second = await run<{ offset: number; truncated: boolean }>("get_reference",
      { table: "guasym", yao: "111000", maxChars: 500, offset: first.nextOffset });
    expect(second).toMatchObject({ offset: first.nextOffset, truncated: false });
  });

  it("projects Xuanshi map and person graphs using their recorded locations and co-occurrences", async () => {
    const { raw, run } = fixture();
    raw.mockResolvedValueOnce({ total: 1, points: [{ modern: "西安", count: 610, lng: 108.95, lat: 34.34,
      ancient_names: Array.from({ length: 10 }, (_, i) => `旧名${i}`) }] });
    raw.mockResolvedValueOnce({ nodes: [{ id: "张良", weight: 11 }, { id: "刘邦", weight: 25 }], edges: [
      { source: "张良", target: "刘邦", weight: 9 },
    ] });
    const map = await run<{ view: string; content: string }>("browse_xuanshi", { view: "map", period: "西汉" });
    expect(raw).toHaveBeenNthCalledWith(1, "/api/v1/xuanshi/map", { period: "西汉" });
    expect(JSON.parse(map.content)).toMatchObject({ period: "西汉", total: 1, places: [
      { place: "西安", events: 610, lng: 108.95, lat: 34.34, ancientNameCount: 10, ancientNames: expect.arrayContaining(["旧名0", "旧名7"]) },
    ] });
    const graph = await run<{ content: string }>("browse_xuanshi", { view: "persons", limit: 2, minWeight: 4 });
    expect(raw).toHaveBeenNthCalledWith(2, "/api/v1/xuanshi/persons-graph", { top_n: 2, min_weight: 4 });
    expect(JSON.parse(graph.content)).toEqual({
      persons: [{ name: "刘邦", weight: 25 }, { name: "张良", weight: 11 }],
      relations: [{ a: "张良", b: "刘邦", coOccurrence: 9 }],
    });
  });

  it("returns verified health and local collection counts without disclosing paths, stored data or failures", async () => {
    const { raw, run, list } = fixture();
    raw.mockResolvedValueOnce({ readiness: true, status: "UP", ephemeris: "ready", storage: "none", path: "SECRET_PATH" });
    list.mockImplementation(collection => collection === "records" ? [{ id: "SECRET_RECORD", name: "SECRET_NAME" }] : []);
    expect(await run("get_diagnostics")).toMatchObject({ worst: "ok", rows: expect.arrayContaining([
      expect.objectContaining({ key: "backend", level: "ok" }),
      expect.objectContaining({ key: "idb", level: "ok", value: expect.stringContaining("1") }),
    ]), storage: expect.any(Array), content: expect.any(String) });
    expect(raw).toHaveBeenCalledWith("/api/v1/health/ready");
    raw.mockRejectedValueOnce(Error("SECRET_BACKEND_ERROR"));
    const failed = await run<{ worst: string }>("get_diagnostics");
    expect(failed.worst).toBe("bad");
    expect(JSON.stringify(failed)).not.toMatch(/SECRET_/);
  });

  it("reads only the named local Ziwei scheme store, preserves conditions and allows omitting recent searches", async () => {
    const { run, read } = fixture();
    const tree = { op: "all", conditions: [{ type: "test" }] };
    read.mockReturnValue({ version: 1, schemes: [
      { id: "s1", name: "示例", savedAt: "2026-11-18", tree, config: { cfg: { startDate: "2026-11-24", zone: "+08:00", password: "SECRET" } } },
      { id: "s2", name: "第二个", tree },
    ], history: [{ at: "2026-11-20", tree, config: { place: "北京" } }] });
    expect(await run("list_zeri_schemes", { school: "ziwei", limit: 1 })).toEqual({ school: "ziwei", schemes: [
      { id: "s1", name: "示例", savedAt: "2026-11-18", conditions: tree, calibre: { startDate: "2026-11-24", zone: "+08:00" } },
    ], history: [{ at: "2026-11-20", conditions: tree, calibre: { place: "北京" } }] });
    expect(read).toHaveBeenCalledWith("zeri", "horosa.zeri.ziwei.schemes.v1");
    read.mockReturnValue(undefined);
    expect(await run("list_zeri_schemes", { school: "tianxing", history: false })).toEqual({ school: "tianxing", schemes: [] });
    expect(read).toHaveBeenCalledWith("zeri", "horosa.zeri.schemes.v1");
  });

  it("imports the native school export as one local transaction, preserving nested settings and existing history", async () => {
    const { ctx, tools } = fixture();
    const path = await mkdtemp(join(tmpdir(), "horosa-headless-zeri-test-"));
    const store = await createLocalStore(path);
    const key = "horosa.zeri.ziwei.schemes.v1";
    const service = await createHeadlessServer({
      store, tools, privateRead: true, toolToken: "headless-reference-test-tool-token", adminToken: "headless-reference-test-admin-token",
      admin: { importZeri: (school, data) => putZeriImport(store, school, data) },
    });
    try {
      const history = [{ at: "2026-11-15", tree: { op: "all", children: [] } }];
      await store.update(draft => {
        ensureCollection(draft, "zeri")[key] = { version: 1, schemes: [], history };
      });
      const entry = { id: "s_abc", name: "出行", savedAt: "2026-11-20T00:00:00.000Z",
        config: { cfg: { startDate: "2026-11-24" }, options: { place: "北京" }, natal: { year: 1990 } },
        tree: { op: "all", children: [{ type: "day", params: { allow: ["周一"] } }] } };
      const data = { version: 1, format: "horosa-ziwei-zeri-schemes", schemes: [entry] };
      const importWith = (token: string) => service.app.inject({ method: "POST", url: "/admin/zeri/import",
        headers: { host: "127.0.0.1", authorization: `Bearer ${token}` }, payload: { school: "ziwei", data } });
      expect((await importWith("headless-reference-test-tool-token")).statusCode).toBe(401);
      expect(store.read("zeri", key)).toEqual({ version: 1, schemes: [], history });
      const applied = await importWith("headless-reference-test-admin-token");
      expect(applied.statusCode).toBe(200);
      expect(applied.json().data).toEqual({ school: "ziwei", imported: 1, schemes: 1 });
      expect(store.read("zeri", key)).toEqual({ version: 1, schemes: [entry], history });
      const replacement = { ...entry, tree: { op: "any", children: [] } };
      await putZeriImport(store, "ziwei", { ...data, schemes: [replacement] });
      await expect(putZeriImport(store, "qimen", data)).rejects.toMatchObject({ code: "E_ARGS_INVALID" });
      await expect(putZeriImport(store, "ziwei", { ...data, schemes: [entry, { name: "缺条件树" }] })).rejects.toMatchObject({ code: "E_ARGS_INVALID" });
      await expect(putZeriImport(store, "ziwei", { ...data, schemes: [{ ...entry, tree: { kind: "group", children: [false] } }] }))
        .rejects.toMatchObject({ code: "E_ARGS_INVALID" });
      expect(store.read("zeri", key)).toEqual({ version: 1, schemes: [replacement], history });
      const run = tools.find(tool => tool.name === "list_zeri_schemes")!.run;
      expect(await run({ school: "ziwei" }, { ...ctx, store })).toMatchObject({
        history: [{ at: history[0]!.at, conditions: history[0]!.tree }], schemes: [{ id: "s_abc", conditions: replacement.tree }],
      });
    } finally {
      await service.close();
      await rm(path, { recursive: true, force: true });
    }
  });

  it("checks only the official release endpoint, reports metadata, and has no download action", async () => {
    const { run, fetchRelease } = fixture();
    fetchRelease.mockResolvedValueOnce(Response.json({ tag_name: "v3.16.0", body: "说明".repeat(1500),
      html_url: "https://example.invalid/private", assets: [{ browser_download_url: "https://example.invalid/installer.exe" }] }));
    const result = await run<{ notes: string }>("check_new_version");
    expect(result).toMatchObject({ available: true, currentVersion: "3.15.0", latestVersion: "3.16.0", notifyOnly: true,
      releaseUrl: "https://github.com/Horace-Maxwell/Horosa-Web-App-comprehensively-improved-Windows/releases/tag/v3.16.0" });
    expect(result.notes.length).toBeLessThanOrEqual(2001);
    expect(fetchRelease).toHaveBeenCalledOnce();
    expect(fetchRelease.mock.calls[0]?.[0]).toBe("https://api.github.com/repos/Horace-Maxwell/Horosa-Web-App-comprehensively-improved-Windows/releases/latest");
    expect(fetchRelease.mock.calls[0]?.[1]).toMatchObject({ method: "GET", redirect: "error" });
    expect(new Headers(fetchRelease.mock.calls[0]?.[1]?.headers).has("authorization")).toBe(false);
    fetchRelease.mockRejectedValueOnce(Error("SECRET_CONNECTION"));
    await expect(run("check_new_version")).rejects.toMatchObject({ code: "E_CAST_BACKEND_FAILED", data: { currentVersion: "3.15.0" } });
  });

  it("publishes callable REST schemas and protects private scheme queries by default", async () => {
    const { tools, ctx, raw } = fixture();
    const token = "headless-reference-test-token-abcdef";
    const service = await createHeadlessServer({ tools, store: ctx.store, toolToken: token,
      requestCore: (path, body) => raw(path, body), techniques: ctx.techniques() });
    try {
      const headers = { authorization: `Bearer ${token}`, host: "127.0.0.1" };
      const directory = await service.app.inject({ method: "GET", url: "/api/v1/tools", headers });
      expect(directory.statusCode).toBe(200);
      expect(directory.json().tools).toEqual(expect.arrayContaining([
        expect.objectContaining({ name: "check_new_version", annotations: expect.objectContaining({ openWorldHint: true }) }),
        expect.objectContaining({ name: "list_techniques", outputSchema: expect.any(Object) }),
      ]));
      expect(directory.json().tools.map((row: { name: string }) => row.name)).not.toContain("list_zeri_schemes");
      const call = (name: string, payload: ToolArgs) => service.app.inject({ method: "POST", url: `/api/v1/tools/${name}`, headers, payload });
      expect((await call("list_techniques", { source: "timepoint" })).json().data.items).toHaveLength(2);
      expect((await call("get_lunar_month", { month: "2024-02", zone: "+14:01" })).statusCode).toBe(422);
      expect((await call("get_reference", { table: "guasym" })).json().error.code).toBe("E_ARGS_INVALID");
      expect((await call("browse_xuanshi", { view: "map", period: "先秦两汉" })).statusCode).toBe(422);
      expect((await call("list_zeri_schemes", { school: "ziwei" })).json().ok).toBe(false);
      expect(raw).not.toHaveBeenCalled();
      raw.mockResolvedValue({ total: 0, points: [] });
      expect((await call("browse_xuanshi", { view: "map", period: "西汉", limit: 2 })).json().ok).toBe(true);
      expect(raw).toHaveBeenCalledWith("/api/v1/xuanshi/map", { period: "西汉" });
    } finally {
      await service.app.close();
    }
  });
});
