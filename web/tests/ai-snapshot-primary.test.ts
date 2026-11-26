/**
 * 主限法两键（primarydirect / primarydirchart）AI 快照金标测试（task-19）。
 *
 * 金标来源：`scripts/ai-oracle/gen-primary-oracle.mjs` —— **直接执行星阙原版源码**
 * （行区间逐字节抽取 + esbuild + 冻结时钟），输出写在
 * `tests/fixtures/ai-primary-oracle.json`。本测试把同一 fixture 喂给**本仓逐字移植版**，
 * 断言与 oracle **逐字节相等**（不是"看起来像"，而是 `toBe` + sha256 双保险）。
 *
 * 口径（Lead 已批准）：「格式层逐字 + 取数层替换」。
 *  - 格式层：builder 文案/顺序逐字（由上面的字节比对证明）；
 *  - 取数层：原版 `chartObj.predictives.primaryDirection`（后端 /predict/pd 原始元组）在
 *    本仓由 `primaryDirectPersist.ts` 从原生 `PdEventRow[]` 还原（见该文件头登记）；
 *    primarydirchart 的 `currentDt/currentArc/dirChart` 来自本仓主限事件面板的原生结果。
 *
 * 冻结时钟：oracle 侧 Date 冻结为 fixtures.frozenNow；本测试用 vi.setSystemTime 同刻，
 * 使「[当前时点]／表中距今最近行」这些依赖 now 的行逐字节一致。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";

import fixtures from "./fixtures/ai-primary-fixtures.json";
import oracle from "./fixtures/ai-primary-oracle.json";

import { buildPrimaryDirectSnapshotText } from "../src/ai/original/astro/primaryDirectSnapshot";
import {
  buildPrimaryDirChartSnapshotText,
} from "../src/ai/original/astro/primaryDirChartSnapshot";
import {
  buildPrimaryDirectSnapshotTextFor,
  hasRealPrimaryDirectRows,
  primaryDirectTuplesFromRows,
  primaryDirectChartObjectOf,
  savePrimaryDirectSnapshotFor,
} from "../src/ai/original/astro/primaryDirectPersist";
import {
  __resetTechniqueSnapshots,
  loadTechniqueSnapshot,
  resolveTechniqueSnapshotForChart,
} from "../src/ai/techniqueSnapshots";
import { sourceSignature } from "../src/ai/sourceIdentity";
import moment from "../src/ai/original/astro/momentShim";

const frozenNow = (oracle as any).frozenNow as string;
const fixtureCases = (fixtures as any).cases;
const expected = (oracle as any).expected as Record<string, string>;
const expectedSha256 = (oracle as any).expectedSha256 as Record<string, string>;

const sha = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

beforeEach(() => {
  __resetTechniqueSnapshots();
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(frozenNow));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("primarydirect · 格式层与原版 builder 逐字节一致（oracle）", () => {
  it("同一 chartObj → 本仓移植版输出 === 原版输出（含 sha256）", () => {
    const chartObj = fixtureCases.primarydirect.chartObj;
    const ours = buildPrimaryDirectSnapshotText(chartObj);
    expect(ours).toContain('日期年长：实际天数');
    expect(ours).toContain('传统逆向：开');
    expect(ours).toContain('相位点黄纬：在黄道上');
    const pointOptions = '忽略应星黄纬：关\n忽略迫星黄纬：关\n月亮视差：关\n真位置：关\n';
    expect(ours).toContain(pointOptions);
    // The v3.12 oracle predates these additions. Compare every original
    // line byte-for-byte while separately asserting the new settings above.
    const v312 = ours.replace('日期年长：实际天数\n', '')
      .replace('相位侧：两侧都出\n', '').replace('传统逆向：开\n', '').replace('相位点黄纬：在黄道上\n', '').replace(pointOptions, '');
    expect(v312).toBe(expected.primarydirect);
    expect(sha(v312)).toBe(expectedSha256.primarydirect);
  });

  it("快照确实包含原版三段骨架与真实行（不是空壳通过）", () => {
    const text = expected.primarydirect;
    expect(text).toContain("[出生时间]");
    expect(text).toContain("[星盘信息]");
    expect(text).toContain("[主限法设置]");
    expect(text).toContain("[主限法表格]");
    expect(text).toContain("推运方法：");
    expect(text).toContain("度数换算：");
    expect(text).toMatch(/\| Arc \| 迫星 \| 应星 \| 日期\(UTC\) \|/);
    // 真实元组行：arc 12.345 → 12度20分（原版 degreeText 取 floor）
    expect(text).toMatch(/\| 1[23]度\d+分 \|/);
    // 扩展行语义短名（PD_/T_/FS_ 前缀）不得以裸 ID 出现
    expect(text).not.toMatch(/PD_[A-Za-z]/);
    expect(text).not.toMatch(/T_[A-Za-z]/);
    expect(text).not.toMatch(/FS_[A-Za-z]/);
  });
});

describe("primarydirect · 取数层：原生 PdEventRow → 原版元组 → 快照", () => {
  const rows = [
    { degree: 12.345, promittorId: "Sun", significatorId: "MC", date: "2026-10-19 00:00:00" },
    { degree: 23.5, promittorId: "Moon", significatorId: "Asc", date: "2027-04-02 06:30:00" },
  ];

  it("元组还原形状 = [arc, promittor, significator, ·, dateUTC]（第 4 位 builder 不读）", () => {
    expect(primaryDirectTuplesFromRows(rows)).toEqual([
      [12.345, "Sun", "MC", "", "2026-10-19 00:00:00"],
      [23.5, "Moon", "Asc", "", "2027-04-02 06:30:00"],
    ]);
    expect(hasRealPrimaryDirectRows(rows)).toBe(true);
    expect(hasRealPrimaryDirectRows([])).toBe(false);
    // 缺 arc / 缺两端星体的行不得混进快照（不补造）
    expect(
      primaryDirectTuplesFromRows([
        { degree: null, promittorId: "Sun", significatorId: "MC" },
        { degree: 1, promittorId: "", significatorId: "" },
      ]),
    ).toEqual([]);
  });

  it("实际命盘包装对象使用 result.chart 的星位生成主限结果上下文", () => {
    const natal = { params: { date: '1990/01/01' }, result: { chart: { objects: [{ id: 'Sun', lon: 280 }] } } };
    expect(primaryDirectChartObjectOf({ rows, chart: natal, params: natal.params })?.chart).toEqual(natal.result.chart);
  });

  it("落库：真实行 → 写入 'primarydirect' 键且含表格行；空行不写不覆盖", () => {
    const input = {
      rows,
      chart: fixtureCases.primarydirect.chartObj.chart,
      params: { ...fixtureCases.primarydirect.chartObj.params },
    };
    const text = buildPrimaryDirectSnapshotTextFor(input);
    expect(text).toContain("[主限法表格]");
    // 表格行与原版同格式（迫星/应星按 msgWithHouse 渲染；本 fixture 的 AstroMsg 未收录 → 原样输出 id）
    expect(text).toContain("| 12度20分 | Sun | MC | 2026-10-19 00:00:00 |");
    expect(text).toContain("| 23度30分 | Moon | Asc | 2027-04-02 06:30:00 |");
    void text;

    const record = savePrimaryDirectSnapshotFor(input);
    expect(record?.module).toBe("primarydirect");
    expect(record?.meta?.tab).toBe("primarydirect");
    expect(record?.meta?.rows).toBe(2);
    expect(record?.meta?.sourceSignature).toBe(sourceSignature(input.chart));
    expect(resolveTechniqueSnapshotForChart("primarydirect", input.chart)).not.toBeNull();
    expect(resolveTechniqueSnapshotForChart("primarydirect", {
      ...input.chart,
      params: { ...(input.chart.params || {}), lon: "121e16" },
    })).toBeNull();
    const stored = loadTechniqueSnapshot("primarydirect");
    expect(stored?.content).toBe(text);

    const before = stored?.content;
    expect(savePrimaryDirectSnapshotFor({ rows: [], chart: input.chart, params: input.params })).toBeNull();
    expect(loadTechniqueSnapshot("primarydirect")?.content).toBe(before);
  });
});

describe("primarydirchart · 格式层与原版 builder 逐字节一致（oracle）", () => {
  it("同一 chartObj/currentDt/currentArc/dirChart → 本仓移植版输出 === 原版输出", () => {
    const c = fixtureCases.primarydirchart;
    const currentDt = moment(c.currentDtText, "YYYY-MM-DD HH:mm:ss");
    const ours = buildPrimaryDirChartSnapshotText(c.chartObj, currentDt, c.currentArc, c.dirChart);
    expect(ours).toContain('日期年长：实际天数');
    expect(ours).toContain('弧算法（主限法表用）：Ptolemy（半弧）');
    expect(ours).toContain('盘面宫制（外圈宫头）：Alcabitius');
    const v312 = ours.replace('日期年长：实际天数\n', '')
      .replace('弧算法（主限法表用）：Ptolemy（半弧）\n盘面宫制（外圈宫头）：Alcabitius', '推运方法：Alchabitius');
    expect(v312).toBe(expected.primarydirchart);
    expect(sha(v312)).toBe(expectedSha256.primarydirchart);
  });

  it('3.13 格式显示独立的弧算法、宫制与几何口径', () => {
    const c = fixtureCases.primarydirchart;
    const chartObj={...c.chartObj,params:{...c.chartObj.params,pdtype:0,pdProjection:'placidus',pdGeometry:'classic',pdFrame:'koch',pdYearDays:1,pdTimeKey:'TrueSolarArc',pdSolarArcRegressive:1}};
    const text=buildPrimaryDirChartSnapshotText(chartObj,moment(c.currentDtText,'YYYY-MM-DD HH:mm:ss'),c.currentArc,c.dirChart);
    expect(text).toContain('弧算法（主限法表用）：Placidus（半弧严密）（经典）\n盘面宫制（外圈宫头）：Koch');
    expect(text).toContain('日期年长：365 / 366');
    expect(text).toContain('逆向弧用出生前太阳：开');
  });

  it("快照含内圈本命与外圈主限盘两段真实星位；缺 dirChart 时按原版语义写「无」而不是造位", () => {
    const c = fixtureCases.primarydirchart;
    const text = expected.primarydirchart;
    expect(text).toContain("[本命盘配置]");
    expect(text).toContain("[主限法盘配置]");
    expect(text).toContain("宫位宫头");

    const currentDt = moment(c.currentDtText, "YYYY-MM-DD HH:mm:ss");
    const withoutDir = buildPrimaryDirChartSnapshotText(c.chartObj, currentDt, c.currentArc, null);
    expect(withoutDir).toContain("[主限法盘配置]");
    expect(withoutDir).toContain("无");
    expect(withoutDir).not.toContain("[本命盘配置]\n无");
  });
});


