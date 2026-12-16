import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { AstroInfoDeck } from "../src/renderers/astro/AstroInfoDeck";
import { DeckAspectsTab } from "../src/renderers/deck/DeckAspectsTab";
import { __resetDeckAspectChart, buildAspectSections, setDeckAspectChart } from "../src/renderers/deck/astroAspectSource";
import { MANSIONS_28, arabicMansionIndex, arabicMansionName, monomoiriaLord } from "../src/renderers/deck/astroDeckConstants";

vi.mock("../src/ai/original/astro/astroSnapshotPersist", () => ({ saveAstroSnapshotForChart: vi.fn() }));

describe("相位页签 · 四分区（原版 AstroAspect 信息架构）", () => {
  const objects = [
    { id: "Sun", lon: 280.4744, sign: "Capricorn", signlon: 10.4744, house: "House10" },
    { id: "Moon", lon: 328.7886, sign: "Aquarius", signlon: 28.7886, house: "House11" },
    { id: "Mercury", lon: 280.9, sign: "Capricorn", signlon: 10.9, house: "House10" },
    { id: "Jupiter", lon: 95.1937, sign: "Cancer", signlon: 5.1937, house: "House4" },
    { id: "Pholus", lon: 95.7534, sign: "Cancer", signlon: 5.7534, house: "House4" },
    { id: "Pars Fortuna", lon: 100.6893, sign: "Cancer", signlon: 10.6893, house: "House4" },
  ];
  const nativeResult = {
    isDiurnal: true,
    chart: { objects, antiscias: { antiscia: [["Jupiter", "Pholus", 0.5597246982519977]], cantiscia: [["Mercury", "Pars Fortuna", 0.6893116918636792]] } },
    aspects: {
      normalAsp: {
        Sun: {
          Applicative: [{ id: "Moon", asp: 60, orb: 1.5510367399069196 }, { id: "Mercury", asp: 0, orb: 0.4256000000000001 }],
          Exact: [{ id: "Pholus", asp: 90, orb: 0.05 }],
          Separative: [{ id: "Jupiter", asp: 180, orb: 5.280781818735193 }],
          None: [{ id: "Jupiter", asp: 60, orb: 11.68580287534246 }],
          Obvious: [{ id: "Mercury", asp: 0, orb: 0.4256000000000001 }],
        },
        Jupiter: { Applicative: [{ id: "Moon", asp: 120, orb: 2 }], Exact: [], Separative: [], None: [], Obvious: [] },
        Moon: { Applicative: [], Exact: [], Separative: [], None: [], Obvious: [] },
      },
      immediateAsp: { Sun: [{ id: "Jupiter", asp: 180, orb: 5.28 }, { id: "Moon", asp: 60, orb: 1.551 }] },
      signAsp: { Sun: [{ asp: 0, id: "Mercury" }, { asp: 60, id: "Moon" }], Moon: [] },
    },
  };

  beforeEach(() => { __resetDeckAspectChart(); });
  afterEach(() => { __resetDeckAspectChart(); });

  it("四个分区标题恒在，且标准相位按星分组渲染 入相 / 正合 / 离相 行", () => {
    const { container } = render(<DeckAspectsTab result={nativeResult} />);
    expect(Array.from(container.querySelectorAll("h4")).map((h) => h.textContent)).toEqual(["标准相位", "立即相位", "星座相位", "映点 / 反映点"]);
    const sunGroup = container.querySelector('[data-asp-group="Sun"]')!;
    expect(sunGroup).toBeTruthy();
    expect(Array.from(sunGroup.querySelectorAll(".asp-type-tag")).map((t) => t.textContent)).toEqual(["入相", "入相", "正合", "离相"]);
    const text = container.textContent || "";
    for (const s of ["误差1.551", "误差0.426", "误差5.281", "误差11.686", "误差0.56", "人龙星", "误差0.689"]) expect(text).toContain(s);
    expect(container.querySelectorAll(".asp-partile")).toHaveLength(1);
    expect(screen.getAllByText("离相")).toHaveLength(2);
    expect(screen.getAllByText("入相")).toHaveLength(4);
    expect(screen.getAllByTitle("误差5.28").length).toBeGreaterThan(0);
    expect(screen.getAllByTitle("误差1.551").length).toBeGreaterThan(0);
    expect(container.querySelectorAll(".deck-asp-group--sign")).toHaveLength(2);
    expect(screen.getByText("映点")).toBeTruthy();
    expect(screen.getByText("反映点")).toBeTruthy();
    expect(screen.getAllByText("映")).toHaveLength(1);
    expect(screen.getAllByText("反映")).toHaveLength(1);
  });

  it("映点/反映点两数组皆空时整段隐藏（同原版 genAntisciasDom）；立即/星座空则各显「无」", () => {
    const sparse = { chart: { objects }, aspects: { normalAsp: { Sun: { Applicative: [{ id: "Moon", asp: 60, orb: 1.5 }], Exact: [], Separative: [], None: [], Obvious: [] } }, immediateAsp: {}, signAsp: {} } };
    const { container } = render(<DeckAspectsTab chartData={{ result: sparse }} />);
    expect(Array.from(container.querySelectorAll("h4")).map((h) => h.textContent)).toEqual(["标准相位", "立即相位", "星座相位"]);
    expect(screen.queryByText("映点 / 反映点")).toBeNull();
    expect(screen.queryByText("映点")).toBeNull();
    expect(screen.queryByText("反映点")).toBeNull();
    expect(screen.getAllByText("无")).toHaveLength(2);
  });

  it("映点/反映点任一有数据即保留整段（另组空则显「无」）", () => {
    const onlyAntiscia = { chart: { objects, antiscias: { antiscia: [["Jupiter", "Pholus", 0.5597]], cantiscia: [] } }, aspects: { normalAsp: {}, immediateAsp: {}, signAsp: {} } };
    const { container } = render(<DeckAspectsTab chartData={{ result: onlyAntiscia }} />);
    expect(Array.from(container.querySelectorAll("h4")).map((h) => h.textContent)).toEqual(["标准相位", "立即相位", "星座相位", "映点 / 反映点"]);
    expect(screen.getByText("映点")).toBeTruthy();
    expect(screen.getByText("反映点")).toBeTruthy();
    expect(screen.getAllByText("映")).toHaveLength(1);
    expect(screen.getAllByText("无")).toHaveLength(4);
  });

  it("外部 store（AstroResultStudio 发布当前盘）即可取数，旧扁平数组仍可兜底", () => {
    setDeckAspectChart({ kind: "astrology", result: nativeResult });
    const fromStore = render(<DeckAspectsTab />);
    expect(fromStore.container.textContent).toContain("误差0.56");
    expect(screen.getByText("标准相位")).toBeTruthy();
    fromStore.unmount();

    __resetDeckAspectChart();
    const legacy = render(<DeckAspectsTab allExact={[]} allApp={[{ p1: "Sun", id: "Moon", asp: 60, orb: 1.5 }]} allSep={[{ p1: "Sun", id: "Jupiter", asp: 180, orb: 2 }]} />);
    expect(Array.from(legacy.container.querySelectorAll(".asp-type-tag")).map((t) => t.textContent)).toEqual(["入相", "离相"]);
  });

  it("视图模型：无 Obvious 桶渲染，离相上限口径生效", () => {
    const vm = buildAspectSections(nativeResult, { onlyApplying: false, separatingOrbCap: 3, partileDef: "same_degree" });
    const sun = vm.standard.find((g) => g.body === "Sun")!;
    expect(sun.rows.map((r) => r.phaseKind)).toEqual(["applying", "applying", "exact", "none"]);
    expect(vm.immediate[0].separating?.orb).toBe(5.28);
    expect(vm.sign.map((g) => g.body)).toEqual(["Sun", "Moon"]);
    expect(vm.antiscia.present).toBe(true);
  });
});

