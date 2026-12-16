import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { gunzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTechniqueComputationCache, prepareSingleTechniqueResults } from "../src/ai/pairComputation";
import { clearBabylonSkyCache } from "../src/platform/babylon/babylonSkyStore";
import * as bridge from "../src/platform/tauriBridge";
import * as native from "../src/direction/astroPredictiveNativeRpc";
import { __resetClassicalGlobalsCacheForTest, setClassicalChartGlobal } from "../src/renderers/astroClassical/classicalChartGlobals.js";
import { referenceGermanyMountSnapshot } from "./helpers/referenceGermanyMountSnapshot";
import { v315EphemerisExpected } from "./support/westernSnapshotReference";
import germanyDelta from "./fixtures/ai-india-germany-v315-snapshot-delta.json";
import planetaryAgesOracle from "./fixtures/ai-planetary-ages-automatic-v3132-oracle.json";
import pcFixture from "../../pc-contract/fixtures/complete-natal.json";

const readGzip = (name: string): any => JSON.parse(gunzipSync(readFileSync(resolve(process.cwd(), `tests/fixtures/${name}`))).toString("utf8"));
const stdParams = { date: "1990-05-18", time: "16:30:00", zone: "+08:00", latitude: 39.9, longitude: 116.4, gender: "male", hsys: 1, zodiacal: 0 };
const withNatal = (result: any) => vi.fn(async (kind: string, params: unknown) => ({ kind, params, result }));

function useShanghaiFrozenClock(frozenNow: string | number) {
  const originalTz = process.env.TZ;
  beforeEach(() => { process.env.TZ = "Asia/Shanghai"; vi.useFakeTimers(); vi.setSystemTime(new Date(frozenNow)); localStorage.clear(); });
  afterEach(() => { vi.useRealTimers(); if (originalTz === undefined) delete process.env.TZ; else process.env.TZ = originalTz; });
}

afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); localStorage.clear(); __resetClassicalGlobalsCacheForTest(); });

describe("同一合成命盘的巴比伦自动挂载与参考正文", () => {
  const oracle = readGzip("ai-babylon-live-v3132-oracle.json.gz");
  const SKY_DEPENDENCY = {
    paths: ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"].map(id => ({ id, decl: 0, path: "Anu", margin: 17 })),
    ziqpu: null, goalYear: null, phenomena: null,
  };
  beforeEach(() => { clearBabylonSkyCache(); });

  it.each(oracle.cases as Array<{ id: string; settings: any; localNatal: any; localRequests: any[]; expected: string }>)(
    "$id：真实回包生成完整参考正文", async item => {
      const calculate = withNatal(item.localNatal);
      const invoke = vi.spyOn(bridge, "invokeUniversalBackendRpc").mockImplementation(async (endpoint, input: any) => {
        if (endpoint === "astroextra/babylontables") return { ResultCode: 0, Result: structuredClone(SKY_DEPENDENCY) } as any;
        expect(endpoint).toBe("astroextra/ephemeris");
        const match = item.localRequests.find((row: any) => row.input.date === input.date && row.input.endDate === input.endDate);
        if (!match) throw Error(`unexpected Babylon ephemeris date: ${input.date}`);
        return { ResultCode: 0, Result: structuredClone(match.result) } as any;
      });
      const result = await prepareSingleTechniqueResults(
        { id: `synthetic-babylon-${item.id}`, kind: "astrology", params: stdParams, settings: { babylon: item.settings } },
        ["babylon"], { calculate },
      );
      expect(result.self.babylon?.status, result.self.babylon?.content).toBe("ready");
      expect(result.self.babylon?.content.split("\n[天象实算]")[0]).toBe(item.expected);
      expect(result.self.babylon?.content).toContain("[天象实算]");
      expect(calculate.mock.calls[0][1]).toMatchObject({ zodiacal: 1, siderealAyanamsa: "aldebaran_15tau" });
      expect(invoke.mock.calls.filter(([endpoint]) => endpoint === "astroextra/ephemeris")).toHaveLength(3);
      expect(invoke.mock.calls.filter(([endpoint]) => endpoint === "astroextra/babylontables")).toHaveLength(1);
    },
  );
});

