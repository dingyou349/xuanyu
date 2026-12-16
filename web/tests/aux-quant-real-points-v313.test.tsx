import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const { calculateChartNative, rpc } = vi.hoisted(() => ({ calculateChartNative: vi.fn(), rpc: vi.fn() }));
vi.mock("../src/platform/tauriBridge", () => ({
  calculateChartNative,
  invokeUniversalBackendRpc: rpc,
  isTauri: () => false,
}));

import { AuxiliaryChartBoard } from "../src/renderers/auxiliary/AuxiliaryChartBoard";
import { resetStudioPreferencesForTest } from "../src/hooks/useStudioPreferences";

resetStudioPreferencesForTest({ auxiliary: { mode: "pro", pinned: true } });
afterEach(() => { cleanup(); vi.resetAllMocks(); resetStudioPreferencesForTest({ auxiliary: { mode: "pro", pinned: true } }); });

describe("辅盘量化的真实本命位置", () => {
  it("补取本命后用真实星位绘制转盘，跨 0° 的中点仍可被游标选中", async () => {
    calculateChartNative.mockResolvedValue({
      result: { chart: { objects: [
        { id: "Sun", lon: 178 },
        { id: "Moon", lon: 180 },
        { id: "Invalid" },
      ] } },
    });
    const chart = {
      kind: "germany",
      params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 },
      result: { midpoints: [], aspects: {}, tnp: [] },
    };
    render(<AuxiliaryChartBoard chart={chart} variant="quant" />);

    // The reference opens on planetary midpoints, not the 90° dial.
    expect(screen.getByLabelText("中点列表")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "90°中点盘" }));
    const dial = await screen.findByRole("img", { name: "量化折叠盘" });
    expect(dial.querySelector("title")?.textContent).toContain("本命");
    expect(screen.getByText(/太阳 \/ 月亮 · 1\.00°/)).toBeTruthy();
    expect(screen.queryByText(/没有可用的本命星体位置/)).toBeNull();
    expect(screen.queryByText(/Invalid/)).toBeNull();
  });

  it("图形星历使用补取的本命星位绘制参考线", async () => {
    calculateChartNative.mockResolvedValue({
      result: { chart: { objects: [ { id: "Sun", lon: 178 }, { id: "Moon", lon: 180 } ] } },
    });
    rpc.mockResolvedValue({ ResultCode: 0, Result: { dailyPositions: [
      { date: "2026-01-01", positions: { Sun: { lon: 280 } } },
      { date: "2026-01-02", positions: { Sun: { lon: 281 } } },
    ] } });
    const { container } = render(<AuxiliaryChartBoard chart={{
      kind: "germany",
      params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 },
      result: { midpoints: [], aspects: {}, tnp: [] },
    }} variant="quant" />);
    fireEvent.click(screen.getByRole("tab", { name: "图形星历" }));
    expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({ fullAstrology: true }));
    // SVG titles are nested under text elements; getByTitle only finds titles
    // directly under an SVG, so inspect the rendered labels themselves.
    await waitFor(() => {
      const labels = Array.from(container.querySelectorAll("svg title"), node => node.textContent);
      expect(labels).toContain("太阳（本命）");
      expect(labels).toContain("月亮（本命）");
    });
  });

  it("切换命盘时忽略晚返回的旧本命结果", async () => {
    let resolveFirst!: (value: any) => void;
    const first = new Promise<any>((resolve) => { resolveFirst = resolve; });
    calculateChartNative.mockReturnValueOnce(first).mockResolvedValueOnce({
      result: { chart: { objects: [{ id: "Moon", lon: 180 }] } },
    });
    rpc.mockResolvedValue({ ResultCode: 0, Result: { dailyPositions: [
      { date: "2026-01-01", positions: { Sun: { lon: 280 } } },
      { date: "2026-01-02", positions: { Sun: { lon: 281 } } },
    ] } });
    const chart = (date: string) => ({ kind: "germany", params: {
      date, time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120,
    }, result: { midpoints: [], aspects: {}, tnp: [] } });
    const { container, rerender } = render(<AuxiliaryChartBoard chart={chart("1990-01-01")} variant="quant" />);
    fireEvent.click(screen.getByRole("tab", { name: "图形星历" }));
    rerender(<AuxiliaryChartBoard chart={chart("1991-01-01")} variant="quant" />);
    await waitFor(() => expect(Array.from(container.querySelectorAll("svg title"), node => node.textContent)).toContain("月亮（本命）"));
    await act(async () => resolveFirst({ result: { chart: { objects: [{ id: "Sun", lon: 178 }] } } }));
    const labels = Array.from(container.querySelectorAll("svg title"), node => node.textContent);
    expect(labels).toContain("月亮（本命）");
    expect(labels).not.toContain("太阳（本命）");
  });
});
