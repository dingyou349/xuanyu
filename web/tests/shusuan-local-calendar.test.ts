import { describe, expect, it } from "vitest";
import {
  deriveShuSuanLocalCalendar,
  isCompletePillarSet,
  isShuSuanGanzhi,
} from "../src/renderers/shusuan/shusuanLocalCalendar";

/**
 * 数算历法适配层：只读复用原版 offlineBazi（lunar-javascript）金标引擎。
 * 金标锚：图2案例 2003-11-28 16:30:25（原版界面四柱 癸未/癸亥/乙巳/甲申）。
 */
describe("数算本地历法推导（只读复用 offlineBazi 金标）", () => {
  it("从 chart.params date/time/zone 推出真实四柱与农历", () => {
    const out = deriveShuSuanLocalCalendar({
      date: "2003-11-28",
      time: "16:30:25",
      zone: "+08:00",
    });
    expect(out.complete).toBe(true);
    expect(out.error).toBe("");
    expect(out.pillars).toEqual({
      year: "癸未",
      month: "癸亥",
      day: "乙巳",
      hour: "甲申",
    });
    expect(out.lunar).toMatchObject({ month: 11, day: 5, leap: false });
  });

  it("缺日期或时刻时 fail-closed，不返回示例四柱", () => {
    for (const input of [
      {},
      { date: "2003-11-28" },
      { time: "16:30:25" },
      { date: "", time: "16:30:25" },
    ]) {
      const out = deriveShuSuanLocalCalendar(input);
      expect(out.complete).toBe(false);
      expect(out.pillars).toEqual({ year: "", month: "", day: "", hour: "" });
      expect(out.lunar).toBeNull();
      expect(out.error).toContain("缺少出生日期或时刻");
    }
  });

  it("非法日期不抛异常，返回空四柱与原因", () => {
    const out = deriveShuSuanLocalCalendar({ date: "not-a-date", time: "08:00:00" });
    expect(out.complete).toBe(false);
    expect(out.pillars).toEqual({ year: "", month: "", day: "", hour: "" });
    expect(out.error).not.toBe("");
  });

  it("干支校验与原版 normalizeGanzhiInput 同口径（两位、非空、合法）", () => {
    expect(isShuSuanGanzhi("甲子")).toBe(true);
    expect(isShuSuanGanzhi("癸亥")).toBe(true);
    for (const bad of ["", "甲", "甲子丑", "子甲", "甲子 ", "XX"]) {
      expect(isShuSuanGanzhi(bad)).toBe(false);
    }
  });

  it("四柱齐才算完整；任一柱缺失/非法即不完整", () => {
    expect(isCompletePillarSet({ year: "甲子", month: "乙丑", day: "丙寅", hour: "丁卯" })).toBe(true);
    expect(isCompletePillarSet({ year: "甲子", month: "乙丑", day: "丙寅", hour: "" })).toBe(false);
    expect(isCompletePillarSet({ year: "XX", month: "乙丑", day: "丙寅", hour: "丁卯" })).toBe(false);
    expect(isCompletePillarSet(null)).toBe(false);
  });
});
