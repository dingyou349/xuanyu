import { describe, expect, it } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { AstroInfoDeck } from "../src/renderers/astro/AstroInfoDeck";
import oracle from "./fixtures/astro-classical-original-source-oracle.json";
import { SIGNS } from "../src/renderers/astroClassical/signs.js";

/**
 * 古典页新增面板（主宰链/宫主两表、世界盘、派生宫、显赫、气候带、寿命、十二分度）
 * 的取数纪律：全部数据来自当前本命盘真实对象（chart.objects / chart.houses / chart.angles / lots），
 * 缺字段一律显示「未取数」，禁止补造。金标值（十二分度/显赫/气候带）取自原版金标 fixture。
 */

const golden = (fn: string, match: (c: any) => boolean) => {
  const found = (oracle.cases as any[]).find((c) => c.fn === fn && match(c));
  if (!found) throw new Error(`fixture 缺金标 ${fn}`);
  return found.expected;
};

const HOUSES = [
  "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn",
  "Aquarius", "Pisces", "Aries", "Taurus", "Gemini", "Cancer",
].map((sign, i) => ({ id: `House${i + 1}`, sign, lon: 120 + i * 30, size: 30, ruler: null }));

const CHART = {
  params: { lat: "31.2", lon: "120e10", hsys: 1 },
  result: {
    isDiurnal: true,
    params: { lat: "31.2", hsys: 1 },
    lots: [{ id: "Pars Spirit", lon: 250, sign: "Sagittarius", signlon: 10, house: "House2" }],
    chart: {
      isDiurnal: true,
      hsys: "Alcabitus",
      objects: [
        { id: "Sun", lon: 135.5, sign: "Leo", signlon: 15.5, house: "House10", selfDignity: ["ruler"], ofSect: true },
        { id: "Moon", lon: 95.2, sign: "Cancer", signlon: 5.2, house: "House9", selfDignity: [], ofSect: false },
        { id: "Mercury", lon: 165.1, sign: "Virgo", signlon: 15.1, house: "House10", selfDignity: ["ruler", "exalt"], ofSect: true },
        { id: "Venus", lon: 200.3, sign: "Libra", signlon: 20.3, house: "House3", selfDignity: ["ruler"], ofSect: true },
        { id: "Mars", lon: 10.4, sign: "Aries", signlon: 10.4, house: "House8", selfDignity: [], ofSect: false },
        { id: "Jupiter", lon: 255.6, sign: "Sagittarius", signlon: 15.6, house: "House2", selfDignity: ["ruler"], ofSect: true },
        { id: "Saturn", lon: 285.7, sign: "Capricorn", signlon: 15.7, house: "House4", selfDignity: ["ruler"], ofSect: true },
        { id: "Pars Fortuna", lon: 100.0, sign: "Cancer", signlon: 10.0, house: "House1" },
        { id: "Asc", lon: 120, sign: "Leo", signlon: 0, house: "House1" },
      ],
      angles: [{ id: "Asc", lon: 120 }, { id: "MC", lon: 210 }],
      houses: HOUSES,
      // 与原版金标同盘 aspects（显赫「福点主星受吉星照」一支据此得满分）。
      aspects: {
        normalAsp: {
          Sun: { Exact: [{ id: "Jupiter", asp: 120 }] },
          Jupiter: { Exact: [{ id: "Sun", asp: 120 }] },
          Moon: { Applicative: [{ id: "Venus", asp: 60 }] },
        },
      },
    },
  },
};

const EMPTY = { result: { chart: { objects: [], houses: [], angles: [] } } };

function renderClassical(chartData: any) {
  render(<AstroInfoDeck chartData={chartData} />);
  fireEvent.click(screen.getByRole("tab", { name: "古典" }));
  return screen.getByRole("region", { name: "星盘完整资料" });
}

