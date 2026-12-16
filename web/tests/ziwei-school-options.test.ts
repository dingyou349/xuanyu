import { describe, it, expect } from "vitest";
import { calculateZiweiFull } from "../src/platform/ziwei/ziweiCalculation";
import { ZiWeiOptionError, readZiWeiEngineOptions } from "../src/platform/ziwei/ziweiOptions";

const BASE = {
  date: "2000-01-01",
  time: "12:00:00",
  gender: "male",
  zone: "+08:00",
} as const;

const ALL_STAR_GROUPS = [
  "starsMain",
  "starsAssist",
  "starsEvil",
  "starsOthersGood",
  "starsOthersBad",
  "starsSmall",
] as const;

function starBranch(chart: any, name: string): string | null {
  for (const house of chart.houses) {
    for (const group of ALL_STAR_GROUPS) {
      if ((house[group] || []).some((star: any) => star?.name === name)) {
        return house.branch;
      }
    }
  }
  return null;
}

function starNames(chart: any): string[] {
  const names: string[] = [];
  for (const house of chart.houses) {
    for (const group of ALL_STAR_GROUPS) {
      for (const star of house[group] || []) names.push(star?.name);
    }
  }
  return names;
}

describe("紫微传本参数：lateZi 晚子时换日/双盘", () => {
  const lateBase = { ...BASE, date: "2000-01-01", time: "23:30:00" };

  it("子正换日（默认口径）不因 23 点进位，子初换日进位到次日", () => {
    const ziZheng = calculateZiweiFull({ ...lateBase, options: { lateZi: "zi_zheng" } });
    const ziChu = calculateZiweiFull({ ...lateBase, options: { lateZi: "zi_chu" } });

    expect(ziZheng.chart.nongli.dayInt).toBe(25); // 1999 己卯年 冬月廿五
    expect(ziChu.chart.nongli.dayInt).toBe(26); // 子初换日 → 廿六
    expect(ziChu.chart.nongli.lateZiAdvancedDay).toBe(true);
    expect(ziZheng.chart.fourPillars.day).not.toBe(ziChu.chart.fourPillars.day);
    // 命宫由生月/生时决定（两档同月同子时），紫微与十四正曜由农历日决定 → 换日必须移星。
    expect(ziZheng.chart.lifeHouseIndex).toBe(ziChu.chart.lifeHouseIndex);
    expect(ziZheng.chart.ziweiIndex).not.toBe(ziChu.chart.ziweiIndex);
    expect(starBranch(ziZheng.chart, "紫微")).not.toBe(starBranch(ziChu.chart, "紫微"));
  });

  it("非晚子时（23 点以外）两档完全同盘", () => {
    const a = calculateZiweiFull({ ...BASE, time: "22:30:00", options: { lateZi: "zi_zheng" } });
    const b = calculateZiweiFull({ ...BASE, time: "22:30:00", options: { lateZi: "zi_chu" } });
    expect(a.chart.nongli.dayInt).toBe(b.chart.nongli.dayInt);
    expect(a.chart.ziweiIndex).toBe(b.chart.ziweiIndex);
    expect(a.chart.lifeHouseIndex).toBe(b.chart.lifeHouseIndex);
    expect(a.chart.lateZiAdvancedDay).toBe(false);
    expect(b.chart.lateZiAdvancedDay).toBe(false);
  });

  it("dual 双盘：当日盘（子正）+ 次日盘（子初），两盘不同才挂 dualAlt", () => {
    const dual = calculateZiweiFull({ ...lateBase, options: { lateZi: "dual" } });
    expect(dual.chart.lateZi).toBe("dual");
    expect(dual.chart.dualAvailable).toBe(true);
    expect(dual.chart.dualAlt).toBeTruthy();
    expect(dual.chart.dualAlt!.ziweiIndex).toBe(
      calculateZiweiFull({ ...lateBase, options: { lateZi: "zi_chu" } }).chart.ziweiIndex,
    );
    expect(dual.chart.ziweiIndex).toBe(
      calculateZiweiFull({ ...lateBase, options: { lateZi: "zi_zheng" } }).chart.ziweiIndex,
    );
    expect(dual.chart.dualLabels).toEqual(["当日盘", "次日盘"]);
    expect(dual.dualAlt).toBe(dual.chart.dualAlt);
  });

  it("dual 在非 23 点时不伪造双盘", () => {
    const dual = calculateZiweiFull({ ...BASE, time: "12:00:00", options: { lateZi: "dual" } });
    expect(dual.chart.dualAvailable).toBe(false);
    expect(dual.chart.dualAlt).toBeUndefined();
  });
});

