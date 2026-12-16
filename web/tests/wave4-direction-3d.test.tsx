import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import {
  DIRECTION_TECHNIQUES,
  PD_PROJECTION_LABELS,
  TECHNIQUE_CATEGORIES,
} from "../src/direction/directionConstants";
import { DirectionDesktopRail } from "../src/direction/DirectionDesktopRail";
import { DirectionRadixModal } from "../src/direction/DirectionRadixModal";
import { PdToolbar } from "../src/direction/components/PdToolbar";
import {
  resolvePrimarySpherePalette,
  readPrimarySphereTheme,
} from "../src/direction/primarySphereTheme";
import { originalPrimaryPointVisual } from "../src/direction/astroPrimaryPointVisualsOriginal";
import {
  defaultSpaceAppearance,
  readSpaceAppearance,
  resolveSpacePalette,
  SPACE_APPEARANCE_KEY,
} from "../src/renderers/space/spaceAppearance";
import { SpaceChart } from "../src/SpaceChart";
import { Tabs } from "../src/components/ui/tabs";

const webSrc = path.resolve(import.meta.dirname, "../src");

const FEATURED_KEYS = new Set([
  "givenyear",
  "solarreturn",
  "lunarreturn",
  "profection",
  "firdaria",
  "progressions",
]);

function readSource(relPath: string): string {
  return fs.readFileSync(path.join(webSrc, relPath), "utf8");
}

function makePdToolbarProps() {
  return {
    pdPreset: "horosa",
    handlePresetChange: vi.fn(),
    pdProjection: "ptolemy",
    setPdProjection: vi.fn(),
    pdGeometry: "improved" as const,
    setPdGeometry: vi.fn(),
    pdParallel: false,
    pdFrame: "alcabitius",
    setPdFrame: vi.fn(),
    pdFramework: "aspect",
    setPdFramework: vi.fn(),
    pdTimeKey: "Ptolemy",
    setPdTimeKey: vi.fn(),
    pdTimeKeyCustom: null,
    setPdTimeKeyCustom: vi.fn(),
    pdType: 0,
    setPdType: vi.fn(),
    pdDirect: true,
    setPdDirect: vi.fn(),
    pdConverse: true,
    setPdConverse: vi.fn(),
    pdYears: 100,
    setPdYears: vi.fn(),
    checkPresetSync: vi.fn(),
    setDirty: vi.fn(),
    extCount: 0,
    extModalOpen: false,
    setExtModalOpen: vi.fn(),
    colModalOpen: false,
    setColModalOpen: vi.fn(),
    dirty: false,
    loading: false,
    loadPdData: vi.fn(),
    mobileViewMode: "cards" as const,
    setMobileViewMode: vi.fn(),
    setMobileFilterOpen: vi.fn(),
  };
}

beforeEach(() => {
  localStorage.removeItem(SPACE_APPEARANCE_KEY);
  document.documentElement.setAttribute("data-theme", "ink");
  document.documentElement.removeAttribute("data-xuanyu-tone");
});

afterEach(() => {
  document.documentElement.setAttribute("data-theme", "ink");
  document.documentElement.removeAttribute("data-xuanyu-tone");
});

describe("Wave 4 星运导航：33 项技法 4 组折叠 + 即时搜索 + 常用图例", () => {
  it("将 33 项推运技法精确划入 4 个分组（7 / 7 / 4 / 15）", () => {
    expect(DIRECTION_TECHNIQUES).toHaveLength(33);
    expect(TECHNIQUE_CATEGORIES.map((c) => c.label)).toEqual([
      "核心主限与法达",
      "周期推运与流年",
      "回归与返照",
      "古典专题推运",
    ]);
    const counts = TECHNIQUE_CATEGORIES.map(
      (cat) => DIRECTION_TECHNIQUES.filter((t) => t.category === cat.key).length,
    );
    expect(counts).toEqual([7, 7, 4, 15]);
    expect(PD_PROJECTION_LABELS.horosa_legacy).toBe("古典原法");
  });

  it("桌面导航栏直接平铺展开全部 33 项技法（不做分类折叠），常用技法靠前且支持关键词即时检索", () => {
    const onPrepare = vi.fn();
    render(
      <Tabs value="primarydirect" orientation="vertical">
        <DirectionDesktopRail
          currentTab="primarydirect"
          featuredKeys={FEATURED_KEYS}
          toolsSlot={<button type="button">工具</button>}
          drawerOpen={false}
          onOpenDrawer={vi.fn()}
          onPrepare={onPrepare}
        />
      </Tabs>,
    );

    expect(screen.getByRole("note")).toHaveAttribute("title", "圆点标记为常用推运技法");
    expect(screen.getByText("常用")).toBeInTheDocument();
    const tabs = screen.getAllByRole("tab");
    expect(tabs).toHaveLength(33);
    expect(tabs.slice(0, 7).map((el) => el.textContent?.trim())).toEqual([
      "主限法",
      "流年法",
      "太阳返照",
      "月亮返照",
      "小限法",
      "法达星限",
      "推运",
    ]);
    expect(tabs[tabs.length - 1].textContent?.trim()).toBe("时主轮转");

    // 不再渲染分类折叠头与重复的常用速达区块
    expect(screen.queryByRole("button", { name: /核心主限与法达|周期推运与流年|回归与返照|古典专题推运/ })).toBeNull();
    expect(screen.queryByRole("group", { name: "常用推运速达" })).toBeNull();

    // 关键词即时检索仍然同时支持名称与分类关键词
    const search = screen.getByRole("searchbox", { name: "筛选星运技法" });
    fireEvent.change(search, { target: { value: "返照" } });
    const visibleTabs = screen.getAllByRole("tab").map((el) => el.textContent);
    expect(visibleTabs.some((t) => t?.includes("太阳返照"))).toBe(true);
    expect(visibleTabs.some((t) => t?.includes("月亮返照"))).toBe(true);
    expect(visibleTabs.length).toBeLessThan(10);

    // 无匹配空态 + 一键清除恢复全部 33 项
    fireEvent.change(search, { target: { value: "不存在的技法xyz" } });
    expect(screen.getByText(/未找到匹配的推运技法/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "清除星运技法筛选" }));
    expect(search).toHaveValue("");
    expect(screen.getAllByRole("tab")).toHaveLength(33);
  });
});

