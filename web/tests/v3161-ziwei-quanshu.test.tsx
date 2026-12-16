// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { calcZiwei, calcZiweiFromLite } from "../src/platform/zeri/ZiweiCalc.js";
import {
  LATE_ZI_OPTIONS,
  ZIWEI_ZERI_SCAN_FIELDS,
  ZWEngineOptions,
  lateZiFollowsGlobalPillars,
  lunarBasisFromLateZi,
  ziweiNeedsLocalEngine,
  ziweiZeriCalibreItems,
  ziweiZeriCalibreText,
} from "../src/platform/zeri/ziweiOptions.js";
import {
  ZIWEI_ZERI_DEFAULT_COMPAT,
  computeZiweiScanPan,
  ziweiPageScanOptions,
} from "../src/platform/zeri/ziweiZeriScanEngine.js";
import { ziweiZeriCalibreLine } from "../src/platform/zeri/ziweiZeriSnapshot.js";
import { calculateZiweiFull } from "../src/platform/ziwei/ziweiCalculation";
import { readZiWeiEngineOptions, ziweiNeedsLocalEngine as tsNeedsLocalEngine } from "../src/platform/ziwei/ziweiOptions";
import { readZiWeiExtraOptions } from "../src/platform/ziwei/ziweiExtraOptions";
import { calculateZiweiViaVerbatimEngine } from "../src/platform/ziwei/verbatimEngine";
import { buildZiWeiInfoData, buildZiWeiSnapshotText } from "../src/ai/original/eastern/ziweiSnapshot";
import { zwLunarHourZhi } from "../src/ai/original/eastern/ziweiVerbatim/ZiWeiHelper";
import { ZWEngineOptions as SnapshotZWEngineOptions } from "../src/ai/original/eastern/ziweiVerbatim/ziweiOptions";
import { calculateZiweiMountChart } from "../src/ai/ziweiMountSnapshot";
import { executeSaveZeriCase } from "../src/ai/v316AgentTools";
import { ZiWeiStudio } from "../src/renderers/ziwei/ZiWeiStudio";
import { ZiWeiCenterPalace } from "../src/renderers/ziwei/ZiWeiCenterPalace";
import { ZiweiZeriPanel } from "../src/renderers/zeri/ZiweiZeriPanel";
import { chooseSelectOption } from "./helpers/select";
import { syntheticZiweiContract } from "./fixtures/syntheticZiweiContract";

const INITIAL_ZW_OPTIONS = { ...ZWEngineOptions };

afterEach(() => {
  cleanup();
  localStorage.clear();
  Object.assign(ZWEngineOptions, INITIAL_ZW_OPTIONS);
});

const base = { date: "1990-05-18", zone: "+08:00", lon: 116.4, lat: 39.9, gender: 1 };
const at = (time: string) => ({ ...base, time });
const placement = (c: any) =>
  JSON.stringify({
    houses: c.houses,
    life: c.lifeHouseIndex,
    body: c.bodyHouseIndex,
    ziwei: c.ziweiIndex,
    ju: c.wuxingJu,
  });
const GLOBAL_DEFAULT = { after23NewDay: 1, lateZiHourUseNextDay: 1 };

function starSummaryByBranch(chart: any) {
  return chart.houses.map((h: any) => ({
    ganzi: h.ganzi,
    name: h.name,
    isLife: Boolean(h.isLife),
    isBody: Boolean(h.isBody),
    main: (h.starsMain || []).map((s: any) => s.name).sort(),
    assist: (h.starsAssist || []).map((s: any) => s.name).sort(),
    evil: (h.starsEvil || []).map((s: any) => s.name).sort(),
  }));
}

