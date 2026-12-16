import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { chooseSelectOption } from "./helpers/select";
import { DEFAULT_ASTRO_SETTINGS } from "../src/renderers/astroSettings/astroSettingsConstants";
import { AstroSettingsSidebar } from "../src/renderers/astro/AstroSettingsSidebar";
import { buildAstroOriginalRecalculateParams, buildVerifiedAstroRadix, chartZoneCurrentCivil } from "../src/renderers/astro/astroOriginalRadixParams";
import { SwissProgressionPanel, SwissReturnTimelinePanel } from "../src/direction/AstroSwissOriginalPanels";
import { AstroTrueSolarArcTransitPanel } from "../src/direction/AstroTrueSolarArcTransitPanel";
import { AstroOriginalRelationsPanel } from "../src/renderers/astro/AstroOriginalRelationsPanel";
import { SynastryBoard } from "../src/renderers/relative/SynastryBoard";
import { calculateChartNative, invokeUniversalBackendRpc, invokeRustBackend, isTauri } from "../src/platform/tauriBridge";

vi.mock("../src/platform/tauriBridge", () => ({
  calculateChartNative: vi.fn(),
  invokeUniversalBackendRpc: vi.fn(),
  invokeRustBackend: vi.fn(),
  isTauri: vi.fn(() => false),
}));

