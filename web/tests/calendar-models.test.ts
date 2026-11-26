/** Capability suite; original regression sections are tracked in scripts/test-maintenance/suite-migrations.json. */
import { describe, expect, it, afterEach } from "vitest";
import { QIMEN_YEAR_GUA_RANGE, qimenGuaForName, qimenYearGuaFor, qimenYearGuaTableYearFor } from "../src/platform/calendar/qimenYearGua";
import { buildHuangliDay } from "../src/platform/calendar/huangliDay.js";
import { stepTimeInput } from "../src/hooks/useTimeStepper";

describe("calendar-qimen-year-gua", () => {
/**
 * 奇门年卦离线移植验收：
 *   · 年→卦名真值 = 原版 奇门年卦.xlsx 的 qimeng 工作表（QiMengHelper 实际读取页）；
 *   · 年界 = NongliHelper 的「公历 1/2 月 + 非正月 + 农历年干支 == 节气年干支 → 上一年」；
 *   · 释文 = 原版 /gua/desc（GuaHelper 的 name 索引；原版「离」缺条目是真实缺数）。
 */
describe("奇门年卦 · 年表与释文", () => {
  it("已知年份映射（qimeng 工作表逐行真值）", () => {
    const cases: Array<[number, string]> = [
      [1, "噬嗑"],
      [17, "离"],
      [1900, "需"],
      [1984, "震"],
      [1985, "井"],
      [2000, "丰"],
      [2023, "否"],
      [2024, "泰"],
      [2025, "萃"],
      [2026, "大畜"],
      [2027, "晋"],
      [2100, "剥"],
      [10230, "乾"],
    ];
    for (const [year, name] of cases) {
      const info = qimenYearGuaFor({ y: year, m: 6, d: 21, hour: 12 });
      expect(info, `${year} 应有年卦`).not.toBeNull();
      expect(info!.name).toBe(name);
      expect(info!.year).toBe(year);
    }
    expect(QIMEN_YEAR_GUA_RANGE).toEqual({ min: 1, max: 10230 });
  });

  it("年界：农历正月初一与立春谁先到谁换年", () => {
    // 2024：立春（2/4 16:27）早于春节（2/10）
    expect(qimenYearGuaFor({ y: 2024, m: 2, d: 3, hour: 12 })?.name).toBe("否");
    expect(qimenYearGuaFor({ y: 2024, m: 1, d: 15, hour: 12 })?.name).toBe("否");
    expect(qimenYearGuaFor({ y: 2024, m: 2, d: 4, hour: 0 })?.name).toBe("否");  // 交节前
    expect(qimenYearGuaFor({ y: 2024, m: 2, d: 4, hour: 17 })?.name).toBe("泰"); // 交节后
    expect(qimenYearGuaFor({ y: 2024, m: 2, d: 9, hour: 12 })?.name).toBe("泰"); // 立春后、春节前
    expect(qimenYearGuaFor({ y: 2024, m: 2, d: 10, hour: 12 })?.name).toBe("泰"); // 正月初一

    // 2025：春节（1/29）早于立春（2/3）
    expect(qimenYearGuaFor({ y: 2025, m: 1, d: 28, hour: 12 })?.name).toBe("泰");
    expect(qimenYearGuaFor({ y: 2025, m: 1, d: 29, hour: 12 })?.name).toBe("萃");
    expect(qimenYearGuaFor({ y: 2025, m: 2, d: 3, hour: 12 })?.name).toBe("萃");

    // 1985：立春（2/4）早于春节（2/20）
    expect(qimenYearGuaFor({ y: 1985, m: 2, d: 3, hour: 12 })?.name).toBe("震");
    expect(qimenYearGuaFor({ y: 1985, m: 2, d: 5, hour: 12 })?.name).toBe("井");
    expect(qimenYearGuaFor({ y: 1985, m: 2, d: 19, hour: 12 })?.name).toBe("井");
    expect(qimenYearGuaFor({ y: 1985, m: 2, d: 20, hour: 12 })?.name).toBe("井");

    // 归年结果本身（供 UI/快照核对）
    expect(qimenYearGuaTableYearFor({ y: 2024, m: 2, d: 3 })).toBe(2023);
    expect(qimenYearGuaTableYearFor({ y: 2024, m: 2, d: 4 }, 0)).toBe(2023);
    expect(qimenYearGuaTableYearFor({ y: 2024, m: 2, d: 4 }, 17)).toBe(2024);
    expect(qimenYearGuaTableYearFor({ y: 2025, m: 1, d: 29 })).toBe(2025);
  });

  it("年卦共用民用历的儒略闰日和历法改革边界", () => {
    expect(qimenYearGuaFor({ y: 1500, m: 2, d: 29, hour: 12 })).toMatchObject({ year: 1499, name: "旅" });
    expect(qimenYearGuaFor({ y: 1582, m: 10, d: 10, hour: 12 })).toBeNull();
  });

  it("超范围 / 无效日期 fail-closed（返回 null）", () => {
    expect(qimenYearGuaFor({ y: 10231, m: 6, d: 21 })).toBeNull();
    expect(qimenYearGuaFor({ y: 0, m: 6, d: 21 })).toBeNull();
    expect(qimenYearGuaFor({ y: -1, m: 6, d: 21 })).toBeNull();
    expect(qimenYearGuaFor({ y: 2024, m: 2, d: 30 })).toBeNull();
    expect(qimenYearGuaFor("2024-13-01")).toBeNull();
    expect(qimenYearGuaFor("")).toBeNull();
    expect(qimenYearGuaFor(null)).toBeNull();
    expect(qimenYearGuaFor(undefined)).toBeNull();
    expect(qimenYearGuaFor({ y: Number.NaN, m: 1, d: 1 })).toBeNull();
    expect(qimenYearGuaTableYearFor({ y: 10231, m: 6, d: 21 })).toBeNull();
  });

  it("释文来自原版 /gua/desc：desc/url/yao/卦辞齐全", () => {
    const tai = qimenYearGuaFor({ y: 2024, m: 6, d: 21 });
    expect(tai?.name).toBe("泰");
    expect(tai?.desc).toBe("地天泰 坤上乾下");
    expect(tai?.url).toBe("https://www.guoyi360.com/64gua11/");
    expect(tai?.yao).toEqual([1, 1, 1, 0, 0, 0]);
    expect(tai?.guaCi).toContain("小往大来");
    expect(tai?.guaname).toBe("坤乾");
    expect(tai?.abrname).toBe("地天");

    const entry = qimenGuaForName("泰");
    expect(entry?.desc).toBe("地天泰 坤上乾下");
    expect(qimenGuaForName("不存在的卦")).toBeNull();
  });

  it("原版「离」缺 /gua/desc 条目：只给卦名，不伪造释文", () => {
    const li = qimenYearGuaFor({ y: 17, m: 6, d: 21 });
    expect(li?.name).toBe("离");
    expect(li?.desc).toBeNull();
    expect(li?.url).toBeNull();
    expect(li?.yao).toBeNull();
    expect(li?.guaCi).toBeNull();
    expect(qimenGuaForName("离")).toBeNull();
    // 原版文件名 101101.json 的 name 是「离离」，不能被当成「离」的释文。
    expect(qimenGuaForName("离离")?.desc).toBe("离为火 离上离下");
  });

  it("入参兼容：字符串 / Date / buildHuangliDay 日对象", () => {
    expect(qimenYearGuaFor("2024-06-21")?.name).toBe("泰");
    expect(qimenYearGuaFor("2024-06-21 12:00")?.name).toBe("泰");
    expect(qimenYearGuaFor(new Date(2024, 5, 21, 12, 0, 0))?.name).toBe("泰");
    const day: any = buildHuangliDay(2024, 6, 21, 12);
    expect(qimenYearGuaFor(day)?.name).toBe("泰");
    expect(qimenYearGuaFor(day, 0)?.name).toBe("泰");
  });
});
});

