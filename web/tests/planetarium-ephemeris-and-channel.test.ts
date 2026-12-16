import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import bsc5Rows from "../public/data/planetarium/bsc5-horosa.json";

const bridgeState = vi.hoisted(() => ({
  tauri: true,
  calculateChartNative: vi.fn(),
  invokeUniversalBackendRpc: vi.fn(),
  invokeRustBackend: vi.fn(),
}));

vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: () => bridgeState.tauri,
  calculateChartNative: (...args: any[]) => bridgeState.calculateChartNative(...args),
  invokeUniversalBackendRpc: (...args: any[]) => bridgeState.invokeUniversalBackendRpc(...args),
  invokeRustBackend: (...args: any[]) => bridgeState.invokeRustBackend(...args),
}));

import { fetchPlanetariumState } from "../src/planetarium/planetariumService";
import { tauriPlanetariumRpc } from "../src/platform/planetarium/planetariumState";
import { DateTime } from "../src/planetarium/dateTime";
import { buildRequestParams } from "../src/planetarium/planetariumParams";

const oracle: any = JSON.parse(readFileSync(path.resolve(process.cwd(), "tests/fixtures/planetarium-original-source-oracle.json"), "utf8"));
const SAMPLE = oracle.meta.backendContract.sample as any;
const JD = Number(SAMPLE.observer.jd);

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("天文馆 · 真实星历接线", () => {
  const rpcMock = { chart3d: vi.fn(), natalChart: vi.fn(), derivedChart: vi.fn(), planetarium: vi.fn() };
  const params = { date: "2026-10-17", time: "20:00:00", zone: "+08:00", lat: 31.23, lon: 121.47 } as any;

  beforeEach(() => {
    bridgeState.tauri = true;
    rpcMock.chart3d.mockReset(); rpcMock.natalChart.mockReset(); rpcMock.derivedChart.mockReset(); rpcMock.planetarium.mockReset();
    bridgeState.calculateChartNative.mockImplementation(async (payload: any) => {
      if (payload && payload.kind === "astrology") return { result: await rpcMock.natalChart(payload.params) };
      throw new Error(`unexpected calculateChartNative kind ${payload && payload.kind}`);
    });
    bridgeState.invokeUniversalBackendRpc.mockImplementation(async (endpoint: string, payload: any, options?: { signal?: AbortSignal }) => {
      if (endpoint === "chart3d") return { ResultCode: 0, Result: await rpcMock.chart3d(payload), completeModuleAvailable: false };
      if (endpoint === "astro_predictive_native") return { ResultCode: 0, Result: await rpcMock.derivedChart(endpoint, payload) };
      if (endpoint === "planetarium/state") return rpcMock.planetarium(payload, options);
      throw new Error(`unexpected invokeUniversalBackendRpc ${endpoint}`);
    });
    bridgeState.invokeRustBackend.mockImplementation(async (cmd: string, args: any) => {
      if (cmd === "astro_predictive_native") return await rpcMock.derivedChart(cmd, args);
      throw new Error(`unexpected invokeRustBackend ${cmd}`);
    });
  });

  it("取得真实 JD 后，宫头等待期间就请求二十八宿距星", async () => {
    rpcMock.chart3d.mockResolvedValueOnce({ jd: 2461331, bodies: [] });
    rpcMock.derivedChart.mockClear().mockResolvedValueOnce({});
    let finishHouses!: (value: unknown) => void;
    rpcMock.natalChart.mockReturnValueOnce(new Promise((resolve) => { finishHouses = resolve; }));
    const result = fetchPlanetariumState(params);
    try { await vi.waitFor(() => expect(rpcMock.derivedChart).toHaveBeenCalledTimes(1), { timeout: 500 }); }
    finally { finishHouses({}); await result; }
  });

  it("chart3d 返回真实天体时，bodies 用真值且不再带 approximate 标记", async () => {
    rpcMock.chart3d.mockResolvedValue({
      jd: 2461331.0,
      bodies: [{ id: "Sun", lon: 204.5, lat: 0, dist: 0.997 }, { id: "Moon", lon: 318.2, lat: 4.1, dist: 0.0026 }, { id: "Jupiter", lon: 95.4, lat: 1.2, dist: 5.2 }],
    });
    rpcMock.natalChart.mockResolvedValue({ chart: { houses: Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: i * 30 })) } });
    rpcMock.derivedChart.mockResolvedValue({ chart: { chart: { fixedStarSu28: Array.from({ length: 28 }, (_, i) => ({ id: `su${i}`, lon: i * 12.8, ra: i * 12.8, decl: 0 })) } } });
    const state: any = await fetchPlanetariumState(params);
    const ids = state.bodies.map((b: any) => b.id);
    expect(ids).toContain("Sun"); expect(ids).toContain("Jupiter"); expect(ids).not.toContain("Mercury");
    expect(state.bodies.every((b: any) => b.approximate !== true)).toBe(true);
    expect(state.meta.ephemerisSource).toMatch(/chart3d|swiss/i);
    const jup = state.bodies.find((b: any) => b.id === "Jupiter");
    expect(jup.lon).toBeCloseTo(95.4, 6);
    expect(Number.isFinite(jup.ra)).toBe(true); expect(Number.isFinite(jup.decl)).toBe(true);
  });

  it("chart3d 不可用：bodies 为空并显式说明，不再产近似行星", async () => {
    rpcMock.chart3d.mockRejectedValue(new Error("chart3d 服务未就绪"));
    rpcMock.natalChart.mockRejectedValue(new Error("no")); rpcMock.derivedChart.mockRejectedValue(new Error("no"));
    const state: any = await fetchPlanetariumState(params);
    expect(state.bodies).toEqual([]);
    expect(state.meta.ephemerisNotice).toMatch(/真实星历不可用|暂缺数据/);
    expect(state.meta.ephemerisSource).not.toMatch(/approximation/);
    expect(state.meta.starCatalogSource).toContain("bsc5");
  });

  it("合并原版升落和轨迹，播放轻请求只补新观测日的升落", async () => {
    rpcMock.chart3d.mockResolvedValue({ jd: 2461331, bodies: [{ id: "Sun", lon: 204.5, lat: 0, dist: 0.997 }] });
    const events = { riseSet: { Sun: { rise: null, transit: { time: "11:46:00", jd: 2461331, hour: 11.7667, iso: "2026-10-17 11:46:00" }, set: null } }, fields: ["rise", "transit", "set"], timeIsLocal: true };
    const trails = [{ id: "Sun", name: "太阳", points: [{ offsetDays: 0, ra: 207, decl: -9, lon: 204.5, lonspeed: 0.9, retrograde: false }] }];
    const trailMeta = { frame: "equatorial-of-date", coords: ["ra", "decl"], centerJd: 2461331 };
    rpcMock.planetarium.mockResolvedValueOnce({ ResultCode: 0, Result: { events, trails, trailMeta, bodies: [] } });
    const flags = { includeRiseSet: 1, includeTrails: 1 };
    const state = await fetchPlanetariumState({ ...params, ...flags });
    expect(state).toMatchObject({ events, trails, trailMeta, bodies: [expect.objectContaining({ id: "Sun", lon: 204.5 })] });
    expect(rpcMock.planetarium).toHaveBeenCalledExactlyOnceWith({ ...params, ...flags, starLimit: 0, includeOverlays: false, includeTraditions: false }, { signal: undefined });
    const light = { ...params, ...flags, time: "21:00:00", starLimit: 0, includeOverlays: false, includeTraditions: false };
    const sameDay = await fetchPlanetariumState(light);
    expect(sameDay.events).toEqual(events); expect(sameDay.trails).toBeUndefined(); expect(rpcMock.planetarium).toHaveBeenCalledTimes(1);
    const nextDay = { ...light, date: "2026-10-18" };
    rpcMock.planetarium.mockRejectedValueOnce(new Error("暂不可用"));
    const failed = await fetchPlanetariumState(nextDay);
    expect(failed.events).toBeUndefined(); expect(failed.bodies[0].id).toBe("Sun");
    const nextEvents = { ...events, riseSet: { Sun: { rise: null, transit: null, set: null } } };
    rpcMock.planetarium.mockResolvedValueOnce({ ResultCode: 0, Result: { events: nextEvents } });
    const retried = await fetchPlanetariumState(nextDay);
    expect(retried.events).toEqual(nextEvents); expect(retried.trails).toBeUndefined();
    const { includeTrails: _trails, ...riseOnly } = nextDay;
    expect(rpcMock.planetarium).toHaveBeenLastCalledWith(riseOnly, { signal: undefined });
    expect(rpcMock.planetarium).toHaveBeenCalledTimes(3);
  });

  it("保持公元前入参并独立处理同日请求的取消", async () => {
    const values = { ...params, date: "0044/03/20", ad: -1, includeRiseSet: 1 };
    const events = { riseSet: { Sun: { rise: null, transit: null, set: null } }, fields: ["rise", "transit", "set"], timeIsLocal: true };
    const controller = new AbortController();
    let finish!: (value: unknown) => void;
    rpcMock.planetarium.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    const first = fetchPlanetariumState(values, { signal: controller.signal });
    controller.abort();
    rpcMock.planetarium.mockResolvedValueOnce({ ResultCode: 0, Result: { events } });
    const second = fetchPlanetariumState(values);
    finish({ ResultCode: 0, Result: { events: { ...events, note: "取消请求返回的旧数据" } } });
    expect((await first).events).toBeUndefined();
    expect((await second).events).toEqual(events);
    expect(rpcMock.planetarium).toHaveBeenNthCalledWith(1, { ...values, starLimit: 0, includeOverlays: false, includeTraditions: false }, { signal: controller.signal });
    expect((await fetchPlanetariumState({ ...values, date: "0044-03-20", time: "10:20:00" })).events).toEqual(events);
    expect(rpcMock.planetarium).toHaveBeenCalledTimes(2);
  });
});