describe("量化盘历史计算录制与当前参考正文", () => {
  const frozen = readFileSync(resolve(process.cwd(), "tests/fixtures/ai-germany-live-v3132-oracle.json.gz"));
  const oracle = JSON.parse(gunzipSync(frozen).toString("utf8"));

  it("将当前参考正文修订绑定到原始本命与中点录制", () => {
    expect(germanyDelta.version).toBe("v3.15.0");
    expect(createHash("sha256").update(frozen).digest("hex")).toBe(germanyDelta.frozenInput["web/tests/fixtures/ai-germany-live-v3132-oracle.json.gz"]);
  });

  it.each(oracle.cases as Array<{ id: string; settings: any; requests: any[]; expected: string }>)(
    "$id：录制本命和中点回包生成完整参考正文", async item => {
      const calculate = vi.spyOn(bridge, "calculateChartNative").mockImplementation(async (payload: any) => {
        const row = item.requests.find((request: any) => request.operation === (payload.fullGermany ? "astro.germany" : "astro.chart"));
        expect(row).toBeDefined();
        return { kind: payload.kind, params: payload.params, result: structuredClone(row.result) } as any;
      });
      const { date, time, zone, lat, lon, hsys, zodiacal } = item.requests.find((r: any) => r.operation === "astro.chart").params;
      const result = await prepareSingleTechniqueResults(
        { id: `synthetic-germany-${item.id}`, kind: "astrology", params: { date, time, zone, lat, lon, gender: "male", hsys, zodiacal }, settings: { germany: item.settings } },
        ["germany"],
      );
      expect(result.self.germany?.status, result.self.germany?.content).toBe("ready");
      expect(result.self.germany?.content).toBe(referenceGermanyMountSnapshot(item.id, item.expected, "germanyLive"));
      expect(calculate).toHaveBeenCalledTimes(2);
    },
  );
});

describe("同一真实服务案例的法达、行星年龄、星历和回归轴", () => {
  const oracle = readGzip("ai-natal-timelords-live-v3132-oracle.json.gz");
  const keys = ["firdaria", "planetaryages", "ephemeris", "returntimeline"] as const;
  const source = { id: "live-natal-timelords", kind: "astrology", params: stdParams };
  useShanghaiFrozenClock(oracle.frozenNow);
  beforeEach(() => { setClassicalChartGlobal("eclipseTimeMode", "max"); });

  it.each(keys)("%s：本地真实盘及回包生成参考端完整正文", async key => {
    const calculate = withNatal(oracle.localNatal);
    const invoke = vi.spyOn(native, "invokeAstroPredictiveNative").mockResolvedValue(oracle.captured.returntimeline.local);
    const universal = vi.spyOn(bridge, "invokeUniversalBackendRpc").mockResolvedValue({ ResultCode: 0, Result: oracle.captured.ephemeris.local });
    const result = await prepareSingleTechniqueResults(source, [key], { calculate });
    expect(result.self[key]?.status, result.self[key]?.content).toBe("ready");
    expect(result.self[key]?.content).toBe(key === "ephemeris" ? v315EphemerisExpected(oracle.expected[key]) : oracle.expected[key]);
    expect(calculate).toHaveBeenCalledTimes(1);
    if (key === "ephemeris" || key === "returntimeline") {
      const ref = oracle.capturedPlain[key].params;
      const params = (key === "ephemeris"
        ? (expect(universal).toHaveBeenCalledTimes(1), expect(universal.mock.calls[0][0]).toBe("astroextra/ephemeris"), universal.mock.calls[0][1])
        : (expect(invoke).toHaveBeenCalledTimes(1), expect(invoke.mock.calls[0][1].method).toBe("returns"), invoke.mock.calls[0][1].params)) as Record<string, unknown>;
      expect(params).toMatchObject({ date: ref.date.replaceAll("-", "/"), time: ref.time, zone: ref.zone, lat: Number(ref.lat), lon: Number(ref.lon), hsys: ref.hsys, zodiacal: 0 });
      expect(Number(params.ad ?? 1)).toBe(ref.ad);
      expect(params.siderealAyanamsa ?? "").toBe(ref.siderealAyanamsa);
      expect(Boolean(params.tradition ?? false)).toBe(ref.tradition);
      expect(Boolean(params.predictive ?? false)).toBe(ref.predictive);
      expect(params).toMatchObject(key === "ephemeris" ? { startDate: ref.startDate, endDate: ref.endDate, includeTransits: ref.includeTransits } : { startYear: ref.startYear, count: ref.count });
    } else {
      expect(invoke).not.toHaveBeenCalled(); expect(universal).not.toHaveBeenCalled();
    }
  });

  it.each(keys)("%s：另一生辰的本命回包不能进入本盘 AI 上下文", async key => {
    const wrongNatal = structuredClone(oracle.plainNatal);
    wrongNatal.params.birth = "1991-05-18 16:30:00";
    const invoke = vi.spyOn(native, "invokeAstroPredictiveNative");
    const universal = vi.spyOn(bridge, "invokeUniversalBackendRpc");
    const result = await prepareSingleTechniqueResults(source, [key], { calculate: withNatal(wrongNatal) });
    expect(result.self[key]?.status).toBe("missing");
    expect(result.self[key]?.content).toContain("本命盘来源时间、时区或地点与当前命盘不一致");
    expect(invoke).not.toHaveBeenCalled(); expect(universal).not.toHaveBeenCalled();
  });
});

