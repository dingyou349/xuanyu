import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const bridge = vi.hoisted(() => ({
  universal: vi.fn(),
  chart: vi.fn(),
  rust: vi.fn(),
}));

vi.mock("../src/platform/tauriBridge", () => ({
  invokeUniversalBackendRpc: bridge.universal,
  calculateChartNative: bridge.chart,
  invokeRustBackend: bridge.rust,
  isTauri: () => false,
}));

import { DeckPatternsTab } from "../src/renderers/deck/DeckPatternsTab";
import { AstroInfoDeck } from "../src/renderers/astro/AstroInfoDeck";
import { ChartDisplayOptions } from "../src/renderers/astroSettings/ChartDisplayOptions";
import { __resetClassicalGlobalsCacheForTest } from "../src/renderers/astroClassical/classicalChartGlobals.js";
import analysisFixture from "./fixtures/astroextra-original-source-oracle.json";

describe("格局页签 · 全量分析区块（对齐原版 AstroAnalysisLab）", () => {
  const analysisData = (analysisFixture as any).analysis.cases.find((c: any) => c.variant === "base").data;

  const objects = [
    { id: "Sun", lon: 280.4744, sign: "Capricorn", house: "House10", ruleHouses: ["House5"], selfDignity: [], aboveHorizon: true, feral: false, lonspeed: 1.0195 },
    { id: "Moon", lon: 328.7886, sign: "Aquarius", house: "House11", ruleHouses: ["House4"], selfDignity: ["face"], aboveHorizon: true, feral: false, lonspeed: 13.4042 },
    { id: "Mercury", lon: 295.76, sign: "Capricorn", house: "House10", ruleHouses: ["House3", "House6"], selfDignity: [], aboveHorizon: true, feral: true, lonspeed: -0.2288 },
    { id: "Venus", lon: 306.2631, sign: "Aquarius", house: "House11", ruleHouses: ["House2", "House7"], selfDignity: ["face"], aboveHorizon: true, feral: false, lonspeed: -0.1163 },
    { id: "Mars", lon: 249.7655, sign: "Sagittarius", house: "House9", ruleHouses: ["House1", "House8"], selfDignity: [], aboveHorizon: true, feral: false, lonspeed: 0.7036 },
    { id: "Jupiter", lon: 95.1937, sign: "Cancer", house: "House4", ruleHouses: ["House9", "House12"], selfDignity: ["exalt"], aboveHorizon: false, feral: false, lonspeed: -0.1347 },
    { id: "Saturn", lon: 285.6181, sign: "Capricorn", house: "House10", ruleHouses: ["House10", "House11"], selfDignity: ["ruler"], aboveHorizon: true, feral: false, lonspeed: 0.1182 },
    { id: "North Node", lon: 318.4526, sign: "Aquarius", house: "House11", ruleHouses: [], selfDignity: [], aboveHorizon: true, feral: false, lonspeed: -0.053 },
    { id: "South Node", lon: 138.4526, sign: "Leo", house: "House5", ruleHouses: [], selfDignity: [], aboveHorizon: false, feral: false, lonspeed: -0.053 },
  ];

  const CHART_DATA = {
    params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 39.9, longitude: 116.4, hsys: 1 },
    result: {
      params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 39.9, longitude: 116.4, hsys: 1 },
      isDiurnal: true,
      chart: { isDiurnal: true, hsys: 1, objects },
      mutuals: { normal: [{ planetA: { id: "Venus", rulerShip: ["dayTrip", "term"] }, planetB: { id: "Saturn", rulerShip: ["ruler", "dayTrip"] } }], abnormal: [] },
      receptions: { normal: [{ beneficiary: "Jupiter", supplier: "Moon", beneficiaryDignity: ["exalt"], supplierRulerShip: ["ruler"] }], abnormal: [] },
      aspects: { normalAsp: { Jupiter: { Applicative: [{ id: "Moon", asp: 120, orb: 6.405 }], Separative: [], Exact: [], None: [] } } },
    },
  };

  beforeEach(() => {
    vi.resetAllMocks();
    bridge.universal.mockResolvedValue({ ResultCode: 0, Result: analysisData });
  });

  it("渲染原版全部 14 区块标签，且顺序与原版 render() 一致", async () => {
    render(<DeckPatternsTab elements={{ 火: 3, 土: 2, 风: 1, 水: 1 }} modalities={{ 基本: 2, 固定: 3, 变动: 2 }} chartData={CHART_DATA} />);
    await waitFor(() => expect(screen.getAllByText(/T 三角/).length).toBeGreaterThan(0));
    const text = document.body.textContent || "";
    const order = [
      "相位格局", "古典格局", "大势格局 · 龙脉", "皇室伴寝 · 东升西没", "吉凶格局", "心性智识 · 月水",
      "相位动态", "偶然尊贵", "分布权重", "Almuten 与古典得分", "逐题主星", "行星时",
      "埃及历法", "气质评估", "阿拉伯点", "恒星触发", "参照星定位",
    ];
    let prev = -1;
    for (const label of order) {
      const at = text.indexOf(label);
      expect(at, `缺少区块「${label}」`).toBeGreaterThanOrEqual(0);
      expect(at, `区块顺序错位「${label}」`).toBeGreaterThan(prev);
      prev = at;
    }
  });

  it("古典格局优势相位源自真实 overcoming（凌驾 + 压制判词），非占位", async () => {
    render(<DeckPatternsTab elements={{ 火: 3, 土: 2, 风: 1, 水: 1 }} modalities={{ 基本: 2, 固定: 3, 变动: 2 }} chartData={CHART_DATA} />);
    await waitFor(() => expect(screen.getByText(/优势相位/)).toBeTruthy());
    const text = document.body.textContent || "";
    expect(text).toContain("凌驾");
    expect(text).toContain("三分压制");
    expect(text).toContain("六分压制");
    expect(text).not.toContain("未检出古典格局");
    expect(text).toContain("上升十分宫");
    expect(text).toContain("值日星");
    expect(text).toContain("参照星定位");
  });
});

