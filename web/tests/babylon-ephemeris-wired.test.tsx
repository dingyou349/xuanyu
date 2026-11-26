import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, waitFor } from "@testing-library/react";

/**
 * 巴比伦「实算历象」（朔望/邻近食/NA·KUR）接线：
 * 原版 utils/babylonAiSnapshot.js 的 fetchBabylonEphemeris/fetchRiseSetAt 走
 * `/astroextra/ephemeris`；该引擎已 Rust 移植（astroextra_engine::build_ephemeris，
 * 端点 universal_backend_rpc("astroextra/ephemeris")）。此前移动端 shim 一律 fail-closed，
 * 快照恒缺该段；本批在原生环境接真实端点，非原生保持 fail-closed。
 *
 * mock 真值取自 tests/fixtures/astroextra-original-source-oracle.json
 * ephemeris.cases[3].data（python 直执行未改动原版产出；此处内嵌 SUN/MOON 升落 + 5 相位 + 2 食的逐字子集）。
 */

const env = vi.hoisted(() => ({ tauri: true }));
const rpc = vi.hoisted(() => vi.fn(async (_endpoint: string, _payload: any) => ({ ResultCode: 0, Result: {} as any })));

vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: () => env.tauri,
  invokeUniversalBackendRpc: (endpoint: string, payload: any) => rpc(endpoint, payload),
  calculateChartNative: vi.fn(),
  invokeRustBackend: vi.fn(),
}));

import request from "../src/platform/babylon/shims/requestUnavailable.js";
import { clearBabylonSkyCache } from "../src/platform/babylon/babylonSkyStore";
import { BabylonPanel } from "../src/renderers/babylon/BabylonPanel";
import { collectAiSnapshots, __resetAiSnapshots } from "../src/ai/snapshotRegistry";

// —— 真实子集（逐字，来自 fixture ephemeris.cases[3].data）——
const REAL = {
  lunarPhases: [
    { jd: 2460394.791895176, datetime: "2024-03-25 15:00:20", date: "2024-03-25", time: "15:00:20", type: "lunar_phase", phase: "Full Moon", moonLon: 185.120654091, sunLon: 5.120654072, sign: "Libra", signlon: 5.120654091 },
    { jd: 2460402.635230566, datetime: "2024-04-02 11:14:44", date: "2024-04-02", time: "11:14:44", type: "lunar_phase", phase: "Last Quarter", moonLon: 282.872478737, sunLon: 12.872478648, sign: "Capricorn", signlon: 12.872478737 },
    { jd: 2460409.264486755, datetime: "2024-04-09 02:20:52", date: "2024-04-09", time: "02:20:52", type: "lunar_phase", phase: "New Moon", moonLon: 19.400440288, sunLon: 19.400440412, sign: "Aries", signlon: 19.400440288 },
    { jd: 2460424.492348308, datetime: "2024-04-24 07:48:59", date: "2024-04-24", time: "07:48:59", type: "lunar_phase", phase: "Full Moon", moonLon: 214.299613404, sunLon: 34.299613544, sign: "Scorpio", signlon: 4.299613404 },
  ],
  eclipses: [
    { jd: 2460394.791895174, datetime: "2024-03-25 15:00:20", date: "2024-03-25", time: "15:00:20", type: "lunar_eclipse", eclipseType: "penumbral", body: "Moon", lon: 185.223911728, sign: "Libra", signlon: 5.223911728, magnitude: 0, digit: 0, band: "小" },
    { jd: 2460409.264486764, datetime: "2024-04-09 02:20:52", date: "2024-04-09", time: "02:20:52", type: "solar_eclipse", eclipseType: "total", body: "Sun", lon: 19.398036659, sign: "Aries", signlon: 19.398036659, magnitude: 1.028463708, digit: 12.3, band: "全" },
  ],
  riseSet: [
    { body: "Sun", rise: { jd: 2460389.42886627, datetime: "2024-03-20 06:17:34", date: "2024-03-20", time: "06:17:34", retflag: 0 }, set: { jd: 2460388.934501279, datetime: "2024-03-19 18:25:41", date: "2024-03-19", time: "18:25:41", retflag: 0 } },
    { body: "Moon", rise: { jd: 2460402.752259413, datetime: "2024-04-02 06:03:15", date: "2024-04-02", time: "06:03:15", retflag: 0 }, set: { jd: 2460395.197759922, datetime: "2024-03-25 16:44:46", date: "2024-03-25", time: "16:44:46", retflag: 0 } },
  ],
};

// Synthetic sky dependency: its astronomical values have separate v3.14
// reference-oracle coverage. This suite checks the frozen REAL ephemeris only.
const SKY_DEPENDENCY = {
  paths: ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"]
    .map(id => ({ id, decl: 0, path: "Anu", margin: 16 })),
  ziqpu: null, goalYear: null, phenomena: null,
};

