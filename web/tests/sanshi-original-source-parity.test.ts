import { describe, expect, it } from "vitest";
import { sha256 as sha, occurrences, undoNormalizations, bodyOf } from "./helpers/vendoredSourceParity";
import { restoreProjectDisplaySource } from "./helpers/restoreProjectDisplaySource";
import { restoreV3161Source } from "./helpers/restoreV3161Source";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import oracle from "./fixtures/sanshi-original-source-oracle.json";
import sourceAdaptations from "./fixtures/sanshi-v315-source-adaptations.json";
import * as Core from "../src/platform/sanshi/sanshiUnitedCore.js";
import * as Sections from "../src/platform/sanshi/sanshiSnapshotSections.js";
import * as LiuRengSlice from "../src/platform/sanshi/liuRengSnapshotSlice.js";
import * as TaiyiSlice from "../src/platform/sanshi/taiyiSnapshotSlice.js";
import * as ZiweiSlice from "../src/platform/sanshi/sanShiZiWeiSihuaSlice.js";
import * as ZiWeiHelper from "../src/platform/sanshi/ziWeiHelperSlice.js";
import * as ZWConstSlice from "../src/platform/sanshi/zwConstSihuaSlice.js";
import * as ZiweiSchools from "../src/platform/sanshi/ziweiSchools.js";
import * as AstroHelper from "../src/platform/sanshi/astroHelper.js";
import * as PlanetHouse from "../src/platform/sanshi/planetHouseInfo.js";
import * as TaiyiCore from "../src/platform/sanshi/core/TaiYiCore.js";
import { calcDunJia, buildLocalJieqiYearSeed } from "../src/platform/qimen/DunJiaCalc.js";
import { computeTaiyiPan } from "../src/platform/taiyi/compute";
import { buildLiuRengReferenceBundle } from "../src/platform/liureng/liurenReference.js";

/**
 * 三式合一逐字移植验收：
 *  1. 随包文件来源校验 —— 头记录原版路径 + 原版（整文件 / 区间）sha256；剥头后正文
 *     （整文件副本再逆向回放 import 归一化）必须与原版逐字节一致；
 *  2. 金标回放 —— 605 组原版输出（三式起局 + 合参快照 + 外圈/六壬/太乙派生 + 流派开关 + 边界）
 *     逐一比对；金标由 scripts/generate-sanshi-oracle.cjs 用原版区间正文独立执行产出。
 */
type Op = { from: string; to: string; count: number };

const META = (oracle as any).meta as any;
const FILES = META.files as Record<string, any>;
const CHARTS = (oracle as any).charts as Record<string, any>;
const CASES = (oracle as any).cases as Array<any>;
const ROOT = path.resolve(process.cwd(), "src/platform/sanshi");
const currentTianJiangShort = { 朱雀: "雀", 天乙: "天", 天乙贵人: "天", 太乙: "太", "": "—" };
// The old capture predates defaulting these controls from global setup.
const historicalQimenDayBoundary = { after23NewDay: 0, lateZiHourUseNextDay: 1 };

function restoreHistoricalSource(bytes: Buffer, source: {
  beforeSha256: string;
  afterSha256: string;
  operations: Array<{ start: number; from: string; to: string }>;
}): Buffer {
  expect(sha(bytes), "3.15 适配后的文件").toBe(source.afterSha256);
  let restored = bytes;
  for (const { start, from, to } of [...source.operations].reverse()) {
    const changed = Buffer.from(to);
    expect(restored.subarray(start, start + changed.length).equals(changed)).toBe(true);
    restored = Buffer.concat([restored.subarray(0, start), Buffer.from(from), restored.subarray(start + changed.length)]);
  }
  expect(sha(restored), "适配前原样恢复").toBe(source.beforeSha256);
  return restored;
}

// ───────────────────────── 金标回放 ─────────────────────────
function fakeField(date: string, time: string) {
  const format = (f: string) => {
    if (f === "YYYY-MM-DD") return date;
    if (f === "HH:mm:ss") return time;
    if (f === "HH:mm") return time.slice(0, 5);
    if (f === "YYYY") return date.slice(0, 4);
    return `${date} ${time}`;
  };
  return { date: { value: { format } }, time: { value: { format } } };
}