describe("Wave 4 主限工具条与本命基准城市选择器", () => {
  it("PdToolbar 默认收起进阶参数，点击「更多参数」后展开并显示中文标签", () => {
    render(<PdToolbar {...makePdToolbarProps()} />);

    const moreBtn = screen.getByRole("button", { name: /更多参数/ });
    expect(moreBtn).toHaveAttribute("aria-expanded", "false");
    const panel = document.getElementById("pd-more-params-panel") as HTMLElement;
    expect(panel).toBeTruthy();
    expect(panel.hidden).toBe(true);

    fireEvent.click(moreBtn);
    expect(moreBtn).toHaveAttribute("aria-expanded", "true");
    expect(panel.hidden).toBe(false);
    expect(within(panel).getByText("弧度键值")).toBeInTheDocument();
    expect(within(panel).getByText("盘面宫制")).toBeInTheDocument();
    expect(within(panel).queryByText("度数Key")).toBeNull();
  });

  it("本命基准盘弹窗接入统一 CityPickerModal 选点，不再强迫手输经纬度", () => {
    const setRadixLat = vi.fn();
    const setRadixLon = vi.fn();
    const setRadixZone = vi.fn();
    const setRadixCityName = vi.fn();

    render(
      <DirectionRadixModal
        open
        compactViewport={false}
        rebuildingRadix={false}
        radixDialogRef={{ current: null }}
        radixDate="1995-03-15"
        setRadixDate={vi.fn()}
        manualRadixDate={false}
        setManualRadixDate={vi.fn()}
        radixNativeDateSupported={() => true}
        radixTime="12:00:00"
        setRadixTime={vi.fn()}
        radixZone="+08:00"
        setRadixZone={setRadixZone}
        radixLat="39.9"
        setRadixLat={setRadixLat}
        radixLon="116.4"
        setRadixLon={setRadixLon}
        radixCityName=""
        setRadixCityName={setRadixCityName}
        radixHsys="1"
        setRadixHsys={vi.fn()}
        radixZodiacal="0"
        setRadixZodiacal={vi.fn()}
        radixAyanamsa="lahiri"
        setRadixAyanamsa={vi.fn()}
        radixAyanT0=""
        setRadixAyanT0={vi.fn()}
        radixAyanDeg=""
        setRadixAyanDeg={vi.fn()}
        errorText=""
        onClose={vi.fn()}
        onSave={vi.fn()}
      />,
    );

    const pickCityBtn = screen.getByRole("button", { name: "选择本命基准城市" });
    fireEvent.click(pickCityBtn);
    expect(screen.getByRole("dialog", { name: "出生地点选择" })).toBeInTheDocument();
  });
});

