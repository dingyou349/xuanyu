import fs from "node:fs";
import path from "node:path";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MOIRA_ASPECT_DEFS } from "../src/renderers/qizheng/qizhengConstants";
import { QiZhengElectionDynamicPanel } from "../src/renderers/qizheng/QiZhengElectionDynamicPanel";
import { QiZhengSettingsSidebar } from "../src/renderers/qizheng/QiZhengSettingsSidebar";
import { QiZhengKinPanel } from "../src/renderers/qizheng/QiZhengKinPanel";
import { VedicKpHoraryPanel } from "../src/renderers/vedic/VedicKpHoraryPanel";
import { VedicSettingsSidebar } from "../src/renderers/vedic/VedicSettingsSidebar";
import { VedicStudio } from "../src/renderers/vedic/VedicStudio";
import { invokeUniversalBackendRpc } from "../src/platform/tauriBridge";
import moduleResults from "./fixtures/module-results.json";

vi.mock("../src/platform/tauriBridge", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/platform/tauriBridge")>();
  return {
    ...actual,
    invokeUniversalBackendRpc: vi.fn(),
  };
});

const QIZHENG_STYLE_DIR = path.resolve(process.cwd(), "src/styles/modules/qizheng");
const VEDIC_STYLE_DIR = path.resolve(process.cwd(), "src/styles/modules/vedic");
const VEDIC_RENDERER_DIR = path.resolve(process.cwd(), "src/renderers/vedic");

function readCss(dir: string, file: string): string {
  return fs.readFileSync(path.join(dir, file), "utf8");
}

