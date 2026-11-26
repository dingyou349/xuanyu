import { readFileSync } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildPlanetaryAgesSnapshotText } from "../src/ai/original/predictive/planetaryAgesSnapshot";
import { buildPredictiveSnapshotText } from "../src/ai/original/predictive/predictiveAiSnapshot";
import { buildFirdariaSnapshotText } from "../src/ai/original/predictive/firdariaSnapshot";
import { buildDistributionsSnapshotText } from "../src/ai/original/predictive/distributionsSnapshot";
import { buildAgePointSnapshotText } from "../src/ai/original/predictive/agePointSnapshot";
import { buildYearSystem129SnapshotText } from "../src/ai/original/predictive/yearSystem129Snapshot";
import year129V313 from "./fixtures/ai-yearsystem129-v313-oracle.json";
import {agepointV313,distributionsV313} from "./fixtures/v313-fixtures";
import {
  buildCurrentMomentLines,
  buildMethodNoteLines,
  buildPredictiveBirthLines,
  PREDICTIVE_METHOD_NOTES,
} from "../src/ai/original/predictive/predictiveBase";
import {
  loadTechniqueSnapshot,
  saveTechniqueSnapshot,
  __resetTechniqueSnapshots,
} from "../src/ai/techniqueSnapshots";

/**
 * 星运时限族 AI 快照（task-15）金标。
 *
 * 期望值来源（**非本仓自证**）：`tests/fixtures/ai-predictive-oracle.json` 由
 * `scripts/ai-oracle/gen-predictive-oracle.mjs` 生成 —— 该脚本按行区间从**原版源码**
 * （astrostudyui/src：utils/astroAiSnapshot.js:1956-2146、components/astro/AstroYearSystem129.js:24-55、
 * utils/planetaryAges.js:15-122）逐字节抽出 builder，用 esbuild 打包后在 node 内以同一冻结时刻执行。
 * 因此本测试断言 = 本仓移植版输出与原版 builder 输出**逐字相同**（含空行/G‑FM 表格式）。
 *
 * 输入 fixture（`tests/fixtures/ai-predictive-fixtures.json`）是结构化输入，不是后端录制值；
 * 其形状对齐原版 chartObj（params/chart/predictives），已在文件内注明。
 */
const oracle: any = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/ai-predictive-oracle.json"), "utf8"),
);
const FROZEN_NOW = oracle.meta.frozenNow as string;

function sha256Upper(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex").toUpperCase();
}

/** 每个键对应本仓移植 builder（predictive 族统一走 buildPredictiveSnapshotText + methodKey）。 */
const PREDICTIVE_KEYS = ["profection", "solararc", "solarreturn", "lunarreturn", "givenyear"];
const ALL_KEYS = ["yearsystem129", "planetaryages", "firdaria", "distributions", "agepoint", ...PREDICTIVE_KEYS];

