import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";

const { calculateChartNative } = vi.hoisted(() => ({ calculateChartNative: vi.fn() }));
vi.mock("../src/platform/tauriBridge", () => ({
  calculateChartNative,
  invokeUniversalBackendRpc: vi.fn(async () => ({ ResultCode: 0, Result: {} })),
  isTauri: () => false,
}));

import { AuxiliaryChartBoard } from "../src/renderers/auxiliary/AuxiliaryChartBoard";
import { writeAstroWheelVisualStyle } from "../src/renderers/astro/astroWheelVisualStore";
import { saveUranianDisplay } from "../src/ai/original/astro/UranianDialStyle";
import { resetStudioPreferencesForTest } from "../src/hooks/useStudioPreferences";

const birth = { date: "2000-01-01", time: "12:00:00", zone: "+08:00", latitude: 39, longitude: 116 };
const natal = { kind: "astrology", params: birth, result: { chart: { objects: [
  { id: "Sun", lon: 280.02911295600705 }, { id: "Moon", lon: 219.30803516721312 },
  { id: "North Node", lon: 125.05829715315349 },
  { id: "Asc", lon: 10.25388136366061, ra: 6.67486782524134 }, { id: "MC", lon: 275.62626709832205 },
] } } };
const quant = { result: { tnp: [{ id: "Cupido", lon: 20 }] } };
const chooseFrame = async (label: string) => {
  fireEvent.click(screen.getByRole("combobox", { name: "六宫框选择" }));
  const option = await screen.findByRole("option", { name: label });
  fireEvent.pointerDown(option, { pointerType: "mouse" });
  fireEvent.click(option);
};

