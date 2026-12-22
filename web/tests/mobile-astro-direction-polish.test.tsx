import React, { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  predictive: vi.fn(),
}));

vi.mock("../src/platform/tauriBridge", async (orig) => ({
  ...(await orig<typeof import("../src/platform/tauriBridge")>()),
  isTauri: () => true,
  invokeUniversalBackendRpc: mocks.invoke,
}));

vi.mock("../src/direction/astroPredictiveNativeRpc", () => ({
  invokeAstroPredictiveNative: mocks.predictive,
}));

import { AstroStudio } from "../src/renderers/astro/AstroStudio";
import { DEFAULT_ASTRO_SETTINGS } from "../src/renderers/astro/AstroSettingsSidebar";
import { DirectionNowOverviewPanel } from "../src/direction/DirectionNowOverviewPanel";
import { DirectionMobileQuickTimeBar } from "../src/direction/DirectionMobileQuickTimeBar";
import { PredictiveAspectTable } from "../src/direction/PredictiveAspectTable";
import { DIRECTION_FAVORITES_STORAGE_KEY } from "../src/direction/directionFavoritesStore";
import { TestDirectionBoard } from "./support/directionRadixFixture";
import type { Chart } from "../src/types";

const stubPhoneViewport = (phone: boolean) => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query,
    matches: phone && (query.includes("639px") || query.includes("767px") || query.includes("1023px")),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
  }));
};

const RICH_CHART: Chart = {
  id: "mobile-polish-chart",
  kind: "astrology",
  name: "手机端精修测试盘",
  coreVersion: "astrology-v1",
  calculatedAt: "2026-12-19T00:00:00Z",
  params: {
    date: "1990-01-01",
    time: "12:00:00",
    zone: "+08:00",
    latitude: 30.25,
    longitude: 120.16,
    gender: "female",
    cityName: "杭州",
    hsys: 3,
    zodiacal: 0,
  },
  result: {
    aspects: {
      normalAsp: {
        Sun: { Applicative: [{ id: "Mercury", asp: 0, orb: 0.52 }], Separative: [{ id: "Moon", asp: 60, orb: 2.4 }] },
        Moon: { Separative: [{ id: "Sun", asp: 60, orb: 2.4 }] },
        Mercury: { Applicative: [{ id: "Sun", asp: 0, orb: 0.52 }] },
      },
    },
    chart: {
      hsys: 3,
      isDiurnal: true,
      date: { jd: 2447892.6667, utcoffset: "+08:00" },
      dayerStar: "Moon",
      timerStar: "Sun",
      houses: Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, house: i + 1, lon: (15 + i * 30) % 360 })),
      objects: [
        { id: "Asc", lon: 15.0, house: 1, movedir: "Direct" },
        { id: "Sun", lon: 280.5, house: 10, movedir: "Direct" },
        { id: "Moon", lon: 340.2, house: 11, movedir: "Direct" },
        { id: "Mercury", lon: 281.02, house: 10, movedir: "Retrograde" },
      ],
    },
  },
};

const LIVE_TRANSIT_RESPONSE = {
  date: "2026-12-19 08:30:00",
  pos: { lat: 30.25, lon: 120.16 },
  dirParams: { zone: "+08:00" },
  chart: {
    objects: [
      { id: "Sun", lon: 267.4, house: 9 },
      { id: "Moon", lon: 12.1, house: 1 },
      { id: "Jupiter", lon: 100.5, house: 4 },
    ],
    aspects: [
      { directId: "Jupiter", objects: [{ natalId: "Sun", aspect: 180, delta: 0.14 }] },
      { directId: "Moon", objects: [{ natalId: "Asc", aspect: 0, delta: 0.85 }] },
    ],
  },
  dirChart: {
    params: { zone: "+08:00" },
    chart: {
      isDiurnal: true,
      houses: Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, house: i + 1, lon: (i * 30) % 360 })),
      objects: [
        { id: "Sun", lon: 267.4, house: 9 },
        { id: "Moon", lon: 12.1, house: 1 },
        { id: "Jupiter", lon: 100.5, house: 4 },
      ],
    },
  },
};

const FIRDARIA_RESPONSE = {
  ResultCode: 0,
  completeWesternTimingAvailable: false,
  Result: [
    { mainDirect: "Sun", subDirect: [{ subDirect: "Sun", date: "1990-01-01" }] },
    { mainDirect: "Venus", subDirect: [{ subDirect: "Venus", date: "2000-01-01" }] },
    { mainDirect: "Mercury", subDirect: [{ subDirect: "Mercury", date: "2008-01-01" }] },
    {
      mainDirect: "Moon",
      subDirect: [
        { subDirect: "Moon", date: "2021-01-01" },
        { subDirect: "Jupiter", date: "2025-06-01" },
      ],
    },
    { mainDirect: "Saturn", subDirect: [{ subDirect: "Saturn", date: "2030-01-01" }] },
    { mainDirect: "Jupiter", subDirect: [{ subDirect: "Jupiter", date: "2041-01-01" }] },
    { mainDirect: "Mars", subDirect: [{ subDirect: "Mars", date: "2053-01-01" }] },
    { mainDirect: "North Node", subDirect: [{ subDirect: "North Node", date: "2060-01-01" }] },
    { mainDirect: "South Node", subDirect: [{ subDirect: "South Node", date: "2063-01-01" }] },
  ],
};

