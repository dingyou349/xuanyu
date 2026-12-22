import React, { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { AstroInfoDeck, DeckInterpretTab } from "../src/renderers/astro/AstroInfoDeck";
import { DeckTabBar } from "../src/renderers/deck/DeckTabBar";
import { AstroEgyptDecanPanel } from "../src/renderers/astroEgypt/AstroEgyptDecanPanel";
import { registerAiSnapshot, __resetAiSnapshots, collectMountedAiSnapshots } from "../src/ai/snapshotRegistry";
import { __resetTechniqueSnapshots, loadTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { buildBands, buildKlimataSnapshotLines } from "../src/renderers/astroClassical/astroClassicalDerived.js";
import { AstroKlimataPanel } from "../src/renderers/astroClassical/AstroKlimataPanel";
import { originalHellenisticLots, originalKlimata } from "../src/direction/astroClassicalDerivedOriginal";
import { AstroKlimataOriginalPanel } from "../src/direction/AstroClassicalDerivedOriginalPanels";
import { computeElectionLots } from "../src/platform/election/lotsEngine.js";
import { computeLotsSet } from "../src/platform/horary/lots.js";
import { buildFocusedPlanetReport, buildMobileAspectMatrix, formatCompactOrb, resolveAspectHandedness } from "../src/renderers/astro/astroMobileAspectModel";

function stubTabBounds(tablistMatcher: (el: HTMLElement) => HTMLElement | null, getWidth: () => number, onObserve?: (cb: () => void) => void) {
  if (onObserve) {
    vi.stubGlobal("ResizeObserver", class {
      constructor(private callback: () => void) {}
      observe(target: Element) { if (target.classList.contains("info-deck-tab-bar")) onObserve(this.callback); }
      disconnect() {}
    });
  }
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const viewport = tablistMatcher(this);
    if (this === viewport || (viewport && this === viewport && this.getAttribute("role") === "tablist")) {
      const w = getWidth();
      return { left: 0, right: w, width: w, top: 0, bottom: 40, height: 40, x: 0, y: 0, toJSON() {} };
    }
    if (this.getAttribute("role") === "tab" && viewport) {
      const index = Array.from(viewport.querySelectorAll('[role="tab"]')).indexOf(this);
      const left = index * 50 - viewport.scrollLeft;
      return { left, right: left + 50, width: 50, top: 0, bottom: 40, height: 40, x: left, y: 0, toJSON() {} };
    }
    return { left: 0, right: 0, width: 0, top: 0, bottom: 0, height: 0, x: 0, y: 0, toJSON() {} };
  });
}

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("信息页 · 格局速览（复用 buildPatternOverview + toOverviewRows）", () => {
  const objects = [
    { id: "Sun", lon: 280.4744, sign: "Capricorn", house: "House10", ruleHouses: ["House5"], selfDignity: [], aboveHorizon: true, feral: false, lonspeed: 1.0195 },
    { id: "Moon", lon: 328.7886, sign: "Aquarius", house: "House11", ruleHouses: ["House4"], selfDignity: ["face"], aboveHorizon: true, feral: false, lonspeed: 13.4042 },
    { id: "Mercury", lon: 295.76, sign: "Capricorn", house: "House10", ruleHouses: ["House3", "House6"], selfDignity: [], aboveHorizon: true, feral: true, lonspeed: -0.2288 },
    { id: "Venus", lon: 306.2631, sign: "Aquarius", house: "House11", ruleHouses: ["House2", "House7"], selfDignity: ["face"], aboveHorizon: true, feral: false, lonspeed: -0.1163 },
    { id: "Mars", lon: 249.7655, sign: "Sagittarius", house: "House9", ruleHouses: ["House1", "House8"], selfDignity: [], aboveHorizon: true, feral: false, lonspeed: 0.7036 },
    { id: "Jupiter", lon: 95.1937, sign: "Cancer", house: "House4", ruleHouses: ["House9", "House12"], selfDignity: ["exalt"], aboveHorizon: false, feral: false, lonspeed: -0.1347 },
    { id: "Saturn", lon: 285.6181, sign: "Capricorn", house: "House10", ruleHouses: ["House10", "House11"], selfDignity: ["ruler"], aboveHorizon: true, feral: false, lonspeed: 0.1182 },
    { id: "North Node", lon: 318.4526, sign: "Aquarius", house: "House11", ruleHouses: [], selfDignity: [], aboveHorizon: true, feral: false, lonspeed: -0.053 },
    { id: "South Node", lon: 138.4526, sign: "Leo", house: "House5", ruleHouses: [], selfDignity: [], aboveHorizon: false, feral: false, lonspeed: -0.053 },
    { id: "Asc", lon: 11.8239, sign: "Aries", house: "House1", ruleHouses: [], selfDignity: [], aboveHorizon: false, feral: false, lonspeed: 0 },
    { id: "MC", lon: 276.3821, sign: "Capricorn", house: "House10", ruleHouses: [], selfDignity: [], aboveHorizon: false, feral: false, lonspeed: 0 },
  ];
  const chartData = {
    kind: "astrology", name: "格局速览回归案主",
    params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 39.9, longitude: 116.4, hsys: 1 },
    result: {
      params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 39.9, longitude: 116.4, hsys: 1 },
      isDiurnal: true,
      chart: { isDiurnal: true, zodiacal: "回归黄道 (Tropical)", hsys: 1, dayerStar: "Sun", houses: [{ id: "House1", sign: "Aries", lon: 11.8239 }], objects },
      mutuals: {
        normal: [{ planetA: { id: "Venus", rulerShip: ["dayTrip", "term"] }, planetB: { id: "Saturn", rulerShip: ["ruler", "dayTrip"] } }],
        abnormal: [{ planetA: { id: "Mars", rulerShip: ["nightTrip", "term", "fall"] }, planetB: { id: "Jupiter", rulerShip: ["ruler", "nightTrip", "term"] } }],
      },
      receptions: {
        normal: [
          { beneficiary: "Jupiter", supplier: "Moon", beneficiaryDignity: ["exalt"], supplierRulerShip: ["ruler", "partTrip"] },
          { beneficiary: "Sun", supplier: "Saturn", beneficiaryDignity: [], supplierRulerShip: ["ruler"] },
          { beneficiary: "Neptune", supplier: "Saturn", beneficiaryDignity: [], supplierRulerShip: ["ruler"] },
        ], abnormal: [],
      },
      surround: { besiegement: [{ target: "Jupiter", type: "SunMoon", kind: "围耀", nature: "贵", besiegers: [{ id: "Moon", aspect: 120 }, { id: "Sun", aspect: 180 }], targetRetro: true, severe: null, defense: [] }] },
      aspects: { normalAsp: { Jupiter: { Applicative: [{ id: "Moon", asp: 120, orb: 6.405 }], Separative: [{ id: "Sun", asp: 180, orb: 5.281 }], Exact: [], None: [] } } },
    },
  };

  it("渲染原版全部速览行（龙脉/孤月独明/心性·智识/职业·主业/强吉木星/主宰循环/后天凶星）", () => {
    render(<AstroInfoDeck chartData={chartData} settings={undefined} />);
    const text = document.body.textContent || "";
    for (const label of ["命主星 1R", "三围", "互容", "接纳", "先验权力", "龙脉", "孤月独明", "心性·智识", "职业·主业", "强吉木星", "主宰循环", "后天凶星"]) {
      expect(text, `缺少速览行「${label}」`).toContain(label);
    }
    expect(text).toContain("两星联结");
    expect(text).toContain("孤月独明");
  });

  it("三围/互容/接纳 有真实数据时不再是占位文案", () => {
    render(<AstroInfoDeck chartData={chartData} settings={undefined} />);
    const text = document.body.textContent || "";
    expect(text).toContain("围耀");
    expect(text).not.toContain("本盘无已核验的围攻");
    expect(text).not.toContain("无原生互容记录");
    expect(text).toContain("有情");
    expect(text).not.toContain("无原生接纳记录");
    expect(text).toContain("接纳");
    expect(text).not.toContain("需格局识别的独立原生结果");
  });
});