describe("Wave 4 三主题支持：主限三维天球 + 3D 星盘（零 silver / 零 #ff0000）", () => {
  it("spaceAppearance 完整支持 ink / paper / snow 三主题且彻底清除 silver 与 #ff0000", () => {
    expect(defaultSpaceAppearance.gridColor.toLowerCase()).not.toBe("#ff0000");
    const ink = resolveSpacePalette(defaultSpaceAppearance, "ink");
    const paper = resolveSpacePalette(defaultSpaceAppearance, "paper");
    const snow = resolveSpacePalette(defaultSpaceAppearance, "snow");

    expect(ink.themeId).toBe("ink");
    expect(paper.themeId).toBe("paper");
    expect(snow.themeId).toBe("snow");
    expect(new Set([ink.background, paper.background, snow.background]).size).toBe(3);
    expect(new Set([ink.horizonColor, paper.horizonColor, snow.horizonColor]).size).toBe(3);
    expect(ink.planetColors.Sun).not.toBe(paper.planetColors.Sun);
    expect(snow.skyColors.join(",")).not.toContain("#ffff00");

    // Migrates persisted legacy #ff0000 gridColor safely
    localStorage.setItem(SPACE_APPEARANCE_KEY, JSON.stringify({ gridColor: "#ff0000" }));
    expect(readSpaceAppearance().gridColor.toLowerCase()).not.toBe("#ff0000");

    const spaceAppearanceSrc = readSource("renderers/space/spaceAppearance.ts");
    expect(spaceAppearanceSrc).not.toMatch(/["']silver["']/);
  });

  it("主限三维天球与星点色板响应 data-theme + data-xuanyu-tone 三套主题", () => {
    document.documentElement.setAttribute("data-theme", "ink");
    expect(readPrimarySphereTheme()).toBe("ink");
    const inkPal = resolvePrimarySpherePalette("ink");

    document.documentElement.setAttribute("data-theme", "paper");
    document.documentElement.setAttribute("data-xuanyu-tone", "xuan");
    expect(readPrimarySphereTheme()).toBe("paper");
    const paperPal = resolvePrimarySpherePalette("paper");

    document.documentElement.setAttribute("data-theme", "paper");
    document.documentElement.setAttribute("data-xuanyu-tone", "snow");
    expect(readPrimarySphereTheme()).toBe("snow");
    const snowPal = resolvePrimarySpherePalette("snow");

    expect(inkPal.isLight).toBe(false);
    expect(paperPal.isLight).toBe(true);
    expect(snowPal.isLight).toBe(true);
    expect(new Set([inkPal.clearColor, paperPal.clearColor, snowPal.clearColor]).size).toBe(3);

    const sunInk = originalPrimaryPointVisual("Sun", "planet", "ink");
    const sunSnow = originalPrimaryPointVisual("Sun", "planet", "snow");
    expect(sunInk.color).not.toBe(sunSnow.color);
  });

  it("3D 星盘去重多余工具条，且信息/相位/希腊点/显示页签均为自然中文", () => {
    const { container } = render(
      <SpaceChart
        result={{
          center: "geo",
          jd: 2461330.6666666665,
          source: "swiss-ephemeris",
          bodies: [{ id: "Sun", lon: 280.47, lat: 0, dist: 0.98 }],
          orbits: {},
        }}
      />,
    );

    // No redundant .three-toolbar alongside .space-canvas-hud
    expect(container.querySelector(".three-toolbar")).toBeNull();

    const tabs = screen.getByRole("tablist", { name: "3D 星盘页签" });
    fireEvent.click(within(tabs).getByRole("tab", { name: "相位" }));
    const aspectsPane = container.querySelector('[data-space-pane="aspects"]')!;
    expect(aspectsPane.textContent).not.toContain("未取数");
    expect(aspectsPane.textContent).not.toContain("chart3d");
    expect(aspectsPane.textContent).not.toContain("aspects 字段");

    fireEvent.click(within(tabs).getByRole("tab", { name: "希腊点" }));
    const greekPane = container.querySelector('[data-space-pane="greek"]')!;
    expect(greekPane.textContent).not.toContain("未取数");
    expect(greekPane.textContent).not.toContain("lots");

    fireEvent.click(within(tabs).getByRole("tab", { name: "显示" }));
    const displayPane = container.querySelector('[data-space-pane="display"]') as HTMLElement;
    expect(within(displayPane).getByRole("button", { name: "显示黄道圈" })).toBeInTheDocument();
    expect(displayPane.textContent).not.toContain("Ecliptic");
    expect(displayPane.textContent).not.toContain("Prime Vertical");
  });
});

describe("Wave 4 AGENTS.md 终端用户文案与令牌守卫", () => {
  const OWNED_FILES = [
    "direction/directionConstants.ts",
    "direction/AstroDirectBoard.tsx",
    "direction/DirectionDesktopRail.tsx",
    "direction/DirectionRadixModal.tsx",
    "direction/components/PdToolbar.tsx",
    "direction/components/PdModals.tsx",
    "direction/AstroOriginalPrimaryEvent3DSphere.tsx",
    "direction/AstroOriginalPrimaryEventSky.tsx",
    "direction/AstroPersianOriginalPanel.tsx",
    "direction/AstroOriginalDerivedPanel.tsx",
    "direction/AstroPlanetaryAgesOriginalPanel.tsx",
    "direction/AstroSolarLunarReturnOriginalPanel.tsx",
    "SpaceChart.tsx",
    "renderers/space/spaceAppearance.ts",
    "renderers/space/SpaceDisplayControls.tsx",
    "renderers/space/SpaceChartWorkspace.tsx",
  ];

  const FORBIDDEN = [
    "年龄推讲点",
    "Horosa原方法",
    "未取数",
    "source 字段",
    "ChartComp 原始 JSON",
    "正在原生重排",
    "原生星点",
    "原版点池",
    "度数Key",
    "--color-danger",
  ];

  it("受管源码文件中零遗留禁用术语、拼写错误与未定义 --color-danger", () => {
    const hits: string[] = [];
    for (const rel of OWNED_FILES) {
      const content = readSource(rel);
      for (const term of FORBIDDEN) {
        if (content.includes(term)) {
          hits.push(`${rel} contains "${term}"`);
        }
      }
    }
    expect(hits).toEqual([]);
  });
});
