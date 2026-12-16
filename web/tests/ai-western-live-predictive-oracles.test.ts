import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { gunzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../src/api";
import { preparePairTechniqueResults, prepareSingleDirectedFigureResults, prepareSingleTechniqueResults } from "../src/ai/pairComputation";
import { buildPairTechniqueContext, buildSingleTechniqueContext } from "../src/ai/pairContext";
import { purePredictiveSettingsFingerprint } from "../src/ai/purePredictiveMountSettings";
import { __resetTechniqueSnapshots } from "../src/ai/techniqueSnapshots";
import * as native from "../src/direction/astroPredictiveNativeRpc";
import pureOracle from "./fixtures/ai-pure-predictive-automatic-v3132-oracle.json";

const readGzip = (name: string): any => JSON.parse(gunzipSync(readFileSync(resolve(process.cwd(), `tests/fixtures/${name}`))).toString("utf8"));
const stdParams = { date: "1990-05-18", time: "16:30:00", zone: "+08:00", latitude: 39.9, longitude: 116.4, gender: "male", hsys: 1, zodiacal: 0 };

function useFrozenClock(frozenNow: string | number, tz?: string) {
  const prevTz = process.env.TZ;
  beforeEach(() => {
    if (tz) process.env.TZ = tz;
    vi.useFakeTimers(tz ? undefined : { toFake: ["Date"] });
    vi.setSystemTime(new Date(frozenNow));
    localStorage.clear();
    sessionStorage.clear();
  });
  afterEach(() => {
    vi.useRealTimers();
    if (tz) { if (prevTz === undefined) delete process.env.TZ; else process.env.TZ = prevTz; }
  });
}

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); localStorage.clear(); sessionStorage.clear(); __resetTechniqueSnapshots(); });

describe("四种推运图：相同合成资料的参考端与真实自动挂载全文", () => {
  const oracle = readGzip("ai-directed-figures-live-v3132-oracle.json.gz");
  useFrozenClock(oracle.frozenNow, "Asia/Shanghai");
  const input = (item: any) => ({
    ...oracle.source, result: oracle.localNatal,
    settings: { [item.key]: { targetDate: "2010-06-01", targetTime: "12:00:00", ...(item.key === "michon" ? { orb: item.opts.orb, swap: item.opts.mzSwap, equal: item.opts.mzEqual } : item.opts) } },
  });
  const checkRequest = (item: any, payload: any) => {
    expect(payload.method).toBe(item.key);
    expect(payload.params).toMatchObject({ date: "1990/01/01", time: "02:11:00", zone: "-05:00", lat: 40 + 43 / 60, lon: -73.75, hsys: 1, zodiacal: 0, targetDate: "2010/06/01", targetTime: "12:00:00", withChart: 0, ...item.opts });
  };

  it.each(oracle.cases as Array<{ key: string; opts: Record<string, number>; local: any; expected: string }>)(
    "$key $opts：实际原生回包生成参考端全文", async item => {
      const invoke = vi.spyOn(native, "invokeAstroPredictiveNative").mockResolvedValue(item.local);
      const source = input(item);
      const direct = await prepareSingleDirectedFigureResults(source, [item.key]);
      expect(direct[item.key]?.status, direct[item.key]?.content).toBe("ready");
      expect(direct[item.key]?.content).toBe(item.expected);
      checkRequest(item, invoke.mock.calls[0][1]);
      const pair = await prepareSingleTechniqueResults(source, [item.key]);
      expect(pair.self[item.key]?.status, pair.self[item.key]?.content).toBe("ready");
      expect(pair.self[item.key]?.content).toBe(item.expected);
      checkRequest(item, invoke.mock.calls[1][1]);
    },
  );

  it("无本命结果的存档先实算本命盘，再输出包含盘型、真太阳时与当前年龄的完整正文", async () => {
    const item = oracle.cases[0];
    vi.spyOn(native, "invokeAstroPredictiveNative").mockResolvedValue(item.local);
    const calculate = vi.spyOn(api, "pcOperation").mockResolvedValue({ response: { ResultCode: 0, Result: oracle.localNatal } } as any);
    const source = input(item); delete source.result;
    const result = await prepareSingleDirectedFigureResults(source, [item.key]);
    expect(calculate).toHaveBeenCalledTimes(1);
    expect(result[item.key]?.status, result[item.key]?.content).toBe("ready");
    expect(result[item.key]?.content).toBe(item.expected);
  });
});

