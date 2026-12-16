import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as bridge from "../src/platform/tauriBridge";
import { guolaoFullFixture } from "./fixtures/qizheng-full-v3132-fixture";
import { QiZhengMoiraPanel } from "../src/renderers/qizheng/QiZhengMoiraPanel";
import { QiZhengMoiraWheel } from "../src/renderers/qizheng/QiZhengMoiraWheel";
import { QiZhengStudio } from "../src/renderers/qizheng/QiZhengStudio";
import { QiZhengPickWheel, pickStellarRing } from "../src/renderers/qizheng/QiZhengPickWheel";
import { QiZhengVerticalWheel } from "../src/renderers/qizheng/QiZhengVerticalWheel";
import { QiZhengClassicWheel } from "../src/renderers/qizheng/QiZhengClassicWheel";
import { buildGuolaoMoiraInfoFacts } from "../src/renderers/qizheng/qizhengMoiraTables";
import {
  evaluateQizhengMoiraPatterns,
  filterQizhengPatternDisplay,
  qizhengMoiraRuleCount,
} from "../src/platform/qizheng/qizhengMoiraRules";

const richObjects = [
  { id: "Sun", label: "日", lon: 195.4, speed: 0.985 },
  { id: "Moon", label: "月", lon: 48.6, speed: 12.4 },
  { id: "Mars", label: "火", lon: 34.2, speed: 0.52 },
  { id: "Mercury", label: "水", lon: 212.8, speed: 1.12 },
  { id: "Jupiter", label: "木", lon: 92.5, speed: 0.08 },
  { id: "Venus", label: "金", lon: 172.1, speed: 1.15 },
  { id: "Saturn", label: "土", lon: 310.6, speed: 0.04 },
  { id: "Rahu", label: "罗", lon: 28.4, speed: -0.05 },
  { id: "Ketu", label: "计", lon: 208.4, speed: -0.05 },
  { id: "PurpleClouds", label: "炁", lon: 140.2, speed: 0.035 },
  { id: "DarkMoon", label: "孛", lon: 290.1, speed: 0.11 },
];

const richResult = {
  baziText: "庚辰 戊子 丙午 戊子",
  apparentSolar: "12:34:56",
  lunarText: "庚辰年冬月初八",
  sunrise: "06:30:00",
  sunset: "17:20:00",
  reportStar: "太阴（月时星）",
  qizheng: {
    chart: {
      mingDuMansion: "胃土",
      mingDuDegree: 7,
      lifeMaster: "火星",
      objects: richObjects,
      shensha: { list: ["禄勋", "文昌"] },
    },
  },
};

const richParams = { date: "2000-01-01", time: "12:00:00", longitude: 116.4, latitude: 39.9 };

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.removeItem("xuanyu:qizheng-view-mode");
  localStorage.removeItem("xuanyu:qizheng-pin-settings");
  localStorage.removeItem("xuanyu.studio.qizheng.viewMode");
  localStorage.removeItem("xuanyu.studio.qizheng.pinnedSidebar");
});