describe("星阙原版占星与星运：本命高级参数、岁差、分宫与出生时间完整传递", () => {
  beforeEach(() => {
    vi.mocked(isTauri).mockReturnValue(false);
  });
  afterEach(() => vi.clearAllMocks());

  const fields = {
    date: "2026-10-14", time: "00:00:00", latitude: 0, longitude: 0,
    cityName: "基尼湾", zone: "-07:00",
  };
  const original = {
    date: "1990-02-28", time: "23:31:00", zone: "+08:00", latitude: 39.9, longitude: 116.4,
    ad: 1, orb: "4", nodeType: 2, partsMode: 3, pdTimeKey: "Naibod",
    options: { legacyTechnique: "zodialrelease", ad: 1, nodeType: 2, hsys: 4 },
    hsys: 4, zodiacal: 1, siderealAyanamsa: "true_citra",
  };
  const actualChart = { kind: "astrology", params: original, result: { chart: { objects: [{ id: "Sun", lon: 0 }] } } };

  it("占星实际重排保留高级参数与嵌套技法设置，改变宫制和岁差不丢原始星运开关", () => {
    const opt = { ...DEFAULT_ASTRO_SETTINGS, hsys: 24, zodiacal: 1, siderealAyanamsa: "krishnamurti_vp291" };
    const got = buildAstroOriginalRecalculateParams(original, fields, opt);
    expect(got).toMatchObject({
      date: "2026-10-14", time: "00:00:00", latitude: 0, longitude: 0, lat: 0, lon: 0,
      cityName: "基尼湾", zone: "-07:00", ad: 1, nodeType: 2, orb: "4", partsMode: 3,
      pdTimeKey: "Naibod", hsys: 24, zodiacal: 1, siderealAyanamsa: "krishnamurti_vp291",
      options: {
        hsys: 24, zodiacal: 1, siderealAyanamsa: "krishnamurti_vp291",
        legacyTechnique: "zodialrelease", ad: 1, nodeType: 2,
      },
    });
    expect(original.options).toMatchObject({ hsys: 4, ad: 1 });
  });

  it("输入界面用原始 lat/lon 恢复零坐标，菜单实时重算不抹高级选项", () => {
    const onRecalculate = vi.fn();
    render(<AstroSettingsSidebar chartData={{
      params: { ...original, latitude: undefined, longitude: undefined, lat: 0, lon: 0 },
    }} settings={{
      ...DEFAULT_ASTRO_SETTINGS, hsys: 4, zodiacal: 1, siderealAyanamsa: "true_citra",
    }} onRecalculate={onRecalculate} />);
    chooseSelectOption("分宫制 (House System)", "Fortuna_Whole");
    expect(onRecalculate).toHaveBeenCalledTimes(1);
    expect(onRecalculate.mock.lastCall?.[0]).toMatchObject({
      latitude: 0, longitude: 0, lat: 0, lon: 0, hsys: 24,
      zodiacal: 1, siderealAyanamsa: "true_citra", ad: 1,
      options: { ad: 1, nodeType: 2, hsys: 24 },
    });
  });

  it("显式中午夜00与基准出生时区不能被默认值替代", () => {
    const chart = buildVerifiedAstroRadix({
      params: {
        date: "2000-01-01", time: "00:00:00", zone: "+00:00",
        lat: 0, lon: 0, hsys: 0, zodiacal: 1, siderealAyanamsa: "true_mula",
      },
      result: { chart: { objects: [] } },
    });
    expect(chart.hasBirth).toBe(true);
    expect(chart.params).toMatchObject({
      lat: 0, lon: 0, time: "00:00:00", hsys: 0, zodiacal: 1, siderealAyanamsa: "true_mula",
    });
  });

  it("有空壳本命盘但没有真实坐标/时区/出生时间时，拒绝伪造瑞士推运", () => {
    for (const params of [
      { date: "2000-01-01", time: "12:00:00", zone: "+08:00" },
      { date: "2000-01-01", time: "12:00:00", lat: 39.9, lon: 116.4 },
      { date: "2000-01-01", zone: "+08:00", lat: 39.9, lon: 116.4 },
    ]) {
      expect(buildVerifiedAstroRadix({ params, result: { chart: { objects: [] } } }, {
        date: "1999-01-01", time: "12:00", lat: 0, lon: 0,
      }).hasBirth).toBe(false);
    }
  });

  it("同一真实本命的参数传递保留高级设置，绝不暗中改变已计算宫制、坐标及岁差", () => {
    const resolved = buildVerifiedAstroRadix(actualChart, {
      date: "1990/02/28", time: "23:31", zone: "+0800",
      lat: 39.9, lon: 116.4, hsys: 4, zodiacal: 1, siderealAyanamsa: "true_citra",
    });
    expect(resolved.hasBirth).toBe(true);
    expect(resolved.params).toMatchObject({
      lat: 39.9, lon: 116.4, hsys: 4, zodiacal: 1,
      siderealAyanamsa: "true_citra", pdTimeKey: "Naibod", nodeType: 2,
      options: { legacyTechnique: "zodialrelease" },
    });
  });

  it("本命黄道名称与数字表示同一模式时允许使用，模式不同时仍要求重排", () => {
    for (const [name, code] of [["Tropical", 0], ["Sidereal", 1]] as const) {
      const chart = { ...actualChart, params: { ...actualChart.params, zodiacal: name } };
      const fromName = buildVerifiedAstroRadix(chart, { zodiacal: name });
      const fromCode = buildVerifiedAstroRadix(chart, { zodiacal: code });
      expect(fromName.hasBirth).toBe(true);
      expect(fromCode.hasBirth).toBe(true);
      expect(fromName.params.zodiacal).toBe(code);
      expect(fromCode.params.zodiacal).toBe(code);
      expect(buildVerifiedAstroRadix(chart, { zodiacal: 1 - code }).hasBirth).toBe(false);
    }
  });

  it("与已保存星盘不一致的经纬度、出生时间、宫制和岁差必须先重排本命", () => {
    const cases = [
      { lat: 0, lon: 0 }, { time: "12:00:00" }, { zone: "-07:00" },
      { date: "1991/02/28" }, { hsys: 12 }, { zodiacal: 0 },
      { siderealAyanamsa: "lahiri" },
    ];
    for (const changes of cases) {
      const out = buildVerifiedAstroRadix(actualChart, changes);
      expect(out.hasBirth).toBe(false);
      expect(out.reason).toContain("与当前星盘不一致，需重新排盘");
    }
  });

  it("已计算本命的公元前后不能通过请求参数静默更改", () => {
    const bce = { ...actualChart, params: { ...actualChart.params, date: "0300/04/09", ad: -1 } };
    expect(buildVerifiedAstroRadix(bce, { ad: 1 }).hasBirth).toBe(false);
    expect(buildVerifiedAstroRadix(bce, { date: "-300/04/09", ad: 1 }).hasBirth).toBe(true);
    const ce = { ...actualChart, params: { ...actualChart.params, date: "0300/04/09", ad: 1 } };
    expect(buildVerifiedAstroRadix(ce, { date: "-300/04/09", ad: 1 }).hasBirth).toBe(false);
  });

  it("带正号的年份配合公元前纪元，与负年份本命一致", () => {
    const bce = { ...actualChart, params: { ...actualChart.params, date: "+0300-04-09", ad: -1 } };
    const result = buildVerifiedAstroRadix(bce, { date: "-300/04/09", ad: 1 });
    expect(result.hasBirth).toBe(true);
    expect(buildVerifiedAstroRadix(bce).params.date).toBe("-0300/04/09");
  });

  it("支持相同真实地理的 DMS 与小数度等价，避免把零坐标误判为缺失", () => {
    const dms = { ...actualChart, params: { ...actualChart.params, lat: "39n54", lon: "116e24" } };
    expect(buildVerifiedAstroRadix(dms, { latitude: 39.9, longitude: 116.4 }).hasBirth).toBe(true);
    const zero = { ...actualChart, params: { ...actualChart.params, lat: 0, lon: 0 } };
    expect(buildVerifiedAstroRadix(zero, { latitude: "0n00", longitude: "0e00" }).hasBirth).toBe(true);
  });

  it("此刻按星盘选定UTC偏移换算，不使用浏览器本机时区", () => {
    const now = new Date("2026-10-14T05:30:25Z");
    expect(chartZoneCurrentCivil(now, "-07:00")).toEqual({ date: "2026-10-13", time: "22:30:25" });
    expect(chartZoneCurrentCivil(now, "+05:30")).toEqual({ date: "2026-10-14", time: "11:00:25" });
    expect(chartZoneCurrentCivil(now, "+00:00")).toEqual({ date: "2026-10-14", time: "05:30:25" });
    expect(() => chartZoneCurrentCivil(now, "+25:00")).toThrow();
  });

  it("瑞士次限／返照／太阳弧页面缺真实本命坐标时不调用后端", () => {
    const invalid = {
      kind: "astrology",
      params: { date: "2000-01-01", time: "12:00:00", zone: "+08:00" },
      result: { chart: { objects: [] } },
    };
    const params = { date: "2000-01-01", time: "12:00:00", zone: "+08:00" };
    render(<>
      <SwissProgressionPanel chart={invalid} chartParams={params} />
      <SwissReturnTimelinePanel chart={invalid} chartParams={params} />
      <AstroTrueSolarArcTransitPanel chart={invalid} chartParams={params} method="solar_arc" />
    </>);
    expect(screen.getAllByRole("status").length).toBeGreaterThan(0);
    expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
  });
});

