import { describe, it, expect } from "vitest";
import React from "react";
import { render, screen, within } from "@testing-library/react";
import { Solar } from "lunar-javascript";
import { buildDunJiaSnapshotText, calcDunJia, panAnGan, resolveJiGong } from "../src/platform/qimen/DunJiaCalc";
import { computeTrueSolarTime } from "../src/utils/lunarSolarUtils";
import { QiMenNinePalaceBoard } from "../src/renderers/QiMenNinePalaceBoard";
import { computeQimenFull } from "../src/platform/qimen/qimenAdapter";

describe("星阙 v3.15 奇门排盘", () => {
  const panAt = (date: string, time: string, options: Record<string, unknown>) => computeQimenFull({
    date, time, longitude: 120, latitude: 30, zone: "+08:00",
    options: { paiPanType: 3, school: "转盘", qijuMethod: "chaibu", timeAlg: 1, after23NewDay: 0, ...options },
  }).pan;

  it("寄坤的天盘干随星伏吟，寄艮时由天任领盘", () => {
    const kun = panAt("2026-01-01", "00:30:00", { jiGongMode: "kun" });
    const gen = panAt("2026-01-01", "00:30:00", { jiGongMode: "yang_gen_yin_kun" });
    expect(kun.ganzhi.time).toBe("丙子");
    expect(kun.zhiFu).toBe("天内");
    expect(kun.cells.map((cell: any) => cell.tianGan)).toEqual(kun.cells.map((cell: any) => cell.diGan));
    expect(gen.zhiFu).toBe("天任");
    const genHost = gen.cells.find((cell: any) => cell.palaceNum === 7);
    expect(gen.cells.find((cell: any) => cell.palaceNum === 3)).toMatchObject({ tianGan: genHost.diGan, tianXing: "任" });
    expect(resolveJiGong("yang_kun_yin_gen", "阳遁", "冬至")).toBe("坤");
    expect(resolveJiGong("yang_kun_yin_gen", "阴遁", "夏至")).toBe("艮");
  });

  it("时干加值使沿天盘干序整圈转，寄干同行", () => {
    expect(panAnGan("tianpan_zhuan", {
      tianpanGua: { 坎: "己", 艮: "癸", 震: "丁", 巽: "庚", 离: "壬", 坤: "戊", 兑: "乙", 乾: "辛" },
      jiTian: { gua: "坎", gan: "丙" }, shiGan: "辛", zhishiGong: "坎", yy: "阴",
    })).toEqual({ 坎: "辛", 艮: "己丙", 震: "癸", 巽: "丁", 离: "庚", 坤: "壬", 兑: "戊", 乾: "乙" });
    const options = { anGanMode: "tianpan_zhuan", showJiGan: true, showTianQin: true, tuiYanView: "fan" };
    const on = panAt("2026-06-27", "21:30:00", options);
    expect(on.jiGan).toEqual({ gan: "丙", diNum: 3, tianNum: 8, show: true, tianQin: true });
    expect(on.cells.find((cell: any) => cell.palaceNum === 8)).toMatchObject({ jiTianGan: "丙", tianQin: true, anGan: "辛" });
    expect(on.cells.find((cell: any) => cell.palaceNum === 7)).toMatchObject({ anGan: "己丙" });
    expect(buildDunJiaSnapshotText(on)).toContain("推演 · 翻宫：用神宫");
    const off = panAt("2026-06-27", "21:30:00", {});
    expect(off).not.toHaveProperty("jiGan");
    expect(off).not.toHaveProperty("tuiYan");
    expect(panAt("2026-06-27", "21:30:00", { ...options, school: "飞盘" })).not.toHaveProperty("jiGan");
  });
});

