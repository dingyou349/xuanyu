import { describe, expect, it } from "vitest";
import {
  alignBaziChartIfRaw,
  alignJavaBaziAges,
  isJavaRawBaziAges,
} from "../src/platform/bazi/baziAgeAlign";
import { enrichBaziChart } from "../src/platform/bazi/baziChartEnrich";
import { getBaZiLuckList } from "../src/renderers/BaZiLuckFlowPanel";

/** Original BaZi.js alignJavaBaziAges + buildLuckItems/buildSmallYears semantics. */
const javaShape = () => ({
  bazi: {
    nongli: { clockTime: "1990-01-01 12:00:00" },
    fourColumns: {
      day: { stem: { cell: "丙" }, branch: { cell: "寅" } },
    },
    direction: [
      {
        age: 8,
        startYear: 1998,
        mainDirect: { ganzi: "乙亥", stem: { cell: "乙" }, branch: { cell: "亥" } },
        subDirect: Array.from({ length: 10 }, (_, i) => ({
          year: 1998 + i,
          ganzi: `${"甲乙丙丁戊己庚辛壬癸"[i]}${"亥子丑寅卯辰巳午未申"[i]}`,
          stem: { cell: "甲乙丙丁戊己庚辛壬癸"[i] },
          branch: { cell: "亥子丑寅卯辰巳午未申"[i] },
        })),
      },
    ],
    smallDirection: Array.from({ length: 8 }, (_, i) => ({
      year: 1990 + i,
      age: i,
      direct: { ganzi: "癸巳" },
      yearGanzi: { ganzi: "己巳" },
    })),
  },
});

describe("alignJavaBaziAges（原版取数入口岁数对齐）", () => {
  it("大运岁 = 起运年 − 出生年 + 1；小运岁 = Java 值 + 1", () => {
    const result = javaShape();
    alignJavaBaziAges(result);
    expect(result.bazi.direction.map((d) => d.age)).toEqual([9]);
    expect(result.bazi.smallDirection.map((d) => d.age)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("起运缺 startYear 时退回 age + 1；对齐后流盘 1-8 岁、首运 9 岁", () => {
    const result = javaShape();
    alignJavaBaziAges(result);
    const items = getBaZiLuckList(result.bazi, true);
    expect(items[0].type).toBe("small");
    expect(items[0].sub).toBe("1-8岁");
    expect(items[0].subYears).toHaveLength(8);
    expect(items[0].top).toBe("1990");
    expect(items[1].sub).toBe("9岁");
    expect(items[1].startYear).toBe(1998);
  });

  it("周岁档只改展示值，不改变虚岁数据", () => {
    const result = javaShape();
    alignJavaBaziAges(result);
    const items = getBaZiLuckList(result.bazi, true, "real");
    expect(items[0].sub).toBe("0-7岁");
    expect(items[1].sub).toBe("8岁");
    expect(result.bazi.direction[0].age).toBe(9);
  });

  it("enrichBaziChart 先对齐岁数再补齐派生段，并保留原始 chart 外壳", () => {
    const chart = { kind: "bazi", name: "t", result: javaShape(), params: {} };
    const out = enrichBaziChart(chart, {
      date: "1990-01-01",
      time: "12:00:00",
      zone: "+08:00",
      latitude: 30,
      longitude: 120,
      gender: "male",
    });
    expect(out.kind).toBe("bazi");
    expect(out.result.bazi.direction[0].age).toBe(9);
    expect(out.result.bazi.smallDirection[0].age).toBe(1);
    expect(out.result.bazi.localDerived).toBeTruthy();
  });

  it("原版工作台八字已包含虚岁与判读，直接消费完整结果", () => {
    const chart = {
      result: {
        local: true,
        bazi: { directTime: "1996-08-07 15:19:38", smallDirection: [{ age: 1 }] },
      },
    };
    expect(enrichBaziChart(chart, {})).toBe(chart);
    expect(chart.result.bazi.smallDirection[0].age).toBe(1);
  });

  it("旧档案还原：仅对 Java 0 基岁数对齐，已对齐/异常岁数不重复改", () => {
    const rawChart = { kind: "bazi", result: { bazi: javaShape().bazi } };
    expect(isJavaRawBaziAges(rawChart.result)).toBe(true);
    const restored = alignBaziChartIfRaw(rawChart);
    expect(restored.result.bazi.direction[0].age).toBe(9);
    expect(restored.result.bazi.smallDirection[0].age).toBe(1);
    // 已对齐的盘再打开不会二次 +1
    expect(isJavaRawBaziAges(restored.result)).toBe(false);
    expect(alignBaziChartIfRaw(restored)).toBe(restored);

    // 岁数与起运年不对应的历史夹具（1990 生、2010 起运、age=7）保持原样
    const odd = {
      result: {
        bazi: {
          nongli: { clockTime: "1990-09-02 12:00:00" },
          direction: [{ age: 7, startYear: 2010, mainDirect: { ganzi: "壬戌" } }],
        },
      },
    };
    expect(isJavaRawBaziAges(odd.result)).toBe(false);
    expect(alignBaziChartIfRaw(odd)).toBe(odd);
  });
});
