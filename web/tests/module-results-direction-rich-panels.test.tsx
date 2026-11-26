import { renderWorkspace } from "./helpers/render-workspace";
import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { ModuleResults } from "../src/ModuleResults";

const bridge = vi.hoisted(() => ({ invoke: vi.fn(), natal: vi.fn() }));

vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: () => false,
  invokeUniversalBackendRpc: bridge.invoke,
  calculateChartNative: bridge.natal,
}));

const baseParams = {
  date: "2000/01/01",
  time: "12:00:00",
  zone: "+08:00",
  lat: "39n54",
  lon: "116e24",
};

const baseChart = {
  kind: "astrology",
  name: "真实本命",
  params: baseParams,
  result: {
    chart: {
      isDiurnal: true,
      objects: [
        { id: "Sun", lon: 280.5, sign: "Capricorn", signlon: 10.5 },
        { id: "Moon", lon: 125.8, sign: "Leo", signlon: 5.8 },
        { id: "Asc", lon: 100.5, sign: "Cancer", signlon: 10.5 },
        { id: "MC", lon: 10.0, sign: "Aries", signlon: 10 },
      ],
      houses: Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: i * 30 + 10 })),
    },
  },
};

const solarArcResult = {
  arc: 25.123456,
  positions: [
    { id: "Sun", lon: 305.623, sign: "Aquarius", signlon: 5.623 },
    { id: "Moon", lon: 150.9, sign: "Virgo", signlon: 0.9 },
  ],
  aspectsToNatal: [{ a: "Sun", b: "Venus", aspect: 60, orb: 0.4 }],
  target: { date: "2026-10-22", time: "12:00" },
};

beforeEach(() => {
  bridge.invoke.mockReset();
  bridge.invoke.mockResolvedValue(solarArcResult);
  bridge.natal.mockReset();
  bridge.natal.mockResolvedValue(baseChart);
});

