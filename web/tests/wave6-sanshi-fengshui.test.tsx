import React from "react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { LuoPanDial, FENGSHUI_WORKSPACE_MODES } from "../src/renderers/luopan/LuoPanDial";
import LuopanDialSvg from "../src/platform/fengshui/charts/LuopanDial.jsx";
import { SanShiUnifiedBoard } from "../src/renderers/sanshi/SanShiUnifiedBoard";
import { CirclePan } from "../src/renderers/liuren/LiuRenCirclePan";

const readSrc = (rel: string) => readFileSync(path.resolve(process.cwd(), "src", rel), "utf8");

function installCanvasStub() {
  const ctx = new Proxy(
    {},
    {
      get: (_target, key) =>
        typeof key === "symbol" ? undefined : key === "measureText" ? () => ({ width: 0 }) : () => undefined,
      set: () => true,
    },
  );
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as any);
}

beforeEach(() => {
  localStorage.clear();
  installCanvasStub();
  if (!(window as any).ResizeObserver) {
    (window as any).ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Wave 6 · 风水两模式整合、主题令牌、罗盘物理与文案净化", () => {
  it("LuoPanDial 合并为 2 个清晰终端用户模式，零禁用装饰按钮、零 alert()、零禁词泄漏", () => {
    expect(FENGSHUI_WORKSPACE_MODES.map((m) => m.label)).toEqual(["户型纳气画布", "二十派罗盘理气"]);

    const { container } = render(<LuoPanDial />);
    const modeGroup = screen.getByRole("radiogroup", { name: "风水工作模式" });
    const radios = within(modeGroup).getAllByRole("radio");
    expect(radios).toHaveLength(2);
    expect(radios.map((r) => r.textContent?.trim())).toEqual(["户型纳气画布", "二十派罗盘理气"]);

    // 切到轻量方位标注视图，验证不再存在 3 枚永久禁用装饰按钮与空 span 图标
    fireEvent.click(screen.getByRole("button", { name: "轻量方位标注" }));
    const geometryPane = screen.getByTestId("fengshui-pane-geometry");
    expect(within(geometryPane).queryByText(/八宅盘法（用完整技法页签）/)).toBeNull();
    expect(within(geometryPane).queryByText(/玄空飞星盘法（用引擎工作台）/)).toBeNull();
    expect(within(geometryPane).queryByText(/综合廿四山罗盘（用源码工作台）/)).toBeNull();
    expect(within(geometryPane).queryByText(/盘面样式（用引擎画布）/)).toBeNull();
    expect(within(geometryPane).getByText(/载入你的户型平面图/)).toBeInTheDocument();

    // 切换到二十派罗盘理气，默认进入交互罗盘
    fireEvent.click(within(modeGroup).getByRole("radio", { name: "二十派罗盘理气" }));
    expect(screen.getByTestId("fengshui-pane-engine").hidden).toBe(false);

    // 渲染输出不得包含禁用内部术语与敬称「您」
    const renderedText = container.textContent || "";
    expect(renderedText).not.toMatch(/引擎工作台|源码工作台|本地理气引擎实算|您的户型/);

    // 源码静态守卫：零 window.alert / alert()、零硬编码导出底色 #080e18、零 凭据
    const dialSrc = readSrc("renderers/luopan/LuoPanDial.tsx");
    const stageSrc = readSrc("renderers/luopan/LuoPanStage.tsx");
    const zhaiduanSrc = readSrc("platform/fengshui/liqi/zhaiduanSchool.jsx");
    expect(dialSrc).not.toMatch(/\balert\s*\(/);
    expect(dialSrc).not.toContain("#080e18");
    expect(dialSrc).not.toMatch(/引擎工作台|源码工作台/);
    expect(stageSrc).not.toContain("您的");
    expect(zhaiduanSrc).not.toContain("凭据");
  });

  it("metaphysics-fengshui.css 零 .tarot-* 规则，并完整桥接 --horosa-surface-raised / --fs-* 到 --xy-*", () => {
    const css = readSrc("styles/modules/metaphysics/metaphysics-fengshui.css");
    expect(css).not.toMatch(/\.tarot-/);
    expect(css).toContain("--horosa-surface-raised: var(--xy-surface-raised)");
    expect(css).toContain("--fs-text: var(--xy-text)");
    expect(css).toContain("--fs-muted: var(--xy-text-secondary)");
    expect(css).toContain("--fs-gold: var(--xy-gold)");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");

    const p4Css = readSrc("renderers/luopan/fengshui-p4.css");
    expect(p4Css).not.toMatch(/--xy-touch:\s*(26|28|32)px/);
    expect(p4Css).toContain("--xy-touch: 44px");
  });

  it("FengshuiEngineWorkspacePanel 零未定义 --surface 及裸 hex 泄漏", () => {
    const src = readSrc("renderers/FengshuiEngineWorkspacePanel.tsx");
    expect(src).not.toMatch(/var\(\s*--surface\b/);
    expect(src).not.toMatch(/#cf1322|#64748b|#b88a3e|#1497a8/i);
    expect(src).not.toContain("本地理气引擎实算");
    expect(src).toContain("var(--xy-surface)");
    expect(src).toContain("var(--xy-danger)");
    expect(src).toContain("var(--xy-text-secondary)");
  });

  it("LuopanDial 具备罗盘旋转状态、天池磁针以及触控点按/拖拽读数", () => {
    const onDegChange = vi.fn();
    const { container } = render(
      <LuopanDialSvg deg={45} zuoShan="子" xiangShan="午" size={400} onDegChange={onDegChange} />,
    );
    const svg = container.querySelector("svg.horosa-fs-luopan") as SVGSVGElement;
    expect(svg).toBeTruthy();
    expect(svg.getAttribute("data-compass-deg")).toBe("45.0");
    expect(svg.getAttribute("data-dragging")).toBe("false");
    expect(svg.querySelector(".horosa-fs-luopan-cursor")).toBeTruthy();
    expect(svg.querySelector(".horosa-fs-luopan-needle")).toBeTruthy();

    Object.defineProperty(svg, "getBoundingClientRect", {
      value: () => ({ left: 0, top: 0, width: 400, height: 400, right: 400, bottom: 400, x: 0, y: 0, toJSON: () => ({}) }),
    });

    // 模拟触控点按外环正东位置（x=350, y=200 => ~90°）
    fireEvent.pointerDown(svg, { clientX: 350, clientY: 200, pointerId: 1, pointerType: "touch" });
    expect(onDegChange).toHaveBeenCalled();
    expect(svg.getAttribute("data-dragging")).toBe("true");
    expect(screen.getByTestId("luopan-readout")).toBeTruthy();

    fireEvent.pointerMove(svg, { clientX: 200, clientY: 350, pointerId: 1, pointerType: "touch" });
    fireEvent.pointerUp(svg, { clientX: 200, clientY: 350, pointerId: 1, pointerType: "touch" });
    expect(svg.getAttribute("data-dragging")).toBe("false");
    // 抬指后触控读数保持可读
    expect(screen.getByTestId("luopan-readout")).toBeTruthy();
  });
});

describe("Wave 6 · 三式合盘移动端 390px 分层聚焦视图", () => {
  const sampleProps = {
    moment: { date: "2026-06-15", time: "12:00:00", zone: "+08:00" },
    nongli: { month: "五月", day: "初一", leap: false },
    liureng: { fourColumns: { year: "丙午", month: "甲午", day: "壬子", time: "丙午" }, nianMing: "庚午" },
    dunjia: {
      yinYangDun: "阳遁",
      juShu: 9,
      realSunTime: "2026-06-15 11:58:00",
      cells: [
        { palaceNum: 1, palaceName: "坎", tianGan: "戊", diGan: "己", god: "值符", tianXing: "天蓬", door: "休" },
        { palaceNum: 5, palaceName: "中", anGan: "癸" },
        { palaceNum: 9, palaceName: "离", tianGan: "丙", diGan: "丁", god: "朱雀", tianXing: "天英", door: "景" },
      ],
    },
    lrLayout: {
      yue: "未",
      downZi: ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"],
      upZi: ["丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥", "子"],
      houseTianJiang: ["贵人", "螣蛇", "朱雀", "六合", "勾陈", "青龙", "天空", "白虎", "太常", "玄武", "太阴", "天后"],
    },
    keData: { raw: [["贵人", "丑", "壬"], ["螣蛇", "寅", "丑"], ["朱雀", "卯", "子"], ["六合", "辰", "卯"]] },
    sanChuan: { cuang: ["甲子", "乙丑", "丙寅"], tianJiang: ["贵人", "青龙", "太阴"] },
    outerData: {
      housesByBranch: { 子: ["命"], 午: ["迁"] },
      starsByBranch: { 子: ["太乙"], 午: ["文昌"] },
      starsByBranchFull: { 子: ["太乙"], 午: ["文昌"] },
    },
  };

  it("在 <768px 移动端渲染 太乙 / 奇门 / 六壬 / 全盘 分段切换并支持切换各聚焦视图", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query,
      matches: query === "(max-width: 767px)",
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));

    render(<SanShiUnifiedBoard {...sampleProps} />);
    const switcher = screen.getByTestId("sanshi-layer-switch");
    const radios = within(switcher).getAllByRole("radio");
    expect(radios.map((r) => r.textContent?.trim())).toEqual(["太乙", "奇门", "六壬", "全盘"]);

    // 默认聚焦奇门九宫（清晰可读，非挤缩全盘）
    expect(screen.getByTestId("sanshi-focus-qimen")).toBeVisible();
    expect(screen.queryByTestId("sanshi-unified-board")).toBeNull();

    // 切到太乙
    fireEvent.click(within(switcher).getByRole("radio", { name: "聚焦太乙外圈" }));
    expect(screen.getByTestId("sanshi-focus-taiyi")).toBeVisible();

    // 切到六壬
    fireEvent.click(within(switcher).getByRole("radio", { name: "聚焦六壬课传" }));
    expect(screen.getByTestId("sanshi-focus-liuren")).toBeVisible();

    // 切到全盘
    fireEvent.click(within(switcher).getByRole("radio", { name: "显示三式全盘" }));
    expect(screen.getByTestId("sanshi-unified-board")).toBeVisible();
  });
});

describe("Wave 6 · 六壬 / 遁甲 / 太乙 主题对比度、动效减免与触控契约", () => {
  it("六壬与奇门 CSS 包含 prefers-reduced-motion 且零浅色低对比度裸 hex 泄漏", () => {
    const lrStudioCss = readSrc("styles/modules/liuren/liuren-studio.css");
    const lrWorkspaceCss = readSrc("renderers/liuren/liuren-workspace.css");
    const lrRightDeck = readSrc("renderers/liuren/LiuRenRightDeck.tsx");
    const lrSquareBoard = readSrc("renderers/liuren/LiuRenSquareBoard.tsx");
    const qmStudioCss = readSrc("styles/modules/qimen/qimen-studio.css");
    const qmFaPanel = readSrc("renderers/qimen/QiMenFaP1NativePanel.tsx");
    const qmSettingsPanel = readSrc("renderers/qimen/QiMenSettingsSourceNativePanel.tsx");
    const taiyiCss = readSrc("renderers/taiyi/taiyi-native-board.css");

    expect(lrStudioCss).toContain("@media (prefers-reduced-motion: reduce)");
    expect(lrStudioCss).toContain("liuren-heaven-spin");
    expect(lrWorkspaceCss).toContain("@media (prefers-reduced-motion: reduce)");
    expect(lrWorkspaceCss).not.toMatch(/#fbbf24|#60a5fa|#f87171/i);
    expect(lrWorkspaceCss).not.toMatch(/var\(--xy-text-muted,\s*var\(--xy-text-muted/);
    expect(lrRightDeck).not.toMatch(/#3fa45b|#d68a2e/i);
    expect(lrRightDeck).not.toMatch(/var\(--xy-text-muted,\s*var\(--xy-text-muted/);
    expect(lrSquareBoard).not.toContain("--horosa-liuren-");

    expect(qmStudioCss).toContain("@media (prefers-reduced-motion: reduce)");
    expect(qmStudioCss).not.toContain("银灰");
    expect(qmStudioCss).toContain("qimen-compass-settle");
    expect(qmStudioCss).toContain("qimen-ju-settle");
    expect(qmStudioCss).toContain(".qimen-center-alert { font-size: 11px;");
    expect(qmStudioCss).toContain(".qimen-topic-pill { min-height: 44px;");
    expect(qmFaPanel).not.toContain("#888");
    expect(qmSettingsPanel).not.toContain("#888");

    expect(taiyiCss).toContain("@media (prefers-reduced-motion: reduce)");
    expect(taiyiCss).toMatch(/\.taiyi-palace-hit\s*\{[^}]*transition:/s);
    expect(taiyiCss).toMatch(/\.taiyi-stage-head button\s*\{[^}]*min-height:\s*44px/s);
  });

  it("LiuRenCirclePan SVG 文本带完整 textAnchor 与 dominantBaseline 居中对齐", () => {
    const course: any = {
      layout: {
        downZi: ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"],
        upZi: ["丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥", "子"],
        houseTianJiang: ["贵人", "螣蛇", "朱雀", "六合", "勾陈", "青龙", "天空", "白虎", "太常", "玄武", "太阴", "天后"],
      },
      meta: { dayGanZi: "甲子", hourZhi: "午", yue: "未" },
      sanChuan: { name: "元首" },
      panels: { context: { panStyle: { name: "重审" } } },
    };
    const { container } = render(<CirclePan course={course} enabled />);
    const ringTexts = Array.from(container.querySelectorAll("g[data-ring] text"));
    expect(ringTexts.length).toBeGreaterThan(24);
    for (const el of ringTexts) {
      expect(el.getAttribute("text-anchor")).toBe("middle");
      expect(el.getAttribute("dominant-baseline")).toBe("central");
    }
  });
});
