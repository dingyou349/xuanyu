import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { DeckAspectsTab } from "../src/renderers/deck/DeckAspectsTab";
import {
  __resetDeckAspectChart,
  buildAspectSections,
  setDeckAspectChart,
} from "../src/renderers/deck/astroAspectSource";

/**
 * 「相位」页签 四分区回归护栏 —— 与原版 `components/astro/AstroAspect.js` 对齐：
 *   标准相位（按星分组 · 入相 → 正合 → 离相 → 无标 · 误差三位小数）
 *   立即相位（最近离相 + 最近入相；空则「无」）
 *   星座相位（每星一格；空则「无」）
 *   映点 / 反映点（「A 映 B 误差X」/「A 反映 B 误差X」；空则「无」）——标题逐字取原版
 *   `AstroAspect.js:438` 的「映点 / 反映点」。
 *
 * 取数形状取自本机原生返回（1990-01-01 12:00 +08:00 盘的真实键/量级）：
 *   result.aspects.{normalAsp,immediateAsp,signAsp} + result.chart.antiscias.{antiscia,cantiscia}。
 */

const objects = [
  { id: "Sun", lon: 280.4744, sign: "Capricorn", signlon: 10.4744, house: "House10" },
  { id: "Moon", lon: 328.7886, sign: "Aquarius", signlon: 28.7886, house: "House11" },
  { id: "Mercury", lon: 280.9, sign: "Capricorn", signlon: 10.9, house: "House10" },
  { id: "Jupiter", lon: 95.1937, sign: "Cancer", signlon: 5.1937, house: "House4" },
  { id: "Pholus", lon: 95.7534, sign: "Cancer", signlon: 5.7534, house: "House4" },
  { id: "Pars Fortuna", lon: 100.6893, sign: "Cancer", signlon: 10.6893, house: "House4" },
];

/** 原生相位三表 + 映点（真实分桶形状：Obvious 是前三桶的副本，原版不渲染该桶）。 */
const nativeResult = {
  isDiurnal: true,
  chart: {
    objects,
    antiscias: {
      antiscia: [["Jupiter", "Pholus", 0.5597246982519977]],
      cantiscia: [["Mercury", "Pars Fortuna", 0.6893116918636792]],
    },
  },
  aspects: {
    normalAsp: {
      Sun: {
        Applicative: [
          { id: "Moon", asp: 60, orb: 1.5510367399069196 },
          { id: "Mercury", asp: 0, orb: 0.4256000000000001 },
        ],
        Exact: [{ id: "Pholus", asp: 90, orb: 0.05 }],
        Separative: [{ id: "Jupiter", asp: 180, orb: 5.280781818735193 }],
        None: [{ id: "Jupiter", asp: 60, orb: 11.68580287534246 }],
        Obvious: [{ id: "Mercury", asp: 0, orb: 0.4256000000000001 }],
      },
      Jupiter: {
        Applicative: [{ id: "Moon", asp: 120, orb: 2 }],
        Exact: [],
        Separative: [],
        None: [],
        Obvious: [],
      },
      Moon: { Applicative: [], Exact: [], Separative: [], None: [], Obvious: [] },
    },
    immediateAsp: {
      Sun: [
        { id: "Jupiter", asp: 180, orb: 5.28 },
        { id: "Moon", asp: 60, orb: 1.551 },
      ],
    },
    signAsp: {
      Sun: [
        { asp: 0, id: "Mercury" },
        { asp: 60, id: "Moon" },
      ],
      Moon: [],
    },
  },
};