describe("同一真实本命盘的年龄推进点及界推运", () => {
  const oracle = readGzip("ai-natal-timing-live-v3132-oracle.json.gz");
  const source = { id: "natal-timing-live", kind: "astrology", params: stdParams };
  useShanghaiFrozenClock(oracle.frozenNow);

  it.each(oracle.samples as Array<{ key: string; name: string; opts: any; result: any; expected: string; params: any }>)(
    "$key/$name：参考结果用于挂载时全文一致", async sample => {
      const subject = { ...source, settings: { [sample.key]: sample.opts } };
      const calculate = vi.fn(async (kind: string, params: any) => ({ kind, params, result: structuredClone(oracle.localNatal) }));
      const invoke = vi.spyOn(native, "invokeAstroPredictiveNative").mockResolvedValue(structuredClone(sample.key === "agepoint" ? sample.result.agepoint : sample.result));
      const mounted = await prepareSingleTechniqueResults(subject, [sample.key], { calculate });
      expect(mounted.self[sample.key]?.status, mounted.self[sample.key]?.content).toBe("ready");
      expect(mounted.self[sample.key]?.content).toBe(sample.expected);
      expect(calculate).toHaveBeenCalledTimes(1); expect(invoke).toHaveBeenCalledTimes(1);
      expect(invoke.mock.calls[0][1].method).toBe(sample.key === "agepoint" ? "agepoint" : "term_distributions");
      const params = invoke.mock.calls[0][1].params, ref = sample.params;
      expect(params).toMatchObject({ date: ref.date.replaceAll("-", "/"), time: ref.time, zone: ref.zone, lat: Number(ref.lat), lon: Number(ref.lon), hsys: ref.hsys, zodiacal: 0 });
      expect(Number(params.ad ?? 1)).toBe(ref.ad);
      expect(params.siderealAyanamsa ?? "").toBe(ref.siderealAyanamsa);
      expect(Boolean(params.tradition ?? false)).toBe(ref.tradition);
      expect(Boolean(params.predictive ?? false)).toBe(ref.predictive);
      expect(params).toMatchObject({ ...(sample.key === "agepoint" ? { apMethod: "koch", apEvents: "full", apYear: "tropical", apMaxAge: 72 } : { distReleaser: "Asc", distMethod: "classical", distYear: "tropical", distYears: 100 }), ...sample.opts });
      const asc = oracle.localNatal.chart.objects.find((point: any) => point.id === "Asc").lon;
      expect(params).toMatchObject(sample.key === "agepoint" ? { natalAsc: asc, natalObjects: oracle.localNatal.chart.objects } : { asc, objects: oracle.localNatal.chart.objects, termsVariant: 0 });
    },
  );

  it.each(["agepoint", "distributions"])("%s：错盘回包不能触发后续计算", async key => {
    const wrong = structuredClone(oracle.localNatal);
    wrong.params.birth = "1991-05-18 16:30:00";
    const invoke = vi.spyOn(native, "invokeAstroPredictiveNative");
    const mounted = await prepareSingleTechniqueResults(source, [key], { calculate: withNatal(wrong) });
    expect(mounted.self[key]?.status).toBe("missing");
    expect(mounted.self[key]?.content).toContain("本命盘来源时间、时区或地点与当前命盘不一致");
    expect(invoke).not.toHaveBeenCalled();
  });
});

