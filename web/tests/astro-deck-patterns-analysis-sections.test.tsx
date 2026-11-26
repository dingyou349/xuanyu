import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { DeckPatternsTab } from "../src/renderers/deck/DeckPatternsTab";
import analysisFixture from "./fixtures/astroextra-original-source-oracle.json";

// 「格局」页签全量分析：与原版 AstroAnalysisLab 同区同标签同序。
// 数据源 1 = astroextra/analysis（真实金标 fixture 的 base 案），数据源 2 = buildPatternOverview。
// 断言原版 14 个区块的标签全部出现，且顺序与原版 render() 一致；不出现占位泛述。

const bridge = vi.hoisted(() => ({ universal: vi.fn() }));
vi.mock("../src/platform/tauriBridge", () => ({
  invokeUniversalBackendRpc: bridge.universal,
  isTauri: () => false,
  invokeRustBackend: vi.fn(),
  calculateChartNative: vi.fn(),
}));

// 金标 astroextra/analysis：base 变体的真实 data（patterns/古典格局/分布/Almuten/恒星… 全 14 键）。
const analysisData = (analysisFixture as any).analysis.cases.find((c: any) => c.variant === "base").data;

// 真实盘外壳：objects / mutuals / receptions / aspects 齐备，供 buildPatternOverview 产出四卡。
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

describe("格局页签 · 全量分析区块（对齐原版 AstroAnalysisLab）", () => {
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
    // 真实埃及历 / 参照星 / 行星时值日星 同现（证明 14 键逐块接线）
    expect(text).toContain("上升十分宫");
    expect(text).toContain("值日星");
    expect(text).toContain("参照星定位");
  });
});