describe("天文馆场景 · 七图层真实数据", () => {
  const CHART3D_IDS = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"];
  const VALUES = { date: "2026-10-17", time: "12:00:00", zone: "+08:00", lat: 39.9, lon: 116.4 } as any;
  const sceneMock = { chart3d: vi.fn(), natal: vi.fn(), derived: vi.fn() };

  beforeEach(() => {
    bridgeState.tauri = true;
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(bsc5Rows as unknown[])));
    sceneMock.chart3d.mockReset().mockResolvedValue({
      jd: JD, source: "swiss-ephemeris",
      bodies: SAMPLE.bodies.filter((body: any) => CHART3D_IDS.includes(body.id)).map((body: any) => ({ id: body.id, lon: body.lon, lat: body.lat, dist: body.dist })),
    });
    sceneMock.natal.mockReset().mockResolvedValue({ chart: { houses: SAMPLE.overlays.houses.map((h: any) => ({ id: h.id, name: h.name, lon: h.lon })) } });
    sceneMock.derived.mockReset().mockResolvedValue({ chart: { chart: { fixedStarSu28: SAMPLE.traditions.su28 } } });
    bridgeState.invokeUniversalBackendRpc.mockImplementation(async (endpoint: string, payload: any) => {
      if (endpoint === "chart3d") return { ResultCode: 0, Result: await sceneMock.chart3d(payload), completeModuleAvailable: false };
      throw new Error(`unexpected endpoint ${endpoint}`);
    });
    bridgeState.calculateChartNative.mockImplementation(async (payload: any) => ({
      kind: payload.kind, name: payload.name, params: payload.params, coreVersion: "xuanyu-rust-core-0.3", result: await sceneMock.natal(payload),
    }));
    bridgeState.invokeRustBackend.mockImplementation(async (cmd: string, args: any) => {
      if (cmd === "astro_predictive_native") return await sceneMock.derived(args);
      throw new Error(`unexpected cmd ${cmd}`);
    });
  });

  it("行星/月亮取 Rust chart3d 真实星历，参数与原版口径一致", async () => {
    const state: any = await fetchPlanetariumState(VALUES);
    expect(sceneMock.chart3d).toHaveBeenCalledTimes(1);
    const payload = sceneMock.chart3d.mock.calls[0][0];
    expect(payload.date).toBe("2026-10-17"); expect(payload.time).toBe("12:00:00"); expect(payload.zone).toBe("+08:00");
    expect(payload.options && payload.options.center).toBe("geo");
    const sun = state.bodies.find((b: any) => b.id === "Sun");
    expect(sun).toBeTruthy(); expect(sun.lon).toBeCloseTo(SAMPLE.bodies.find((b: any) => b.id === "Sun").lon, 9);
    expect(Number.isFinite(sun.ra)).toBe(true); expect(Number.isFinite(sun.altitudeAppa)).toBe(true);
    expect(state.bodies.every((b: any) => b.approximate !== true)).toBe(true);
    expect(state.meta.ephemerisSource).toMatch(/chart3d|swiss/i);
  });

  it("宫位 = Rust 命盘真实宫头（12 宫 + 地平坐标），几何叠加层为原版常量", async () => {
    const state: any = await fetchPlanetariumState(VALUES);
    expect(sceneMock.natal).toHaveBeenCalledTimes(1);
    const natalArgs = sceneMock.natal.mock.calls[0][0];
    expect(natalArgs.kind).toBe("astrology"); expect(natalArgs.params.date).toBe("2026-10-17"); expect(natalArgs.params.time).toBe("12:00:00");
    expect(Number(natalArgs.params.latitude)).toBeCloseTo(39.9, 6); expect(Number(natalArgs.params.longitude)).toBeCloseTo(116.4, 6);
    expect(state.overlays.houses).toHaveLength(12);
    const h1 = state.overlays.houses[0];
    expect(h1.lon).toBeCloseTo(SAMPLE.overlays.houses[0].lon, 9);
    expect(Number.isFinite(h1.altitudeAppa)).toBe(true); expect(Number.isFinite(h1.azimuth)).toBe(true);
    expect(state.overlays.horizon.points).toHaveLength(73); expect(state.overlays.meridian.points).toHaveLength(35);
    expect(state.overlays.equator.points).toHaveLength(73); expect(state.overlays.ecliptic.points).toHaveLength(181);
    expect(state.overlays.zodiac).toHaveLength(12); expect(state.overlays.zodiac[0].points.length).toBeGreaterThan(0);
    expect(state.observer.jd).toBeCloseTo(JD, 6); expect(Number(state.observer.lat)).toBeCloseTo(39.9, 6); expect(Number(state.observer.lon)).toBeCloseTo(116.4, 6);
  });

  it("二十八宿 = Rust 派生盘 fixedStarSu28 真实距星；不再有硬编码距星表", async () => {
    const state: any = await fetchPlanetariumState(VALUES);
    expect(sceneMock.derived).toHaveBeenCalledTimes(1);
    expect(sceneMock.derived.mock.calls[0][0].method).toBe("harmonic"); expect(Number(sceneMock.derived.mock.calls[0][0].params.harmonic)).toBe(1);
    expect(state.traditions.su28).toHaveLength(28);
    const first = state.traditions.su28[0];
    expect(first.ra).toBeCloseTo(SAMPLE.traditions.su28[0].ra, 9); expect(first.decl).toBeCloseTo(SAMPLE.traditions.su28[0].decl, 9);
    expect(Number.isFinite(first.altitudeAppa)).toBe(true);
    expect(state.traditions.su28.map((s: any) => String(s.id).toLowerCase())).not.toContain("jiao");
    expect(state.traditions.su28.every((s: any) => Number.isFinite(Number(s.ra)))).toBe(true);
  });

  it("北斗（原版 getBeiDou，Rust 无生产者）显式未取数，不造点", async () => {
    const state: any = await fetchPlanetariumState(VALUES);
    expect(state.traditions.beidou).toEqual([]); expect(state.sources.beidou.ok).toBe(false);
    expect(String(state.sources.beidou.error)).toMatch(/北斗/);
    expect(state.meta.ephemerisNotice).toMatch(/北斗/); expect(state.meta.ephemerisNotice).toMatch(/暂缺数据/);
  });

  it("客户端随包资料（BSC5 星表 / 星座线 / 三垣 / 星官）仍随场景下发", async () => {
    const state: any = await fetchPlanetariumState(VALUES);
    expect(state.stars.catalog).toHaveLength(8404); expect(state.meta.starCatalogSource).toBe("astropy/bsc5-horosa.json");
    expect(state.meta.renderedCatalogCount).toBe(8404); expect(state.traditions.sanyuan).toBeTruthy();
    expect(state.traditions.chineseAsterisms).toBeTruthy(); expect(state.constellations.lines).toBeTruthy(); expect(state.constellations.bounds).toBeTruthy();
  });

  it("chart3d 缺端点：全盘 fail-closed（无天体、无几何、无距星、显式未取数）", async () => {
    sceneMock.chart3d.mockRejectedValue(new Error("chart3d 服务未就绪"));
    const state: any = await fetchPlanetariumState(VALUES);
    expect(state.bodies).toEqual([]); expect(state.overlays.houses).toEqual([]); expect(state.overlays.ecliptic.points).toEqual([]);
    expect(state.overlays.zodiac).toEqual([]); expect(state.traditions.su28).toEqual([]); expect(state.sources.bodies.ok).toBe(false);
    expect(state.meta.ephemerisSource).toBe("unavailable"); expect(state.meta.ephemerisNotice).toMatch(/真实星历不可用|暂缺数据/);
    expect(JSON.stringify(state)).not.toMatch(/approx/i); expect(state.stars.catalog).toHaveLength(8404);
  });
});