describe("晚子时 · 照《全书》23 点作亥时（ZiweiCalc 原版内核）", () => {
  it("选项在表里，标签写明出处与「柱随全局」", () => {
    const hit = LATE_ZI_OPTIONS.find((o: any) => o.value === "quanshu_hai");
    expect(hit).toBeTruthy();
    expect(hit!.label).toContain("《全书》");
    expect(hit!.label).toContain("亥时");
    expect(hit!.label).toContain("柱随全局");
  });

  it("23:30 安星 ≡ 同一日历日 22:30(亥时)的安星；时支作亥、安星农历取当日", () => {
    const hai: any = calcZiwei(at("23:30:00"), { lateZi: "quanshu_hai", ...GLOBAL_DEFAULT });
    const oracle: any = calcZiwei(at("22:30:00"), { lateZi: "global", ...GLOBAL_DEFAULT });
    expect(hai.timeZi).toBe("亥");
    expect(placement(hai)).toBe(placement(oracle));
    expect(hai.anchorMD).toEqual(oracle.anchorMD);
  });

  it("和缺省档在 23 点确实不同盘（否则这一档是死开关）", () => {
    const hai: any = calcZiwei(at("23:30:00"), { lateZi: "quanshu_hai", ...GLOBAL_DEFAULT });
    const dflt: any = calcZiwei(at("23:30:00"), { lateZi: "global", ...GLOBAL_DEFAULT });
    expect(dflt.timeZi).toBe("子");
    expect(placement(hai)).not.toBe(placement(dflt));
    expect(hai.anchorMD).toEqual(dflt.anchorMD);
  });

  it("四柱照全局不动（原书没说柱）：与缺省档同一份四柱", () => {
    [GLOBAL_DEFAULT, { after23NewDay: 0, lateZiHourUseNextDay: 0 }].forEach((g) => {
      const hai: any = calcZiwei(at("23:30:00"), { lateZi: "quanshu_hai", ...g });
      const dflt: any = calcZiwei(at("23:30:00"), { lateZi: "global", ...g });
      expect(JSON.stringify(hai.fourColumns)).toBe(JSON.stringify(dflt.fourColumns));
      expect(String(hai.fourColumns.time.ganzi || hai.fourColumns.time.ganZhi).charAt(1)).toBe("子");
    });
  });

  it("23 点以外的时辰与缺省档逐字节相同（子夜后仍是今日子时）", () => {
    ["00:30:00", "01:30:00", "10:00:00", "22:30:00"].forEach((time) => {
      const hai = calcZiwei(at(time), { lateZi: "quanshu_hai", ...GLOBAL_DEFAULT });
      const dflt = calcZiwei(at(time), { lateZi: "global", ...GLOBAL_DEFAULT });
      expect(JSON.stringify(hai)).toBe(JSON.stringify(dflt));
    });
    expect((calcZiwei(at("00:30:00"), { lateZi: "quanshu_hai", ...GLOBAL_DEFAULT }) as any).timeZi).toBe("子");
  });

  it("判 23 点用排柱所用的时刻（真太阳时），不是钟表时", () => {
    const west = { ...base, lon: 100, time: "23:20:00" };
    expect(JSON.stringify(calcZiwei(west, { lateZi: "quanshu_hai", timeAlg: 0, ...GLOBAL_DEFAULT }))).toBe(
      JSON.stringify(calcZiwei(west, { lateZi: "global", timeAlg: 0, ...GLOBAL_DEFAULT })),
    );
    const east = { ...base, lon: 135, time: "22:20:00" };
    const eastHai: any = calcZiwei(east, { lateZi: "quanshu_hai", timeAlg: 0, ...GLOBAL_DEFAULT });
    expect(String(eastHai.nongli.birth).slice(11, 13)).toBe("23");
    expect(eastHai.timeZi).toBe("亥");
    expect(eastHai.quanshuHai).toBe(true);
  });

  it("择日轻量核与全量核同盘", () => {
    const full: any = calcZiwei(at("23:30:00"), { lateZi: "quanshu_hai", ...GLOBAL_DEFAULT });
    const lite: any = calcZiweiFromLite(at("23:30:00"), { lateZi: "quanshu_hai", ...GLOBAL_DEFAULT });
    expect(placement(lite)).toBe(placement(full));
    expect(lite.anchorMD).toEqual(full.anchorMD);
    expect(lite.quanshuHai).toBe(true);
  });

  it("跨子夜往回退：东经 100° 钟表 00:40 → 真太阳时前一日 23 点多，安星 ≡ 前一日 22 点多（亥时）", () => {
    const b = { ...base, lon: 100, date: "1990-05-19", time: "00:40:00" };
    const hai: any = calcZiwei(b, { lateZi: "quanshu_hai", timeAlg: 0, ...GLOBAL_DEFAULT });
    expect(String(hai.nongli.birth).slice(0, 13)).toBe("1990-05-18 23");
    expect(hai.timeZi).toBe("亥");
    expect(hai.quanshuHai).toBe(true);
    const oracle: any = calcZiwei(
      { ...base, lon: 100, date: "1990-05-18", time: "23:20:00" },
      { lateZi: "global", timeAlg: 0, ...GLOBAL_DEFAULT },
    );
    expect(oracle.timeZi).toBe("亥");
    expect(placement(hai)).toBe(placement(oracle));
  });

  it("除夕 23:30 + 正月初一换年：仍在旧年、腊月最后一日、亥时", () => {
    const b = { ...base, date: "1990-01-26", time: "23:30:00" };
    const hai: any = calcZiwei(b, { lateZi: "quanshu_hai", yearBoundary: "lunar_1_1", ...GLOBAL_DEFAULT });
    const oracle: any = calcZiwei({ ...b, time: "22:30:00" }, { lateZi: "global", yearBoundary: "lunar_1_1", ...GLOBAL_DEFAULT });
    expect(hai.timeZi).toBe("亥");
    expect(`${hai.yearGan}${hai.yearZi}`).toBe(`${oracle.yearGan}${oracle.yearZi}`);
    expect(hai.anchorMD).toEqual(oracle.anchorMD);
    expect(placement(hai)).toBe(placement(oracle));
  });

  it("显式给「随日柱进位」也按日历日安星，口径文字不列 ziweiLunarBasis", () => {
    const viaZiwei: any = calcZiwei(at("23:30:00"), { lateZi: "quanshu_hai", ziweiLunarBasis: "ziwei", ...GLOBAL_DEFAULT });
    const plain: any = calcZiwei(at("23:30:00"), { lateZi: "quanshu_hai", ...GLOBAL_DEFAULT });
    expect(viaZiwei.anchorMD).toEqual(plain.anchorMD);
    expect(placement(viaZiwei)).toBe(placement(plain));
    expect(ziweiZeriCalibreItems({ lateZi: "quanshu_hai", ziweiLunarBasis: "ziwei" }).map((x: any) => x.key)).toEqual(["lateZi"]);
  });

  it("只有真落在 23 点段才挂 quanshuHai=true 标记", () => {
    expect((calcZiwei(at("23:30:00"), { lateZi: "quanshu_hai", ...GLOBAL_DEFAULT }) as any).quanshuHai).toBe(true);
    expect((calcZiwei(at("22:30:00"), { lateZi: "quanshu_hai", ...GLOBAL_DEFAULT }) as any).quanshuHai).toBeUndefined();
    expect((calcZiwei(at("23:30:00"), { lateZi: "global", ...GLOBAL_DEFAULT }) as any).quanshuHai).toBeUndefined();
  });

  it("安星农历基准与本地引擎判据对齐", () => {
    expect(lateZiFollowsGlobalPillars("quanshu_hai")).toBe(true);
    expect(lunarBasisFromLateZi("quanshu_hai")).toBe("calendar");
    expect(lunarBasisFromLateZi("global")).toBe("calendar");
    expect(lunarBasisFromLateZi(undefined)).toBe("calendar");
    ["zi_chu", "midnight_split", "zi_zheng"].forEach((v) => {
      expect(lunarBasisFromLateZi(v)).toBe("ziwei");
    });
    expect(ziweiPageScanOptions({ lateZi: "quanshu_hai" }).ziweiLunarBasis).toBe("calendar");
    const items = ziweiZeriCalibreItems({ lateZi: "quanshu_hai", ziweiLunarBasis: "calendar" });
    expect(items.map((x: any) => x.key)).toEqual(["lateZi"]);
    expect(items[0].value).toContain("《全书》");

    const prev = ZWEngineOptions.lateZi;
    try {
      ZWEngineOptions.lateZi = "quanshu_hai";
      expect(ziweiNeedsLocalEngine()).toBe(true);
    } finally {
      ZWEngineOptions.lateZi = prev;
    }
    expect(tsNeedsLocalEngine({ lateZi: "quanshu_hai" })).toBe(true);
  });
});