describe("占星接纳互容赤纬平行与真实双本命合盘", () => {
  const planets = (lon: number) => ({
    result: {
      chart: {
        objects: [
          { id: "Sun", lon, sign: "Aries" },
          { id: "Moon", lon: (lon + 77) % 360, sign: "Cancer" },
          { id: "Mars", lon: (lon + 37) % 360, sign: "Taurus" },
        ],
      },
    },
  });

  beforeEach(() => {
    vi.mocked(isTauri).mockReturnValue(true);
    const body = (lon: number) => ({ chart: { objects: [{ id: "Sun", lon }, { id: "Moon", lon: lon + 20 }], houses: [{ id: "House1", lon: 30 }] } });
    vi.mocked(invokeRustBackend).mockResolvedValue({
      inner: body(10), outer: body(91), inToOutAsp: [], outToInAsp: [],
      inToOutAnti: [], outToInAnti: [], inToOutCAnti: [], outToInCAnti: [], inToOutMidpoint: {}, outToInMidpoint: {},
    });
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      score: 75.1,
      aspects: [{ a: "Sun", b: "Moon", aspect: 0, orb: 0.5, impact: 5.625 }],
      highlights: [], challenges: [], raw: { outToInAsp: [], inToOutAsp: [] },
    });
    vi.mocked(calculateChartNative).mockImplementation(async (args: any) => planets(
      args.params.date === "1991-08-21" ? 10 : 91));
  });
  afterEach(() => { cleanup(); vi.clearAllMocks(); });

  it("原生实际接纳互容与赤纬分组按数据逐项显示", () => {
    const chart = {
      result: {
        receptions: {
          normal: [{
            beneficiary: "Moon", supplier: "Sun",
            beneficiaryDignity: ["exalt"], supplierRulerShip: ["ruler", "dayTrip"],
          }], abnormal: [],
        },
        mutuals: {
          normal: [{
            planetA: { id: "Moon", rulerShip: ["ruler"] },
            planetB: { id: "Venus", rulerShip: ["exalt"] },
          }], abnormal: [],
        },
        declParallel: { parallel: [["Moon", "Sun"]], contraParallel: { Moon: ["Mars"] } },
      },
    };
    render(<AstroOriginalRelationsPanel chart={chart} />);
    fireEvent.click(screen.getByText(/古典接纳、互容与赤纬平行/));
    const r = screen.getByRole("table", { name: "接纳表" });
    expect(r.textContent).toContain("ruler、dayTrip");
    expect(screen.getByRole("table", { name: "互容表" }).textContent).toContain("Venus");
    expect(screen.getByRole("table", { name: "赤纬平行反平行表" }).textContent).toContain("Mars");
  });

  it("未返回关系结构时不制造虚假空盘或误报已计算", () => {
    render(<AstroOriginalRelationsPanel chart={{ result: { chart: { objects: [] } } }} />);
    fireEvent.click(screen.getByText(/古典接纳、互容与赤纬平行/));
    expect(screen.getAllByRole("status")).toHaveLength(4);
    expect(screen.queryByRole("table", { name: "接纳表" })).toBeNull();
  });

  it("27宿数据按月亮命宿顺序展示，缺数据不替换成二十八宿均分", () => {
    const houses = Array.from({ length: 27 }, (_, i) => ({
      id: i === 0 ? "娄" : i === 1 ? "胃" : i === 3 ? "毕" : `宿${i}`,
      relation: i === 0 ? "命" : "荣",
      category: "急速", planets: i === 0 ? ["Moon"] : i === 1 ? ["Sun"] : [],
      sixhouse: i === 3 ? "意" : null,
    }));
    render(<AstroOriginalRelationsPanel chart={{
      result: {
        receptions: { normal: [], abnormal: [] }, mutuals: { normal: [], abnormal: [] },
        declParallel: { parallel: [], contraParallel: {} },
        guoStarSect: { houses },
      },
    }} />);
    fireEvent.click(screen.getByText(/古典接纳、互容与赤纬平行/));
    const table = screen.getByRole("table", { name: "郭氏二十七宿命宿关系表" });
    expect(table.querySelectorAll("tbody tr")).toHaveLength(27);
    expect(table.textContent).toContain("娄");
    expect(table.textContent).toContain("Moon");
    expect(table.textContent).toContain("毕");
  });

  it("旧合盘板缺失两张真实星盘时不退回内置示例，未核准模式不可交互", () => {
    const view = render(<SynastryBoard chart={{ result: { inner: { positions: [] }, outer: { positions: [] } } }} />);
    expect(screen.getByRole("status").textContent).toContain("不能用固定行星");
    view.rerender(<SynastryBoard chart={{
      result: {
        inner: { positions: [{ id: "Sun", lon: 10 }, { id: "Moon", lon: 87 }] },
        outer: { positions: [{ id: "Sun", lon: 91 }, { id: "Moon", lon: 168 }] },
      },
    }} />);
    expect(screen.getByRole("img", { name: "合盘星图轮盘" })).toBeTruthy();
    expect((screen.getByRole("tab", { name: "影响盘" }) as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByRole("tab", { name: "关系量化" }) as HTMLButtonElement).disabled).toBe(false);
  });
});
