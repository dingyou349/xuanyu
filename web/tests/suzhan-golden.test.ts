import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { rehydrateSuzhanFields } from "../src/platform/suzhan/fieldsAdapter";
import * as CORE from "../src/platform/suzhan/suzhanCore.js";

// 金标夹具按运行时读取（含 128 组盘面输入 + 949 例），避免 resolveJsonModule 为整份 JSON 推断巨型类型。
const oracle: any = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/suzhan-original-source-oracle.json"), "utf8"),
);

/**
 * 宿占（宿盘）纯逻辑 · 原版金标逐例一致。
 *
 * 金标由 scripts/generate-suzhan-original-source-oracle.cjs 用**原版函数体**
 * （components/suzhan/SuZhanMain.js 逐字提取段 + 原版 constants/AstroConst、AstroText、
 *  SZConst、Su28Helper、guolaoData 由 esbuild 直接执行）冻结；本测试用随包副本重放同一输入，
 * 逐例要求输出逐字节相同 —— 提取漂移、常量漂移、import 改写漂移都会在此变红。
 */

const FUNCTIONS: Record<string, (...args: any[]) => any> = {
  buildSuzhanSnapshotText: CORE.buildSuzhanSnapshotText,
  buildHouseObjectLines: CORE.buildHouseObjectLines,
  buildHouseSuLines: CORE.buildHouseSuLines,
  foldHouseSuLinesToTable: CORE.foldHouseSuLinesToTable,
  buildSu28ObjectLines: CORE.buildSu28ObjectLines,
  computeAscSignIndex: CORE.computeAscSignIndex,
  buildSuZhanCaseOptions: CORE.buildSuZhanCaseOptions,
  splitDegree: CORE.splitDegree,
  msg: CORE.msg,
  chartTypeName: CORE.chartTypeName,
  chartShapeName: CORE.chartShapeName,
  houseStartModeName: CORE.houseStartModeName,
  resolveHouseStartMode: CORE.resolveHouseStartMode,
  raSignIndex: CORE.raSignIndex,
  fieldValue: CORE.fieldValue,
};

const NAN = "__NaN__";
const argValue = (value: any) => (value === NAN ? NaN : value);
/** 与生成脚本 chartObjRehydrated 同式：夹具里 chartObj 为 null 时传空对象。 */
const chartObjOf = (combo: any) => (combo.chartObj === null
  ? {}
  : { chart: combo.chart, nongli: combo.chartObj?.nongli });

function callCase(c: any): any {
  const fn = FUNCTIONS[c.fn];
  expect(fn, `金标出现未随包的函数 ${c.fn}`).toBeTypeOf("function");
  if (c.combo === undefined) {
    // 小函数定点金标（单参）。
    return c.fn === "fieldValue"
      ? fn(argValue(c.value), "szchart", "FALLBACK")
      : fn(argValue(c.value));
  }
  const combo = (oracle.combos as any[])[c.combo];
  const fields = rehydrateSuzhanFields(combo.fields);
  switch (c.fn) {
    case "buildSuzhanSnapshotText":
      return fn(chartObjOf(combo), fields, combo.planetDisplay);
    case "buildHouseObjectLines":
      return fn(combo.chart || {});
    case "buildSu28ObjectLines":
      return fn(combo.chart || {}, combo.planetDisplay);
    case "buildHouseSuLines":
      return fn(chartObjOf(combo), combo.chart || {}, combo.planetDisplay, fields);
    case "foldHouseSuLinesToTable":
      return fn(CORE.buildHouseSuLines(chartObjOf(combo), combo.chart || {}, combo.planetDisplay, fields));
    case "computeAscSignIndex":
      return fn(chartObjOf(combo), combo.chart || {}, fields);
    case "buildSuZhanCaseOptions":
      return fn(fields);
    default:
      throw new Error(`未知组合函数 ${c.fn}`);
  }
}

const labelOf = (c: any) => (c.combo === undefined ? c.label : (oracle.combos as any[])[c.combo].label);
const isErrorCase = (expected: any) =>
  expected && typeof expected === "object" && !Array.isArray(expected) && "__error" in expected;