describe("紫微择日口径文字 · 安星农历（ziweiZeriCalibreText）", () => {
  it("全缺省写「全缺省」", () => {
    expect(ziweiZeriCalibreItems({})).toEqual([]);
    expect(ziweiZeriCalibreText({ lateZi: "global", ziweiLunarBasis: "calendar" })).toContain("全缺省");
  });

  it("由晚子时推得的值不另列", () => {
    expect(ziweiZeriCalibreItems({ lateZi: "zi_chu", ziweiLunarBasis: "ziwei" }).map((x: any) => x.key)).toEqual(["lateZi"]);
  });

  it("没给安星农历 = 扫描的兼容缺省日历日：子初换日时列出", () => {
    expect(ziweiZeriCalibreItems({ lateZi: "zi_chu" }).map((x: any) => `${x.key}:${x.value}`)).toEqual([
      "ziweiLunarBasis:日历日",
      "lateZi:子初换日(强制)",
    ]);
  });

  it("口径文字的缺省与扫描的兼容缺省同值", () => {
    expect(ZIWEI_ZERI_SCAN_FIELDS.find((f: any) => f.key === "ziweiLunarBasis")!.dv).toBe(
      ZIWEI_ZERI_DEFAULT_COMPAT.ziweiLunarBasis,
    );
  });

  it("双盘按跟随全局扫，页面推得的随日柱进位要列出来", () => {
    const items = ziweiZeriCalibreItems({ lateZi: "dual", ziweiLunarBasis: "ziwei" });
    expect(items).toEqual([{ key: "ziweiLunarBasis", label: "安星农历", value: "随日柱进位" }]);
  });

  it("跟随全局却显式随日柱进位：列出安星农历，不再说「日历日安星」", () => {
    const items = ziweiZeriCalibreItems({ lateZi: "global", ziweiLunarBasis: "ziwei" });
    expect(items).toEqual([{ key: "ziweiLunarBasis", label: "安星农历", value: "随日柱进位" }]);
    const text = ziweiZeriCalibreText({ lateZi: "global", ziweiLunarBasis: "ziwei" });
    expect(text).toContain("安星农历随日柱进位");
    expect(text).not.toContain("日历日安星");
  });

  it("子初换日却显式日历日：列出", () => {
    expect(ziweiZeriCalibreItems({ lateZi: "zi_chu", ziweiLunarBasis: "calendar" }).map((x: any) => `${x.key}:${x.value}`)).toEqual([
      "ziweiLunarBasis:日历日",
      "lateZi:子初换日(强制)",
    ]);
  });

  it("ziweiZeriCalibreLine 对 quanshu_hai 与默认日历日口径无误报", () => {
    expect(ziweiZeriCalibreLine({ ziweiLunarBasis: "calendar" }, { lateZi: "quanshu_hai" })).toBe(
      "扫描口径:与显示盘(全局紫微设置)一致",
    );
    expect(ziweiZeriCalibreLine({ lateZi: "quanshu_hai" }, { lateZi: "global" })).toContain("照《全书》");
  });
});

