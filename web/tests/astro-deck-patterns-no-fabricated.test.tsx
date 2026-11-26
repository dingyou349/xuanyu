import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { DeckPatternsTab } from "../src/renderers/deck/DeckPatternsTab";
import { AstroInfoDeck } from "../src/renderers/AstroInfoDeck";

// 「格局」页签：元素/三形态按真实行星计数；几何格局必须来自原生
// astroextra/analysis 的 patterns（detect_patterns 真实返回），缺盘/失败显式未取数。
// 严禁保留「格局检测未接入」这类过期占位，也严禁本地近似检测或固定泛述评估。

const bridge = vi.hoisted(() => ({ universal: vi.fn() }));

vi.mock("../src/platform/tauriBridge", () => ({
  invokeUniversalBackendRpc: bridge.universal,
  isTauri: () => false,
  invokeRustBackend: vi.fn(),
  calculateChartNative: vi.fn(),
}));

/** 真实盘外壳（params 齐备：date/time/zone/lat/lon）。 */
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

describe("格局页签只输出真实盘面数据或明确未取数", () => {
  it("无当前盘参数时显式未取数，不再显示『格局检测未接入』占位", () => {
    render(
      <DeckPatternsTab
        elements={{ 火: 3, 土: 2, 风: 1, 水: 1 }}
        modalities={{ 基本: 2, 固定: 3, 变动: 2 }}
      />
    );
    expect(screen.getByText(/未取数/)).toBeTruthy();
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
      />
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
      />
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
      />
    );
    await waitFor(() => expect(screen.getByText(/大三角/)).toBeTruthy());
    const call = bridge.universal.mock.calls[0] as any[];
    expect(call[0]).toBe("astroextra/analysis");
    expect(call[1]).toMatchObject({
      date: "2000-01-01", time: "12:00:00", zone: "+08:00", lat: 39.9, lon: 116.4,
      hsys: 1, zodiacal: 0,
    });
    // 只展示引擎返回的原始 points（中文名来自静态星名表，不改 points 本身）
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
      />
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
      />
    );
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("本地预测服务不可达"));
    first.unmount();

    bridge.universal.mockResolvedValueOnce({ ResultCode: 0, Result: {} });
    render(
      <DeckPatternsTab
        elements={{ 火: 1, 土: 1, 风: 1, 水: 1 }}
        modalities={{ 基本: 1, 固定: 2, 变动: 1 }}
        chartData={CHART_DATA}
      />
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