describe("格局页签只输出真实盘面数据或明确未取数", () => {
  const CHART_DATA = {
    result: {
      isDiurnal: true,
      chart: {
        objects: [
          { id: "Sun", lon: 15, sign: "Aries", signlon: 15 },
          { id: "Moon", lon: 45, sign: "Taurus", signlon: 15 },
          { id: "Mars", lon: 100, sign: "Cancer", signlon: 10 },
        ],
        houses: [],
      },
    },
    params: {
      date: "2000-01-01", time: "12:00:00", zone: "+08:00",
      latitude: 39.9, longitude: 116.4, hsys: 1, zodiacal: 0,
    },
  };

  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("无当前盘参数时显式未取数，不再显示『格局检测未接入』占位", () => {
    render(
      <DeckPatternsTab
        elements={{ 火: 3, 土: 2, 风: 1, 水: 1 }}
        modalities={{ 基本: 2, 固定: 3, 变动: 2 }}
      />,
    );
    expect(screen.getByText(/暂无数据/)).toBeTruthy();
    expect(screen.queryByText(/格局检测未接入/)).toBeNull();
    expect(bridge.universal).not.toHaveBeenCalled();
    const txt = document.body.textContent || "";
    for (const ghost of [
      "四轴交角力量分布",
      "宫位能级权衡",
      "星盘能量格局评估",
    ]) {
      expect(txt, `不得出现无数据泛述: ${ghost}`).not.toContain(ghost);
    }
  });

  it("元素与三形态按真实行星计数渲染", () => {
    render(
      <DeckPatternsTab
        elements={{ 火: 3, 土: 2, 风: 1, 水: 1 }}
        modalities={{ 基本: 2, 固定: 3, 变动: 2 }}
      />,
    );
    expect(screen.getByText("火")).toHaveTextContent("火 3");
    expect(screen.getByText("土")).toHaveTextContent("土 2");
    expect(screen.getByText("风")).toHaveTextContent("风 1");
    expect(screen.getByText("水")).toHaveTextContent("水 1");
    expect(screen.getAllByText(/共 7 颗已计入星体/).length).toBeGreaterThan(0);
    expect(screen.getByText("基本")).toHaveTextContent("基本 2");
    expect(screen.getByText("固定")).toHaveTextContent("固定 3");
    expect(screen.getByText("变动")).toHaveTextContent("变动 2");
  });

  it("盘面没有任何已计入星体时给出明确空值而非零值伪统计", () => {
    render(
      <DeckPatternsTab
        elements={{ 火: 0, 土: 0, 风: 0, 水: 0 }}
        modalities={{ 基本: 0, 固定: 0, 变动: 0 }}
      />,
    );
    expect(screen.getAllByText(/无已计入星体/).length).toBeGreaterThan(0);
    expect(document.body.textContent || "").not.toContain("共 0 颗");
  });

  it("用 chartParamsForAnalysis 的真实参数请求 astroextra/analysis，并原样渲染 patterns", async () => {
    bridge.universal.mockResolvedValue({
      ResultCode: 0,
      Result: {
        patterns: [
          { type: "grand_trine", label: "Grand Trine", points: ["Sun", "Moon", "Mars"] },
          { type: "stellium_sign", label: "Sign Stellium", sign: "Aries", points: ["Sun", "Mercury", "Venus"] },
        ],
      },
      completeModuleAvailable: false,
    });
    render(
      <DeckPatternsTab
        elements={{ 火: 3, 土: 2, 风: 1, 水: 1 }}
        modalities={{ 基本: 2, 固定: 3, 变动: 2 }}
        chartData={CHART_DATA}
      />,
    );
    await waitFor(() => expect(screen.getByText(/大三角/)).toBeTruthy());
    const call = bridge.universal.mock.calls[0] as any[];
    expect(call[0]).toBe("astroextra/analysis");
    expect(call[1]).toMatchObject({
      date: "2000-01-01", time: "12:00:00", zone: "+08:00", lat: 39.9, lon: 116.4,
      hsys: 1, zodiacal: 0,
    });
    expect(screen.getByText(/太阳、月亮、火星/)).toBeTruthy();
    expect(screen.getByText(/同座星群/)).toBeTruthy();
    expect(screen.getByText(/星座 Aries/)).toBeTruthy();
  });

  it("引擎返回空 patterns：显式『未检出』，不补造格局", async () => {
    bridge.universal.mockResolvedValue({ ResultCode: 0, Result: { patterns: [] } });
    render(
      <DeckPatternsTab
        elements={{ 火: 1, 土: 1, 风: 1, 水: 1 }}
        modalities={{ 基本: 1, 固定: 2, 变动: 1 }}
        chartData={CHART_DATA}
      />,
    );
    await waitFor(() => expect(screen.getByText(/未检出几何格局/)).toBeTruthy());
    expect(screen.queryByRole("list", { name: "几何格局检测结果" })).toBeNull();
  });

  it("服务失败或返回缺 patterns 段：显式未取数并给出原因", async () => {
    bridge.universal.mockRejectedValueOnce(new Error("本地预测服务不可达（astroextra/analysis）"));
    const first = render(
      <DeckPatternsTab
        elements={{ 火: 1, 土: 1, 风: 1, 水: 1 }}
        modalities={{ 基本: 1, 固定: 2, 变动: 1 }}
        chartData={CHART_DATA}
      />,
    );
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("计算暂未完成"));
    expect(screen.getByRole("alert").textContent).toContain("暂未就绪");
    first.unmount();

    bridge.universal.mockResolvedValueOnce({ ResultCode: 0, Result: {} });
    render(
      <DeckPatternsTab
        elements={{ 火: 1, 土: 1, 风: 1, 水: 1 }}
        modalities={{ 基本: 1, 固定: 2, 变动: 1 }}
        chartData={CHART_DATA}
      />,
    );
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("不含 patterns"));
  });

  it("AstroInfoDeck 格局页签整体接线：请求真实端点并渲染 patterns", async () => {
    bridge.universal.mockResolvedValue({
      ResultCode: 0,
      Result: { patterns: [{ type: "t_square", label: "T-Square", points: ["Sun", "Moon", "Mars"], apex: "Mars" }] },
    });
    render(<AstroInfoDeck chartData={CHART_DATA} />);
    fireEvent.click(screen.getByRole("tab", { name: "格局" }));
    await waitFor(() => expect(screen.getByText(/T 三角/)).toBeTruthy());
    expect(screen.getByText(/顶点 火星/)).toBeTruthy();
    expect(screen.getByText("火")).toHaveTextContent("火 1");
    expect(screen.getByText("土")).toHaveTextContent("土 1");
    expect(screen.getByText("水")).toHaveTextContent("水 1");
    const txt = document.body.textContent || "";
    expect(txt).not.toContain("四轴交角力量分布");
    expect(txt).not.toContain("宫位能级权衡");
    expect(txt).not.toContain("格局检测未接入");
  });
});