describe("双引擎逐项一致：ziweiCalculation.ts 与 ZiweiCalc.js 在 23 点 quanshu_hai 全同", () => {
  const birthParams = {
    date: "1990-05-18",
    time: "23:30:00",
    zone: "+08:00",
    lon: 116.4,
    lat: 39.9,
    gender: "male",
  };

  it("两引擎在 23:30 quanshu_hai 下产出相同的命身宫、五行局、紫微星位、十二宫星曜与 quanshuHai=true", () => {
    expect(readZiWeiEngineOptions({ lateZi: "quanshu_hai" }).lateZi).toBe("quanshu_hai");
    expect(readZiWeiExtraOptions({ lateZi: "quanshu_hai" }).lateZi).toBe("quanshu_hai");

    const tsRes = calculateZiweiFull({
      ...birthParams,
      options: { timeAlg: 0, lateZi: "quanshu_hai", yearBoundary: "lunar_1_1", tianmaBasis: "year" },
    });
    const jsChart: any = calcZiwei(
      { ...birthParams, gender: 1 },
      { timeAlg: 0, lateZi: "quanshu_hai", yearBoundary: "lunar_1_1", tianmaBasis: "year", ...GLOBAL_DEFAULT },
    );
    const verbatimRes = calculateZiweiViaVerbatimEngine({
      ...birthParams,
      options: { timeAlg: 0, lateZi: "quanshu_hai", yearBoundary: "lunar_1_1", tianmaBasis: "year" },
    });

    expect(tsRes.chart.quanshuHai).toBe(true);
    expect(jsChart.quanshuHai).toBe(true);
    expect(verbatimRes.chart.quanshuHai).toBe(true);
    expect(tsRes.chart.timeZi).toBe("亥");
    expect(jsChart.timeZi).toBe("亥");
    expect(tsRes.chart.fourPillars.time.slice(-1)).toBe("子");
    expect(String(jsChart.fourColumns.time.ganzi || jsChart.fourColumns.time.ganZhi).slice(-1)).toBe("子");

    expect(tsRes.chart.lifeHouseIndex).toBe(jsChart.lifeHouseIndex);
    expect(tsRes.chart.bodyHouseIndex).toBe(jsChart.bodyHouseIndex);
    expect(tsRes.chart.wuxingJu).toBe(jsChart.wuxingJu);
    expect(tsRes.chart.ziweiIndex).toBe(jsChart.ziweiIndex);
    expect(tsRes.chart.zidou).toBe(jsChart.zidou);
    expect(tsRes.chart.doujun).toBe(jsChart.doujun);
    expect(tsRes.chart.lifeMaster).toBe(jsChart.lifeMaster);
    expect(tsRes.chart.bodyMaster).toBe(jsChart.bodyMaster);
    expect(starSummaryByBranch(tsRes.chart)).toEqual(starSummaryByBranch(jsChart));
    expect(starSummaryByBranch(verbatimRes.chart)).toEqual(starSummaryByBranch(jsChart));
  });

  it("跨子夜真太阳时往回退时，ziweiCalculation.ts 与 ZiweiCalc.js 同样触发 quanshuHai=true 且安星一致", () => {
    const crossParams = { ...birthParams, date: "1990-05-19", time: "00:40:00", lon: 100 };
    const tsRes = calculateZiweiFull({ ...crossParams, options: { timeAlg: 0, lateZi: "quanshu_hai" } });
    const jsChart: any = calcZiwei({ ...crossParams, gender: 1 }, { timeAlg: 0, lateZi: "quanshu_hai", ...GLOBAL_DEFAULT });
    expect(tsRes.chart.quanshuHai).toBe(true);
    expect(jsChart.quanshuHai).toBe(true);
    expect(tsRes.chart.timeZi).toBe("亥");
    expect(tsRes.chart.lifeHouseIndex).toBe(jsChart.lifeHouseIndex);
    expect(tsRes.chart.ziweiIndex).toBe(jsChart.ziweiIndex);
    expect(starSummaryByBranch(tsRes.chart)).toEqual(starSummaryByBranch(jsChart));
  });

  it("ziweiCalculation.ts 非 23 点不挂 quanshuHai，与子正换日同盘", () => {
    const q = calculateZiweiFull({ ...birthParams, time: "22:30:00", options: { timeAlg: 1, lateZi: "quanshu_hai" } });
    const z = calculateZiweiFull({ ...birthParams, time: "22:30:00", options: { timeAlg: 1, lateZi: "zi_zheng" } });
    expect(q.chart.quanshuHai).toBeUndefined();
    expect(q.chart.timeZi).toBe("亥");
    expect(starSummaryByBranch(q.chart)).toEqual(starSummaryByBranch(z.chart));
  });

  it("AI 挂载校验与重排接受 quanshu_hai，并产出 quanshuHai 标记与亥时安星", async () => {
    const { result } = await calculateZiweiMountChart(
      {
        date: "1990-05-18",
        time: "23:30:00",
        zone: "+08:00",
        latitude: 39.9,
        longitude: 116.4,
        gender: "male",
        timeAlg: 1,
        lateZi: "quanshu_hai",
      },
      undefined,
      (payload) => syntheticZiweiContract("ziwei-contract", payload),
    );
    expect(result.chart.quanshuHai).toBe(true);
    expect(result.chart.timeZi).toBe("亥");
  });

  it("save_zeri_case (ziwei) 按晚子时自动推导 ziweiLunarBasis 且支持 quanshu_hai", async () => {
    const saved: any[] = [];
    const mockRepo: any = {
      async listLocal() { return saved; },
      async saveLocal(chart: any, meta: any) {
        const rec = { id: `c_${saved.length + 1}`, name: meta.name, notes: meta.notes, chart, settings: meta.settings };
        saved.push(rec);
        return rec;
      },
    };
    const res = await executeSaveZeriCase(
      {
        school: "ziwei",
        start: "1990-05-18 23:00",
        end: "1990-05-18 23:59",
        conditions: { type: "wuxing_ju", params: { values: ["2", "3", "4", "5", "6"] } },
        pick: 1,
        options: { lateZi: "quanshu_hai", timeAlg: 1 },
      },
      { archiveRepo: mockRepo },
    );
    expect(res.created).toBe(true);
    expect(res.total).toBeGreaterThanOrEqual(1);
    expect(saved[0].chart.result.snapshot).toContain("照《全书》");
    const haiOracle: any = calcZiwei(at("22:30:00"), { lateZi: "global", timeAlg: 1, ...GLOBAL_DEFAULT });
    expect(saved[0].chart.result.snapshot).toContain(haiOracle.wuxingJuText);
  });
});