describe("波斯周期律年长自动挂载", () => {
  const fixture = pureOracle.cases.find(item => item.key === "persiandirected" && item.name === "default")!;
  const source = { ...fixture.source, name: "测试甲", kind: "astrology", calculationId: "periodic", result: fixture.chart };
  const savePageSettings = (persianYear: string) => localStorage.setItem("horosa.direction.settings.v1", JSON.stringify({
    values: { persianRateKey: "periodic", persianDirection: "converse", persianMaxYears: 50, persianYear },
  }));
  useFrozenClock("2026-11-14T00:00:00Z");
  beforeEach(() => {
    __resetTechniqueSnapshots();
    vi.spyOn(api, "pcOperation").mockResolvedValue({ response: { ResultCode: 0, Result: structuredClone(fixture.chart) }, coreVersion: "fixture", receivedAt: "2026-11-14T00:00:00Z" } as any);
  });

  it("AI 自动挂载使用页面的周期律和年长，并在年长改变后替换正文", async () => {
    savePageSettings("hellenistic");
    const fingerprint = purePredictiveSettingsFingerprint(["persiandirected"]);
    const first = await preparePairTechniqueResults(source, null, ["persiandirected"]);
    const firstText = buildSingleTechniqueContext(source, ["persiandirected"], { computed: first }).fullText;
    expect(firstText).toContain("周期律：十星");
    expect(firstText).toContain("逆向(Converse)");
    expect(firstText).toContain("埃及 / 希腊化年（360 日）");

    savePageSettings("bijaClassic");
    expect(purePredictiveSettingsFingerprint(["persiandirected"])).not.toBe(fingerprint);
    const second = await preparePairTechniqueResults(source, null, ["persiandirected"]);
    const secondText = buildSingleTechniqueContext(source, ["persiandirected"], { computed: second }).fullText;
    expect(secondText).toContain("Bija 年 · 经典（366.2564 日）");
    expect(secondText).not.toContain("埃及 / 希腊化年（360 日）");
    expect(secondText).not.toBe(firstText);
  });

  it("双盘挂载保留各自显式的周期律年长", async () => {
    savePageSettings("hellenistic");
    const first = { ...source, id: "periodic-first", settings: { persiandirected: { rateKey: "periodic", persianYear: "bijaClassic" } } };
    const second = { ...source, id: "periodic-second", name: "测试乙", calculationId: "periodic-second", settings: { persiandirected: { rateKey: "periodic", persianYear: "sidereal" } } };
    const computed = await preparePairTechniqueResults(first, second, ["persiandirected"]);
    const context = buildPairTechniqueContext(first, second, ["persiandirected"], { computed });
    expect(context.layers.filter(layer => layer.key.startsWith("technique:")).map(layer => layer.status)).toEqual(["ready", "ready"]);
    expect(context.fullText).toContain("Bija 年 · 经典（366.2564 日）");
    expect(context.fullText).toContain("恒星年");
    expect(context.fullText).not.toContain("埃及 / 希腊化年（360 日）");
  });
});

describe("同一合成命盘的主限法自动挂载与参考正文", () => {
  const oracle = readGzip("ai-primary-live-v3132-oracle.json.gz");
  const cases = [...oracle.cases, ...readGzip("ai-primary-live-v3132-extended-oracle.json.gz").cases];
  useFrozenClock(oracle.frozenNow, "Asia/Shanghai");

  it.each(cases)("$id：已录制真实本命和原生回包生成完整参考正文", async item => {
    const calculate = vi.fn(async (kind: string, params: any) => ({ kind, params, result: oracle.localNatal }));
    const invoke = vi.spyOn(native, "invokeAstroPredictiveNative").mockResolvedValue(item.local);
    const result = await prepareSingleTechniqueResults({ id: `synthetic-primary-${item.id}`, kind: "astrology", params: stdParams, settings: { [item.key]: item.settings } }, [item.key], { calculate });
    expect(result.self[item.key]?.status, result.self[item.key]?.content).toBe("ready");
    expect(result.self[item.key]?.content).toBe(item.expected);
    expect(calculate).toHaveBeenCalledTimes(1); expect(invoke).toHaveBeenCalledTimes(1);
    const payload = invoke.mock.calls[0][1];
    expect(payload.method).toBe(item.key === "primarydirect" ? "primary_direction" : "primary_directed_chart");
    expect(payload.params).toMatchObject({ date: "1990/05/18", time: "16:30:00", zone: "+08:00", lat: 39.9, lon: 116.4, pdMethod: item.settings.pdMethod, pdProjection: item.settings.pdProjection, pdFrame: item.settings.pdFrame, pdTimeKey: item.settings.pdTimeKey });
    expect(payload.params).toMatchObject(item.key === "primarydirect" ? { pdYears: 30, pdtype: item.settings.pdtype } : { datetime: "2026-11-10 12:00:00", direction: item.settings.direction });
    for (const key of ["pdFramework", "pdTimeKeyCustom", "pdDirect", "pdConverse", "pdYearDays", "pdSolarArcRegressive", "termsVariant"]) {
      if (item.settings[key] !== undefined) expect(payload.params[key], `${item.id} ${key}`).toBe(item.settings[key]);
    }
  });
});