describe("time-stepper-civil-v312", () => {
afterEach(() => { document.body.innerHTML = ""; });
describe("通用表单时间步进与v3.12民用历一致", () => {
  function step(date: string, time: string, unit: string, direction: 1 | -1) {
    document.body.innerHTML = '<form><input name="date"><input name="time"></form>';
    const form = document.querySelector("form")!;
    const dateInput = form.elements.namedItem("date") as HTMLInputElement;
    const timeInput = form.elements.namedItem("time") as HTMLInputElement;
    dateInput.value = date; timeInput.value = time;
    stepTimeInput(direction, unit);
    return [dateInput.value, timeInput.value];
  }
  it("通用日步进跨改历，低位年不重映射到1900", () => {
    expect(step("1582-10-04", "12:00:00", "1d", 1)).toEqual(["1582-10-15", "12:00:00"]);
    expect(step("0001-01-01", "00:00:00", "1m", -1)).toEqual(["-0001-12-31", "23:59:00"]);
  });
  it("保留4分钟步长，跨月夹取遵守儒略闰年", () => {
    expect(step("0099-12-31", "23:59:59", "4m", 1)).toEqual(["0100-01-01", "00:03:59"]);
    expect(step("1500-01-31", "12:00:00", "1M", 1)).toEqual(["1500-02-29", "12:00:00"]);
  });
});
});