describe("AI 快照与本地历算盘的「农历 … X时」", () => {
  it("本盘作亥时快照写一行「安星时辰：亥时」；没作亥的盘不写", () => {
    const prev = SnapshotZWEngineOptions.lateZi;
    try {
      SnapshotZWEngineOptions.lateZi = "quanshu_hai";
      const hai: any = calcZiwei(at("23:30:00"), { lateZi: "quanshu_hai", ...GLOBAL_DEFAULT });
      const textHai = buildZiWeiSnapshotText({ date: "1990-05-18", time: "23:30:00", zone: "+08:00", lon: 116.4, lat: 39.9, gender: 1, timeAlg: 0 }, { chart: hai, patterns: [] });
      expect(textHai).toContain("安星时辰：亥时");
      expect(textHai).toContain("晚子时=照《全书》23 点安星作亥时(柱随全局)");

      const plain: any = calcZiwei(at("22:30:00"), { lateZi: "quanshu_hai", ...GLOBAL_DEFAULT });
      const textPlain = buildZiWeiSnapshotText({ date: "1990-05-18", time: "22:30:00", zone: "+08:00", lon: 116.4, lat: 39.9, gender: 1, timeAlg: 0 }, { chart: plain, patterns: [] });
      expect(textPlain).not.toContain("安星时辰");
    } finally {
      SnapshotZWEngineOptions.lateZi = prev;
    }
  });

  it("本地盘 nongli 不带时：取四柱时柱的支，不再写成光秃秃的「时」", () => {
    const c: any = calcZiwei(at("10:00:00"), { lateZi: "zi_zheng", ...GLOBAL_DEFAULT });
    expect(c.nongli.time).toBeUndefined();
    expect(zwLunarHourZhi(c)).toBe(`${c.fourColumns.time.ganzi || c.fourColumns.time.ganZhi}`.charAt(1));
    const row = buildZiWeiInfoData(c, []).rows.find((r: any) => r[0] === "农历");
    expect(row?.[1]).toMatch(/[子丑寅卯辰巳午未申酉戌亥]时$/);
  });

  it("后端盘照旧读 nongli.time；两样都没有就不写「时」字", () => {
    expect(zwLunarHourZhi({ nongli: { time: "戊戌" } })).toBe("戌");
    expect(zwLunarHourZhi({ nongli: {} })).toBe("");
    const row = buildZiWeiInfoData({ nongli: { year: "丙午", month: "十月", day: "三十" } }, []).rows.find(
      (r: any) => r[0] === "农历",
    );
    expect(row?.[1]).toBe("丙午年 十月三十");
  });
});

