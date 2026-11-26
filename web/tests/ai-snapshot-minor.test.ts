/**
 * 占星「次要推运族」5 键 AI 快照测试（task-20 批次一）。
 *
 * 覆盖：balbillus / triplicityrulers / keypoints / lunationphase / persiandirected。
 *
 * 逐字性证明分两层：
 *  1) `node scripts/ai-oracle/check-astro-port-parity.mjs` —— 4 个 utils builder 与**原版逐代码行一致**
 *     （balbillus 214 / triplicityRulers 247 / keypoints120 106 / lunationPhase 102 条代码行）。
 *     persiandirected 使用 3.13 实际源码生成的独立民用历快照金标。
 *  2) 本测试用**带完整星体的 chart** 跑通 5 个 builder，断言原版段头与真实字段；并验证
 *     「真实录制但星体不全的盘 → 诚实空输出」（不补造、不写空壳快照）。
 *
 * chart 夹具来源（如实标注）：
 *  - `CHART` = `tests/fixtures/astro-classical-original-source-oracle.json` 的 `cases[5].chart`
 *    （原版 oracle 用例里的夜生盘：Sun/Moon/Mercury/Venus/Mars/Jupiter/Saturn/Asc，带 sign/signlon/house）。
 *    它用于**格式层**验证；本仓没有「12 宫齐全 + 全星体」的原生录像盘可复用，故未做逐字节 oracle（见报告）。
 *  - `SPARSE` = `module-results.json.relocation.chart`（本仓 Rust `calculate_chart` 真实录制，但该次搬迁盘只含
 *    Pallas/Asc/JupiterVenus 三个对象）→ 5 个 builder 都按原版守卫返回 ''，必须不落库。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import results from "./fixtures/module-results.json";
import classicalOracle from "./fixtures/astro-classical-original-source-oracle.json";
import fixtures from "./fixtures/ai-minor-fixtures.json";
import minorOracle from "./fixtures/ai-minor-oracle.json";
import balbillusV313Oracle from "./fixtures/ai-balbillus-v313-oracle.json";
import triplicityV312Oracle from "./fixtures/ai-triplicity-v312-oracle.json";
import lunationV313Oracle from "./fixtures/ai-lunation-v313-oracle.json";
import extrareturnsV313Oracle from "./fixtures/ai-extrareturns-v313-oracle.json";
import persianV313Oracle from "./fixtures/ai-persian-v313-oracle.json";
import { createHash } from "node:crypto";

import {
  __resetTechniqueSnapshots,
  loadTechniqueSnapshot,
  resolveTechniqueSnapshotForChart,
} from "../src/ai/techniqueSnapshots";
import { sourceSignature } from "../src/ai/sourceIdentity";
import {
  buildMinorSnapshotText,
  minorChartObjectOf,
  planetaryArcResultOf,
  saveMinorSnapshot,
  type MinorSnapshotKey,
} from "../src/ai/original/astro/minorSnapshotPersist";

/** 与 oracle 完全同源的输入（取自 ai-minor-fixtures.json 的 cases.*.chartObj）。 */
const goldenChartObj: any = (fixtures as any).cases.balbillus.chartObj;
const CHART = {
  kind: "astrology",
  name: "夜生盘（原版 oracle 用例）",
  params: { ...goldenChartObj.params },
  result: { chart: goldenChartObj.chart },
};
const expectedMap = (minorOracle as any).expected as Record<string, string>;
const expectedSha = (minorOracle as any).expectedSha256 as Record<string, string>;
const sha = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

/** 本仓真实录制盘（Rust calculate_chart 原样输出），但该次搬迁盘星体不全。 */
const recorded: any = (results as any).relocation;
const SPARSE = {
  kind: "astrology",
  name: "录制稀疏盘",
  params: recorded.chart.params,
  result: { chart: recorded.chart.chart },
};

const frozenNow = (fixtures as any).frozenNow as string;
const originalTz = process.env.TZ;

const KEYS: MinorSnapshotKey[] = [
  "balbillus",
  "triplicityrulers",
  "keypoints",
  "lunationphase",
  "persiandirected",
  "planetaryarc",
  "jaynesprog",
  "extrareturns",
];

/** 三个 async 键的「取数层」输入（原生结果，字段与原生回包逐字对齐；见 fixtures 备注）。 */
const EXTRAS: Partial<Record<MinorSnapshotKey, any>> = {
  planetaryarc: (fixtures as any).cases.planetaryarc.result,
  jaynesprog: (fixtures as any).cases.jaynesprog.result,
  extrareturns: (fixtures as any).cases.extrareturns.results,
};