describe("占星 InfoDeck · 解读页签", () => {
  const chartData = {
    kind: "astrology", name: "解读测试盘", params: { date: "2026-06-21", time: "12:00:00" },
    result: { chart: { objects: [{ id: "Sun", lon: 15, sign: "Aries", signlon: 15 }] } },
  };
  beforeEach(() => { __resetAiSnapshots(); __resetTechniqueSnapshots(); window.history.replaceState(null, "", "/"); });

  it("页签存在；无快照时显式「尚未生成解读」并给出跳 AI 解读页入口（不造文本）", () => {
    render(<DeckInterpretTab chartData={chartData} />);
    expect(screen.getByLabelText("盘内解读（尚未生成）")).toBeTruthy();
    expect(screen.getByText(/尚未生成解读/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "去 AI 解读页" })).toBeTruthy();
    expect(screen.queryByLabelText(/^解读素材/)).toBeNull();
  });

  it("有已注册的原生快照时逐条渲染真实标题与正文（快照素材，非替代文案）", () => {
    registerAiSnapshot("astro.deck.test", () => ({ id: "astro.deck.test", title: "本命盘面（原生实算）", text: "[盘面]\n太阳 白羊 15.00°（真实值）" }));
    render(<AstroInfoDeck chartData={chartData} />);
    fireEvent.click(screen.getByRole("tab", { name: "解读" }));
    expect(screen.getByLabelText("盘内解读素材")).toBeTruthy();
    expect(screen.getByText("本命盘面（原生实算）")).toBeTruthy();
    expect(screen.getByLabelText("解读素材 本命盘面（原生实算）").textContent).toContain("太阳 白羊 15.00°");
    expect(collectMountedAiSnapshots()).toHaveLength(1);
  });

  it("真实星盘挂载后保存astro 模块快照，解读页可直接呈现（AI 挂载同源）", () => {
    render(<AstroInfoDeck chartData={chartData} />);
    expect(loadTechniqueSnapshot("astro")?.content).toContain("[起盘信息]");
    fireEvent.click(screen.getByRole("tab", { name: "解读" }));
    expect(screen.getByLabelText("盘内解读素材")).toBeTruthy();
  });

  it("快照注册后事件驱动刷新（先渲染后注册也能出现）", async () => {
    render(<DeckInterpretTab chartData={chartData} />);
    expect(screen.getByText(/尚未生成解读/)).toBeTruthy();
    act(() => { registerAiSnapshot("astro.deck.late", () => ({ id: "astro.deck.late", title: "后注册快照", text: "真实正文" })); });
    await waitFor(() => expect(screen.getByText("后注册快照")).toBeTruthy());
    expect(screen.getByLabelText("解读素材 后注册快照").textContent).toContain("真实正文");
  });

  it("「去 AI 解读页」跳转到既有 #ai 路由", () => {
    render(<DeckInterpretTab chartData={chartData} />);
    fireEvent.click(screen.getByRole("button", { name: "去 AI 解读页" }));
    expect(window.location.pathname).toBe("/ai");
  });

  it("批注页签挂档案 memos 字段块，并使用独立批注区块", () => {
    render(<AstroInfoDeck chartData={chartData} />);
    fireEvent.click(screen.getByRole("tab", { name: "批注" }));
    expect(screen.getByLabelText("命盘批注区块")).toHaveTextContent("技法批注");
    expect(screen.getByLabelText("命盘批注")).toBeTruthy();
  });
});

