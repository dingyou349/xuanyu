import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useChartPalette, readChartPalette } from "../src/design/useChartPalette";
import { resolveAstrolabePalette } from "../src/renderers/astro/astroWheelPalettes";
import { AstroDualWheel } from "../src/renderers/astro/AstroDualWheel";
import { AstroWheel } from "../src/renderers/astro/AstroWheel";
import { AstroSettingsSidebar, DEFAULT_ASTRO_SETTINGS } from "../src/renderers/astro/AstroSettingsSidebar";
import { AstroChartSettings } from "../src/renderers/astroSettings/AstroChartSettings";
import { TermsEditor } from "../src/renderers/astroClassical/TermsEditor";
import { AstroMobileAspectMatrix } from "../src/renderers/astro/AstroMobileAspectMatrix";
import { RelativeSettingsSidebar } from "../src/renderers/relative/RelativeSettingsSidebar";
import { writeAstroWheelVisualStyle } from "../src/renderers/astro/astroWheelVisualStore";
import { chooseSelectOption } from "./helpers/select";

const WEB_ROOT = path.resolve(__dirname, "..");
const readSrc = (rel: string) => fs.readFileSync(path.join(WEB_ROOT, "src", rel), "utf8");

const SAMPLE_HOUSES = Array.from({ length: 12 }, (_, i) => ({
  id: `House${i + 1}`,
  house: i + 1,
  lon: i * 30,
  size: 30,
}));

const SAMPLE_CHART = {
  kind: "astrology",
  name: "测试盘",
  params: { date: "2000-03-01", time: "16:30:00", zone: "+08:00", latitude: 30, longitude: 120, hsys: 1, zodiacal: 0 },
  result: {
    aspects: {
      normalAsp: {
        Sun: { Exact: [{ id: "Moon", asp: 120, orb: 0.4 }] },
        Moon: { Exact: [{ id: "Sun", asp: 120, orb: 0.4 }] },
      },
    },
    chart: {
      isDiurnal: true,
      houses: SAMPLE_HOUSES,
      objects: [
        { id: "Sun", lon: 15.5, house: 1, movedir: "Direct", sign: "Aries", signlon: 15.5 },
        { id: "Moon", lon: 135.5, house: 5, movedir: "Direct", sign: "Leo", signlon: 15.5 },
        { id: "Mercury", lon: 42.25, house: 2, movedir: "Retrograde", sign: "Taurus", signlon: 12.25 },
      ],
    },
  },
};

