import { describe, expect, it } from "vitest";
import {
  qizhengLunarText,
  qizhengReportStar,
  qizhengSelfFields,
  qizhengSunTimes,
  qizhengTrueSolarText,
} from "../src/renderers/qizheng/qizhengLocalDerived";

// 原版七政 2026-10-25 07:47:08 / 119e19 / 26n04 / +08:00（辰时）
const params = {
  date: "2026-10-25",
  time: "07:47:08",
  zone: "+08:00",
  longitude: 119.31666666666666,
  latitude: 26.066666666666666,
  guolaoTrueSolarTime: "true",
};

describe("七政契约缺字段的本地补算（与原版同输入核对）", () => {
  it("真太阳时 = 原版 08:00:18", () => {
    expect(qizhengTrueSolarText(params)).toBe("2026-10-25 08:00:18");
  });

  it("农历 = 丙午年 九月十六 辰时", () => {
    expect(qizhengLunarText(params)).toBe("丙午年 九月十六 辰时");
  });

  it("日出/日落本地 NOAA 近似（与原版约差 1–2 分钟，盘面/报时星不受影响）", () => {
    const sun = qizhengSunTimes(params);
    expect(sun.sunrise.slice(0, 5)).toBe("06:10");
    expect(sun.sunset.slice(0, 5)).toBe("17:23");
  });

  it("报时星 = 原版金星", () => {
    expect(qizhengReportStar(params, qizhengSunTimes(params))).toBe("金星");
  });

  it("身宫/身度来自真实太阴黄经（太阴落宫）", () => {
    const chart = {
      planets: [{ name: "太阴", longitude: 15.58, mansionName: "壁", mansionDegree: 5.5 }],
      fixedStarSu28: [],
    };
    const self = qizhengSelfFields(chart, { ...params, guolaoBodyMode: "taiyin" });
    expect(self.shenGongBranchName).toBe("戌");
    expect(self.shenDuMansion).toBe("壁");
  });
});
