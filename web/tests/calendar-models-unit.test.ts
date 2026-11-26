/** Capability suite; original regression sections are tracked in scripts/test-maintenance/suite-migrations.json. */
import { describe, expect, it } from "vitest";
import { buildMonthCalendar, monthFromDateParam } from "../src/platform/calendar/monthCalendar";
import { shiftAstroCivilTime } from "../src/renderers/astroSettings/astroCivilStep";
import DateTime from "../src/platform/mundane/nativeDateTime";
import cases from "./fixtures/civil-calendar-v312.json";
import { civilJulday, civilPartsFromJd, civilJdnOfYmd, civilYmdOfJdn } from "../src/platform/calendar/civilCalendar";

describe("calendar-month-local", () => {
/**
 * 月历生成必须来自真实历法库（lunar-javascript，仓库既有依赖），
 * 且与原版黄历链路口径一致（同库、同日课金标：2026-10-17=九月初八·甲子）。
 */
describe("本地月历生成（黄历入口的原生可算路径）", () => {
  it("2026-10 月结构：31 天、前月补位 30 天、首日星期 4（周四）", () => {
    const { days, prevDays } = buildMonthCalendar(2026, 10);
    expect(days.length).toBe(31);
    expect(prevDays.length).toBe(30); // 2026-09 为 30 天
    expect(days[0].dayOfWeek).toBe(4);
  });

  it("黄历金标：2026-10-17 = 农历九月初八 · 甲子日；2026-10-08 = 寒露", () => {
    const { days } = buildMonthCalendar(2026, 10);
    const d17 = days.find((d) => d.date === "2026-10-17");
    expect(d17?.day).toBe("初八");
    expect(d17?.dayGanZi).toBe("甲子");
    const d08 = days.find((d) => d.date === "2026-10-08");
    expect(d08?.jieqi).toBe("寒露");
    const d01 = days.find((d) => d.date === "2026-10-01");
    expect(d01?.day).toBe("廿一");
    expect(d01?.dayGanZi).toBe("戊申");
  });

  it("跨年边界：2027-01 的前月为 2026-12（31 天）", () => {
    const { prevDays, days } = buildMonthCalendar(2027, 1);
    expect(days.length).toBe(31);
    expect(prevDays.length).toBe(31);
    expect(prevDays[0].date.startsWith("2026-12")).toBe(true);
  });
});
});

describe("civil-calendar-v312", () => {
describe("上游v3.12前后端共享历法数据", () => {
  it.each(cases.julday)("JD与Swiss同一浮点路径 %j", (y, m, d, h, expected) => {
    expect(civilJulday(y, m, d, h)).toBe(expected);
  });
  it.each(cases.parts)("反算民用日期与上游Python同一结果 %j", (jd, expected) => {
    expect(civilPartsFromJd(jd as number)).toEqual(expected);
  });
  it("负儒略日至万年以后每997天往返，并覆盖改历与纪元逐日边界", () => {
    const check = (jdn: number) => {
      const p = civilYmdOfJdn(jdn);
      expect(civilJdnOfYmd(p.year, p.month, p.day)).toBe(jdn);
    };
    for (let j = -3026096; j <= 7857000; j += 997) check(j);
    for (const [a, b] of [[2299100, 2299220], [1721000, 1721800]]) {
      for (let j = a; j <= b; j++) check(j);
    }
  });
});

describe("v3.12 历史纪年与儒略/格里历边界", () => {
  it("日/分钟微调在改历时直接跨越缺失的十天", () => {
    expect(shiftAstroCivilTime("1582-10-04", "23:59:30", "1m", 1))
      .toEqual({ date: "1582-10-15", time: "00:00:30" });
    expect(shiftAstroCivilTime("1582-10-15", "00:00:00", "1d", -1))
      .toEqual({ date: "1582-10-04", time: "00:00:00" });
    expect(() => shiftAstroCivilTime("1582-10-10", "12:00:00", "1d", 1)).toThrow();
  });
  it("1500年用儒略闰日，公元前1年到公元1年没有零年", () => {
    expect(shiftAstroCivilTime("1500-02-28", "12:00:00", "1d", 1))
      .toEqual({ date: "1500-02-29", time: "12:00:00" });
    expect(shiftAstroCivilTime("-0001-12-31", "23:59:59", "1m", 1))
      .toEqual({ date: "0001-01-01", time: "00:00:59" });
    expect(shiftAstroCivilTime("0001-01-01", "00:00:00", "1d", -1))
      .toEqual({ date: "-0001-12-31", time: "00:00:00" });
    expect(shiftAstroCivilTime("-0005-02-28", "12:00:00", "1d", 1))
      .toEqual({ date: "-0005-02-29", time: "12:00:00" });
  });
  it("世俗盘按历史纪年换算JD，负号与ad一致", () => {
    const bce = new DateTime("-0300-07-05 08:30:00").setZone("+00:00").calcJdn();
    expect(bce.jd).toBe(1612033.8541666667);
    expect(bce.ad).toBe(-1);
    expect(bce.format("YYYY/MM/DD")).toBe("-0300/07/05");
  });
  it("世俗盘解析拒绝不存在的日期且不污染原时刻", () => {
    const dt = new DateTime("2000-01-01 12:00:00");
    for (const text of ["0000-01-01", "1582-10-10", "1900-02-29", "2000-01-01 24:00:00"]) {
      expect(dt.parse(text)).toBeNull();
      expect(dt.format("YYYY-MM-DD HH:mm:ss")).toBe("2000-01-01 12:00:00");
    }
    expect(dt.parse("1500-02-29 00:00:00")).toBe(dt);
  });
  it("月历列举真实日号，解析公元前日期和元年前月", () => {
    expect(buildMonthCalendar(1500, 2).days).toHaveLength(29);
    expect(buildMonthCalendar(1582, 10).days.map(row => row.date.slice(-2)))
      .toEqual(["01", "02", "03", "04", ...Array.from({ length: 17 }, (_, i) => String(i + 15))]);
    expect(monthFromDateParam("-0300/07/05")).toEqual({ year: -300, month: 7 });
    const { prevDays } = buildMonthCalendar(1, 1);
    expect(prevDays[0].date).toBe("-0001-12-01");
  });
});
});
