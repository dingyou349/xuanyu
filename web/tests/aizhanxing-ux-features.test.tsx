import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { AstroResultStudio } from "../src/components/result/AstroResultStudio";
import { AstroMobileDataDeck } from "../src/components/result/AstroMobileDataDeck";
import { QuickProfileDrawer } from "../src/profile/QuickProfileDrawer";
import { DateTimePickerModal } from "../src/components/DateTimePickerModal";
import { DEFAULT_ASTRO_SETTINGS } from "../src/renderers/AstroSettingsSidebar";
import type { Chart } from "../src/types";

const mockChart: Chart = {
  kind: "astrology",
  name: "测试案主",
  coreVersion: "astrology-v1",
  calculatedAt: "2026-10-09T00:00:00.000Z",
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
      houses: [
        { house: 1, lon: 29.5 },
        { house: 2, lon: 58.0 },
        { house: 3, lon: 86.0 },
        { house: 4, lon: 114.0 },
        { house: 5, lon: 142.0 },
        { house: 6, lon: 170.0 },
        { house: 7, lon: 209.5 },
        { house: 8, lon: 238.0 },
        { house: 9, lon: 266.0 },
        { house: 10, lon: 294.0 },
        { house: 11, lon: 322.0 },
        { house: 12, lon: 350.0 },
      ],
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
    aspects: {
      normalAsp: [
        { p1: "Sun", p2: "Moon", type: "Trine", aspectDeg: 120, orb: 1.2 },
        { p1: "Mars", p2: "Venus", type: "Square", aspectDeg: 90, orb: 2.5 },
        { p1: "Sun", p2: "Mercury", type: "Conjunction", aspectDeg: 0, orb: 0.8 },
      ],
    },
  },
};

const mockShown = [
  { name: "Sun", longitude: 280.5, house: 10, movedir: "Direct" },
  { name: "Moon", longitude: 210.2, house: 7, movedir: "Direct" },
  { name: "Mercury", longitude: 295.1, house: 10, movedir: "Retrograde" },
  { name: "Venus", longitude: 245.8, house: 9, movedir: "Direct" },
  { name: "Mars", longitude: 330.4, house: 11, movedir: "Direct" },
  { name: "Jupiter", longitude: 25.6, house: 1, movedir: "Direct" },
  { name: "Saturn", longitude: 40.1, house: 1, movedir: "Retrograde" },
];

const mockNames: Record<string, string> = {
  Sun: "太阳",
  Moon: "月亮",
  Mercury: "水星",
  Venus: "金星",
  Mars: "火星",
  Jupiter: "木星",
  Saturn: "土星",
};

const mockSymbols: Record<string, string> = {
  Sun: "☉",
  Moon: "☽",
  Mercury: "☿",
  Venus: "♀",
  Mars: "♂",
  Jupiter: "♃",
  Saturn: "♄",
};