const OPTS: Record<string, Record<string, any>> = {
  balbillus: {},
  triplicityrulers: {},
  keypoints: {},
  lunationphase: {},
  persiandirected: { rateKey: "persian", direction: "direct" },
  planetaryarc: (fixtures as any).cases.planetaryarc.opts,
  jaynesprog: (fixtures as any).cases.jaynesprog.opts,
  extrareturns: {},
};

it('行星弧页面快照使用参考端页面的说明文字',()=>{
 const text=buildMinorSnapshotText('planetaryarc',CHART,{...OPTS.planetaryarc,panelSnapshot:true},EXTRAS.planetaryarc);
 expect(text).toContain('行星弧：以所选天体的二次推运移动量为弧推进全盘。');
});

it('行星弧快照保留本命和时段盘的虚点，不把本命宫头伪装为时段盘宫头',()=>{
 const lot={id:'Pars Spirit',sign:'Aries',signlon:12,house:'House1'};
 const natal={...CHART,result:{...CHART.result,lots:[lot]}};
 const native={chart:{objects:CHART.result.chart.objects,aspects:[]},natalChart:{chart:{houses:CHART.result.chart.houses}},lots:[{...lot,signlon:20}]};
 const result=planetaryArcResultOf(native);
 const text=buildMinorSnapshotText('planetaryarc',natal,{panelSnapshot:true},result);
 const [natalSection,arcSection]=text.split('[时段盘配置]');
 expect(natalSection).toContain('灵点');
 expect(arcSection).toContain('灵点');
 expect(arcSection.split('[相位]')[0]).not.toContain('宫位宫头');
 expect(result?.lots).toEqual(native.lots);
});

/** 各键原版段头 + 该段必须出现的真实字段。 */
const EXPECTATIONS: Record<MinorSnapshotKey, { header: string; must: RegExp[] }> = {
  balbillus: { header: "[Balbillus]", must: [/巴尔比卢斯|Balbillus|行星/] },
  triplicityrulers: {
    header: "[三分主星推运]",
    must: [/三分/, /\| 阶段 \| 主星 \|/, /夜生盘|昼生盘/],
  },
  keypoints: { header: "[数字相位推运]", must: [/相位|度数|年/] },
  lunationphase: { header: "[月相推运]", must: [/月相|朔望|期/] },
  persiandirected: { header: "[波斯向运（Persian Directed）]", must: [/波斯|向运|迫星|应星/] },
  planetaryarc: { header: "[行星弧（Planetary Arc）]", must: [/行星弧/, /\| 向运星 \| 相位 \| 本命星 \| 误差 \|/] },
  jaynesprog: { header: "[赤纬推运（Declination）]", must: [/赤纬推运/, /目标日期：/] },
  extrareturns: { header: "[多重回归]", must: [/土星返照|木星返照|月交返照/] },
};

beforeEach(() => {
  // Both golden files were recorded with the system clock in Shanghai.
  process.env.TZ = 'Asia/Shanghai';
  __resetTechniqueSnapshots();
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(frozenNow));
});

afterEach(() => {
  vi.useRealTimers();
  if (originalTz === undefined) delete process.env.TZ;
  else process.env.TZ = originalTz;
});

describe("chartObj 适配与真实结果判定", () => {
  it("有星体 → 适配出原版 chartObj；无 objects/空 → null（不许造盘）", () => {
    const chartObj = minorChartObjectOf(CHART) as any;
    expect(chartObj).toBeTruthy();
    expect(chartObj.chart.objects.length).toBeGreaterThanOrEqual(8);
    expect(minorChartObjectOf(SPARSE)).toBeTruthy(); // 有 3 个对象，仍算真实盘
    expect(minorChartObjectOf({ params: {}, result: { chart: { objects: [] } } })).toBeNull();
    expect(minorChartObjectOf(null)).toBeNull();
  });
});

describe("5 键快照：原版段头 + 真实字段（不是空壳）", () => {
  it.each(KEYS)("%s", (key) => {
    const { header, must } = EXPECTATIONS[key];
    const text = buildMinorSnapshotText(key, CHART, OPTS[key], EXTRAS[key]);
    expect(text.length).toBeGreaterThan(100);
    expect(text).toContain(header);
    for (const pattern of must) expect(text).toMatch(pattern);
    expect(text).not.toMatch(/undefined|NaN|示例|占位/);
  });

  it("persiandirected 的三种速率与两个方向都能出正文（原版 RATE 表逐字生效）", () => {
    for (const rateKey of ["persian", "prophected", "naibod"]) {
      const text = buildMinorSnapshotText("persiandirected", CHART, { rateKey, direction: "direct" });
      expect(text).toContain("[波斯向运（Persian Directed）]");
      expect(text.length).toBeGreaterThan(100);
    }
  });
});

