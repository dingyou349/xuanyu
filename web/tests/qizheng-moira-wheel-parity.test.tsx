import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as bridge from "../src/platform/tauriBridge";
import { guolaoFullFixture } from "./fixtures/qizheng-full-v3132-fixture";

import { QiZhengMoiraWheel } from "../src/renderers/qizheng/QiZhengMoiraWheel";
import { QiZhengStudio } from "../src/renderers/qizheng/QiZhengStudio";

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.removeItem("xuanyu:qizheng-view-mode");
  localStorage.removeItem("xuanyu:qizheng-pin-settings");
  localStorage.removeItem("xuanyu.studio.qizheng.viewMode");
  localStorage.removeItem("xuanyu.studio.qizheng.pinnedSidebar");
});

/**
 * 七政 Moira 圆盘（星阙原版 full 布局）回归：
 * - 默认 chartStyle=moira 且默认不是「相位六圆」布局；
 * - 大限环只消费契约 qizheng.dasha.periods（12 宫界年份 + 逐岁真实年龄）；
 * - 神煞环只消费 qizheng.shensha.branchMap/items（吉/凶/中着色）；
 * - 28 宿环只消费 qizheng.mansions[].boundaries；
 * - 缺段显式「未取数」，绝不回退固定神煞/假年份/假宿界。
 */

const MANSION_BOUNDARIES = [
  { name: "角木", position: "01辰金36'16" },
  { name: "亢金", position: "25辰金39'23" },
  { name: "氐土", position: "01卯火05'33" },
  { name: "房日", position: "10卯火52'39" },
  { name: "心月", position: "13卯火03'07" },
  { name: "尾火", position: "17卯火24'03" },
  { name: "箕水", position: "25卯火00'41" },
  { name: "斗木", position: "03寅木20'33" },
  { name: "牛金", position: "25寅木33'30" },
  { name: "女土", position: "03丑土42'31" },
  { name: "虚日", position: "15丑土56'01" },
  { name: "危月", position: "26丑土07'17" },
  { name: "室火", position: "22子土39'25" },
  { name: "壁水", position: "15亥木00'10" },
  { name: "奎木", position: "01戌火45'44" },
  { name: "娄金", position: "17戌火07'29" },
  { name: "胃土", position: "03酉金53'03" },
  { name: "昴日", position: "20酉金38'36" },
  { name: "毕月", position: "28酉金19'18" },
  { name: "觜火", position: "11申水58'19" },
  { name: "参水", position: "12申水49'30" },
  { name: "井木", position: "21申水21'23" },
  { name: "鬼金", position: "21未月16'35" },
  { name: "柳土", position: "25未月34'29" },
  { name: "星日", position: "09午日19'46" },
  { name: "张月", position: "15午日49'46" },
  { name: "翼火", position: "03巳水56'11" },
  { name: "轸水", position: "19巳水36'54" },
];

const PLANETS = [
  { id: "Sun", label: "日", fullName: "太阳", name: "太阳", longitude: 280.4744, retrograde: false, status: "顺行" },
  { id: "Moon", label: "月", fullName: "太阴", name: "太阴", longitude: 328.7886, retrograde: false, status: "顺行" },
  { id: "Mercury", label: "水", fullName: "水星", name: "水星", longitude: 295.76, retrograde: true, status: "逆行" },
  { id: "Venus", label: "金", fullName: "金星", name: "金星", longitude: 306.2631, retrograde: true, status: "逆行" },
  { id: "Mars", label: "火", fullName: "火星", name: "火星", longitude: 249.7655, retrograde: false, status: "顺行" },
  { id: "Jupiter", label: "木", fullName: "木星", name: "木星", longitude: 95.1937, retrograde: true, status: "逆行" },
  { id: "Saturn", label: "土", fullName: "土星", name: "土星", longitude: 285.6181, retrograde: false, status: "顺行" },
  { id: "Rahu", label: "罗", fullName: "罗睺", name: "罗睺", longitude: 138.4526, retrograde: false, status: "顺行" },
  { id: "Ketu", label: "计", fullName: "计都", name: "计都", longitude: 318.4526, retrograde: false, status: "顺行" },
  { id: "DarkMoon", label: "孛", fullName: "月孛", name: "月孛", longitude: 216.4267, retrograde: false, status: "顺行" },
  { id: "PurpleClouds", label: "炁", fullName: "紫炁", name: "紫气", longitude: 228.4075, retrograde: false, status: "顺行" },
];