describe("天文馆双通道 RPC 与时间推进", () => {
  beforeEach(() => {
    bridgeState.tauri = false;
    bridgeState.calculateChartNative.mockReset();
    bridgeState.invokeUniversalBackendRpc.mockReset();
    bridgeState.invokeRustBackend.mockReset();
  });

  describe("天文馆默认 RPC · 浏览器双通道", () => {
    it("chart3d 走 universal_backend_rpc 并解包 Result（含交点/北斗）", async () => {
      const payload = { date: "2026-10-17", time: "12:00:00", zone: "+08:00", latitude: 39.9, longitude: 116.4, gender: "male", options: { center: "geo", includeMoon: true } };
      bridgeState.invokeUniversalBackendRpc.mockResolvedValue({
        ResultCode: 0,
        Result: { jd: 2461330.6666666665, bodies: [{ id: "Sun", lon: 203.5, lat: 0, dist: 0.997 }, { id: "North Node", lon: 326.8, lat: 0, dist: 0 }], beidou: { included: true, stars: [] } },
        completeModuleAvailable: false,
      });
      const value = (await tauriPlanetariumRpc.chart3d(payload)) as {
        jd: number;
        bodies: Array<{ id: string }>;
        beidou: { included: boolean };
      };
      expect(bridgeState.invokeUniversalBackendRpc).toHaveBeenCalledWith("chart3d", payload);
      expect(value.jd).toBe(2461330.6666666665); expect(value.bodies[1].id).toBe("North Node"); expect(value.beidou.included).toBe(true);
    });

    it("宫头走 calculateChartNative(kind=astrology)，参数规整为 /api/v1/calculate 契约形状", async () => {
      bridgeState.calculateChartNative.mockResolvedValue({ result: { chart: { houses: Array.from({ length: 12 }, (_v, i) => ({ id: `House${i + 1}`, lon: i * 30 })) } } });
      const value = (await tauriPlanetariumRpc.natalChart({
        kind: "astrology", name: "天文馆观测",
        params: { date: "2026-10-17", time: "12:00:00", zone: "+08:00", lat: 39.9, lon: 116.4, latitude: 39.9, longitude: 116.4, hsys: 1, zodiacal: 0, siderealAyanamsa: "", doubingSu28: 0, southchart: 0 },
      })) as { chart: { houses: unknown[] } };
      expect(bridgeState.calculateChartNative).toHaveBeenCalledWith({
        kind: "astrology", name: "天文馆观测",
        params: { date: "2026-10-17", time: "12:00:00", zone: "+08:00", latitude: 39.9, longitude: 116.4, gender: "male", hsys: 1, zodiacal: 0 },
      });
      expect(value.chart.houses).toHaveLength(12);
    });

    it("二十八宿走 invokeUniversalBackendRpc 白名单端点并解包 {ResultCode,Result}", async () => {
      bridgeState.invokeUniversalBackendRpc.mockResolvedValue({ ResultCode: 0, Result: { chart: { chart: { fixedStarSu28: [{ id: "角", lon: 0 }] } } }, completeModuleAvailable: false });
      const payload = { method: "harmonic", params: { date: "2026-10-17", harmonic: 1 } };
      const value: any = await tauriPlanetariumRpc.derivedChart(payload);
      expect(bridgeState.invokeUniversalBackendRpc).toHaveBeenCalledWith("astro_predictive_native", payload);
      expect(bridgeState.invokeRustBackend).not.toHaveBeenCalled();
      expect(value.chart.chart.fixedStarSu28).toHaveLength(1);
    });

    it("浏览器代理返回非 0 ResultCode：显式抛错，不把错误信封当距星", async () => {
      bridgeState.invokeUniversalBackendRpc.mockResolvedValue({ ResultCode: -1, Result: { err: "bad params" } });
      await expect(tauriPlanetariumRpc.derivedChart({ method: "harmonic", params: {} })).rejects.toThrow(/错误码 -1/);
    });
  });

  describe("天文馆播放时间推进", () => {
    it("亚秒推进不会丢失，跨秒/跨日正确进位", () => {
      const time = new DateTime({ ad: 1, year: 1990, month: 1, date: 1, hour: 23, minute: 59, second: 59, zone: "+08:00" });
      time.addSecond(0.4); expect([time.hour, time.minute, time.second]).toEqual([23, 59, 59]);
      time.addSecond(0.7); expect([time.date, time.hour, time.minute, time.second]).toEqual([2, 0, 0, 0]);
    });

    it("大速率与反向推进保持真实儒略日", () => {
      const time = new DateTime({ ad: 1, year: 1990, month: 1, date: 1, hour: 12, minute: 0, second: 0, zone: "+08:00" });
      const jd0 = time.jdn;
      time.addSecond(86400); expect(time.date).toBe(2); expect(time.jdn).toBeCloseTo(jd0 + 1, 9);
      time.addSecond(-86400); expect(time.date).toBe(1); expect(time.jdn).toBeCloseTo(jd0, 9);
    });
  });

  describe("天文馆场景请求参数", () => {
    it("date 必须是契约接受的 YYYY-MM-DD，不得带时间", () => {
      const time = new DateTime({ ad: 1, year: 1990, month: 1, date: 1, hour: 12, minute: 0, second: 0, zone: "+08:00" });
      expect(buildRequestParams({ lat: { value: 30 }, lon: { value: 120 }, gpsLat: { value: 30 }, gpsLon: { value: 120 } }, time, {}))
        .toMatchObject({ date: "1990-01-01", time: "12:00:00", lat: 30, lon: 120 });
    });
  });

  describe("天文馆默认 RPC · 桌面路径保持不变", () => {
    it("derivedChart 在 Tauri 仍走 invokeRustBackend 原生 command（直返结果）", async () => {
      bridgeState.tauri = true;
      bridgeState.invokeRustBackend.mockResolvedValue({ chart: { chart: { fixedStarSu28: [{ id: "角", lon: 0 }, { id: "亢", lon: 12.85 }] } } });
      const payload = { method: "harmonic", params: { date: "2026-10-17", harmonic: 1 } };
      const value: any = await tauriPlanetariumRpc.derivedChart(payload);
      expect(bridgeState.invokeRustBackend).toHaveBeenCalledWith("astro_predictive_native", payload);
      expect(bridgeState.invokeUniversalBackendRpc).not.toHaveBeenCalled();
      expect(value.chart.chart.fixedStarSu28).toHaveLength(2);
    });
  });
});