/** 与生成器同口径：raw = 原样星历盘；缺省 = 并 nongli（缺 isDiurnal 时视为昼）。 */
function chartOf(args: any): any {
  if (!args || !args.chartKey) return null;
  const base = CHARTS[args.chartKey];
  if (args.chartMode === "raw") return base;
  return { ...base, nongli: args.nongli, isDiurnal: args.isDiurnal === undefined ? true : args.isDiurnal };
}

function panFor(args: any, taiyiOptions?: any) {
  const fields = fakeField(args.date, args.time);
  const qimenOptions = { ...Core.QIMEN_OPTIONS, ...historicalQimenDayBoundary,
    ...(args.qimenOptions || {}), timeAlg: 1 };
  const dunjia = calcDunJia(fields, args.nongli, qimenOptions, { year: Number(String(args.date).slice(0, 4)), isDiurnal: true });
  const res = computeTaiyiPan({ date: args.date, time: args.time, ...(taiyiOptions || { style: 3, tn: 0 }) });
  return { fields, dunjia, taiyi: res && res.ok ? res.pan : null };
}

function snapshotPayload(args: any) {
  const taiyiOptions = args.taiyiOptions || { style: 3, tn: 0 };
  const { fields, dunjia, taiyi } = panFor(args, taiyiOptions);
  const lrOpts = args.lrOptions || {};
  const castOverride = args.lrOptionLabel ? Core.buildSanshiLiuRengCastOverride(chartOf(args), lrOpts) : null;
  const chartObj = chartOf(args);
  const lrLayout = Core.buildLiuRengLayout(chartObj, 2, castOverride);
  const keData = Core.buildKeData(lrLayout, chartObj);
  const sanChuan = Core.buildSanChuan(lrLayout, keData.raw, chartObj, castOverride);
  const liureng = {
    nongli: args.nongli,
    nianMing: args.nongli.year.slice(1),
    yue: lrLayout ? lrLayout.yue : "",
    timezi: lrLayout ? lrLayout.timezi : "",
    guizi: lrLayout ? lrLayout.guizi : "",
    fourColumns: dunjia.ganzhi,
  };
  let liurengRefBundle = null;
  try {
    liurengRefBundle = buildLiuRengReferenceBundle(liureng, chartObj, 2, null, castOverride);
  } catch {
    liurengRefBundle = null;
  }
  const outerData = args.coord ? Core.buildOuterData(CHARTS[args.chartKey], args.coord) : null;
  return Core.buildSanShiUnitedSnapshotText({
    fields,
    options: args.options || {},
    nongli: args.nongli,
    liureng,
    dunjia,
    taiyi,
    keData,
    sanChuan,
    lrLayout,
    liurengRefBundle,
    outerData,
    guirengType: 2,
    liurengChartForLr: chartObj,
    lrCastOverride: castOverride,
    lrCastOpts: args.lrOptionLabel ? Core.pickSanshiLiurengCastOpts(lrOpts, args.nongli) : null,
    liurengRunYear: null,
    ziweiSihua: null,
  });
}

