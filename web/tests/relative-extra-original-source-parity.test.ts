import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import * as DIAL from "../src/platform/relative/uranianDial.js";
import middleV312 from "./fixtures/relative-middle-v312.json";
import scoreV3132 from "./fixtures/relative-score-v3132.json";
import dialV315 from "./fixtures/relative-dial-v315-source.json";
import {
  PERCHART_OBJECT_ORDER,
  antiContacts,
  aspectRows,
  compositeOfCharts,
  middleDate,
  middleSpace,
  midpointContacts,
  orderOriginalObjects,
  originalMidpoints,
  scoreRelativeComp,
} from "../src/platform/relative/relativeMath";

/**
 * 合盘（relativechart）未尽诸法 · 原版金标逐例一致。
 *
 * 金标由 scripts/generate-relative-extra-oracle.cjs 冻结：
 *  · jsCases       —— 原版 astrostudyui/src/utils/uranianDial.js 未改动模块经 esbuild 直执行
 *                    （中点/合成/映点/合盘接触/行星图/和点/差距/太阳弧/六宫框…）；
 *  · cases.middle  —— 原版 astropy astrostudy/helper.py getMiddleDate（儒略日时间中点）经 python -I 直执行；
 *  · cases.middleSpace —— 原版 helper.getMiddleSpace（短弧空间中点）+ 经纬度串转换；
 *  · cases.score   —— 历史版关系量化输入；新版结果另由 scoreV3132 冻结；
 *  · cases.midpoints / cases.contacts —— 原版 germany/midpoint.py MidPoint.getMidpoints、
 *                    modern/chartcomp.py antiAtoB/cantiAtoB/midpointAtoB（真函数体，喂未归一化因子集）；
 *  · cases.pairs   —— 三组真实出生对的五法（比较/组合/影响/时空中点/马克斯）+ 关系量化原版输出摘要。
 *
 * 本测试用随包副本（vendored uranianDial + TS 端口 relativeMath）重放同一输入，逐例要求完全一致
 * —— 公式漂移、常量漂移、归一化漂移都会在此变红。NaN 以 "__NaN__" 哨兵过 JSON、Set 以 {"__set":[]} 编码。
 */

const oracle: any = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/relative-extra-original-source-oracle.json"), "utf8"),
);

const NAN = "__NaN__";

/** 递归还原夹具编码：NaN 哨兵 → NaN；{"__set":[ids]} → Set。 */
function revive(value: any): any {
  if (value === NAN) return NaN;
  if (Array.isArray(value)) return value.map(revive);
  if (value && typeof value === "object") {
    if (Array.isArray((value as any).__set) && Object.keys(value).length === 1) {
      return new Set((value as any).__set.map(String));
    }
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value)) out[k] = revive(v);
    return out;
  }
  return value;
}

/** -0 → 0（JSON 不区分，toEqual 区分）。 */
function normZero(value: any): any {
  if (typeof value === "number") return Object.is(value, -0) ? 0 : value;
  if (Array.isArray(value)) return value.map(normZero);
  if (value && typeof value === "object") {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value)) out[k] = normZero(v);
    return out;
  }
  return value;
}

const jsonStable = (value: any) => normZero(JSON.parse(JSON.stringify(
  value === undefined ? null : value,
  (_k, v) => (typeof v === "number" && Number.isNaN(v) ? NAN : v),
)));

const DIAL_FUNCTIONS: Record<string, (...args: any[]) => any> = {
  projectToDial: DIAL.projectToDial,
  midpoint: DIAL.midpoint,
  dialSeparation: DIAL.dialSeparation,
  cursorReadout: DIAL.cursorReadout,
  midpointTree: DIAL.midpointTree,
  spreadDialAngles: DIAL.spreadDialAngles,
  equalHouseFramework: DIAL.equalHouseFramework,
  planetHouse: DIAL.planetHouse,
  antiscion: DIAL.antiscion,
  contraAntiscion: DIAL.contraAntiscion,
  planetaryPictures: DIAL.planetaryPictures,
  midpointList: DIAL.midpointList,
  spiegelContacts: DIAL.spiegelContacts,
  sumPoint: DIAL.sumPoint,
  arcOpening: DIAL.arcOpening,
  sumList: DIAL.sumList,
  differenceList: DIAL.differenceList,
  solarArcDirections: DIAL.solarArcDirections,
  crossContacts: DIAL.crossContacts,
  rectificationHits: DIAL.rectificationHits,
  compositeChart: DIAL.compositeChart,
  midpointHubs: DIAL.midpointHubs,
};

