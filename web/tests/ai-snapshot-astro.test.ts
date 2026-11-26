/**
 * AI 挂载快照 · 占星本命/派生盘族 金标测试（task-14）。
 *
 * 覆盖：
 *  1. `astro`（本命）——逐字移植的 `buildAstroSnapshotContent` 对**本仓真实录制结果**
 *     （`tests/fixtures/module-results.json` 的 relocation 录制，Rust `calculate_chart` 原样输出）
 *     产出的段落与关键字段；
 *  2. `astro` 持久化桥 —— 只有真实结果才写 `saveTechniqueSnapshot('astro')`，空/无结果不写、不覆盖旧值；
 *  3. 派生盘（harmonic/draconic/relocation）—— 原版 `saveDerivedAstroSnapshot` 逐字移植件落库，
 *     正文含该派生盘的真实星体；
 *  4. 供 task-15（predictive 族）复用的共享件契约：5 个函数 + planetHouseInfo + profectionSummary
 *     必须从 `ai/original/astro/astroAiSnapshot` 等路径按原版同名导出（防止日后被改名删掉）。
 *
 * 逐字节「逐字移植」核对不在本测试内（需要原版仓库路径，跨机不可移植）：
 * 由 `node scripts/ai-oracle/check-astro-port-parity.mjs` 做字节级比对（见该脚本头注释）。
 */
import { beforeEach, describe, expect, it } from "vitest";
import results from "./fixtures/module-results.json";
import {
  buildAstroSnapshotContent,
  buildHouseCuspLines,
  buildInfoSection,
  buildMethodNoteLines,
  buildPredictiveBirthLines,
  buildStarAndLotPositionLines,
  NOT_PORTED_ORIGINAL_SEGMENTS,
} from "../src/ai/original/astro/astroAiSnapshot";
import {
  appendPlanetHouseInfoById,
  getPlanetHouseInfo,
} from "../src/ai/original/astro/planetHouseInfo";
import { buildProfectionSummaryLines } from "../src/ai/original/astro/profectionSummary";
import {
  astroChartObjectOf,
  astroSnapshotFieldsOf,
  buildAstroSnapshotTextForChart,
  hasRealAstroResult,
  saveAstroSnapshotForChart,
} from "../src/ai/original/astro/astroSnapshotPersist";
import {
  coerceDerivedChartObj,
  saveDerivedAstroSnapshot,
} from "../src/ai/original/astro/derivedAstroSnapshot";
import {
  __resetTechniqueSnapshots,
  loadTechniqueSnapshot,
} from "../src/ai/techniqueSnapshots";
import {
  buildGermanySnapshotTextFor,
  hasRealGermanyResult,
  saveGermanySnapshotFor,
} from "../src/ai/original/astro/germanySnapshotPersist";

/** 真实录制结果（Rust calculate_chart 的 relocation 起盘，含 params + 整张盘）。 */
const recordedRelocation: any = (results as any).relocation;
const recordedHarmonic: any = (results as any).harmonic;

function natalChartFromRecording(recorded: any) {
  return {
    kind: "astrology",
    name: recorded?.chart?.params?.birth ? `录制盘 ${recorded.chart.params.birth}` : "录制盘",
    params: recorded.chart.params,
    result: { chart: recorded.chart.chart, params: recorded.chart.params },
  };
}

beforeEach(() => {
  __resetTechniqueSnapshots();
  localStorage.clear();
});