describe("量化六宫框与参考端点集", () => {
  beforeEach(() => {
    localStorage.clear(); sessionStorage.clear(); calculateChartNative.mockReset();
    resetStudioPreferencesForTest({ auxiliary: { mode: "pro", pinned: true } });
    writeAstroWheelVisualStyle("classical");
    saveUranianDisplay({ showHouseFrames: true });
    calculateChartNative.mockImplementation(async ({ kind }: any) => kind === "germany" ? quant : natal);
  });
  it("等待本命盘时保持默认子午局，并把量化结果的虚星加入落宫表", async () => {
    let finish!: (value: unknown) => void;
    const pending = new Promise(resolve => { finish = resolve; });
    calculateChartNative.mockImplementation(({ kind, name }: any) => name === "六宫框本命点" ? pending :
      Promise.resolve(kind === "germany" ? quant : natal));
    const chart = {
      kind: "germany",
      params: { date: "2000-01-01", time: "12:00:00", zone: "+08:00", latitude: 39, longitude: 116 },
      result: { tnp: [{ id: "Cupido", lon: 20 }], midpoints: [], aspects: {} },
    };
    render(<AuxiliaryChartBoard chart={chart} variant="quant" />);
    fireEvent.click(screen.getByRole("tab", { name: "六宫框" }));
    expect(screen.getByText(/正在计算六宫框/)).toBeVisible();

    await act(async () => finish(natal));

    expect(await screen.findByRole("img", { name: "子午局六宫框轮盘" })).toBeVisible();
    const cupido = within(screen.getByRole("table")).getByText("丘比特").closest("tr")!;
    expect(cupido.cells[1].textContent).toContain("20°00′");
    expect(cupido.cells[2].textContent).toBe("1宫·角");
  });

  it("缩略全览同时展示六个实际框，并保留当前框的落宫表", async () => {
    const chart = { kind: "astrology", params: birth, result: { chart: { objects: [
      { id: "Sun", lon: 280 }, { id: "Moon", lon: 219 }, { id: "North Node", lon: 125 },
      { id: "Asc", lon: 10, ra: 6.67486782524134 }, { id: "MC", lon: 275.62626709832205 },
    ] } } };
    render(<AuxiliaryChartBoard chart={chart} variant="quant" />);
    fireEvent.click(screen.getByRole("tab", { name: "六宫框" }));
    await screen.findByRole("img", { name: "子午局六宫框轮盘" });
    fireEvent.click(screen.getByText("十二宫头真实黄经"));
    const before = screen.getByText(/^2 宫头：/).textContent;
    expect(before).toBeTruthy();
    await chooseFrame("太阳局");
    expect(screen.getByRole("img", { name: "太阳局六宫框轮盘" })).toBeVisible();
    expect(screen.getByText(/^2 宫头：/).textContent).not.toBe(before);
    expect(within(screen.getByRole("table")).getByText("太阳").closest("tr")!.cells[2].textContent).toBe("4宫·角");
    fireEvent.click(screen.getByRole("switch", { name: "缩略全览（六框小轮）" }));
    for (const label of ["子午局", "上升局", "太阳局", "月亮局", "交点局", "地球局"]) {
      expect(screen.getByRole("img", { name: `${label}六宫框轮盘` })).toBeVisible();
    }
    const sun = within(screen.getByRole("table")).getByText("太阳").closest("tr")!;
    expect(sun.cells[2].textContent).toBe("4宫·角");
  });

  it("缩略轮的星体和虚星随主题取色，缩放后虚星笔画仍清晰", async () => {
    saveUranianDisplay({ showHouseFrames: true });
    const chart = { kind: "astrology", params: birth, result: { chart: { objects: [
      { id: "Sun", lon: 280 }, { id: "Moon", lon: 219 }, { id: "North Node", lon: 125 },
      { id: "Asc", lon: 10, ra: 6.67486782524134 }, { id: "MC", lon: 275.62626709832205 },
      { id: "Cupido", lon: 20 },
    ] } } };
    render(<AuxiliaryChartBoard chart={chart} variant="quant" />);
    fireEvent.click(screen.getByRole("tab", { name: "六宫框" }));
    await screen.findByRole("img", { name: "子午局六宫框轮盘" });
    fireEvent.click(screen.getByRole("switch", { name: "缩略全览（六框小轮）" }));
    const wheel = screen.getByRole("img", { name: "子午局六宫框轮盘" });
    const titles = Array.from(wheel.querySelectorAll("title"));
    const sunGroup = titles.find(title => title.textContent?.includes("太阳"))!.parentElement!;
    const sunGlyph = sunGroup.querySelector('[data-planet-id="Sun"]')!;
    const cupidoGroup = titles.find(title => title.textContent?.includes("丘比特"))!.parentElement!;
    const cupidoGlyph = cupidoGroup.querySelector('[data-planet-id="Cupido"]')!;
    expect(wheel.style.color).toContain("--xy-text");
    expect(sunGlyph).toHaveAttribute("fill", "currentColor");
    expect(sunGlyph).toHaveAttribute("data-glyph-size");
    expect(cupidoGlyph).toHaveAttribute("fill", "currentColor");
    expect(cupidoGlyph).toHaveAttribute("data-glyph-size");
  });

  it("缩略轮随桌面可用空间放大，并限制最大尺寸", async () => {
    let resizeOverview: ((width: number, height: number) => void) | undefined;
    class TestResizeObserver {
      constructor(private callback: ResizeObserverCallback) {}
      observe(target: Element) {
        if (target.classList.contains("aux-six-house-overview")) {
          resizeOverview = (width, height) => this.callback(
            [{ target, contentRect: { width, height } } as ResizeObserverEntry],
            this as unknown as ResizeObserver,
          );
        }
      }
      unobserve() {}
      disconnect() {}
    }
    vi.stubGlobal("ResizeObserver", TestResizeObserver);
    try {
      saveUranianDisplay({ showHouseFrames: true });
      const chart = { kind: "astrology", params: birth, result: { chart: { objects: [
        { id: "Sun", lon: 280 }, { id: "Moon", lon: 219 }, { id: "North Node", lon: 125 },
        { id: "Asc", lon: 10, ra: 6.67486782524134 }, { id: "MC", lon: 275.62626709832205 },
      ] } } };
      render(<AuxiliaryChartBoard chart={chart} variant="quant" />);
      fireEvent.click(screen.getByRole("tab", { name: "六宫框" }));
      await screen.findByRole("img", { name: "子午局六宫框轮盘" });
      fireEvent.click(screen.getByRole("switch", { name: "缩略全览（六框小轮）" }));
      expect(resizeOverview).toBeTypeOf("function");
      act(() => resizeOverview!(632, 1200));
      expect(screen.getByRole("img", { name: "子午局六宫框轮盘" })).toHaveAttribute("viewBox", "0 0 300 300");
      act(() => resizeOverview!(1200, 1500));
      expect(screen.getByRole("img", { name: "子午局六宫框轮盘" })).toHaveAttribute("viewBox", "0 0 420 420");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("六宫框页签作为一级视图常驻可见，不因关闭盘面六宫框线开关而隐藏", () => {
    const chart = { kind: "astrology", params: {}, result: { chart: { objects: [
      { id: "Sun", lon: 280 }, { id: "Moon", lon: 219 }, { id: "North Node", lon: 125 },
      { id: "Asc", lon: 10, ra: 6.67486782524134 }, { id: "MC", lon: 275.62626709832205 },
    ] } } };
    render(<AuxiliaryChartBoard chart={chart} variant="quant" />);
    fireEvent.click(screen.getByRole("tab", { name: "六宫框" }));
    act(() => { saveUranianDisplay({ showHouseFrames: false }); });
    expect(screen.getByRole("tab", { name: "六宫框" })).toBeVisible();
    expect(screen.getByTestId("aux-sixhouses-studio")).toBeVisible();
    act(() => { saveUranianDisplay({ showHouseFrames: true }); });
    expect(screen.getByRole("tab", { name: "六宫框" })).toBeVisible();
  });

  it("即使盘面六宫框线开关关闭，刷新后仍可直接恢复六宫框页签", () => {
    const chart = { kind: "astrology", params: {}, result: { chart: { objects: [] } } };
    saveUranianDisplay({ showHouseFrames: false });
    sessionStorage.setItem("xuanyu.auxiliary.topTab", "sixhouses");
    render(<AuxiliaryChartBoard chart={chart} variant="quant" />);
    expect(screen.getByRole("tab", { name: "六宫框" })).toBeVisible();
    expect(screen.getByRole("tab", { name: "六宫框" })).toHaveAttribute("aria-selected", "true");
    expect(sessionStorage.getItem("xuanyu.auxiliary.topTab")).toBe("sixhouses");
  });
});