const points = (pairs: [string, number][]) => pairs.map(([id, lon]) => ({ id, lon }));

describe('星阙 v3.15 量化盘浮点边界', () => {
  it('正对点取较小的近中点，换序或末位差异仍一致', () => {
    for (const offset of [-1e-11, 0, 1e-11]) {
      expect(DIAL.midpoint(200 + offset, 20)).toBeCloseTo(110, 10);
      expect(DIAL.midpoint(20, 200 + offset)).toBeCloseTo(110, 10);
    }
    expect(DIAL.midpoint(20, 200.01)).toBeCloseTo(290.005, 10);
  });

  it('恰在 90° 及倍数边界的太阳弧只产生 0 岁主接触', () => {
    const rows: Array<{ a: string; b: string | null; type: string; age: number; fold?: string }> = DIAL.solarArcDirections(points([['North Node', 0], ['South Node', 180 - 1e-11], ['MC', 90 - 1e-11]]), 90, { saKey: 'oneDeg', targetAge: 0 });
    const nodes = rows.filter(row => row.a === 'North Node' && row.b === 'South Node');
    expect(nodes.map(row => [row.type, row.age, row.fold])).toEqual([
      ['full', 0, undefined], ['half', 0, undefined], ['double', 0, undefined],
    ]);
    expect(rows.filter(row => row.a === 'MC' && row.type === 'aries').map(row => row.age)).toEqual([0]);
  });

  it('数值等距保留生成次序，靠近宫头的点归入新一宫', () => {
    const natal = points([['Sun', 10]]);
    const transit = points([['Mars', 11 + 1e-11], ['Jupiter', 9], ['Saturn', 10]]);
    const contacts: Array<{ b: string }> = DIAL.crossContacts(natal, transit, 90, 2);
    expect(contacts.map(row => row.b)).toEqual(['Saturn', 'Mars', 'Jupiter']);
    const cusps = DIAL.equalHouseFramework(0);
    expect(DIAL.planetHouse(360 - 1e-11, cusps)).toBe(1);
    expect(DIAL.planetHouse(30 - 1e-11, cusps)).toBe(2);
    expect(DIAL.planetHouse(29.999, cusps)).toBe(1);
  });
});