describe("UI 渲染器：4 档晚子时、照《全书》提示条与中宫农历时支回落", () => {
  it("ZiWeiStudio 显示 4 档晚子时；23 点选「照《全书》：23 点作亥时」出现自然中文提示条", () => {
    localStorage.setItem("xuanyu:ziwei-view-mode", "pro");
    localStorage.setItem("xuanyu:ziwei-pin-settings", "1");
    const core = calculateZiweiFull({
      date: "1990-05-18",
      time: "23:30:00",
      zone: "+08:00",
      lon: 116.4,
      lat: 39.9,
      gender: "male",
    });
    const chart: any = {
      id: "quanshu-ui-23",
      kind: "ziwei",
      name: "晚子测试盘",
      coreVersion: "test",
      calculatedAt: "2026-12-11T00:00:00Z",
      params: { date: "1990-05-18", time: "23:30:00", zone: "+08:00", latitude: 39.9, longitude: 116.4, gender: "male" },
      result: core,
    };

    render(<ZiWeiStudio chart={chart} />);
    const allTab = screen.queryByRole("tab", { name: "全部" });
    if (allTab) fireEvent.click(allTab);

    expect(screen.queryByTestId("ziwei-quanshu-hai-note")).toBeNull();
    fireEvent.click(screen.getByLabelText("晚子时规则"));
    const optionTexts = screen.getAllByRole("option").map((el) => el.textContent || "");
    expect(optionTexts).toHaveLength(4);
    expect(optionTexts.some((t) => t.includes("照《全书》：23 点作亥时"))).toBe(true);
    fireEvent.keyDown(screen.getByLabelText("晚子时规则"), { key: "Escape" });

    chooseSelectOption("晚子时规则", /照《全书》：23 点作亥时/);
    const banner = screen.getByTestId("ziwei-quanshu-hai-note");
    expect(banner.textContent).toContain("晚子时照《全书》");
    expect(banner.textContent).toContain("安星按亥时");
    expect(banner.textContent).toContain("四柱的时柱仍写子时");
  });

  it("ZiWeiCenterPalace 对本地历算盘缺 nongli.time 时经 zwLunarHourZhi 补全时支，全缺时不写光秃「时」", () => {
    const localChart: any = calcZiwei(at("23:30:00"), { lateZi: "quanshu_hai", ...GLOBAL_DEFAULT });
    expect(localChart.nongli.time).toBeUndefined();
    const { rerender, container } = render(
      <ZiWeiCenterPalace
        chartData={localChart}
        houseByZi={new Map()}
        sangheDuiGong={{ dui: 6, san1: 4, san2: 8 }}
        centerContent="full"
      />,
    );
    expect(container.textContent).toContain("子时");

    rerender(
      <ZiWeiCenterPalace
        chartData={{ houses: [], nongli: { year: "丙午", month: "十月", day: "三十" } }}
        houseByZi={new Map()}
        sangheDuiGong={{ dui: 6, san1: 4, san2: 8 }}
        centerContent="full"
      />,
    );
    expect(container.textContent).toContain("丙午年 十月 三十日");
    expect(container.textContent).not.toMatch(/三十日\s+时/);
  });

  it("ZiweiZeriPanel 支持「照《全书》：23 点作亥时」并产出 23 点亥时盘与提示条", () => {
    const pan: any = computeZiweiScanPan(
      { zone: "+08:00", lon: 116.4, lat: 39.9 },
      { timeAlg: 1, yearBoundary: "lunar_1_1", lateZi: "quanshu_hai", gender: 1 },
      "1990-05-18",
      "23:30:00",
    );
    expect(pan.quanshuHai).toBe(true);
    expect(pan.timeZi).toBe("亥");

    render(<ZiweiZeriPanel dateStr="1990-05-18" timeStr="23:30" zone="+08:00" />);
    fireEvent.click(screen.getAllByText("晚子时·子初换日")[0]!);
    const option = screen.getByRole("option", { name: "晚子时·照《全书》：23 点作亥时" });
    fireEvent.pointerDown(option, { pointerType: "mouse" });
    fireEvent.click(option);
    expect(screen.getByText(/安星按亥时（不换日）；四柱的时柱仍写子时/)).toBeInTheDocument();
  });
});
