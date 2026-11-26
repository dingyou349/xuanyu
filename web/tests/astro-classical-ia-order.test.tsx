import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { AstroInfoDeck } from "../src/renderers/AstroInfoDeck";

/**
 * 占星右栏「古典」页签 IA 对齐原版（AstroInfo.js mode="classical" + AstroChartMain 古典 TabPane）。
 *
 * 骨架（见 renderers/help/AstroHelpDoc.tsx「古典深度」）：
 *   格局补充(接纳/互容/光线围攻/围攻详断/夹宫/夹星/围绕/主宰星链与宫神星)
 *   → 相位动态(纬照) → 状态(出界/偕日相/喜乐/宗派/野逸/远地点) → 度数(月站/度数性质/特殊度数/度数主星/十二分度)
 *   → 医疗(身体部位) → 寿命(寿命格局全套) → 衍化(世界范式盘/派生宫·转宫/显赫程度/七气候带)。
 * 本测试锁「分节标题顺序 + 分节内卡片顺序 + 空态文案」。
 */

const HOUSES = [
  "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn",
  "Aquarius", "Pisces", "Aries", "Taurus", "Gemini", "Cancer",
].map((sign, i) => ({ id: `House${i + 1}`, sign, lon: 120 + i * 30, size: 30, ruler: null }));

const CHART = {
  params: { lat: "31.2", lon: "120e10", hsys: 1 },
  result: {
    isDiurnal: true,
    params: { lat: "31.2", hsys: 1 },
    chart: {
      isDiurnal: true,
      hsys: "Alcabitus",
      objects: [
        { id: "Sun", lon: 135.5, sign: "Leo", signlon: 15.5, house: "House10", ofSect: true, phase: "free", phasisElong: 42.1, degreeQuality: "B", degreeGender: "masculine" },
        { id: "Moon", lon: 95.2, sign: "Cancer", signlon: 5.2, house: "House9", ofSect: false, joy: true, joyHouse: 3, mansion: { idx: 4, cn: "毕宿", nature: "吉", use: "雨" }, outOfBounds: true, oobDelta: 24.5, oobMode: "going" },
        { id: "Mercury", lon: 165.1, sign: "Virgo", signlon: 15.1, house: "House10", ofSect: true, feral: true },
        { id: "Venus", lon: 200.3, sign: "Libra", signlon: 20.3, house: "House3", ofSect: true },
        { id: "Mars", lon: 10.4, sign: "Aries", signlon: 10.4, house: "House8", ofSect: false, apogeeDir: "rising", numberTrend: "increasing" },
        { id: "Jupiter", lon: 255.6, sign: "Sagittarius", signlon: 15.6, house: "House2", ofSect: true, phase: "cazimi", phasisElong: 0.2, phasisEvent: "morningRising", specialDegree: { pitted: true, fortune: false } },
        { id: "Saturn", lon: 285.7, sign: "Capricorn", signlon: 15.7, house: "House4", ofSect: true, degreeQuality: "D", apogeeDir: "falling", numberTrend: "decreasing", lightTrend: "waning" },
        { id: "Asc", lon: 120, sign: "Leo", signlon: 0, house: "House1", mansion: { idx: 5, cn: "觜宿", nature: "凶", use: "旱" } },
      ],
      angles: [{ id: "Asc", lon: 120 }, { id: "MC", lon: 210 }],
      houses: HOUSES,
    },
    surround: {
      attacks: { Mars: { MinDelta: [{ id: "Sun", aspect: 0, delta: 1.2 }, { id: "Moon", aspect: 180, delta: 2.3 }] } },
      houses: { House3: [{ id: "Sun", delta: 1 }, { id: "Venus", delta: 2 }] },
      planets: { Mercury: [{ id: "Venus", delta: 1 }, { id: "Mars", delta: 2 }] },
      besiegement: [{ target: "Jupiter", kind: "围攻", nature: "凶", severe: true, targetRetro: false, besiegers: [{ id: "Mars", season: "春" }, { id: "Saturn", season: "夏" }], defense: [] }],
    },
  },
};

const EMPTY = { result: { chart: { objects: [], houses: [], angles: [] } } };

function openClassical(chartData: any) {
  const { container } = render(<AstroInfoDeck chartData={chartData} />);
  fireEvent.click(screen.getByRole("tab", { name: "古典" }));
  const pane = container.querySelector(".deck-classical-pane") as HTMLElement;
  expect(pane).toBeTruthy();
  return { container, pane };
}

const sectionTitles = (pane: HTMLElement) =>
  Array.from(pane.querySelectorAll(".deck-section-header h4")).map((el) => el.textContent);

const cardTitles = (pane: HTMLElement) =>
  within(pane).getAllByRole("heading", { level: 4 })
    .filter((heading) => heading.closest(".classical-card-title"))
    .map((heading) => heading.textContent);

