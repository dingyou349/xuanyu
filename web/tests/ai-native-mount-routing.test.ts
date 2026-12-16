import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { gunzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTechniqueComputationCache, prepareSingleTechniqueResults } from "../src/ai/pairComputation";
import { pairComputationSignature } from "../src/ai/pairContext";
import { sanitizeCalculateBody } from "../src/platform/calculateContractParams";
import { calcZiwei } from "../src/platform/zeri/ZiweiCalc.js";
import * as mount from "../src/ai/ziweiMountSnapshot";
import { calculateChartNative } from "../src/platform/tauriBridge";
import tiebanOracle from "./fixtures/ai-shaozi-tieban-mount-v313-oracle.json";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke }));

beforeEach(() => { localStorage.clear(); invoke.mockReset(); });
afterEach(() => {
  delete (window as any).__TAURI_INTERNALS__;
  delete (window as any).__TAURI__;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  localStorage.clear();
});

describe("七政分野命盘自动挂载", () => {
  const oracle: { cases: any[] } = JSON.parse(readFileSync(resolve(process.cwd(), "../rust/xuanyu-contract/tests/data/ai-qizhengkin-mount-v313.json"), "utf8"));

  it.each(oracle.cases)("$params.gender 的挂载正文与参考端一致", async item => {
    const source = { id: "synthetic", params: item.params, settings: { qizhengkin: { qizhengKinCurrentYear: 2026, ...item.options } } };
    const calculate = vi.fn(async (_kind: string, _params: Record<string, unknown>) => ({ result: { ...item.pan, snapshot: item.snapshot } }));
    const result = await prepareSingleTechniqueResults(source, ["qizhengkin"], { calculate });
    expect(result.self.qizhengkin?.status).toBe("ready");
    expect(result.self.qizhengkin?.content).toBe(item.snapshot);
    const params: any = calculate.mock.calls[0]?.[1];
    for (const [key, value] of Object.entries(item.options)) {
      expect(params[key]).toEqual(key === "after23NewDay" || key === "lateZiHourUseNextDay" ? Boolean(value) : value);
    }
  });

  it.each(["cityName", "place", "pos", "location"])("起盘地点沿用来源的 %s，同时保留其余参考正文", async key => {
    const item = oracle.cases[0];
    const source = { id: "synthetic", params: { ...item.params, [key]: "合成地点" }, settings: { qizhengkin: { qizhengKinCurrentYear: 2026, ...item.options } } };
    const result = await prepareSingleTechniqueResults(source, ["qizhengkin"], { calculate: async () => ({ result: { ...item.pan, snapshot: item.snapshot } }) });
    expect(result.self.qizhengkin?.status).toBe("ready");
    expect(result.self.qizhengkin?.content).toBe(item.snapshot.replace("地点：星阙地点", "地点：合成地点"));
    expect(item.pan.sections[0].rows.find((row: any) => row.label === "地点").value).toBe("星阙地点");
  });

  it.each(["female", "male"])("HTTP 请求保留 %s 命主的显式性别", gender => {
    const body: any = sanitizeCalculateBody({ kind: "qizhengkin", name: "AI 对照", params: { date: "1988-05-20", time: "23:30:00", zone: "+08:00", latitude: 31.2, longitude: 121.5, gender } });
    expect(body.params.options).toMatchObject({ qizhengkinSex: gender });
  });

  it("Tauri 自动挂载通过严格契约传递女性、选项和双日界", async () => {
    const item = oracle.cases.find(row => row.options.qizhengKinCurrentYear === 2004)!;
    (window as any).__TAURI_INTERNALS__ = {};
    invoke.mockImplementation(async (_command, body) => ({ ...body, result: { ...item.pan, snapshot: item.snapshot } }));
    const result = await prepareSingleTechniqueResults({ id: "synthetic", params: item.params, settings: { qizhengkin: item.options } }, ["qizhengkin"]);
    expect(result.self.qizhengkin?.status, result.self.qizhengkin?.content).toBe("ready");
    expect(result.self.qizhengkin?.content).toBe(item.snapshot);
    const [command, body] = invoke.mock.calls[0];
    expect(command).toBe("calculate_contract_chart");
    expect(body.params).not.toHaveProperty("lat");
    expect(body.params.options).toMatchObject({ ...item.options, qizhengkinSex: "female", after23NewDay: false, lateZiHourUseNextDay: true });
  });

  it("网页自动挂载通过 HTTP 传递女性、选项和双日界", async () => {
    const item = oracle.cases.find(row => row.options.qizhengKinCurrentYear === 2004)!;
    const fetch = vi.fn(async () => new Response(JSON.stringify({ result: { ...item.pan, snapshot: item.snapshot } }), { status: 200, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetch);
    const result = await prepareSingleTechniqueResults({ id: "synthetic", params: item.params, settings: { qizhengkin: item.options } }, ["qizhengkin"]);
    expect(result.self.qizhengkin?.status, result.self.qizhengkin?.content).toBe("ready");
    expect(result.self.qizhengkin?.content).toBe(item.snapshot);
    const request = JSON.parse((fetch.mock.calls[0] as any)[1].body);
    expect(request.params).not.toHaveProperty("lat");
    expect(request.params.options).toMatchObject({ ...item.options, qizhengkinSex: "female", after23NewDay: false, lateZiHourUseNextDay: true });
  });

  it("清空自定流时时间后不再提交存档中的旧值", async () => {
    const item = oracle.cases.find(row => row.options.qizhengKinCurrentYear === 2004 && row.options.qizhengKinTransitMode === "same")!;
    const fetch = vi.fn(async () => new Response(JSON.stringify({ result: { ...item.pan, snapshot: item.snapshot } }), { status: 200, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetch);
    const source = {
      id: "synthetic", params: { ...item.params, options: { qizhengKinTransitDate: "2005-12-11", qizhengKinTransitTime: "07:45:00" } },
      settings: { qizhengkin: { ...item.options, qizhengKinTransitMode: "custom", qizhengKinTransitDate: "", qizhengKinTransitTime: "" } },
    };
    const result = await prepareSingleTechniqueResults(source, ["qizhengkin"]);
    expect(result.self.qizhengkin?.status, result.self.qizhengkin?.content).toBe("ready");
    const request = JSON.parse((fetch.mock.calls[0] as any)[1].body);
    expect(request.params.options).not.toHaveProperty("qizhengKinTransitDate");
    expect(request.params.options).not.toHaveProperty("qizhengKinTransitTime");
  });

  it.each([[7, 8], [45, 60]])("择日天数从 %s 改为 %s 后不能挂载旧结果", async (originalDays, requestedDays) => {
    const item = oracle.cases.find(row => row.options.qizhengKinElectionalDays === originalDays)!;
    const result = await prepareSingleTechniqueResults({ id: "synthetic", params: item.params, settings: { qizhengkin: { ...item.options, qizhengKinElectionalDays: requestedDays } } }, ["qizhengkin"], {
      calculate: async () => ({ result: { ...item.pan, snapshot: item.snapshot } }),
    });
    expect(result.self.qizhengkin?.status).toBe("missing");
  });

  it("儒略闰日与公元前的参考结果可通过民用历日期校验", async () => {
    const legacy = JSON.parse(gunzipSync(readFileSync(resolve(process.cwd(), "../rust/xuanyu-contract/tests/data/v312-kinastro-civil.json.gz"))).toString());
    for (const item of legacy.cases.filter((item: any) => item.request.kind === "qizhengkin")) {
      const result = await prepareSingleTechniqueResults({ id: item.id, params: item.request.params, settings: { qizhengkin: { qizhengKinCurrentYear: 2026 } } }, ["qizhengkin"], {
        calculate: async () => ({ result: item.result }),
      });
      expect(result.self.qizhengkin?.status, `${item.id}: ${result.self.qizhengkin?.content}`).toBe("ready");
      expect(result.self.qizhengkin?.content).toBe(item.result.snapshot);
    }
  });

  it("全局双日界改变时不能复用之前的结果", async () => {
    const first = oracle.cases.find(item => item.options.after23NewDay === 1 && item.options.lateZiHourUseNextDay === 1)!;
    const second = oracle.cases.find(item => item.options.after23NewDay === 0 && item.options.lateZiHourUseNextDay === 0)!;
    const source = { id: "synthetic", params: first.params, settings: { qizhengkin: { qizhengKinCurrentYear: 2026 } } };
    const cache = createTechniqueComputationCache();
    const calculate = vi.fn(async (_kind, params) => { const item = params.after23NewDay ? first : second; return { result: { ...item.pan, snapshot: item.snapshot } }; });
    const before = await prepareSingleTechniqueResults(source, ["qizhengkin"], { calculate, cache });
    expect(before.self.qizhengkin?.content).toBe(first.snapshot);
    localStorage.setItem("globalSetup", JSON.stringify({ dayBoundary: "after24", lateZiHourMode: "today" }));
    expect(pairComputationSignature(source, null, ["qizhengkin"])).not.toBe(before.signature);
    expect((await prepareSingleTechniqueResults(source, ["qizhengkin"], { calculate, cache })).self.qizhengkin?.content).toBe(second.snapshot);
    expect(calculate).toHaveBeenCalledTimes(2);
  });

  it("当前流时跨分钟时重新计算而不复用旧缓存", async () => {
    const item = oracle.cases.find(row => row.options.qizhengKinTransitMode === "now")!;
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-11-10T04:00:00Z"));
    const source = { id: "synthetic", params: item.params, settings: { qizhengkin: item.options } };
    const cache = createTechniqueComputationCache();
    const calculate = vi.fn(async () => ({ result: { ...item.pan, snapshot: item.snapshot } }));
    const before = await prepareSingleTechniqueResults(source, ["qizhengkin"], { calculate, cache });
    expect(before.self.qizhengkin?.status).toBe("ready");
    vi.advanceTimersByTime(60_000);
    expect(pairComputationSignature(source, null, ["qizhengkin"])).not.toBe(before.signature);
    expect((await prepareSingleTechniqueResults(source, ["qizhengkin"], { calculate, cache })).self.qizhengkin?.status).toBe("ready");
    expect(calculate).toHaveBeenCalledTimes(2);
  });
});

describe("铁板 AI 挂载的桌面契约路由", () => {
  const cases: any[] = tiebanOracle.cases;

  it.each(["kunji", "suanpan"])("%s 保留出生资料、性别和选项并挂载参考全文", async method => {
    const item = cases.find(row => row.kind === "tieban" && row.options.method === method && row.params.gender === "female");
    expect(item).toBeDefined();
    (window as any).__TAURI_INTERNALS__ = {};
    invoke.mockImplementation(async (command, body) => {
      if (command !== "calculate_contract_chart") throw Error("普通建盘不支持铁板");
      return { ...body, result: { ...item.pan, snapshot: item.snapshot } };
    });
    const result = await prepareSingleTechniqueResults({ id: "synthetic", params: item.params, settings: { tieban: item.options } }, ["tieban"]);
    const [command, body] = invoke.mock.calls[0];
    expect(command).toBe("calculate_contract_chart");
    expect(body.params).toMatchObject({
      date: item.params.date, time: item.params.time, zone: item.params.zone, latitude: item.params.latitude, longitude: item.params.longitude, gender: "female",
      options: { ...item.options, after23NewDay: Boolean(item.options.after23NewDay), lateZiHourUseNextDay: Boolean(item.options.lateZiHourUseNextDay), tiebanSex: "female" },
    });
    expect(body.params).not.toHaveProperty("lat");
    expect(result.self.tieban?.status, result.self.tieban?.content).toBe("ready");
    expect(result.self.tieban?.content).toBe(item.mountedSnapshot);
  });
});

describe("紫微自动挂载的 Java 兼容路径", () => {
  const base = { date: "1988-05-20", time: "23:30:00", zone: "+08:00", lat: 31.2, lon: 121.5, latitude: 31.2, longitude: 121.5, gender: 0, timeAlg: 1, after23NewDay: 1, lateZiHourUseNextDay: 1 };
  const javaResult = () => ({
    chart: { ...calcZiwei(base, { ...base, lateZi: "global", yearBoundary: "lunar_1_1", includeBazi: true }), birth: `${base.date} ${base.time}`, referenceMarker: true },
    patterns: [{ name: "参考 Java 格局", broken: false }],
  });
  const compute = (mount as any).calculateZiweiMountChart;

  it("默认盘保留 Java 安星和格局，同时传递日界选项", async () => {
    expect(typeof compute).toBe("function");
    let submitted: any;
    const output = await compute(base, undefined, async (payload: any) => { submitted = payload; return { result: javaResult() }; });
    expect(output.result.chart.referenceMarker).toBe(true);
    expect(output.result.patterns).toEqual([{ name: "参考 Java 格局", broken: false }]);
    expect(submitted.params.options).toEqual({ timeAlg: 1, after23NewDay: true, lateZiHourUseNextDay: true });
    expect(submitted.contractZiwei).toBe(true);
  });

  it("自定义传本重排使用同一日界，并替换不匹配的 Java 格局", async () => {
    const output = await compute({ ...base, lateZi: "midnight_split" }, undefined, async () => ({ result: javaResult() }));
    expect(output.result.chart.bazi.bazi.day.ganzi).toBe("乙亥");
    expect(output.result.chart.bazi.bazi.time.ganzi).toBe("戊子");
    expect(output.result.patterns.some((p: any) => p.name === "参考 Java 格局")).toBe(false);
  });

  it("非默认和自定义四化必须把完整有效表送到 Java 引擎", async () => {
    for (const settings of [{ sihuaSchool: "quanshu" }, { sihuaSchool: "custom", sihuaCustomTable: { 戊: ["贪狼", "太阴", "右弼", "巨门"] } }]) {
      let submitted: any;
      await compute({ ...base, ...settings }, undefined, async (payload: any) => { submitted = payload; return { result: javaResult() }; });
      const table = JSON.parse(submitted.params.options.sihua);
      expect(Object.keys(table)).toHaveLength(10);
      expect(table.戊).toEqual(settings.sihuaSchool === "custom" ? ["贪狼", "太阴", "右弼", "巨门"] : ["贪狼", "太阴", "右弼", "天机"]);
    }
    await expect(compute({ ...base, sihuaSchool: "custom", sihuaCustomTable: { 戊: ["巨门"] } }, undefined, async () => ({ result: javaResult() }))).rejects.toThrow(/四化/);
  });

  it("后端错误与不完整结果均明示，不能回退到另一张盘", async () => {
    await expect(compute(base, undefined, async () => { throw Error("服务离线"); })).rejects.toThrow("服务离线");
    await expect(compute(base, undefined, async () => ({ result: { chart: { houses: [] }, patterns: [] } }))).rejects.toThrow(/十二宫/);
    const incomplete = javaResult(); delete incomplete.chart.bazi;
    await expect(compute(base, undefined, async () => ({ result: incomplete }))).rejects.toThrow(/四柱/);
    const wrongBirth = javaResult(); wrongBirth.chart.birth = "2000-01-01 00:00:00";
    await expect(compute(base, undefined, async () => ({ result: wrongBirth }))).rejects.toThrow(/生辰/);
    await expect(compute({ ...base, tianmaBasis: "不存在" }, undefined, async () => ({ result: javaResult() }))).rejects.toThrow(/天马|tianmaBasis/);
  });

  it.each([
    ["原版局部四化对象", { 甲: ["廉贞", "破军", "武曲", "太阳"] }],
    ["已编码的四化文本", '{"甲":["廉贞","破军","武曲","太阳"]}'],
  ])("HTTP 与 Tauri 以同一契约发送%s", async (_label, sihua) => {
    const body = { kind: "ziwei", name: "测试", contractZiwei: true, params: { ...base, gender: "female", options: { timeAlg: 1, after23NewDay: false, lateZiHourUseNextDay: true, sihua } } };
    const expected = { ...body.params.options, sihua: '{"甲":["廉贞","破军","武曲","太阳"]}' };
    let sent: any;
    vi.stubGlobal("fetch", vi.fn(async (_url, init) => { sent = JSON.parse(init.body); return { ok: true, json: async () => ({ result: javaResult() }) }; }));
    await calculateChartNative(body);
    expect(sent.params).toMatchObject({ gender: "female", options: expected });
    window.__TAURI_INTERNALS__ = {};
    invoke.mockResolvedValue({ result: javaResult() });
    await calculateChartNative(body);
    expect(invoke.mock.calls[0][0]).toBe("calculate_contract_chart");
    expect(invoke.mock.calls[0][1].params).toMatchObject({ gender: "female", options: expected });
    expect(body.params.options.sihua).toBe(sihua);
  });
});
