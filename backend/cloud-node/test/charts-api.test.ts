// B8-4 charts 域测试：ChartController 8 条端点（src/charts/runtime.ts）。
// 断言口径来自 backend/src/main/java/com/horosa/mobile/ChartController.java 与 ModuleInput/ModuleArguments；
// 全部走 fastify.inject()，不监听端口。
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { mkdtemp, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { createChartsRuntime, CHARTS_ROUTE_KEYS } from "../src/charts/runtime.js";
import { createExternalServer } from "../src/external/server.js";
import { stringifyJsonTree } from "../src/lib/jsonTree.js";
import { createCalculationAdmission } from "../src/services/admission.js";
import { createPcSchema } from "../src/pc/schema.js";
import { createMemoryChartRepository } from "../src/repositories/charts.js";
import { configFromEnv } from "./helpers.js";
import {
  OTHER_USER_ID, TEST_USER_ID, createDomainApp, createStubCore, emptyChartRepository,
  moduleRequest, principalResolver, seedChart,
} from "./b8-4-fixtures.js";

const REPO_ROOT = configFromEnv({}).repoRoot;

interface SetupOptions {
  readonly userId?: string | null;
  readonly core?: ReturnType<typeof createStubCore>;
  readonly admission?: ReturnType<typeof createCalculationAdmission>;
  readonly charts?: ReturnType<typeof createMemoryChartRepository>;
}

async function setup(options: SetupOptions = {}) {
  const core = options.core ?? createStubCore({ result: { kind: "bazi", text: "甲子" } });
  const charts = options.charts ?? emptyChartRepository();
  const admission = options.admission ?? createCalculationAdmission();
  const pcSchema = createPcSchema(REPO_ROOT);
  const runtime = createChartsRuntime({
    core,
    charts,
    admission,
    pcSchema,
    resolvePrincipal: options.userId === null ? undefined : principalResolver(options.userId ?? TEST_USER_ID),
    now: () => new Date("2026-10-23T02:00:00.123Z"),
    newId: () => "chart-fixed-1",
  });
  const app = await createDomainApp(runtime.handlers);
  return { app, core, charts, admission, runtime };
}

function json(payload: unknown, method: string, url: string) {
  return { method, url, headers: { "content-type": "application/json" }, payload: JSON.stringify(payload) };
}

describe("B8-4 charts：路由表", () => {
  it("8 条 handler 键与契约模板完全一致", async () => {
    const { runtime } = await setup();
    expect(Object.keys(runtime.handlers).sort()).toEqual([...CHARTS_ROUTE_KEYS].sort());
    expect(CHARTS_ROUTE_KEYS.length).toBe(8);
  });
});

describe("B8-4 charts：鉴权", () => {
  it("未登录：6 条存档端点一律 401 UNAUTHORIZED；/modules 与 /charts/calculate 不鉴权", async () => {
    const { app } = await setup({ userId: null });
    const guarded = [
      { method: "GET", url: "/api/v1/charts" },
      { method: "GET", url: "/api/v1/charts/summaries" },
      { method: "GET", url: "/api/v1/charts/chart-1" },
      { method: "DELETE", url: "/api/v1/charts/chart-1" },
      json(moduleRequest(), "POST", "/api/v1/charts"),
      json({ expectedRevision: 0, name: "x" }, "PATCH", "/api/v1/charts/chart-1"),
    ];
    for (const request of guarded) {
      const response = await app.inject(request as never);
      expect(response.statusCode, request.method + " " + request.url).toBe(401);
      expect(response.json()).toEqual({ code: "UNAUTHORIZED", message: "账号或凭据无效，请登录" });
    }
    const modules = await app.inject({ method: "GET", url: "/api/v1/modules" });
    expect(modules.statusCode).toBe(200);
    const calculate = await app.inject(json(moduleRequest(), "POST", "/api/v1/charts/calculate"));
    expect(calculate.statusCode).toBe(200);
  });
});

describe("B8-4 charts：GET /api/v1/modules", () => {
  it("返回 39 条目录，bazi 无选项字段且 coverage 为完整核心", async () => {
    const { app } = await setup();
    const response = await app.inject({ method: "GET", url: "/api/v1/modules" });
    expect(response.statusCode).toBe(200);
    const body = response.json() as Record<string, unknown>[];
    expect(body.length).toBe(39);
    const bazi = body.find((item) => item.kind === "bazi");
    expect(bazi).toBeDefined();
    expect(Object.keys(bazi as object)).toEqual([
      "kind", "label", "group", "description", "coverage", "optionFields",
    ]);
    expect(bazi?.coverage).toBe("complete-core");
    expect(bazi?.optionFields).toEqual([]);
  });
});

describe("B8-4 charts：POST /api/v1/charts/calculate", () => {
  it("回显 kind/name/params + coreVersion/result/calculatedAt，并按 ModuleArguments 下发给核心", async () => {
    const { app, core } = await setup({ core: createStubCore({ result: { kind: "bazi", text: "甲子" } }) });
    const response = await app.inject(json(moduleRequest("bazi"), "POST", "/api/v1/charts/calculate"));
    expect(response.statusCode).toBe(200);
    const body = response.json() as Record<string, unknown>;
    expect(Object.keys(body)).toEqual(["kind", "name", "params", "coreVersion", "result", "calculatedAt"]);
    expect(body.kind).toBe("bazi");
    expect(body.name).toBe("示例");
    expect(body.params).toEqual({
      date: "1990-01-01", time: "08:00:00", zone: "+08:00", latitude: 31.2, longitude: 121.4, gender: "male",
    });
    expect(body.coreVersion).toBe("core-test-1");
    expect(body.result).toEqual({ kind: "bazi", text: "甲子" });
    expect(String(body.calculatedAt)).toBe("2026-10-23T02:00:00.123Z");
    expect(core.calls.length).toBe(1);
    expect(core.calls[0]?.path).toBe("/bazi/direct");
    expect(core.calls[0]?.python).toBe(false);
    expect(core.calls[0]?.args).toEqual({
      date: "1990-01-01", time: "08:00:00", zone: "+08:00", lat: "31n12", lon: "121e24",
      gender: true, hsys: 0, zodiacal: 0, ad: 1,
    });
  });

  it("Python 模块额外下发 year/month/day/hour/minute/second", async () => {
    const { app, core } = await setup();
    const response = await app.inject(json(moduleRequest("geomancy"), "POST", "/api/v1/charts/calculate"));
    expect(response.statusCode).toBe(200);
    const args = core.calls[0]?.args as Record<string, unknown>;
    expect(args.year).toBe(1990);
    expect(args.month).toBe(1);
    expect(args.day).toBe(1);
    expect(args.hour).toBe(8);
    expect(args.minute).toBe(0);
    expect(args.second).toBe(0);
    expect(args.castMethod).toBe("rng");
    expect(args).not.toHaveProperty("seed");
    expect(args.questionType).toBe("custom");
    expect(core.calls[0]?.python).toBe(true);
  });

  it.each(["jingjue", "taixuan", "geomancy"])("%s accepts a replay tape or legacy integer", async (kind) => {
    const { app, core } = await setup();
    const request = moduleRequest(kind);
    for (const seed of ["TR1-01aB", 0, 19900101]) {
      const options = { seed };
      const payload = { ...request, params: { ...(request.params as object), options } };
      const response = await app.inject(json(payload, "POST", "/api/v1/charts/calculate"));
      expect(response.statusCode).toBe(200);
      expect(response.json().params.options).toEqual(options);
      const args = JSON.parse(stringifyJsonTree(core.calls.at(-1)?.args));
      expect(args.seed).toBe(seed);
      if (kind === "geomancy") expect(args.castMethod).toBe(typeof seed === "number" ? "manual" : "rng");
    }
  });

  it.each(["jingjue", "taixuan"])("%s lets the core resolve its omitted seed", async (kind) => {
    const { app, core } = await setup();
    const response = await app.inject(json(moduleRequest(kind), "POST", "/api/v1/charts/calculate"));
    expect(response.statusCode).toBe(200);
    // v3.15 JingJue draws a new tape; TaiXuan derives its seed from the civil date and hour.
    expect(core.calls[0]?.args).toMatchObject({ year: 1990, month: 1, day: 1, hour: 8 });
    expect(core.calls[0]?.args).not.toHaveProperty("seed");
  });

  it("preserves Geomancy cast methods and their corresponding seeds", async () => {
    const { app, core } = await setup();
    const request = moduleRequest("geomancy");
    const castNumbers = "1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16";
    const cases = [
      { options: { castMethod: "manual" }, expected: { castMethod: "manual" } },
      { options: { castMethod: "dice" }, expected: { castMethod: "dice" } },
      { options: { castMethod: "coins", seed: 0 }, expected: { castMethod: "coins", seed: "0" } },
      { options: { castMethod: "time", seed: 123 }, expected: { castMethod: "time", timeSeed: 123 } },
      { options: { castMethod: "time", seed: "tr1-1234" }, expected: { castMethod: "time", seed: "tr1-1234" } },
      { options: { castNumbers }, expected: { castMethod: "numbers", castNumbers } },
    ];
    for (const { options, expected } of cases) {
      const payload = { ...request, params: { ...(request.params as object), options } };
      const response = await app.inject(json(payload, "POST", "/api/v1/charts/calculate"));
      expect(response.statusCode).toBe(200);
      const { castMethod, seed, timeSeed, castNumbers } = JSON.parse(stringifyJsonTree(core.calls.at(-1)?.args));
      expect({ castMethod, seed, timeSeed, castNumbers }).toEqual(expected);
    }
  });

  it("validates and forwards replay seeds through the external REST and MCP tools", async () => {
    const { app: cloud, core } = await setup();
    const dir = await mkdtemp(join(tmpdir(), "horosa-external-casting-"));
    const app = await createExternalServer({ stateFile: join(dir, "state.json"), upstream: async (request) => {
      if (request.path === "/ai/status") return { status: 200, body: { configured: true } };
      if (request.path === "/me") return { status: 200, body: { id: TEST_USER_ID } };
      const response = await cloud.inject(json(request.body, request.method, `/api/v1${request.path}`));
      return { status: response.statusCode, body: response.json() };
    } });
    try {
      const params = moduleRequest().params as object;
      const authorization = "Bearer test-external-casting";
      const headers = { authorization, "content-type": "application/json" };
      const rest = (kind: string, seed: string | number) => app.inject({ method: "POST", url: `/api/v1/tools/calculate_${kind}`, headers,
        payload: JSON.stringify({ params: { ...params, options: { seed } } }) });
      const mcp = (kind: string, seed: string | number) => app.inject({ method: "POST", url: "/mcp", headers,
        payload: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: {
          name: "calculate_chart", arguments: { kind, params: { ...params, options: { seed } } },
        } }) });

      for (const kind of ["jingjue", "taixuan", "geomancy"]) {
        for (const seed of ["tr1-00Be", 0]) {
          const data = { kind, params: { options: { seed } } };
          expect((await rest(kind, seed)).json()).toMatchObject({ ok: true, data });
          expect((await mcp(kind, seed)).json()).toMatchObject({ result: { structuredContent: { ok: true, data } } });
        }
      }
      expect((await rest("jingjue", "tr1-0")).statusCode).toBe(400);
      expect((await mcp("geomancy", "tr1-zz")).json()).toMatchObject({ error: { code: -32602 } });
      expect(core.calls).toHaveLength(12);
    } finally {
      await app.close();
      await cloud.close();
      await rmdir(dir);
    }
  });

  it("非法输入一律 400 INVALID_INPUT，且不触达核心", async () => {
    const { app, core } = await setup();
    const base = moduleRequest().params as Record<string, unknown>;
    const cases: unknown[] = [
      { kind: "not-a-kind", name: "", params: base },
      { kind: "bazi", name: "", params: { ...base, date: "1990-1-1" } },
      { kind: "bazi", name: "", params: { ...base, gender: "x" } },
      { kind: "bazi", name: "", params: { ...base, extra: 1 } },
      { kind: "bazi", name: "", params: base, extra: true },
      ...["tr1-", "tr1-a", "TR1-GG", "tr1-aabb\n", "0", null, -1, 3.5, 2147483648].map(seed => ({
        kind: "jingjue", name: "", params: { ...base, options: { seed } },
      })),
      ...[{ castMethod: "numbers" }, { castNumbers: "1 2 3" }, { castMethod: "rng", castNumbers: "1 ".repeat(16).trim() }].map(options => ({
        kind: "geomancy", name: "", params: { ...base, options },
      })),
    ];
    for (const payload of cases) {
      const response = await app.inject(json(payload, "POST", "/api/v1/charts/calculate"));
      expect(response.statusCode).toBe(400);
      expect(response.json()).toEqual({ code: "INVALID_INPUT", message: "请求参数不正确" });
    }
    expect(core.calls.length).toBe(0);
  });

  it("限流：每 key 60 次/60s，超限 429 CALCULATION_THROTTLED", async () => {
    const admission = createCalculationAdmission({ limit: 2 });
    const { app } = await setup({ admission });
    for (let index = 0; index < 2; index += 1) {
      const ok = await app.inject(json(moduleRequest(), "POST", "/api/v1/charts/calculate"));
      expect(ok.statusCode).toBe(200);
    }
    const blocked = await app.inject(json(moduleRequest(), "POST", "/api/v1/charts/calculate"));
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json()).toEqual({ code: "CALCULATION_THROTTLED", message: "计算请求较多，请稍后重试" });
    expect(admission.active()).toBe(0);
  });
});