/** 面板口径（与 web/src/platform/sanshi/compute.ts 的装配逐行同序）。 */
function panelPayload(args: any) {
  const fields = fakeField(args.date, args.time);
  const qimenOptions = { ...Core.QIMEN_OPTIONS, ...historicalQimenDayBoundary, guireng: 2, sex: 1, timeAlg: 0 };
  const seedYear = Number(String(args.date).slice(0, 4));
  const jieqiYearSeeds: Record<number, unknown> = {};
  [seedYear - 1, seedYear, seedYear + 1].forEach((y) => {
    const seed = buildLocalJieqiYearSeed(y, "+08:00");
    if (seed) jieqiYearSeeds[y] = seed;
  });
  const dunjia = calcDunJia(fields, args.nongli, qimenOptions, { year: seedYear, jieqiYearSeeds, isDiurnal: undefined });
  const taiyiRes = computeTaiyiPan({ date: args.date, time: args.time, style: 3, tn: 0, sex: 1 });
  const lrNongli = Core.buildLrNongli(args.nongli, dunjia);
  const chartForLr = { ...CHARTS[args.chartKey], nongli: lrNongli };
  const lrCastOverride = Core.buildSanshiLiuRengCastOverride(chartForLr, { guireng: 2 });
  const lrLayout = Core.buildLiuRengLayout(chartForLr, 2, lrCastOverride);
  const keData = Core.buildKeData(lrLayout, chartForLr);
  const sanChuan = Core.buildSanChuan(lrLayout, keData.raw, chartForLr, lrCastOverride);
  const liureng = {
    nongli: lrNongli,
    nianMing: args.nongli.year.slice(1),
    yue: lrLayout ? lrLayout.yue : "",
    timezi: lrLayout ? lrLayout.timezi : "",
    guizi: lrLayout ? lrLayout.guizi : "",
    fourColumns: dunjia.ganzhi,
  };
  let liurengRefBundle = null;
  try {
    liurengRefBundle = buildLiuRengReferenceBundle(liureng, chartForLr, 2, null, lrCastOverride);
  } catch {
    liurengRefBundle = null;
  }
  const outerData = Core.buildOuterData(CHARTS[args.chartKey], "ecliptic");
  return Core.buildSanShiUnitedSnapshotText({
    fields,
    options: { guireng: 2 },
    nongli: args.nongli,
    displaySolarTime: "",
    liureng,
    dunjia,
    taiyi: taiyiRes && taiyiRes.ok ? taiyiRes.pan : null,
    keData,
    sanChuan,
    lrLayout,
    liurengRefBundle,
    outerData,
    guirengType: 2,
    liurengChartForLr: chartForLr,
    lrCastOverride,
    lrCastOpts: Core.pickSanshiLiurengCastOpts({ guireng: 2 }, lrNongli),
    liurengRunYear: null,
    ziweiSihua: null,
  });
}

