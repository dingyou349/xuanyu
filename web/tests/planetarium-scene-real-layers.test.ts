import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import bsc5Rows from "../public/data/planetarium/bsc5-horosa.json";

/**
 * 天文馆 3D 场景（Babylon 消费的 scene state）必须带上**真实七图层数据**：
 *  - 地平/子午/赤道/黄道/星座区间 = 原版后端 _build_overlays 同常量 + vendored 投影；
 *  - 宫位 = Rust 命盘真实宫头；二十八宿 = Rust 派生盘 fixedStarSu28 真实距星（历元与全站一致）；
 *  - 北斗 = 原版 getBeiDou，Rust 无生产者 → 显式未取数（绝不近似）；
 *  - 缺端点一律 fail-closed，不留硬编码距星表。
 *
 * mock 形状 = **生产真实形状**（不是自造简化形状）：
 *  - universal_backend_rpc("chart3d") → { ResultCode, Result: { jd, source, bodies } }（Rust envelope）
 *  - calculate_chart → { kind, name, params, result: { chart } }（Rust lib.rs 信封）
 *  - astro_predictive_native → { chart: { chart: { fixedStarSu28 } } }（原生直返）
 * 固定真值全部取自冻结 fixture 的 meta.backendContract.sample（python 直执行未改动
 * webplanetariumsrv.py 产出），测试不做本地近似。
 */

const rpcMock = vi.hoisted(() => ({ chart3d: vi.fn(), natal: vi.fn(), derived: vi.fn() }));

vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: () => true,
  // chart3d 走 universal 端点；命盘仍走 calculateChartNative。
  invokeUniversalBackendRpc: vi.fn(async (endpoint: string, payload: any) => {
    if (endpoint === "chart3d") {
      return { ResultCode: 0, Result: await rpcMock.chart3d(payload), completeModuleAvailable: false };
    }
    throw new Error(`unexpected endpoint ${endpoint}`);
  }),
  calculateChartNative: vi.fn(async (payload: any) => ({
    kind: payload.kind,
    name: payload.name,
    params: payload.params,
    coreVersion: "horosa-rust-core-0.3",
    result: await rpcMock.natal(payload),
  })),
  invokeRustBackend: vi.fn(async (cmd: string, args: any) => {
    if (cmd === "astro_predictive_native") return await rpcMock.derived(args);
    throw new Error(`unexpected cmd ${cmd}`);
  }),
}));

import { fetchPlanetariumState } from "../src/planetarium/planetariumService";

const oracle: any = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/planetarium-original-source-oracle.json"), "utf8"),
);
const SAMPLE = oracle.meta.backendContract.sample as any;
const JD = Number(SAMPLE.observer.jd);
const CHART3D_IDS = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"];

const VALUES = {
  date: "2026-10-17",
  time: "12:00:00",
  zone: "+08:00",
  lat: 39.9,
  lon: 116.4,
} as any;

