import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";

const { calculateChartNative } = vi.hoisted(() => ({ calculateChartNative: vi.fn() }));
vi.mock("../src/platform/tauriBridge", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/platform/tauriBridge")>()),
  calculateChartNative,
  invokeUniversalBackendRpc: vi.fn(async () => ({ ResultCode: 0, Result: {} })),
  isTauri: () => false,
}));

import AcgD3Map, { acgColors } from "../src/platform/acg/AcgD3Map.jsx";
import { COMMON_RING_TONE, POINTER_COLOR } from "../src/renderers/germany/uranian/UranianDialBase.jsx";
import { GEPHEM_PLANET_TOKEN, themeToneOf } from "../src/renderers/germany/UranianGraphicEphemeris";
import { AuxiliaryChartBoard } from "../src/renderers/auxiliary/AuxiliaryChartBoard";
import { ElectionPanel } from "../src/renderers/election/ElectionPanel";
import { saveUranianDisplay } from "../src/ai/original/astro/UranianDialStyle";

const readSrc = (rel: string) => readFileSync(path.resolve(process.cwd(), "src", rel), "utf8");

const electionOracle = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/election-original-source-oracle.json"), "utf8"),
);

const birth = { date: "2000-01-01", time: "12:00:00", zone: "+08:00", latitude: 39, longitude: 116 };
const sampleNatal = {
  kind: "astrology",
  params: birth,
  result: {
    chart: {
      objects: [
        { id: "Sun", lon: 280.029 },
        { id: "Moon", lon: 219.308 },
        { id: "North Node", lon: 125.058 },
        { id: "Asc", lon: 10.254, ra: 6.675 },
        { id: "MC", lon: 275.626 },
      ],
    },
  },
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  calculateChartNative.mockReset();
  calculateChartNative.mockImplementation(async ({ kind }: any) =>
    kind === "germany" ? { result: { tnp: [{ id: "Cupido", lon: 20 }] } } : sampleNatal,
  );
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.removeAttribute("data-xuanyu-tone");
  document.documentElement.removeAttribute("data-horosa-appearance");
});

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.removeAttribute("data-xuanyu-tone");
  document.documentElement.removeAttribute("data-horosa-appearance");
});

