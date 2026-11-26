import { describe, it, expect } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { DeckPlanetsTab } from "../src/renderers/deck/DeckPlanetsTab";

/**
 * 「行星」页签字段集对齐原版 AstroPlanet.js 的护栏。
 * 原版每颗星一整组信息（非扁平表）：落座(含界)/落宫/映点/反映点/平均速度/当前速度/
 * 禀赋/分值/真地平纬度/视地平纬度/地坪经度/黄经/黄纬/赤经/赤纬/宗派/入垣宫/擢升宫/
 * 宰制星座/东出星/西入星/汇合恒星。后端逐星对象 49 键与原版 1:1，本页签仅做展示层格式化。
 */

// 与后端 /chart 逐星对象同形（截取本页签消费的字段）。
const SUN: any = {
  id: "Sun",
  lon: 280.0538428801601,
  lat: 0.0002,
  ra: 280.93699341129764,
  decl: -23.056574273914308,
  sign: "Capricorn",
  signlon: 10.053842880160119,
  azimuth: 8.786,
  altitudeTrue: 40.3757,
  altitudeAppa: 40.3939,
  lonspeed: 1.0194,
  meanSpeed: 0.9833,
  house: "House9",
  ofSect: true,
  hayyiz: "None",
  feral: false,
  joy: false,
  joyHouse: 9,
  score: 0,
  dignities: { ruler: "Saturn" },
  selfDignity: [],
  ruleHouses: ["House5"],
  exaltHouse: "House1",
  governSign: "Libra",
  governPlanets: [],
  antisciaPoint: { sign: "Sagittarius", signlon: 19.9461, lon: 259.9 },
  cantisciaPoint: { sign: "Gemini", signlon: 19.9461, lon: 79.9 },
};

describe("DeckPlanetsTab · 逐星字段集对齐原版 AstroPlanet", () => {
  it("命盘资料的行星列表先显示落座，展开后读取完整字段", () => {
    render(<DeckPlanetsTab planets={[SUN]} compactEntries />);
    const trigger = screen.getByRole("button", { name: /太阳.*10°03′/ });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("rowheader", { name: "黄经" })).toBeNull();
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("rowheader", { name: "黄经" })).toBeVisible();
    expect(screen.getByRole("rowheader", { name: "反映点" })).toBeVisible();
  });

  it("单颗星渲染原版全部信息标签（映点/反映点/禀赋/分值/东出星/西入星/宗派/入垣宫/擢升宫/宰制星座）", () => {
    render(<DeckPlanetsTab planets={[SUN]} />);
    for (const label of [
      "落座",
      "落宫",
      "映点",
      "反映点",
      "平均速度",
      "当前速度",
      "禀赋",
      "分值",
      "真地平纬度",
      "视地平纬度",
      "地坪经度",
      "黄经",
      "黄纬",
      "赤经",
      "赤纬",
      "宗派",
      "入垣宫",
      "擢升宫",
      "宰制星座",
      "东出星",
      "西入星",
    ]) {
      expect(screen.getByRole("rowheader", { name: label }), label).toBeTruthy();
    }
    // 宗派与尊贵按原版口径取值
    expect(screen.getByText("同宗")).toBeTruthy();
    expect(screen.getByText("游走")).toBeTruthy(); // selfDignity=[] → 游走
    expect(screen.getByText("第五宫")).toBeTruthy(); // 入垣宫（House5）
    expect(screen.getByText("第一宫")).toBeTruthy(); // 擢升宫（House1）
  });

  it("提供整盘 chartData 时在行星列表下追加「希腊点」表（原版 AstroLots）", () => {
    const chartData: any = {
      params: { termsVariant: 0 },
      result: {
        chart: { isDiurnal: true, objects: [], stars: [], orientOccident: {} },
        lots: [
          { id: "Pars Spirit", type: "Arabic Part", lon: 85.2217, sign: "Gemini", signlon: 25.2217, house: "House3" },
        ],
      },
    };
    render(<DeckPlanetsTab planets={[SUN]} chartData={chartData} />);
    expect(screen.getByText("希腊点")).toBeTruthy();
    // 灵点（Pars Spirit）标题与落座/落宫行
    expect(screen.getByText("(灵点)")).toBeTruthy();
    expect(screen.getByText("第三宫")).toBeTruthy();

    // 参考端的两组内容各自滚动，希腊点不埋在逐星列表末尾。
    const planets = screen.getByRole("region", { name: "行星信息列表" });
    const lots = screen.getByRole("region", { name: "希腊点列表" });
    expect(within(planets).getByText("(日)")).toBeTruthy();
    expect(within(lots).getByText("(灵点)")).toBeTruthy();
    expect(planets.contains(lots)).toBe(false);
  });

  it("保留空恒星组的字段，并按参考端给缺平均速度的星体显示速度状态", () => {
    const fortune = { id: "Pars Fortuna", lon: 63.5, sign: "Gemini", signlon: 3.5, house: "House2", lonspeed: 0 };
    const chartData = { result: { chart: { objects: [SUN, fortune], stars: [{ id: "Sun", stars: [] }] } } };
    render(<DeckPlanetsTab planets={[SUN, fortune]} chartData={chartData} />);
    const sunCard = screen.getByText("(日)").closest("section") as HTMLElement;
    const fortuneCard = screen.getByText("(福点)").closest("section") as HTMLElement;
    expect(within(sunCard).getByRole("rowheader", { name: "汇合恒星" })).toBeTruthy();
    expect(within(fortuneCard).getByText("0度; 平均")).toBeTruthy();
  });
});