describe("格式层：与原版 builder（gen-minor-oracle 执行原版源码）逐字节相等", () => {
  it("oracle 落盘完整（5 键都有非空期望值）", () => {
    for (const key of KEYS) {
      expect(typeof expectedMap[key]).toBe("string");
      expect(expectedMap[key].length).toBeGreaterThan(100);
      expect(expectedSha[key]).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it.each(KEYS)("%s：本仓移植版输出 === 原版输出（含 sha256）", (key) => {
    const fixtureChartObj: any = (fixtures as any).cases[key].chartObj;
    const input = { params: { ...fixtureChartObj.params }, result: { chart: fixtureChartObj.chart } };
    const ours = buildMinorSnapshotText(key, input, OPTS[key], EXTRAS[key]);
    // These fixtures use the reference civil calendar and real moment, rather than the older moment shim.
    const updated = key === 'balbillus' ? balbillusV313Oracle : key === 'triplicityrulers' ? triplicityV312Oracle : key === 'lunationphase' ? lunationV313Oracle : key === 'extrareturns' ? extrareturnsV313Oracle : key === 'persiandirected' ? persianV313Oracle : null;
    const expected = updated?.expected ?? expectedMap[key];
    const digest = updated?.expectedSha256 ?? expectedSha[key];
    expect(ours).toBe(expected);
    expect(sha(ours)).toBe(digest);
  });

  it("多重回归真交点及未找到回次与 3.13 原版一致", () => {
    const {chart, results, expected} = extrareturnsV313Oracle.edge;
    const input = {params: chart.params, result: {chart: chart.chart}};
    expect(buildMinorSnapshotText('extrareturns', input, {}, results)).toBe(expected);
  });
});

describe("落库与「空不覆盖」", () => {
  it.each(KEYS)("%s：真实盘 → 写入同名键；空盘不写不覆盖", (key) => {
    const saved = saveMinorSnapshot(key, CHART, OPTS[key], EXTRAS[key]);
    expect(saved?.module).toBe(key);
    expect(saved?.meta?.tab).toBe(key);

    const stored = loadTechniqueSnapshot(key);
    // saveTechniqueSnapshot 会 trim 存档正文（techniqueSnapshots.ts:71），故比对 trim 后的文本。\n    expect(stored?.content).toBe(buildMinorSnapshotText(key, CHART, OPTS[key], EXTRAS[key]).trim());

    const before = stored?.content;
    expect(saveMinorSnapshot(key, { params: {}, result: { chart: { objects: [] } } }, OPTS[key], EXTRAS[key])).toBeNull();
    expect(loadTechniqueSnapshot(key)?.content).toBe(before);
  });

  it.each(KEYS)("%s：快照按本命来源绑定，换盘后不可供 AI 使用", (key) => {
    const saved = saveMinorSnapshot(key, CHART, OPTS[key], EXTRAS[key]);
    expect(saved?.meta?.sourceSignature).toBe(sourceSignature(CHART));
    expect(resolveTechniqueSnapshotForChart(key, CHART)?.content).toContain(EXPECTATIONS[key].header);

    const changed = structuredClone(CHART);
    changed.params = { ...changed.params, lon: "121e16" };
    expect(resolveTechniqueSnapshotForChart(key, changed)).toBeNull();
  });

  it("本仓录制稀疏盘（3 个对象）：能算的照实算，算不出的按原版守卫返空且不写", () => {
    for (const key of KEYS) {
      const text = buildMinorSnapshotText(key, SPARSE, OPTS[key]);
      if (text) {
        // 有正文就必须是原版段头开头的真实内容（不是占位）
        expect(text).toContain(EXPECTATIONS[key].header);
        expect(text).not.toMatch(/undefined|NaN|示例|占位/);
      }
      if (!text) {
        expect(saveMinorSnapshot(key, SPARSE, OPTS[key])).toBeNull();
        expect(loadTechniqueSnapshot(key)).toBeFalsy();
      }
    }
    // 交叉验证：该稀疏盘 star 只有 Pallas/Asc/JupiterVenus → 依赖日月与上升的三分/数字相位/月相必须为「无数据」
    expect(buildMinorSnapshotText("triplicityrulers", SPARSE, OPTS.triplicityrulers)).toBe("");
    expect(buildMinorSnapshotText("keypoints", SPARSE, OPTS.keypoints)).toBe("");
    expect(buildMinorSnapshotText("lunationphase", SPARSE, OPTS.lunationphase)).toBe("");
  });
});