describe("网页端 ModuleResults 推运富面板", () => {
  it("solararc 在浏览器挂载真实太阳弧富面板并调用 astro_predictive_native", async () => {
    await renderWorkspace(<ModuleResults chart={{ ...baseChart, kind: "solararc" } as any} />);

    expect(await screen.findByText(/真实次限太阳弧/)).toBeTruthy();
    expect(screen.getByRole("table", { name: "瑞士星历真实太阳弧或流年结果" })).toBeTruthy();
    expect(screen.queryByText("推运星盘")).toBeNull();
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledWith(
      "astro_predictive_native",
      expect.objectContaining({ method: "solar_arc" }),
    ));
  });

  it("solarreturn 在浏览器挂载返照富面板而不是原始字段块", async () => {
    await renderWorkspace(<ModuleResults chart={{ ...baseChart, kind: "solarreturn" } as any} />);
    expect(await screen.findByLabelText("真实太阳返照盘")).toBeTruthy();
    expect(screen.getByLabelText("太阳返照时间选择")).toBeTruthy();
    expect(screen.queryByText("推运日期")).toBeNull();
  });

  it("profection 推进盘走原生 profection（= 参考端 /predict/profection），摘要本地实算", async () => {
    await renderWorkspace(<ModuleResults chart={{ ...baseChart, kind: "profection" } as any} />);
    expect(await screen.findByRole("heading", { name: "小限摘要" })).toBeTruthy();
    // 年龄/宫位/限主星等摘要仍是本地实算（与参考端 profectionSummary 同口径），无需原生即可读。
    expect(screen.getByText(/小限主星：.*满 \d+ 岁/)).toBeTruthy();
    // 但推进盘必须来自后端同一实现，不能在客户端再算一遍旋转。
    expect(bridge.invoke).toHaveBeenCalledWith(
      "astro_predictive_native",
      expect.objectContaining({ method: "profection" }),
    );
  });

  it.each([
    [{ relocationLatitude: -33.86666666666667, relocationLongitude: 151.2 }, { relocLat: "33s52", relocLon: "151e12" }],
    [{ relocationLatitude: 0, relocationLongitude: -0.11666666666666667 }, { relocLat: "0n00", relocLon: "0w07" }],
  ])("重定位盘沿用已提交的目标坐标 %j", async (options, expected) => {
    await renderWorkspace(<ModuleResults chart={{ ...baseChart, kind: "relocation", params: { ...baseParams, options } } as any} />);
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledWith("astro_predictive_native", {
      method: "relocation", params: expect.objectContaining(expected),
    }));
    expect(screen.getByRole("textbox", { name: "迁移纬度" })).toHaveValue(expected.relocLat);
    expect(screen.getByRole("textbox", { name: "迁移经度" })).toHaveValue(expected.relocLon);
  });

  it("谐波盘按提交的谐波数出盘", async () => {
    await renderWorkspace(<ModuleResults chart={{ ...baseChart, kind: "harmonic", params: { ...baseParams, options: { harmonic: 7 } } } as any} />);
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledWith("astro_predictive_native", {
      method: "harmonic", params: expect.objectContaining({ harmonic: 7 }),
    }));
  });

  it("次限从独立回包恢复本命数据，并沿用提交的目标时刻", async () => {
    const chart = { ...baseChart, kind: "secondary", result: { methods: [] }, params: {
      ...baseParams, options: { targetDate: "2026-06-15", targetTime: "12:30:25" },
    } };
    await renderWorkspace(<ModuleResults chart={chart as any} />);
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledWith("astro_predictive_native", {
      method: "progressions", params: expect.objectContaining({ targetDate: "2026-06-15", targetTime: "12:30:25" }),
    }));
    expect(bridge.natal).toHaveBeenCalledWith(expect.objectContaining({ kind: "astrology", fullAstrology: true }));
    expect(bridge.natal.mock.calls[0][0].params.options).not.toHaveProperty("targetDate");
  });

  it("黄道释放复用独立排盘返回的运期，沿用提交的起点和层级", async () => {
    const zr = [
      { sign: "Aries", date: "2026-11-20", days: 5400, level: 1, sublevel: [] },
      { sign: "Taurus", date: "2041-09-02", days: 2880, level: 1, sublevel: [] },
      { sign: "Gemini", date: "2049-07-22", days: 7200, level: 1, sublevel: [] },
      { sign: "Cancer", date: "2069-04-08", days: 9000, level: 1, sublevel: [] },
      { sign: "Leo", date: "2093-11-28", days: 6840, level: 1, sublevel: [] },
      { sign: "Virgo", date: "2112-08-21", days: 7200, level: 1, sublevel: [] },
    ];
    bridge.natal.mockResolvedValue({ ...baseChart, result: { chart: {
      ...baseChart.result.chart, date: { jd: 2461364.66568287, utcoffset: "+08:00" },
    } } });
    await renderWorkspace(<ModuleResults chart={{ ...baseChart, kind: "zodiacalrelease",
      params: { ...baseParams, date: "2026-11-20", time: "11:58:35", options: { startSign: "Aries", stopLevelIdx: 0 } },
      result: { zr },
    } as any} />);
    const tree = await screen.findByRole("tree", { name: "黄道星释运期" });
    expect([...tree.querySelectorAll("[data-zr-level='1']")].map(row => row.getAttribute("data-zr-sign")))
      .toEqual(zr.map(row => row.sign));
    expect(screen.getByRole("button", { name: "选择 L1 室女 2112-08-21" })).toBeTruthy();
    expect(bridge.invoke).not.toHaveBeenCalled();
    expect(bridge.natal).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["profection", "profection", { datetime: "2026-06-15 12:30:25", dirZone: "-05:00" }],
    ["solararc", "solar_arc", { targetDate: "2026-06-15", targetTime: "12:30:25", dirZone: "-05:00" }],
    ["solarreturn", "solar_lunar_return", { returnType: "solar", targetDate: "2026/06/15", targetTime: "12:30:25", returnZone: "-05:00", returnLat: "0n00", returnLon: "0w07" }],
    ["lunarreturn", "solar_lunar_return", { returnType: "lunar", targetDate: "2026/06/15", targetTime: "12:30:25", returnZone: "-05:00", returnLat: "0n00", returnLon: "0w07" }],
    ["planetaryarc", "planetary_arc", { arcSource: "Mars", targetDate: "2026-06-15", targetTime: "12:30:25", dirZone: "-05:00" }],
  ])("%s 的首次出盘沿用已提交的推运参数", async (kind, method, expected) => {
    if (kind === "planetaryarc") bridge.invoke.mockResolvedValue({ date: "2026-06-15 12:30:25", arcSource: "Mars",
      chart: { objects: baseChart.result.chart.objects, aspects: [] }, lots: [], natalChart: baseChart.result });
    const chart = { ...baseChart, kind, params: { ...baseParams, options: {
      targetDate: "2026-06-15", targetTime: "12:30:25", targetZone: "-05:00",
      ...(kind === "planetaryarc" ? { arcSource: "Mars" } : {}),
      ...(kind === "solarreturn" || kind === "lunarreturn" ? { targetLatitude: 0, targetLongitude: -0.11666666666666667 } : {}),
    } } };
    await renderWorkspace(<ModuleResults chart={chart as any} />);
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledWith("astro_predictive_native", {
      method, params: expect.objectContaining(expected),
    }));
    expect(bridge.natal).not.toHaveBeenCalled();
  });
});
