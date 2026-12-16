import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("../src/direction/astroPredictiveNativeRpc", () => ({ invokeAstroPredictiveNative: invoke }));
vi.mock("../src/ai/original/astro/derivedAstroSnapshot", () => ({ saveDerivedAstroSnapshot: vi.fn() }));
vi.mock("../src/renderers/astro/AstroWheel", () => ({ AstroWheel: () => <div>轮盘</div> }));
vi.mock("../src/renderers/deck/DeckPatternsTab", () => ({
  DeckPatternsTab: ({ chartData }: any) => <div>格局时刻 {chartData.params.time}</div>,
}));

import { AuxiliaryDerivedChartPanel } from "../src/renderers/auxiliary/AuxiliaryDerivedChartPanel";
import { AuxiliaryChartBoard } from "../src/renderers/auxiliary/AuxiliaryChartBoard";
import { resetStudioPreferencesForTest } from "../src/hooks/useStudioPreferences";

const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", lat: 30, lon: 120, hsys: 1, zodiacal: 0 };
const chartFor = (p: typeof params) => ({ kind: "astrology", params: p, result: { chart: {
  objects: [{ id: "Sun", lon: 280 }], houses: [{ id: "House1", lon: 0 }],
} } });
const resultFor = (p: typeof params) => ({ chart: { params: p, chart: {
  objects: [{ id: "Sun", lon: 280 }], houses: [{ id: "House1", lon: 0 }],
} } });

beforeEach(() => { resetStudioPreferencesForTest({ auxiliary: { mode: "pro", pinned: true } }); });
afterEach(() => { cleanup(); vi.resetAllMocks(); });

describe("分盘右侧页签", () => {
  it("切换两张分盘后分别保留右侧页签，返回时沿用已有结果", async () => {
    invoke.mockImplementation(async (_endpoint, payload) => resultFor(payload.params));
    const chart = chartFor(params);
    const view = render(<AuxiliaryChartBoard chart={chart} variant="thirteen" />);
    fireEvent.click(await screen.findByRole("tab", { name: "完整古典 8 页" }));
    fireEvent.click(await screen.findByRole("tab", { name: "格局" }));
    view.rerender(<AuxiliaryChartBoard chart={chart} variant="twelve" />);
    await waitFor(() => expect(invoke.mock.calls.some(([, request]) => request.method === "chart12")).toBe(true));
    fireEvent.click(await screen.findByRole("tab", { name: "完整古典 8 页" }));
    fireEvent.click(await screen.findByRole("tab", { name: "相位" }));
    const calls = invoke.mock.calls.length;
    view.rerender(<AuxiliaryChartBoard chart={chart} variant="thirteen" />);
    await waitFor(() => expect(screen.getByRole("tab", { name: "格局" })).toHaveAttribute("aria-selected", "true"));
    expect(screen.getByText("格局时刻 12:00:00")).toBeVisible();
    expect(invoke).toHaveBeenCalledTimes(calls);
    view.rerender(<AuxiliaryChartBoard chart={chart} variant="twelve" />);
    await waitFor(() => expect(screen.getByRole("tab", { name: "相位" })).toHaveAttribute("aria-selected", "true"));
    expect(invoke).toHaveBeenCalledTimes(calls);
  });
  it("重算期间隐藏旧结果，完成后保留已选的格局页", async () => {
    let finish!: (result: unknown) => void;
    invoke.mockResolvedValueOnce(resultFor(params)).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const chart = chartFor(params);
    const view = render(<AuxiliaryDerivedChartPanel method="chart13" chart={chart} chartParams={params} sourceChart={chart} />);
    fireEvent.click(await screen.findByRole("tab", { name: "完整古典 8 页" }));
    fireEvent.click(await screen.findByRole("tab", { name: "格局" }));
    expect(screen.getByText("格局时刻 12:00:00")).toBeVisible();

    const next = { ...params, time: "12:04:00" };
    const nextChart = chartFor(next);
    view.rerender(<AuxiliaryDerivedChartPanel method="chart13" chart={nextChart} chartParams={next} sourceChart={nextChart} />);
    await waitFor(() => expect(invoke).toHaveBeenCalledTimes(2));
    expect(screen.queryByText("格局时刻 12:00:00")).toBeNull();
    await act(async () => finish(resultFor(next)));
    expect(await screen.findByRole("tab", { name: "格局" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("格局时刻 12:04:00")).toBeVisible();
  });
});
