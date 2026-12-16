import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  buildCrossSystemResonance,
  extractAstroSignal,
  extractBaziSignal,
  extractGenericSignal,
  extractZiweiSignal,
} from "../src/ai/agent/chartFactSignals";
import {
  AgentTechniqueWorkbenchOnlyError,
  calculateChartUnified,
  extractChartFactSummary,
  normalizeAgentChartKind,
  resolveAgentCalculationSupport,
} from "../src/ai/agent/dimensionCalculators";
import {
  OVERVIEW_EXTENSION_CATALOG,
  computeOverviewTechnique,
  mergeOverviewTechnique,
} from "../src/ai/agent/overviewHydrator";
import type { OrchestrationResult } from "../src/ai/agent/types";
import { AgentStageSidebar } from "../src/ai/hub/AgentStageSidebar";
import { KIND_CAPABILITIES } from "../src/platform/nativeCapabilities";
import type { UserProfile } from "../src/profile/profileManager";
import type { Chart } from "../src/types";
import { toUserFriendlyError } from "../src/utils/userFriendlyError";

const SAMPLE_PROFILE: UserProfile = {
  id: "self-1",
  name: "星旅者",
  gender: "male",
  date: "1990-01-01",
  time: "12:00:00",
  zone: "+08:00",
  latitude: 30,
  longitude: 120,
  cityName: "杭州",
  createdAt: 1,
  updatedAt: 1,
};

const MOCK_BAZI_CHART: Chart = {
  kind: "bazi",
  name: "星旅者",
  params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", gender: "male" },
  result: {
    fourColumns: {
      year: { ganzi: "己巳", stem: { cell: "己", relative: "伤" }, branch: { cell: "巳" } },
      month: { ganzi: "丙子", stem: { cell: "丙", relative: "比" }, branch: { cell: "子" } },
      day: { ganzi: "丙寅", stem: { cell: "丙", relative: "日元" }, branch: { cell: "寅" } },
      time: { ganzi: "甲午", stem: { cell: "甲", relative: "枭" }, branch: { cell: "午" } },
    },
    analysis: {
      strength: { verdict: "身强", xiyong: "喜土、金、水" },
      geju: { name: "正官格" },
    },
    wuxingStat: {
      scores: [
        { label: "木", percent: 18 },
        { label: "火", percent: 42 },
        { label: "土", percent: 20 },
        { label: "金", percent: 6 },
        { label: "水", percent: 14 },
      ],
    },
    direction: [
      { ganzi: "乙亥", age: 9, year: 1998, endYear: 2007, relative: "印" },
      { ganzi: "癸酉", age: 29, year: 2018, endYear: 2030, relative: "官" },
    ],
  },
} as unknown as Chart;

const MOCK_ZIWEI_CHART: Chart = {
  kind: "ziwei",
  name: "星旅者",
  params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", gender: "male" },
  result: {
    wuxingJuText: "土五局",
    yearGan: "己",
    lifeMaster: "武曲",
    bodyMaster: "天机",
    birth: "1990-01-01 11:56:00",
    houses: [
      {
        name: "命宫",
        ganzi: "辛未",
        majorStars: [{ name: "天梁" }],
      },
      {
        name: "田宅宫",
        ganzi: "甲戌",
        majorStars: [{ name: "武曲" }],
        minorStars: [{ name: "文曲" }],
      },
      {
        name: "子女宫",
        ganzi: "戊辰",
        majorStars: [{ name: "贪狼" }],
      },
    ],
  },
} as unknown as Chart;

const MOCK_ASTRO_HOROSA_CHART: Chart = {
  kind: "astrology",
  name: "星旅者",
  params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00" },
  result: {
    chart: {
      objects: [
        { id: "Sun", lon: 280.6, signlon: 10.6, sign: "Capricorn", house: "House10" },
        { id: "Moon", lon: 328.2, signlon: 28.2, sign: "Aquarius", house: "House11" },
        { id: "Mercury", lon: 295.0, sign: "Capricorn", house: "House10" },
        { id: "Venus", lon: 311.0, sign: "Aquarius", house: "House11" },
        { id: "Mars", lon: 248.0, sign: "Sagittarius", house: "House9" },
        { id: "Jupiter", lon: 95.0, sign: "Cancer", house: "House4" },
        { id: "Saturn", lon: 285.0, sign: "Capricorn", house: "House10" },
        { id: "Uranus", lon: 276.0, sign: "Capricorn", house: "House10" },
        { id: "Neptune", lon: 282.0, sign: "Capricorn", house: "House10" },
        { id: "Pluto", lon: 227.0, sign: "Scorpio", house: "House8" },
      ],
      houses: [
        { id: "House1", lon: 15.3, sign: "Aries" },
        { id: "House10", lon: 279.1, sign: "Capricorn" },
      ],
    },
    aspects: {
      normalAsp: {
        Sun: {
          Exact: [{ id: "Neptune", asp: 0, orb: 1.4 }],
          Applicative: [],
          Separative: [],
        },
        Jupiter: {
          Exact: [{ id: "Uranus", asp: 180, orb: 0.9 }],
        },
      },
    },
  },
} as unknown as Chart;

