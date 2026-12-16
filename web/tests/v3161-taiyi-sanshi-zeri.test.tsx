// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AccumBeforeEpoch,
  TAIYI_ACCUM_BEFORE_EPOCH_REASON,
  countSuanFromMu,
  deriveShiji,
  findCal,
} from "../src/platform/taiyi/TaiYiCore.js";
import { computeVictory, suanFrom } from "../src/platform/taiyi/taiyiDuanfa.js";
import { computeGeju, generalsFa, situationText } from "../src/platform/taiyi/taiyiGeju.js";
import {
  DEFAULT_TAIYI_SCHOOL,
  TAIYI_SCHOOL_OPTIONS,
  applyTaiyiSchool,
  isDefaultSchool,
  normalizeTaiyiSchool,
  patchSchoolSections,
} from "../src/platform/taiyi/taiyiSchool.js";
import { computeTaiyiPan, extractTaiyiEpochRefusal } from "../src/platform/taiyi/compute";
import { calcTaiyi, taiyiFailReason } from "../src/platform/zeri/TaiYiCalc.js";
import { buildLocalNongliLite } from "../src/platform/zeri/baziLunarLocal.js";
import {
  TAIYI_CONDITION_TYPES,
  TAIYI_GEJU_KINDS,
  compileTaiyiTree,
  makeTaiyiZeriEvalCtx,
  newTaiyiLeaf,
  taiyiLeafSummary,
} from "../src/platform/zeri/taiyiZeriConditionTypes.js";
import {
  computeTaiyiScanPan,
  evaluateTaiyiTree,
  explainTaiyiAt,
  liteToTaiyiNongli,
  scanTaiyi,
} from "../src/platform/zeri/taiyiZeriScanEngine.js";
import { computeSanshiUnited } from "../src/platform/sanshi/compute";
import { buildSanShiUnitedSnapshotText } from "../src/platform/sanshi/sanshiUnitedCore.js";
import { sanshiCalculationOptions } from "../src/platform/sanshiCase";
import { TaiyiBoardSvg, taiyiPalaceDetails } from "../src/renderers/taiyi/TaiyiBoardSvg";
import { SanShiOptions, initialSanshiExtras } from "../src/renderers/sanshi/SanShiOptions";
import { resolveCurrentJieqi } from "../src/platform/qimen/DunJiaCalc.js";
import { getYueJiang } from "../src/platform/jinkou/JinKouCalc.js";
import { INDIA_CHART_CACHE_REV } from "../src/platform/india/indiaChartRequests";
import {
  buildSavedTaiyiContext,
  stripLegacyTaiyiSchool,
  taiyiCaseCalculationKey,
} from "../src/ai/savedTaiyiContext";
import { canonicalSourceValue } from "../src/ai/sourceIdentity";
import { buildTimepointSanshiContext } from "../src/ai/timepointSanshi";
import { buildQuickMountSource } from "../src/ai/quickMount";
import { parseSnapshotSections } from "../src/platform/sanshi/sanshiSnapshotSections.js";
import { calculateChartNative } from "../src/platform/tauriBridge";
import taiyiFixture from "./fixtures/taiyi-historical-v312.json";

vi.mock("../src/platform/tauriBridge", async (original) => {
  const actual = await original<typeof import("../src/platform/tauriBridge")>();
  return {
    ...actual,
    calculateChartNative: vi.fn(),
  };
});

const GEO = { zone: "+08:00", ad: 1 };
const scanPan = (dateStr: string, timeStr: string, options: Record<string, unknown> = {}) =>
  computeTaiyiScanPan(GEO, options, dateStr, timeStr);

