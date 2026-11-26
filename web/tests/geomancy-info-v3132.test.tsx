import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { GeoMancyBoard } from "../src/renderers/mantic/GeoMancyBoard";
import ifaSamples from "../../rust/horosa-contract/test-data/geomancy-ifa-v3132.json";

const judge = { nameZh: "大吉", nameEn: "Fortuna Maior", displayName: "Nusrat", dots: [0, 0, 1, 1],
  planetZh: "太阳", elementZh: "地", signZh: "水瓶", keywordsZh: "大利长久成功" };
const catalogFigure = { nameZh: "白", nameEn: "Albus", displayName: "Bayad", dots: [0, 0, 1, 0],
  planetZh: "水星", elementZh: "水", signZh: "双子", keywordsZh: "和平", meanings: { 爱情: "和睦", 健康: "康复" } };
const reading = {
  seed: 19900101, question: "合成问题", questionType: "health", primaryHouse: 6, querentHouse: 1,
  readingScope: "L3", ascendantFigure: judge, ascendantSignZh: "水瓶", judge, reconciler: judge,
  figures16: Array.from({ length: 16 }, () => judge),
  settings: { direction: "LTR", reconciler: true },
  houses: Array.from({ length: 12 }, (_, index) => ({ house: index + 1, figure: judge,
    signZh: index === 5 ? "巨蟹" : "水瓶", nameZh: `宫${index + 1}`, topicsDetailZh: "本宫事项",
    reading: `第${index + 1}宫的实际断语`, roles: index === 0 ? ["querent"] : index === 5 ? ["quesited"] : [] })),
  technique: {
    validity: { rules: [{ id: 1, hit: false }], any_hit: false },
    court_verdict: { left: { figure: "Fortuna Maior", tone_class: "good" },
      judge: { figure: "Fortuna Maior", tone_class: "good" }, right: { figure: "Fortuna Maior", tone_class: "good" },
      verdict_code: "unlisted" },
    perfection: "conjunction", perfection_by_aspect: null, perfection_detail: { via_figure: "Fortuna Maior" },
    aspect: "trine", prohibition: 3, company: [{ pair: [1, 2], type: "simple" }],
    points_parity: { total: 76, parity: "even", scope: "houses12", degenerate: true },
    via_puncti: { through: false, broken_at: "判官", path: ["Fortuna Maior"] },
    locus_quesited: { band: "unfortunate", label: "凶宫" }, natural_cosignificator: null,
    reconciler_parity: { figure: "Fortuna Maior", parity: "even" },
    timing: { speed: "slow", unit: "月", angularity: "slow" },
  },
};
const result = { reading, figures: [catalogFigure] };
afterEach(cleanup);

