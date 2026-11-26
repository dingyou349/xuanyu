import React from "react";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { QiZhengMoiraPanel } from "../src/renderers/qizheng/QiZhengMoiraPanel";
import {
  evaluateQizhengMoiraPatterns,
  filterQizhengPatternDisplay,
  qizhengMoiraRuleCount,
} from "../src/platform/qizheng/qizhengMoiraRules";

/**
 * 七政四余 Moira「政余喜格 / 忌格」自动判定。
 *
 * 口径：
 * - 命中必须由真实星曜黄经/宿度/宫位/神煞求值得到；
 * - 缺字段的规则进 skipped 并写明原因，不得当成命中，也不得把规则库清单当命中；
 * - fixture 取自原生 `qizheng/natal` 契约形状（1985-08-26 02:55 +08:00, 香港），
 *   黄经/宿度均为真实契约字段（与 qizheng-moira-natal-native 同一组）。
 */
const PARAMS = {
  date: "1985-08-26",
  time: "02:55:00",
  zone: "+08:00",
  latitude: 22.3193,
  longitude: 114.1694,
  gender: "male",
};

const PLANETS = [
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

function natalChart(overrides: Record<string, any> = {}) {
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
    planets: PLANETS,
    houses: [],
    ...overrides,
  };
}

const HITS = (result: ReturnType<typeof evaluateQizhengMoiraPatterns>) =>
  result.hits.map((hit) => hit.name);
const SKIPPED = (result: ReturnType<typeof evaluateQizhengMoiraPatterns>) =>
  result.skipped.map((skip) => skip.name);