describe("同一真实服务案例的小限、返照和流年自动挂载", () => {
  const oracle = readGzip("ai-timed-predictive-live-v3132-oracle.json.gz");
  const keys = ["profection", "solarreturn", "lunarreturn", "givenyear"] as const;
  useFrozenClock(oracle.frozenNow, "Asia/Shanghai");

  it.each(keys)("%s：记录的本地真实盘和回包生成参考端完整正文", async key => {
    const calculate = vi.fn(async (kind: string, params: any) => ({ kind, params, result: oracle.localNatal }));
    const invoke = vi.spyOn(native, "invokeAstroPredictiveNative").mockResolvedValue(oracle.captured[key].local);
    const result = await prepareSingleTechniqueResults({
      id: `live-timed-${key}`, kind: "astrology", params: stdParams,
      settings: { [key]: { datetime: oracle.opts.datetime, asporb: oracle.opts.asporb, nodeRetrograde: oracle.opts.nodeRetrograde, ...(key === "profection" ? { profGrain: oracle.opts.profGrain, profStart: oracle.opts.profStart } : {}) } },
    }, [key], { calculate });
    expect(result.self[key]?.status, result.self[key]?.content).toBe("ready");
    expect(result.self[key]?.content).toBe(oracle.expected[key]);
    expect(invoke).toHaveBeenCalledTimes(1);
    const payload = invoke.mock.calls[0][1], ref = oracle.captured[key].params, isReturn = key === "solarreturn" || key === "lunarreturn";
    expect(payload.method).toBe(isReturn ? "solar_lunar_return" : key === "givenyear" ? "transits" : "profection");
    expect(payload.params).toMatchObject({ date: ref.date.replaceAll("-", "/"), time: ref.time, zone: ref.zone, lat: isReturn ? "39.9" : 39.9, lon: isReturn ? "116.4" : 116.4, datetime: ref.datetime, dirZone: ref.dirZone, asporb: ref.asporb, nodeRetrograde: ref.nodeRetrograde });
    if (isReturn) expect(payload.params).toMatchObject({ targetDate: "2026-11-10", targetTime: "12:00:00", returnType: key === "solarreturn" ? "solar" : "lunar", returnZone: ref.dirZone, returnLat: "39.9", returnLon: "116.4" });
    if (key === "givenyear") expect(payload.params).toMatchObject({ dirLat: ref.dirLat, dirLon: ref.dirLon });
    if (key === "profection") { expect(payload.params).not.toHaveProperty("profGrain"); expect(payload.params).not.toHaveProperty("profStart"); }
  });
});

describe("同一真实服务案例的西方推运自动挂载", () => {
  const oracle = readGzip("ai-western-timing-live-v3132-oracle.json.gz");
  useFrozenClock(oracle.frozenNow, "Asia/Shanghai");

  it.each(["prog", "vedicprog", "solararc", "planetaryarc"] as const)("%s：本地真实盘、真实推运回包与参考端完整正文一致", async key => {
    const { opts, captured, localNatal } = oracle;
    const chart = {
      id: "live-western-timing-case", kind: "astrology", params: stdParams,
      settings: { [key]: key === "prog" || key === "vedicprog"
        ? { targetDate: opts.targetDate, targetTime: opts.targetTime, minorVariant: opts.minorVariant }
        : key === "solararc" ? { datetime: opts.datetime, asporb: opts.asporb, nodeRetrograde: opts.nodeRetrograde }
          : { targetDatetime: opts.datetime, asporb: opts.asporb, nodeRetrograde: opts.nodeRetrograde, arcSource: opts.arcSource } },
    };
    const calculate = vi.fn(async (kind: string, params: any) => ({ kind, params, result: localNatal }));
    const invoke = vi.spyOn(native, "invokeAstroPredictiveNative").mockResolvedValue(captured[key].local);
    const result = await prepareSingleTechniqueResults(chart, [key], { calculate });
    expect(result.self[key]?.status, result.self[key]?.content).toBe("ready");
    expect(result.self[key]?.content).toBe(oracle.expected[key]);
    const request = invoke.mock.calls[0]?.[1];
    expect(request?.method).toBe(key === "prog" || key === "vedicprog" ? "progressions" : key === "solararc" ? "solar_arc" : "planetary_arc");
    expect(request?.params).toMatchObject(key === "prog" || key === "vedicprog"
      ? { targetDate: opts.targetDate, targetTime: opts.targetTime, minorVariant: opts.minorVariant, zodiacal: key === "vedicprog" ? 1 : 0 }
      : { datetime: opts.datetime, asporb: opts.asporb, nodeRetrograde: opts.nodeRetrograde, ...(key === "planetaryarc" ? { arcSource: opts.arcSource } : {}) });
    expect(invoke).toHaveBeenCalledTimes(1);
  });
});