describe("占星信息栏派生宫制与黄道口径", () => {
  it("变换后以整宫划分的派生盘显示实际宫制，不误标母盘宫制", () => {
    render(<AstroInfoDeck chartData={{ params: { hsys: 1 }, result: { params: { hsysDerived: "wholeFromAsc" }, chart: { hsys: "Alcabitius", houses: [{ id: "House1", sign: "Aries", lon: 0 }], objects: [] } } }}
      persistNatalSnapshot={false} referenceTabsOnly />);
    expect(screen.getByText("整宫(变换后上升)")).toBeVisible();
  });

  it.each([
    [{}, { zodiacal: "Tropical" }, "回归黄道"], [{}, { zodiacal: "Sidereal" }, "恒星黄道"],
    [{ zodiacal: 0 }, { zodiacal: "Sidereal" }, "回归黄道"], [{ zodiacal: 1 }, { zodiacal: "Tropical" }, "恒星黄道"], [{}, {}, "--"],
  ])("信息栏按排盘口径显示黄道（%o / %o）", (params, perchart, expected) => {
    render(<AstroInfoDeck chartData={{ params, result: { chart: { ...perchart, houses: [], objects: [] } } }} persistNatalSnapshot={false} referenceTabsOnly />);
    expect(screen.getByText("黄道").parentElement).toHaveTextContent(expected);
  });
});