describe("七政四余 严禁造假契约（夹具清除）", () => {
  it("1. 概览「真太阳与出没」：无真值时显示未取数，不再输出 12:08:42 / 06:12:15 / 17:48:30 / 太阳(日)", () => {
    render(<QiZhengMoiraPanel rootValue={{}} value={{}} params={{}} />);

    expect(screen.queryByText("12:08:42")).toBeNull();
    expect(screen.queryByText("06:12:15")).toBeNull();
    expect(screen.queryByText("17:48:30")).toBeNull();
    expect(screen.queryByText("太阳 (日)")).toBeNull();
    expect(screen.queryByText("2000-01-01 12:00:00")).toBeNull();
    expect(screen.queryByText("庚辰年冬月初八")).toBeNull();
    expect(screen.queryByText("116.4°E 39.9°N")).toBeNull();
    expect(screen.getAllByText(/暂无数据/).length).toBeGreaterThanOrEqual(4);
  });

  it("2. 概览「真太阳与出没」：有真值（根数据字段）时按真值渲染", () => {
    render(<QiZhengMoiraPanel rootValue={richResult} value={richResult} params={richParams} />);

    expect(screen.getByText("12:34:56")).toBeDefined();
    expect(screen.getByText("太阴（月时星）")).toBeDefined();
    expect(screen.getByText("06:30:00")).toBeDefined();
    expect(screen.getByText("17:20:00")).toBeDefined();
    expect(screen.getByText("庚辰年冬月初八")).toBeDefined();
    expect(screen.getByText("2000-01-01 12:00:00")).toBeDefined();
  });

  it("3. 本命四柱/虚实四柱：无真实四柱时不编造月日时柱，显式未取数", () => {
    const facts = buildGuolaoMoiraInfoFacts({
      rootValue: { qizheng: { chart: { objects: richObjects } } },
      params: richParams,
    });
    expect(facts.pillars).toEqual([]);
    expect(facts.weakSolid).toBeNull();

    render(<QiZhengMoiraPanel rootValue={{ qizheng: { chart: { objects: richObjects } } }} value={{}} params={richParams} />);
    expect(screen.queryByText(/丙寅/)).toBeNull();
    expect(screen.queryByText(/戊辰/)).toBeNull();
    expect(screen.queryByText(/己巳/)).toBeNull();
    expect(screen.getByText("暂无数据（缺少四柱干支）")).toBeDefined();
  });

  it("4. 本命四柱/虚实四柱：有真实四柱（baziText）时按真值算虚实", () => {
    const facts = buildGuolaoMoiraInfoFacts({ rootValue: richResult, params: richParams });
    expect(facts.pillars).toEqual(["庚辰", "戊子", "丙午", "戊子"]);
    expect(facts.weakSolid).toEqual({ weak: ["申", "午", "寅", "午"], solid: ["辰", "子", "午", "子"] });

    render(<QiZhengMoiraPanel rootValue={richResult} value={richResult} params={richParams} />);
    expect(screen.getByText("庚辰 戊子 丙午 戊子")).toBeDefined();
    expect(screen.getByText("申 午 寅 午")).toBeDefined();
    expect(screen.getByText("辰 子 午 子")).toBeDefined();
  });

  it("5. 星度「宫位化曜」显示实算位置，缺年曜规则时不显示固定年曜", () => {
    render(<QiZhengMoiraPanel rootValue={richResult} value={richResult} params={richParams} />);
    fireEvent.click(screen.getByText("星度"));

    expect(screen.queryByText("日化禄 · 官禄位")).toBeNull();
    expect(screen.queryByText("月化权 · 命宫位")).toBeNull();
    expect(screen.queryByText("木化福 · 福德位")).toBeNull();
    expect(screen.queryByText("火化刑 · 奴仆位")).toBeNull();

    expect(screen.getByText("庚干化曜：水星")).toBeDefined();
    const palaceRow = screen.getByText("化曜落宫").parentElement;
    expect(palaceRow?.textContent).toContain("卯宫");
    expect(screen.queryByRole("region", { name: "本命年曜" })).toBeNull();
    expect(screen.queryByRole("region", { name: "流年年曜" })).toBeNull();
  });

  it("6. 神煞页：无真实神煞数据时不显示固定 20 项清单，显示未取数；有真值时按真值渲染", () => {
    const { unmount } = render(<QiZhengMoiraPanel rootValue={{ qizheng: { chart: { objects: richObjects } } }} value={{}} params={richParams} />);
    fireEvent.click(screen.getByRole("tab", { name: "神煞宿度" }));
    fireEvent.click(screen.getByRole("tab", { name: "神煞" }));
    expect(screen.queryByText("禄勋")).toBeNull();
    expect(screen.queryByText("紫微")).toBeNull();
    expect(screen.getByText(/暂无数据/)).toBeDefined();
    unmount();

    render(<QiZhengMoiraPanel rootValue={richResult} value={richResult} params={richParams} />);
    fireEvent.click(screen.getByRole("tab", { name: "神煞宿度" }));
    fireEvent.click(screen.getByRole("tab", { name: "神煞" }));
    expect(screen.getByText("禄勋")).toBeDefined();
    expect(screen.getByText(/主爵禄俸禄/)).toBeDefined();
  });

  it("7. 格局页：只列本盘命中的 Moira 政余规则结果（星阙同款，无条文参考/跳过明细）", () => {
    render(<QiZhengMoiraPanel rootValue={{ qizheng: { chart: { objects: richObjects } } }} value={{}} params={richParams} />);
    fireEvent.click(screen.getByRole("tab", { name: "格局相位" }));
    fireEvent.click(screen.getByRole("tab", { name: "格局" }));
    expect(screen.getByText("政余格局")).toBeDefined();
    expect(screen.getAllByText(/镇星居垣|阴阳得地/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/条文参考/)).toBeNull();
    expect(screen.queryByText(/缺字段跳过/)).toBeNull();
    expect(screen.queryByText(/未接线（本盘格局自动判定尚未接入真实算法/)).toBeNull();
  });

  it("8. 宫限卡：主宰与限期按真表（宫主曜 / 洞微宫年）渲染，不再恒定 土星/15年", () => {
    const { container } = render(<QiZhengMoiraPanel rootValue={{}} value={{}} params={{}} />);
    fireEvent.click(screen.getByRole("tab", { name: "宫限流年" }));
    fireEvent.click(screen.getByRole("tab", { name: "宫限" }));
    const cards = Array.from(container.querySelectorAll(".qizheng-palace-card")) as HTMLElement[];
    expect(cards.length).toBe(12);
    expect(cards[0].textContent).toContain("金星");
    expect(cards[0].textContent).toContain("15年");
    expect(cards[1].textContent).toContain("水星");
    expect(cards[1].textContent).toContain("5年");
    expect(cards[3].textContent).toContain("太阳");
    expect(cards[3].textContent).toContain("4.5年");
    expect(cards.filter((c) => c.textContent?.includes("土星")).length).toBeLessThan(12);
  });

  it("9. Moira 轮盘：dignity 缺值不折「旺」（按真表派生或留空），命度缺值不折 36.5", () => {
    const chartA = { objects: [{ id: "Sun", lon: 195.4 }, { id: "Moon", lon: 48.6 }, { id: "Mars", lon: 34.2 }] };
    const { unmount } = render(<QiZhengMoiraWheel rootValue={{ chart: chartA }} chart={chartA} />);
    expect(screen.queryAllByText("旺").length).toBe(1);
    expect(screen.queryAllByText("乐").length).toBe(1);
    expect(screen.queryAllByText("平").length).toBe(0);
    unmount();

    const emptyChart = { objects: [{ id: "Sun", lon: 195.4 }] };
    const { container } = render(<QiZhengMoiraWheel rootValue={{ chart: emptyChart }} chart={emptyChart} />);
    expect(screen.queryByText("胃土")).toBeNull();
    expect(screen.queryByText("七度")).toBeNull();
    expect(container.textContent).toContain("暂无数据");
  });

  it("10. 星阙工作台顶栏徽章：命度/命主/真太阳无真值时显示未取数", () => {
    const { container } = render(<QiZhengStudio chart={{ params: {} }} result={{}} />);
    expect(screen.queryByText(/胃土 7°/)).toBeNull();
    expect(screen.queryByText("火星")).toBeNull();
    expect(screen.queryByText("12:08:42")).toBeNull();
    expect(container.textContent).toContain("暂无数据");
  });

  it("11. 专业研盘「概览 · 虚实四柱」：无真实四柱时不输出实支/空亡假值", async () => {
    const fixture = guolaoFullFixture(richObjects);
    vi.spyOn(bridge, "calculateChartNative").mockResolvedValue({
      result: { ...fixture, chart: { ...fixture.chart, nongli: undefined } },
    } as any);
    render(<QiZhengStudio chart={{ params: { ...richParams, zone: "+08:00" } }} result={{ qizheng: { chart: { objects: richObjects } } }} />);
    await waitFor(() => expect(screen.getByRole("radio", { name: "专业研盘" })).toBeTruthy());
    fireEvent.click(screen.getByRole("radio", { name: "专业研盘" }));
    expect(screen.queryByText(/实支：/)).toBeNull();
    expect(await screen.findByText("暂无数据（缺少四柱干支）")).toBeDefined();
  });

  it("12. 专业研盘「神煞」「格局」：神煞不输出固定清单；格局只列实算命中", async () => {
    vi.spyOn(bridge, "calculateChartNative").mockResolvedValue({ result: guolaoFullFixture(richObjects) } as any);
    const { container } = render(<QiZhengStudio chart={{ params: { ...richParams, zone: "+08:00" } }} result={{ qizheng: { chart: { objects: richObjects } } }} />);
    await waitFor(() => expect(container.querySelector(".xuanyu-guolao-moira-wheel")).toBeTruthy());
    fireEvent.click(screen.getByRole("radio", { name: "专业研盘" }));
    fireEvent.click(screen.getByRole("tab", { name: "神煞宿度" }));
    fireEvent.click(screen.getByRole("tab", { name: "神煞" }));
    expect(screen.queryByText("劫杀")).toBeNull();
    expect(screen.getAllByText(/当前暂未生成神煞数据/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("tab", { name: "格局相位" }));
    fireEvent.click(screen.getByRole("tab", { name: "格局" }));
    expect(screen.getByText("政余格局")).toBeDefined();
    expect(screen.getAllByText(/镇星居垣|阴阳得地/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/条文参考/)).toBeNull();
    expect(screen.queryByText(/缺字段跳过/)).toBeNull();
    expect(screen.queryByText(/未接线（本盘格局自动判定尚未接入真实算法/)).toBeNull();
  });

  it("13. 竖七政：缺真实星曜/四柱/大限/神煞时不落夹具值", () => {
    const { container } = render(<QiZhengVerticalWheel pan={{}} rootValue={{}} />);
    expect(screen.queryByText("2026")).toBeNull();
    expect(screen.queryByText("丙")).toBeNull();
    expect(screen.queryByText(/岁驾/)).toBeNull();
    expect(screen.queryByText(/2026-06-05/)).toBeNull();
    expect(screen.queryByText(/柳土 2°/)).toBeNull();
    expect(screen.queryAllByText(/乾/).length).toBe(0);
    expect(container.textContent).toContain("暂无数据");
  });

  it("14. 竖七政：有真实 pan 数据时按真值渲染", () => {
    const pan = {
      dateStr: "2024-03-04",
      timeStr: "08:30",
      gender: "女",
      timezone: 8,
      qizheng: {
        planets: [{ id: "Sun", name: "日", longitude: 195.4 }],
        bazi: { year_pillar: "甲辰", month_pillar: "丙寅", day_pillar: "戊午", hour_pillar: "壬子" },
        shensha: { branchMap: { 子: ["岁驾", "将星"] } },
        dasha: {
          periods: [{ branch: 10, start_year: "2020" }],
          currentIndex: 0,
          current: { palace_name: "官禄", start_age: 26, end_age: 36, lord: "水星" },
        },
      },
    };
    const { container } = render(
      <QiZhengVerticalWheel
        pan={pan}
        rootValue={{ chart: { mingGongBranchName: "午", mingDuMansion: "胃土", mingDuDegree: 7, midheavenText: "柳土 2°" } }}
      />,
    );
    expect(screen.getByText("2024-03-04 08:30")).toBeDefined();
    expect(screen.getByText("甲")).toBeDefined();
    expect(screen.getByText(/岁驾/)).toBeDefined();
    expect(screen.getByText("2020")).toBeDefined();
    expect(screen.getByText(/官禄 26-36岁/)).toBeDefined();
    expect(container.textContent).not.toContain("未取数");
  });

  it("15. 拣星盘：无择日实算数据时不使用夹具六星/均匀28宿/固定神煞/假日期", () => {
    const { container } = render(<QiZhengPickWheel rootValue={{ chart: {} }} />);
    expect(container.querySelector(".moira-pick-election-planets")?.textContent).toBe("");
    expect(container.querySelector(".moira-pick-god-layer")?.textContent).toBe("");
    expect(screen.queryByText("2026-06-05 07:11:09")).toBeNull();
    expect(screen.queryByText(/真太阳时：/)).toBeNull();
    expect(container.textContent).toContain("择日动星：暂无数据");
    expect(container.textContent).toContain("神煞：暂无数据");
  });

  it("16. 拣星盘：无实测宿表时宿界取真实距星表（非 360/28 等分）", () => {
    const ring = pickStellarRing({});
    expect(ring.length).toBe(28);
    expect(ring.find((s) => s.name === "娄")?.ra).toBe(16);
    expect(ring.find((s) => s.name === "胃")?.ra).toBe(29);
    const widths = ring.map((s, i) => (((ring[(i + 1) % 28].ra - s.ra) % 360) + 360) % 360);
    expect(new Set(widths.map((w) => w.toFixed(2))).size).toBeGreaterThan(3);
    const fromChart = pickStellarRing({ fixedStarSu28: Array.from({ length: 28 }, (_, i) => ({ name: `X${i}`, ra: i * 10 })) });
    expect(fromChart[0].ra).toBe(0);
  });

  it("17. 果老原盘中宫：无真值时不回退假日期/假四柱/假立命/假时区经纬", () => {
    const { container } = render(<QiZhengClassicWheel rootValue={{ chart: {} }} />);
    const text = container.textContent || "";
    expect(text).not.toContain("2026-06-05");
    expect(text).not.toContain("07:11:09");
    expect(text).not.toContain("丙午,癸巳,庚戌,庚辰");
    expect(text).not.toContain("2026年四月二十");
    expect(text).not.toMatch(/立命：胃土/);
    expect(text).not.toContain("116.46");
    expect(text).not.toContain("39.92");
  });

  it("18. 果老原盘中宫：有真值时按真值渲染四柱/立命/命主", () => {
    const richRoot = {
      solarDate: "2000-01-01",
      solarTime: "12:00:00",
      nongli: {
        birth: "2000-01-01 12:00:00",
        year: 2000, month: "一月", day: "初一", time: "子", leap: false,
        bazi: { year: { ganzi: "庚辰" }, month: { ganzi: "戊子" }, day: { ganzi: "丙午" }, time: { ganzi: "戊子" } },
      },
      chart: { mingDuMansion: "胃土", mingDuDegree: 7, lifeMaster: "火星" },
    };
    const { container } = render(<QiZhengClassicWheel rootValue={richRoot} />);
    const text = container.textContent || "";
    expect(text).toContain("庚辰,戊子,丙午,戊子时");
    expect(text).toContain("2000-01-01");
    expect(text).toContain("暂无数据");
  });

  it("19. 果老原盘神煞：无真实分宫神煞时不渲染固定神煞表", () => {
    const { container } = render(<QiZhengClassicWheel rootValue={{ chart: {} }} />);
    const text = container.textContent || "";
    for (const fake of ["岁驾", "将星", "攀鞍", "地雌", "五鬼", "官符"]) {
      expect(text, fake).not.toContain(fake);
    }
  });
});

const MOIRA_PARAMS = { date: "1985-08-26", time: "02:55:00", zone: "+08:00", latitude: 22.3193, longitude: 114.1694, gender: "male" };
const MOIRA_PLANETS = [
  { id: "Sun", name: "太陽", label: "日", longitude: 152.3456, speed: 1.0146, mansionName: "翼", mansion: "翼火 12.34°" },
  { id: "Moon", name: "太陰", label: "月", longitude: 71.2345, speed: 13.176, mansionName: "觜", mansion: "觜火 05.12°" },
  { id: "Mercury", name: "水星", label: "水", longitude: 168.9, speed: -0.42, mansionName: "張", mansion: "張月 03.90°" },
  { id: "Venus", name: "金星", label: "金", longitude: 200.5, speed: 1.2, mansionName: "角", mansion: "角木 20.10°" },
  { id: "Mars", name: "火星", label: "火", longitude: 95.3, speed: 0.6, mansionName: "井", mansion: "井木 00.02°" },
  { id: "Jupiter", name: "木星", label: "木", longitude: 310.7, speed: -0.1, mansionName: "危", mansion: "危月 07.35°" },
  { id: "Saturn", name: "土星", label: "土", longitude: 233.4, speed: 0.05, mansionName: "氐", mansion: "氐土 08.38°" },
  { id: "Rahu", name: "羅睺", label: "罗", longitude: 15.0, speed: 0, mansionName: "壁", mansion: "壁水 05.85°" },
  { id: "Ketu", name: "計都", label: "计", longitude: 195.0, speed: 0, mansionName: "軫", mansion: "軫水 04.28°" },
  { id: "DarkMoon", name: "月孛", label: "孛", longitude: 88.1, speed: 0, mansionName: "參", mansion: "參水 03.42°" },
  { id: "PurpleClouds", name: "紫氣", label: "炁", longitude: 250.2, speed: 0, mansionName: "心", mansion: "心月 00.44°" },
];

function moiraNatalChart(overrides: Record<string, any> = {}) {
  return {
    source: "swiss-ephemeris-2.10.03:swe_calc_ut",
    zodiac: "tropical",
    chart: {
      julianDay: 2446306.29,
      ascendant: 109.81,
      ascendantText: "109.81°",
      midheaven: 300.2,
      liming: 86.33,
      limingText: "86.33°",
      mingGongBranch: 3,
      mingGongBranchName: "卯",
      hourBranch: 1,
      hourBranchName: "丑",
      fixedStarSu28: [],
    },
    planets: MOIRA_PLANETS,
    houses: [],
    ...overrides,
  };
}

const HITS = (result: ReturnType<typeof evaluateQizhengMoiraPatterns>) => result.hits.map((hit) => hit.name);
const SKIPPED = (result: ReturnType<typeof evaluateQizhengMoiraPatterns>) => result.skipped.map((skip) => skip.name);

describe("Moira 政余格局：原版规则逐函数移植", () => {
  it("格局弹窗按参考档位过滤，当前档的有排序格局只用于补足六条", () => {
    const patterns = [
      ...Array.from({ length: 5 }, (_, index) => ({ name: `强格${index}`, moiraLevel: 3, moiraRank: 512 })),
      { name: "补位", moiraLevel: 2, moiraRank: 256 },
      { name: "同级", moiraLevel: 2, moiraRank: 256 },
      { name: "无排序", moiraLevel: 2, moiraRank: 65536 },
      { name: "低一级", moiraLevel: 1, moiraRank: 256 },
    ];
    expect(filterQizhengPatternDisplay(patterns, 3).map((hit) => hit.name))
      .toEqual([...patterns.slice(0, 6).map((hit) => hit.name), "无排序"]);
    expect(filterQizhengPatternDisplay(patterns, 1)).toEqual([]);
    expect(filterQizhengPatternDisplay(patterns, 5)).toEqual(patterns);
  });

  it("真实盘命中/不命中：只输出求值为真的规则，规则库规模自报", () => {
    const result = evaluateQizhengMoiraPatterns({ chart: moiraNatalChart().chart, planets: MOIRA_PLANETS, params: MOIRA_PARAMS, bazi: null });
    expect(result.available).toBe(true);
    expect(result.lifeSignIndex).toBe(3);
    expect(result.lifeZi).toBe("未");
    expect(result.totalRules).toBeGreaterThan(100);
    expect(qizhengMoiraRuleCount()).toBe(result.totalRules);

    const hits = HITS(result);
    expect(hits).toContain("太白居垣");
    expect(hits).toContain("阴阳得地");
    expect(hits).toContain("土星升殿");
    expect(hits).toContain("罗星失躔");
    expect(hits).toContain("木打宝瓶");
    expect(hits).toContain("四余独步");

    expect(hits).not.toContain("金水相涵");
    expect(hits).not.toContain("日月并明");
    expect(hits).not.toContain("日月夹命");
    const wb = result.hits.find((hit) => hit.name === "太白居垣");
    expect(wb?.level).toBe("good");
    expect(wb?.stars).toContain("金");
    const wood = result.hits.find((hit) => hit.name === "木打宝瓶");
    expect(wood?.level).toBe("bad");
  });

  it("缺字段 fail-closed：缺神煞/宿界表/命宫时进 skipped 并写明原因", () => {
    const result = evaluateQizhengMoiraPatterns({ chart: moiraNatalChart().chart, planets: MOIRA_PLANETS, params: MOIRA_PARAMS });
    expect(result.availability.hasGodData).toBe(false);
    expect(result.availability.hasFixedStarSu28).toBe(false);

    const skipped = result.skipped;
    expect(skipped.find((skip) => skip.reasons.some((r) => r.includes("缺神煞数据")))).toBeTruthy();
    expect(SKIPPED(result)).toContain("命临卦气");
    expect(skipped.find((skip) => skip.reasons.some((r) => r.includes("宿界表")))).toBeTruthy();
    expect(SKIPPED(result)).toContain("命坐两歧");
    expect(skipped.every((skip) => skip.reasons.length > 0)).toBe(true);
  });

  it("缺星曜宿度时升殿规则 fail-closed，不折成命中或未命中", () => {
    const noMansion = MOIRA_PLANETS.map(({ mansionName, mansion, ...rest }) => rest);
    const result = evaluateQizhengMoiraPatterns({ chart: moiraNatalChart().chart, planets: noMansion, params: MOIRA_PARAMS });
    expect(result.availability.hasMansions).toBe(false);
    expect(HITS(result)).not.toContain("土星升殿");
    const skip = result.skipped.find((item) => item.name === "土星升殿");
    expect(skip?.reasons.join("；")).toContain("缺土宿度");
  });

  it("缺命宫/上升时不计算莫氏宫位格局，显式跳过", () => {
    const chart = { ...moiraNatalChart().chart, ascendant: undefined, liming: undefined, mingGongBranchName: "" };
    const result = evaluateQizhengMoiraPatterns({ chart, planets: MOIRA_PLANETS, params: MOIRA_PARAMS });
    expect(result.availability.hasLifeSign).toBe(false);
    expect(result.lifeSignIndex).toBeNull();
    expect(HITS(result)).not.toContain("日月夹命");
    expect(result.skipped.some((skip) => skip.reasons.some((r) => r.includes("缺命宫")))).toBe(true);
  });

  it("契约神煞 branchMap 真实参与：命宫见卦气 → 命临卦气命中", () => {
    const chart = moiraNatalChart().chart;
    const result = evaluateQizhengMoiraPatterns({
      chart,
      planets: MOIRA_PLANETS,
      params: MOIRA_PARAMS,
      bazi: { month_pillar: "甲申", month_branch: 8 },
      shensha: { branchMap: { 未: ["卦气", "天贵"] } },
    });
    expect(result.availability.hasGodData).toBe(true);
    expect(result.availability.hasBazi).toBe(true);
    expect(HITS(result)).toContain("命临卦气");
    expect(HITS(result)).toContain("命临吉曜");
    expect(result.skipped.some((skip) => skip.reasons.some((r) => r.includes("缺神煞数据")))).toBe(false);
  });

  it("无星曜黄经时不产出任何命中（整体未取数）", () => {
    const result = evaluateQizhengMoiraPatterns({ chart: {}, planets: [], params: MOIRA_PARAMS });
    expect(result.available).toBe(false);
    expect(result.hits).toEqual([]);
    expect(result.unavailableReason).toContain("缺真实星曜黄经");
  });
});

describe("QiZhengMoiraPanel：格局页与星阙同款（只列本盘命中）", () => {
  it("格局页只展示本盘命中列表，不再输出统计/跳过明细/条文参考", () => {
    render(<QiZhengMoiraPanel rootValue={moiraNatalChart()} value={moiraNatalChart()} params={MOIRA_PARAMS} />);
    fireEvent.click(screen.getByRole("tab", { name: "格局相位" }));
    fireEvent.click(screen.getByRole("tab", { name: "格局" }));
    expect(screen.getByText("政余格局")).toBeDefined();
    expect(screen.getByText("太白居垣")).toBeDefined();
    expect(screen.queryByTestId("qizheng-pattern-summary")).toBeNull();
    expect(screen.queryByText(/缺字段跳过/)).toBeNull();
    expect(screen.queryByText(/条文参考/)).toBeNull();
    expect(screen.queryByText(/规则库/)).toBeNull();
    expect(screen.queryByText(/未接线（本盘格局自动判定尚未接入真实算法/)).toBeNull();
  });
});