describe("行星年龄自动挂载与星阙原版完整正文", () => {
  function completeSyntheticChart(record: any) {
    const result = structuredClone(record);
    result.chart.geo = { lat: result.params.lat, lon: result.params.lon };
    result.chart.objects.push({ id: "Asc", lon: 0 }, { id: "MC", lon: 90 });
    result.chart.houses = Array.from({ length: 12 }, (_, index) => ({ id: `House${index + 1}`, lon: index * 30 }));
    return result;
  }

  it.each(planetaryAgesOracle.cases)("$id：本命、年龄界限、当前时点与四档年表", async ({ source, chart, frozenLocal, expected }) => {
    vi.useFakeTimers();
    const [year, month, day, hour, minute, second] = frozenLocal.split(/[- :]/).map(Number);
    const now = new Date(year, month - 1, day, hour, minute, second);
    vi.setSystemTime(now);
    const age = (now.getTime() - Date.parse(`${source.params.date}T${source.params.time}${source.params.zone}`)) / (365.2425 * 24 * 3600 * 1000);
    const calculate = vi.fn(async () => ({ params: source.params, result: completeSyntheticChart(chart) }));
    const mounted = await prepareSingleTechniqueResults(source, ["planetaryages"], { calculate });
    expect(calculate).toHaveBeenCalledTimes(1);
    expect(mounted.self.planetaryages?.status).toBe("ready");
    expect(mounted.self.planetaryages?.content).toBe(expected.replace(/^盘主当前年龄：.*$/m, `盘主当前年龄：${Math.round(age * 100) / 100} 岁`));
  });

  it("跨分钟再次挂载时刷新当前时点", async () => {
    vi.useFakeTimers();
    const { source, chart } = planetaryAgesOracle.cases[0];
    const calculate = vi.fn(async () => ({ params: source.params, result: completeSyntheticChart(chart) }));
    const cache = createTechniqueComputationCache();
    vi.setSystemTime(new Date(2026, 3, 1, 12, 0));
    expect((await prepareSingleTechniqueResults(source, ["planetaryages"], { calculate, cache })).self.planetaryages?.content).toContain("导出时刻：2026-04-01 12:00");
    vi.setSystemTime(new Date(2026, 3, 1, 12, 1));
    expect((await prepareSingleTechniqueResults(source, ["planetaryages"], { calculate, cache })).self.planetaryages?.content).toContain("导出时刻：2026-04-01 12:01");
  });

  it("缓存不能跨过生日沿用旧的主管星", async () => {
    vi.useFakeTimers();
    const { source, chart } = planetaryAgesOracle.cases.find(item => item.id === "at-forty-one")!;
    const calculate = vi.fn(async () => ({ params: source.params, result: completeSyntheticChart(chart) }));
    const cache = createTechniqueComputationCache();
    vi.setSystemTime(new Date(2026, 5, 15, 11, 59));
    expect((await prepareSingleTechniqueResults(source, ["planetaryages"], { calculate, cache })).self.planetaryages?.content).toContain("当前主政：日（22-41岁）");
    vi.setSystemTime(new Date(2026, 5, 15, 12, 0));
    expect((await prepareSingleTechniqueResults(source, ["planetaryages"], { calculate, cache })).self.planetaryages?.content).toContain("当前主政：火（41-56岁）");
  });

  it.each(["keypoints", "balbillus", "triplicityrulers", "yearsystem129", "decennials", "lunationphase", "persiandirected"])(
    "%s 的导出时刻跨分钟刷新", async key => {
      vi.useFakeTimers();
      const source = { id: "clock-probe", params: { date: "2000-01-01", time: "12:34:56", zone: "+08:00", latitude: 26 + 4 / 60, longitude: 119 + 19 / 60 } };
      const calculate = vi.fn(async () => ({ params: source.params, result: structuredClone(pcFixture.result.primary.response.Result) }));
      const cache = createTechniqueComputationCache();
      vi.setSystemTime(new Date(2026, 3, 1, 12, 0));
      const first = await prepareSingleTechniqueResults(source, [key], { calculate, cache });
      expect(first.self[key]?.status).toBe("ready");
      expect(first.self[key]?.content).toContain("导出时刻：2026-04-01 12:00");
      vi.setSystemTime(new Date(2026, 3, 1, 12, 1));
      expect((await prepareSingleTechniqueResults(source, [key], { calculate, cache })).self[key]?.content).toContain("导出时刻：2026-04-01 12:01");
    },
  );
});

describe("五种本命星运与同例参考端真实盘", () => {
  const oracle = readGzip("ai-pure-predictive-live-v3132-oracle.json.gz");
  useShanghaiFrozenClock(oracle.frozenNow);

  it.each(oracle.cases as Array<{ key: string; opts: any; expected: string }>)("$key：本机实算盘回放的挂载全文与参考端一致", async ({ key, opts, expected }) => {
    const calculate = withNatal(oracle.localNatal);
    const result = await prepareSingleTechniqueResults({ ...oracle.source, settings: { [key]: opts } }, [key], { calculate });
    expect(calculate).toHaveBeenCalledTimes(1);
    expect(result.self[key]?.status, result.self[key]?.content).toBe("ready");
    expect(result.self[key]?.content).toBe(expected);
  });
});