describe("信息栏页签溢出更多菜单", () => {
  const tabs = [{ key: "info", label: "信息" }, { key: "aspects", label: "相位" }, { key: "planets", label: "行星" }, { key: "egypt", label: "埃及" }];
  function Example() {
    const [tab, setTab] = useState("info");
    return <><DeckTabBar items={tabs} value={tab} onSelect={setTab} /><p>当前：{tab}</p></>;
  }

  it("窄栏通过更多菜单访问隐藏页签，选择后滚动至当前页签", () => {
    let width = 100;
    let resized: (() => void) | undefined;
    stubTabBounds(el => el.closest<HTMLElement>('[role="tablist"]'), () => width, cb => { resized = cb; });
    render(<Example />);
    fireEvent.click(screen.getByRole("button", { name: "更多信息页签" }));
    const menu = screen.getByRole("menu", { name: "更多信息页签" });
    expect(within(menu).getByRole("menuitem", { name: "埃及" })).toBeInTheDocument();
    expect(within(menu).queryByRole("menuitem", { name: "信息" })).toBeNull();
    within(menu).getByRole("menuitem", { name: "行星" }).focus();
    fireEvent.keyDown(menu, { key: "ArrowDown" });
    expect(within(menu).getByRole("menuitem", { name: "埃及" })).toHaveFocus();
    fireEvent.click(within(menu).getByRole("menuitem", { name: "埃及" }));
    expect(screen.getByText("当前：egypt")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "埃及" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tablist", { name: "星盘参数分栏" }).scrollLeft).toBe(100);
    width = 75; act(() => resized?.());
    expect(screen.getByRole("tablist", { name: "星盘参数分栏" }).scrollLeft).toBe(125);
    width = 250; act(() => resized?.());
    expect(screen.queryByRole("button", { name: "更多信息页签" })).toBeNull();
  });
});

describe("埃及信息子页溢出更多菜单", () => {
  it("参考布局的埃及子页可通过更多菜单选择，输入在切换后保留", () => {
    stubTabBounds(el => el.closest<HTMLElement>('[role="tablist"][aria-label="埃及页签"]'), () => 150);
    render(<AstroEgyptDecanPanel chartData={{}} referenceLayout />);
    const openMenu = (name: string) => {
      fireEvent.click(screen.getByRole("button", { name: "更多埃及页签" }));
      fireEvent.click(within(screen.getByRole("menu", { name: "更多埃及页签" })).getByRole("menuitem", { name }));
    };
    openMenu("数字占");
    expect(screen.getByRole("tab", { name: "数字占" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "数字占" })).toHaveAttribute("aria-controls", screen.getByRole("tabpanel").id);
    fireEvent.change(screen.getByLabelText("希腊名字"), { target: { value: "αβ" } });
    openMenu("旬名录");
    openMenu("数字占");
    expect(screen.getByLabelText("希腊名字")).toHaveValue("αβ");
  });
});

describe("v3.13.2 爱欲点与七气候带半圆上升时度", () => {
  const cases = [
    { time: "12:34:57", isDiurnal: true, asc: 24.7742655350572, sun: 280.0538546787383, moon: 219.60103470384178, venus: 241.19217340453798, fortune: 324.32144556016067, spirit: 85.22708550995372, eros: 180.73935342964148, display: "天秤 0° 44′" },
    { time: "00:34:57", isDiurnal: false, asc: 195.89376111596707, sun: 279.5441666139634, moon: 213.54375800957098, venus: 240.58797482607415, fortune: 261.8941697203595, spirit: 129.89335251157468, eros: 85.19913880146763, display: "双子 25° 12′" },
  ];
  const chartData = (c: typeof cases[number], options: Record<string, unknown> = {}, lots?: unknown[]) => ({
    params: { date: "2000/01/01", time: c.time, zone: "+08:00", lat: "26n04", ...options },
    result: { lots, chart: { isDiurnal: c.isDiurnal, objects: [{ id: "Sun", lon: c.sun }, { id: "Moon", lon: c.moon }, { id: "Venus", lon: c.venus }], angles: [{ id: "Asc", lon: c.asc }], houses: [] } },
  });

  describe("v3.13.2 爱欲点", () => {
    it.each(cases)("昼夜盘按保卢斯式显示金星点同位的爱欲点 ($time)", (c) => {
      expect(originalHellenisticLots(chartData(c))!.lots.find((p) => p.id === "Pars Eros")?.lon).toBeCloseTo(c.eros, 8);
    });
    it("优先显示服务端计算的爱欲点，保留所选替式及投射结果", () => {
      expect(originalHellenisticLots(chartData(cases[0], { erosConstruction: "valens", lotProjection: "sign" }, [{ id: "Pars Eros", lon: 77.25 }]))!.lots.find((p) => p.id === "Pars Eros")?.lon).toBe(77.25);
    });
    it("显式选择 Valens 时，缺少服务端虚点仍按福点与精神点替式计算", () => {
      expect(originalHellenisticLots(chartData(cases[0], { erosConstruction: "valens" }))!.lots.find((p) => p.id === "Pars Eros")?.lon).toBeCloseTo(145.67990548485025, 8);
    });
    it("默认公式缺少金星时不虚构爱欲点", () => {
      const input = chartData(cases[0]);
      input.result.chart.objects = input.result.chart.objects.filter((p) => p.id !== "Venus");
      expect(originalHellenisticLots(input)!.lots.find((p) => p.id === "Pars Eros")).toBeUndefined();
    });
    it.each(cases)("择日和卜卦的保卢斯式已与上游昼夜输出一致 ($time)", (c) => {
      const election = computeElectionLots({ meta: { isDiurnal: c.isDiurnal, ascLon: c.asc }, houses: {}, planets: { fortune: { lon: c.fortune }, venus: { lon: c.venus } } }, { erosConstruction: "paulus" });
      expect(election.hermetic.find((p: any) => p.id === "erosAlt")?.lon).toBeCloseTo(c.eros, 2);
      const horary = computeLotsSet({ asc: c.asc, fortune: c.fortune, spirit: c.spirit, venus: c.venus }, c.isDiurnal, ["erosAlt"]);
      expect(horary.find((p: any) => p.id === "erosAlt")?.lon).toBeCloseTo(c.eros, 8);
    });
  });

  describe("v3.13.2 七气候带半圆上升时度", () => {
    it("七带按最长昼计算，并传入方向页和 AI 快照", () => {
      expect(buildBands().map((b: any) => b.valens)).toEqual([195, 202.5, 210, 217.5, 225, 232.5, 240]);
      const chart = { params: { lat: "16n27" } };
      expect(originalKlimata(chart)!.currentBand?.valens).toBe(195);
      expect(buildKlimataSnapshotLines(chart, null)[0]).toContain("巨蟹至射手上升时度 195");
      render(<AstroKlimataOriginalPanel chart={chart} />);
      expect(screen.getByText("半圆上升时度")).toBeTruthy();
      expect(screen.getByText(/最长白昼：13 小时 · 半圆上升时度：195/)).toBeTruthy();
    });
    it("古典页呈现正确的七带值及说明", () => {
      render(<AstroKlimataPanel value={{ params: { lat: "16n27" } }} />);
      fireEvent.click(screen.getByRole("button", { name: /七气候带/ }));
      const rows = within(screen.getByText("半圆上升时度").closest("table")!).getAllByRole("row");
      expect(rows[1]).toHaveTextContent("195");
      expect(rows[7]).toHaveTextContent("240");
      expect(screen.getByText(/巨蟹至射手六座上升时度之和/)).toBeTruthy();
    });
  });
});

describe("astroMobileAspectModel", () => {
  it("resolves Dexter (右), Sinister (左), and Mutual (成) aspect handedness", () => {
    expect(resolveAspectHandedness(341.07, 341.63, 0)).toBe("成");
    expect(resolveAspectHandedness(341.07, 161.07, 180)).toBe("成");
    expect(resolveAspectHandedness(341.07, 285.67, 60)).toBe("右");
    expect(resolveAspectHandedness(341.07, 252.9, 90)).toBe("右");
    expect(resolveAspectHandedness(341.07, 43.0, 60)).toBe("左");
  });

  it("formats compact orbs with A/S/E suffixes and guards non-finite inputs", () => {
    expect(formatCompactOrb(0.5667, "Applicative")).toBe("0°34′A");
    expect(formatCompactOrb(4.6, "Separative")).toBe("4°36′S");
    expect(formatCompactOrb(0.08, "Exact")).toBe("0°05′E");
    expect(formatCompactOrb(1.5, null)).toBe("1°30′");
    expect(formatCompactOrb(null, "Applicative")).toBe("");
    expect(formatCompactOrb(Number.NaN, "Separative")).toBe("");
  });

  it("builds lower-triangular matrix and focused planet report without fabricating missing data", () => {
    const chartData = {
      params: { gender: "male" },
      result: {
        aspects: { normalAsp: { Sun: { Applicative: [{ id: "Mercury", asp: 0, orb: 0.5667 }], Separative: [{ id: "Moon", asp: 60, orb: 4.6 }] } } },
        chart: {
          isDiurnal: true,
          houses: [142.95, 165.43, 192.96, 225.83, 261, 294, 322.95, 345.43, 12.96, 45.83, 81, 114].map((lon, i) => ({ id: `House${i + 1}`, lon })),
          objects: [
            { id: "Sun", lon: 341.07, house: 7, movedir: "Direct" },
            { id: "Moon", lon: 285.67, house: 5, movedir: "Direct" },
            { id: "Mercury", lon: 341.63, house: 7, movedir: "Retrograde" },
          ],
        },
      },
    };
    const matrix = buildMobileAspectMatrix(chartData);
    expect(matrix.hasAspectSource).toBe(true);
    expect(matrix.aspectCount).toBe(2);
    expect(matrix.bodies.map((b) => b.id)).toEqual(["Sun", "Moon", "Mercury"]);
    expect(matrix.cells[1][0]?.compactOrb).toBe("4°36′S");
    expect(matrix.cells[2][0]?.compactOrb).toBe("0°34′A");
    expect(matrix.cells[2][1]).toBeNull();

    const sunReport = buildFocusedPlanetReport("Sun", chartData);
    expect(sunReport.ruledHouses).toEqual([1]);
    expect(sunReport.termRuler).toBe("Venus");
    expect(sunReport.decanRuler).toBe("Jupiter");
    expect(sunReport.aspects.map((a) => `${a.targetZh}:${a.handedness}:${a.phaseLabel}`)).toEqual(["水星:成:入相", "月亮:右:出相"]);
    const mercReport = buildFocusedPlanetReport("Mercury", chartData);
    expect(mercReport.isRetrograde).toBe(true);
    expect(mercReport.ruledHouses).toEqual([2, 11]);

    const partial = buildMobileAspectMatrix({ result: { chart: { objects: [{ id: "Sun", lon: 10 }, { id: "Moon", lon: 70 }] } } });
    expect(partial.hasAspectSource).toBe(false);
    expect(partial.aspectCount).toBe(0);
    const partialReport = buildFocusedPlanetReport("Sun", { result: { chart: { objects: [{ id: "Sun", lon: 10 }] } } });
    expect(partialReport.ruledHouses).toEqual([]);
    expect(partialReport.aspects).toEqual([]);
    expect(partialReport.hasAspectSource).toBe(false);
  });
});