const HOUSES = [
  { index: 0, name: "命宫", branchName: "戌" },
  { index: 1, name: "财帛宫", branchName: "酉" },
  { index: 2, name: "兄弟宫", branchName: "申" },
  { index: 3, name: "田宅宫", branchName: "未" },
  { index: 4, name: "男女宫", branchName: "午" },
  { index: 5, name: "奴仆宫", branchName: "巳" },
  { index: 6, name: "夫妻宫", branchName: "辰" },
  { index: 7, name: "疾厄宫", branchName: "卯" },
  { index: 8, name: "迁移宫", branchName: "寅" },
  { index: 9, name: "官禄宫", branchName: "丑" },
  { index: 10, name: "福德宫", branchName: "子" },
  { index: 11, name: "相貌宫", branchName: "亥" },
];

const PERIODS = [
  { palace_index: 0, branch_name: "戌", palace_name: "命宫", lord: "火星", years: 7, start_age: 0, end_age: 6, start_year: 1990, end_year: 1996 },
  { palace_index: 1, branch_name: "酉", palace_name: "财帛宫", lord: "金星", years: 15, start_age: 7, end_age: 21, start_year: 1997, end_year: 2011 },
  { palace_index: 2, branch_name: "申", palace_name: "兄弟宫", lord: "水星", years: 20, start_age: 22, end_age: 41, start_year: 2012, end_year: 2031 },
  { palace_index: 3, branch_name: "未", palace_name: "田宅宫", lord: "太阴", years: 25, start_age: 42, end_age: 66, start_year: 2032, end_year: 2056 },
  { palace_index: 4, branch_name: "午", palace_name: "男女宫", lord: "太阳", years: 19, start_age: 67, end_age: 85, start_year: 2057, end_year: 2075 },
  { palace_index: 5, branch_name: "巳", palace_name: "奴仆宫", lord: "水星", years: 20, start_age: 86, end_age: 105, start_year: 2076, end_year: 2095 },
  { palace_index: 6, branch_name: "辰", palace_name: "夫妻宫", lord: "金星", years: 15, start_age: 106, end_age: 120, start_year: 2096, end_year: 2110 },
  { palace_index: 7, branch_name: "卯", palace_name: "疾厄宫", lord: "火星", years: 7, start_age: 121, end_age: 127, start_year: 2111, end_year: 2117 },
  { palace_index: 8, branch_name: "寅", palace_name: "迁移宫", lord: "木星", years: 12, start_age: 128, end_age: 139, start_year: 2118, end_year: 2129 },
  { palace_index: 9, branch_name: "丑", palace_name: "官禄宫", lord: "土星", years: 22, start_age: 140, end_age: 161, start_year: 2130, end_year: 2151 },
  { palace_index: 10, branch_name: "子", palace_name: "福德宫", lord: "土星", years: 22, start_age: 162, end_age: 183, start_year: 2152, end_year: 2173 },
  { palace_index: 11, branch_name: "亥", palace_name: "相貌宫", lord: "木星", years: 12, start_age: 184, end_age: 195, start_year: 2174, end_year: 2185 },
];