function localStylePan(dateStr: string, timeStr: string, style: number, tn = 0, extraNongli: Record<string, unknown> = {}) {
  const lite = buildLocalNongliLite({
    zone: "+08:00",
    ad: 1,
    date: dateStr,
    time: timeStr,
    gender: 1,
    timeAlg: 1,
    after23NewDay: 1,
    lateZiHourUseNextDay: 1,
  });
  const fields = {
    date: { value: { format: () => dateStr } },
    time: { value: { format: () => timeStr } },
    zone: { value: "+08:00" },
  };
  const nongli = { ...liteToTaiyiNongli(lite), ...extraNongli };
  return calcTaiyi(fields, nongli, {
    style,
    tn,
    sex: "男",
    timeBasis: "direct",
    after23NewDay: 1,
    lateZiHourUseNextDay: 1,
    gameTheory: 0,
  });
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("v3.16.1 太乙本地引擎与后端十锚 parity (taiyiLocalParity)", () => {
  const ANCHORS: Array<[string, string, { style: number; tn: number }, Record<string, unknown>]> = [
    ["2026-01-01", "12:30:00", { style: 3, tn: 0 }, { kook: "陽遁六十七局", taiyiPalace: "子", taiyiNum: 8, skyeyes: "巽", sf: "戌", homeCal: 25, awayCal: 2, setCal: 26, homeGeneral: 5, awayGeneral: 2, jigod: "申", hegod: "未", wufuNum: 1 }],
    ["2026-07-01", "09:30:00", { style: 3, tn: 0 }, { kook: "陰遁六局", taiyiPalace: "子", taiyiNum: 8, skyeyes: "巳", sf: "辰", homeCal: 17, awayCal: 26, setCal: 30, homeGeneral: 7, awayGeneral: 6, jigod: "卯", hegod: "申", wufuNum: 1 }],
    ["2015-12-22", "13:00:00", { style: 3, tn: 0 }, { kook: "陽遁三十二局", taiyiPalace: "艮", taiyiNum: 3, skyeyes: "巳", sf: "子", homeCal: 25, awayCal: 8, setCal: 24, homeGeneral: 5, awayGeneral: 8, jigod: "未", hegod: "午", wufuNum: 5 }],
    ["2026-01-01", "12:30:00", { style: 3, tn: 1 }, { kook: "陽遁十九局", taiyiPalace: "子", taiyiNum: 8, skyeyes: "申", sf: "艮", homeCal: 8, awayCal: 32, setCal: 14, homeGeneral: 8, awayGeneral: 2, jigod: "申", hegod: "未", wufuNum: 1 }],
    ["2026-08-15", "15:30:00", { style: 3, tn: 0 }, { kook: "陰遁四十五局", taiyiPalace: "午", taiyiNum: 2, skyeyes: "坤", sf: "酉", homeCal: 38, awayCal: 31, setCal: 25, homeGeneral: 8, awayGeneral: 1, jigod: "子", hegod: "巳", wufuNum: 1 }],
    ["2026-09-10", "11:00:00", { style: 3, tn: 0 }, { kook: "陰遁六十七局", taiyiPalace: "午", taiyiNum: 2, skyeyes: "乾", sf: "戌", homeCal: 25, awayCal: 26, setCal: 26, homeGeneral: 5, awayGeneral: 6, jigod: "寅", hegod: "未", wufuNum: 1 }],
    ["1850-06-01", "12:30:00", { style: 3, tn: 0 }, { kook: "陽遁十九局", taiyiPalace: "子", taiyiNum: 8, skyeyes: "申", sf: "艮", homeCal: 8, awayCal: 32, setCal: 14, homeGeneral: 8, awayGeneral: 2, jigod: "申", hegod: "未", wufuNum: 3 }],
    ["1850-06-01", "00:00:00", { style: 3, tn: 0 }, { kook: "陽遁十三局", taiyiPalace: "酉", taiyiNum: 6, skyeyes: "巽", sf: "辰", homeCal: 18, awayCal: 19, setCal: 19, homeGeneral: 8, awayGeneral: 9, jigod: "寅", hegod: "丑", wufuNum: 3 }],
    ["1600-03-01", "09:30:00", { style: 3, tn: 0 }, { kook: "陽遁四十二局", taiyiPalace: "坤", taiyiNum: 7, skyeyes: "亥", sf: "辰", homeCal: 27, awayCal: 12, setCal: 34, homeGeneral: 7, awayGeneral: 2, jigod: "酉", hegod: "申", wufuNum: 1 }],
    ["0050-03-10", "12:30:00", { style: 3, tn: 0 }, { kook: "陽遁三十一局", taiyiPalace: "艮", taiyiNum: 3, skyeyes: "巽", sf: "戌", homeCal: 33, awayCal: 10, setCal: 34, homeGeneral: 3, awayGeneral: 5, jigod: "申", hegod: "未", wufuNum: 3 }],
  ];

  it.each(ANCHORS)("%s %s style=%o 逐键一致", (dateStr, timeStr, opts, exp) => {
    const p = scanPan(dateStr, timeStr, opts);
    expect(p).toBeTruthy();
    const t2s = (x: unknown) => `${x || ""}`.replace(/陽/g, "阳").replace(/陰/g, "阴");
    expect(t2s(p.kook?.text)).toBe(t2s(exp.kook));
    for (const key of ["taiyiPalace", "taiyiNum", "skyeyes", "sf", "homeCal", "awayCal", "setCal", "homeGeneral", "awayGeneral", "jigod", "hegod", "wufuNum"]) {
      expect(p[key]).toBe(exp[key]);
    }
  });

  it("立成表 8 处定算更正 + suanFrom 边界 + 非时计始击/处境/五将发不发", () => {
    expect(findCal("阳", 6)[2]).toBe(32);
    expect(findCal("阳", 27)[2]).toBe(24);
    expect(findCal("阳", 57)[2]).toBe(1);
    expect(findCal("阳", 58)[2]).toBe(37);
    expect(findCal("阴", 6)[2]).toBe(30);
    expect(findCal("阴", 13)[2]).toBe(13);
    expect(findCal("阴", 27)[2]).toBe(16);
    expect(findCal("阴", 60)[2]).toBe(23);

    expect(suanFrom("坤", "坤", true)).toBe(7);
    expect(suanFrom("丑", "艮", true)).toBe(1);
    expect(suanFrom("丑", "艮", false)).toBe(0);
    expect(countSuanFromMu("寅", "坤")).toBe(16);
    expect(deriveShiji("丑", "丑")).toBe("艮");
    expect(deriveShiji("午", "子")).toBe("坤");

    const dayPan = localStylePan("2026-01-01", "12:30:00", 2, 0);
    expect(dayPan.kook.text).toBe("阳遁六十局");
    expect(dayPan.sf).toBe("戌");
    expect(dayPan.awayCal).toBe(13);
    expect(dayPan.awayGeneral).toBe(3);
    expect(situationText(computeGeju(dayPan))).toBe("主参将对、客大将内宫击、客参将外宫击、主大将与太乙提客参将、客大将与客参将提太乙");

    const faBlocked = generalsFa({ taiyiPalace: "子", sf: "艮", skyeyes: "巳", homeGeneral: 9, awayGeneral: 6 });
    expect(faBlocked?.zhu).toBe(true);
    expect(faBlocked?.ke).toBe(false);
    expect(faBlocked?.text).toBe("主将发;客将不发(始击外宫击)。");

    const victory = computeVictory({ taiyiPalace: "子", taiyiNum: 8, sf: "艮", skyeyes: "巳", homeCal: 25, awayCal: 10, homeGeneral: 9, awayGeneral: 6 });
    expect(victory?.fa?.ke).toBe(false);
    expect(victory?.reasons.some((r: string) => r.includes("五将发不发"))).toBe(true);
  });

  it("太乙局日计在公元 423-12-19 之前抛出 AccumBeforeEpoch 并结构化透传 reason", () => {
    const before = computeTaiyiPan({ date: "0423-12-18", time: "12:00:00", style: 2, tn: 3 });
    expect(before.ok).toBe(false);
    expect(before.reason).toBe(TAIYI_ACCUM_BEFORE_EPOCH_REASON);
    expect(before.error).toContain("423 年 12 月 19 日");

    const onEpoch = computeTaiyiPan({ date: "0423-12-19", time: "12:00:00", style: 2, tn: 3 });
    expect(onEpoch.ok).toBe(true);
    expect(onEpoch.pan!.accNum).toBe(1);

    expect(extractTaiyiEpochRefusal(new AccumBeforeEpoch())).toContain("423 年 12 月 19 日");
    expect(extractTaiyiEpochRefusal({ reason: "accum_before_epoch", message: "书中起点之前" })).toBe("书中起点之前");
    expect(taiyiFailReason(new Error("太乙局的日计积日从公元 423 年 12 月 19 日起算"))).toContain("423 年");
    expect(taiyiFailReason(new Error("taiyi param error"))).toBe("本地太乙服务不可用");
  });
});

describe("v3.16.1 太乙择日扫描引擎与条件注册表 (taiyiZeriEngine)", () => {
  const anchor = () => scanPan("2026-01-01", "12:30:00", { tn: 0 });
  const ev = (type: string, params: Record<string, unknown>, pan?: any) => {
    const p = pan || anchor();
    return TAIYI_CONDITION_TYPES[type].evaluate(p, params, makeTaiyiZeriEvalCtx(p));
  };

  it("格局标签按《太乙局》更新，wenchang_taiyi_rel 前后一宫含正宫 {1,2,14,15}", () => {
    expect(TAIYI_GEJU_KINDS.find((k: any) => k.value === "yan")?.label).toBe("掩(客方与太乙同宫)");
    expect(TAIYI_GEJU_KINDS.find((k: any) => k.value === "qiu")?.label).toBe("囚(主方与太乙同宫)");
    expect(TAIYI_GEJU_KINDS.find((k: any) => k.value === "ge")?.label).toBe("格(客方冲太乙)");
    expect(TAIYI_GEJU_KINDS.find((k: any) => k.value === "dui")?.label).toBe("对(主方冲太乙)");
    expect(TAIYI_GEJU_KINDS.find((k: any) => k.value === "guan")?.label).toBe("关(主客之将同宫)");

    expect(ev("geju_kind", { values: ["ge"], mode: "with" }).pass).toBe(true);
    expect(ev("geju_kind", { values: ["yan", "po", "guan", "qiu", "dui", "ti", "xie", "ji"], mode: "with" }).pass).toBe(false);

    // 阴遁落宫不再翻对宫
    const p2 = scanPan("2026-07-01", "03:30:00", { tn: 0 });
    expect(p2.taiyiPalace).toBe("巽");
    expect(ev("geju_kind", { values: ["po"], mode: "with" }, p2).pass).toBe(true);
    expect(ev("wenchang_taiyi_rel", { who: "skyeyes", rel: "adjacent" }, p2).pass).toBe(true);

    const p2b = scanPan("2026-07-01", "09:30:00", { tn: 0 });
    expect(p2b.taiyiPalace).toBe("子");
    expect(ev("wenchang_taiyi_rel", { who: "skyeyes", rel: "adjacent" }, p2b).pass).toBe(false);
    expect(ev("geju_kind", { values: ["po"], mode: "with" }, p2b).pass).toBe(true);
    // 前后一宫含正宫(d=2 / d=14)
    expect(ev("wenchang_taiyi_rel", { who: "sf", rel: "adjacent" }, { taiyiPalace: "子", sf: "乾" }).pass).toBe(true);
    expect(ev("wenchang_taiyi_rel", { who: "sf", rel: "adjacent" }, { taiyiPalace: "子", sf: "艮" }).pass).toBe(true);
  });

  it("三日窗扫描区间与逐时辰真值恒等 + explainTaiyiAt", async () => {
    const leaf = newTaiyiLeaf("suan_parity");
    expect(taiyiLeafSummary(leaf)).toContain("主算");
    const tree = compileTaiyiTree({ kind: "group", joiner: "all", children: [leaf] });
    const res = await scanTaiyi({
      cfg: { startDate: "2026-01-01", startTime: "00:00", endDate: "2026-01-03", endTime: "23:59" },
      geoParams: GEO,
      options: { tn: 0 },
      tree,
    });
    expect(res.intervals.length).toBeGreaterThan(0);
    let mismatch = 0;
    for (let ms = Date.UTC(2026, 0, 1) - 8 * 3600e3; ms < Date.UTC(2026, 0, 4) - 8 * 3600e3; ms += 7200e3) {
      const d = new Date(ms + 8 * 3600e3);
      const ds = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
      const ts = `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}:00`;
      const truth = Boolean(evaluateTaiyiTree(tree, scanPan(ds, ts, { tn: 0 }), null, false).pass);
      const inRow = res.intervals.some((r: any) => ms >= r.startMs && ms < r.endMs);
      if (truth !== inRow) mismatch += 1;
    }
    expect(mismatch).toBe(0);

    const ex = explainTaiyiAt({ geoParams: GEO, options: { tn: 0 }, tree, t: "2026-01-01 12:30" });
    expect(ex.juText).toBe("阳遁六十七局");
    expect(ex.taiyiText).toBe("太乙子宫");
  });
});

describe("v3.16.1 三式合一太乙起点拒排保奇门六壬 (sanshiTaiyiRefusalKeepsOthers) + 盘面 SVG + 印占缓存版本", () => {
  const REASON = "太乙局的日计积日从公元 423 年 12 月 19 日（当年冬至前后）起算，这一天在它之前、书里没有积日；可改用金镜、统宗或淘金歌的日计，或换年计、月计、时计。";

  it("computeSanshiUnited 太乙 accum_before_epoch 时保留奇门与六壬，快照写明未排原因", () => {
    const res = computeSanshiUnited({
      date: "0423-12-18",
      time: "12:00:00",
      zone: "+08:00",
      lon: 116.4,
      lat: 39.9,
      options: { taiyiStyle: 2, taiyiAccum: 3 },
    });
    expect(res.ok).toBe(true);
    expect(res.dunjia).toBeTruthy();
    expect(res.liureng).toBeTruthy();
    expect(res.lrLayout).toBeTruthy();
    expect(res.taiyi).toBeNull();
    expect(res.taiyiUnavailable).toContain("423 年 12 月 19 日");
    expect(res.snapshot).toContain("【太乙】");
    expect(res.snapshot).toContain("未排：");
    expect(res.snapshot).toContain("【大六壬】");

    const okRes = computeSanshiUnited({
      date: "2026-03-30",
      time: "12:00:00",
      zone: "+08:00",
      lon: 116.4,
      lat: 39.9,
      options: { taiyiStyle: 2, taiyiAccum: 3 },
    });
    expect(okRes.ok).toBe(true);
    expect(okRes.taiyi).toBeTruthy();
    expect(okRes.taiyiUnavailable).toBeUndefined();
  });

  it("buildSanShiUnitedSnapshotText 太乙为空但给 taiyiUnavailable 时产出【太乙】未排段", () => {
    const base = computeSanshiUnited({
      date: "2026-03-30",
      time: "12:00:00",
      zone: "+08:00",
      lon: 116.4,
      lat: 39.9,
      options: { taiyiStyle: 3, taiyiAccum: 0 },
    });
    const text = buildSanShiUnitedSnapshotText({
      fields: {
        date: { value: { format: () => "0300-03-30" } },
        time: { value: { format: () => "12:00:00" } },
      },
      options: {},
      nongli: base.nongli,
      dunjia: base.dunjia,
      taiyi: null,
      taiyiUnavailable: REASON,
      keData: base.keData,
      sanChuan: base.sanChuan,
      lrLayout: base.lrLayout,
    });
    expect(text).toContain("【太乙】");
    expect(text).toContain(`未排：${REASON}`);
  });

  it("TaiyiBoardSvg 支持主参将/客参将、ge/dui 长虚线与 qiu/yan/guan 同宫描圈", () => {
    const pan = {
      taiyiPalace: "子",
      taiyiNum: 8,
      skyeyes: "午",
      sf: "子",
      homeGeneral: 8,
      homeGeneralPalace: "子",
      homeVGen: 4,
      homeVGenPalace: "卯",
      awayGeneral: 2,
      awayGeneralPalace: "午",
      awayVGen: 6,
      awayVGenPalace: "酉",
      palace16: [],
    };
    const geju = computeGeju(pan);
    const details = taiyiPalaceDetails(pan, 12, geju); // index 12 = 卯
    expect(details.roles).toContain("主参将");
    const { container } = render(<TaiyiBoardSvg pan={pan} showBoardMark gejuList={geju} />);
    const geLines = container.querySelectorAll('line[data-geju-kind="ge"], line[data-geju-kind="dui"]');
    expect(geLines.length).toBeGreaterThan(0);
    geLines.forEach((line) => expect(line.getAttribute("stroke-dasharray")).toBe("9 5"));
    const circles = container.querySelectorAll('circle[data-geju-kind="qiu"], circle[data-geju-kind="yan"], circle[data-geju-kind="guan"]');
    expect(circles.length).toBeGreaterThan(0);
  });

  it("INDIA_CHART_CACHE_REV 已升版以失效 v3.16.0 旧 Chara Dasha 缓存", () => {
    expect(INDIA_CHART_CACHE_REV).not.toBe("v314-tables-stage-1");
  });
});

describe("v3.16.1 域外节气兜底：奇门与金口诀按 jieqiAtDayStart 与交气时刻判 (jieqiFallbackOutOfDomain)", () => {
  const BC = (h: number, mi = 0) => ({ year: -500, month: 3, day: 10, hour: h, minute: mi });

  it("奇门 resolveCurrentJieqi 在本地节气表域外正确使用 jieqiAtDayStart 与 jieqiTime", () => {
    const mid = { jieqi: null, jiedelta: "立春后第20天", jieqiAtDayStart: "雨水", jieqiAtDayStartTime: "-500-02-19 03:12:00" };
    expect(resolveCurrentJieqi(mid, BC(10), null, "+08:00")).toBe("雨水");

    const dayOf = { jieqi: "春分", jieqiTime: "-500-03-24 14:30:00", jieqiAtDayStart: "惊蛰", jiedelta: "惊蛰后第15天" };
    expect(resolveCurrentJieqi(dayOf, BC(14, 29), null, "+08:00")).toBe("惊蛰");
    expect(resolveCurrentJieqi(dayOf, BC(14, 30), null, "+08:00")).toBe("春分");
    expect(resolveCurrentJieqi(dayOf, BC(18), null, "+08:00")).toBe("春分");

    expect(resolveCurrentJieqi({ jieqi: "春分", jieqiTime: "", jieqiAtDayStart: "惊蛰" }, BC(9), null, "+08:00")).toBe("春分");
    expect(resolveCurrentJieqi({ jieqi: null, jiedelta: "立春后第20天" }, BC(10), null, "+08:00")).toBe("立春");

    // 域内照走本地表，不被错误兜底带偏
    expect(resolveCurrentJieqi({ jieqiAtDayStart: "冬至", jiedelta: "立春后第20天" }, { year: 2026, month: 2, day: 25, hour: 12, minute: 0 }, null, "+08:00")).toBe("雨水");
  });

  it("金口诀 getYueJiang 在公元前盘上按中气换将正确落宫", () => {
    const wrap = (nongli: Record<string, unknown>, clockTime = "-500-03-10 10:00:00") => ({
      nongli: { clockTime, zone: "+08:00", ...nongli },
    });
    expect(getYueJiang(wrap({ jiedelta: "立春后第20天", jieqiAtDayStart: "雨水" }), "寅", "zhongqi", "+08:00")).toBe("亥");
    const dayOf = { jieqi: "春分", jieqiTime: "-500-03-10 14:30:00", jieqiAtDayStart: "惊蛰", jiedelta: "惊蛰后第15天" };
    expect(getYueJiang(wrap(dayOf, "-500-03-10 10:00:00"), "卯", "zhongqi", "+08:00")).toBe("亥");
    expect(getYueJiang(wrap(dayOf, "-500-03-10 15:00:00"), "卯", "zhongqi", "+08:00")).toBe("戌");
  });
});

describe("v3.16.1 太乙五轴流派、旧存案 shijiCoord 兼容与 AI 三式共享外圈星盘", () => {
  it("撤除 shijiCoord 后保留五轴，流派覆盖同步更新定目/始击/三将/布神表/分段行", () => {
    expect(Object.keys(DEFAULT_TAIYI_SCHOOL)).toEqual(["jishen", "wenchang", "keJianChen", "sanji", "youshen"]);
    expect((TAIYI_SCHOOL_OPTIONS as any).shijiCoord).toBeUndefined();
    expect(normalizeTaiyiSchool({ shijiCoord: "九宫", jishen: "顺" })).toEqual({ ...DEFAULT_TAIYI_SCHOOL, jishen: "顺" });
    expect(isDefaultSchool({ shijiCoord: "九宫" })).toBe(true);

    const base = {
      taiyiPalace: "艮", taiyiNum: 3, skyeyes: "乾", sf: "戌", jigod: "寅", hegod: "未", taishui: "午", se: "申",
      homeCal: 16, awayCal: 3, setCal: 22, homeGeneral: 6, awayGeneral: 3, setGeneral: 2,
      homeGeneralPalace: "酉", awayGeneralPalace: "艮", setGeneralPalace: "午",
      homeVGen: 8, awayVGen: 9, setVGen: 6,
      homeVGenPalace: "子", awayVGenPalace: "巽", setVGenPalace: "酉",
      kook: { num: 5, text: "陽遁五局" }, ganzhi: { year: "丙午" }, dateStr: "2026-06-22", tn: 0,
      sections: [
        { title: "太乙诸神", rows: [{ sourceKey: "文昌", label: "文昌", value: "乾" }, { sourceKey: "處境", label: "处境", value: "无" }] },
        { title: "断法", rows: [{ sourceKey: "推五將發不發", label: "五将", value: "五將發。" }, { sourceKey: "推多少以占勝負", label: "胜负", value: "主人勝。" }] },
      ],
    };
    const r = applyTaiyiSchool(base, { wenchang: "无重留" });
    expect(r.pan.skyeyes).toBe("亥");
    expect(r.pan.sf).toBe("乾");
    expect(r.overrides.has("sf")).toBe(true);
    expect(r.pan.palaceMarks.find((m: any) => m.label === "文昌")?.palace).toBe("亥");

    const sfPan = { taiyiPalace: "艮", sf: "艮", skyeyes: "申", homeGeneral: 6, homeGeneralPalace: "酉", awayGeneral: 3, awayGeneralPalace: "艮" };
    const patched = patchSchoolSections(base.sections, sfPan, new Set(["sf"]));
    expect(patched[0].rows[1].value).toBe("始击掩、客大将掩");
    expect(patched[1].rows[0].value).toBe("主将发;客将不发(始击掩、客大将掩)。");
  });

  it("旧 v3.16.0 存案中的 shijiCoord 可无损读回（savedTaiyiContext / sanshiCase / SanShiOptions）", () => {
    const legacySchool = { jishen: "default", wenchang: "default", keJianChen: "default", sanji: "default", youshen: "default", shijiCoord: "default" };
    const fiveAxisSchool = { jishen: "default", wenchang: "default", keJianChen: "default", sanji: "default", youshen: "default" };
    const params = {
      ...taiyiFixture.cases[0].params,
      options: { style: 3, tn: 0, sex: 1, timeBasis: "direct", after23NewDay: 1, lateZiHourUseNextDay: 1, gameTheory: 0 },
    };
    expect(stripLegacyTaiyiSchool(legacySchool)).toEqual(fiveAxisSchool);
    expect(taiyiCaseCalculationKey(params, "backend", legacySchool)).toBe(taiyiCaseCalculationKey(params, "backend", fiveAxisSchool));

    // v3.16.0 实存档案的 calculationKey 含 shijiCoord：读回必须兼容，但篡改有效轴仍拒收
    const legacyRawKey = canonicalSourceValue([{ ...params }, "backend", legacySchool]);
    const legacyCase = {
      kind: "taiyi",
      recordType: "case",
      params,
      result: taiyiFixture.cases[0].result,
      settings: { schema: "taiyi-case-v1", source: "backend", school: legacySchool, calculationKey: legacyRawKey },
    };
    expect(buildSavedTaiyiContext(legacyCase).status).toBe("ready");
    const tampered = { ...legacyCase, settings: { ...legacyCase.settings, school: { ...legacySchool, jishen: "逆" } } };
    expect(buildSavedTaiyiContext(tampered).status).toBe("missing");

    const cleanSanshi = sanshiCalculationOptions({ taiyiStyle: 3, taiyiSchool_shijiCoord: "九宫", taiyiSchool: legacySchool });
    expect(cleanSanshi.taiyiSchool_shijiCoord).toBeUndefined();
    expect(cleanSanshi.taiyiSchool).toEqual(fiveAxisSchool);

    const extras = initialSanshiExtras({ params: { options: { taiyiSchool_shijiCoord: "九宫", taiyiSchool_jishen: "逆" } } });
    expect(extras.taiyiSchool_shijiCoord).toBeUndefined();
    expect(extras.taiyiSchool_jishen).toBe("逆");

    const { container } = render(
      <SanShiOptions
        sex={1} setSex={() => {}} paiPanType={3} setPaiPanType={() => {}}
        school="转盘" setSchool={() => {}} qijuMethod="zhirun" setQijuMethod={() => {}}
        shuziReportNumber="" setShuziReportNumber={() => {}} taiyiStyle={3} setTaiyiStyle={() => {}}
        taiyiAccum={0} setTaiyiAccum={() => {}} timeAlg={0} setTimeAlg={() => {}}
        taiyiTimeBasis="direct" setTaiyiTimeBasis={() => {}}
        after23NewDay={1} setAfter23NewDay={() => {}} lateZiHourUseNextDay={1} setLateZiHourUseNextDay={() => {}}
        chartCategory="shi" setChartCategory={() => {}} faRelatedPeople="" setFaRelatedPeople={() => {}}
        guireng={2} setGuireng={() => {}} yueJiangMethod="zhongqi" setYueJiangMethod={() => {}}
        fenZhouYe="chenhun" setFenZhouYe={() => {}} question="" setQuestion={() => {}}
        extra={extras} setExtra={() => {}}
      />,
    );
    expect(container.textContent).not.toContain("始击坐标");
  });

  it("timepointSanshi 共享有效记录西占外圈星盘与 lrCastOverride，大六壬与八宫段月将一致", async () => {
    const source = buildQuickMountSource("event", {
      date: "2001-02-03",
      time: "04:05:06",
      zone: "+08:00",
      latitude: 39.9,
      longitude: 116.4,
      cityName: "北京",
      name: "三式共享星盘测试",
      gender: "female",
    }, "sanshi-shared-outer");
    source.params = { ...source.params, zodiacal: 1, options: { taiyiSchool_shijiCoord: "九宫", fenZhouYe: "yinshen" } };

    const calendar = {
      nongli: { birth: "2001-02-03 03:36:54", year: "辛巳", yearJieqi: "庚辰", month: "正月", day: "十一", time: "壬寅", monthGanZi: "己丑", dayGanZi: "丁酉", jiedelta: "小寒后第29天" },
      fourColumns: { year: { ganzi: "庚辰" }, month: { ganzi: "己丑" }, day: { ganzi: "丁酉" }, time: { ganzi: "壬寅" } },
      xun: { 旬首: "甲子", 旬空: "戌亥" },
      gods: {},
      godsYear: { taisui1: {} },
      godsMonth: {},
      godsGan: {},
      godsZi: {},
    };
    // 故意让六壬内部整宫回归盘(Sagittarius->寅)与记录恒星外圈盘(Capricorn->丑)太阳宫不同，验证两者统一采用有效 outerChart
    const tropicalChart = { isDiurnal: true, objects: [{ id: "Sun", sign: "Sagittarius", lon: 267, signlon: 27, ra: 265, house: 11 }, { id: "Asc", sign: "Aquarius", lon: 309, ra: 31, eastPointLon: 309 }] };
    const siderealChart = { isDiurnal: false, objects: [{ id: "Sun", sign: "Capricorn", lon: 295, signlon: 25, ra: 294, house: 12 }, { id: "Asc", sign: "Aquarius", lon: 309, ra: 31, eastPointLon: 309 }] };

    vi.mocked(calculateChartNative).mockImplementation(async ({ kind, name }: any) => {
      if (kind === "astrology") {
        return { result: { chart: name === "三式起课星盘" ? siderealChart : tropicalChart } };
      }
      if (kind === "taiyi") {
        return { result: { ...taiyiFixture.cases[0].result, dateStr: "2001-02-03", timeStr: "04:05:06", clockTime: "2001-02-03 04:05:06", calculationTime: "2001-02-03 04:05:06" } };
      }
      if (kind === "ziwei") return { result: {} };
      return { result: { liureng: calendar } };
    });

    const outcome = await buildTimepointSanshiContext(source);
    expect(outcome.status, outcome.content).toBe("ready");
    const sections = parseSnapshotSections(outcome.content);
    // 太阳 Capricorn -> 月将丑，时支寅 -> 寅上见丑（正东震宫 / 东北艮宫的寅支天盘应为丑）
    const genLines = sections["东北艮宫"] || [];
    const yinIdx = genLines.findIndex((ln: string) => ln.includes("寅"));
    expect(yinIdx).toBeGreaterThanOrEqual(0);
    // 八宫与大六壬共享同一月将「丑」，而非回落到 tropicalChart 的「寅」
    expect(outcome.content).toContain("月将：丑");
    expect(genLines.join("\n")).toContain("六壬：天盘：丑");
  });
});
