import { describe, expect, it } from "vitest";
import oracle from "./fixtures/astro-classical-original-source-oracle.json";
import layersV314 from "./fixtures/acg-layers-v314.json";
import * as CD from "../src/renderers/astroClassical/astroClassicalDerived.js";
import * as DC from "../src/renderers/astroClassical/dispositorChain.js";
import * as WR from "../src/renderers/astroClassical/wholeSignRulers.js";
import * as AM from "../src/renderers/astroClassical/almuten.js";
import * as CF from "../src/renderers/astroClassical/chartFacts.js";
import * as LF from "../src/renderers/astroClassical/lifespanEngine.js";
import * as DODECA from "../src/renderers/astroClassical/dodeca";

/**
 * 古典页关键纯函数 · 原版金标（291 例）。
 *
 * 金标由 scripts/generate-astro-classical-oracle.cjs 用 esbuild **直接执行未改动的原版模块**
 * 冻结：computeEminence / computePredominator（含 dynamicalDivisions 与界主派）/ computeSevenRays /
 * deriveDerivedHouseRows / buildBands / obliqueAscensions / currentBandIndex / parseLat / readLatDeg /
 * themaPositions / 主宰链 computeDispositors / wholeSignRulers 两表 / termRulerForVariant 五档界系 /
 * buildFacts+runLifespan 三取主法 / 十二分度 dodecaLon+signOf（函数体逐字提取自原版 AstroDodeca.js）。
 */

const cases = (oracle.cases as any[]).filter(Boolean);

function jsonSafe(value: unknown): any {
  return value === undefined ? null : JSON.parse(JSON.stringify(value));
}

/** 首个差异的路径 + 两侧取值（金标失败时便于定位）。 */
function firstDiff(expected: any, actual: any, at = "$"): string {
  if (typeof expected !== typeof actual) return `${at}: 类型 expected=${typeof expected} actual=${typeof actual}`;
  if (expected === null || actual === null || typeof expected !== "object") {
    return JSON.stringify(expected) === JSON.stringify(actual) ? "" : `${at}: expected=${JSON.stringify(expected)} actual=${JSON.stringify(actual)}`;
  }
  const keys = new Set([...Object.keys(expected), ...Object.keys(actual)]);
  for (const k of keys) {
    const d = firstDiff(expected[k], actual[k], `${at}.${k}`);
    if (d) return d;
  }
  return "";
}

function runCase(item: any): any {
  switch (item.fn) {
    case "computeEminence":
      return CD.computeEminence(item.chart);
    case "computePredominator:default":
      return CD.computePredominator(item.chart, {});
    case "computePredominator:dynamical":
      return CD.computePredominator(item.chart, {
        busyPlaces: [1, 4, 5, 7, 10, 11], dynamicalDivisions: 1, domicileMasterMethod: "bound",
        termsVariant: 3, geminiBoundEmended: 0,
      });
    case "computePredominator:night-bound":
      return CD.computePredominator(item.chart, {
        busyPlaces: [1, 4, 7, 10], dynamicalDivisions: 0, domicileMasterMethod: "bound", termsVariant: 1,
      });
    case "computePredominator:night-default":
      return CD.computePredominator(item.chart, undefined);
    case "computeSevenRays:equal":
      return CD.computeSevenRays(item.chart, "equal");
    case "computeSevenRays:weighted":
      return CD.computeSevenRays(item.chart, "weighted");
    case "deriveDerivedHouseRows":
      return CD.deriveDerivedHouseRows(item.chart, item.base);
    case "buildBands":
      return CD.buildBands();
    case "obliqueAscensions":
      return CD.obliqueAscensions(item.lat);
    case "currentBandIndex":
      return CD.currentBandIndex(CD.buildBands(), item.lat);
    case "parseLat":
      return CD.parseLat(item.raw);
    case "readLatDeg:params":
      return CD.readLatDeg(item.chart, null);
    case "readLatDeg:fields":
      return CD.readLatDeg({ params: {} }, { lat: { value: item.raw } });
    case "toSiderealHour":
      return CD.toSiderealHour(item.asc);
    case "themaPositions":
      return CD.themaPositions();
    case "computeDispositors": {
      const res = DC.computeDispositors(item.objects);
      return { ...res, finals: [...res.finals] };
    }
    case "buildWholeSignRulerRows":
      return WR.buildWholeSignRulerRows(item.chart);
    case "buildHouseSystemRulerRows":
      return WR.buildHouseSystemRulerRows(item.chart);
    case "resolveHouseSystem":
      return WR.resolveHouseSystem(item.chart, null);
    case "resolveHouseSystem:fields":
      return WR.resolveHouseSystem(item.chart, { hsys: { value: item.fieldsHsys } });
    case "termRulerForVariant":
      return AM.termRulerForVariant(item.lon, { termsVariant: item.termsVariant, isDiurnal: item.isDiurnal });
    case "buildFacts":
      return CF.buildFacts(item.chart, item.opts || {});
    case "buildFacts:solarOrbs":
      return CF.buildFacts(item.chart, item.opts);
    case "runLifespan":
      return LF.runLifespan(CF.buildFacts(item.chart, {}), { method: item.method });
    case "dodecaLon":
      return DODECA.dodecaLon(item.lon);
    case "dodecaSignOf":
      return DODECA.signOf(item.lon);
    default:
      throw new Error(`未知金标 fn: ${item.fn}`);
  }
}