describe("古典页 · 主宰星链与宫主两表", () => {
  it("主宰链/最终主宰/两表都取自真实本命盘对象", () => {
    const deck = renderClassical(CHART);
    expect(within(deck).getByText(/主宰星链/)).toBeTruthy();
    expect(within(deck).getByText(/最终主宰/)).toBeTruthy();
    expect(within(deck).getByText(/整宫制宫主表/)).toBeTruthy();
    expect(within(deck).getByText(/当前分宫制/)).toBeTruthy();
    // 整宫制宫主表 12 行：自上升座(狮子)起数，1 宫狮子→太阳、7 宫水瓶→土星。
    const wsTable = within(deck).getByText(/整宫制宫主表/).closest(".classical-subblock") as HTMLElement;
    const rows = within(wsTable).getAllByRole("row");
    expect(rows.length).toBe(13); // 表头 + 12 行
    expect(within(rows[1]).getAllByText("1宫").length).toBeGreaterThanOrEqual(1);
    expect(within(rows[1]).getAllByText("狮子").length).toBeGreaterThanOrEqual(1);
    expect(within(rows[7]).getAllByText("水瓶").length).toBeGreaterThanOrEqual(1);
    // 当前分宫制(Alcabitius)宫头表 12 行。
    const hsBlock = within(deck).getByText(/当前分宫制/).closest(".classical-subblock") as HTMLElement;
    expect(within(hsBlock).getAllByRole("row").length).toBe(13);
  });

  it("缺 chart 时显示暂无数据而不是空白或造数", () => {
    const deck = renderClassical(EMPTY);
    expect(within(deck).getAllByText(/暂无数据/).length).toBeGreaterThanOrEqual(4);
  });
});

describe("古典页 · 世界范式盘 / 派生宫 / 显赫 / 气候带", () => {
  it("世界范式盘展开后给出七政本垣 15° 与三条第一性原理", () => {
    const deck = renderClassical(CHART);
    const card = within(deck).getByText("世界范式盘");
    fireEvent.click(card);
    expect(within(deck).getByText(/希腊化占星范式盘/)).toBeTruthy();
    const wheel=within(deck).getByRole("img",{name:"世界范式盘"});
    expect(wheel.querySelector("circle")?.getAttribute("stroke")).toBe("var(--theme-ring-stroke, #C6A772)");
    expect(wheel.querySelector('[data-wheel-sign="Aries"]')).toHaveAttribute("aria-label", "白羊座");
    expect(wheel.querySelector('[data-wheel-point="Sun"]')).not.toBeNull();
    expect(within(deck).getAllByText(/巨蟹 15°/).length).toBeGreaterThanOrEqual(1);
    expect(within(deck).getAllByText(/狮子 15°/).length).toBeGreaterThanOrEqual(1);
  });

  it("派生宫按原宫重派十二宫，切换预设即换基准", () => {
    const deck = renderClassical(CHART);
    const block = within(deck).getByText(/派生宫 · 转宫/).closest(".classical-block") as HTMLElement;
    expect(within(block).getByText(/以原第 1 宫为第 1 宫/)).toBeTruthy();
    const firstRow = within(block).getAllByRole("row")[1];
    expect(within(firstRow).getByText("狮子")).toBeTruthy(); // 1 宫=狮子
    fireEvent.click(within(block).getByText("父母(田4)"));
    expect(within(block).getByText(/以原第 4 宫为第 1 宫/)).toBeTruthy();
    const firstRow4 = within(block).getAllByRole("row")[1];
    expect(within(firstRow4).getByText("天蝎")).toBeTruthy(); // 4 宫头=天蝎
  });

  it("显赫计分与原版金标同值（7 分·显著）", () => {
    const deck = renderClassical(CHART);
    const card = within(deck).getByText("显赫程度");
    expect(within(deck).getByText(/7\/10/)).toBeTruthy();
    fireEvent.click(card);
    const block = within(deck).getByText("显赫程度").closest(".classical-block") as HTMLElement;
    expect(within(block).getByText(/总分 7 \/ 10/)).toBeTruthy();
    expect(within(block).getAllByText(/两光位置/).length).toBeGreaterThanOrEqual(1);
    expect(within(block).getByText(/主宰光体/)).toBeTruthy();
  });

  it("七气候带按真实出生纬度归带并给十二座斜升时度（和=360）", () => {
    const deck = renderClassical(CHART);
    fireEvent.click(within(deck).getByText("七气候带"));
    const block = within(deck).getByText("七气候带").closest(".classical-block") as HTMLElement;
    const band = golden("currentBandIndex", (c) => c.lat === 31.2);
    expect(block.textContent).toContain("归入第 3 带");
    expect(block.textContent).toContain("31.20°N");
    const ascRows = within(block).getAllByRole("row");
    expect(ascRows.length).toBeGreaterThanOrEqual(1 + 7 + 12); // 七带表 + 斜升表
    const goldAsc = golden("obliqueAscensions", (c) => c.lat === 31.2) as number[];
    expect(Math.abs(goldAsc.reduce((a, b) => a + b, 0) - 360)).toBeLessThan(1e-6);
    expect(band).toBe(2);
    expect(within(block).getAllByText(`${goldAsc[0].toFixed(2)}°`).length).toBeGreaterThanOrEqual(1);
  });

  it("缺出生纬度时气候带显式暂无数据", () => {
    const deck = renderClassical({ result: { ...CHART.result, params: {} } });
    fireEvent.click(within(deck).getByText("七气候带"));
    const block = within(deck).getByText("七气候带").closest(".classical-block") as HTMLElement;
    expect(within(block).getAllByText(/暂无数据/).length).toBeGreaterThanOrEqual(1);
  });
});