describe("B8-4 charts：存档 CRUD", () => {
  function savePayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      ...moduleRequest(),
      coreVersion: "core-test-1",
      result: { kind: "bazi", text: "甲子" },
      calculatedAt: "2026-10-23T01:59:58Z",
      ...overrides,
    };
  }

  it("accepts exactly 3 MiB of UTF-8 JSON for archive writes and rejects larger bodies", async () => {
    const { app } = await setup();
    try {
      const limit = 3 * 1024 * 1024;
      const room = limit - Buffer.byteLength(JSON.stringify(savePayload({ result: { text: "" } })));
      const content = "藏".repeat(Math.floor(room / 3)) + "a".repeat(room % 3);
      const create = json(savePayload({ result: { text: content } }), "POST", "/api/v1/charts");
      const patch = json({ expectedRevision: 0, name: "新名字" }, "PATCH", "/api/v1/charts/chart-fixed-1");
      patch.payload = patch.payload.padEnd(patch.payload.length + limit - Buffer.byteLength(patch.payload));
      for (const request of [create, patch]) {
        expect(Buffer.byteLength(request.payload)).toBe(limit);
        const oversized = await app.inject({ ...request, payload: request.payload + " " } as never);
        expect(oversized.statusCode).toBe(413);
        expect(oversized.json().code).toBe("BODY_TOO_LARGE");
        const accepted = await app.inject(request as never);
        expect(accepted.statusCode).toBe(200);
      }
    } finally {
      await app.close();
    }
  });

  it("POST /charts 保存后 view 键序与默认元数据符合 ChartController.view()", async () => {
    const { app } = await setup();
    const response = await app.inject(json(savePayload(), "POST", "/api/v1/charts"));
    expect(response.statusCode).toBe(200);
    const body = response.json() as Record<string, unknown>;
    expect(Object.keys(body)).toEqual([
      "id", "name", "kind", "params", "coreVersion", "result", "calculatedAt", "createdAt",
      "recordType", "notes", "settings", "revision", "updatedAt",
    ]);
    expect(body.id).toBe("chart-fixed-1");
    expect(body.calculatedAt).toBe("2026-10-23T01:59:58Z");
    expect(body.createdAt).toBe("2026-10-23T02:00:00.123Z");
    expect(body.recordType).toBe("chart");
    expect(body.notes).toBe("");
    expect(body.settings).toEqual({});
    expect(body.revision).toBe(0);
    expect(body.updatedAt).toBe("2026-10-23T02:00:00.123Z");
  });

  it("保存新版技法的参数和结果，不要求排盘目录认识该技法或选项", async () => {
    const { app, core } = await setup();
    const chart = savePayload({
      kind: "wuzhao",
      coreVersion: "rust-engine",
      params: {
        date: "1990-01-01", time: "08:00:00", zone: "+08:00", gender: "male",
        latitude: 31.2, longitude: 121.4, options: { earlyZi: true, yearModel: { mode: "precise" } },
      },
      result: { grid: [{ label: "玄武", score: 1.25 }], extra: { version: 315 } },
    });
    const saved = await app.inject(json(chart, "POST", "/api/v1/charts"));
    expect(saved.statusCode, saved.body).toBe(200);
    expect(saved.json()).toMatchObject(chart);
    expect(core.calls).toEqual([]);
  });

  it("保存正负偏移和纳秒精度的计算时间原文", async () => {
    for (const calculatedAt of ["2026-10-23T09:59:58.422385600+08:00", "2026-10-22T21:59:58.422385600-04:00"]) {
      const { app, charts } = await setup();
      const saved = await app.inject(json(savePayload({ calculatedAt }), "POST", "/api/v1/charts"));
      expect(saved.statusCode, saved.body).toBe(200);
      expect(saved.json().calculatedAt).toBe(calculatedAt);
      expect(charts.all()[0]?.calculatedAt).toBe(Date.parse("2026-10-23T01:59:58.422Z"));
    }
  });

  it("完整 PC 档案在校验原计算格式后支持云端保存键", async () => {
    const { app, charts } = await setup();
    const calculation = JSON.parse(readFileSync(join(REPO_ROOT, "pc-contract", "fixtures", "complete-natal.json"), "utf8"));
    const dto = { ...calculation, clientSaveId: "530e6f5a-1c2b-4d3e-8f90-123456789abc" };
    const invalid = await app.inject(json({ ...dto, kind: "bazi" }, "POST", "/api/v1/charts"));
    expect(invalid.statusCode).toBe(400);
    const invalidKey = await app.inject(json({ ...dto, clientSaveId: "invalid" }, "POST", "/api/v1/charts"));
    expect(invalidKey.statusCode).toBe(400);
    const saved = await app.inject(json(dto, "POST", "/api/v1/charts"));
    expect(saved.statusCode, saved.body).toBe(200);
    expect(saved.json()).toMatchObject(calculation);
    const replay = await app.inject(json(dto, "POST", "/api/v1/charts"));
    expect(replay.statusCode, replay.body).toBe(200);
    expect(replay.body).toBe(saved.body);
    expect(charts.all()).toHaveLength(1);
  });

  it("拒绝缺少基础参数、无效时间和越界元数据的档案", async () => {
    const { app, charts } = await setup();
    const params = moduleRequest().params as Record<string, unknown>;
    for (const fields of [
      { params: [] }, { params: {} }, { params: { ...params, time: 12 } },
      { params: { ...params, latitude: "31.2" } },
      { kind: "" }, { kind: "盘".repeat(81) }, { name: 7 }, { settings: [] },
      { calculatedAt: "2026-02-30T09:59:58+08:00" }, { calculatedAt: "2026-10-23T01:59:58+00:60" },
      { calculatedAt: "2026-10-22T22:01:01-04:00" }, { calculatedAt: "2026-10-23T01:59:58Z\n" },
    ]) {
      const rejected = await app.inject(json(savePayload(fields), "POST", "/api/v1/charts"));
      expect(rejected.statusCode, JSON.stringify(fields)).toBe(400);
      expect(rejected.json().code).toBe("INVALID_INPUT");
    }
    expect(charts.all()).toEqual([]);
  });

  it("同一 clientSaveId 且内容一致时幂等返回同一行", async () => {
    const { app, charts } = await setup();
    const clientSaveId = "3f0e6f5a-1c2b-4d3e-8f90-123456789abc";
    const first = await app.inject(json(savePayload({ clientSaveId }), "POST", "/api/v1/charts"));
    expect(first.statusCode).toBe(200);
    const second = await app.inject(json(savePayload({ clientSaveId }), "POST", "/api/v1/charts"));
    expect(second.statusCode).toBe(200);
    expect((second.json() as Record<string, unknown>).id).toBe((first.json() as Record<string, unknown>).id);
    expect(charts.all().length).toBe(1);
  });

  it("同一 clientSaveId 但内容不同 → 409 SAVE_CONFLICT", async () => {
    const { app } = await setup();
    const clientSaveId = "3f0e6f5a-1c2b-4d3e-8f90-123456789abc";
    await app.inject(json(savePayload({ clientSaveId }), "POST", "/api/v1/charts"));
    const conflict = await app.inject(json(savePayload({ clientSaveId, name: "另一个名字" }), "POST", "/api/v1/charts"));
    expect(conflict.statusCode).toBe(409);
    expect(conflict.json()).toEqual({ code: "SAVE_CONFLICT", message: "保存内容冲突，请使用新的保存请求" });
  });

  it("保存校验：result 空对象 / 未来 calculatedAt / calculationFormat 非法 均 400", async () => {
    const { app } = await setup();
    const empty = await app.inject(json(savePayload({ result: {} }), "POST", "/api/v1/charts"));
    expect(empty.statusCode).toBe(400);
    const future = await app.inject(json(savePayload({ calculatedAt: "2026-10-23T02:01:01Z" }), "POST", "/api/v1/charts"));
    expect(future.statusCode).toBe(400);
    const badFormat = await app.inject(json(savePayload({ calculationFormat: "pc-v2" }), "POST", "/api/v1/charts"));
    expect(badFormat.statusCode).toBe(400);
  });

  it("GET /charts 与 /charts/summaries 只返回本人记录，summary 不含 result", async () => {
    const charts = emptyChartRepository();
    seedChart(charts, { id: "chart-a", userId: TEST_USER_ID, createdAt: Date.parse("2026-10-22T00:00:00Z") });
    seedChart(charts, { id: "chart-b", userId: TEST_USER_ID, createdAt: Date.parse("2026-10-23T00:00:00Z") });
    seedChart(charts, { id: "chart-c", userId: OTHER_USER_ID });
    const { app } = await setup({ charts });
    const list = await app.inject({ method: "GET", url: "/api/v1/charts" });
    expect(list.statusCode).toBe(200);
    const ids = (list.json() as Record<string, unknown>[]).map((item) => item.id);
    expect(ids).toEqual(["chart-b", "chart-a"]);
    const summaries = await app.inject({ method: "GET", url: "/api/v1/charts/summaries" });
    expect(summaries.statusCode).toBe(200);
    const summary = (summaries.json() as Record<string, unknown>[])[0] as Record<string, unknown>;
    expect(Object.keys(summary)).toEqual([
      "id", "name", "kind", "params", "coreVersion", "calculatedAt", "createdAt",
      "recordType", "notes", "settings", "revision", "updatedAt",
    ]);
    expect(summary.result).toBeUndefined();
  });

  it("他人记录一律 404，不泄漏存在性", async () => {
    const charts = emptyChartRepository();
    seedChart(charts, { id: "chart-other", userId: OTHER_USER_ID });
    const { app } = await setup({ charts });
    const read = await app.inject({ method: "GET", url: "/api/v1/charts/chart-other" });
    expect(read.statusCode).toBe(404);
    expect(read.json()).toEqual({ code: "NOT_FOUND", message: "记录不存在" });
    const patch = await app.inject(json({ expectedRevision: 0, name: "x" }, "PATCH", "/api/v1/charts/chart-other"));
    expect(patch.statusCode).toBe(404);
    const remove = await app.inject({ method: "DELETE", url: "/api/v1/charts/chart-other" });
    expect(remove.statusCode).toBe(404);
  });

  it("PATCH 版本号不匹配 → 409 CHART_CONFLICT；匹配则 revision+1 并更新 updatedAt", async () => {
    const { app } = await setup();
    const saved = await app.inject(json(savePayload(), "POST", "/api/v1/charts"));
    const id = (saved.json() as Record<string, unknown>).id as string;
    const conflict = await app.inject(json({ expectedRevision: 5, name: "新名字" }, "PATCH", "/api/v1/charts/" + id));
    expect(conflict.statusCode).toBe(409);
    expect(conflict.json()).toEqual({ code: "CHART_CONFLICT", message: "记录已更新，请读取最新内容后重试" });
    const updated = await app.inject(json({ expectedRevision: 0, name: "新名字", notes: "备注" }, "PATCH", "/api/v1/charts/" + id));
    expect(updated.statusCode).toBe(200);
    const body = updated.json() as Record<string, unknown>;
    expect(body.name).toBe("新名字");
    expect(body.notes).toBe("备注");
    expect(body.revision).toBe(1);
    expect(body.updatedAt).toBe("2026-10-23T02:00:00.123Z");
    expect(body.createdAt).toBe("2026-10-23T02:00:00.123Z");
  });

  it("DELETE 返回 {ok:true}，随后 GET 404", async () => {
    const { app } = await setup();
    const saved = await app.inject(json(savePayload(), "POST", "/api/v1/charts"));
    const id = (saved.json() as Record<string, unknown>).id as string;
    const removed = await app.inject({ method: "DELETE", url: "/api/v1/charts/" + id });
    expect(removed.statusCode).toBe(200);
    expect(removed.json()).toEqual({ ok: true });
    const read = await app.inject({ method: "GET", url: "/api/v1/charts/" + id });
    expect(read.statusCode).toBe(404);
  });

  it("raw 数字保真：result 按 Jackson BigDecimal 口径回显（1.0 保尾零、大整数不丢精度、1e400 → 1E+400）", async () => {
    const { app } = await setup();
    const payload =       '{"kind":"bazi","name":"原始数字","params":{"date":"1990-01-01","time":"08:00:00","zone":"+08:00","latitude":31.2,"longitude":121.4,"gender":"male"},"coreVersion":"core-test-1","result":{"a":1.0,"b":9007199254740993,"c":1e400,"d":1e-7,"e":-7.060185185185186E-4},"calculatedAt":"2026-10-23T01:59:58Z"}';
    const response = await app.inject({
      method: "POST", url: "/api/v1/charts", headers: { "content-type": "application/json" }, payload,
    });
    expect(response.statusCode).toBe(200);
    expect(response.payload).toContain('"a":1.0');
    expect(response.payload).toContain('"b":9007199254740993');
    // Spring 的 BigDecimal.toString()：1e400 → 1E+400、1e-7 → 1E-7、E 记法大数转平记法
    expect(response.payload).toContain('"c":1E+400');
    expect(response.payload).toContain('"d":1E-7');
    expect(response.payload).toContain('"e":-0.0007060185185185186');
  });
});