function runCase(item: any): any {
  const A = item.args[0] || {};
  switch (item.fn) {
    case "buildSanShiUnitedSnapshotText": {
      if (A.mode === "empty-object") return Core.buildSanShiUnitedSnapshotText({});
      if (A.mode === "null") return Core.buildSanShiUnitedSnapshotText(null);
      if (A.mode === "no-keData") {
        const { fields, dunjia, taiyi } = panFor(A);
        return Core.buildSanShiUnitedSnapshotText({ fields, options: {}, nongli: A.nongli, dunjia, taiyi, liureng: null, keData: null, sanChuan: null, lrLayout: null });
      }
      if (A.panel) return panelPayload(A);
      return snapshotPayload(A);
    }
    case "buildLiuRengLayout":
      return Core.buildLiuRengLayout(chartOf(A), A.guireng, null);
    case "buildKeData": {
      const chart = chartOf(A);
      return Core.buildKeData(Core.buildLiuRengLayout(chart, A.guireng, null), chart);
    }
    case "buildSanChuan": {
      const chart = chartOf(A);
      const castOverride = A.lrOptionLabel ? Core.buildSanshiLiuRengCastOverride(chart, A.lrOptions) : null;
      const layout = Core.buildLiuRengLayout(chart, A.guireng === undefined ? 2 : A.guireng, castOverride);
      const keData = Core.buildKeData(layout, chart);
      return Core.buildSanChuan(layout, keData.raw, chart, castOverride);
    }
    case "buildOuterData":
      return Core.buildOuterData(A.chartKey ? CHARTS[A.chartKey] : null, A.coord || "ecliptic");
    case "getOuterChartKey":
      return Core.getOuterChartKey(A.chartKey ? { chart: CHARTS[A.chartKey] } : null);
    case "getChartYue":
      return Core.getChartYue(A.chartKey ? CHARTS[A.chartKey] : null);
    case "extractIsDiurnalFromChartWrap":
      return Core.extractIsDiurnalFromChartWrap(A.chartKey ? { chart: { ...CHARTS[A.chartKey], isDiurnal: A.isDiurnal } } : null);
    case "getOuterLabelLayout":
      return Core.getOuterLabelLayout(A.branch, A.houseFont);
    case "getOuterStarsLayout":
      return Core.getOuterStarsLayout(A.branch, A.starFont);
    case "padOuterStarsRow":
      return Core.padOuterStarsRow(A.row, A.perRow, A.rowJustify);
    case "buildPillarFromPan":
      return A.missing
        ? Core.buildPillarFromPan(null, A.key)
        : Core.buildPillarFromPan({ ganzhi: { year: "丙午", month: "癸巳", day: "戊戌", time: "庚申" } }, A.key);
    case "computeSanshiXun":
      return Core.computeSanshiXun(A.pan);
    case "buildSanshiWeakSolid":
      return Core.buildSanshiWeakSolid(A.pan);
    case "buildShenShaMap":
      return Core.buildShenShaMap(A.input);
    case "shortTianJiang":
      return Core.shortTianJiang(A.name);
    case "splitGanZhi":
      return Core.splitGanZhi(A.gz);
    case "getGanzhiParts":
      return Core.getGanzhiParts(A.gz);
    case "fmtDirect":
      return Core.fmtDirect(fakeField(A.date, A.time));
    case "fmtSolar":
      return Core.fmtSolar(fakeField(A.date, A.time), { realSunTime: A.nongli.birth }, A.nongli, A.nongli.birth);
    case "fmtLunar":
      return Core.fmtLunar(A.nongli);
    case "clamp":
      return Core.clamp(A.val, A.min, A.max);
    case "safe":
      return Core.safe(A.nullish ? undefined : A.v, A.d);
    case "toQimenMeaningTip":
      return Core.toQimenMeaningTip(A.tip);
    case "buildOuterHouseMeaningTip":
      return Core.buildOuterHouseMeaningTip(A.houses);
    case "buildOuterBranchMeaningTip":
      return Core.buildOuterBranchMeaningTip(A.branch);
    case "buildOuterStarMeaningTip":
      return Core.buildOuterStarMeaningTip(A.star);
    case "pickSanshiLiurengCastOpts":
      return Core.pickSanshiLiurengCastOpts({ ...(A.lrOptions || {}), solarYear: 2026 }, A.nongli);
    case "buildSanshiLiuRengCastOverride":
      return A.missing
        ? Core.buildSanshiLiuRengCastOverride(null, {})
        : Core.buildSanshiLiuRengCastOverride({ ...CHARTS[A.chartKey], nongli: { ...A.nongli }, isDiurnal: true }, A.lrOptions);
    case "parseSnapshotSections":
      return Sections.parseSnapshotSections(A.text);
    case "buildSanShiZiweiSihuaSnapshotLines":
      return ZiweiSlice.buildSanShiZiweiSihuaSnapshotLines(null, 0, 0);
    case "getLayerSihua":
      return A.missing === "no-gan" ? ZiWeiHelper.getLayerSihua({ houses: [] }, "") : ZiWeiHelper.getLayerSihua(null, "甲");
    case "getYueJiangByMethod":
      return LiuRengSlice.getYueJiangByMethod(CHARTS[A.chartKey], A.method, 2026);
    case "buildLiuRengSnapshotText": {
      const chartObj = chartOf(A);
      const liureng = {
        nongli: A.nongli,
        nianMing: A.nongli.year.slice(1),
        yue: Core.getChartYue(chartObj),
        timezi: A.nongli.time.slice(1),
        guizi: "未",
        fourColumns: {
          year: { ganzi: A.nongli.year },
          month: { ganzi: A.nongli.monthGanZi },
          day: { ganzi: A.nongli.dayGanZi },
          time: { ganzi: A.nongli.time },
        },
      };
      return LiuRengSlice.buildLiuRengSnapshotText(null, liureng, { year: "丙午", age: 26 }, chartObj, A.guireng, "", 1, { castMethod: "zheng" });
    }
    case "buildTaiyiSnapshotText": {
      const res = computeTaiyiPan({ date: A.date, time: A.time, ...(A.taiyiOptions || {}) });
      if (!res.ok) throw Error(`太乙盘缺失: ${res.error}`);
      return TaiyiSlice.buildTaiyiSnapshotText(res.pan);
    }
    case "SANSHE_QIMEN_OPTIONS":
      return Core.QIMEN_OPTIONS;
    case "SANSHE_PAGE_SETTINGS":
      return Object.keys(Core.SANSHI_PAGE_SETTINGS || {});
    case "SANSHE_LAYOUT_TABLES":
      return {
        outer: Core.OUTER_RING_LAYOUT,
        lr: Core.LIU_RENG_RING_LAYOUT,
        qimen: Core.QIMEN_RING_POSITIONS,
        cornerPalaces: Array.from(Core.QIMEN_CORNER_PALACES || []),
        weakSolid: Core.WEAK_SOLID_POS,
      };
    case "SANSHE_SECTION_TITLES":
      return { taiyi: Sections.SANSHI_TAIYI_SECTION_TITLES, qimen: Sections.SANSHI_QIMEN_EXTRA_SECTIONS, liureng: Sections.SANSHI_LIURENG_DUANGUA_SECTIONS };
    case "TAIYI_CORE_REEXPORT":
      return { styles: TaiyiCore.TAIYI_STYLE_OPTIONS, accums: TaiyiCore.TAIYI_ACCUM_OPTIONS };
    case "ASTRO_HELPER_SPLIT_DEGREE":
      return [AstroHelper.splitDegree(13.85), AstroHelper.splitDegree(-0.5), AstroHelper.splitDegree(359.999)];
    case "PLANET_HOUSE_INFO":
      return [
        PlanetHouse.appendPlanetHouseInfo("太阳", { house: 3, ruler: "太阳" }, { showHouse: 1, showRuler: 1 }),
        PlanetHouse.appendPlanetHouseInfo("月亮", { house: 3 }, { showHouse: 0, showRuler: 0 }),
      ];
    case "ZIWEI_SCHOOLS_TABLE":
      return { base: ZiweiSchools.SIHUA_BASE, zhongzhou: ZiweiSchools.sihuaTable("zhongzhou"), quanshu: ZiweiSchools.sihuaTable("quanshu") };
    case "ZWCONST_ACTIVE_SIHUA":
      return { active: ZWConstSlice.getActiveSiHuaGan()["庚"], hua: ZWConstSlice.SiHua.hua };
    default:
      throw Error(`金标含未知 fn：${item.fn}`);
  }
}

