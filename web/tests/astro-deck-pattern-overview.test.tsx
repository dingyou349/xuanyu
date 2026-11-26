import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { AstroInfoDeck } from "../src/renderers/AstroInfoDeck";

/**
 * 「信息」页签 格局速览 —— 回归护栏（原版 AstroInfo.js summary 分支 / B3 格局速览）。
 *
 * 旧实现只读 `result.mutualReceptions` / `result.configurations.*` 等**后端不产出**的键，
 * 故互容 / 接纳 / 三围 / 先验权力恒为占位。本测试用一份真实原生响应派生的最小盘
 * （objects / mutuals / receptions / surround.besiegement / aspects.normalAsp，取自
 * Horosa Windows 快照 HB.DESTINY.ASTROLOGY.INPUT.HSYS 的 Result）断言：
 *   · 龙脉 / 孤月独明 / 心性·智识 / 职业·主业 / 强吉木星 / 主宰循环 / 后天凶星 全部出现；
 *   · 三围 / 互容 / 接纳 有真实数据时不再是占位文案。
 */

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
  kind: "astrology",
  name: "格局速览回归案主",
  params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 39.9, longitude: 116.4, hsys: 1 },
  result: {
    params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 39.9, longitude: 116.4, hsys: 1 },
    isDiurnal: true,
    chart: {
      isDiurnal: true,
      zodiacal: "回归黄道 (Tropical)",
      hsys: 1,
      dayerStar: "Sun",
      houses: [{ id: "House1", sign: "Aries", lon: 11.8239 }],
      objects,
    },
    mutuals: {
      normal: [{ planetA: { id: "Venus", rulerShip: ["dayTrip", "term"] }, planetB: { id: "Saturn", rulerShip: ["ruler", "dayTrip"] } }],
      abnormal: [{ planetA: { id: "Mars", rulerShip: ["nightTrip", "term", "fall"] }, planetB: { id: "Jupiter", rulerShip: ["ruler", "nightTrip", "term"] } }],
    },
    receptions: {
      normal: [
        { beneficiary: "Jupiter", supplier: "Moon", beneficiaryDignity: ["exalt"], supplierRulerShip: ["ruler", "partTrip"] },
        { beneficiary: "Sun", supplier: "Saturn", beneficiaryDignity: [], supplierRulerShip: ["ruler"] },
        { beneficiary: "Neptune", supplier: "Saturn", beneficiaryDignity: [], supplierRulerShip: ["ruler"] },
      ],
      abnormal: [],
    },
    surround: {
      besiegement: [
        { target: "Jupiter", type: "SunMoon", kind: "围耀", nature: "贵", besiegers: [{ id: "Moon", aspect: 120 }, { id: "Sun", aspect: 180 }], targetRetro: true, severe: null, defense: [] },
      ],
    },
    aspects: {
      normalAsp: {
        Jupiter: {
          Applicative: [{ id: "Moon", asp: 120, orb: 6.405 }],
          Separative: [{ id: "Sun", asp: 180, orb: 5.281 }],
          Exact: [],
          None: [],
        },
      },
    },
  },
};

function bodyText(): string {
  return document.body.textContent || "";
}

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("信息页 · 格局速览（复用 buildPatternOverview + toOverviewRows）", () => {
  it("渲染原版全部速览行（龙脉/孤月独明/心性·智识/职业·主业/强吉木星/主宰循环/后天凶星）", () => {
    render(<AstroInfoDeck chartData={chartData} settings={undefined} />);
    const text = bodyText();
    for (const label of [
      "命主星 1R", "三围", "互容", "接纳", "先验权力",
      "龙脉", "孤月独明", "心性·智识", "职业·主业", "强吉木星", "主宰循环", "后天凶星",
    ]) {
      expect(text, `缺少速览行「${label}」`).toContain(label);
    }
    // 龙脉确实由真实联结算出（月—木 两星联结，非占位）。
    expect(text).toContain("两星联结");
    // 孤月独明：本盘昼生 → 否。
    expect(text).toContain("孤月独明");
  });

  it("三围/互容/接纳 有真实数据时不再是占位文案", () => {
    render(<AstroInfoDeck chartData={chartData} settings={undefined} />);
    const text = bodyText();
    // 三围：围耀 + 目标木星 glyph。
    expect(text).toContain("围耀");
    expect(text).not.toContain("本盘无已核验的围攻");
    // 互容：Venus/Saturn 有情·世俗纯粹 等真实判定。
    expect(text).not.toContain("无原生互容记录");
    expect(text).toContain("有情");
    // 接纳：真实条目（含「被…接纳」）。
    expect(text).not.toContain("无原生接纳记录");
    expect(text).toContain("接纳");
    // 先验权力：不再是无条件占位说明。
    expect(text).not.toContain("需格局识别的独立原生结果");
  });
});