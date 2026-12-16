import { describe, it, expect } from "vitest";
import { computeZiwei } from "../src/platform/offlineCalculationEngine";
import { calculateZiweiFull } from "../src/platform/ziwei/ziweiCalculation";

describe("紫微斗数 1:1 星阙端权威对齐测试 (Ziwei Xingque Parity)", () => {
  it("对齐星阙端官方权威用例 1950-03-12 10:30 男命 (庚寅年 正月廿四 癸巳时)", () => {
    const res = computeZiwei({
      date: "1950-03-12",
      time: "10:30:00",
      gender: "male",
      zone: "+08:00",
    });

    expect(res).toBeDefined();
    expect(res.kind).toBe("ziwei");

    const chart = res.chart;
    expect(chart.yearGan).toBe("庚");
    expect(chart.yearZi).toBe("寅");
    expect(chart.wuxingJu).toBe(2);
    expect(chart.wuxingJuText).toBe("水二局");

    // 命身宫检验: 寅起正月顺数生月，逆数生时(巳)安命宫 -> 酉 (index 9)
    // 顺数生时安身宫 -> 未 (index 7)
    expect(chart.lifeHouseIndex).toBe(9); // 酉
    expect(chart.bodyHouseIndex).toBe(7); // 未

    // 紫微星、天府星位置检验: 廿四日水二局 -> 紫微丑(1), 天府卯(3)
    expect(chart.ziweiIndex).toBe(1); // 丑

    // 12 宫地支排序与宫名检验 (index 0..11 对应 子..亥)
    expect(chart.houses).toHaveLength(12);
    expect(chart.houses[0].branch).toBe("子");
    expect(chart.houses[0].ganzi).toBe("戊子");
    expect(chart.houses[0].name).toBe("田宅宫");
    expect(chart.houses[0].phase).toBe("帝旺");
    const h0MainStars = chart.houses[0].starsMain.map((s: any) => s.name);
    expect(h0MainStars).toContain("天机");

    expect(chart.houses[1].branch).toBe("丑");
    expect(chart.houses[1].ganzi).toBe("己丑");
    expect(chart.houses[1].name).toBe("官禄宫");
    expect(chart.houses[1].phase).toBe("衰");
    const h1MainStars = chart.houses[1].starsMain.map((s: any) => s.name);
    expect(h1MainStars).toContain("紫微");
    expect(h1MainStars).toContain("破军");

    // 命宫 (酉, index 9)
    expect(chart.houses[9].isLife).toBe(true);
    expect(chart.houses[9].name).toBe("命宫");
    expect(chart.houses[9].ganzi).toBe("乙酉");
    expect(chart.houses[9].phase).toBe("沐浴");
    const h9MainStars = chart.houses[9].starsMain.map((s: any) => s.name);
    expect(h9MainStars).toContain("武曲");
    expect(h9MainStars).toContain("七杀");

    // 身宫 (未, index 7)
    expect(chart.houses[7].isBody).toBe(true);
    expect(chart.houses[7].name).toBe("夫妻宫");
    expect(chart.houses[7].ganzi).toBe("癸未");
    expect(chart.houses[7].phase).toBe("养");
    const h7MainStars = chart.houses[7].starsMain.map((s: any) => s.name);
    expect(h7MainStars).toContain("天相");

    // 命主身主检验 (庚寅年, 命宫酉; 默认按命宫支取命主=文曲, 切生年支=禄存)
    expect(chart.lifeMaster).toBe("文曲");
    expect(chart.bodyMaster).toBe("天梁");
    const yearBranchRes = computeZiwei({
      date: "1950-03-12",
      time: "10:30:00",
      gender: "male",
      zone: "+08:00",
      options: { lifeMasterBy: "year_branch" },
    });
    expect(yearBranchRes.chart.lifeMaster).toBe("禄存");

    // 四化星检验 (庚年: 太阳化禄、武曲化权、太阴化科、天同化忌)
    const findStar = (name: string) => {
      for (const h of chart.houses) {
        const s = h.starsMain.concat(h.starsAssist).find((x: any) => x.name === name);
        if (s) return s;
      }
      return null;
    };
    expect(findStar("太阳")?.sihua).toBe("禄");
    expect(findStar("武曲")?.sihua).toBe("权");
    expect(findStar("太阴")?.sihua).toBe("科");
    expect(findStar("天同")?.sihua).toBe("忌");

    // 庙旺亮度检验: 子位天机庙, 丑位紫微庙
    const tianji = chart.houses[0].starsMain.find((s: any) => s.name === "天机");
    expect(tianji?.starlight).toBe("庙");
    const ziwei = chart.houses[1].starsMain.find((s: any) => s.name === "紫微");
    expect(ziwei?.starlight).toBe("庙");
  });

  it("测试 2003-11-28 16:30:00 案例 (用户截图癸未年冬月初五甲申时案例)", () => {
    const res = calculateZiweiFull({
      date: "2003-11-28",
      time: "16:30:00",
      gender: "male",
    });

    const chart = res.chart;
    expect(chart.yearGan).toBe("癸");
    expect(chart.yearZi).toBe("未");
    expect(chart.wuxingJu).toBe(5);
    expect(chart.wuxingJuText).toBe("土五局");
    expect(chart.lifeHouseIndex).toBe(4); // 辰位
    expect(chart.bodyHouseIndex).toBe(8); // 申位

    // 命宫 (辰位) 必须含贪狼 (化忌)，绝非空宫
    const mingHouse = chart.houses[4];
    expect(mingHouse.isLife).toBe(true);
    expect(mingHouse.name).toBe("命宫");
    expect(mingHouse.ganzi).toBe("丙辰");
    const mingMainStars = mingHouse.starsMain.map((s: any) => s.name);
    expect(mingMainStars).toContain("贪狼");
    const tanlang = mingHouse.starsMain.find((s: any) => s.name === "贪狼");
    expect(tanlang?.sihua).toBe("忌");

    // 财帛宫 (子位) 破军 (化禄)
    const caibHouse = chart.houses[0];
    expect(caibHouse.name).toBe("财帛宫");
    expect(caibHouse.ganzi).toBe("甲子");
    const caibMainStars = caibHouse.starsMain.map((s: any) => s.name);
    expect(caibMainStars).toContain("破军");
    const pojun = caibHouse.starsMain.find((s: any) => s.name === "破军");
    expect(pojun?.sihua).toBe("禄");

    // 官禄宫 (申位) 七杀
    const guanHouse = chart.houses[8];
    expect(guanHouse.name).toBe("官禄宫");
    expect(guanHouse.ganzi).toBe("庚申");
    const guanMainStars = guanHouse.starsMain.map((s: any) => s.name);
    expect(guanMainStars).toContain("七杀");

    // 迁移宫 (戌位)
    const qianHouse = chart.houses[10];
    expect(qianHouse.name).toBe("迁移宫");
    expect(qianHouse.ganzi).toBe("壬戌");

    // 格局命中杀破狼格
    expect(chart.patterns.some((p: any) => p.name === "杀破狼格")).toBe(true);

    // 14 主星必须全部正确定位，全盘主星总数恒为 14
    const totalMainStars = chart.houses.reduce((acc: number, h: any) => acc + h.starsMain.length, 0);
    expect(totalMainStars).toBe(14);
  });
});