function contractResult(overrides: Record<string, any> = {}) {
  return {
    dateStr: "1990-01-01",
    qizheng: {
      chart: {
        liming: 346.19113593922225,
        ascendant: 15.236447869153542,
        mingGongBranchName: "戌",
      },
      bazi: { year_pillar: "庚午" },
      planets: PLANETS,
      houses: HOUSES,
      shensha: {
        items: [
          { name: "红鸾", branch: 9, category: "吉", branchName: "酉" },
          { name: "贯索", branch: 9, category: "凶", branchName: "酉" },
          { name: "五鬼", branch: 10, category: "凶", branchName: "戌" },
        ],
        branchMap: {
          酉: ["红鸾", "贯索"],
          戌: ["五鬼"],
          申: ["孤辰", "驿马"],
        },
      },
      dasha: {
        periods: PERIODS,
        currentIndex: 2,
        currentAge: 36,
        flowYearBranchName: "午",
        flowYearPalace: "男女宫",
      },
      transit: null,
      mansions: [{ label: "今制", boundaries: MANSION_BOUNDARIES }],
      ...overrides,
    },
  };
}

function renderWheel(result: any, display: Record<string, any> = {}, transitValue?: any) {
  return render(
    <QiZhengMoiraWheel
      rootValue={result}
      chart={result?.qizheng?.chart}
      params={{ date: "1990-01-01", time: "12:00:00" }}
      transitValue={transitValue}
      display={display}
    />,
  );
}