describe("Wave 4 — Western Astrology & Synastry Apple HIG Overhaul", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    document.documentElement.setAttribute("data-theme", "ink");
    document.documentElement.removeAttribute("data-xuanyu-tone");
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("useChartPalette 实时响应 ink / paper / snow 三主题并彻底清零 silver", async () => {
    const { result } = renderHook(() => useChartPalette());
    expect(result.current.tone).toBe("ink");
    expect(result.current.isDark).toBe(true);
    expect(result.current.aspects[0]).toBe("#E2B96E");

    act(() => {
      document.documentElement.setAttribute("data-theme", "paper");
      document.documentElement.setAttribute("data-xuanyu-tone", "xuan");
    });
    await waitFor(() => expect(result.current.tone).toBe("paper"));
    expect(result.current.isDark).toBe(false);
    expect(result.current.stroke).toBe("#145952");

    act(() => {
      document.documentElement.setAttribute("data-xuanyu-tone", "snow");
    });
    await waitFor(() => expect(result.current.tone).toBe("snow"));
    expect(result.current.stroke).toBe("#125750");
    expect(result.current.disc).toBe("#F8F9FB");
    expect(readChartPalette().info).toBe("#19558E");

    const snowAstrolabe = resolveAstrolabePalette("astrolabe");
    expect(snowAstrolabe.id).toBe("snow");
    expect(snowAstrolabe.outerRim).toBe("#125750");
    expect(readSrc("renderers/astro/astroWheelPalettes.ts")).not.toMatch(/\bsilver\b|SILVER_PALETTE|#1D5E7A/i);
  });

  it("AstroDualWheel 使用 React useId 唯一滤镜 ID 且在亮色主题启用星曜暗盘时无明暗冲突", () => {
    document.documentElement.setAttribute("data-theme", "paper");
    document.documentElement.setAttribute("data-xuanyu-tone", "snow");
    writeAstroWheelVisualStyle("celestial_dark");

    const pts = [
      { id: "Sun", lon: 15 },
      { id: "Moon", lon: 135 },
    ];
    const { container } = render(
      <div>
        <AstroDualWheel innerPoints={pts} outerPoints={pts} theme="paper" />
        <AstroDualWheel innerPoints={pts} outerPoints={pts} theme="paper" />
      </div>,
    );

    const filters = Array.from(container.querySelectorAll("svg defs filter"));
    expect(filters).toHaveLength(2);
    const ids = filters.map((f) => f.getAttribute("id"));
    expect(ids[0]).toBeTruthy();
    expect(ids[1]).toBeTruthy();
    expect(ids[0]).not.toBe(ids[1]);
    expect(ids).not.toContain("dual-aspect-glow");

    // In celestial_dark on paper/snow, center disc & degree labels must use dark-mode palette (no bright white disc / dark ink text clash)
    const firstSvg = container.querySelector("svg")!;
    const centerCircle = firstSvg.querySelector('circle[r="42"]');
    expect(centerCircle?.getAttribute("fill")).toBe("#142340");
    const degText = firstSvg.querySelector("text.wheel-tabular-num");
    expect(degText?.getAttribute("fill")).toBe("#EEF3FA");
  });

  it("AstroWheel 点击星曜可固定遥测浮层并真正点击「✦ 追问」，支持 Escape 关闭", async () => {
    const oracleSpy = vi.fn();
    window.addEventListener("xuanyu:oracle-ask", oracleSpy);
    const { container } = render(<AstroWheel chartData={SAMPLE_CHART} natalPresentation />);

    const sunNode = container.querySelector('[data-natal-point="Sun"]')!;
    expect(sunNode).toBeTruthy();
    fireEvent.click(sunNode);

    const hud = container.querySelector('[data-wheel-telemetry-hud="single"]') as HTMLElement;
    expect(hud).toBeTruthy();
    expect(hud.getAttribute("data-hud-pinned")).toBe("true");

    const askBtn = within(hud).getByRole("button", { name: "✦ 追问" });
    fireEvent.click(askBtn);
    expect(oracleSpy).toHaveBeenCalledTimes(1);

    // Re-open and close with Escape
    fireEvent.click(sunNode);
    expect(container.querySelector('[data-wheel-telemetry-hud="single"]')).toBeTruthy();
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(container.querySelector('[data-wheel-telemetry-hud="single"]')).toBeNull());
    window.removeEventListener("xuanyu:oracle-ask", oracleSpy);
  });

  it("手机端 AstroWheel 不再重复渲染两个日夜盘切换按钮", () => {
    vi.stubGlobal("matchMedia", (q: string) => ({
      media: q,
      matches: q === "(max-width: 767px)",
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    const { container } = render(<AstroWheel chartData={SAMPLE_CHART} natalPresentation mobileCompact />);
    const cornerSect = container.querySelector(".astro-mobile-hud-sect-btn");
    expect(cornerSect).toBeTruthy();
    expect(screen.queryByRole("button", { name: "日夜盘切换" })).toBeNull();
  });

  it("AstroSettingsSidebar 使用内联确认替代 window.confirm 且移除硬编码日期与唐山市兜底", () => {
    const confirmSpy = vi.spyOn(window, "confirm");
    const onUpdateSettings = vi.fn();
    render(
      <AstroSettingsSidebar
        chartData={{ kind: "astrology", params: {} }}
        settings={{ ...DEFAULT_ASTRO_SETTINGS, termsVariant: 2, triplicity: "Ptolemaic" }}
        onUpdateSettings={onUpdateSettings}
        onRecalculate={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: "选择地点" }).textContent).not.toContain("唐山市");
    expect(screen.getByRole("button", { name: "出生日期与时间" }).textContent).not.toContain("2005-08-14");

    chooseSelectOption("流派预设", "Ptolemy");
    expect(confirmSpy).not.toHaveBeenCalled();
    const alertDialog = screen.getByRole("alertdialog", { name: "确认切换流派预设" });
    expect(alertDialog).toBeVisible();
    fireEvent.click(within(alertDialog).getByRole("button", { name: "确认切换" }));
    expect(onUpdateSettings).toHaveBeenCalledWith(expect.objectContaining({ termsVariant: 1 }));
  });

  it("统一星盘设置抽屉在一处承载 样式 / 相位 / 古典 / 界表 分区", () => {
    render(
      <AstroChartSettings
        mode="chart"
        onClose={vi.fn()}
        values={{}}
        onOrbsApply={vi.fn()}
        onTermsSaved={vi.fn()}
      />,
    );
    const seg = screen.getByRole("group", { name: "星盘设置分区" });
    for (const label of ["样式", "相位", "古典", "界表"]) {
      expect(within(seg).getByRole("button", { name: label })).toBeVisible();
    }
    fireEvent.click(within(seg).getByRole("button", { name: "相位" }));
    expect(screen.getByRole("button", { name: "套用古典半径表" })).toBeVisible();

    fireEvent.click(within(seg).getByRole("button", { name: "界表" }));
    expect(screen.getByRole("button", { name: "导出界表配置" })).toBeVisible();
  });

  it("合盘侧栏去重重复弹层并使用规范度符号与共享按钮", () => {
    render(
      <RelativeSettingsSidebar
        values={{ hsys: 1, zodiacal: 1, siderealAyanamsa: "user" }}
        patch={vi.fn()}
        recalculate={vi.fn()}
        onOpenSingle={vi.fn()}
      />,
    );
    expect(screen.queryByRole("button", { name: "宫位与黄道" })).toBeNull();
    expect(screen.queryByRole("button", { name: "快捷切换" })).toBeNull();
    expect(screen.getByLabelText("参考历元")).toBeInTheDocument();
    expect(screen.queryByLabelText("参考历元 JD")).toBeNull();
    expect(screen.getByRole("button", { name: "星盘与古典设置" })).toBeVisible();
    expect(screen.getByRole("button", { name: "重算合盘" })).toHaveAttribute("data-variant", "default");
  });

  it("移动端支持逐座卡片编辑界表与主要相位列表视图切换", () => {
    vi.stubGlobal("matchMedia", (q: string) => ({
      media: q,
      matches: q === "(max-width: 767px)",
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));

    const { unmount } = render(<TermsEditor embedded values={{}} onSaved={vi.fn()} />);
    expect(screen.getByRole("group", { name: "选择要编辑的星座" })).toBeVisible();
    unmount();

    const palette = resolveAstrolabePalette("astrolabe");
    render(<AstroMobileAspectMatrix chartData={SAMPLE_CHART} palette={palette} />);
    fireEvent.click(screen.getByRole("button", { name: "列表视图" }));
    expect(screen.getByRole("list", { name: "主要相位列表" })).toBeVisible();
  });

  it("静态合规守卫：零禁用文案、零全局 CSS 泄漏、零 1080px 断点冲突与完整降动效支持", () => {
    const wheelCss = readSrc("styles/modules/astro/wheel.css");
    const wheelDeckCss = readSrc("styles/modules/astro/wheel-svg-deck.css");
    const astroStudioCss = readSrc("styles/modules/astro/astro-studio.css");
    const relativeStudioCss = readSrc("styles/modules/relative/relative-studio.css");

    // Zero bare unscoped details / summary / pre rules in wheel.css
    expect(wheelCss).not.toMatch(/^\s*(?:details|summary|pre)\s*\{/m);
    // Unified 1024px desktop threshold (no 1080px clipping band)
    expect(wheelCss).not.toContain("1080px");
    expect(wheelDeckCss).not.toContain("1080px");
    // Telemetry HUD must be clickable
    expect(wheelDeckCss).not.toMatch(/\.wheel-telemetry-hud\s*\{[^}]*pointer-events-none/s);
    // Reduced motion coverage
    expect(astroStudioCss).toContain("prefers-reduced-motion: reduce");
    expect(relativeStudioCss).toContain("prefers-reduced-motion: reduce");
    // No light-theme dark hex fallbacks on aspect tone pills
    expect(astroStudioCss).not.toMatch(/#1f6343|#a63426|#8a6420/i);

    // Copy & legacy hygiene across owned renderers
    expect(readSrc("renderers/astro/AstroSettingsSidebar.tsx")).not.toContain("window.confirm");
    expect(readSrc("renderers/astro/AstroSettingsSidebar.tsx")).not.toMatch(/2005-08-14|唐山市/);
    expect(readSrc("renderers/astro/AstroAnalysisBoard.tsx")).not.toMatch(/patterns \/ almutem/);
    expect(readSrc("renderers/astroEgypt/AstroEgyptDecanPanel.tsx")).not.toMatch(/座 glyph|\(E10\)|\(E4\)|\(E7\)/);
    expect(readSrc("renderers/astroClassical/AstroLifespanPanel.tsx")).not.toContain("Zoller 法 v1");
    expect(readSrc("renderers/astroSettings/AstroOrbSettings.tsx")).not.toContain("moiety");
    expect(readSrc("renderers/astroClassical/TermsEditor.tsx")).not.toMatch(/导出 JSON|导入 JSON|界表 JSON/);
    expect(readSrc("renderers/astro/AstroInfoDeck.tsx")).not.toContain("PC端");
    expect(readSrc("renderers/astro/AstroWheelSvg.tsx")).not.toContain("PC端");
    expect(readSrc("renderers/relative/RelativeComparePanel.tsx")).not.toMatch(/astro_predictive_native 返回错误码|该方向相位段缺失/);
    expect(readSrc("renderers/relative/RelativeScorePanel.tsx")).not.toMatch(/astro_predictive_native 返回错误码|无虚构子分/);
    expect(readSrc("renderers/relative/SynastryBoard.tsx")).not.toContain("马克尼斯盘");
    expect(readSrc("renderers/relative/RelativeSettingsSidebar.tsx")).not.toMatch(/参考历元 JD|º/);
  });
});
