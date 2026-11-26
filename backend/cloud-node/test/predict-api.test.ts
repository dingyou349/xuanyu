// B8-4 predict 域测试：PredictiveController 两条通用代理端点（src/predict/runtime.ts）。
// 断言口径来自 backend/src/main/java/com/horosa/mobile/PredictiveController.java（白名单 + fail-closed 路径表）。
import { describe, expect, it } from "vitest";

import { createPredictRuntime, PREDICT_ROUTE_KEYS, PD_KEYS, METHOD_PATHS, ENDPOINT_PATHS } from "../src/predict/runtime.js";
import { createCalculationAdmission } from "../src/services/admission.js";
import { parseJsonBody } from "../src/lib/jsonRaw.js";
import { createDomainApp, createStubCore } from "./b8-4-fixtures.js";

async function setup(admission = createCalculationAdmission()) {
  const core = createStubCore({ result: { done: true } });
  const runtime = createPredictRuntime({ core, admission });
  const app = await createDomainApp(runtime.handlers);
  return { app, core };
}

function json(payload: unknown, url: string) {
  return { method: "POST", url, headers: { "content-type": "application/json" }, payload: JSON.stringify(payload) };
}

const PD_BODY = {
  date: "1990-01-01",
  time: "08:00",
  zone: "+08:00",
  latitude: 31.2,
  longitude: 121.4,
  gender: "male",
  pd: { pdMethod: "placidus", pdTimeKey: "custom", pdParallel: true, notWhitelisted: "x" },
};

describe("B8-4 predict：路由表与白名单常量", () => {
  it("2 条 handler 键与契约模板一致", async () => {
    const { app } = await setup();
    void app;
    expect(PREDICT_ROUTE_KEYS).toEqual(["POST /api/v1/predict/pd", "POST /api/v1/predict/native"]);
    expect([...PD_KEYS].length).toBe(19);
    expect(Object.keys(METHOD_PATHS).length).toBe(10);
    expect(Object.keys(ENDPOINT_PATHS).length).toBe(4);
  });
});

describe("B8-4 predict：POST /api/v1/predict/pd", () => {
  it("日期转斜杠、坐标转度分、pd 子对象只透白名单键，响应整棵 envelope", async () => {
    const { app, core } = await setup();
    const response = await app.inject(json(PD_BODY, "/api/v1/predict/pd"));
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ ResultCode: "0", Result: { done: true } });
    expect(core.calls.length).toBe(1);
    expect(core.calls[0]?.path).toBe("/predict/pd");
    expect(core.calls[0]?.python).toBe(false);
    expect(core.calls[0]?.args).toEqual({
      date: "1990/01/01",
      time: "08:00",
      zone: "+08:00",
      lat: "31n12",
      lon: "121e24",
      ad: 1,
      pdMethod: "placidus",
      pdTimeKey: "custom",
      pdParallel: true,
    });
  });

  it("字段校验：非法日期/时间/时区/坐标/未知顶层键一律 400，且不触达核心", async () => {
    const { app, core } = await setup();
    const cases: unknown[] = [
      { ...PD_BODY, date: "1990-02-31" },
      { ...PD_BODY, date: "1990-13-01" },
      { ...PD_BODY, time: "24:00" },
      { ...PD_BODY, time: "8:00" },
      { ...PD_BODY, zone: "+8:00" },
      { ...PD_BODY, latitude: 91 },
      { ...PD_BODY, longitude: -181 },
      { ...PD_BODY, extra: 1 },
    ];
    for (const payload of cases) {
      const response = await app.inject(json(payload, "/api/v1/predict/pd"));
      expect(response.statusCode, JSON.stringify(payload)).toBe(400);
      expect(response.json()).toEqual({ code: "INVALID_INPUT", message: "请求参数不正确" });
    }
    expect(core.calls.length).toBe(0);
  });

  it("限流与 calculate 共用同一口径：超限 429", async () => {
    const { app } = await setup(createCalculationAdmission({ limit: 1 }));
    expect((await app.inject(json(PD_BODY, "/api/v1/predict/pd"))).statusCode).toBe(200);
    const blocked = await app.inject(json(PD_BODY, "/api/v1/predict/pd"));
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json()).toEqual({ code: "CALCULATION_THROTTLED", message: "计算请求较多，请稍后重试" });
  });

  it("raw 保真：上游 1.0 / 大整数原样回显（不经 JSON.parse→stringify）", async () => {
    const rawCore = {
      settings: createStubCore().settings,
      configured: () => true,
      version: () => "core-test-1",
      allowedPaths: () => [],
      async postFixed() {
        const tree = parseJsonBody('{"ResultCode":"0","Result":{"a":1.0,"b":9007199254740993}}') as Record<string, unknown>;
        return { tree, rawText: "", result: tree.Result };
      },
      upstream(): never { throw new Error("unused"); },
    };
    const runtime = createPredictRuntime({ core: rawCore, admission: createCalculationAdmission() });
    const app = await createDomainApp(runtime.handlers);
    const response = await app.inject(json(PD_BODY, "/api/v1/predict/pd"));
    expect(response.statusCode).toBe(200);
    expect(response.payload).toContain('"a":1.0');
    expect(response.payload).toContain('"b":9007199254740993');
  });
});

