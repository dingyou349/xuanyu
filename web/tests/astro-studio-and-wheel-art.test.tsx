import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { AstroWheelArtChart } from "../src/renderers/astro/AstroWheelArtChart";
import { ZODIAC_SIGNS } from "../src/renderers/astro/astroConstants";
import { writeAstroWheelVisualStyle } from "../src/renderers/astro/astroWheelVisualStore";
import { AstroStudio, type AstroStudioProps } from "../src/renderers/astro/AstroStudio";
import { DEFAULT_ASTRO_SETTINGS } from "../src/renderers/astro/AstroSettingsSidebar";
import type { Chart } from "../src/types";

describe("占星工作台方盘与原版语义", () => {
  const chart = {
    result: {
      chart: {
        objects: [
          { id: "Asc", sign: "Taurus", lon: 35, signlon: 5 },
          { id: "MC", sign: "Aquarius", lon: 310, signlon: 10 },
          { id: "Sun", sign: "Taurus", lon: 42.4999999, signlon: 12.4999999, lonspeed: -1 },
          { id: "Moon", sign: "Taurus", lon: 48, signlon: 18 },
        ],
        houses: Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: i * 30 })),
      },
      lots: [{ id: "Pars Spirit", name: "灵点", sign: "Taurus", lon: 40, signlon: 10 }],
    },
  };

  beforeEach(() => {
    localStorage.clear();
    writeAstroWheelVisualStyle("classical");
  });

  describe("原版方盘显示语义", () => {
    it("按上升星座定宫，保留上升和天顶，并按星体及阿拉伯点选择过滤", () => {
      const { container } = render(<AstroWheelArtChart chartData={chart} wheelArt="hellenistic" settings={{
        referencePalette: true, showPlanets: false, showDegrees: false, visibleStars: ["Sun"], visibleLots: ["Pars Spirit"],
      }} />);
      const first = container.querySelector('[data-house="1"]')!;
      expect(first.querySelectorAll(".wheelart-obj-item")).toHaveLength(3);
      expect(Array.from(first.querySelectorAll(".wheelart-obj-item")).map(e => e.getAttribute("title"))).toEqual([
        "上升 5°00′", "灵点 10°00′", "太阳 12°30′ 逆行",
      ]);
      expect(container.querySelector('[title="天顶 10°00′"]')).toBeTruthy();
      expect(container.querySelector('[title^="月亮"]')).toBeNull();
      expect(container.querySelector(".wheelart-roman-num")?.textContent).toBe("1");
      expect(container.querySelector(".wheelart-sign-sym")?.getAttribute("data-zodiac-sign")).toBe("Taurus");
      expect(container.querySelector(".wheelart-sign-sym svg path")).toBeTruthy();
      expect(container.querySelector(".wheelart-cusp-text")).toBeNull();
      expect(container.querySelector(".wheelart-center-box")).toBeNull();
    });

    it("南印盘保留星座格、宫号和中宫名称", () => {
      const { container } = render(<AstroWheelArtChart chartData={chart} wheelArt="southIndian" settings={{ referencePalette: true, visibleStars: ["Sun"], visibleLots: [] }} />);
      expect(container.querySelectorAll(".south-cell")).toHaveLength(12);
      expect(container.querySelector(".south-cell.is-asc")?.getAttribute("title")).toBe("金牛 · 第1宫");
      expect(container.querySelector(".south-center-box")?.textContent).toBe("命盘");
      expect(container.querySelector('[title="太阳 12°30′ 逆行"]')?.textContent).toContain("12°30′");
    });

    it("南印盘依据布局尺寸切换紧凑样式，恢复宽盘并释放观察器", () => {
      let notify: () => void = () => {};
      const disconnect = vi.fn();
      class Observer { constructor(callback: () => void) { notify = callback; } observe() {} disconnect() { disconnect(); } }
      vi.stubGlobal("ResizeObserver", Observer);
      try {
        const view = render(<AstroWheelArtChart chartData={chart} wheelArt="southIndian" settings={{ referencePalette: true }} />);
        const board = view.container.querySelector(".wheelart-board") as HTMLElement;
        let width = 544, height = 544;
        Object.defineProperty(board, "clientWidth", { configurable: true, get: () => width });
        Object.defineProperty(board, "clientHeight", { configurable: true, get: () => height });
        act(() => notify());
        expect(board.hasAttribute("data-reference-compact")).toBe(true);
        expect(board.style.getPropertyValue("--isq-cell")).toBe("136px");
        width = 830; height = 776; act(() => notify());
        expect(board.hasAttribute("data-reference-compact")).toBe(false);
        expect(board.style.getPropertyValue("--isq-cell")).toBe("194px");
        view.unmount(); expect(disconnect).toHaveBeenCalledOnce();
      } finally { vi.unstubAllGlobals(); }
    });
  });

  describe("占星工作台方盘", () => {
    it.each(["hellenistic", "medieval", "northIndian", "southIndian"] as const)("%s 保留十二宫并共享星座字形", (wheelArt) => {
      const { container } = render(<AstroWheelArtChart chartData={chart} wheelArt={wheelArt} />);
      const signs = Array.from(container.querySelectorAll("[data-house] [data-zodiac-sign]"));
      expect(signs).toHaveLength(12);
      for (const sign of ZODIAC_SIGNS) {
        const glyph = signs.find(element => element.getAttribute("data-zodiac-sign") === sign.id);
        expect(glyph).toBeTruthy();
        expect(glyph?.querySelector("svg path")).toBeTruthy();
      }
      const firstHouse = container.querySelector('[data-house="1"]');
      expect(firstHouse).toHaveAttribute("data-angular", "true");
      expect(firstHouse?.querySelector("[data-zodiac-sign]")).toHaveAttribute("data-zodiac-sign", "Aries");
    });

    it("密集宫位展开时保留全部星体和判读入口", () => {
      const objects = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"]
        .map((id, index) => ({ id, sign: "Taurus", lon: 30 + index, signlon: index }));
      const denseChart = { result: { chart: { ...chart.result.chart, objects } } };
      const selectObject = vi.fn();
      render(<AstroWheelArtChart chartData={denseChart} wheelArt="medieval" onSelectObject={selectObject} />);
      fireEvent.click(screen.getByRole("button", { name: "第2宫：查看全部10颗星体" }));
      const dialog = screen.getByRole("dialog", { name: "第2宫 · 金牛座" });
      expect(dialog.querySelectorAll("li")).toHaveLength(10);
      fireEvent.click(screen.getByRole("button", { name: "冥王星 9°00′" }));
      expect(selectObject).toHaveBeenCalledWith(expect.objectContaining({ id: "Pluto", lon: 39 }), expect.any(HTMLElement));
    });
  });
});