describe("紫微传本参数：leapMonth 闰月归月", () => {
  it("闰二月初四：mid_split 随本月，next_month 整月归下月，安命宫/月系星真实改变", () => {
    const base = { ...BASE, date: "2023-03-25", time: "12:00:00" };
    const mid = calculateZiweiFull({ ...base, options: { leapMonth: "mid_split" } });
    const next = calculateZiweiFull({ ...base, options: { leapMonth: "next_month" } });
    const prev = calculateZiweiFull({ ...base, options: { leapMonth: "prev_month" } });

    expect(mid.chart.nongli.leap).toBe(true);
    expect(mid.chart.nongli.dayInt).toBe(4);
    expect(next.chart.lifeHouseIndex).not.toBe(mid.chart.lifeHouseIndex);
    expect(next.chart.wuxingJu).not.toBe(mid.chart.wuxingJu);
    // 左辅右弼为生月系：不同归月档落宫必须不同
    const anchors = ["左辅", "右弼"].map((name) => starBranch(mid.chart, name));
    expect(anchors[0]).not.toBe(starBranch(next.chart, "左辅"));
    expect(anchors[1]).not.toBe(starBranch(next.chart, "右弼"));
    // prev=整月归上月，与 mid_split 的前半月同口径
    expect(prev.chart.lifeHouseIndex).toBe(mid.chart.lifeHouseIndex);
  });

  it("闰月十六日后：mid_split 与 next_month 同归下月", () => {
    const base = { ...BASE, date: "2023-04-06", time: "12:00:00" }; // 闰二月十六
    const mid = calculateZiweiFull({ ...base, options: { leapMonth: "mid_split" } });
    const next = calculateZiweiFull({ ...base, options: { leapMonth: "next_month" } });
    expect(mid.chart.nongli.dayInt).toBe(16);
    expect(mid.chart.lifeHouseIndex).toBe(next.chart.lifeHouseIndex);
  });
});

describe("紫微传本参数：yearBoundary 定年界线", () => {
  it("2024-02-05（立春后、春节前）：正月初一=癸卯，立春=甲辰", () => {
    const base = { ...BASE, date: "2024-02-05", time: "12:00:00" };
    const lunar = calculateZiweiFull({ ...base, options: { yearBoundary: "lunar_1_1" } });
    const lichun = calculateZiweiFull({ ...base, options: { yearBoundary: "lichun" } });

    expect(`${lunar.chart.yearGan}${lunar.chart.yearZi}`).toBe("癸卯");
    expect(`${lichun.chart.yearGan}${lichun.chart.yearZi}`).toBe("甲辰");
    expect(lunar.chart.fourPillars.year).toBe("癸卯");
    expect(lichun.chart.fourPillars.year).toBe("甲辰");
    // 农历显示仍按农历年，不随年界被改写
    expect(lunar.chart.nongli.year).toBe("癸卯");
    expect(lichun.chart.nongli.year).toBe("癸卯");

    // 五虎遁宫干、生年四化、年支系星随年柱改变
    expect(lunar.chart.houses[2].ganzi).not.toBe(lichun.chart.houses[2].ganzi);
    const lunarStars = starNames(lunar.chart);
    const lichunStars = starNames(lichun.chart);
    expect(lunarStars.join("|")).not.toBe(lichunStars.join("|"));
  });

  it("春节后两档同盘（年柱一致时零差异）", () => {
    const base = { ...BASE, date: "2024-03-01", time: "12:00:00" };
    const lunar = calculateZiweiFull({ ...base, options: { yearBoundary: "lunar_1_1" } });
    const lichun = calculateZiweiFull({ ...base, options: { yearBoundary: "lichun" } });
    expect(lunar.chart.yearGan).toBe(lichun.chart.yearGan);
    expect(lunar.chart.yearZi).toBe(lichun.chart.yearZi);
    expect(lunar.chart.lifeHouseIndex).toBe(lichun.chart.lifeHouseIndex);
  });
});

