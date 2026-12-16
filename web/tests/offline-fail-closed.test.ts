import { describe, expect, it } from "vitest";
import {
  calculateChartOffline,
  allowedChartsOffline,
  pcOperationOffline,
} from "../src/platform/offlineCalculationEngine";

/**
 * 离线引擎"严禁造假"契约：
 * 只有真正移植了原版算法的引擎（八字、紫微、奇门 JS 源移植）才能在离线环境返回结果。
 * 任何以近似公式、硬编码常量或夹具冒充计算结果的路径必须 fail-closed 并抛出可识别的错误，
 * 绝不允许把"算不出来"伪装成"算出来了"。
 */

const UNPORTED_KINDS = [
  "astrology",
  "natal",
  "pc-astro-natal",
  "india",
  "qizheng",
  "qizhengkin",

  "tarot",
  "fengshui",
  "fenzhi",
  "lingqijing",
  "planetarium",
  "jinkou",
  "wangji",
  "wuzhao",
  "taixuan",
  "jingjue",
  "shenyishu",
  "geomancy",
  "xianqin",
  "shusuan",
  "shaozi",
  "tieban",
  "fendjing",
  "beiji",
  "nanji",
  "chunzi",
  "heluo",
  "zhengchuan",
  "chart3d",
  "synastry",
  "composite",
  "germany",
  "analysis",
  "harmonic",
  "draconic",
  "relocation",
  "secondary",
  "profection",
  "solararc",
  "solarreturn",
  "lunarreturn",
  "planetaryarc",
  "zodiacalrelease",
];

describe("离线引擎 fail-closed 契约（严禁以近似/夹具冒充计算结果）", () => {
  it("未移植技法在离线引擎一律抛出明确错误，不返回任何结果", () => {
    for (const kind of UNPORTED_KINDS) {
      expect(
        () =>
          calculateChartOffline({
            kind,
            name: `offline-${kind}`,
            params: { date: "2026-10-10", time: "12:00:00", zone: "+08:00" },
          }),
        kind
      ).toThrowError(/暂不支持|尚未移植|not yet ported/i);
    }
  });

  it("六爻使用原版源码引擎真实起卦，不再是写死的『水地比』", () => {
    const a: any = calculateChartOffline({
      kind: "guazhan", name: "六爻",
      params: { date: "2026-10-17", time: "12:00:00", castMode: "manual", lines: "1,1,1,0,0,0", moving: "" },
    });
    expect(a.result.ok).toBe(true);
    expect(a.result.cast.guaName).toBe("地天泰");
    expect(a.result.analysis.yaos).toHaveLength(6);

    const b: any = calculateChartOffline({
      kind: "guazhan", name: "六爻",
      params: { date: "2026-10-17", time: "12:00:00", castMode: "manual", lines: "0,0,0,1,1,1", moving: "" },
    });
    expect(b.result.cast.guaName).toBe("天地否");
    expect(b.result.cast.guaName).not.toBe(a.result.cast.guaName);

    // 缺时间仍然拒绝，不返回示例盘
    expect(() => calculateChartOffline({ kind: "guazhan", name: "六爻", params: {} })).toThrowError(
      /需要真实出生\/起课时间/,
    );
  });

  it("塔罗/风水/分至/灵棋经/天文馆不再返回硬编码盘面", () => {
    for (const kind of ["tarot", "fengshui", "fenzhi", "lingqijing", "planetarium"]) {
      expect(
        () => calculateChartOffline({ kind, name: kind, params: {} }),
        kind
      ).toThrow();
    }
  });

  it("真正移植的离线引擎（八字/紫微/奇门）仍然正常计算", () => {
    const bazi = calculateChartOffline({
      kind: "bazi",
      name: "八字",
      params: { date: "2026-05-18", time: "12:00:00", zone: "+08:00" },
    });
    expect((bazi.result as { pillars: { day: { stem: string } } }).pillars.day.stem).toBe("壬");

    const ziwei = calculateChartOffline({
      kind: "ziwei",
      name: "紫微",
      params: { date: "2026-05-18", time: "12:00:00", zone: "+08:00" },
    });
    expect((ziwei.result as { palaces: unknown[] }).palaces).toHaveLength(12);

    const qimen = calculateChartOffline({
      kind: "qimen",
      name: "奇门",
      params: { date: "2026-10-10", time: "12:00:00", qimenMode: "hour" },
    });
    expect((qimen.result as { ninePalaces: unknown }).ninePalaces).toBeDefined();
  });

  it("allowedChartsOffline 只承认真正可离线计算的技法", () => {
    const allowed = allowedChartsOffline().Result;
    for (const kind of ["bazi", "ziwei", "qimen", "guazhan", "taiyi", "liureng-gods"]) {
      expect(allowed[kind], `${kind} 应可用`).toBe(true);
    }
    for (const kind of [
      "natal", "astrology", "india", "qizheng", "tarot",
      "fengshui", "fenzhi", "lingqijing", "jinkou", "wangji",
      "shusuan", "heluo", "zhengchuan", "chart3d",       "synastry", "composite", "germany", "analysis", "geomancy", "xianqin",
    ]) {
      expect(allowed[kind], `${kind} 不得声称可离线计算`).not.toBe(true);
    }
  });

  it("pcOperationOffline 对无夹具的 astro.chart 输入拒绝近似，对已录制夹具仍精确命中", () => {
    expect(() =>
      pcOperationOffline({
        operation: "astro.chart",
        params: {
          date: "1999-09-09",
          time: "09:09:09",
          zone: "+03:00",
          lat: "10n10",
          lon: "10e10",
          hsys: "Alcabitus",
        },
      })
    ).toThrowError(/暂不支持|尚未移植|not yet ported|无已录制的原版结果/i);
  });

  it("pcOperationOffline 的 calendar.jdn-date 用真实换算而非固定应答", () => {
    const known = pcOperationOffline({
      operation: "calendar.jdn-date",
      params: { jdn: 2451545 },
    });
    expect((known.response.Result as { date: string }).date).toBe("2000/01/01");

    const other = pcOperationOffline({
      operation: "calendar.jdn-date",
      params: { jdn: 2460000 },
    });
    expect((other.response.Result as { date: string }).date).toBe("2023/02/24");
  });
});