describe("相位页签 · 四分区（原版 AstroAspect 信息架构）", () => {
  beforeEach(() => {
    __resetDeckAspectChart();
  });
  afterEach(() => {
    cleanup();
    __resetDeckAspectChart();
  });

  it("四个分区标题恒在，且标准相位按星分组渲染 入相 / 正合 / 离相 行", () => {
    const { container } = render(<DeckAspectsTab result={nativeResult} />);

    // ① 四个分区标题（顺序：标准 → 立即 → 星座 → 映点·反映点）
    const headings = Array.from(container.querySelectorAll("h4")).map((h) => h.textContent);
    expect(headings).toEqual(["标准相位", "立即相位", "星座相位", "映点 / 反映点"]);

    // ② 标准相位：分组标题 = 源星；组内 入相 → 正合 → 离相 → 无标
    const sunGroup = container.querySelector('[data-asp-group="Sun"]');
    expect(sunGroup).toBeTruthy();
    const tags = Array.from(sunGroup!.querySelectorAll(".asp-type-tag")).map((t) => t.textContent);
    expect(tags).toEqual(["入相", "入相", "正合", "离相"]);

    // 误差三位小数（原版 Math.round(orb*1000)/1000）
    const text = container.textContent || "";
    expect(text).toContain("误差1.551"); // 1.5510367399069196
    expect(text).toContain("误差0.426"); // 0.4256000000000001
    expect(text).toContain("误差5.281"); // 5.280781818735193
    expect(text).toContain("误差11.686"); // 11.68580287534246（None 桶无相位标）

    // ③ 「正」标记：正相位判据默认同整数度（Sun 10.4744 与 Mercury 10.9 同整数度）
    expect(container.querySelectorAll(".asp-partile")).toHaveLength(1);

    // ④ 立即相位：每星一行，同时给最近离相与最近入相（误差在同相位标悬停里）
    expect(screen.getAllByText("离相")).toHaveLength(2); // 标准相位 1 + 立即相位 1
    expect(screen.getAllByText("入相")).toHaveLength(4); // 标准相位 3 + 立即相位 1
    expect(screen.getAllByTitle("误差5.28").length).toBeGreaterThan(0);
    expect(screen.getAllByTitle("误差1.551").length).toBeGreaterThan(0);

    // ⑤ 星座相位：按整座论相（不算容许度）
    expect(container.querySelectorAll(".deck-asp-group--sign")).toHaveLength(2);

    // ⑥ 映点 / 反映点：行式「A 映 B 误差X」
    expect(screen.getByText("映点")).toBeTruthy();
    expect(screen.getByText("反映点")).toBeTruthy();
    expect(text).toContain("误差0.56"); // 0.5597246982519977 → 0.56（原版示例量级）
    expect(text).toContain("人龙星"); // Pholus（轨内 ZH_SYMBOLS 缺项 → 原版 AstroTxtMsg 名）
    expect(text).toContain("误差0.689"); // 0.6893116918636792
    expect(screen.getAllByText("映")).toHaveLength(1);
    expect(screen.getAllByText("反映")).toHaveLength(1);
  });

  it("映点/反映点两数组皆空时整段隐藏（同原版 genAntisciasDom）；立即/星座空则各显「无」", () => {
    const sparse = {
      chart: { objects },
      aspects: {
        normalAsp: {
          Sun: {
            Applicative: [{ id: "Moon", asp: 60, orb: 1.5 }],
            Exact: [],
            Separative: [],
            None: [],
            Obvious: [],
          },
        },
        immediateAsp: {},
        signAsp: {},
      },
    };
    const { container } = render(<DeckAspectsTab chartData={{ result: sparse }} />);

    // 无 chart.antiscias → 映点·反映点整段不渲染（标题不存在）
    const headings = Array.from(container.querySelectorAll("h4")).map((h) => h.textContent);
    expect(headings).toEqual(["标准相位", "立即相位", "星座相位"]);
    expect(screen.queryByText("映点 / 反映点")).toBeNull();
    expect(screen.queryByText("映点")).toBeNull();
    expect(screen.queryByText("反映点")).toBeNull();
    // 立即 / 星座 两个空态
    expect(screen.getAllByText("无")).toHaveLength(2);
  });

  it("映点/反映点任一有数据即保留整段（另组空则显「无」）", () => {
    const onlyAntiscia = {
      chart: {
        objects,
        antiscias: { antiscia: [["Jupiter", "Pholus", 0.5597]], cantiscia: [] },
      },
      aspects: { normalAsp: {}, immediateAsp: {}, signAsp: {} },
    };
    const { container } = render(<DeckAspectsTab chartData={{ result: onlyAntiscia }} />);
    const headings = Array.from(container.querySelectorAll("h4")).map((h) => h.textContent);
    expect(headings).toEqual(["标准相位", "立即相位", "星座相位", "映点 / 反映点"]);
    expect(screen.getByText("映点")).toBeTruthy();
    expect(screen.getByText("反映点")).toBeTruthy();
    expect(screen.getAllByText("映")).toHaveLength(1);
    // 标准/立即/星座皆空 + 反映点空 → 共 4 个「无」
    expect(screen.getAllByText("无")).toHaveLength(4);
  });

  it("外部 store（AstroResultStudio 发布当前盘）即可取数，旧扁平数组仍可兜底", () => {
    // ① store 路径：无 props，仅发布整盘
    setDeckAspectChart({ kind: "astrology", result: nativeResult });
    const fromStore = render(<DeckAspectsTab />);
    expect(fromStore.container.textContent).toContain("误差0.56");
    expect(screen.getByText("标准相位")).toBeTruthy();
    fromStore.unmount();

    // ② 兜底路径：只有父级摊平数组（无原生 Result）
    __resetDeckAspectChart();
    const legacy = render(
      <DeckAspectsTab
        allExact={[]}
        allApp={[{ p1: "Sun", id: "Moon", asp: 60, orb: 1.5 }]}
        allSep={[{ p1: "Sun", id: "Jupiter", asp: 180, orb: 2 }]}
      />,
    );
    const tags = Array.from(legacy.container.querySelectorAll(".asp-type-tag")).map(
      (t) => t.textContent,
    );
    expect(tags).toEqual(["入相", "离相"]);
  });

  it("视图模型：无 Obvious 桶渲染，离相上限口径生效", () => {
    const opts = { onlyApplying: false, separatingOrbCap: 3, partileDef: "same_degree" };
    const vm = buildAspectSections(nativeResult, opts);
    const sun = vm.standard.find((g) => g.body === "Sun")!;
    // Separative Jupiter(5.281) 超离相上限 3 → 整行不入；Obvious 桶恒不渲染
    expect(sun.rows.map((r) => r.phaseKind)).toEqual(["applying", "applying", "exact", "none"]);
    expect(vm.immediate[0].separating?.orb).toBe(5.28);
    expect(vm.sign.map((g) => g.body)).toEqual(["Sun", "Moon"]);
    expect(vm.antiscia.present).toBe(true);
  });
});