function realChart3d() {
  return {
    jd: JD,
    source: "swiss-ephemeris",
    bodies: SAMPLE.bodies
      .filter((body: any) => CHART3D_IDS.includes(body.id))
      .map((body: any) => ({ id: body.id, lon: body.lon, lat: body.lat, dist: body.dist })),
  };
}

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json(bsc5Rows as unknown[])));
  rpcMock.chart3d.mockResolvedValue(realChart3d());
  rpcMock.natal.mockResolvedValue({
    chart: { houses: SAMPLE.overlays.houses.map((h: any) => ({ id: h.id, name: h.name, lon: h.lon })) },
  });
  rpcMock.derived.mockResolvedValue({ chart: { chart: { fixedStarSu28: SAMPLE.traditions.su28 } } });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("天文馆场景 · 七图层真实数据", () => {
  it("行星/月亮取 Rust chart3d 真实星历，参数与原版口径一致", async () => {
    const state: any = await fetchPlanetariumState(VALUES);
    expect(rpcMock.chart3d).toHaveBeenCalledTimes(1);
    const payload = rpcMock.chart3d.mock.calls[0][0];
    expect(payload.date).toBe("2026-10-17");
    expect(payload.time).toBe("12:00:00");
    expect(payload.zone).toBe("+08:00");
    expect(payload.options && payload.options.center).toBe("geo");
    const sun = state.bodies.find((b: any) => b.id === "Sun");
    expect(sun).toBeTruthy();
    expect(sun.lon).toBeCloseTo(SAMPLE.bodies.find((b: any) => b.id === "Sun").lon, 9);
    expect(Number.isFinite(sun.ra)).toBe(true);
    expect(Number.isFinite(sun.altitudeAppa)).toBe(true);
    expect(state.bodies.every((b: any) => b.approximate !== true)).toBe(true);
    expect(state.meta.ephemerisSource).toMatch(/chart3d|swiss/i);
  });

  it("宫位 = Rust 命盘真实宫头（12 宫 + 地平坐标），几何叠加层为原版常量", async () => {
    const state: any = await fetchPlanetariumState(VALUES);
    // 命盘端点收到同一观测时刻的真实请求参数
    expect(rpcMock.natal).toHaveBeenCalledTimes(1);
    const natalArgs = rpcMock.natal.mock.calls[0][0];
    expect(natalArgs.kind).toBe("astrology");
    expect(natalArgs.params.date).toBe("2026-10-17");
    expect(natalArgs.params.time).toBe("12:00:00");
    expect(Number(natalArgs.params.latitude)).toBeCloseTo(39.9, 6);
    expect(Number(natalArgs.params.longitude)).toBeCloseTo(116.4, 6);

    expect(state.overlays.houses).toHaveLength(12);
    const h1 = state.overlays.houses[0];
    expect(h1.lon).toBeCloseTo(SAMPLE.overlays.houses[0].lon, 9);
    expect(Number.isFinite(h1.altitudeAppa)).toBe(true);
    expect(Number.isFinite(h1.azimuth)).toBe(true);

    // 恒定几何：与原版后端 _build_overlays 同常量（步长 5/5/5/2，星座 12 段）
    expect(state.overlays.horizon.points).toHaveLength(73);
    expect(state.overlays.meridian.points).toHaveLength(35);
    expect(state.overlays.equator.points).toHaveLength(73);
    expect(state.overlays.ecliptic.points).toHaveLength(181);
    expect(state.overlays.zodiac).toHaveLength(12);
    expect(state.overlays.zodiac[0].points.length).toBeGreaterThan(0);
    expect(state.observer.jd).toBeCloseTo(JD, 6);
    expect(Number(state.observer.lat)).toBeCloseTo(39.9, 6);
    expect(Number(state.observer.lon)).toBeCloseTo(116.4, 6);
  });

  it("二十八宿 = Rust 派生盘 fixedStarSu28 真实距星；不再有硬编码距星表", async () => {
    const state: any = await fetchPlanetariumState(VALUES);
    expect(rpcMock.derived).toHaveBeenCalledTimes(1);
    const derivedArgs = rpcMock.derived.mock.calls[0][0];
    expect(derivedArgs.method).toBe("harmonic");
    expect(Number(derivedArgs.params.harmonic)).toBe(1);

    expect(state.traditions.su28).toHaveLength(28);
    const first = state.traditions.su28[0];
    expect(first.ra).toBeCloseTo(SAMPLE.traditions.su28[0].ra, 9);
    expect(first.decl).toBeCloseTo(SAMPLE.traditions.su28[0].decl, 9);
    expect(Number.isFinite(first.altitudeAppa)).toBe(true);
    // 旧硬编码表（J2000 距星常量）不得再出现：jiao=角宿 ra≈201.298 是旧表特有
    const ids = state.traditions.su28.map((s: any) => String(s.id).toLowerCase());
    expect(ids).not.toContain("jiao");
    expect(state.traditions.su28.every((s: any) => Number.isFinite(Number(s.ra)))).toBe(true);
  });

  it("北斗（原版 getBeiDou，Rust 无生产者）显式未取数，不造点", async () => {
    const state: any = await fetchPlanetariumState(VALUES);
    expect(state.traditions.beidou).toEqual([]);
    expect(state.sources.beidou.ok).toBe(false);
    expect(String(state.sources.beidou.error)).toMatch(/北斗/);
    expect(state.meta.ephemerisNotice).toMatch(/北斗/);
    expect(state.meta.ephemerisNotice).toMatch(/未取数/);
  });

  it("客户端随包资料（BSC5 星表 / 星座线 / 三垣 / 星官）仍随场景下发", async () => {
    const state: any = await fetchPlanetariumState(VALUES);
    expect(state.stars.catalog).toHaveLength(8404);
    expect(state.meta.starCatalogSource).toBe("astropy/bsc5-horosa.json");
    expect(state.meta.renderedCatalogCount).toBe(8404);
    expect(state.traditions.sanyuan).toBeTruthy();
    expect(state.traditions.chineseAsterisms).toBeTruthy();
    expect(state.constellations.lines).toBeTruthy();
    expect(state.constellations.bounds).toBeTruthy();
  });

  it("chart3d 缺端点：全盘 fail-closed（无天体、无几何、无距星、显式未取数）", async () => {
    rpcMock.chart3d.mockRejectedValue(new Error("chart3d 服务未就绪"));
    const state: any = await fetchPlanetariumState(VALUES);
    expect(state.bodies).toEqual([]);
    expect(state.overlays.houses).toEqual([]);
    expect(state.overlays.ecliptic.points).toEqual([]);
    expect(state.overlays.zodiac).toEqual([]);
    expect(state.traditions.su28).toEqual([]);
    expect(state.sources.bodies.ok).toBe(false);
    expect(state.meta.ephemerisSource).toBe("unavailable");
    expect(state.meta.ephemerisNotice).toMatch(/真实星历不可用|未取数/);
    // 绝不出现近似标记/近似行星
    expect(JSON.stringify(state)).not.toMatch(/approx/i);
    // 星表仍为真实 BSC5（与星历无关）
    expect(state.stars.catalog).toHaveLength(8404);
  });
});