describe("爱占星成熟交互落地集成验证 (AiZhanXing UX Features Suite)", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  describe("1. 参考端快捷功能与既有工作台入口", () => {
    it("快捷入口交给现有星运模块处理，不在本命工作台重复挂载推运", () => {
      const onOpenDirection = vi.fn(), onRecalculate = vi.fn();
      const { container } = render(<AstroResultStudio chart={mockChart} theme="ink"
        astroSettings={DEFAULT_ASTRO_SETTINGS} setAstroSettings={vi.fn()}
        showMobileSettingsDrawer={false} setShowMobileSettingsDrawer={vi.fn()}
        onOpenDirection={onOpenDirection} onRecalculate={onRecalculate}
        astroWorkspaceDims={{ panelHeight: 600, wheelSize: 500, wheelWidth: 516 }}
        shown={mockShown} planetSymbols={mockSymbols} names={mockNames} />);
      const quick = screen.getByRole("group", { name: "占星快捷功能" });
      fireEvent.click(within(quick).getByRole("button", { name: "法达" }));
      expect(onOpenDirection).toHaveBeenCalledExactlyOnceWith("firdaria");
      expect(container.querySelector(".pc-astro-workspace-grid")).toBeInTheDocument();
      expect(container.querySelector('[data-stepper-state="panel-owned"]')).toBeNull();
      expect(onRecalculate).not.toHaveBeenCalled();
    });

    it("合盘交给现有多盘工作台，不另建一套内外盘状态", () => {
      const onOpenMulti = vi.fn();
      render(<AstroResultStudio chart={mockChart} theme="ink"
        astroSettings={DEFAULT_ASTRO_SETTINGS} setAstroSettings={vi.fn()}
        showMobileSettingsDrawer={false} setShowMobileSettingsDrawer={vi.fn()}
        onOpenMulti={onOpenMulti}
        astroWorkspaceDims={{ panelHeight: 600, wheelSize: 500, wheelWidth: 516 }}
        shown={mockShown} planetSymbols={mockSymbols} names={mockNames} />);
      fireEvent.click(within(screen.getByRole("group", { name: "占星快捷功能" })).getByRole("button", { name: "合盘" }));
      expect(onOpenMulti).toHaveBeenCalledExactlyOnceWith(DEFAULT_ASTRO_SETTINGS);
    });
  });

  describe("2. 爱占星式微型多维数据分栏面板 (AstroMobileDataDeck)", () => {
    it("renders 5 tabs (行星落点, 相位网格, 十二宫位, 元素形态, 古典格局) and switches between them", () => {
      render(
        <AstroMobileDataDeck
          chartData={mockChart}
          settings={DEFAULT_ASTRO_SETTINGS}
        />
      );

      // Check tab buttons
      expect(screen.getByRole("tab", { name: /行星落点/ })).toBeDefined();
      expect(screen.getByRole("tab", { name: /相位网格/ })).toBeDefined();
      expect(screen.getByRole("tab", { name: /十二宫位/ })).toBeDefined();
      expect(screen.getByRole("tab", { name: /元素形态/ })).toBeDefined();
      expect(screen.getByRole("tab", { name: /古典格局/ })).toBeDefined();

      // Initially in planets tab
      expect(screen.getByText("星曜")).toBeDefined();
      expect(screen.getByText("星座度数")).toBeDefined();

      // Switch to 相位网格
      fireEvent.click(screen.getByRole("tab", { name: /相位网格/ }));
      expect(screen.getAllByText(/容许度/).length).toBeGreaterThan(0);

      // Switch to 十二宫位
      fireEvent.click(screen.getByRole("tab", { name: /十二宫位/ }));
      expect(screen.getByText("Cusp 1")).toBeDefined();

      // Switch to 元素形态
      fireEvent.click(screen.getByRole("tab", { name: /元素形态/ }));
      expect(screen.getByText(/四大元素平衡/)).toBeDefined();
      expect(screen.getByText(/三大动力形态/)).toBeDefined();

      // Switch to 古典格局
      fireEvent.click(screen.getByRole("tab", { name: /古典格局/ }));
      expect(screen.getByText(/日间星盘/)).toBeDefined();
    });
  });

  describe("3. 案主档案快速切换抽屉 (QuickProfileDrawer)", () => {
    it("renders profiles, filters categories, and triggers onSelectProfile", () => {
      const onSelect = vi.fn();
      const onClose = vi.fn();

      render(
        <QuickProfileDrawer
          isOpen={true}
          onClose={onClose}
          onSelectProfile={onSelect}
          title="切换案主"
        />
      );

      expect(screen.getByRole("heading", { name: "切换案主" })).toBeDefined();
      expect(screen.getByPlaceholderText(/搜索姓名/)).toBeDefined();

      // Filter category
      const friends = screen.getByRole("radio", { name: "朋友" });
      fireEvent.click(friends);
      expect(friends).toBeChecked();

      // Search input
      const input = screen.getByPlaceholderText(/搜索姓名/);
      fireEvent.change(input, { target: { value: "我的" } });

      expect(input).toHaveValue("我的");
      fireEvent.click(screen.getByRole("radio", { name: "全部" }));
      fireEvent.change(input, { target: { value: "" } });
      const list = screen.getByRole("list");
      fireEvent.click(within(list).getAllByRole("button")[0]);
      expect(onSelect).toHaveBeenCalled();
      expect(onClose).toHaveBeenCalled();
    });
  });

  describe("4. 本命盘视图、星曜聚焦与盘面样式", () => {
    it("切换视图、用行星速览聚焦盘面，并在参数栏选择盘面样式", async () => {
      const setAstroSettings = vi.fn();
      const { container } = render(
        <AstroResultStudio
          chart={mockChart}
          theme="obsidian"
          astroSettings={DEFAULT_ASTRO_SETTINGS}
          setAstroSettings={setAstroSettings}
          showMobileSettingsDrawer={false}
          setShowMobileSettingsDrawer={vi.fn()}
          onRecalculate={vi.fn()}
          astroWorkspaceDims={{ panelHeight: 600, wheelSize: 500, wheelWidth: 516 }}
          shown={mockShown}
          planetSymbols={mockSymbols}
          names={mockNames}
        />
      );

      // Verify the mutually exclusive mobile view modes
      const mobileViews = screen.getByRole("radiogroup", { name: "占星移动端视图切换" });
      expect(mobileViews).toBeDefined();
      fireEvent.click(screen.getByRole("radio", { name: "深度数据表" }));
      expect(container.querySelector(".pc-astro-workspace-grid")?.classList.contains("astro-mobile-mode-data_focus")).toBe(true);

      fireEvent.click(screen.getByRole("radio", { name: "星盘与速查" }));
      expect(container.querySelector(".pc-astro-workspace-grid")?.classList.contains("astro-mobile-mode-wheel_deck")).toBe(true);

      const planetCards = container.querySelectorAll(".planet-row-card");
      expect(planetCards.length).toBeGreaterThan(0);
      fireEvent.click(planetCards[0]);
      expect(planetCards[0]).toHaveAttribute("aria-pressed", "true");
      expect(container.querySelector('[data-natal-point="Sun"]')).toHaveAttribute("aria-pressed", "true");
      expect(screen.queryByRole("status", { name: "当前聚焦星曜详情" })).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole("combobox", { name: "盘面美术" }));
      const greekWheel = await screen.findByRole("option", { name: "希腊盘" });
      fireEvent.pointerDown(greekWheel, { pointerType: "mouse" });
      fireEvent.click(greekWheel);
      expect(setAstroSettings).toHaveBeenLastCalledWith(expect.objectContaining({ wheelStyle: "hellenistic" }));
    });
  });
});