describe("七政 Moira 圆盘 · 星阙原版 full 环层", () => {
  it("完整果老盘按真实命度与出生日绘制百六大限，并可点击岁数", () => {
    const params = { date: "2006-10-04", time: "09:58:00", zone: "+08:00", limitChildBase: 9 };
    const chart = { displayCoord: "equatorial", objects: [{ id: "Asc", lon: 242.46, ra: 242.46 }] };
    const result = { guolaoSource: "full-astrology", params, chart, qizheng: { chart, dasha: { periods: [] } } };
    const onAgeClick = vi.fn();
    const { container, rerender } = render(<QiZhengMoiraWheel rootValue={result} chart={chart} params={params}
      transitParams={{ date: "2026-07-01", time: "12:00:00", zone: "+08:00" }} onAgeClick={onAgeClick} />);

    const ring = container.querySelector(".moira-limit-layer") as HTMLElement;
    // 星阙 2006-10-04、命度 242.46°、九年起：第二宫界为 2016 年。
    expect(ring.textContent).toContain("2016");
    expect(ring.textContent).not.toContain("大限未取数");
    expect(ring.querySelector(".moira-current-age-arc")).toBeTruthy();
    const age = Array.from(container.querySelectorAll(".moira-degree-ticks text"))
      .find((node) => node.textContent === "10");
    expect(age).toBeTruthy();
    fireEvent.mouseEnter(age!.parentElement!, { clientX: 50, clientY: 50 });
    expect(screen.getByRole("tooltip")).toHaveTextContent("小限");
    expect(screen.getByRole("tooltip")).toHaveTextContent("飞限");
    fireEvent.click(age!.parentElement!);
    expect(onAgeClick).toHaveBeenCalledWith(2015);

    rerender(<QiZhengMoiraWheel rootValue={result} chart={chart} params={{ ...params, limitChildBase: 10 }}
      transitParams={{ date: "2026-07-01", time: "12:00:00", zone: "+08:00" }} onAgeClick={onAgeClick} />);
    // 定童限改为十年起后，第二宫界顺延一年。
    expect(container.querySelector(".moira-limit-layer")?.textContent).toContain("2017");
  });

  it("立春与冬至年界影响真实宫界年份和当前岁标记", () => {
    const params = { date: "2006-01-20", time: "12:00:00", zone: "+08:00", limitYearBoundary: "gregorian" };
    const chart = { displayCoord: "equatorial", objects: [{ id: "Asc", lon: 242.46, ra: 242.46 }] };
    const result = { guolaoSource: "full-astrology", params, chart };
    const transitParams = { date: "2026-01-20", time: "12:00:00", zone: "+08:00" };
    const { container, rerender } = render(<QiZhengMoiraWheel rootValue={result} chart={chart} params={params} transitParams={transitParams} />);
    const layer = () => container.querySelector(".moira-limit-layer") as HTMLElement;
    const gregorian = layer().textContent;
    const arc = layer().querySelector(".moira-current-age-arc")?.getAttribute("d");
    rerender(<QiZhengMoiraWheel rootValue={result} chart={chart} params={{ ...params, limitYearBoundary: "lichun" }} transitParams={transitParams} />);
    expect(layer().textContent).toContain("2005");
    expect(layer().textContent).not.toBe(gregorian);
    expect(layer().querySelector(".moira-current-age-arc")?.getAttribute("d")).not.toBe(arc);
    rerender(<QiZhengMoiraWheel rootValue={result} chart={chart} params={{ ...params, limitYearBoundary: "dongzhi" }} transitParams={transitParams} />);
    expect(layer().textContent).toContain("2006");
  });

  it("立春之前的流年按所选年界计算虚岁", () => {
    const params = { date: "2006-10-04", time: "09:58:00", zone: "+08:00", limitYearBoundary: "lichun" };
    const chart = { displayCoord: "equatorial", objects: [{ id: "Asc", lon: 242.46, ra: 242.46 }] };
    const result = { guolaoSource: "full-astrology", params, chart };
    const transitParams = { date: "2026-01-20", time: "12:00:00", zone: "+08:00" };
    const { container } = render(<QiZhengMoiraWheel rootValue={result} chart={chart} params={params} transitParams={transitParams} />);
    const arc = container.querySelector(".moira-current-age-arc");
    expect(arc).toBeTruthy();
    fireEvent.mouseEnter(arc!.parentElement!, { clientX: 50, clientY: 50 });
    expect(screen.getByRole("tooltip")).toHaveTextContent("流年 20 岁");
  });

  it("相位六圆仍显示百六岁数与宫界年份", () => {
    const params = { date: "2006-10-04", time: "09:58:00", zone: "+08:00" };
    const chart = { displayCoord: "equatorial", objects: [{ id: "Asc", lon: 242.46, ra: 242.46 }] };
    const result = { guolaoSource: "full-astrology", params, chart };
    const { container } = render(<QiZhengMoiraWheel rootValue={result} chart={chart} params={params}
      display={{ showAspects: true }} transitParams={{ date: "2026-01-20", time: "12:00:00", zone: "+08:00" }} />);
    expect(container.querySelector(".moira-limit-layer")?.textContent).toContain("2016");
    expect(container.querySelector(".moira-current-age-arc")).toBeNull();
  });

  it("西占宫位格取本命盘所选分宫制，可关闭且缺数据回到整宫数字", () => {
    const params = { date: "2006-10-04", time: "09:58:00", zone: "+08:00", hsys: "P" };
    const chart = { displayCoord: "ecliptic", objects: [{ id: "Asc", lon: 242.46, ra: 242.46 }] };
    const result = { guolaoSource: "full-astrology", params, chart };
    const p = [10, 35, 60, 85, 110, 135, 160, 185, 210, 235, 260, 320];
    const k = [40, 60, 80, 100, 140, 160, 190, 220, 250, 280, 310, 340];
    const moving = [90, 120, 150, 180, 210, 240, 270, 300, 330, 0, 30, 60];
    const electionData = { staticHousesBySystem: { P: p, K: k }, housesBySystem: { P: moving } };
    const { container, rerender } = render(<QiZhengMoiraWheel rootValue={result} chart={chart} params={params} electionData={electionData} />);
    const grid = () => container.querySelector(".moira-western-house-grid");
    const firstAngle = () => {
      const line = grid()?.children[0].querySelector("line");
      expect(line).toBeTruthy();
      return Math.atan2(Number(line!.getAttribute("y1")), Number(line!.getAttribute("x1"))) * 180 / Math.PI;
    };
    expect(grid()?.children.length).toBe(12);
    expect(firstAngle()).toBeCloseTo(20, 6);
    rerender(<QiZhengMoiraWheel rootValue={result} chart={chart} params={{ ...params, hsys: "K" }} electionData={electionData} />);
    expect(firstAngle()).toBeCloseTo(-10, 6);
    rerender(<QiZhengMoiraWheel rootValue={result} chart={chart} params={params} electionData={electionData} display={{ westernHouseGrid: false }} />);
    expect(grid()).toBeNull();
    expect(container.querySelector(".moira-static-twelve")?.textContent).toContain("1");
    rerender(<QiZhengMoiraWheel rootValue={result} chart={chart} params={params} />);
    expect(grid()).toBeNull();
  });

  it("公元前大限尚未核实时显示未取数", () => {
    const params = { date: "0300-10-04", time: "09:58:00", zone: "+08:00", ad: -1 };
    const chart = { displayCoord: "equatorial", objects: [{ id: "Asc", lon: 242.46, ra: 242.46 }] };
    const result = { guolaoSource: "full-astrology", params, chart };
    const { container } = render(<QiZhengMoiraWheel rootValue={result} chart={chart} params={params} />);
    expect(container.querySelector(".moira-limit-layer")?.textContent).toContain("大限暂无数据");
  });

  it("赤仪宫位格的四轴以真实赤经定位", () => {
    const params = { date: "2006-10-04", time: "09:58:00", zone: "+08:00", hsys: "P" };
    const chart = { displayCoord: "equatorial", objects: [
      { id: "Asc", lon: 10, ra: 20 }, { id: "IC", lon: 100, ra: 110 },
      { id: "Desc", lon: 190, ra: 200 }, { id: "MC", lon: 280, ra: 290 },
    ] };
    const cusps = Array.from({ length: 12 }, (_, index) => (10 + index * 30) % 360);
    const result = { guolaoSource: "full-astrology", params, chart };
    const { container } = render(<QiZhengMoiraWheel rootValue={result} chart={chart} params={params}
      electionData={{ staticHousesBySystem: { P: cusps } }} />);
    const line = container.querySelector(".moira-western-house-grid line");
    expect(line).toBeTruthy();
    const angle = Math.atan2(Number(line!.getAttribute("y1")), Number(line!.getAttribute("x1"))) * 180 / Math.PI;
    expect(angle).toBeCloseTo(10, 6);
  });

  it("契约真值进入 DOM：12 宫名、28 宿、神煞、大限逐岁与宫界年份", () => {
    const result = contractResult();
    const { container } = renderWheel(result);
    const wheel = container.querySelector(".xuanyu-guolao-moira-wheel") as HTMLElement;
    expect(wheel).toBeTruthy();

    // full 布局 10 个同心圆（相位六圆布局只有 6 个）
    expect(wheel.querySelectorAll("circle.moira-ring-major, circle.moira-ring-minor").length).toBe(10);
    expect(wheel.querySelector(".moira-limit-layer")).toBeTruthy();
    expect(wheel.querySelector(".moira-center")).toBeTruthy();
    expect(wheel.querySelector(".moira-aspect-layer")).toBeNull();

    // 十二人事宫：契约 branchName→宫名（去「宫」后缀），命宫保留两字
    expect(screen.getByText("命宫")).toBeTruthy();
    expect(screen.getAllByText("财帛").length).toBeGreaterThan(0);
    expect(screen.getAllByText("兄弟").length).toBeGreaterThan(0);
    expect(screen.getAllByText("相貌").length).toBeGreaterThan(0);

    // 28 宿环：契约今制宿界逐宿渲染
    expect(wheel.querySelectorAll(".moira-stellar-layer text").length).toBe(28);
    expect(wheel.querySelector(".moira-stellar-layer")?.textContent).toContain("角");
    expect(wheel.querySelector(".moira-stellar-layer")?.textContent).toContain("轸");

    // 神煞环：契约 branchMap 真值 + items 吉/凶着色
    const godLayer = wheel.querySelector(".moira-star-tables") as HTMLElement;
    expect(godLayer.textContent).toContain("红");
    expect(godLayer.textContent).toContain("鸾");
    expect(godLayer.textContent).toContain("贯");
    expect(godLayer.textContent).toContain("索");
    const good = Array.from(godLayer.querySelectorAll("text")).find((node) => node.textContent === "红");
    const bad = Array.from(godLayer.querySelectorAll("text")).find((node) => node.textContent === "贯");
    expect(good?.getAttribute("fill")).toContain("moira-god-good");
    expect(bad?.getAttribute("fill")).toContain("moira-god-bad");

    // 大限环：12 宫界年份来自 dasha.periods.start_year
    const limitLayer = wheel.querySelector(".moira-limit-layer") as HTMLElement;
    expect(limitLayer.textContent).toContain("1990");
    expect(limitLayer.textContent).toContain("1997");
    expect(limitLayer.textContent).toContain("2012");
    expect(limitLayer.textContent).toContain("2174");
    // 逐岁真实年龄：首岁 1、当前岁 36+1（契约 currentAge 为足岁）
    const currentAgeText = Array.from(limitLayer.querySelectorAll("text")).find(
      (node) => node.textContent === "37" && `${node.getAttribute("fill")}`.includes("moira-blue"),
    );
    expect(currentAgeText).toBeTruthy();
    // 28 宿界红线进入大限带
    expect(limitLayer.querySelectorAll("line").length).toBeGreaterThan(28);

    // 中心：真实命度宿/入宿度 + 命主/身主/度主 + 当前大限
    const center = wheel.querySelector(".moira-center") as HTMLElement;
    expect(center.textContent).toContain("壁水");
    expect(center.textContent).toContain("一度");
    expect(center.textContent).toContain("立命");
    expect(center.textContent).toContain("命 火");
    expect(center.textContent).toContain("身 暂无数据");
    expect(center.textContent).toContain("度 水");
    expect(center.textContent).toContain("限 兄弟");
  });

  it("流年神煞环：契约 transit 为空时用同参流年盘 guolaoGods.ziGods（原版同源）", () => {
    const result = contractResult({ transit: null });
    const transitValue = {
      chart: {
        objects: PLANETS,
        nongli: {
          bazi: {
            guolaoGods: {
              ziGods: {
                酉: { goodGods: ["红鸾"], badGods: ["贯索"] },
                戌: { badGods: ["五鬼"], taisuiGods: ["岁驾"] },
                子: { goodGods: ["天乙贵人/日贵"], taisuiGods: [""] },
              },
            },
          },
        },
      },
    };
    const { container } = renderWheel(result, {}, transitValue);
    const godLayer = container.querySelector(".moira-star-tables") as HTMLElement;
    expect(godLayer.textContent).not.toContain("流年神煞暂无数据");
    // 流年盘 ziGods 真实落环；名称照原版取「/」前段并归一（天乙贵人→天贵）
    expect(godLayer.textContent).toContain("岁");
    expect(godLayer.textContent).toContain("驾");
    expect(godLayer.textContent).toContain("天");
    expect(godLayer.textContent).toContain("贵");
    // 本命环仍只认契约 branchMap（不把流年神煞混进本命名单）
    const transitGodTexts = Array.from(godLayer.querySelectorAll("text")).map((n) => n.textContent);
    expect(transitGodTexts).toContain("岁");
    expect(transitGodTexts).toContain("驾");
  });

  it("缺契约段显式未取数，不画固定神煞/假年份/假宿界", () => {
    const result = contractResult({
      planets: [],
      houses: [],
      shensha: { items: [], branchMap: {} },
      dasha: { periods: [], currentIndex: -1, currentAge: null },
      mansions: [],
    });
    const { container } = renderWheel(result);
    const wheel = container.querySelector(".xuanyu-guolao-moira-wheel") as HTMLElement;
    const missing = Array.from(wheel.querySelectorAll(".moira-missing-label")).map((node) => node.textContent);
    expect(missing).toContain("宿度暂无数据");
    expect(missing).toContain("本命神煞暂无数据");
    expect(missing).toContain("流年神煞暂无数据");
    expect(missing).toContain("流年星曜暂无数据");
    expect(wheel.querySelector(".moira-limit-layer")?.textContent).toContain("大限暂无数据");
    expect(wheel.querySelector(".moira-limit-layer")?.textContent).not.toContain("1990");
    expect(wheel.querySelector(".moira-star-tables")?.textContent).not.toContain("红鸾");
    expect(wheel.querySelector(".moira-stellar-layer")?.textContent).toContain("宿度暂无数据");
  });

  it("Studio 未显式选样式时默认 Moira full 圆盘（不是相位六圆）", async () => {
    vi.spyOn(bridge, "calculateChartNative").mockResolvedValue({ result: guolaoFullFixture([
      { id: "Sun", lon: 20, ra: 20 }, { id: "Moon", lon: 60, ra: 60 },
    ]) } as any);
    const result = contractResult();
    const chart = {
      kind: "qizhengkin",
      params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", longitude: 120, latitude: 30 },
      result,
    };
    const { container } = render(<QiZhengStudio chart={chart} result={result} />);
    await waitFor(() => expect(container.querySelector(".xuanyu-guolao-moira-wheel")).toBeTruthy());
    const wheel = container.querySelector(".xuanyu-guolao-moira-wheel") as HTMLElement;
    expect(wheel).toBeTruthy();
    expect(wheel.querySelector(".moira-center")).toBeTruthy();
    expect(wheel.querySelector(".moira-limit-layer")).toBeTruthy();
    expect(wheel.querySelector(".moira-aspect-layer")).toBeNull();
    // 简明模式默认净盘（8 个结构圆，外层双神煞环默认收起）
    expect(wheel.querySelectorAll("circle.moira-ring-major, circle.moira-ring-minor").length).toBe(8);
    // 切换至专业研盘恢复全环 Moira 10 圆结构
    fireEvent.click(screen.getByRole("radio", { name: "专业研盘" }));
    expect(wheel.querySelectorAll("circle.moira-ring-major, circle.moira-ring-minor").length).toBe(10);
    // 默认完整盘只显示其宿表，不混用旧契约中的神煞。
    expect(wheel.querySelector(".moira-stellar-layer")?.textContent).toContain("胃");
    expect(wheel.querySelector(".moira-stellar-layer")?.textContent).not.toContain("角");
    expect(wheel.querySelector(".moira-star-tables")?.textContent).not.toContain("红鸾");
  });

  it("显式相位开关仍可切回六圆布局", () => {
    const result = contractResult();
    const { container } = renderWheel(result, { showAspects: true });
    const wheel = container.querySelector(".xuanyu-guolao-moira-wheel") as HTMLElement;
    expect(wheel.querySelector(".moira-aspect-layer")).toBeTruthy();
    expect(wheel.querySelectorAll("circle.moira-ring-major, circle.moira-ring-minor").length).toBe(6);
  });

  it("相位盘在大限环内侧保留本命神煞，并沿用本命筛选", () => {
    const result = contractResult();
    const props = { rootValue: result, chart: result.qizheng.chart, transitGods: { 酉: ["岁驾"] } };
    const display = { showAspects: true, transitRing: true };
    const { container, rerender } = render(<QiZhengMoiraWheel {...props} display={display} />);
    const gods = () => container.querySelector(".moira-star-tables");

    expect(gods()).toHaveTextContent("红鸾");
    expect(gods()).not.toHaveTextContent("岁驾");
    const [inner, outer] = Array.from(container.querySelectorAll(".moira-rings circle"))
      .slice(-3, -1).map(circle => Number(circle.getAttribute("r")));
    for (const glyph of gods()!.querySelectorAll("text")) {
      const radius = Math.hypot(Number(glyph.getAttribute("x")), Number(glyph.getAttribute("y")));
      expect(radius).toBeGreaterThan(inner);
      expect(radius).toBeLessThan(outer);
    }

    rerender(<QiZhengMoiraWheel {...props} display={{ ...display, hiddenGodsBirth: ["红鸾"] }} />);
    expect(gods()).not.toHaveTextContent("红鸾");
    expect(gods()).toHaveTextContent("贯索");
  });
});