const HOST_CHART = {
  kind: "astrology",
  name: "巴比伦",
  params: { date: "2024-04-01", time: "12:00:00", zone: "+08:00", lat: "39n54", lon: "116e24" },
  result: (() => {
    const lons: Record<string, number> = {
      Moon: 100.25, Sun: 15.5, Jupiter: 200.1, Venus: 50.75, Mercury: 20.4, Saturn: 300.9, Mars: 195.2,
    };
    const objects = Object.entries(lons).map(([id, lon]) => ({
      id, lon, sign: "Aries", signlon: lon % 30, house: "House1", movedir: "Direct", lonspeed: 1,
    }));
    return {
      isDiurnal: true,
      chart: {
        zodiacal: "Sidereal",
        siderealAyanamsa: "aldebaran_15tau",
        objects, houses: [], antiscias: { antiscia: [], cantiscia: [] },
      },
      params: { date: "2024/04/01", time: "12:00:00", zone: "+08:00", lat: "39n54", lon: "116e24" },
    };
  })(),
};

beforeEach(() => {
  env.tauri = true;
  __resetAiSnapshots();
  clearBabylonSkyCache();
  rpc.mockReset();
  rpc.mockImplementation(async (endpoint: string) => {
    if (endpoint === "astroextra/babylontables") return { ResultCode: 0, Result: SKY_DEPENDENCY };
    if (endpoint === "astroextra/ephemeris") return { ResultCode: 0, Result: REAL, completeModuleAvailable: false };
    throw new Error(`unexpected endpoint ${endpoint}`);
  });
});
afterEach(() => {
  cleanup();
});

describe("巴比伦实算历象 · shim 取数适配", () => {
  it("原生环境：/astroextra/ephemeris 走 Rust 端点并回 {Result} 形；请求体同原版键", async () => {
    const data: any = await request("" + "/astroextra/ephemeris", {
      body: JSON.stringify({ date: "2023-10-01", time: "12:00:00", endDate: "2024-04-01", zone: "+08:00", lat: "39n54", lon: "116e24", planets: ["Sun", "Moon"], includeTransits: false }),
      silent: true,
    });
    expect(rpc).toHaveBeenCalledTimes(1);
    const [endpoint, payload] = rpc.mock.calls[0] as any;
    expect(endpoint).toBe("astroextra/ephemeris");
    expect(payload.date).toBe("2023-10-01");
    expect(payload.endDate).toBe("2024-04-01");
    expect(payload.planets).toEqual(["Sun", "Moon"]);
    expect(payload.includeTransits).toBe(false);
    expect(data.Result.lunarPhases.length).toBe(4);
  });

  it("网页/移动端（非 Tauri）：同走 universal RPC 真取数（桌面 invoke / 网页 POST /api/v1/predict/native 同一通道）", async () => {
    env.tauri = false;
    const data: any = await request("/astroextra/ephemeris", {
      body: JSON.stringify({ date: "2024-01-01", planets: ["Sun", "Moon"] }),
    });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect((rpc.mock.calls[0] as any)[0]).toBe("astroextra/ephemeris");
    expect(data.Result.lunarPhases.length).toBe(4);
  });
});

describe("巴比伦快照 · 实算历象段（原生）", () => {
  it("快照并入真实朔望/邻近食（fixture 真值），不再恒缺该段", async () => {
    render(<BabylonPanel chart={HOST_CHART} />);
    await waitFor(() => {
      const snap = collectAiSnapshots().find((s: any) => s.id === "babylon.chart");
      expect(snap).toBeTruthy();
      expect(snap!.text).toContain("出生前最近满月");
    }, { timeout: 8000 });
    const snap = collectAiSnapshots().find((s: any) => s.id === "babylon.chart")!;
    expect(snap.text).toContain("2024-03-25"); // 出生前最近满月（真实相位行）
    expect(snap.text).toContain("最近新月");
    expect(snap.text).toContain("2024-04-09");
    expect(snap.text).toContain("出生邻近之食");
    expect(snap.text).toContain("2024-04-09 日食·全食(食分 12.3 指)(生后)");
    expect(snap.text).toContain("2024-03-25 月食");
    expect(snap.text).toContain("(生前)");
    expect(snap.text).not.toContain("移动端未接线");
  });
});

describe("巴比伦快照 · 取数失败 fail-closed", () => {
  it("通道取数失败：不含实算历象行，显式「未取数（取数失败…）」说明保留", async () => {
    env.tauri = false;
    rpc.mockImplementation(async (endpoint: string) => {
      if (endpoint === "astroextra/babylontables") return { ResultCode: 0, Result: SKY_DEPENDENCY };
      throw new Error("[TauriBridge] 本地预测服务不可达（astroextra/ephemeris）：fetch failed");
    });
    render(<BabylonPanel chart={HOST_CHART} />);
    await waitFor(() => {
      const snap = collectAiSnapshots().find((s: any) => s.id === "babylon.chart");
      expect(snap).toBeTruthy();
      expect(snap!.text).toContain("[口径]");
    }, { timeout: 8000 });
    const snap = collectAiSnapshots().find((s: any) => s.id === "babylon.chart")!;
    expect(snap.text).not.toContain("出生前最近满月");
    expect(snap.text).toMatch(/实算历象[\s\S]*未取数|未取数[\s\S]*实算历象/);
  });
});