describe("合盘未尽法 · 原版金标逐例一致", () => {
  const jsCases = oracle.jsCases as any[];
  const cases = oracle.cases as any;

  it("金标规模：合计 ≥200 例，覆盖中点/合成/影响评分/时空中点/马克斯/反映射与真实出生对", () => {
    const total = jsCases.length + cases.middle.length + cases.middleSpace.length + cases.score.length
      + cases.midpoints.length + cases.contacts.length + cases.pairs.length;
    expect(total).toBeGreaterThanOrEqual(200);
    expect(cases.pairs.length).toBeGreaterThanOrEqual(3);
    expect(cases.middle.length).toBeGreaterThanOrEqual(20);
    expect(cases.middleSpace.length).toBeGreaterThanOrEqual(15);
    expect(jsCases.length).toBeGreaterThanOrEqual(200);
    const fns = new Set(jsCases.map((c) => c.fn));
    for (const name of ["midpoint", "compositeChart", "antiscion", "contraAntiscion", "spiegelContacts", "crossContacts"]) {
      expect(fns.has(name), `金标必须覆盖 ${name}`).toBe(true);
    }
  });

  it("随包纯函数逐例匹配源结果，行为变更复核 v3.15.0 上游输出", () => {
    const upgrades = new Map(dialV315.changed.map(row => [row.index, row]));
    expect(upgrades.size).toBe(dialV315.changed.length);
    jsCases.forEach((c, index) => {
      const fn = DIAL_FUNCTIONS[c.fn];
      expect(fn, `未随包的 uranianDial 函数 ${c.fn}`).toBeTypeOf("function");
      const upgrade = upgrades.get(index);
      if (upgrade) {
        expect([upgrade.fn, upgrade.label]).toEqual([c.fn, c.label]);
        upgrades.delete(index);
      }
      const actual = jsonStable(fn(...(c.args as any[]).map(revive)));
      expect(actual, `${c.fn} ${c.label}`).toEqual(normZero(upgrade?.expected ?? c.expected));
    });
    expect(upgrades.size).toBe(0);
  });

  it("时空中点/马克斯：v3.12 helper.getMiddleDate（历史纪年、民用历儒略日中点）逐例一致", () => {
    for (const c of middleV312.cases as any[]) {
      expect(c.expected.__error).toBeUndefined();
      expect(middleDate(...(c.args as [string, string, string, string, string, string])), c.label).toEqual(c.expected);
    }
  });

  it("时空中点/马克斯：原版 helper.getMiddleSpace（短弧空间中点）逐例一致", () => {
    for (const c of cases.middleSpace as any[]) {
      if (c.expected.__error) continue;
      expect(middleSpace(...(c.args as [any, any, any, any])), c.label).toEqual(c.expected);
    }
  });

  it("关系量化：历史输入按 3.13.2 上游结果校验", () => {
    for (const [i, c] of (cases.score as any[]).entries()) {
      const updated = scoreV3132.cases.find((item) => item.id === `old-score-${i}`)!;
      expect(scoreRelativeComp(c.comp), c.label).toEqual(updated.expected);
    }
  });

  it("中点：原版 germany/midpoint.MidPoint.getMidpoints（短弧中点 + 浮点去重 + 按黄经排序）逐例一致", () => {
    for (const c of cases.midpoints as any[]) {
      // v3.15 chooses the smaller longitude for antipodal factors. For the
      // Mercury/Venus pair that longitude is already represented by Sun/Moon.
      const isAntipodalMatrix = c.factors.length === 4 && c.factors.some(([, lon]: [string, number]) => lon === 360);
      const expected = isAntipodalMatrix ? c.expected.filter((row: { idA: string; idB: string }) =>
        !(row.idA === "Mercury" && row.idB === "Venus")) : c.expected;
      expect(originalMidpoints(points(c.factors)), c.label).toEqual(expected);
    }
  });

  it("反映射/比较：原版 chartcomp 映点、反映点、相位行与中点接触逐例一致", () => {
    for (const c of cases.contacts as any[]) {
      if (c.kind === "anti") expect(antiContacts(points(c.a), points(c.b), false), c.label).toEqual(c.expected.rows);
      else if (c.kind === "canti") expect(antiContacts(points(c.a), points(c.b), true), c.label).toEqual(c.expected.rows);
      else if (c.kind === "midpoint") expect(midpointContacts(points(c.a), points(c.b)), c.label).toEqual(c.expected.rows);
    }
  });

  it("真实出生对：时空中点与马克斯的原版取参（时间/空间中点）由 TS 端口逐位重现", () => {
    for (const pair of cases.pairs as any[]) {
      const { inner, outer, expected } = pair;
      const middle = middleDate(inner.date, inner.time, outer.date, outer.time, inner.zone, outer.zone);
      const params = expected.timespace.params;
      expect(`${middle.date.replace(/\//g, "-")} ${middle.time}`, `${pair.label} 时空中点起盘时刻`)
        .toBe(String(params.birth).slice(0, 16));
      const place = middleSpace(inner.lat, inner.lon, outer.lat, outer.lon);
      expect(place, `${pair.label} 时空中点起盘地点`).toEqual({ lat: params.lat, lon: params.lon });

      const middata = { date: middle.date, time: middle.time, lat: place.lat, lon: place.lon };
      const innerMid = {
        date: middleDate(inner.date, inner.time, middata.date, middata.time, inner.zone, inner.zone),
        space: middleSpace(inner.lat, inner.lon, middata.lat, middata.lon),
      };
      expect(innerMid.date.date.replace(/\//g, "-") + " " + innerMid.date.time,
        `${pair.label} 马克斯-星盘A 起盘时刻`).toBe(String(expected.marks.innerParams.birth).slice(0, 16));
      expect(innerMid.space, `${pair.label} 马克斯-星盘A 起盘地点`)
        .toEqual({ lat: expected.marks.innerParams.lat, lon: expected.marks.innerParams.lon });

      const outerMid = {
        date: middleDate(outer.date, outer.time, middata.date, middata.time, outer.zone, inner.zone),
        space: middleSpace(outer.lat, outer.lon, middata.lat, middata.lon),
      };
      expect(outerMid.date.date.replace(/\//g, "-") + " " + outerMid.date.time,
        `${pair.label} 马克斯-星盘B 起盘时刻`).toBe(String(expected.marks.outerParams.birth).slice(0, 16));
      expect(outerMid.space, `${pair.label} 马克斯-星盘B 起盘地点`)
        .toEqual({ lat: expected.marks.outerParams.lat, lon: expected.marks.outerParams.lon });
    }
  });

  it("真实出生对：比较盘相位行/映点/中点接触可由 TS 端口从原版盘体重建（逐行一致）", () => {
    for (const [index, pair] of (cases.pairs as any[]).entries()) {
      const { expected } = pair;
      const inner = orderOriginalObjects(points(expected.comp.inner.objects.map((o: any) => [o.id, o.lon])));
      const outer = orderOriginalObjects(points(expected.comp.outer.objects.map((o: any) => [o.id, o.lon])));
      expect(inner.map((o) => o.id), `${pair.label} 原版 PerChart 顺序`).toEqual(PERCHART_OBJECT_ORDER.slice().filter(
        (id) => expected.comp.inner.objects.some((o: any) => o.id === id)));
      expect(aspectRows(inner, outer), `${pair.label} inToOutAsp`).toEqual(expected.comp.inToOutAsp);
      expect(aspectRows(outer, inner), `${pair.label} outToInAsp`).toEqual(expected.comp.outToInAsp);
      expect(antiContacts(inner, outer, false), `${pair.label} inToOutAnti`).toEqual(expected.comp.inToOutAnti);
      expect(antiContacts(outer, inner, false), `${pair.label} outToInAnti`).toEqual(expected.comp.outToInAnti);
      expect(antiContacts(inner, outer, true), `${pair.label} inToOutCAnti`).toEqual(expected.comp.inToOutCAnti);
      expect(antiContacts(outer, inner, true), `${pair.label} outToInCAnti`).toEqual(expected.comp.outToInCAnti);
      const mid = midpointContacts(inner, outer);
      // 摘要夹具只留 midpoint 的 idA/idB/lon 三键（完整五键在 cases.contacts 金标里逐字比对）。
      const trim = (rows: any[]) => rows.map((row) => ({
        midpoint: { idA: row.midpoint.idA, idB: row.midpoint.idB, lon: row.midpoint.lon },
        delta: row.delta,
        aspect: row.aspect,
      }));
      for (const [id, rows] of Object.entries(expected.comp.inToOutMidpoint as Record<string, any>)) {
        // Windows v3.15.0 ChartComp.midpointAtoB with the frozen input charts.
        // The second pair's lunar nodes now use the smaller longitude at opposition.
        const referenceRows = index === 1 && id === "Neptune" ? [
          { midpoint: { idA: "North Node", idB: "South Node", lon: 6.647225709634199 }, delta: 0.3300453321951409, aspect: 90 },
          { midpoint: { idA: "Uranus", idB: "Purple Clouds", lon: 7.427036259948181 }, delta: 0.4497652181188414, aspect: 90 },
        ] : rows;
        expect(trim(mid[id]), `${pair.label} inToOutMidpoint[${id}]`).toEqual(referenceRows);
      }
      expect(Object.keys(mid), `${pair.label} inToOutMidpoint 键集`).toEqual(Object.keys(expected.comp.inToOutMidpoint));
    }
  });

  it("真实出生对：原版 ChartComp 输出按 3.13.2 口径计算关系量化", () => {
    for (const [i, pair] of (cases.pairs as any[]).entries()) {
      const updated = scoreV3132.cases.find((item) => item.id === `old-pair-${i}`)!;
      expect(scoreRelativeComp(pair.expected.comp), `${pair.label} 关系量化`).toEqual(updated.expected);
    }
  });

  it("真实出生对：组合盘（短弧中点）与影响盘（对方星位搬入本盘）语义由原版输出核实", () => {
    for (const pair of cases.pairs as any[]) {
      const { expected } = pair;
      const inner = orderOriginalObjects(points(expected.comp.inner.objects.map((o: any) => [o.id, o.lon])));
      const outer = orderOriginalObjects(points(expected.comp.outer.objects.map((o: any) => [o.id, o.lon])));
      const composite = compositeOfCharts(inner, outer);
      const frozenComposite = expected.composite.objects.map((o: any) => ({ id: o.id, lon: o.lon }));
      const byId = (list: any[]) => Object.fromEntries(list.map((o) => [o.id, o.lon]));
      const mine = byId(composite);
      for (const row of frozenComposite) {
        expect(mine[row.id], `${pair.label} 组合盘 ${row.id}`).toBeCloseTo(row.lon, 9);
      }
      // 影响盘：inner 各星位=outer 同名星位（原版 chartsynastry.relocate(objB.lon)），orgAngles 保留原轴。
      const outerLon = byId(expected.comp.outer.objects);
      for (const row of expected.synastry.inner.objects as any[]) {
        if (outerLon[row.id] === undefined) continue;
        expect(row.lon, `${pair.label} 影响盘 ${row.id} 取对位黄经`).toBeCloseTo(outerLon[row.id], 9);
      }
    }
  });
});