describe("PC 占星双模式两栏工作台（简明解读 / 专业研盘）", () => {
  const mockChart: Chart = {
    kind: "astrology",
    name: "工作台测试案主",
    coreVersion: "astrology-v1",
    calculatedAt: "2026-10-18T00:00:00.000Z",
    params: {
      date: "2000-01-01",
      time: "12:00:00",
      zone: "+08:00",
      longitude: 116.4,
      latitude: 39.9,
      gender: "male",
      hsys: 1,
      zodiacal: 0,
    },
    result: {
      chart: {
        isDiurnal: true,
        houses: Array.from({ length: 12 }, (_, i) => ({ house: i + 1, lon: (29.5 + i * 30) % 360 })),
        objects: [
          { id: "Sun", lon: 280.5, house: 10, movedir: "Direct" },
          { id: "Moon", lon: 210.2, house: 7, movedir: "Direct" },
          { id: "Mercury", lon: 295.1, house: 10, movedir: "Retrograde" },
          { id: "Venus", lon: 245.8, house: 9, movedir: "Direct" },
          { id: "Mars", lon: 330.4, house: 11, movedir: "Direct" },
          { id: "Jupiter", lon: 25.6, house: 1, movedir: "Direct" },
          { id: "Saturn", lon: 40.1, house: 1, movedir: "Retrograde" },
          { id: "Asc", lon: 29.5, house: 1 },
          { id: "MC", lon: 294.0, house: 10 },
        ],
      },
    },
  };

  const mockShown = [
    { name: "Sun", longitude: 280.5, house: 10, movedir: "Direct" },
    { name: "Moon", longitude: 210.2, house: 7, movedir: "Direct" },
  ];

  function mount(overrides: Partial<AstroStudioProps> = {}) {
    const callbacks = {
      onRecalculate: vi.fn(),
      onOpenDirection: vi.fn(),
      onOpenMulti: vi.fn(),
      onOpenAi: vi.fn(),
    };
    const view = render(
      <AstroStudio
        chart={mockChart}
        theme="ink"
        astroSettings={DEFAULT_ASTRO_SETTINGS}
        setAstroSettings={vi.fn()}
        showMobileSettingsDrawer={false}
        setShowMobileSettingsDrawer={vi.fn()}
        astroWorkspaceDims={{ panelHeight: 620, wheelSize: 580, wheelWidth: 600 }}
        shown={mockShown}
        planetSymbols={{ Sun: "☉", Moon: "☽" }}
        names={{ Sun: "太阳", Moon: "月亮" }}
        {...callbacks}
        {...overrides}
      />,
    );
    return { ...view, ...callbacks };
  }

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it("默认进入简明解读模式：两栏沉浸星盘 + 三巨头/元素画像，一键切换专业研盘呈现单行 5 项主页签与更多溢出菜单", () => {
    const { container } = mount();
    expect(screen.getByLabelText("占星工作台控制带")).toBeVisible();
    expect(container.querySelector(".xy-studio-body")).toBeInTheDocument();
    expect(container.querySelector('[data-workbench-settings="pinned"]')).toBeNull();
    expect(screen.getByRole("region", { name: "简明解读舱" })).toBeVisible();
    expect(screen.getByLabelText("星盘三巨头")).toBeVisible();
    expect(screen.getByLabelText("四元素与三模式能量")).toBeVisible();

    fireEvent.click(screen.getByRole("radio", { name: "专业研盘" }));
    const deck = screen.getByRole("region", { name: "命盘资料" });
    const tabs = within(deck).getByRole("tablist", { name: "命盘资料分类" });
    expect(within(tabs).getAllByRole("tab")).toHaveLength(5);
    expect(within(deck).getByRole("button", { name: "更多资料分类" })).toBeVisible();
  });

  it("顶部快捷入口可直达合盘、批注抽屉，点击星盘星体右侧展开带步进的星曜判读卡", async () => {
    const { container, onOpenMulti } = mount();
    fireEvent.click(screen.getByRole("radio", { name: "双人合盘" }));
    fireEvent.click(screen.getByRole("button", { name: "进入双人合盘" }));
    expect(onOpenMulti).toHaveBeenCalledTimes(1);
    expect(onOpenMulti.mock.calls[0]?.[0]).toEqual(DEFAULT_ASTRO_SETTINGS);

    const noteBtn = screen.getByRole("button", { name: "批注" });
    noteBtn.focus();
    fireEvent.click(noteBtn);
    const dialog = await screen.findByRole("dialog", { name: "命盘批注" });
    expect(await within(dialog).findByRole("textbox", { name: "命盘批注" })).toBeInTheDocument();
    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "命盘批注" })).toBeNull());

    const moon = container.querySelector<SVGElement>('[data-natal-point="Moon"]')!;
    moon.focus();
    fireEvent.keyDown(moon, { key: "Enter" });
    const reading = screen.getByRole("region", { name: "星曜判读" });
    expect(within(reading).getByRole("heading", { name: "月亮", level: 3 })).toBeVisible();
    fireEvent.click(within(reading).getByRole("button", { name: "返回资料" }));
    expect(screen.queryByRole("region", { name: "星曜判读" })).toBeNull();
  });

  it("校时游标支持 0 延迟预览、切单位保留推演时刻不回跳、播放/暂停与回正", () => {
    const { onRecalculate } = mount();
    fireEvent.click(screen.getByRole("radio", { name: "专业研盘" }));
    const dock = screen.getByRole("region", { name: "星盘推演与时序控制" });
    const slider = within(dock).getByRole("slider");

    fireEvent.change(slider, { target: { value: "3" } });
    fireEvent.pointerUp(slider);
    expect(within(dock).getByText("2000-01-04 12:00")).toBeVisible();
    expect(within(dock).getByText("+3日")).toBeVisible();
    expect(onRecalculate).toHaveBeenLastCalledWith(expect.objectContaining({ date: "2000-01-04", time: "12:00:00" }));

    fireEvent.click(within(dock).getByRole("button", { name: "按小时步进" }));
    expect(within(dock).getByText("2000-01-04 12:00")).toBeVisible();
    fireEvent.click(within(dock).getByRole("button", { name: "增加 1 小时" }));
    expect(within(dock).getByText("2000-01-04 13:00")).toBeVisible();

    const playBtn = within(dock).getByRole("button", { name: "播放动态推演" });
    fireEvent.click(playBtn);
    expect(within(dock).getByRole("button", { name: "暂停推演动画" })).toBeVisible();

    fireEvent.click(within(dock).getByRole("button", { name: "回正" }));
    expect(within(dock).getByText("2000-01-01 12:00")).toBeVisible();
    expect(within(dock).getByRole("button", { name: "播放动态推演" })).toBeVisible();
  });
});