function buildForKey(key: string): string {
  const fixture = oracle.cases[key].fixture;
  if (key === "yearsystem129") return buildYearSystem129SnapshotText(year129V313.chart, year129V313.opts);
  if (key === "planetaryages") return buildPlanetaryAgesSnapshotText(fixture.chartObj);
  if (key === "firdaria") return buildFirdariaSnapshotText(fixture.chartObj);
  if (key === "distributions") return buildDistributionsSnapshotText(distributionsV313.cases[0].chart,distributionsV313.cases[0].result,distributionsV313.cases[0].opts);
  if (key === "agepoint") return buildAgePointSnapshotText(agepointV313.cases[0].chart, agepointV313.cases[0].agepoint, agepointV313.cases[0].opts);
  const p = fixture.predictive;
  return buildPredictiveSnapshotText(p.natalChartObj, p.params, p.result, p.methodKey || key);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(FROZEN_NOW));
  __resetTechniqueSnapshots();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("星运时限族快照 · 与原版 builder 逐字一致", () => {
  it("oracle 元信息完整（记录来源文件 + sha256 + 抽取行区间 + 归一化声明）", () => {
    expect(oracle.meta.generatedBy).toContain("gen-predictive-oracle.mjs");
    expect(oracle.meta.referenceRoot).toContain("astrostudyui");
    expect(oracle.meta.frozenNow).toBe(FROZEN_NOW);
    const files = oracle.meta.sources.map((s: any) => s.file);
    expect(files).toContain("utils/astroAiSnapshot.js");
    expect(files).toContain("components/astro/AstroYearSystem129.js");
    expect(files).toContain("utils/planetaryAges.js");
    expect(files).toContain("utils/predictiveAiSnapshot.js");
    for (const source of oracle.meta.sources) {
      expect(source.sha256, `${source.file} 必须记录原版 sha256`).toMatch(/^[0-9A-F]{64}$/);
      // 行区间通道记录 ranges；原文件通道（predictiveAiSnapshot）记录 bodyRange
      if (source.ranges) expect(source.ranges.length).toBeGreaterThan(0);
      else expect(source.bodyRange).toBeTruthy();
    }
    expect(oracle.meta.normalizations.join("\n")).toMatch(/moment/);
    expect(Object.keys(oracle.cases).sort()).toEqual([...ALL_KEYS].sort());
  });

  it.each(ALL_KEYS)("%s：本仓移植输出 = 原版 builder 输出（逐字节）", (key) => {
    const expected = key === "yearsystem129" ? year129V313.expected : key === "agepoint" ? agepointV313.cases[0].expected : key === "distributions" ? distributionsV313.cases[0].expected : oracle.cases[key].expected as string;
    expect(expected.length, `${key} 期望文本不能为空`).toBeGreaterThan(0);
    if(!["yearsystem129","agepoint","distributions"].includes(key)) expect(sha256Upper(expected)).toBe(oracle.cases[key].expectedSha256);

    const actual = buildForKey(key);
    expect(actual).toBe(expected);
    if(!["yearsystem129","agepoint","distributions"].includes(key)) expect(sha256Upper(actual)).toBe(oracle.cases[key].expectedSha256);
  });

  it("yearsystem129：真实字段逐项落在快照里（主限/子限/日期/当前时点/方法说明）", () => {
    const text = buildYearSystem129SnapshotText(year129V313.chart,year129V313.opts);
    expect(text.startsWith("[起盘信息]")).toBe(true);
    expect(text).toContain("出生时间：2000-02-29 12:00:00");
    expect(text).toContain("[129年系统表格]");
    expect(text).toContain("| 日(19.00年,起 2000-02-29) | 日 | 2000-02-29 | 2.80 |");
    expect(text).toContain("当前主限：水（起 2026-10-10，时长 20.00 年）");
    expect(text).toContain("[当前时点]");
    expect(text).toContain(`导出时刻：2026-10-18 12:00`);
    expect(text).toContain("[方法说明]");
    expect(text).toContain(PREDICTIVE_METHOD_NOTES.yearsystem129[0]);
  });

  it("planetaryages：七阶表 + 行星年四档 + 当前主政（全部来自真实盘面字段）", () => {
    const text = buildPlanetaryAgesSnapshotText(oracle.cases.planetaryages.fixture.chartObj);
    expect(text).toContain("[行星年龄（Ages of Man）]");
    expect(text).toContain("当前年龄：约 36 岁");
    expect(text).toContain("| 22-41岁 | 日 | 牡羊 22° | ● |"); // 本命落座 + 当前阶段标记
    expect(text).toContain("◆ 行星年四档（小年/中年/大年/极大年）");
    expect(text).toContain("土：小年 30 · 中年 43.5 · 大年 57 · 极大年 465");
    expect(text).toContain("月：小年 25 · 中年 66.5 · 大年 108 · 极大年 520");
    expect(text).toContain("当前主政：日（22-41岁）");
  });
});

describe("星运时限族快照 · 无真实结果不得产文本（fail-closed）", () => {
  it("yearsystem129：缺少盘面返回空串", () => {
    expect(buildYearSystem129SnapshotText({ predictives: { yearsystem129: [] } }, {})).toBe("");
    expect(buildYearSystem129SnapshotText(null, {})).toBe("");
  });

  it("planetaryages：没有盘面对象就返回空串；无 birth 时不推定年龄（不出「当前年龄」行）", () => {
    expect(buildPlanetaryAgesSnapshotText(null)).toBe("");
    const noBirth = buildPlanetaryAgesSnapshotText({ params: {}, chart: {} });
    expect(noBirth).toContain("[行星年龄（Ages of Man）]");
    expect(noBirth).not.toContain("当前年龄：约");
    // 本命落座缺失时如实出 '-'，不编造星座
    expect(noBirth).toContain("| 0-4岁 | 月 | - |  |");
  });

  it("saveTechniqueSnapshot：空文本不覆盖旧值（原版 latest-wins + 空不覆盖语义）", () => {
    expect(saveTechniqueSnapshot("yearsystem129", "")).toBeNull();
    expect(loadTechniqueSnapshot("yearsystem129")).toBeNull();
    const saved = saveTechniqueSnapshot("yearsystem129", buildYearSystem129SnapshotText(year129V313.chart,year129V313.opts), { tab: "yearsystem129" });
    expect(saved?.module).toBe("yearsystem129");
    expect(saved?.meta).toEqual({ tab: "yearsystem129" });
    expect(saveTechniqueSnapshot("yearsystem129", "   ")).toBeNull();
    expect(loadTechniqueSnapshot("yearsystem129")?.content).toContain("[129年系统表格]");
  });

  it("共享 helper 自身的空/缺省行为（与原文 typeof 守卫同义）", () => {
    expect(buildPredictiveBirthLines({})).toEqual([]);
    expect(buildMethodNoteLines("no-such-key")).toEqual([]);
    expect(buildCurrentMomentLines({ params: {} }, []).slice(0, 2)).toEqual([
      "[当前时点]",
      expect.stringContaining("导出时刻：2026-10-18 12:00"),
    ]);
  });
});