describe("古典页 · 十二分度（Dodecatemoria）", () => {
  it("逐星体按真实黄经算本命/12分度/再12分度，与原版金标一致", () => {
    const deck = renderClassical(CHART);
    const block = within(deck).getByText(/十二分度（Dodecatemoria）/).closest(".classical-block") as HTMLElement;
    const rows = within(block).getAllByRole("row");
    expect(rows.length).toBe(1 + 10); // 表头 + 10 个有 lon 的星体（objects 9 + MC 1）
    const cn = (id: string) => (SIGNS as any)[id].cn;
    const dl = golden("dodecaLon", (c) => c.lon === 135.5) as number;
    const sign = golden("dodecaSignOf", (c) => c.lon === dl) as string;
    const dl2 = golden("dodecaLon", (c) => c.lon === dl) as number;
    const sign2 = golden("dodecaSignOf", (c) => c.lon === dl2) as string;
    const row = rows[1]; // DODECA_BODY_IDS 首项 Sun
    expect(within(row).getByText(/狮子 15.5°/)).toBeTruthy();
    expect(within(row).getByText(`${cn(sign)} ${(dl % 30).toFixed(1)}°`)).toBeTruthy();
    expect(within(row).getByText(`${cn(sign2)} ${(dl2 % 30).toFixed(1)}°`)).toBeTruthy();
  });

  it("缺星体黄经时不产出行（不补造）", () => {
    const deck = renderClassical(EMPTY);
    const block = within(deck).getByText(/十二分度（Dodecatemoria）/).closest(".classical-block") as HTMLElement;
    expect(within(block).getByText(/暂无数据/)).toBeTruthy();
    expect(within(block).queryAllByRole("row").length).toBeLessThanOrEqual(1);
  });
});

describe("古典页 · 寿命估值链（chartFacts → runLifespan）", () => {
  it("生命主/寿主星/盘主体系/行星状态/医疗危机/向运时间轴均出自真实盘", () => {
    const deck = renderClassical(CHART);
    expect(within(deck).getByText(/寿命格局/)).toBeTruthy();
    expect(within(deck).getAllByText(/生命主/).length).toBeGreaterThanOrEqual(1);
    expect(within(deck).getAllByText(/寿主星/).length).toBeGreaterThanOrEqual(1);
    expect(within(deck).getByText(/盘主体系/)).toBeTruthy();
    expect(within(deck).getByText(/行星状态盘/)).toBeTruthy();
    expect(within(deck).getAllByText(/医疗危机/).length).toBeGreaterThanOrEqual(1);
    // 生命主候选表逐行给真实宫位（太阳落 1 宫）。
    const hyBlock = within(deck).getByText(/生命主（Hyleg/).closest(".classical-block") as HTMLElement;
    expect(within(hyBlock).getAllByRole("row").length).toBeGreaterThanOrEqual(3);
  });

  it("切换取主法即时换算法（托勒密↔多罗修斯）", () => {
    const deck = renderClassical(CHART);
    const methodBlock = within(deck).getByText(/取主法/).closest(".classical-block") as HTMLElement;
    const before = methodBlock.textContent;
    fireEvent.click(within(methodBlock).getByText("多罗修斯"));
    expect(methodBlock.textContent).not.toBe(before);
    expect(methodBlock.textContent).toContain("Dorotheus");
  });

  it("无本命盘时不伪造寿命数据", () => {
    const deck = renderClassical({ result: {} });
    expect(within(deck).getAllByText(/暂无数据/).length).toBeGreaterThanOrEqual(3);
  });
});