describe("格局空亡和恒星轨口径", () => {
  const baseChart = {
    params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 },
    result: { chart: { objects: [], houses: [] } },
  };
  const counts = { elements: { 火: 0, 土: 0, 风: 0, 水: 0 }, modalities: { 基本: 0, 固定: 0, 变动: 0 } };
  const response = (classical: boolean) => ({
    ResultCode: 0,
    Result: {
      patterns: [],
      aspectDynamics: {
        void: [{ planet: "Moon", mode: classical ? "classical" : "sign", window: classical ? 30 : 14 }],
      },
    },
  });

  beforeEach(() => {
    localStorage.clear();
    __resetClassicalGlobalsCacheForTest();
    vi.clearAllMocks();
    bridge.universal.mockImplementation(async (_endpoint, params) => response(params.voidClassical));
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    __resetClassicalGlobalsCacheForTest();
  });

  it("空亡开关持久化，只重算格局并呈现对应结果", async () => {
    const view = render(<><ChartDisplayOptions /><DeckPatternsTab {...counts} chartData={baseChart} /></>);
    const toggle = screen.getByRole("checkbox", { name: "空亡古典义（30°内，关则按本座义）" });
    expect(toggle).not.toBeChecked();
    expect(await screen.findByText(/本座义·窗口 14°/)).toBeVisible();
    expect(bridge.universal).toHaveBeenLastCalledWith("astroextra/analysis", expect.objectContaining({ voidClassical: false }));
    fireEvent.click(toggle);
    expect(await screen.findByText(/古典义·窗口 30°/)).toBeVisible();
    expect(bridge.universal).toHaveBeenLastCalledWith("astroextra/analysis", expect.objectContaining({ voidClassical: true }));
    expect(bridge.chart).not.toHaveBeenCalled();
    expect(JSON.parse(localStorage.getItem("globalSetup") || "{}").voidClassical).toBe(1);
    view.unmount();
    render(<ChartDisplayOptions />);
    expect(screen.getByRole("checkbox", { name: "空亡古典义（30°内，关则按本座义）" })).toBeChecked();
  });

  it("更改口径后，迟到的旧结果不能覆盖新结果", async () => {
    const pending: Array<{ resolve: (value: unknown) => void; classical: boolean }> = [];
    bridge.universal.mockImplementation((_endpoint, params) => new Promise(resolve => pending.push({ resolve, classical: params.voidClassical })));
    render(<><ChartDisplayOptions /><DeckPatternsTab {...counts} chartData={baseChart} /></>);
    await waitFor(() => expect(pending).toHaveLength(1));
    fireEvent.click(screen.getByRole("checkbox", { name: "空亡古典义（30°内，关则按本座义）" }));
    await waitFor(() => expect(pending).toHaveLength(2));
    pending[1].resolve(response(true));
    expect(await screen.findByText(/古典义·窗口 30°/)).toBeVisible();
    pending[0].resolve(response(false));
    await waitFor(() => expect(screen.getByText(/古典义·窗口 30°/)).toBeVisible());
    expect(screen.queryByText(/本座义·窗口 14°/)).toBeNull();
  });

  it("恒星轨优先使用盘参数，缺省时使用全局设置", async () => {
    const { setClassicalChartGlobal } = await import("../src/renderers/astroClassical/classicalChartGlobals.js");
    setClassicalChartGlobal("fixedStarOrb", 3);
    setClassicalChartGlobal("fixedStarOrbMode", "byMagnitude");
    const view = render(<DeckPatternsTab {...counts} chartData={baseChart} />);
    await waitFor(() => expect(bridge.universal).toHaveBeenLastCalledWith("astroextra/analysis", expect.objectContaining({ fixedStarOrb: 3, fixedStarOrbMode: "byMagnitude" })));
    view.rerender(<DeckPatternsTab {...counts} chartData={{ ...baseChart, params: { ...baseChart.params, starOrb: 1.5, starOrbMode: "flat" } }} />);
    await waitFor(() => {
      const request = bridge.universal.mock.calls.at(-1)?.[1];
      expect(request.fixedStarOrb).toBe(1.5);
      expect(request.fixedStarOrbMode).toBeUndefined();
    });
  });
});