describe("宿占纯逻辑 · 原版金标逐例一致", () => {
  const cases = oracle.cases as any[];

  it("宫宿表按赤经排足十二宫，命宫为第一宫", () => {
    // v3.15.0 reference suzhanPalaceTable, with two adjacent ecliptic
    // house cusps in Taurus and a Sun in the Gemini RA segment.
    const chart = {
      houses: [35, 55, 95, 120, 150, 185, 215, 235, 275, 300, 330, 5]
        .map((lon, index) => ({ id: `House${index + 1}`, lon, ra: lon })),
      objects: [
        { id: "Asc", ra: 40, signlon: 10, su28: "胃", house: "House1" },
        { id: "Sun", ra: 70, signlon: 10, su28: "觜", house: "House2" },
        { id: "Moon", ra: 200, signlon: 20, su28: "角", house: "House6" },
      ],
      fixedStarSu28: [],
      nongli: {},
    };
    const fields = { houseStartMode: { value: 1 } };
    const rows = CORE.buildSuzhanSnapshotText({ chart }, fields, ["Asc", "Sun", "Moon"])
      .split("\n").filter((line: string) => /^\| [子丑寅卯辰巳午未申酉戌亥]—/.test(line));
    expect(rows).toHaveLength(12);
    expect(new Set(rows.map((line: string) => line.slice(2, 3))).size).toBe(12);
    expect(rows[0]).toMatch(/^\| 酉—大梁—金牛座—第1宫/);
    expect(rows[1]).toMatch(/^\| 申—实沉—双子座—第2宫 \| 觜 \| 日/);
    expect(rows.find((line: string) => line.includes("天秤座"))).toMatch(/角 \| 月/);
  });

  it("金标规模 ≥100 组，覆盖 16 真实日期 × 8 宿度制 × 盘型/外盘/边界样本", () => {
    expect(cases.length).toBeGreaterThanOrEqual(100);
    const snapshotCases = cases.filter((c) => c.fn === "buildSuzhanSnapshotText");
    expect(snapshotCases.length).toBeGreaterThanOrEqual(128);
    const labels = snapshotCases.map((c) => labelOf(c));
    expect(new Set(labels.map((l) => /su28=(\d)/.exec(l)![1])).size).toBe(8);
    expect(new Set(labels.map((l) => l.slice(0, 10))).size).toBe(16);
    expect(oracle.meta.golden.dateCount).toBe(16);
    expect(oracle.meta.golden.su28Modes).toBe(8);
    expect(oracle.meta.golden.caseCount).toBe(cases.length);
  });

  it("每一例：随包副本输出与原版执行结果逐字节一致", () => {
    let checked = 0;
    for (const c of cases) {
      const expected = c.expected;
      if (isErrorCase(expected)) {
        let message = "";
        try { callCase(c); } catch (error: any) { message = String(error?.message ?? error); }
        expect(message, `${c.fn}@${labelOf(c)} 必须与原版同抛`).toBe(expected.__error);
      } else {
        expect(callCase(c), `${c.fn}@${labelOf(c)}`).toEqual(expected);
      }
      checked += 1;
    }
    expect(checked).toBe(cases.length);
  });

  it("快照含真实起盘段与宫宿表，且不混入 NaN/undefined 文本", () => {
    let seen = 0;
    for (const c of cases) {
      if (c.fn !== "buildSuzhanSnapshotText") continue;
      if (isErrorCase(c.expected)) continue;
      const label = labelOf(c);
      if (label.includes("variant=empty")) continue;
      const text = c.expected as string;
      expect(text, `${label} 必须含起盘信息段`).toContain("[起盘信息]");
      expect(text, `${label} 必须含宿盘宫位与二十八宿星曜段`).toContain("[宿盘宫位与二十八宿星曜]");
      expect(/NaN|undefined/.test(text), `${label} 不得混入 NaN/undefined`).toBe(false);
      seen += 1;
    }
    expect(seen).toBeGreaterThanOrEqual(100);
  });

  it("宿度制九档在快照「宿法」行如实取名", () => {
    const labels = new Map<string, string>();
    for (const c of cases) {
      if (c.fn !== "buildSuzhanSnapshotText" || isErrorCase(c.expected)) continue;
      const mode = /su28=(\d)/.exec(labelOf(c))![1];
      if (!labels.has(mode)) labels.set(mode, (c.expected as string).split("\n").find((l) => l.startsWith("宿法：")) || "");
    }
    expect(labels.size).toBe(8);
    for (const [mode, line] of labels) expect(line, `宿度制 ${mode} 快照须带宿法行`).toMatch(/^宿法：.+$/);
  });
});