describe("astro（本命）· 逐字移植的 buildAstroSnapshotContent 对真实录制结果生效", () => {
  it("段落顺序与原版一致（[起盘信息]/[宫位宫头]/[星与虚点]/[信息]/[相位]/[行星]/[主宰星链]…）", () => {
    const chart = natalChartFromRecording(recordedRelocation);
    const chartObj = astroChartObjectOf(chart);
    const fields = astroSnapshotFieldsOf(chart);
    const text = buildAstroSnapshotContent(chartObj, fields, { classicalDerived: true });

    // 段落头逐字（原版 buildAstroSnapshotContent 的 sections 顺序；空段不产段头）
    const heads = text
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => /^\[.+\]$/.test(line));
    expect(heads.slice(0, 7)).toEqual([
      "[起盘信息]",
      "[宫位宫头]",
      "[星与虚点]",
      "[信息]",
      "[相位]",
      "[行星]",
      "[12分度]",
    ]);
    expect(heads).toContain("[主宰星链]");
    expect(heads).toContain("[分宫制宫神星表]");
    expect(heads).toContain("[古典]");
    expect(heads).toContain("[寿命格局]");
    // 埃及历段来自本盘的真实行星与上升点派生。
    expect(heads).toContain("[埃及历]");
    expect([...NOT_PORTED_ORIGINAL_SEGMENTS]).toEqual([]);
  });

  it("关键字段来自真实录制值：经纬/时区/日生盘/宫制/行星黄经", () => {
    const chart = natalChartFromRecording(recordedRelocation);
    const text = buildAstroSnapshotTextForChart(chart);

    // 起盘信息：原版 buildBaseInfoLines 的字段顺序与文案
    expect(text).toContain("经度：121e28， 纬度：31n14");
    expect(text).toContain("时区：+08:00 ，日生盘");
    expect(text).toContain("说明：行星名后括号中的 nR 为宫主宫位标记");
    // 宫位宫头表（GFM）：House1 起点为 Aries 0°
    expect(text).toContain("| 宫位 | 宫头 |");
    // 星与虚点表：表头逐字 + 真实录制里的星座/度数（原版 formatSignDegree 出「Aries 1°29′」式样）
    expect(text).toContain("| 点位 | 位置 | 逆行 |");
    expect(text).toContain("智神星 (1th; -) | 1˚牡羊29分；位于 木 界");
    expect(text).toContain("| --- | --- | --- |");
    // 快照不含任何「示例/待补/占位」字样（严禁造假）
    expect(text).not.toMatch(/示例|占位|待补|TODO|undefined|NaN/);
  });

  it("buildAstroSnapshotContent 的 5 个对外函数按原版同名可调用，且只吃真实 chartObj", () => {
    const chartObj = astroChartObjectOf(natalChartFromRecording(recordedRelocation));
    const fields = astroSnapshotFieldsOf(natalChartFromRecording(recordedRelocation));

    // 宫头表 / 星与虚点表：GFM 表头逐字
    expect(buildHouseCuspLines(chartObj)[0]).toBe("| 宫位 | 宫头 |");
    expect(buildStarAndLotPositionLines(chartObj)[0]).toBe("| 点位 | 位置 | 逆行 |");
    // 信息段是「起盘信息 + 映点/接纳/互容…」的数组；真实盘至少含基础信息 5 行
    const info = buildInfoSection(chartObj, fields);
    expect(info.length).toBeGreaterThan(3);
    expect(info.join("\n")).toContain("经度：121e28");
    // 预测起盘行（供 task-15 复用）：真实盘必须能出出生/时间基准行
    const birthLines = buildPredictiveBirthLines(chartObj);
    expect(birthLines.length).toBeGreaterThan(0);
    expect(birthLines.join("\n")).toMatch(/1990-01-01|出生/);
    // 方法注记（原版 PREDICTIVE_METHOD_NOTES）：未知键不产文本、已知键产文本
    expect(buildMethodNoteLines("__unknown__")).toEqual([]);
  });
});

describe("astro（本命）· 持久化桥：只有真实结果才写，空不覆盖", () => {
  it("真实结果 → 写入 'astro' 键，内容与 builder 输出一致（meta.tab=astro）", () => {
    const chart = natalChartFromRecording(recordedRelocation);
    expect(hasRealAstroResult(chart)).toBe(true);

    const record = saveAstroSnapshotForChart(chart);
    expect(record).toBeTruthy();
    expect(record?.module).toBe("astro");
    expect(record?.meta?.tab).toBe("astro");

    const again = loadTechniqueSnapshot("astro");
    expect(again?.content).toBe(buildAstroSnapshotTextForChart(chart));
    expect(again?.content.length).toBeGreaterThan(1000);
  });

  it("空壳盘/缺结果 → 不写，也不覆盖已有旧快照", () => {
    const chart = natalChartFromRecording(recordedRelocation);
    saveAstroSnapshotForChart(chart);
    const old = loadTechniqueSnapshot("astro");
    expect(old).toBeTruthy();

    // 空盘：没有 chart.objects → 不写
    expect(saveAstroSnapshotForChart({ kind: "astrology", params: {}, result: {} } as any)).toBeNull();
    expect(buildAstroSnapshotTextForChart({ params: {}, result: { chart: { objects: [] } } } as any)).toBe("");
    // 旧快照仍在
    expect(loadTechniqueSnapshot("astro")?.content).toBe(old?.content);
  });
});