describe("紫微传本参数：tianmaBasis 天马起法", () => {
  it("月马档保留年马+天马；年支档跳过月马、只按年支置天马", () => {
    const base = { ...BASE, date: "2023-02-01", time: "12:00:00" }; // 癸卯年 正月十一
    const month = calculateZiweiFull({ ...base, options: { tianmaBasis: "month" } });
    const year = calculateZiweiFull({ ...base, options: { tianmaBasis: "year" } });

    expect(starBranch(month.chart, "年马")).not.toBeNull();
    expect(starBranch(year.chart, "年马")).toBeNull();

    const monthHorse = starBranch(month.chart, "天马");
    const yearHorse = starBranch(year.chart, "天马");
    expect(monthHorse).not.toBeNull();
    expect(yearHorse).not.toBeNull();
    // 年支三合马与月马档「年马」同位
    expect(yearHorse).toBe(starBranch(month.chart, "年马"));
    // 本盘月份马与年支马确实不同位
    expect(monthHorse).not.toBe(yearHorse);
  });
});

describe("紫微传本参数：timeAlg 真太阳时", () => {
  const base = {
    ...BASE,
    date: "1985-06-15",
    time: "12:30:00",
    zone: "+08:00",
    lon: 135,
  };

  it("有经度时按经度+均时差校正，且真实改变时支", () => {
    const clock = calculateZiweiFull({ ...base, options: { timeAlg: 1 } });
    const solar = calculateZiweiFull({ ...base, options: { timeAlg: 0 } });

    expect(clock.chart.timeAlgApplied).toBe(false);
    expect(solar.chart.timeAlgApplied).toBe(true);
    expect(solar.chart.nongli.birth).not.toBe(clock.chart.nongli.birth);
    expect(solar.chart.timeZi).not.toBe(clock.chart.timeZi);
    expect(solar.chart.lifeHouseIndex).not.toBe(clock.chart.lifeHouseIndex);
  });

  it("缺经度时真太阳时不静默假装生效：回退钟表时间并记录原因", () => {
    const result = calculateZiweiFull({
      ...BASE,
      options: { timeAlg: 0 },
    });
    expect(result.chart.timeAlgApplied).toBe(false);
    expect(result.chart.timeAlgFallbackReason).toBe("missing_longitude");
    expect(result.chart.nongli.timeAlgApplied).toBe(false);
    expect(result.chart.nongli.birth).toBe("2000-01-01 12:00:00");
  });
});

describe("紫微传本参数：chartType 纯显示层", () => {
  it("四化盘/三合盘不改变任何安星结果", () => {
    const sihua = calculateZiweiFull({ ...BASE, options: { chartType: 1 } });
    const sanhe = calculateZiweiFull({ ...BASE, options: { chartType: 0 } });
    expect(sanhe.chart.houses).toEqual(sihua.chart.houses);
    expect(sanhe.chart.lifeHouseIndex).toBe(sihua.chart.lifeHouseIndex);
    expect(sihua.chart.displayMode).toBe("sihua");
    expect(sanhe.chart.displayMode).toBe("sanhe");
  });
});

describe("紫微传本参数：非法值 fail-closed", () => {
  const invalidCases: Array<[string, unknown]> = [
    ["timeAlg", 9],
    ["lateZi", "bogus"],
    ["leapMonth", "bogus"],
    ["yearBoundary", "bogus"],
    ["tianmaBasis", "bogus"],
    ["chartType", 7],
  ];

  for (const [key, value] of invalidCases) {
    it(`${key}=${JSON.stringify(value)} 抛 ZiWeiOptionError`, () => {
      expect(() => calculateZiweiFull({ ...BASE, options: { [key]: value } })).toThrow(
        ZiWeiOptionError,
      );
      expect(() => readZiWeiEngineOptions({ options: { [key]: value } })).toThrow(
        ZiWeiOptionError,
      );
    });
  }

  it("平铺与嵌套两种落点都能读取，嵌套优先", () => {
    expect(readZiWeiEngineOptions({ lateZi: "zi_chu" }).lateZi).toBe("zi_chu");
    expect(readZiWeiEngineOptions({ options: { lateZi: "zi_chu" } }).lateZi).toBe("zi_chu");
    expect(
      readZiWeiEngineOptions({ lateZi: "zi_chu", options: { lateZi: "dual" } }).lateZi,
    ).toBe("dual");
  });

  it("原版别名可归一，未知值仍 fail-closed", () => {
    expect(readZiWeiEngineOptions({ options: { leapMonth: "next_month" } }).leapMonth).toBe("next");
    expect(readZiWeiEngineOptions({ options: { leapMonth: "prev_month" } }).leapMonth).toBe("prev");
    expect(readZiWeiEngineOptions({ options: { lateZi: "global" } }).lateZi).toBe("zi_zheng");
    expect(() => readZiWeiEngineOptions({ options: { leapMonth: "split_days" } })).toThrow(
      ZiWeiOptionError,
    );
  });
});