describe("Wave 4 Auxiliary · 3-Theme Palette Parity (ink / paper / snow)", () => {
  it("AcgD3Map resolves distinct ink, paper (xuan), and snow palettes via data-theme + data-xuanyu-tone", () => {
    document.documentElement.setAttribute("data-theme", "ink");
    document.documentElement.setAttribute("data-horosa-appearance", "dark");
    const inkMap = new (AcgD3Map as any)({ value: null, lines: null, mapStyle: "classic" });
    const inkTheme = inkMap.computeTheme();

    document.documentElement.setAttribute("data-theme", "paper");
    document.documentElement.setAttribute("data-xuanyu-tone", "xuan");
    document.documentElement.setAttribute("data-horosa-appearance", "light");
    const paperMap = new (AcgD3Map as any)({ value: null, lines: null, mapStyle: "classic" });
    const paperTheme = paperMap.computeTheme();

    document.documentElement.setAttribute("data-theme", "paper");
    document.documentElement.setAttribute("data-xuanyu-tone", "snow");
    document.documentElement.setAttribute("data-horosa-appearance", "light");
    const snowMap = new (AcgD3Map as any)({ value: null, lines: null, mapStyle: "classic" });
    const snowTheme = snowMap.computeTheme();

    expect(inkMap.state.themeName).toBe("dark");
    expect(paperMap.state.themeName).toBe("light");
    expect(snowMap.state.themeName).toBe("snow");

    // All three themes have distinct land & ocean fills; snow never falls back to warm #f4f2ea parchment
    expect(new Set([inkTheme.land, paperTheme.land, snowTheme.land]).size).toBe(3);
    expect(new Set([inkTheme.ocean, paperTheme.ocean, snowTheme.ocean]).size).toBe(3);
    expect(paperTheme.land).toBe("#f4f2ea");
    expect(snowTheme.land).not.toBe("#f4f2ea");
    expect(snowTheme.markerFill).toBe("#0B5245");

    // acgColors supports snow while preserving dark/light boolean compatibility
    expect(acgColors("snow").Sun).not.toBe(acgColors(true).Sun);
    expect(acgColors("snow").Sun).not.toBe(acgColors(false).Sun);
  });

  it("AcgD3Map reacts live to data-xuanyu-tone switching between xuan and snow", async () => {
    document.documentElement.setAttribute("data-theme", "paper");
    document.documentElement.setAttribute("data-xuanyu-tone", "xuan");
    document.documentElement.setAttribute("data-horosa-appearance", "light");
    const ref = React.createRef<any>();
    render(<AcgD3Map ref={ref} value={null} lines={null} mapStyle="classic" />);
    expect(ref.current.state.themeName).toBe("light");

    await act(async () => {
      document.documentElement.setAttribute("data-xuanyu-tone", "snow");
      await Promise.resolve();
    });
    expect(ref.current.state.themeName).toBe("snow");

    await act(async () => {
      document.documentElement.setAttribute("data-theme", "ink");
      document.documentElement.removeAttribute("data-xuanyu-tone");
      document.documentElement.setAttribute("data-horosa-appearance", "dark");
      await Promise.resolve();
    });
    expect(ref.current.state.themeName).toBe("dark");
  });

  it("UranianDialBase has zero --horosa-cinnabar and uses :root --xy-* chart tokens", () => {
    const dialBaseSrc = readSrc("renderers/germany/uranian/UranianDialBase.jsx");
    expect(dialBaseSrc).not.toContain("--horosa-cinnabar");
    expect(dialBaseSrc).not.toContain("#e23b3b");
    expect(dialBaseSrc).not.toContain("#c0392b");
    expect(dialBaseSrc).not.toContain("#1f7a5a");
    expect(COMMON_RING_TONE.davison).toMatch(/^var\(--xy-/);
    expect(POINTER_COLOR).toMatch(/^var\(--xy-/);
  });

  it("UranianGraphicEphemeris renders via 3-theme :root CSS tokens instead of low-contrast #e0a52e", () => {
    expect(GEPHEM_PLANET_TOKEN.Sun).toBe("var(--xy-chart-aspect-0)");
    expect(themeToneOf("Sun")).toBe("var(--xy-chart-aspect-0)");
    expect(themeToneOf("Mars")).toBe("var(--xy-chart-aspect-90)");
    expect(themeToneOf("Venus")).toBe("var(--xy-chart-aspect-120)");
    expect(themeToneOf("UnknownBody")).toBe("var(--xy-text-secondary)");
  });

  it("ElectionPanel, AcgPanel, and BabylonPanel eliminate hardcoded low-contrast hexes and microscopic 9px text", () => {
    const electionSrc = readSrc("renderers/election/ElectionPanel.tsx");
    expect(electionSrc).not.toContain("#d2a01f");
    expect(electionSrc).not.toContain("#2f9e6f");
    expect(electionSrc).not.toContain("#cf5b45");

    const acgSrc = readSrc("renderers/acg/AcgPanel.tsx");
    expect(acgSrc).not.toContain("#94a3b8");
    expect(acgSrc).not.toContain("#f0b45b");

    const babylonSrc = readSrc("renderers/babylon/BabylonPanel.tsx");
    expect(babylonSrc).not.toContain("#bf3c36");
    expect(babylonSrc).not.toContain("#9a6a25");
    expect(babylonSrc).not.toContain("#b78a45");
    expect(babylonSrc).not.toContain("#3d8f74");
    expect(babylonSrc).not.toMatch(/fontSize:\s*9\b/);
    expect(babylonSrc).not.toMatch(/fontSize="(?:7\.5|8|8\.5|9|9\.5)"/);
  });
});

describe("Wave 4 Auxiliary · Exposed sixhouses View, Breakpoints, Touch Targets & Motion", () => {
  it("sixhouses (六宫框) is directly accessible in AuxiliaryChartBoard without toggling showHouseFrames", async () => {
    saveUranianDisplay({ showHouseFrames: false });
    render(<AuxiliaryChartBoard chart={sampleNatal as any} variant="quant" />);

    const sixTab = screen.getByRole("tab", { name: "六宫框" });
    expect(sixTab).toBeVisible();

    fireEvent.click(sixTab);
    expect(screen.getByRole("tab", { name: "六宫框" })).toHaveAttribute("aria-selected", "true");
    expect(await screen.findByTestId("aux-sixhouses-studio")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "宫框选择" }));
    expect(await screen.findByRole("combobox", { name: "六宫框选择" })).toBeVisible();
  });

  it("navigating directly to sixhouses via initialView lands visibly on 六宫框 even when showHouseFrames is false", async () => {
    saveUranianDisplay({ showHouseFrames: false });
    render(<AuxiliaryChartBoard chart={sampleNatal as any} variant="quant" initialView="sixhouses" />);

    expect(screen.getByRole("tab", { name: "六宫框" })).toHaveAttribute("aria-selected", "true");
    expect(await screen.findByTestId("aux-sixhouses-studio")).toBeVisible();
  });

  it("unifies phone breakpoints onto RESPONSIVE_QUERIES.workbenchPhone across auxiliary labs & ACG", () => {
    const files = [
      "renderers/auxiliary/AuxiliaryDicePanel.tsx",
      "renderers/auxiliary/AuxiliarySixHousePanel.tsx",
      "renderers/auxiliary/transform/TransformChartPanel.tsx",
      "renderers/auxiliary/zodiac/ZodiacSystemsPanel.tsx",
      "renderers/acg/AcgReferenceWorkbench.jsx",
      "renderers/election/ElectionPanel.tsx",
      "renderers/mundane/MundanePanel.tsx",
      "renderers/babylon/BabylonPanel.tsx",
    ];
    for (const rel of files) {
      const src = readSrc(rel);
      expect(src, `${rel} must use RESPONSIVE_QUERIES.workbenchPhone`).toContain("RESPONSIVE_QUERIES.workbenchPhone");
      expect(src, `${rel} must not use ad-hoc 1023px phone check`).not.toContain('useCompactViewport("(max-width: 1023px)")');
      expect(src, `${rel} must not use literal 767px string`).not.toMatch(/useCompactViewport\(["']\(max-width:\s*767px\)["']\)/);
    }
  });

  it("enforces 44px (--xy-touch) mobile/coarse touch targets, reduced-motion, and hover guards in modified CSS", () => {
    const acgCss = readSrc("renderers/acg/acg-reference-layout.css");
    expect(acgCss).toContain("var(--xy-touch)");
    expect(acgCss).not.toContain("min-height: 28px");

    const gephemCss = readSrc("renderers/germany/uranian-graphic-ephemeris.css");
    expect(gephemCss).toContain("min-height: var(--xy-touch)");
    expect(gephemCss).not.toContain("--xy-touch: 34px");

    const electionCss = readSrc("renderers/shared/astro-event-workbench.module.css");
    const electionMobileBlock = electionCss.slice(electionCss.indexOf("@media (max-width: 767px)"));
    expect(electionMobileBlock).toContain("min-height: var(--xy-touch)");
    expect(electionMobileBlock).not.toContain("min-height: 30px");
    expect(electionMobileBlock).not.toContain("min-height: 36px");
    expect(electionCss).toContain("@media (prefers-reduced-motion: reduce)");
    expect(electionCss).toContain("@media (hover: hover)");

    const labsCss = readSrc("renderers/auxiliary/auxiliary-labs.css");
    expect(labsCss).toContain("min-height: var(--xy-touch)");
    expect(labsCss).toContain("@media (prefers-reduced-motion: reduce)");
    expect(labsCss).toContain("@media (hover: hover)");
  });

  it("ElectionPanel tabs include sliding tab indicator and AcgReferenceWorkbench uses shared Button", () => {
    const { container } = render(<ElectionPanel chart={{ kind: "astrology", result: electionOracle.charts.c1 }} />);
    expect(container.querySelector('[data-slot="tab-indicator"]')).toBeInTheDocument();

    const acgWorkbenchSrc = readSrc("renderers/acg/AcgReferenceWorkbench.jsx");
    expect(acgWorkbenchSrc).not.toMatch(/<ShadcnButton\s+unstyled[^>]*>重试/);
    expect(acgWorkbenchSrc).toContain('variant="outline" type="button" onClick={() => this.requestAcg');
  });
});

describe("Wave 4 Auxiliary · AGENTS.md End-User Copy Hygiene", () => {
  it("contains zero forbidden pronouns, internal jargon, or typos across modified horary and auxiliary files", () => {
    const horaryPanel = readSrc("renderers/horary/HoraryPanel.tsx");
    const horaryCore = readSrc("platform/horary/horaryCore.js");
    const auxInsights = readSrc("renderers/auxiliary/auxPlainInsights.ts");
    const babylonPanel = readSrc("renderers/babylon/BabylonPanel.tsx");
    const acgPanel = readSrc("renderers/acg/AcgPanel.tsx");
    const mundanePanel = readSrc("renderers/mundane/MundanePanel.tsx");
    const sixHousePanel = readSrc("renderers/auxiliary/AuxiliarySixHousePanel.tsx");

    expect(horaryPanel).not.toContain("您");
    expect(horaryPanel).toContain("不替你下命定结论");

    expect(horaryCore).not.toContain("您");
    expect(horaryCore).toContain("不替你下命定结论");

    expect(auxInsights).not.toContain("本仓");
    expect(auxInsights).not.toContain("原版");
    expect(auxInsights).toContain("严格遵循古典占星原典规则计算");

    expect(babylonPanel).not.toContain("口座");
    expect(babylonPanel).toContain("宫座=恒星黄道 · 毕宿锚");

    expect(acgPanel).toContain("共升落交线（Parans）");
    expect(mundanePanel).toContain("巴博指数（Barbault）");

    expect(sixHousePanel).not.toContain("服务未返回");
    expect(sixHousePanel).toContain("当前盘面暂未生成六宫框数据，请稍后重试");
  });
});
