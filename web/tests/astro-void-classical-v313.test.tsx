import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const { analysis, chart } = vi.hoisted(() => ({ analysis: vi.fn(), chart: vi.fn() }));
vi.mock("../src/platform/tauriBridge", () => ({
  invokeUniversalBackendRpc: analysis,
  calculateChartNative: chart,
  isTauri: () => false,
}));
import { ChartDisplayOptions } from "../src/renderers/astroSettings/ChartDisplayOptions";
import { DeckPatternsTab } from "../src/renderers/deck/DeckPatternsTab";
import { __resetClassicalGlobalsCacheForTest } from "../src/renderers/astroClassical/classicalChartGlobals.js";

const baseChart = {
  params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 },
  result: { chart: { objects: [], houses: [] } },
};
const counts = { elements: { 火: 0, 土: 0, 风: 0, 水: 0 }, modalities: { 基本: 0, 固定: 0, 变动: 0 } };
const response = (classical: boolean) => ({ ResultCode: 0, Result: { patterns: [], aspectDynamics: {
  void: [{ planet: "Moon", mode: classical ? "classical" : "sign", window: classical ? 30 : 14 }],
} } });

beforeEach(() => {
  localStorage.clear();
  __resetClassicalGlobalsCacheForTest();
  vi.clearAllMocks();
  analysis.mockImplementation(async (_endpoint, params) => response(params.voidClassical));
});
afterEach(() => { cleanup(); localStorage.clear(); __resetClassicalGlobalsCacheForTest(); });

describe("格局空亡和恒星轨口径", () => {
  it("空亡开关持久化，只重算格局并呈现对应结果", async () => {
    const view = render(<><ChartDisplayOptions /><DeckPatternsTab {...counts} chartData={baseChart} /></>);
    const toggle = screen.getByRole("checkbox", { name: "空亡古典义（30°内，关则按本座义）" });
    expect(toggle).not.toBeChecked();
    expect(await screen.findByText(/本座义·窗口 14°/)).toBeVisible();
    expect(analysis).toHaveBeenLastCalledWith("astroextra/analysis", expect.objectContaining({ voidClassical: false }));
    fireEvent.click(toggle);
    expect(await screen.findByText(/古典义·窗口 30°/)).toBeVisible();
    expect(analysis).toHaveBeenLastCalledWith("astroextra/analysis", expect.objectContaining({ voidClassical: true }));
    expect(chart).not.toHaveBeenCalled();
    expect(JSON.parse(localStorage.getItem("globalSetup") || "{}").voidClassical).toBe(1);
    view.unmount();
    render(<ChartDisplayOptions />);
    expect(screen.getByRole("checkbox", { name: "空亡古典义（30°内，关则按本座义）" })).toBeChecked();
  });

  it("更改口径后，迟到的旧结果不能覆盖新结果", async () => {
    const pending: Array<{ resolve: (value: unknown) => void; classical: boolean }> = [];
    analysis.mockImplementation((_endpoint, params) => new Promise(resolve => pending.push({ resolve, classical: params.voidClassical })));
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
    await waitFor(() => expect(analysis).toHaveBeenLastCalledWith("astroextra/analysis", expect.objectContaining({ fixedStarOrb: 3, fixedStarOrbMode: "byMagnitude" })));
    view.rerender(<DeckPatternsTab {...counts} chartData={{...baseChart, params: {...baseChart.params, starOrb: 1.5, starOrbMode: "flat"}}} />);
    await waitFor(() => {
      const request = analysis.mock.calls.at(-1)?.[1];
      expect(request.fixedStarOrb).toBe(1.5);
      expect(request.fixedStarOrbMode).toBeUndefined();
    });
  });
});