function MobileAstroHarness({
  onRecalculate = vi.fn(),
  onOpenDirection = vi.fn(),
}: {
  onRecalculate?: (params?: Record<string, unknown>) => void;
  onOpenDirection?: (tech?: string) => void;
}) {
  const [settings, setSettings] = useState(DEFAULT_ASTRO_SETTINGS);
  const [drawerOpen, setDrawerOpen] = useState(false);
  return (
    <AstroStudio
      chart={RICH_CHART}
      astroSettings={settings}
      setAstroSettings={setSettings}
      showMobileSettingsDrawer={drawerOpen}
      setShowMobileSettingsDrawer={setDrawerOpen}
      onRecalculate={onRecalculate}
      onOpenDirection={onOpenDirection}
      astroWorkspaceDims={{ panelHeight: 620, wheelSize: 360, wheelWidth: 360 }}
      shown={[
        { name: "Sun", longitude: 280.5, house: 10, movedir: "Direct" },
        { name: "Moon", longitude: 340.2, house: 11, movedir: "Direct" },
        { name: "Mercury", longitude: 281.02, house: 10, movedir: "Retrograde" },
      ]}
      planetSymbols={{ Sun: "☉", Moon: "☽", Mercury: "☿" }}
      names={{ Sun: "太阳", Moon: "月亮", Mercury: "水星" }}
    />
  );
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  mocks.invoke.mockReset().mockResolvedValue(FIRDARIA_RESPONSE);
  mocks.predictive.mockReset().mockResolvedValue(LIVE_TRANSIT_RESPONSE);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("移动端占星深度升级", () => {
  it("简明模式支持开启全功能触控校时器、底部半屏星曜抽屉快速切星与拍平专业页签", async () => {
    stubPhoneViewport(true);
    const onRecalculate = vi.fn();
    const view = render(<MobileAstroHarness onRecalculate={onRecalculate} />);

    // 简明模式下可直接从盘下控制条呼出完整触控校时器
    expect(screen.queryByRole("region", { name: "移动端快捷校时步进" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "快捷校时" }));
    const chrono = screen.getByRole("region", { name: "移动端快捷校时步进" });
    expect(chrono).toBeVisible();
    expect(within(chrono).getByRole("slider", { name: "拖动游标微调时间" })).toBeVisible();
    expect(within(chrono).getByRole("button", { name: "此刻" })).toBeVisible();
    fireEvent.click(within(chrono).getByRole("button", { name: "前进一个步长" }));
    expect(onRecalculate).toHaveBeenCalled();

    // 点星弹出底部半屏抽屉，并具备星体快速切换胶囊带
    fireEvent.click(view.container.querySelector('[data-mobile-point="Sun"]')!);
    const sheet = await screen.findByRole("dialog", { name: "星曜判读" });
    expect(within(sheet).getByRole("heading", { name: "太阳", level: 3 })).toBeVisible();
    const rail = within(sheet).getByRole("group", { name: "快速切换星体" });
    fireEvent.click(within(rail).getByRole("button", { name: /水星/ }));
    expect(within(sheet).getByRole("heading", { name: "水星", level: 3 })).toBeVisible();
    fireEvent.click(within(sheet).getByRole("button", { name: "关闭星曜判读" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "星曜判读" })).toBeNull());

    // 切到专业研盘后为单层平铺横滑页签，无双层嵌套 tablist
    fireEvent.click(screen.getByRole("radio", { name: "专业" }));
    expect(screen.getByRole("tab", { name: "星曜" })).toBeVisible();
    expect(screen.getByRole("tab", { name: "相位" })).toBeVisible();
    expect(screen.getByRole("tab", { name: "宫位" })).toBeVisible();
    expect(screen.getByRole("tab", { name: "古典原典" })).toBeVisible();
    expect(screen.queryByRole("tablist", { name: "占星数据分类" })).toBeNull();
  });

  it("支持原地切换「此刻行运」双盘叠加与返回本命单盘", async () => {
    stubPhoneViewport(true);
    const onOpenDirection = vi.fn();
    render(<MobileAstroHarness onOpenDirection={onOpenDirection} />);

    fireEvent.click(screen.getByRole("button", { name: "叠加此刻行运" }));
    const overlay = await screen.findByRole("region", { name: "此刻行运双盘叠加" });
    expect(overlay).toBeVisible();
    expect(await within(overlay).findByRole("table", { name: "此刻行运本命相位" })).toHaveTextContent("木星");

    fireEvent.click(within(overlay).getByRole("button", { name: /进入流年深度推演/ }));
    expect(onOpenDirection).toHaveBeenCalledWith("givenyear");

    fireEvent.click(within(overlay).getByRole("button", { name: "返回本命单盘" }));
    expect(screen.queryByRole("region", { name: "此刻行运双盘叠加" })).toBeNull();
    expect(screen.getByLabelText("本命星盘")).toBeVisible();
  });
});