const MOCK_QIMEN_CHART: Chart = {
  kind: "qimen",
  name: "奇门遁甲·即时起课",
  params: { date: "2026-12-14", time: "00:30:00" },
  result: {
    ju: "阴遁一局下元",
    pan: { juText: "阴遁一局下元", zhiFu: "天柱", zhiShi: "惊门", xunShou: "甲寅癸" },
  },
} as unknown as Chart;

describe("Multi-Dimension Overview Cockpit & Signal Extractors", () => {
  it("extracts genuine signals for Bazi, Ziwei, Horosa Astro, and Qimen without profile boilerplate", () => {
    const bazi = extractBaziSignal(MOCK_BAZI_CHART);
    expect(bazi?.pillars.map((p) => `${p.stem}${p.branch}`)).toEqual(["己巳", "丙子", "丙寅", "甲午"]);
    expect(bazi?.dayMaster).toBe("丙火");
    expect(bazi?.wuxingBars.find((b) => b.key === "fire")?.percent).toBe(42);

    const ziwei = extractZiweiSignal(MOCK_ZIWEI_CHART);
    expect(ziwei?.juText).toBe("土五局");
    expect(ziwei?.lifeStars).toContain("天梁");
    expect(ziwei?.sihua.map((s) => `${s.hua}:${s.star}`)).toEqual(["禄:武曲", "权:贪狼", "科:天梁", "忌:文曲"]);

    const astro = extractAstroSignal(MOCK_ASTRO_HOROSA_CHART);
    expect(astro?.bigThree.slice(0, 3).map((b) => `${b.role}${b.sign}`)).toEqual(["太阳摩羯", "月亮水瓶", "上升白羊"]);
    // 10 main planets + Asc = 11 bodies (5 Earth / 11 = 45%, exact parity with AstroPlainDeck)
    expect(astro?.elementBars.find((b) => b.key === "earth")?.percent).toBe(45);
    expect(astro?.tightAspects).toContain("木星冲天王");

    const qimen = extractGenericSignal(MOCK_QIMEN_CHART, "qimen");
    expect(qimen?.chips.map((c) => `${c.label}:${c.value}`)).toContain("局数:阴遁一局下元");

    const resonance = buildCrossSystemResonance({ bazi, ziwei, astro });
    expect(resonance.length).toBeGreaterThanOrEqual(2);
    expect(resonance.some((line) => line.includes("太阳摩羯"))).toBe(true);

    // Ensure global fact summary no longer outputs boilerplate
    const baziSummary = extractChartFactSummary(MOCK_BAZI_CHART, "bazi");
    const astroSummary = extractChartFactSummary(MOCK_ASTRO_HOROSA_CHART, "natal");
    expect(baziSummary).toContain("己巳");
    expect(baziSummary).not.toContain("命主/盘名");
    expect(astroSummary).toContain("太阳摩羯");
    expect(astroSummary).not.toContain("命主/盘名");
  });

  it("merges concurrent overview hydrations atomically without losing sibling techniques", async () => {
    const calcMock = vi.fn(async (kind: string) => {
      if (kind === "qimen") return MOCK_QIMEN_CHART;
      return {
        kind: "guazhan",
        name: "周易六爻·即时起课",
        params: {},
        result: { cast: { guaName: "地天泰", moving: [1] }, nongli: { dayGanZi: "壬戌" } },
      } as unknown as Chart;
    });

    const [qm, ly] = await Promise.all([
      computeOverviewTechnique({ techniqueKey: "qimen", selfProfile: SAMPLE_PROFILE, calculateChart: calcMock }),
      computeOverviewTechnique({ techniqueKey: "liuyao", selfProfile: SAMPLE_PROFILE, calculateChart: calcMock }),
    ]);

    let state: OrchestrationResult | null = null;
    state = mergeOverviewTechnique(state, qm);
    state = mergeOverviewTechnique(state, ly);

    expect(state.groundedFacts.map((f) => f.key)).toEqual(["qimen", "liuyao"]);
    expect(state.projection.secondaryCharts.qimen).toBeTruthy();
    expect(state.projection.secondaryCharts.guazhan).toBeTruthy();
  });

  it("renders AgentStageSidebar cockpit, separates dayun companion badge, triggers auto-hydration, and dispatches oracle ask", async () => {
    const onHydrate = vi.fn();
    const onFocusStage = vi.fn();
    const askListener = vi.fn();
    window.addEventListener("xuanyu:oracle-ask", askListener);

    const orchestration: OrchestrationResult = {
      plan: {
        intent: "comprehensive_natal",
        intentLabel: "全景命盘总览",
        serviceMode: "multi_synthesis",
        recommendedTechniques: [],
        needsSelfBirth: true,
        needsPartnerBirth: false,
        needsInstantCase: false,
        primaryStageKind: "bazi",
        followupHints: [],
        source: "local",
      },
      steps: [],
      groundedFacts: [
        { key: "bazi", label: "四柱八字", status: "computed", summary: "四柱 己巳 丙子 丙寅 甲午", sourceSignature: "s1", kind: "bazi" },
        { key: "ziwei", label: "紫微斗数", status: "computed", summary: "土五局", sourceSignature: "s2", kind: "ziwei" },
        { key: "natal", label: "西洋占星", status: "missing", summary: "等待实时排盘", sourceSignature: "", kind: "astrology" },
        { key: "dayun", label: "大运流年", status: "computed", summary: "癸酉大运", sourceSignature: "s1", kind: "bazi" },
      ],
      projection: {
        primaryKind: "bazi",
        primaryChart: MOCK_BAZI_CHART,
        secondaryCharts: { bazi: MOCK_BAZI_CHART, ziwei: MOCK_ZIWEI_CHART },
      },
      actions: {},
      computedAt: Date.now(),
      subjectSignature: "sig",
    };

    render(
      <AgentStageSidebar
        activeProfile={SAMPLE_PROFILE}
        orchestration={orchestration}
        activeStageKind="bazi"
        onHydrateTechnique={onHydrate}
        onFocusStage={onFocusStage}
        onOpenFullStudio={vi.fn()}
        onQuickStartTechnique={vi.fn()}
      />,
    );

    // Auto-hydrates missing natal on mount
    await waitFor(() => {
      expect(onHydrate).toHaveBeenCalledWith("natal");
    });

    // Exclusive 当前主盘 badge on bazi, 同盘联动 on dayun
    expect(screen.getAllByText("当前主盘")).toHaveLength(1);
    expect(screen.getByText("同盘联动")).toBeTruthy();

    // Renders real Bazi pillars & five-element telemetry
    expect(screen.getByLabelText("八字五行能量分布")).toBeTruthy();
    expect(screen.getByLabelText("四柱八字干支")).toBeTruthy();

    // Clicking 多维合参问策 dispatches oracle event
    fireEvent.click(screen.getByRole("button", { name: /多维合参问策/ }));
    expect(askListener).toHaveBeenCalledTimes(1);

    // Clicking 奇门遁甲 in extension shelf triggers hydration
    fireEvent.click(screen.getByRole("button", { name: /奇门遁甲/ }));
    expect(onHydrate).toHaveBeenCalledWith("qimen");

    window.removeEventListener("xuanyu:oracle-ask", askListener);
  });

  it("locks OVERVIEW_EXTENSION_CATALOG kinds to KIND_CAPABILITIES and intercepts workbench-only kinds pre-flight", async () => {
    const capKinds = new Set(KIND_CAPABILITIES.map((c) => c.kind));
    for (const item of OVERVIEW_EXTENSION_CATALOG) {
      expect(capKinds.has(item.kind)).toBe(true);
      const support = resolveAgentCalculationSupport(item.kind);
      expect(["calculate-chart", "client-offline"]).toContain(support.mode);
    }

    expect(normalizeAgentChartKind("qizheng")).toBe("qizhengkin");
    expect(normalizeAgentChartKind("guolao")).toBe("qizhengkin");
    expect(normalizeAgentChartKind("vedic")).toBe("india");
    expect(normalizeAgentChartKind("liuren")).toBe("liureng-gods");
    expect(resolveAgentCalculationSupport("qizheng").mode).toBe("calculate-chart");
    expect(resolveAgentCalculationSupport("synastry").mode).toBe("dedicated-synastry");
    expect(resolveAgentCalculationSupport("solarreturn").mode).toBe("workbench-only");
    expect(resolveAgentCalculationSupport("heluo").mode).toBe("workbench-only");

    await expect(
      calculateChartUnified("solarreturn", "太阳返照", { date: "1990-01-01", time: "12:00:00" }),
    ).rejects.toBeInstanceOf(AgentTechniqueWorkbenchOnlyError);

    const wbResult = await computeOverviewTechnique({
      techniqueKey: "heluo",
      selfProfile: SAMPLE_PROFILE,
    });
    expect(wbResult.nextFact.status).toBe("missing");
    expect(wbResult.nextFact.detail).toBe("workbench-only");
    expect(wbResult.nextFact.summary).not.toContain("请求参数不正确");
    expect(toUserFriendlyError("请求参数不正确")).not.toContain("请求参数不正确");
  });

  it("extracts authentic signals for qizhengkin, Rust liureng-gods, taiyi (without gender leak), and Chinese india nakshatra", () => {
    const qzSig = extractGenericSignal(
      {
        kind: "qizhengkin",
        name: "七政",
        params: {},
        result: {
          qizheng: {
            chart: { mingGongBranchName: "戌", limingText: "346.19°" },
            houses: [{ signChinese: "戌宫(降娄)" }],
            planets: [
              { name: "太阳", mansionText: "斗0.30°" },
              { name: "太阴", mansionText: "虚5.40°" },
            ],
          },
        },
      } as unknown as Chart,
      "qizheng",
    );
    expect(qzSig?.chips.map((c) => `${c.label}:${c.value}`)).toEqual([
      "命宫:戌宫(降娄)",
      "太阳:斗0.30°",
      "太阴:虚5.40°",
      "立命度:346.19°",
    ]);

    const lrSig = extractGenericSignal(
      {
        kind: "liureng-gods",
        name: "大六壬",
        params: { date: "2026-12-14", time: "00:30:00", zone: "+08:00" },
        result: {
          liureng: {
            nongli: { dayGanZi: "壬戌", time: "庚子" },
            xun: { 旬空: "子丑" },
            keCuang: null,
          },
        },
      } as unknown as Chart,
      "liureng",
    );
    expect(lrSig?.chips.some((c) => c.label === "日柱" && c.value === "壬戌")).toBe(true);
    expect(lrSig?.chips.some((c) => c.label === "月将")).toBe(true);
    expect(lrSig?.chips.some((c) => c.label === "三传" && c.value.includes("→"))).toBe(true);
    expect(lrSig?.chips.some((c) => c.label === "旬空" && c.value === "子丑")).toBe(true);

    const tySig = extractGenericSignal(
      {
        kind: "taiyi",
        name: "太乙",
        params: {},
        result: {
          zhao: "乾造",
          raw: { 局式: { 文: "陰遁四十九局" } },
          taiyiPalace: "巽",
          homeCal: 16,
          awayCal: 1,
          skyeyes: "乾",
        },
      } as unknown as Chart,
      "taiyi",
    );
    expect(tySig?.chips.find((c) => c.label === "太乙局")?.value).toBe("阴遁四十九局");
    expect(tySig?.summaryLine).not.toContain("乾造");

    const indSig = extractGenericSignal(
      {
        kind: "india",
        name: "印占",
        params: {},
        result: {
          chart: { houses: [{ id: "House1", sign: "Pisces", lon: 345 }] },
          jyotish: {
            nakshatras: { Moon: { name: "Dhanishta", label: "虚", pada: 4 } },
            dasha: { vimshottari: { current: { lord: { label: "土星" } } } },
          },
        },
      } as unknown as Chart,
      "vedic",
    );
    expect(indSig?.chips.map((c) => `${c.label}:${c.value}`)).toEqual([
      "恒星上升:双鱼座",
      "月亮星宿:虚宿4足",
      "当前大运:土星大运",
    ]);
  });
});