describe("Moira 政余格局：原版规则逐函数移植", () => {
  it("格局弹窗按参考档位过滤，当前档的有排序格局只用于补足六条", () => {
    const patterns = [
      ...Array.from({ length: 5 }, (_, index) => ({ name: `强格${index}`, moiraLevel: 3, moiraRank: 512 })),
      { name: '补位', moiraLevel: 2, moiraRank: 256 },
      { name: '同级', moiraLevel: 2, moiraRank: 256 },
      { name: '无排序', moiraLevel: 2, moiraRank: 65536 },
      { name: '低一级', moiraLevel: 1, moiraRank: 256 },
    ];
    expect(filterQizhengPatternDisplay(patterns, 3).map(hit => hit.name))
      .toEqual([...patterns.slice(0, 6).map(hit => hit.name), '无排序']);
    expect(filterQizhengPatternDisplay(patterns, 1)).toEqual([]);
    expect(filterQizhengPatternDisplay(patterns, 5)).toEqual(patterns);
  });

  it("真实盘命中/不命中：只输出求值为真的规则，规则库规模自报", () => {
    const result = evaluateQizhengMoiraPatterns({
      chart: natalChart().chart,
      planets: PLANETS,
      params: PARAMS,
      bazi: null,
    });
    expect(result.available).toBe(true);
    expect(result.lifeSignIndex).toBe(3); // 上升 109.81° → 巨蟹（未）
    expect(result.lifeZi).toBe("未");
    expect(result.totalRules).toBeGreaterThan(100);
    expect(qizhengMoiraRuleCount()).toBe(result.totalRules);

    const hits = HITS(result);
    // 原版 DSL 命中：金入垣（太白居垣）、日南月西（阴阳得地）、土躔氐（土星升殿）、罗躔壁（罗星失躔）、木打宝瓶
    expect(hits).toContain("太白居垣");
    expect(hits).toContain("阴阳得地");
    expect(hits).toContain("土星升殿");
    expect(hits).toContain("罗星失躔");
    expect(hits).toContain("木打宝瓶");
    // 原版近似提示命中：四余分居四宫
    expect(hits).toContain("四余独步");

    // 未命中的规则绝不列入命中
    expect(hits).not.toContain("金水相涵");
    expect(hits).not.toContain("日月并明");
    expect(hits).not.toContain("日月夹命");
    // 命中项都带吉凶与命中星曜
    const wb = result.hits.find((hit) => hit.name === "太白居垣");
    expect(wb?.level).toBe("good");
    expect(wb?.stars).toContain("金");
    const wood = result.hits.find((hit) => hit.name === "木打宝瓶");
    expect(wood?.level).toBe("bad");
  });

  it("缺字段 fail-closed：缺神煞/宿界表/命宫时进 skipped 并写明原因", () => {
    const result = evaluateQizhengMoiraPatterns({
      chart: natalChart().chart,
      planets: PLANETS,
      params: PARAMS,
    });
    expect(result.availability.hasGodData).toBe(false);
    expect(result.availability.hasFixedStarSu28).toBe(false);

    const skipped = result.skipped;
    // 神煞类规则：显式缺神煞，不当成“未命中”
    const godRule = skipped.find((skip) => skip.reasons.some((r) => r.includes("缺神煞数据")));
    expect(godRule).toBeTruthy();
    expect(SKIPPED(result)).toContain("命临卦气");
    // 宿界类规则：缺 fixedStarSu28
    const suRule = skipped.find((skip) => skip.reasons.some((r) => r.includes("宿界表")));
    expect(suRule).toBeTruthy();
    expect(SKIPPED(result)).toContain("命坐两歧");
    // 所有 skipped 都必须有原因
    expect(skipped.every((skip) => skip.reasons.length > 0)).toBe(true);
  });

  it("缺星曜宿度时升殿规则 fail-closed，不折成命中或未命中", () => {
    const noMansion = PLANETS.map(({ mansionName, mansion, ...rest }) => rest);
    const result = evaluateQizhengMoiraPatterns({
      chart: natalChart().chart,
      planets: noMansion,
      params: PARAMS,
    });
    expect(result.availability.hasMansions).toBe(false);
    expect(HITS(result)).not.toContain("土星升殿");
    const skip = result.skipped.find((item) => item.name === "土星升殿");
    expect(skip?.reasons.join("；")).toContain("缺土宿度");
  });

  it("缺命宫/上升时不计算莫氏宫位格局，显式跳过", () => {
    const chart = { ...natalChart().chart, ascendant: undefined, liming: undefined, mingGongBranchName: "" };
    const result = evaluateQizhengMoiraPatterns({ chart, planets: PLANETS, params: PARAMS });
    expect(result.availability.hasLifeSign).toBe(false);
    expect(result.lifeSignIndex).toBeNull();
    expect(HITS(result)).not.toContain("日月夹命");
    expect(result.skipped.some((skip) => skip.reasons.some((r) => r.includes("缺命宫")))).toBe(true);
  });

  it("契约神煞 branchMap 真实参与：命宫见卦气 → 命临卦气命中", () => {
    const chart = natalChart().chart;
    const result = evaluateQizhengMoiraPatterns({
      chart,
      planets: PLANETS,
      params: PARAMS,
      bazi: { month_pillar: "甲申", month_branch: 8 },
      shensha: { branchMap: { 未: ["卦气", "天贵"] } }, // 命宫在未（上升 109.81°）
    });
    expect(result.availability.hasGodData).toBe(true);
    expect(result.availability.hasBazi).toBe(true);
    expect(HITS(result)).toContain("命临卦气");
    expect(HITS(result)).toContain("命临吉曜");
    // 有神煞数据时，神煞类规则不再因“缺神煞”跳过
    expect(result.skipped.some((skip) => skip.reasons.some((r) => r.includes("缺神煞数据")))).toBe(false);
  });

  it("无星曜黄经时不产出任何命中（整体未取数）", () => {
    const result = evaluateQizhengMoiraPatterns({ chart: {}, planets: [], params: PARAMS });
    expect(result.available).toBe(false);
    expect(result.hits).toEqual([]);
    expect(result.unavailableReason).toContain("缺真实星曜黄经");
  });
});

describe("QiZhengMoiraPanel：格局页与星阙同款（只列本盘命中）", () => {
  function renderPanel() {
    return render(
      <QiZhengMoiraPanel
        rootValue={natalChart()}
        value={natalChart()}
        params={PARAMS}
      />,
    );
  }

  it("格局页只展示本盘命中列表，不再输出统计/跳过明细/条文参考", () => {
    renderPanel();
    fireEvent.click(screen.getByRole("tab", { name: "格局" }));
    expect(screen.getByText("政余格局")).toBeDefined();
    expect(screen.getByText("太白居垣")).toBeDefined();
    // 星阙端没有的工程口径/统计/参考区一律不出现
    expect(screen.queryByTestId("qizheng-pattern-summary")).toBeNull();
    expect(screen.queryByText(/缺字段跳过/)).toBeNull();
    expect(screen.queryByText(/条文参考/)).toBeNull();
    expect(screen.queryByText(/规则库/)).toBeNull();
    expect(screen.queryByText(/未接线（本盘格局自动判定尚未接入真实算法/)).toBeNull();
  });
});