describe("astro-deck-degree-lords-golden", () => {
  const MANSION_WIDTH = 360 / 28;

  it("表长 28 且以 Al-Sharatain 初星为 index 0（不再整体旋转 13 位）", () => {
    expect(MANSIONS_28).toHaveLength(28);
    expect(MANSIONS_28[0]).toContain("Al-Sharatain"); expect(MANSIONS_28[0]).toContain("初星");
    expect(MANSIONS_28[13]).toContain("Al-Simak"); expect(MANSIONS_28[13]).toContain("角宿");
    expect(MANSIONS_28[27]).toContain("Batn al-Hut"); expect(MANSIONS_28[27]).toContain("奎宿");
  });

  it("对给定黄经给出与 Rust 公式一致的月宿序号（金标样例）", () => {
    const golden: Array<[number, number, string]> = [
      [0, 0, "Al-Sharatain"], [360 / 28, 1, "Al-Butain"], [(2 + 0.5) * MANSION_WIDTH, 2, "Al-Thurayya"],
      [(13 + 0.5) * MANSION_WIDTH, 13, "Al-Simak"], [359.999, 27, "Batn al-Hut"], [360, 0, "Al-Sharatain"], [-MANSION_WIDTH / 2, 27, "Batn al-Hut"],
    ];
    for (const [lon, idx, al] of golden) {
      expect(arabicMansionIndex(lon), `lon=${lon}`).toBe(idx);
      expect(arabicMansionName(lon), `lon=${lon}`).toContain(al);
    }
  });

  it("按 CHALDEAN[trunc(lon) rem_euclid 7] 判定（金标样例）", () => {
    const golden: Array<[number, string, string]> = [
      [0, "Saturn", "土星"], [6.428571428571429, "Moon", "月亮"], [12.857142857142858, "Mercury", "水星"],
      [19.285714285714285, "Mercury", "水星"], [30.4, "Mars", "火星"], [200.5, "Venus", "金星"], [353.57142857142856, "Sun", "太阳"],
    ];
    for (const [lon, lord, zh] of golden) { expect(monomoiriaLord(lon), `lon=${lon}`).toBe(lord); expect(zh).toBeTruthy(); }
  });

  it("依七政顺序展示排盘返回的度数主星，而不虚构缺失字段", () => {
    const chartData = {
      result: {
        isDiurnal: true,
        chart: {
          objects: [
            { id: "Sun", lon: 0, signlon: 0, sign: "Aries", monomoiria: "Saturn", ninthPart: "Sun", dignities: { face: "Mars" }, darijan: "Mercury" },
            { id: "Moon", lon: 360 / 28, signlon: 360 / 28, sign: "Aries", monomoiria: "Mercury" },
            { id: "Mercury", lon: (2 + 0.5) * MANSION_WIDTH, sign: "Taurus", monomoiria: "Venus" },
            { id: "Venus", lon: 200.5, sign: "Libra", monomoiria: "Venus" },
            { id: "Mars", lon: (13 + 0.5) * MANSION_WIDTH, sign: "Virgo", monomoiria: "Mercury" },
            { id: "Jupiter", lon: 353.57142857142856, sign: "Pisces", monomoiria: "Sun" },
          ],
        },
      },
      params: { date: "2000/01/01", time: "12:00:00", zone: "+08:00" },
    };
    render(<AstroInfoDeck chartData={chartData} />);
    fireEvent.click(screen.getByRole("tab", { name: "古典" }));
    const degree = screen.getByText("度数主星").closest(".classical-card") as HTMLElement;
    const lines = Array.from(degree.querySelectorAll(".classical-line")) as HTMLElement[];
    expect(lines.map(line => line.textContent?.trim().slice(0, 4))).toEqual(["☉ 太阳", "☽ 月亮", "☿ 水星", "♀ 金星", "♂ 火星", "♃ 木星"]);
    for (const [index, name] of ["土星", "水星", "金星", "金星", "水星", "太阳"].entries()) expect(within(lines[index]).getByLabelText(`单度 ${name}`)).toBeInTheDocument();
    expect(within(lines[0]).getByLabelText("九分 太阳")).toBeInTheDocument();
    expect(within(lines[0]).getByLabelText("面 火星")).toBeInTheDocument();
    expect(within(lines[0]).getByLabelText("Darijan 水星")).toBeInTheDocument();
    expect(within(lines[1]).getByLabelText("九分 无")).toBeInTheDocument();
    expect(degree).not.toHaveTextContent("月宿:");
  });
});

