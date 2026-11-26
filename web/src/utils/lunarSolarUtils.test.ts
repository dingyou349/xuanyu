import { describe, it, expect } from "vitest";
import {
  solarToLunar,
  lunarToSolar,
  getLunarLeapMonth,
  getLunarMonthsInYear,
  computeTrueSolarTime,
} from "./lunarSolarUtils";

describe("lunarSolarUtils comprehensive tests", () => {
  it("converts 2000-02-05 (Spring Festival 2000) to Lunar 2000 正月初一", () => {
    const lunar = solarToLunar(2000, 2, 5);
    expect(lunar.lunarYear).toBe(2000);
    expect(lunar.lunarMonth).toBe(1);
    expect(lunar.lunarDay).toBe(1);
    expect(lunar.lunarMonthStr).toBe("正月");
    expect(lunar.lunarDayStr).toBe("初一");
    expect(lunar.shengXiao).toBe("龙");
  });

  it("converts Lunar 2000 正月初一 back to Solar 2000-02-05", () => {
    const solar = lunarToSolar(2000, 1, 1, false);
    expect(solar.solarDateStr).toBe("2000-02-05");
  });

  it("correctly identifies leap months (e.g. 2001 has leap month 4)", () => {
    const leapMonth = getLunarLeapMonth(2001);
    expect(leapMonth).toBe(4);
    const months = getLunarMonthsInYear(2001);
    expect(months.length).toBe(13);
    expect(months.some((m) => m.isLeap && m.label === "闰四月")).toBe(true);
  });

  it("converts 2001 闰四月 to solar and back", () => {
    // 2001 闰四月初一
    const solar = lunarToSolar(2001, 4, 1, true);
    expect(solar.solarDateStr).toBe("2001-05-23");
    const lunarBack = solarToLunar(solar.solarYear, solar.solarMonth, solar.solarDay);
    expect(lunarBack.lunarYear).toBe(2001);
    expect(lunarBack.lunarMonth).toBe(4);
    expect(lunarBack.isLeap).toBe(true);
    expect(lunarBack.lunarMonthStr).toBe("闰四月");
  });

  it("converts Mid-Autumn Festival (农历八月十五) accurately", () => {
    // 2026年 中秋节: 农历 2026 八月十五 -> 公历 2026-09-25
    const solar = lunarToSolar(2026, 8, 15, false);
    expect(solar.solarDateStr).toBe("2026-09-25");
    const lunar = solarToLunar(2026, 9, 25);
    expect(lunar.lunarMonth).toBe(8);
    expect(lunar.lunarDay).toBe(15);
    expect(lunar.lunarDayStr).toBe("十五");
  });

  it("computes true solar time accurately for Beijing 116.4°", () => {
    const res = computeTrueSolarTime("2026-06-01", "12:00:00", 116.4);
    expect(res.lonOffsetMinutes).toBeCloseTo(-14.4, 1);
    expect(res.trueSolarTimeStr).toBeDefined();
    expect(res.formattedOffset).toMatch(/^-/);
  });
});