describe("三式合一 · 原版源码逐字移植", () => {
  it.each(Object.entries(currentTianJiangShort))(
    "当前原版六壬天将缩写 %s 为 %s",
    (name, short) => expect(Core.shortTianJiang(name)).toBe(short),
  );

  it("随包文件：头记录来源 + 原版 sha256；剥头后正文（逆向归一化）与原版/区间逐字节一致", async () => {
    const names = Object.keys(FILES).sort();
    expect(names.length).toBe(11);
    for (const name of names) {
      const entry = FILES[name];
      const file = path.join(ROOT, name);
      if (name === "ziweiSchools.js") {
        const shim = (await readFile(file, "utf8")).replace(/\r\n/g, "\n");
        expect(shim, `${name} 必须为规范重导出 shim`).toBe('export * from "../zeri/ziweiSchools.js";\n');
        const zeriOracle = JSON.parse(
          await readFile(path.resolve(process.cwd(), "tests/fixtures/zeri-original-source-oracle.json"), "utf8"),
        );
        expect(zeriOracle.meta.files["ziweiSchools.js"].originalSha256, `${name} 原版 sha256 与 zeri 一致`).toBe(entry.originalSha256);
        continue;
      }
      if (name === "astroHelper.js") {
        const shim = (await readFile(file, "utf8")).replace(/\r\n/g, "\n");
        expect(shim, `${name} 必须为规范重导出 shim`).toBe('export { splitDegree } from "../suzhan/astroHelper.js";\n');
        const suzText = await readFile(path.resolve(ROOT, "../suzhan/astroHelper.js"), "utf8");
        const start = suzText.indexOf("export function splitDegree");
        expect(start, "suzhan/astroHelper.js 必须导出 splitDegree").toBeGreaterThanOrEqual(0);
        const normalized = suzText.slice(start).replace(/\r?\n/g, "\r\n").replace(/\r\n$/, "\r\r\n");
        expect(sha(normalized), `${name} 切片正文必须与原版一致`).toBe(entry.bodySha256);
        continue;
      }
      const active = restoreV3161Source(await readFile(file), file);
      const adaptation = name === "sanshiUnitedCore.js" ? sourceAdaptations
        : name === "sanShiZiWeiSihuaSlice.js" ? sourceAdaptations.sihuaLabel
        : name === "liuRengSnapshotSlice.js" ? sourceAdaptations.liuRengQizhengYue : null;
      const bytes = restoreProjectDisplaySource(adaptation ? restoreHistoricalSource(active, adaptation) : active, file);
      expect(sha(bytes), `${name} 落盘 sha256 与 fixture 不符`).toBe(entry.vendoredSha256);
      const text = bytes.toString("utf8");
      expect(text.startsWith(META.headerBegin), `${name} 必须带来源头`).toBe(true);
      expect(text.includes(entry.source), `${name} 头部必须记录原版路径`).toBe(true);
      expect(text.includes(entry.originalSha256), `${name} 头部必须记录原版 sha256`).toBe(true);
      const body = bodyOf(text, META.bodyMark, name);
      expect(sha(body), `${name} 正文正文域 sha256`).toBe(entry.bodySha256);
      if (entry.kind === "whole") {
        const original = undoNormalizations(body, (entry.normalizations || []) as Op[], name, false);
        expect(sha(Buffer.from(original, "utf8")), `${name} 正文还原后必须与原版逐字节一致`).toBe(entry.originalSha256);
      } else {
        expect(entry.regions.length, `${name} 必须登记区间`).toBeGreaterThan(0);
        for (const region of entry.regions) {
          expect(region.sha256, `${name} 区间 ${region.startLine}-${region.endLine} 缺 sha256`).toMatch(/^[0-9a-f]{64}$/);
          expect(region.endLine).toBeGreaterThanOrEqual(region.startLine);
        }
        expect((entry.normalizations || []).length, `${name} 切片型正文不得有正文内归一化`).toBe(0);
      }
    }
  });

  it("目录内所有 .js 文件都已在 fixture 登记（无匿名副本）", async () => {
    const listed = (await readdir(ROOT, { recursive: true } as any))
      .map((f) => String(f).replace(/\\/g, "/"))
      .filter((f) => f.endsWith(".js"))
      .sort();
    expect(listed).toEqual(Object.keys(FILES).sort());
  });

  it("金标 ≥300 例、无异常例，覆盖三式起局与合参全部纯函数", () => {
    expect(CASES.length).toBeGreaterThanOrEqual(300);
    const errored = CASES.filter((item) => item.expected && typeof item.expected === "object" && (item.expected as any).__error);
    expect(errored.map((item) => `${item.fn}: ${(item.expected as any).__error}`)).toEqual([]);
    const fns = Array.from(new Set(CASES.map((item) => item.fn)));
    for (const required of [
      "buildSanShiUnitedSnapshotText", "buildLiuRengLayout", "buildKeData", "buildSanChuan",
      "buildOuterData", "computeSanshiXun", "buildSanshiWeakSolid", "buildShenShaMap",
      "buildSanshiLiuRengCastOverride", "pickSanshiLiurengCastOpts", "getOuterLabelLayout",
      "getOuterStarsLayout", "getYueJiangByMethod", "buildLiuRengSnapshotText", "buildTaiyiSnapshotText",
      "parseSnapshotSections", "getLayerSihua", "buildSanShiZiweiSihuaSnapshotLines",
    ]) {
      expect(fns, `金标必须覆盖 ${required}`).toContain(required);
    }
  });

  it("全部 605 组原版输出逐字段一致", () => {
    expect(CASES.length).toBe(605);
    let index = 0;
    for (const item of CASES) {
      index += 1;
      const actual = runCase(item);
      const name = item.fn === "shortTianJiang" ? item.args[0].name as keyof typeof currentTianJiangShort : undefined;
      const expected = name != null && Object.hasOwn(currentTianJiangShort, name)
        ? currentTianJiangShort[name] : item.expected;
      expect(actual, `第 ${index} 例（${item.fn}）`).toEqual(expected);
    }
  });
});