describe("相位页随星体显示选项变化", () => {
  const buckets = (targets: string[]) => ({ Applicative: targets.map((id, i) => ({ id, asp: 60, orb: i + 1 })), Exact: [], Separative: [], None: [], Obvious: [] });
  const result = {
    chart: {
      objects: ["Sun", "Moon", "Mercury", "Jupiter", "Pars Fortuna"].map(id => ({ id, lon: 0, signlon: 0 })),
      houses: [],
      antiscias: { antiscia: [["Sun", "Jupiter", 0.1], ["Mercury", "Jupiter", 0.2]], cantiscia: [] },
    },
    aspects: {
      normalAsp: { Jupiter: buckets(["Sun"]), Moon: buckets(["Sun"]), Sun: buckets(["Moon", "Mercury", "Pars Fortuna"]) },
      immediateAsp: { Sun: [{ id: "Moon", asp: 60, orb: 1 }, { id: "Mercury", asp: 90, orb: 2 }], Moon: [{ id: "Sun", asp: 60, orb: 1 }, { id: "Moon", asp: 0, orb: 0 }] },
      signAsp: { Jupiter: [{ id: "Sun", asp: 60 }], Moon: [{ id: "Sun", asp: 60 }], Sun: [{ id: "Moon", asp: 60 }, { id: "Mercury", asp: 90 }, { id: "Pars Fortuna", asp: 0 }] },
    },
  };
  const globals = { onlyApplying: false, separatingOrbCap: 0, partileDef: "same_degree" };

  it("按参考端顺序过滤双方、立即相位整行及映点任一端", () => {
    const vm = buildAspectSections(result, { ...globals, visibleStars: ["Sun", "Moon", "Pars Fortuna"], visibleLots: [] });
    expect(vm.standard.map(g => g.body)).toEqual(["Sun", "Moon"]);
    expect(vm.standard[0].rows.map(r => r.target)).toEqual(["Moon"]);
    expect(vm.immediate.map(r => r.body)).toEqual(["Moon"]);
    expect(vm.sign.map(g => g.body)).toEqual(["Sun", "Moon"]);
    expect(vm.sign[0].rows.map(r => r.target)).toEqual(["Moon"]);
    expect(vm.antiscia.antiscia.map(r => [r.source, r.target])).toEqual([["Sun", "Jupiter"]]);
    const withFortuna = buildAspectSections(result, { ...globals, visibleStars: ["Sun", "Moon", "Pars Fortuna"], visibleLots: ["Pars Fortuna"] });
    expect(withFortuna.standard[0].rows.map(r => r.target)).toEqual(["Moon", "Pars Fortuna"]);
    expect(withFortuna.sign[0].rows.map(r => r.target)).toEqual(["Moon", "Pars Fortuna"]);
    const none = buildAspectSections(result, { ...globals, visibleStars: [], visibleLots: [] });
    expect(none.standard).toEqual([]); expect(none.immediate).toEqual([]); expect(none.sign).toEqual([]);
    expect(none.antiscia.antiscia).toHaveLength(2);
  });

  it("信息栏随星体选项变更立即更新相位表", () => {
    const chartData = { kind: "astrology", result };
    const { container, rerender } = render(<AstroInfoDeck chartData={chartData} settings={{ visibleStars: ["Sun", "Moon"], visibleLots: [] }} />);
    fireEvent.click(within(container).getByRole("tab", { name: "相位" }));
    const standard = () => within(container.querySelector('[aria-label="标准相位"]') as HTMLElement);
    expect(standard().getAllByText("月亮")).not.toHaveLength(0);
    expect(standard().queryByText("水星")).toBeNull();
    rerender(<AstroInfoDeck chartData={chartData} settings={{ visibleStars: ["Sun", "Mercury"], visibleLots: [] }} />);
    expect(standard().queryByText("月亮")).toBeNull();
    expect(standard().getByText("水星")).toBeVisible();
  });
});