describe("Wave 5 · 七政四余 Apple HIG 与三套主题修复", () => {
  const qizhengCssFiles = [
    "qizheng-tokens.css",
    "qizheng-studio.css",
    "qizheng-wheel.css",
    "qizheng-plain-deck.css",
    "qizheng-pro-panel.css",
    "qizheng-settings.css",
    "qizheng-mobile.css",
  ];

  it("拆解后的全部七政样式文件 <= 500 行、无 silver 主题、无裸 :root 浅色泄漏且含 prefers-reduced-motion", () => {
    const combined = qizhengCssFiles.map((file) => {
      const content = readCss(QIZHENG_STYLE_DIR, file);
      const lines = content.split(/\r?\n/).length;
      expect(lines, `${file} 超过 500 行上限`).toBeLessThanOrEqual(500);
      expect(content, `${file} 含已废弃 silver 主题`).not.toMatch(/data-theme\s*=\s*["']?silver["']?/i);
      expect(content, `${file} 含裸 :root, 泄漏`).not.toMatch(/^\s*:root\s*,/m);
      return content;
    }).join("\n");

    expect(combined).toContain("@media (prefers-reduced-motion: reduce)");
  });

  it("七政轮盘可读性与移动端方幅视口不再受限于 paper 主题，且 snow 与 ink 令牌完整对齐", () => {
    const wheelCss = readCss(QIZHENG_STYLE_DIR, "qizheng-wheel.css");
    const mobileCss = readCss(QIZHENG_STYLE_DIR, "qizheng-mobile.css");
    const tokensCss = readCss(QIZHENG_STYLE_DIR, "qizheng-tokens.css");

    expect(wheelCss).not.toContain(':root[data-theme="paper"]');
    expect(wheelCss).toContain("paint-order: stroke;");
    expect(wheelCss).toContain(".qizheng-planet-name");
    expect(mobileCss).not.toContain(':root[data-theme="paper"]');
    expect(mobileCss).toContain(".qizheng-wheel-viewport");

    const snowStart = tokensCss.indexOf(':root[data-theme="paper"][data-xuanyu-tone="snow"]');
    const inkStart = tokensCss.indexOf(':root[data-theme="ink"]');
    expect(snowStart).toBeGreaterThan(-1);
    expect(inkStart).toBeGreaterThan(snowStart);
    const snowBlock = tokensCss.slice(snowStart, inkStart);
    for (const token of [
      "--moira-planet-uranus",
      "--moira-planet-neptune",
      "--moira-planet-pluto",
      "--moira-dignity-strong",
      "--moira-god-good",
      "--moira-vermillion",
    ]) {
      expect(snowBlock).toContain(token);
    }

    const inkBlock = tokensCss.slice(inkStart);
    expect(inkBlock).toContain("--qizheng-stage-bg: var(--xy-bg);");
    expect(inkBlock).not.toContain("#13110e");
  });

  it("MOIRA_ASPECT_DEFS 全部使用主题令牌而非硬编码霓虹十六进制色值", () => {
    for (const def of MOIRA_ASPECT_DEFS) {
      expect(def.color).toMatch(/^var\(--qizheng-aspect-/);
      expect(def.color).not.toMatch(/#[0-9a-fA-F]{3,8}/);
    }
  });

  it("QiZhengSettingsSidebar 抽屉模式不重复渲染标题与关闭按钮，且新手文案无 Moira 术语泄漏", () => {
    const { container } = render(
      <QiZhengSettingsSidebar
        fields={{ date: "2000-01-01", time: "12:00:00" }}
        display={{}}
        onFieldsChange={vi.fn()}
        onDisplayChange={vi.fn()}
        onCloseMobile={vi.fn()}
        viewMode="plain"
        inDrawer
      />,
    );

    expect(container.querySelector(".qizheng-set-header")).toBeNull();
    expect(screen.queryByRole("button", { name: "关闭七政设置" })).toBeNull();
    expect(container.textContent).not.toContain("Moira");
    expect(container.textContent).toContain("传统星盘");
  });

  it("QiZhengElectionDynamicPanel 无接口/原版内部文案泄漏且移除裸灰内联边框", () => {
    const { container } = render(<QiZhengElectionDynamicPanel />);
    expect(container.textContent).not.toContain("接口");
    expect(container.textContent).not.toContain("使用原版");
    expect(container.textContent).toContain("启用多条件组合");
    expect(container.innerHTML).not.toMatch(/#999|#bbb|#aaa/i);
  });

  it("QiZhengKinPanel 顶栏保持单行主类页签，二级子页签内置于内容舱避免切换 CLS", () => {
    const kinResult = {
      source: "kinastro",
      qizheng: {
        chart: { mingGongBranchName: "午" },
        planets: [{ name: "太阳", longitude: 56.8 }],
        houses: [{ index: 0, name: "命宫", branchName: "午" }],
        dasha: { current: { palace_name: "财帛宫", start_age: 19, end_age: 38, lord: "水星", branch_name: "巳", start_year: 2009, end_year: 2028 } },
        transit: { year: 2026, month: 10, day: 8, hour: 12, minute: 0 },
      },
      sections: [
        { title: "起盘", rows: [{ label: "命宫地支", value: "午" }] },
        { title: "年限", rows: [{ label: "当前大限", value: "财帛宫" }] },
      ],
    };
    const { container } = render(<QiZhengKinPanel result={kinResult} display={{}} />);
    const header = container.querySelector(".qizheng-pro-tab-header");
    expect(header?.querySelector(".qizheng-pro-subtabs")).toBeNull();
    expect(container.querySelector(".qizheng-tab-content .qizheng-pane-subtabs")).toBeTruthy();
  });
});

describe("Wave 5 · 印占 Apple HIG、令牌修复与移动端精简", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(invokeUniversalBackendRpc).mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("india-stage.css 零 --vd-* 未定义前缀且为 .horosa-india-sbc 声明 container-type: inline-size", () => {
    const stageCss = readCss(VEDIC_RENDERER_DIR, "india-stage.css");
    const vargaCss = readCss(VEDIC_RENDERER_DIR, "varga-grid.css");
    const polishCss = readCss(VEDIC_STYLE_DIR, "vedic-polish.css");

    expect(stageCss).not.toMatch(/--vd-/);
    expect(stageCss).toContain("--vedic-board-bg");
    expect(stageCss).toContain("--vedic-graha-mars");
    expect(stageCss).toMatch(/\.horosa-india-sbc\s*\{[^}]*container-type:\s*inline-size;/);

    expect(vargaCss).toContain("@media (hover: hover) and (pointer: fine)");
    expect(vargaCss).toContain("@media (prefers-reduced-motion: reduce)");
    expect(polishCss).toContain("@media (prefers-reduced-motion: reduce)");
  });

  it("VedicKpHoraryPanel 将 asc_driven_placidus 映射为中文并清除内部英文与冻结问时泄漏", async () => {
    const sourceActive = [
      ["Maha", "Mars", "2022-07-27 18:28", "2029-07-27 12:28", "2022-07-27T18:28:55.663326", "2029-07-27T12:28:55.663326"],
    ];
    const mockResult = {
      available: true,
      number: 1,
      targetLon: 0.388889,
      cuspMode: "asc_driven_placidus",
      cuspAscMismatchDeg: null,
      cusps: Array.from({ length: 12 }, (_, i) => i * 30),
      cuspalSubLords: Array.from({ length: 12 }, (_, i) => ({
        house: i + 1,
        cuspLon: i * 30,
        nakIndex: i,
        starLord: "Ketu",
        subLord: "Venus",
      })),
      invariantCslMatchesSegment: true,
      significators: Object.fromEntries(
        ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"].map((name) => [
          name,
          { A: [1], B: [2], C: [3], D: [], ranked: [1, 2, 3] },
        ]),
      ),
      nodeProxy: { Rahu: { basis: "signLord", houses: [11] } },
      judgement: { available: true, matter: "general", label: "通用", verdict: "undetermined", primaryHouse: 1, chain: ["推演链"] },
      vara: { civil: "Sun", sunrise: "Sun", basisUsed: "sunrise", note: "日出为准" },
      rulingPlanets: {
        lagnaSignLord: "Jupiter", lagnaNakLord: "Venus", moonSignLord: "Venus", moonNakLord: "Mars",
        weekdayLord: "Sun", lagnaSubLord: "Venus", moonSubLord: "Mercury",
        set: ["Jupiter", "Venus"],
        components7: ["lagnaSignLord", "lagnaNakLord", "moonSignLord", "moonNakLord", "weekdayLord", "lagnaSubLord", "moonSubLord"],
      },
      dashaPath: {
        available: true,
        seedLord: "Mars",
        yearLengthDays: 365.25,
        moonNakshatra: {},
        levels: sourceActive.map(([levelName, lord, start, end, startIso, endIso], idx) => ({
          level: idx + 1,
          levelName,
          periods: Array.from({ length: 9 }, (_, j) => ({
            lord, start, end, startIso, endIso, ...(j === 0 ? { active: true } : {}),
          })),
        })),
      },
      timingWindows: [],
    };
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode: 0,
      Result: mockResult,
      completePrashnaAvailable: false,
    });

    const { container } = render(
      <VedicKpHoraryPanel
        fields={{ indiaAyanamsa: "lahiri", latitude: 19.076, longitude: 72.8777 }}
        chartParams={{ zone: "+05:30" }}
      />,
    );

    expect(container.textContent).toContain("锁定问卦时刻");
    expect(container.textContent).not.toContain("冻结问时");
    expect(container.textContent).not.toContain("仅为问事盘几何层");

    fireEvent.change(screen.getByLabelText("KP 冻结问事时刻"), { target: { value: "2026-10-11 12:34:00" } });
    fireEvent.click(screen.getByRole("button", { name: "计算 KP 十二宫始" }));

    const resultEl = await screen.findByLabelText("KP 十二宫始");
    expect(resultEl.textContent).toContain("按问数反解上升 · 普拉西度斯分宫");
    expect(resultEl.textContent).not.toContain("asc_driven_placidus");
    expect(resultEl.textContent).toContain("九曜征象星");
    expect(resultEl.textContent).toContain("子主星（CSL）");
  });

  it("VedicSettingsSidebar 在抽屉模式下不再重复渲染固定参数栏行", () => {
    const { container } = render(
      <VedicSettingsSidebar
        fields={{}}
        onFieldsChange={vi.fn()}
        viewMode="pro"
        inDrawer
        onTogglePin={vi.fn()}
      />,
    );
    expect(container.querySelector(".vedic-drawer-pin-row")).toBeNull();
    expect(container.textContent).not.toContain("将参数栏固定在左侧？");
  });

  it("VedicStudio 移动端将命令栏精简为简明/专业、盘面/星表、盘式与视图弹层及参数按钮", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query,
      matches: query === "(max-width: 767px)",
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    const rawFixture = (moduleResults as any).india;
    render(
      <VedicStudio
        chart={{ kind: "india", params: { date: "2003-11-28", time: "16:30:25", zone: "+08:00", hsys: 0 } }}
        result={rawFixture}
      />,
    );

    const bar = screen.getByRole("banner", { name: "印占移动端控制栏" });
    expect(within(bar).getByRole("radio", { name: "简明" })).toBeVisible();
    expect(within(bar).getByRole("radio", { name: "专业" })).toBeVisible();
    expect(within(bar).getByRole("radiogroup", { name: "移动端主视图" })).toBeVisible();
    expect(within(bar).getByRole("button", { name: "盘式与视图" })).toBeVisible();
    expect(within(bar).getByRole("button", { name: "参数" })).toBeVisible();
    expect(within(bar).queryByRole("radiogroup", { name: "盘式快捷切换" })).toBeNull();
    expect(within(bar).queryByRole("radiogroup", { name: "星曜标注" })).toBeNull();

    fireEvent.click(within(bar).getByRole("button", { name: "盘式与视图" }));
    const styleGroup = await screen.findByRole("radiogroup", { name: "盘式快捷切换" });
    expect(styleGroup).toBeInTheDocument();
    expect(screen.getByRole("radiogroup", { name: "星曜标注" })).toBeInTheDocument();
    fireEvent.click(within(styleGroup).getByRole("radio", { name: "北印" }));
    await waitFor(() => {
      expect(screen.getByRole("region", { name: "印度星盘" }).querySelector(".xuanyu-india-north-board")).toBeTruthy();
    });
  });
});