describe("古典页纯函数 · 原版逐字金标", () => {
  it("fixture 覆盖 291 例且无生成期错误", () => {
    expect(cases.length).toBe(291);
    expect(cases.filter((c) => c.expected && c.expected.__error)).toEqual([]);
  });

  it("全部金标逐例与原版输出一致", () => {
    const mismatches: string[] = [];
    for (const item of cases) {
      let actual: any;
      try {
        actual = jsonSafe(runCase(item));
      } catch (error: any) {
        actual = { __error: String(error && error.message ? error.message : error) };
      }
      // The shared sixth climate name was corrected in v3.14. Its complete
      // current table is independently captured from that reference version.
      const expected = item.fn === 'buildBands' ? layersV314.bands : item.expected;
      if (JSON.stringify(actual) !== JSON.stringify(expected)) {
        mismatches.push(`${item.fn} ${JSON.stringify(item.label ?? item.lon ?? item.raw ?? item.base ?? item.asc ?? "")} → ${firstDiff(expected, actual)}`);
      }
    }
    expect(mismatches.slice(0, 10)).toEqual([]);
  });

  it("关键锚点（金标样例抽查）", () => {
    // 主宰链：七政各归本垣 → 各链长度为 1、七政皆终极主宰、无互容环。
    const rich = (cases.find((c) => c.fn === "computeDispositors" && c.label === "rich"))!;
    expect(rich.expected.chains.sun).toEqual(["sun"]);
    expect([...rich.expected.finals].sort()).toEqual(["jupiter", "mars", "mercury", "moon", "saturn", "sun", "venus"]);
    expect(rich.expected.loops).toEqual([]);
    // 互容环：白羊-天蝎-狮子-... 整链成环（日↔火、月↔金），去重后恰两环。
    const loop = (cases.find((c) => c.fn === "computeDispositors" && c.label === "loop"))!;
    expect(loop.expected.loops).toEqual([["sun", "mars"], ["moon", "venus"]]);
    // 残缺盘：只认给到的星（不补造）。
    const partial = (cases.find((c) => c.fn === "computeDispositors" && c.label === "partial"))!;
    expect(Object.keys(partial.expected.chains).sort()).toEqual(["mars", "moon", "sun", "venus"]);

    // 气候带：31.2N（杭州）归入第 3 带亚历山大。
    const band = (cases.find((c) => c.fn === "currentBandIndex" && c.lat === 31.2))!;
    expect(band.expected).toBe(2);

    // 斜升时度：各座之和恒 360。
    const asc = (cases.find((c) => c.fn === "obliqueAscensions" && c.lat === 51.5))!;
    const sum = (asc.expected as number[]).reduce((a, b) => a + b, 0);
    expect(Math.abs(sum - 360)).toBeLessThan(1e-6);

    // 显赫计分：昼盘富盘 = 7 分「显著」（≥8 显赫 / 6-7 显著 / 3-5 平凡 / <3 暗晦）。
    const em = (cases.find((c) => c.fn === "computeEminence" && c.label === "day"))!;
    expect(em.expected.total).toBe(7);
    expect(em.expected.level).toBe("显著");
    // 显赫五项计分行的权重与要素由原版单源给出（不另写一份）。
    expect(em.expected.rows.map((r: any) => [r.key, r.score])).toEqual([
      ["lights", 1.5], ["fortune", 2], ["doryphory", 1], ["almuten", 2], ["points", 0.5],
    ]);

    // 主宰光体：界主派下白羊 10.4° 的界主为土星（迦勒底档）。
    const pred = (cases.find((c) => c.fn === "computePredominator:dynamical"))!;
    expect(pred.expected.winner).toBe("Sun");
    expect(pred.expected.boundMaster).toBe("saturn");
  });
});