describe("地占信息栏", () => {
  it("概要和判读流程使用当前起盘数据，判定不从图形目录推造", () => {
    render(<GeoMancyBoard result={result} />);
    const info = screen.getByRole("complementary", { name: "地占信息" });
    expect(within(info).getByText("本占概要")).toBeTruthy();
    expect(within(info).getByText("合成问题")).toBeTruthy();
    expect(within(info).getByText("第 6 宫")).toBeTruthy();
    expect(within(info).getByText("判读流程 · 12步")).toBeTruthy();
    expect(within(info).getByText(/第 3 宫强凶图阻断/)).toBeTruthy();
    expect(within(info).getByText(/同伴 1 对/)).toBeTruthy();
    expect(within(info).queryByText("Bayad")).toBeNull();
  });

  it("判断、十二宫与图形目录各展示所属数据并保留实际说明", () => {
    render(<GeoMancyBoard result={result} />);
    const info = screen.getByRole("complementary", { name: "地占信息" });
    fireEvent.click(within(info).getByRole("tab", { name: "判断" }));
    expect(within(info).getByText(/总 76 点/)).toBeTruthy();
    expect(within(info).getByText(/结构恒偶/)).toBeTruthy();
    fireEvent.click(within(info).getByRole("tab", { name: "十二宫" }));
    expect(within(info).getByText("第6宫的实际断语")).toBeTruthy();
    expect(within(info).getByText("所问")).toBeTruthy();
    fireEvent.click(within(info).getByRole("tab", { name: "十六图形" }));
    expect(within(info).getByText(/Bayad/)).toBeTruthy();
    fireEvent.click(within(info).getByText("十域全表"));
    expect(within(info).getByText("爱情：和睦")).toBeTruthy();
  });

  it("L0 隐藏深层内容，缺失技法时不伪称已经判读", () => {
    const shallow = { ...result, reading: { ...reading, readingScope: "L0" } };
    const view = render(<GeoMancyBoard result={shallow} />);
    const info = screen.getByRole("complementary", { name: "地占信息" });
    expect(within(info).queryByText("判读流程 · 12步")).toBeNull();
    fireEvent.click(within(info).getByRole("tab", { name: "判断" }));
    expect(within(info).getByText(/切至 L1/)).toBeTruthy();
    fireEvent.click(within(info).getByRole("tab", { name: "十二宫" }));
    expect(within(info).getByText(/切至 L3/)).toBeTruthy();
    view.rerender(<GeoMancyBoard result={{ ...result, reading: { ...reading, technique: undefined } }} />);
    fireEvent.click(within(info).getByRole("tab", { name: "解读" }));
    expect(within(info).queryByText(/五则皆过/)).toBeNull();
    expect(within(info).getByText(/暂无判读技法/)).toBeTruthy();
  });

  it("相位存在但同伴数据缺失时，不断言没有同伴", () => {
    const partial = { ...reading, technique: { ...reading.technique, company: undefined } };
    render(<GeoMancyBoard result={{ ...result, reading: partial }} />);
    const info = screen.getByRole("complementary", { name: "地占信息" });
    expect(within(info).queryByText(/无同伴/)).toBeNull();
    expect(within(info).getByText(/拱\(吉\).*同伴 —/)).toBeTruthy();
  });

  it("判断按本盘名表显示数据并区分与问类有关的项目", () => {
    const advanced = { ...result, reading: { ...reading, settings: { ...reading.settings, indicators_coincide: true, quesited_house: 1 },
      technique: { ...reading.technique, motus: { recurring: [{ figure: "Fortuna Maior", houses: [1, 4], count: 2 }] },
        greek_points: { fortune_house: 4, fortune_total: 76, spirit_house: 8, spirit_total: 20 }, triplicities: [2, 6, 10] } } };
    render(<GeoMancyBoard result={advanced} />);
    const info = screen.getByRole("complementary", { name: "地占信息" });
    fireEvent.click(within(info).getByRole("tab", { name: "判断" }));
    expect(within(info).getByText(/二指示星取自同一图/)).toBeTruthy();
    expect(within(info).getByText(/Nusrat现于1\/4宫/)).toBeTruthy();
    expect(within(info).getByText(/福点第 4 宫/)).toBeTruthy();
    expect(within(info).getByText("随问类而定")).toBeTruthy();
    expect(within(info).getByText(/宫 2\/6\/10/)).toBeTruthy();
  });

  it("L4 据实际定局信息显示来源，缺失字段不编造奇偶结论", () => {
    const advanced = { ...result, reading: { ...reading, readingScope: "L4", zodiacSystem: "planetary_alt",
      astroErection: { asc_source: "judge_figure", figure: "Fortuna Maior", sign_zh: "水瓶", degenerate_to_whole_sign: true, note: "退化为整宫" },
      technique: { ...reading.technique, points_parity: { total: 76 }, reconciler_parity: { figure: "Fortuna Maior" } } } };
    render(<GeoMancyBoard result={advanced} />);
    const info = screen.getByRole("complementary", { name: "地占信息" });
    expect(within(info).getByText("占星定局(L4)")).toBeTruthy();
    expect(within(info).getByText(/取法官之图/)).toBeTruthy();
    expect(within(info).getByText(/退化为整宫/)).toBeTruthy();
    expect(within(info).queryByText(/奇→偏虚/)).toBeNull();
    fireEvent.click(within(info).getByRole("tab", { name: "判断" }));
    expect(within(info).queryByText(/奇→否\/动/)).toBeNull();
  });

  it("盘面更新时保留当前页签并使用新结果，范围变化立即生效", () => {
    const view = render(<GeoMancyBoard result={result} />);
    const info = screen.getByRole("complementary", { name: "地占信息" });
    fireEvent.click(within(info).getByRole("tab", { name: "判断" }));
    expect(within(info).getByText(/总 76 点/)).toBeTruthy();
    const next = { ...result, reading: { ...reading, seed: 42, technique: { ...reading.technique,
      points_parity: { total: 81, parity: "odd", scope: "mothers", degenerate: false } } } };
    view.rerender(<GeoMancyBoard result={next} />);
    expect(within(info).getByRole("tab", { name: "判断" }).getAttribute("aria-selected")).toBe("true");
    expect(within(info).getByText(/总 81 点 · 奇→否\/动/)).toBeTruthy();
    expect(within(info).queryByText(/总 76 点/)).toBeNull();
    view.rerender(<GeoMancyBoard result={{ ...next, reading: { ...next.reading, readingScope: "L0" } }} />);
    expect(within(info).getByText(/切至 L1/)).toBeTruthy();
    expect(within(info).queryByText(/总 81 点/)).toBeNull();
  });

  it("结构对照结果不展示地占判定和宫位断语", () => {
    const reference = ifaSamples.cases.find((item) => item.id === "seed-19900101")!.expected;
    render(<GeoMancyBoard result={{ ...result, reading: { ...reading, profileId: "ifa", structuralOnly: true,
      figures16: reference.figures16.map((figure) => ({ ...figure, nameZh: figure.nameEn })),
      culturalNotice: reference.culturalNotice, ifa: reference.ifa, settings: { ...reading.settings, ...reference.settings },
      technique: { ...reading.technique, ...reference.technique } } }} />);
    const info = screen.getByRole("complementary", { name: "地占信息" });
    expect(within(info).getByText(reference.culturalNotice)).toBeTruthy();
    expect(within(info).queryByText("判读流程 · 12步")).toBeNull();
    fireEvent.click(within(info).getByRole("tab", { name: "判断" }));
    expect(within(info).queryByText("解读技法")).toBeNull();
    fireEvent.click(within(info).getByRole("tab", { name: "十二宫" }));
    expect(within(info).queryByText("第6宫的实际断语")).toBeNull();
  });
});
