import { describe, it, expect } from "vitest";
import { computeWuxingStrength } from "../src/renderers/baziWuxing";
import { computeGejuYongShen } from "../src/renderers/baziGejuYongShen";
import { getDayGanzi, julianDayIndex, getRelation } from "../src/renderers/BaZiLuckFlowPanel";
import { computeBazi } from "../src/platform/offlineCalculationEngine";

describe("PC BaZi Algorithm Parity Suite", () => {
  const sampleFourColumns = {
    year: {
      stem: { cell: "庚", element: "Metal", relative: "比" },
      branch: { cell: "午", element: "Fire", relative: "官" },
      stemInBranch: [
        { cell: "丁", element: "Fire", relative: "官" },
        { cell: "己", element: "Earth", relative: "印" },
      ],
    },
    month: {
      stem: { cell: "辛", element: "Metal", relative: "劫" },
      branch: { cell: "巳", element: "Fire", relative: "杀" },
      stemInBranch: [
        { cell: "丙", element: "Fire", relative: "杀" },
        { cell: "庚", element: "Metal", relative: "比" },
        { cell: "戊", element: "Earth", relative: "枭" },
      ],
    },
    day: {
      stem: { cell: "庚", element: "Metal", relative: "日元" },
      branch: { cell: "辰", element: "Earth", relative: "枭" },
      stemInBranch: [
        { cell: "戊", element: "Earth", relative: "枭" },
        { cell: "乙", element: "Wood", relative: "财" },
        { cell: "癸", element: "Water", relative: "伤" },
      ],
    },
    time: {
      stem: { cell: "壬", element: "Water", relative: "食" },
      branch: { cell: "午", element: "Fire", relative: "官" },
      stemInBranch: [
        { cell: "丁", element: "Fire", relative: "官" },
        { cell: "己", element: "Earth", relative: "印" },
      ],
    },
  };

  it("computes five elements strength accurately with total 100% distribution", () => {
    const res = computeWuxingStrength(sampleFourColumns);
    expect(res).not.toBeNull();
    expect(res!.scores).toHaveLength(5);

    const sumPct = res!.scores.reduce((acc, s) => acc + s.percent, 0);
    expect(Math.round(sumPct)).toBe(100);

    expect(res!.dayMaster).not.toBeNull();
    expect(res!.dayMaster!.element).toBe("金");
    expect(typeof res!.dayMaster!.verdict).toBe("string");
    expect(["身强", "身弱", "中和"]).toContain(res!.dayMaster!.verdict);
  });

  it("computes dimensions (得令 · 得地 · 得势) accurately", () => {
    const res = computeWuxingStrength(sampleFourColumns);
    expect(res!.dimensions).not.toBeNull();
    expect(typeof res!.dimensions!.summary).toBe("string");
    expect(res!.dimensions!.summary).toContain("得");
  });

  it("computes geju (定格) and multi-school yongshen table accurately", () => {
    const res = computeGejuYongShen(sampleFourColumns, computeWuxingStrength(sampleFourColumns));
    expect(res).not.toBeNull();
    expect(res!.geju).not.toBeNull();
    expect(res!.geju!.name).toBeDefined();

    expect(res!.chengBai).not.toBeNull();
    expect(["成格", "破格", "败中复成", "待复核"]).toContain(res!.chengBai!.verdict);

    expect(res!.schools.length).toBeGreaterThanOrEqual(2);
    const schoolNames = res!.schools.map((s) => s.school);
    expect(schoolNames).toContain("扶抑派");
    expect(schoolNames).toContain("格局派");
  });

  it("calculates exact julian day index and day ganzi cycle accurately", () => {
    // 2026-05-18 JDN parity anchor
    const gz = getDayGanzi(2026, 5, 18);
    expect(gz).toBe("壬辰");

    const jdn = julianDayIndex(2026, 5, 18);
    expect(Number.isInteger(jdn)).toBe(true);

    const rel = getRelation("甲", "丙");
    expect(rel).toBe("食");
  });

  it("1:1 对齐星阙端基准 (2003-11-28 16:30:25 浙江台州 癸未年小雪后 案例)", () => {
    const chart = computeBazi({
      date: "2003-11-28",
      time: "16:30:25",
      zone: "+08:00",
      lon: "121e15",
      lat: "28n40",
      gender: 1, // 乾造
      timeAlg: 0, // 真太阳时
    });

    // 1. 验证真太阳时与节气
    expect(chart.nongli.solarTime).toBe("2003-11-28 16:47:37");
    expect(chart.nongli.jiedelta).toBe("小雪后第6天");

    // 2. 验证四柱（月柱严格为农历十月癸亥，绝非错误的甲子）
    expect(chart.fourColumns.year.ganzi).toBe("癸未");
    expect(chart.fourColumns.month.ganzi).toBe("癸亥");
    expect(chart.fourColumns.day.ganzi).toBe("乙巳");
    expect(chart.fourColumns.time.ganzi).toBe("甲申");

    // 3. 验证五行力量 1:1 严密匹配星阙端 (木26.4%, 火13.2%, 土13.2%, 金13.2%, 水33.9%)
    const wx = chart.wuxingStat;
    expect(wx).toBeDefined();

    const scoreMap: Record<string, { percent: number; score: number }> = {};
    for (const item of wx.scores) {
      scoreMap[item.label] = { percent: item.percent, score: item.score };
    }

    expect(scoreMap["木"].score).toBe(320);
    expect(scoreMap["木"].percent).toBe(26.4);

    expect(scoreMap["火"].score).toBe(160);
    expect(scoreMap["火"].percent).toBe(13.2);

    expect(scoreMap["土"].score).toBe(160);
    expect(scoreMap["土"].percent).toBe(13.2);

    expect(scoreMap["金"].score).toBe(160);
    expect(scoreMap["金"].percent).toBe(13.2);

    expect(scoreMap["水"].score).toBe(410);
    expect(scoreMap["水"].percent).toBe(33.9);

    // 4. 验证同党与异党比例
    expect(wx.dayMaster.samePercent).toBe(60.3);
    expect(wx.dayMaster.verdict).toBe("身强");
  });
});
