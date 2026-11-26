import { afterEach, describe, it, expect, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import * as bridge from "../src/platform/tauriBridge";
import { guolaoFullFixture } from "./fixtures/qizheng-full-v3132-fixture";
import { QiZhengMoiraPanel } from "../src/renderers/qizheng/QiZhengMoiraPanel";
import { QiZhengMoiraWheel } from "../src/renderers/qizheng/QiZhengMoiraWheel";
import { QiZhengStudio } from "../src/renderers/qizheng/QiZhengStudio";
import { QiZhengPickWheel, pickStellarRing } from "../src/renderers/qizheng/QiZhengPickWheel";
import { QiZhengVerticalWheel } from "../src/renderers/qizheng/QiZhengVerticalWheel";
import { QiZhengClassicWheel } from "../src/renderers/qizheng/QiZhengClassicWheel";
import { buildGuolaoMoiraInfoFacts } from "../src/renderers/qizheng/qizhengMoiraTables";

// 严禁造假契约：凡盘面/后端没有给出的数据，UI 必须显示「未取数 / 本版未提供」，
// 不得回退到夹具数值（报时星、日出日落、四柱、化曜、神煞、格局、宫限主星、星曜黄经、庙旺、择日动盘）。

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

afterEach(() => vi.restoreAllMocks());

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
    expect(screen.getAllByText(/未取数/).length).toBeGreaterThanOrEqual(4);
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
    expect(screen.getByText("未取数（缺真实四柱干支）")).toBeDefined();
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

    // 2000 年 = 庚辰，A诀生年化曜 庚→水；上游星座地支表中 212.8° 属卯宫。
    expect(screen.getByText("庚干化曜：水星")).toBeDefined();
    const palaceRow = screen.getByText("化曜落宫").parentElement;
    expect(palaceRow?.textContent).toContain("卯宫");
    expect(screen.queryByRole("region", { name: "本命年曜" })).toBeNull();
    expect(screen.queryByRole("region", { name: "流年年曜" })).toBeNull();
  });

  it("6. 神煞页：无真实神煞数据时不显示固定 20 项清单，显示未取数；有真值时按真值渲染", () => {
    const { unmount } = render(<QiZhengMoiraPanel rootValue={{ qizheng: { chart: { objects: richObjects } } }} value={{}} params={richParams} />);
    fireEvent.click(screen.getByText("神煞"));
    expect(screen.queryByText("禄勋")).toBeNull();
    expect(screen.queryByText("紫微")).toBeNull();
    expect(screen.getByText(/未取数/)).toBeDefined();
    unmount();

    render(<QiZhengMoiraPanel rootValue={richResult} value={richResult} params={richParams} />);
    fireEvent.click(screen.getByText("神煞"));
    expect(screen.getByText("禄勋")).toBeDefined();
    expect(screen.getByText(/主爵禄俸禄/)).toBeDefined();
  });

  it("7. 格局页：只列本盘命中的 Moira 政余规则结果（星阙同款，无条文参考/跳过明细）", () => {
    render(<QiZhengMoiraPanel rootValue={{ qizheng: { chart: { objects: richObjects } } }} value={{}} params={richParams} />);
    fireEvent.click(screen.getByText("格局"));
    expect(screen.getByText("政余格局")).toBeDefined();
    // 真实黄经求值命中（日东月西 / 阴阳得地 / 土入垣），不是固定清单
    expect(screen.getAllByText(/镇星居垣|阴阳得地/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/条文参考/)).toBeNull();
    expect(screen.queryByText(/缺字段跳过/)).toBeNull();
    expect(screen.queryByText(/未接线（本盘格局自动判定尚未接入真实算法/)).toBeNull();
  });

  it("8. 宫限卡：主宰与限期按真表（宫主曜 / 洞微宫年）渲染，不再恒定 土星/15年", () => {
    const { container } = render(<QiZhengMoiraPanel rootValue={{}} value={{}} params={{}} />);
    fireEvent.click(screen.getByText("宫限"));
    const cards = Array.from(container.querySelectorAll(".qizheng-palace-card")) as HTMLElement[];
    expect(cards.length).toBe(12);
    // 1 命宫 · 酉宫(金) · 15 年；2 财帛 · 申宫(水) · 5 年；4 田宅 · 午宫(日) · 4.5 年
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
    // 由庙旺真表派生：日临辰（乐）1 处、月临酉（旺）1 处；火星落酉无表项则无徽章——不再一律折「旺」
    expect(screen.queryAllByText("旺").length).toBe(1);
    expect(screen.queryAllByText("乐").length).toBe(1);
    expect(screen.queryAllByText("平").length).toBe(0);
    unmount();

    const emptyChart = { objects: [{ id: "Sun", lon: 195.4 }] };
    const { container } = render(<QiZhengMoiraWheel rootValue={{ chart: emptyChart }} chart={emptyChart} />);
    expect(screen.queryByText("胃土")).toBeNull();
    expect(screen.queryByText("七度")).toBeNull();
    expect(container.textContent).toContain("未取数");
  });

  it("10. 星阙工作台顶栏徽章：命度/命主/真太阳无真值时显示未取数", () => {
    const { container } = render(<QiZhengStudio chart={{ params: {} }} result={{}} />);
    expect(screen.queryByText(/胃土 7°/)).toBeNull();
    expect(screen.queryByText("火星")).toBeNull();
    expect(screen.queryByText("12:08:42")).toBeNull();
    expect(container.textContent).toContain("未取数");
  });

  it("11. 快捷弹层「虚实」：无真实四柱时不输出实支/空亡假值", () => {
    const { container } = render(<QiZhengStudio chart={{ params: richParams }} result={{ qizheng: { chart: { objects: richObjects } } }} />);
    const weakBtn = Array.from(container.querySelectorAll(".qizheng-study-actions button")).find((b) => b.textContent?.includes("虚实")) as HTMLElement;
    fireEvent.click(weakBtn);
    expect(screen.queryByText(/实支：/)).toBeNull();
    expect(screen.getAllByText("未取数（缺真实四柱干支，不显示推断虚实）。").length).toBe(1);
  });

  it("12. 快捷弹层「神煞」「格局」：神煞不输出固定清单；格局只列实算命中", async () => {
    vi.spyOn(bridge, "calculateChartNative").mockResolvedValue({ result: guolaoFullFixture(richObjects) } as any);
    const { container } = render(<QiZhengStudio chart={{ params: { ...richParams, zone: "+08:00" } }} result={{ qizheng: { chart: { objects: richObjects } } }} />);
    await waitFor(() => expect(container.querySelector(".horosa-guolao-moira-wheel")).toBeTruthy());
    const pills = Array.from(container.querySelectorAll(".qizheng-study-actions button")) as HTMLElement[];
    fireEvent.click(pills.find((b) => b.textContent?.includes("神煞")) as HTMLElement);
    expect(screen.queryByText("劫杀")).toBeNull();
    expect(screen.getAllByText(/缺真实神煞数据/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "关闭速查研学" }));
    fireEvent.click(pills.find((b) => b.textContent?.includes("格局")) as HTMLElement);
    expect(screen.getByText("政余格局")).toBeDefined();
    expect(screen.getAllByText(/镇星居垣|阴阳得地/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/条文参考/)).toBeNull();
    expect(screen.queryByText(/缺字段跳过/)).toBeNull();
    expect(screen.queryByText(/未接线（本盘格局自动判定尚未接入真实算法/)).toBeNull();
  });

  it("13. 竖七政：缺真实星曜/四柱/大限/神煞时不落夹具值", () => {
    const { container } = render(<QiZhengVerticalWheel pan={{}} rootValue={{}} />);
    expect(screen.queryByText("2026")).toBeNull(); // 假大限 baseYear
    expect(screen.queryByText("丙")).toBeNull(); // 假四柱 丙午…
    expect(screen.queryByText(/岁驾/)).toBeNull(); // 假分支神煞
    expect(screen.queryByText(/2026-06-05/)).toBeNull();
    expect(screen.queryByText(/柳土 2°/)).toBeNull();
    expect(screen.queryAllByText(/乾/).length).toBe(0);
    expect(container.textContent).toContain("未取数");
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
      />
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
    expect(container.textContent).toContain("择日动星：未取数");
    expect(container.textContent).toContain("神煞：未取数");
  });

  it("16. 拣星盘：无实测宿表时宿界取真实距星表（非 360/28 等分）", () => {
    const ring = pickStellarRing({});
    expect(ring.length).toBe(28);
    expect(ring.find((s) => s.name === "娄")?.ra).toBe(16);
    expect(ring.find((s) => s.name === "胃")?.ra).toBe(29);
    const widths = ring.map((s, i) => (((ring[(i + 1) % 28].ra - s.ra) % 360) + 360) % 360);
    expect(new Set(widths.map((w) => w.toFixed(2))).size).toBeGreaterThan(3); // 真宿宽不等分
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
        bazi: {
          year: { ganzi: "庚辰" }, month: { ganzi: "戊子" },
          day: { ganzi: "丙午" }, time: { ganzi: "戊子" },
        },
      },
      chart: { mingDuMansion: "胃土", mingDuDegree: 7, lifeMaster: "火星" },
    };
    const { container } = render(<QiZhengClassicWheel rootValue={richRoot} />);
    const text = container.textContent || "";
    expect(text).toContain("庚辰,戊子,丙午,戊子时");
    expect(text).toContain("2000-01-01");
    expect(text).toContain("未取数");
  });

  it("19. 果老原盘神煞：无真实分宫神煞时不渲染固定神煞表", () => {
    const { container } = render(<QiZhengClassicWheel rootValue={{ chart: {} }} />);
    const text = container.textContent || "";
    for (const fake of ["岁驾", "将星", "攀鞍", "地雌", "五鬼", "官符"]) {
      expect(text, fake).not.toContain(fake);
    }
  });
});