describe("移动端星运总览、工具补全与 33 项技法收藏筛选", () => {
  it("手机端顶栏补全 AI 追问与工具抽屉入口，33 项抽屉支持场景筛选与星标持久化", async () => {
    stubPhoneViewport(true);
    render(<TestDirectionBoard chart={RICH_CHART} initialTechnique="overview" />);

    // 手机端工具抽屉和 AI 追问入口均已恢复
    expect(screen.getByRole("button", { name: "在灵枢中追问当前运限" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "星运工具（移动）" }));
    const toolsDrawer = await screen.findByRole("dialog", { name: "星运工具" });
    expect(within(toolsDrawer).getByRole("button", { name: "显示与样式" })).toBeVisible();
    expect(within(toolsDrawer).getByRole("button", { name: /追问此运限/ })).toBeVisible();
    fireEvent.click(within(toolsDrawer).getByRole("button", { name: "关闭抽屉" }));

    // 快捷推运切换条包含此刻总览与全部 33 项
    const quickStrip = screen.getByRole("group", { name: "快捷推运切换" });
    expect(within(quickStrip).getByRole("button", { name: /此刻总览/ })).toHaveAttribute("aria-pressed", "true");

    // 展开 33 项技法抽屉：按场景筛选并收藏持久化
    fireEvent.click(within(quickStrip).getByRole("button", { name: /全部 33 项/ }));
    const sheet = await screen.findByRole("dialog", { name: /全部星运推运技法/ });
    const filters = within(sheet).getByRole("group", { name: "按场景筛选技法" });
    fireEvent.click(within(filters).getByRole("button", { name: "年度返照" }));
    expect(within(sheet).getByRole("button", { name: /^太阳返照/ })).toBeVisible();
    expect(within(sheet).queryByRole("button", { name: /^法达星限/ })).toBeNull();

    // 收藏/取消收藏「多重回归」并验证 localStorage 持久化
    const starBtn = within(sheet).getByRole("button", { name: "收藏多重回归" });
    fireEvent.click(starBtn);
    expect(within(sheet).getByRole("button", { name: "取消收藏多重回归" })).toHaveAttribute("aria-pressed", "true");
    expect(JSON.parse(localStorage.getItem(DIRECTION_FAVORITES_STORAGE_KEY) || "[]")).toContain("extrareturns");
  });

  it("此刻运势总览并行呈现真实年度小限、法达主子限与今日精准行运卡片", async () => {
    stubPhoneViewport(true);
    const onSelect = vi.fn();
    render(
      <DirectionNowOverviewPanel
        chart={RICH_CHART}
        queryParams={RICH_CHART.params as unknown as Record<string, unknown>}
        onSelectTechnique={onSelect}
      />,
    );

    expect(screen.getByRole("region", { name: "此刻运势总览" })).toBeVisible();
    const cycleGroup = screen.getByRole("group", { name: "当下双核心运限" });
    expect(within(cycleGroup).getByText("年度小限")).toBeVisible();
    expect(await within(cycleGroup).findByText(/月亮主限/)).toBeVisible();
    expect(await screen.findByRole("table", { name: "今日行运本命相位" })).toHaveTextContent("木星");

    fireEvent.click(screen.getByRole("button", { name: /太阳返照/ }));
    expect(onSelect).toHaveBeenCalledWith("solarreturn");
  });

  it("PredictiveAspectTable 手机端支持卡片/表格切换且保持表格语义，内联快捷时间条支持步进与切步长", () => {
    stubPhoneViewport(true);
    const onMove = vi.fn();
    const onNow = vi.fn();
    const onStep = vi.fn();

    render(
      <>
        <PredictiveAspectTable
          result={LIVE_TRANSIT_RESPONSE}
          natal={RICH_CHART}
          label="测试相位表"
          moverTitle="行运星"
        />
        <DirectionMobileQuickTimeBar
          label="太阳弧"
          valueText="2026-12-19"
          step="1y"
          onMove={onMove}
          onNow={onNow}
          onStepChange={onStep}
        />
      </>,
    );

    expect(screen.getByRole("table", { name: "测试相位表" })).toHaveTextContent("木星");
    const switcher = screen.getByRole("group", { name: "相位显示方式" });
    expect(within(switcher).getByRole("button", { name: "卡片" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(switcher).getByRole("button", { name: "表格" }));
    expect(within(switcher).getByRole("button", { name: "表格" })).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(screen.getByRole("button", { name: "太阳弧快捷前进" }));
    expect(onMove).toHaveBeenCalledWith(1);
    fireEvent.click(screen.getByRole("button", { name: "太阳弧快捷回到此刻" }));
    expect(onNow).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: /切换太阳弧步长/ }));
    expect(onStep).toHaveBeenCalledWith("1d");
  });
});
