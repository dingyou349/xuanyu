import { describe, expect, it, vi } from "vitest";

const rpcMock = vi.hoisted(() => ({
  chart3d: vi.fn(),
  natalChart: vi.fn(),
  derivedChart: vi.fn(),
}));

vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: () => true,
  // 命盘走 calculateChartNative；chart3d 走 universal 端点（含交点/北斗）。
  calculateChartNative: vi.fn(async (payload: any) => {
    if (payload && payload.kind === "astrology") {
      return { result: await rpcMock.natalChart(payload.params) };
    }
    throw new Error(`unexpected calculateChartNative kind ${payload && payload.kind}`);
  }),
  invokeUniversalBackendRpc: vi.fn(async (endpoint: string, payload: any) => {
    if (endpoint === "chart3d") {
      return {
        ResultCode: 0,
        Result: await rpcMock.chart3d(payload),
        completeModuleAvailable: false,
      };
    }
    if (endpoint === "astro_predictive_native") {
      return { ResultCode: 0, Result: await rpcMock.derivedChart(endpoint, payload) };
    }
    throw new Error(`unexpected invokeUniversalBackendRpc ${endpoint}`);
  }),
  // 二十八宿派生盘：桌面直走原生命令 astro_predictive_native。
  invokeRustBackend: vi.fn(async (cmd: string, params: any) => {
    if (cmd === "astro_predictive_native") return await rpcMock.derivedChart(cmd, params);
    throw new Error(`unexpected invokeRustBackend ${cmd}`);
  }),
}));

import { fetchPlanetariumState } from "../src/planetarium/planetariumService";

/**
 * 天文馆行星/月亮必须来自真实星历（chart3d / Swiss），不再是「本地平均运动近似」。
 * 缺原生端时 fail-closed：不给近似点（此前 generateLocalPlanetariumState 会造一整套近似行星）。
 */
const params = {
  date: "2026-10-17",
  time: "20:00:00",
  zone: "+08:00",
  lat: 31.23,
  lon: 121.47,
} as any;

describe("天文馆 · 真实星历接线", () => {
  it("取得真实 JD 后，宫头等待期间就请求二十八宿距星", async () => {
    rpcMock.chart3d.mockResolvedValueOnce({ jd: 2461331, bodies: [] });
    rpcMock.derivedChart.mockClear().mockResolvedValueOnce({});
    let finishHouses!: (value: unknown) => void;
    rpcMock.natalChart.mockReturnValueOnce(new Promise(resolve => { finishHouses = resolve; }));
    const result = fetchPlanetariumState(params);
    try {
      await vi.waitFor(() => expect(rpcMock.derivedChart).toHaveBeenCalledTimes(1), { timeout: 500 });
    } finally {
      finishHouses({});
      await result;
    }
  });

  it("chart3d 返回真实天体时，bodies 用真值且不再带 approximate 标记", async () => {
    rpcMock.chart3d.mockResolvedValue({
      jd: 2461331.0,
      bodies: [
        // chart3d 真实契约：{id, lon, lat, dist}（RA/赤纬由面板按真黄道坐标换算）
        { id: "Sun", lon: 204.5, lat: 0, dist: 0.997 },
        { id: "Moon", lon: 318.2, lat: 4.1, dist: 0.0026 },
        { id: "Jupiter", lon: 95.4, lat: 1.2, dist: 5.2 },
      ],
    });
    rpcMock.natalChart.mockResolvedValue({ chart: { houses: Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: i * 30 })) } });
    rpcMock.derivedChart.mockResolvedValue({ chart: { chart: { fixedStarSu28: Array.from({ length: 28 }, (_, i) => ({ id: `su${i}`, lon: i * 12.8, ra: i * 12.8, decl: 0 })) } } });

    const state: any = await fetchPlanetariumState(params);
    const ids = state.bodies.map((b: any) => b.id);
    expect(ids).toContain("Sun");
    expect(ids).toContain("Jupiter");
    expect(ids).not.toContain("Mercury"); // 未返回的天体不得出现（不补近似）
    expect(state.bodies.every((b: any) => b.approximate !== true)).toBe(true);
    expect(state.meta.ephemerisSource).toMatch(/chart3d|swiss/i);
    const jup = state.bodies.find((b: any) => b.id === "Jupiter");
    expect(jup.lon).toBeCloseTo(95.4, 6);
    // 赤道坐标由真黄道坐标 + 真儒略日换算（非近似）
    expect(Number.isFinite(jup.ra)).toBe(true);
    expect(Number.isFinite(jup.decl)).toBe(true);
  });

  it("chart3d 不可用：bodies 为空并显式说明，不再产近似行星", async () => {
    rpcMock.chart3d.mockRejectedValue(new Error("chart3d 服务未就绪"));
    rpcMock.natalChart.mockRejectedValue(new Error("no"));
    rpcMock.derivedChart.mockRejectedValue(new Error("no"));

    const state: any = await fetchPlanetariumState(params);
    expect(state.bodies).toEqual([]);
    expect(state.meta.ephemerisNotice).toMatch(/真实星历不可用|未取数/);
    expect(state.meta.ephemerisSource).not.toMatch(/approximation/);
    // 恒星表仍为真实 BSC5（与星历无关）
    expect(state.meta.starCatalogSource).toContain("bsc5");
  });
});