describe("Test calcDunJia with 2003-11-28 16:30", () => {
  it("should calculate exact Ganzhi and Qimen chart for 2003-11-28 16:30", () => {
    const trueSolar = computeTrueSolarTime("2003-11-28", "16:30:00", 121.25);
    console.log("True solar time:", trueSolar);

    const fields = {
      date: { value: "2003-11-28" },
      time: { value: "16:30" },
      zone: { value: "+08:00" },
    };

    const options = {
      paiPanType: 3, // 时家奇门
      qijuMethod: "zhirun",
      school: "转盘",
      timeAlg: 0, // 真太阳时
    };

    const [sY, sM, sD] = trueSolar.trueSolarDateStr.split("-").map(Number);
    const [sH, sMin] = trueSolar.trueSolarTimeStr.split(":").map(Number);
    const solar = Solar.fromYmdHms(sY, sM, sD, sH, sMin, 0);
    const lunar = solar.getLunar();
    const ec = lunar.getEightChar();
    console.log("EightChar:", {
      year: ec.getYear(),
      month: ec.getMonth(),
      day: ec.getDay(),
      time: ec.getTime(),
      prevJie: lunar.getPrevJieQi()?.getName(),
    });

    const context = {
      displaySolarTime: `${trueSolar.trueSolarDateStr} ${trueSolar.trueSolarTimeStr.slice(0, 5)}`,
      longitude: 121.25,
      latitude: 28.05,
    };
    console.log("EightChar:", {
      year: ec.getYear(),
      month: ec.getMonth(),
      day: ec.getDay(),
      time: ec.getTime(),
      prevJie: lunar.getPrevJieQi()?.getName(),
    });

    const nongli = {
      year: ec.getYear(),
      yearGanZi: ec.getYear(),
      yearJieqi: ec.getYear(),
      month: `${lunar.getMonthInChinese()}月`,
      monthInt: lunar.getMonth(),
      monthGanZi: ec.getMonth(),
      day: lunar.getDayInChinese(),
      dayInt: lunar.getDay(),
      dayGanZi: ec.getDay(),
      time: ec.getTime(),
      timeGanZi: ec.getTime(),
      jieqi: lunar.getPrevJieQi()?.getName(),
      birth: `${solar.toYmd()} ${String(sH).padStart(2, "0")}:${String(sMin).padStart(2, "0")}`,
      bazi: {
        fourColumns: {
          year: { ganzi: ec.getYear() },
          month: { ganzi: ec.getMonth() },
          day: { ganzi: ec.getDay() },
          time: { ganzi: ec.getTime() },
        },
      },
    };

    const pan = calcDunJia(fields, nongli, options, context);
    console.log("Calculated Pan:", {
      ganzhi: pan.ganzhi,
      juText: pan.juText,
      zhiFu: pan.zhiFu,
      zhiShi: pan.zhiShi,
      xunShou: pan.xunShou,
      xunKong: pan.xunKong,
      diPan: pan.diPan,
      tianPan: pan.tianPan,
    });

    expect(pan.ganzhi.year).toBe("癸未");
    expect(pan.ganzhi.month).toBe("癸亥");
    expect(pan.ganzhi.day).toBe("乙巳");
    expect(pan.ganzhi.time).toBe("甲申");
    expect(pan.juText).toBe("阴遁二局下元");
    expect(pan.zhiFu).toContain("英");
    expect(pan.zhiShi).toContain("景");
  });

  it("should calculate via calculateChartOffline correctly", async () => {
    const { calculateChartOffline } = await import("../src/platform/offlineCalculationEngine");
    const chart = calculateChartOffline({
      kind: "qimen",
      name: "Qimen Test",
      params: {
        date: "2003-11-28",
        time: "16:30",
        lon: 121.25,
        lat: 28.05,
        options: {
          paiPanType: 3,
          qijuMethod: "zhirun",
          school: "转盘",
        },
      },
    });

    expect(chart.result.ju).toBe("阴遁二局下元");
    expect(chart.result.selected["干支"]).toContain("癸未年 癸亥月 乙巳日 甲申时");
    expect(chart.result.selected["值符值使"]["值符星宫"][0]).toContain("英");
    expect(chart.result.selected["值符值使"]["值使门宫"][0]).toContain("景");
    expect(chart.result.realSunTime).toBe("2003-11-28 16:47:12");
    expect(chart.result.selected["天盘"]["离"]).toBe("庚");
    expect(chart.result.selected["地盘"]["离"]).toBe("庚");
    expect(chart.result.selected["神"]["离"]).toBe("符");
    expect(chart.result.selected["門"]["离"]).toBe("景门");
    expect(chart.result.selected["星"]["离"]).toBe("天英");
  });

  it("should render QiMenNinePalaceBoard with 2003-11-28 16:30 chart matching XingQue screenshot 1:1", async () => {
    const { calculateChartOffline } = await import("../src/platform/offlineCalculationEngine");
    const chart = calculateChartOffline({
      kind: "qimen",
      name: "Qimen Test",
      params: {
        date: "2003-11-28",
        time: "16:30",
        lon: 121.25,
        lat: 28.05,
        options: {
          paiPanType: 3,
          qijuMethod: "zhirun",
          school: "转盘",
        },
      },
    });

    const { container } = render(React.createElement(QiMenNinePalaceBoard, { chart: chart as any }));

    // 1. 表头信息
    expect(screen.getByText("2003年11月28日")).toBeInTheDocument();
    expect(screen.getByText(/真太阳时:\s*16:47/)).toBeInTheDocument();
    expect(screen.getByText("年")).toBeInTheDocument();
    expect(screen.getByText("月")).toBeInTheDocument();
    expect(screen.getByText("日")).toBeInTheDocument();
    expect(screen.getByText("时")).toBeInTheDocument();
    expect(container.querySelector(".dunjia-pillars-row")?.textContent).toContain("癸未");
    expect(container.querySelector(".dunjia-pillars-row")?.textContent).toContain("癸亥");
    expect(container.querySelector(".dunjia-pillars-row")?.textContent).toContain("乙巳");
    expect(container.querySelector(".dunjia-pillars-row")?.textContent).toContain("甲申");
    expect(within(screen.getByRole("region", { name: "奇门核心指标与表头" })).getByText("阴遁二局下元")).toBeInTheDocument();
    expect(screen.getByText(/值符:天英\s*值使:景门/)).toBeInTheDocument();
    expect(screen.getByText(/日空-寅卯/)).toBeInTheDocument();

    // 2. 左侧遁甲设置面板
    expect(screen.getByText("遁甲设置")).toBeInTheDocument();
    expect(screen.getByText("时间、地点与起盘选项")).toBeInTheDocument();
    expect(screen.getByText("起盘")).toBeInTheDocument();

    // 3. 右侧透镜信息面板
    expect(screen.getByText("遁甲信息")).toBeInTheDocument();
    expect(screen.getByText("全局速览")).toBeInTheDocument();
  });
});