describe("B8-4 predict：POST /api/v1/predict/native", () => {
  it("astro_predictive_native + method 查表；params 走 predictiveArgs", async () => {
    const { app, core } = await setup();
    const response = await app.inject(json({
      endpoint: "astro_predictive_native",
      method: "primary_direction",
      params: { date: "1990-01-01", time: "08:00:00", zone: "+08:00", latitude: 31.2, longitude: 121.4, hsys: 0 },
    }, "/api/v1/predict/native"));
    expect(response.statusCode).toBe(200);
    expect(core.calls[0]?.path).toBe("/predict/pd");
    const args = core.calls[0]?.args as Record<string, unknown>;
    expect(args).toEqual({
      date: "1990/01/01", time: "08:00:00", zone: "+08:00", lat: "31n12", lon: "121e24", ad: 1, hsys: { raw: "0", text: "0" },
    });
  });

  it("solar_lunar_return 按 returnType 分流，并追加 target 参数（datetime/dirZone/dirLat/dirLon）", async () => {
    const { app, core } = await setup();
    const response = await app.inject(json({
      endpoint: "astro_predictive_native",
      method: "solar_lunar_return",
      params: {
        date: "1990-01-01", time: "08:00:00", zone: "+08:00", latitude: 31.2, longitude: 121.4,
        returnType: "lunar", targetDate: "2026/03/01", targetTime: "09:30", returnLat: 30.5, returnLon: 120.25,
      },
    }, "/api/v1/predict/native"));
    expect(response.statusCode).toBe(200);
    expect(core.calls[0]?.path).toBe("/predict/lunarreturn");
    const args = core.calls[0]?.args as Record<string, unknown>;
    expect(args.datetime).toBe("2026-03-01 09:30");
    expect(args.dirZone).toBe("+08:00");
    expect(args.dirLat).toBe("30n30");
    expect(args.dirLon).toBe("120e15");
  });

  it("endpoint 形态（astroextra/ephemeris）走 ENDPOINT_PATHS", async () => {
    const { app, core } = await setup();
    const response = await app.inject(json({
      endpoint: "astroextra/ephemeris",
      params: { date: "1990/01/01", time: "08:00:00", zone: "+08:00", latitude: 0, longitude: 0 },
    }, "/api/v1/predict/native"));
    expect(response.statusCode).toBe(200);
    expect(core.calls[0]?.path).toBe("/astroextra/ephemeris");
  });

  it("fail-closed：未知 method / 未知 endpoint / params 非对象 一律 400", async () => {
    const { app, core } = await setup();
    const cases: unknown[] = [
      { endpoint: "astro_predictive_native", method: "not_a_method", params: {} },
      { endpoint: "unknown/endpoint", params: {} },
      { endpoint: "astro_predictive_native", method: "primary_direction", params: [] },
      { endpoint: "astro_predictive_native", params: {} },
      { endpoint: "astro_predictive_native", method: "primary_direction", params: {}, extra: 1 },
    ];
    for (const payload of cases) {
      const response = await app.inject(json(payload, "/api/v1/predict/native"));
      expect(response.statusCode, JSON.stringify(payload)).toBe(400);
    }
    expect(core.calls.length).toBe(0);
  });
});
