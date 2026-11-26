import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * 天文馆默认 RPC 双通道（item 3）：
 *  - chart3d / 宫头：calculateChartNative（桌面 calculate_chart；浏览器 /api/v1/calculate）；
 *  - 二十八宿：astro_predictive_native(harmonic)（桌面原生 command；浏览器白名单代理）。
 * 本测试只验证通道与信封解包，真实星历数值由 Rust 金标与 planetarium-layers 测试覆盖。
 */

const bridge = vi.hoisted(() => ({
  tauri: false,
  calculateChartNative: vi.fn(),
  invokeUniversalBackendRpc: vi.fn(),
  invokeRustBackend: vi.fn(),
}));

vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: () => bridge.tauri,
  calculateChartNative: bridge.calculateChartNative,
  invokeUniversalBackendRpc: bridge.invokeUniversalBackendRpc,
  invokeRustBackend: bridge.invokeRustBackend,
}));

import { tauriPlanetariumRpc } from "../src/platform/planetarium/planetariumState";
import { DateTime } from "../src/planetarium/dateTime";
import { buildRequestParams } from "../src/planetarium/planetariumParams";

beforeEach(() => {
  bridge.tauri = false;
  vi.clearAllMocks();
});

describe("天文馆默认 RPC · 浏览器双通道", () => {
  it("chart3d 走 universal_backend_rpc 并解包 Result（含交点/北斗）", async () => {
    const payload = {
      date: "2026-10-17", time: "12:00:00", zone: "+08:00",
      latitude: 39.9, longitude: 116.4, gender: "male",
      options: { center: "geo", includeMoon: true },
    };
    bridge.invokeUniversalBackendRpc.mockResolvedValue({
      ResultCode: 0,
      Result: {
        jd: 2461330.6666666665,
        bodies: [
          { id: "Sun", lon: 203.5, lat: 0, dist: 0.997 },
          { id: "North Node", lon: 326.8, lat: 0, dist: 0 },
        ],
        beidou: { included: true, stars: [] },
      },
      completeModuleAvailable: false,
    });
    const value = await tauriPlanetariumRpc.chart3d(payload);
    expect(bridge.invokeUniversalBackendRpc).toHaveBeenCalledWith("chart3d", payload);
    expect(value.jd).toBe(2461330.6666666665);
    expect(value.bodies[1].id).toBe("North Node");
    expect(value.beidou.included).toBe(true);
  });

  it("宫头走 calculateChartNative(kind=astrology)，参数规整为 /api/v1/calculate 契约形状", async () => {
    bridge.calculateChartNative.mockResolvedValue({
      result: { chart: { houses: Array.from({ length: 12 }, (_v, i) => ({ id: `House${i + 1}`, lon: i * 30 })) } },
    });
    const value = await tauriPlanetariumRpc.natalChart({
      kind: "astrology",
      name: "天文馆观测",
      params: {
        date: "2026-10-17", time: "12:00:00", zone: "+08:00",
        lat: 39.9, lon: 116.4, latitude: 39.9, longitude: 116.4,
        hsys: 1, zodiacal: 0, siderealAyanamsa: "", doubingSu28: 0, southchart: 0,
      },
    });
    expect(bridge.calculateChartNative).toHaveBeenCalledWith({
      kind: "astrology",
      name: "天文馆观测",
      params: {
        date: "2026-10-17", time: "12:00:00", zone: "+08:00",
        latitude: 39.9, longitude: 116.4, gender: "male", hsys: 1, zodiacal: 0,
      },
    });
    expect(value.chart.houses).toHaveLength(12);
  });

  it("二十八宿走 invokeUniversalBackendRpc 白名单端点并解包 {ResultCode,Result}", async () => {
    bridge.invokeUniversalBackendRpc.mockResolvedValue({
      ResultCode: 0,
      Result: { chart: { chart: { fixedStarSu28: [{ id: "角", lon: 0 }] } } },
      completeModuleAvailable: false,
    });
    const payload = { method: "harmonic", params: { date: "2026-10-17", harmonic: 1 } };
    const value: any = await tauriPlanetariumRpc.derivedChart(payload);
    expect(bridge.invokeUniversalBackendRpc).toHaveBeenCalledWith("astro_predictive_native", payload);
    expect(bridge.invokeRustBackend).not.toHaveBeenCalled();
    expect(value.chart.chart.fixedStarSu28).toHaveLength(1);
  });

  it("浏览器代理返回非 0 ResultCode：显式抛错，不把错误信封当距星", async () => {
    bridge.invokeUniversalBackendRpc.mockResolvedValue({ ResultCode: -1, Result: { err: "bad params" } });
    await expect(
      tauriPlanetariumRpc.derivedChart({ method: "harmonic", params: {} }),
    ).rejects.toThrow(/错误码 -1/);
  });
});

describe("天文馆播放时间推进", () => {
  it("亚秒推进不会丢失，跨秒/跨日正确进位", () => {
    const time = new DateTime({
      ad: 1, year: 1990, month: 1, date: 1,
      hour: 23, minute: 59, second: 59, zone: "+08:00",
    });
    time.addSecond(0.4);
    expect([time.hour, time.minute, time.second]).toEqual([23, 59, 59]);
    time.addSecond(0.7); // 累计 1.1s → 次日 00:00:00
    expect([time.date, time.hour, time.minute, time.second]).toEqual([2, 0, 0, 0]);
  });

  it("大速率与反向推进保持真实儒略日", () => {
    const time = new DateTime({
      ad: 1, year: 1990, month: 1, date: 1,
      hour: 12, minute: 0, second: 0, zone: "+08:00",
    });
    const jd0 = time.jdn;
    time.addSecond(86400);
    expect(time.date).toBe(2);
    expect(time.jdn).toBeCloseTo(jd0 + 1, 9);
    time.addSecond(-86400);
    expect(time.date).toBe(1);
    expect(time.jdn).toBeCloseTo(jd0, 9);
  });
});

describe("天文馆场景请求参数", () => {
  it("date 必须是契约接受的 YYYY-MM-DD，不得带时间", () => {
    const time = new DateTime({
      ad: 1, year: 1990, month: 1, date: 1,
      hour: 12, minute: 0, second: 0, zone: "+08:00",
    });
    const params = buildRequestParams({
      lat: { value: 30 }, lon: { value: 120 },
      gpsLat: { value: 30 }, gpsLon: { value: 120 },
    }, time, {});
    expect(params.date).toBe("1990-01-01");
    expect(params.time).toBe("12:00:00");
    expect(params.lat).toBe(30);
    expect(params.lon).toBe(120);
  });
});

describe("天文馆默认 RPC · 桌面路径保持不变", () => {
  it("derivedChart 在 Tauri 仍走 invokeRustBackend 原生 command（直返结果）", async () => {
    bridge.tauri = true;
    bridge.invokeRustBackend.mockResolvedValue({
      chart: { chart: { fixedStarSu28: [{ id: "角", lon: 0 }, { id: "亢", lon: 12.85 }] } },
    });
    const payload = { method: "harmonic", params: { date: "2026-10-17", harmonic: 1 } };
    const value: any = await tauriPlanetariumRpc.derivedChart(payload);
    expect(bridge.invokeRustBackend).toHaveBeenCalledWith("astro_predictive_native", payload);
    expect(bridge.invokeUniversalBackendRpc).not.toHaveBeenCalled();
    expect(value.chart.chart.fixedStarSu28).toHaveLength(2);
  });
});