describe("古典页 · 分节骨架与原版同序", () => {
  it("六个分节 + 衍化，标题顺序与原版逐一对应", () => {
    const { pane } = openClassical(CHART);
    expect(sectionTitles(pane)).toEqual(["格局补充", "相位动态", "状态", "度数", "医疗", "寿命", "衍化"]);
  });

  it("命盘资料可以直达古典分组，并把焦点移到所选内容", async () => {
    render(<AstroInfoDeck chartData={CHART} natalLayout initialTab="classical" />);
    const scrollIntoView = vi.fn();
    const section = screen.getByRole("region", { name: /^度数$/ });
    section.scrollIntoView = scrollIntoView;
    fireEvent.click(screen.getByRole("button", { name: "古典分组" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: /^度数$/ }));
    await waitFor(() => expect(within(section).getByText("度数")).toHaveFocus());
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "start" });
    expect(screen.getByRole("tab", { name: "古典" })).toHaveAttribute("aria-selected", "true");
  });

  it("格局补充内卡片顺序：接纳/互容/光线围攻/围攻详断/夹宫/夹星/围绕，其后为纬照", () => {
    const { pane } = openClassical(CHART);
    expect(cardTitles(pane).slice(0, 8)).toEqual([
      "接纳", "互容", "光线围攻", "围攻详断", "夹宫", "夹星", "围绕", "纬照",
    ]);
  });

  it("主宰星链与宫主两表含整宫制宫主表与当前分宫制宫神星表，且紧随格局补充之后", () => {
    const { pane } = openClassical(CHART);
    expect(within(pane).getByText(/主宰星链/)).toBeTruthy();
    expect(within(pane).getByText(/整宫制宫主表/)).toBeTruthy();
    expect(within(pane).getByText(/当前分宫制/)).toBeTruthy();
    const text = pane.textContent || "";
    expect(text.indexOf("围绕")).toBeLessThan(text.indexOf("主宰星链"));
    expect(text.indexOf("主宰星链")).toBeLessThan(text.indexOf("纬照"));
  });

  it("十二分度归入度数分节（月站之后、医疗之前）", () => {
    const { pane } = openClassical(CHART);
    const text = pane.textContent || "";
    expect(text.indexOf("月站")).toBeLessThan(text.indexOf("十二分度（Dodecatemoria）"));
    expect(text.indexOf("十二分度（Dodecatemoria）")).toBeLessThan(text.indexOf("身体部位"));
  });

  it("衍化分节四张卡（世界范式盘/派生宫·转宫/显赫程度/七气候带）依次压轴", () => {
    const { pane } = openClassical(CHART);
    const text = pane.textContent || "";
    const order = ["世界范式盘", "派生宫 · 转宫", "显赫程度", "七气候带"];
    let last = text.indexOf("衍化");
    expect(last).toBeGreaterThanOrEqual(0);
    for (const t of order) {
      const at = text.indexOf(t);
      expect(at, `缺衍化卡「${t}」`).toBeGreaterThan(last);
      last = at;
    }
  });

  it("关系类读原生 Result.surround 真实数据（围攻/夹宫/夹星/围攻详断）", () => {
    const { pane } = openClassical(CHART);
    const text = pane.textContent || "";
    expect(text).toContain("围攻（最近相位点）"); // 光线围攻取自原生 attacks.MinDelta 键
    expect(text).toContain("夹 第3宫"); // 夹宫取自原生 houses
    expect(text).toContain("夹 水星"); // 夹星取自原生 planets
    expect(text).toContain("围攻（凶）");
    expect(text).toContain("凶剧·见血");
    // 围绕：七政紧邻几何，Moon(95.2) 被 Sun(135.5)/Mercury(165.1) 夹持（跨 ~69.9° < 90）。
    expect(text).toContain("围绕");
    expect(text).not.toContain("无围绕");
  });
});

describe("古典页 · 缺数据即原版空态（不补造）", () => {
  it("无关系与状态数据时逐卡原版空态文案", () => {
    const { pane } = openClassical(EMPTY);
    const text = pane.textContent || "";
    for (const emptyTxt of [
      "暂无接纳信息", "暂无互容信息", "暂无围攻信息", "无围攻/围荣/围耀",
      "暂无夹宫信息", "暂无夹星信息", "无围绕（紧邻两侧星体跨度 ≥ 90°）",
      "暂无纬照（同/反赤纬）", "无行星出界（赤纬皆在黄赤交角内）", "无行星处其喜乐宫",
      "无野逸行星（七政皆有相）", "暂无月站（回归制，与恒星制 Nakshatra 并存）",
      "无行星落陷度/慢病/增福度",
    ]) {
      expect(text, `缺空态「${emptyTxt}」`).toContain(emptyTxt);
    }
    // 原版有 objects 数组时，即使没有可列出的星体，也保留宗派光与吉凶星。
    expect(text).toContain("宗派光");
  });
});