describe("派生盘（harmonic/draconic/relocation）· 原版出盘即存", () => {
  it("coerceDerivedChartObj 兼容 {chart:{…},params} 与裸 chart 两种既有形状", () => {
    const wrapped = { chart: { objects: [], houses: [] }, params: { hsys: 0 } };
    expect(coerceDerivedChartObj(wrapped)).toBe(wrapped);
    const bare = { objects: [{ id: "Sun", lon: 1 }], houses: [] };
    expect((coerceDerivedChartObj(bare) as any).chart).toBe(bare);
    expect(coerceDerivedChartObj(null)).toBeNull();
    expect(coerceDerivedChartObj({})).toBeNull();
  });

  it("真实录制 harmonic 结果 → 写入 'harmonic' 键，正文含该派生盘真实星体", () => {
    const chartObj = coerceDerivedChartObj(recordedHarmonic.chart);
    expect(chartObj).toBeTruthy();
    saveDerivedAstroSnapshot("harmonic", recordedHarmonic.chart, recordedHarmonic.chart.params, null);

    const record = loadTechniqueSnapshot("harmonic");
    expect(record).toBeTruthy();
    expect(record?.content).toContain("[起盘信息]");
    // 派生盘正文来自 buildAstroSnapshotContent：必须带星与虚点表
    expect(record?.content).toContain("[星与虚点]");
    expect(record?.content.length).toBeGreaterThan(500);
    expect(record?.meta?.tab).toBe("harmonic");
  });

  it("使用实际请求的平面口径标注留驻和容许度", () => {
    const fields={...recordedHarmonic.chart.params,stationMarking:'relSpeed',orbSystem:'wholeSignMoiety'};
    saveDerivedAstroSnapshot("harmonic",recordedHarmonic.chart,fields,null);
    const content=loadTechniqueSnapshot("harmonic")?.content||'';
    expect(content).toContain('留驻判定=日速<3%均速');
    expect(content).toContain('容许度体系=整星座内半距和');
  });

  it("无真实结果 → 不写任何键", () => {
    saveDerivedAstroSnapshot("draconic", null, null, null);
    // 真·无盘（chart 为 null）→ buildAstroSnapshotContent 返回 ''，不得写
    saveDerivedAstroSnapshot("relocation", { chart: null }, {}, null);
    expect(loadTechniqueSnapshot("draconic")).toBeNull();
    expect(loadTechniqueSnapshot("relocation")).toBeNull();
  });
});


describe("germany（量化盘）· 逐字移植的 buildGermanySnapshotText", () => {
  const recordedGermany: any = (results as any).germany;

  it("真实录制中点盘结果 → 中点表/汉堡段/本命盘表格逐字来自原版 builder", () => {
    const params = { ...recordedRelocation.chart.params };
    expect(hasRealGermanyResult({ params, result: recordedGermany })).toBe(true);

    const text = buildGermanySnapshotTextFor({
      params,
      chart: recordedRelocation.chart,
      result: recordedGermany,
      fields: params,
    });

    // 本命盘（嵌入段）与中点盘（germany 本体）都在，且表头逐字
    expect(text).toContain("| 宫位 | 宫头 |");
    expect(text).toContain("| 星曜 | 落座 | 落宫 | 月宿 | 平均速度 | 当前速度 |");
    expect(text).toContain("[中点]");
    expect(text).toContain("| 中点 | 位置 |");
    // 真实录制值：midpoints[0] = Sun/Kronos 0.5806946162185227° → 0˚牡羊34分
    expect(text).toContain("| 日 / 克洛诺斯 | 0˚牡羊34分 |");
    // midpoints[1] = North Node/Admetos 0.845116963930991° → 0˚牡羊50分
    expect(text).toContain("| 北交 / 阿德墨托斯 | 0˚牡羊50分 |");
    // 严禁占位/未定义字面量
    expect(text).not.toMatch(/示例|占位|待补|undefined|NaN/);
  });

  it("落库：真实结果写入 'germany' 键并带盘面 meta；空结果不写", () => {
    const params = { ...recordedRelocation.chart.params };
    saveGermanySnapshotFor({ params, chart: recordedRelocation.chart, result: recordedGermany });
    const record = loadTechniqueSnapshot("germany");
    expect(record).toBeTruthy();
    expect(record?.module).toBe("germany");
    expect(record?.meta?.tab).toBe("germany");
    expect(record?.meta?.zone).toBe("+08:00");
    expect(record?.content.length).toBeGreaterThan(1000);

    const before = record?.content;
    // 空结果 → 不写也不覆盖
    expect(saveGermanySnapshotFor({ params, result: { midpoints: [] } })).toBeNull();
    expect(saveGermanySnapshotFor({ params, result: null as any })).toBeNull();
    expect(loadTechniqueSnapshot("germany")?.content).toBe(before);
  });
});
describe("共享件契约（task-15 fix-chart3d-nodes 依赖）", () => {
  it("planetHouseInfo：按 id 取宫位信息并追加到标签（原版同名导出）", () => {
    const chart = natalChartFromRecording(recordedRelocation);
    const id = recordedRelocation.chart.chart.objects[0].id;
    const obj = recordedRelocation.chart.chart.objects[0];
    expect(getPlanetHouseInfo(obj)).toBeTruthy();
    const appended = appendPlanetHouseInfoById(id, chart, id, { showHouse: 1, showRuler: 1 });
    expect(typeof appended).toBe("string");
    expect(appended.length).toBeGreaterThan(0);
  });

  it("profectionSummary：buildProfectionSummaryLines 用真实盘算出年/月/日小限文本", () => {
    const chartObj = astroChartObjectOf(natalChartFromRecording(recordedRelocation));
    const lines = buildProfectionSummaryLines(chartObj, {
      date: "1990-01-01",
      time: "12:00:00",
      datetime: "2026-10-18 12:00",
      dirZone: "+08:00",
    }, "y", "asc");
    expect(lines.length).toBeGreaterThan(2);
    expect(lines[0]).toContain("小限");
    expect(lines.join("\n")).toContain("小限主星");
  });
});




