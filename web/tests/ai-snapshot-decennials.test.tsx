import {chooseSelectValue} from './helpers/select';
import { readFileSync } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { buildDecennialsSnapshotText } from "../src/ai/original/predictive/decennialsSnapshot";
import {
  DECENNIALS_AI_MODES,
  DECENNIALS_CALENDAR_TYPES,
  DECENNIALS_DAY_METHODS,
  DECENNIALS_DEFAULT_AI_MODE,
  DECENNIALS_ORDER_TYPES,
  DECENNIALS_START_MODES,
} from "../src/ai/original/predictive/decennialsSnapshot";
import {
  DECENNIAL_CALENDAR_TRADITIONAL,
  DECENNIAL_DAY_METHOD_VALENS,
  DECENNIAL_ORDER_ZODIACAL,
  DECENNIAL_START_MODE_SECT_LIGHT,
  buildDecennialTimeline,
} from "../src/direction/decennialsOriginalSource";
import { AstroDecennialsOriginalPanel } from "../src/direction/AstroDecennialsOriginalPanel";
import { buildMethodNoteLines } from "../src/ai/original/predictive/predictiveBase";
import {
  __resetTechniqueSnapshots,
  listTechniqueSnapshots,
  loadTechniqueSnapshot,
  resolveTechniqueSnapshot,
  resolveTechniqueSnapshotForChart,
  saveTechniqueSnapshot,
} from "../src/ai/techniqueSnapshots";
import { sourceSignature } from "../src/ai/sourceIdentity";

/**
 * 「十年大运（decennials）」AI 快照金标（task-22）。
 *
 * 期望值来源（**非本仓自证**）：`tests/fixtures/ai-decennials-oracle.json` 由
 * `scripts/ai-oracle/gen-decennials-oracle.mjs` 生成 —— 该脚本按 sha256 校验原版文件后，
 * 按 1-based 行区间从 **星阙原版源码** 逐字节抽出 AI 快照链
 * （components/astro/AstroDecennials.js:39-61,70-332 的纯函数区间 + utils/astroAiSnapshot.js:1956-2146），
 * 并以整文件 import 的**原版 utils/decennials.js**（moment 由 oracle 侧注入最小 shim）执行 timeline，
 * 在 node 内以冻结时刻跑出期望文本。本测试断言 = 本仓移植版输出与原版 builder 输出**逐字相同**。
 *
 * 输入 fixture（`tests/fixtures/ai-decennials-fixtures.json`）是结构化输入（形状对齐原版 chartObj），
 * 不是后端录制值。两个 fixture/oracle 文件均为 decennials 专属（不与他人共享）。
 */
const oracle: any = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/ai-decennials-oracle.json"), "utf8"),
);
const fixtureSource: any = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/ai-decennials-fixtures.json"), "utf8"),
);
const oracleV312: any = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/ai-decennials-v312-oracle.json"), "utf8"),
);
const FROZEN_NOW = oracle.meta.frozenNow as string;
const CASE_KEYS = Object.keys(oracle.cases);
const EMPTY_KEYS = CASE_KEYS.filter((key) => oracle.cases[key].expected === "");

function sha256Upper(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex").toUpperCase();
}

/** 与 builder 相同的 settings 缺省回退（用于 timeline probe 对拍）。 */
function resolvedSettings(opts: any) {
  const o = opts || {};
  return {
    startMode: o.startMode || DECENNIAL_START_MODE_SECT_LIGHT,
    orderType: o.orderType || DECENNIAL_ORDER_ZODIACAL,
    dayMethod: o.dayMethod || DECENNIAL_DAY_METHOD_VALENS,
    calendarType: o.calendarType || DECENNIAL_CALENDAR_TRADITIONAL,
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(FROZEN_NOW));
  localStorage.removeItem('horosa.direction.settings.v1');
  __resetTechniqueSnapshots();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("十年大运快照 · oracle 元信息与来源可核", () => {
  it("记录生成脚本、原版来源文件、raw/LF 双口径 sha256、抽取区间与归一化声明", () => {
    expect(oracle.meta.generatedBy).toContain("gen-decennials-oracle.mjs");
    expect(oracle.meta.referenceRoot).toContain("astrostudyui");
    expect(oracle.meta.frozenNow).toBe(FROZEN_NOW);
    const files = oracle.meta.sources.map((source: any) => source.file);
    expect(files).toContain("components/astro/AstroDecennials.js");
    expect(files).toContain("utils/decennials.js");
    expect(files).toContain("utils/astroAiSnapshot.js");
    for (const source of oracle.meta.sources) {
      expect(source.sha256, `${source.file} 必须记录 raw sha256`).toMatch(/^[0-9A-F]{64}$/);
      expect(source.sha256Lf, `${source.file} 必须记录 LF 归一 sha256`).toMatch(/^[0-9A-F]{64}$/);
      // 行区间通道记录 ranges；整文件 import 通道显式标记 fullFileImport
      if (source.fullFileImport) expect(source.fullFileImport).toBe(true);
      else expect(source.ranges.length).toBeGreaterThan(0);
    }
    const decennials = oracle.meta.sources.find(
      (source: any) => source.file === "components/astro/AstroDecennials.js",
    );
    const ranges = decennials.ranges.map((range: any) => `${range.from}-${range.to}`);
    expect(ranges).toEqual(["39-61", "70-82", "84-97", "99-117", "119-154", "156-182", "184-292", "298-332"]);
    const engine = oracle.meta.sources.find((source: any) => source.file === "utils/decennials.js");
    // 与本仓 direction/decennialsOriginalSource.ts 头注登记的上游 LF sha256 一致
    expect(engine.sha256Lf).toBe("7900F8CAB7307B767986EB9252B20FC3E554D5EB71DEB8DF7E1FAE3D201CE5D0");
    expect(oracle.meta.normalizations.join("\n")).toMatch(/moment/);
    expect(oracle.meta.keys).toEqual(CASE_KEYS);
    expect(CASE_KEYS.sort()).toEqual(Object.keys(fixtureSource.cases).sort());
    expect(EMPTY_KEYS).toEqual(["dec-no-birth-empty", "dec-null-chart"]);
  });

  it("模块加载即自证完整：选项数组全部来自真实常量（防「抽了区间却漏 import」的 ReferenceError）", () => {
    // 该断言在模块求值期就会暴露未定义符号（原版 :280-292 的选项数组引用三个非默认常量）。
    expect(DECENNIALS_START_MODES.length).toBe(8); // 得时光体 + 七行星
    expect(DECENNIALS_START_MODES[0].value).toBe("sect_light");
    expect(DECENNIALS_START_MODES.map((item: any) => item.value)).toContain("Saturn");
    expect(DECENNIALS_ORDER_TYPES.map((item: any) => item.value)).toEqual(["zodiacal", "chaldean"]);
    expect(DECENNIALS_DAY_METHODS.map((item: any) => item.value)).toEqual(["valens", "hephaistio"]);
    expect(DECENNIALS_CALENDAR_TYPES.map((item: any) => item.value)).toEqual([
      "calendar_360",
      "calendar_365_25",
    ]);
    expect(DECENNIALS_AI_MODES.map((item: any) => item.value)).toEqual([
      "l1_all",
      "l2_in_l1",
      "l3_in_l2",
      "l4_in_l3",
    ]);
    expect(DECENNIALS_DEFAULT_AI_MODE).toBe("l1_all");
    for (const group of [
      DECENNIALS_START_MODES,
      DECENNIALS_ORDER_TYPES,
      DECENNIALS_DAY_METHODS,
      DECENNIALS_CALENDAR_TYPES,
      DECENNIALS_AI_MODES,
    ]) {
      for (const item of group) {
        expect(typeof item.value).toBe("string");
        expect(`${item.value}`.length).toBeGreaterThan(0);
        expect(typeof item.label).toBe("string");
        expect(`${item.label}`.length).toBeGreaterThan(0);
      }
    }
  });
});

describe("十年大运快照 · 与原版 builder 逐字一致", () => {
  it.each(CASE_KEYS)("%s：本仓输出与 v3.12 和真实 moment 的结果逐字一致", (key) => {
    const { fixture, expected, expectedSha256 } = oracle.cases[key];
    // Preserve the historical oracle's integrity while comparing to the newer
    // reference, which fixes age calculation when birth and device zones differ.
    expect(sha256Upper(expected)).toBe(expectedSha256);
    const actual = buildDecennialsSnapshotText(fixture.chartObj, fixture.opts);
    expect(actual).toBe(oracleV312.cases[key].expected);
  });

  it("非空 case 必须真的产出正文（防空转金标）", () => {
    for (const key of CASE_KEYS) {
      if (EMPTY_KEYS.includes(key)) continue;
      expect(oracle.cases[key].expected.length, `${key} 期望文本不能为空`).toBeGreaterThan(500);
      expect(oracle.cases[key].expected).toContain("[十年大运设置]");
    }
  });

  it.each(CASE_KEYS.filter((key) => !EMPTY_KEYS.includes(key)))(
    "%s：timeline probe（起运星/L1 段数/首末区间）与原版引擎一致",
    (key) => {
      const { fixture, probe } = oracle.cases[key];
      const timeline = buildDecennialTimeline(fixture.chartObj, resolvedSettings(fixture.opts));
      expect(timeline.resolvedStartPlanet).toBe(probe.resolvedStartPlanet);
      expect(timeline.list.length).toBe(probe.l1Count);
      expect(timeline.list[0].startText).toBe(probe.first.startText);
      expect(timeline.list[0].endText).toBe(probe.first.endText);
      expect(timeline.list[0].planet).toBe(probe.first.planet);
      const last = timeline.list[timeline.list.length - 1];
      expect(last.startText).toBe(probe.last.startText);
      expect(last.endText).toBe(probe.last.endText);
      expect(last.planet).toBe(probe.last.planet);
    },
  );
});

describe("十年大运快照 · 真实字段逐项落在正文里", () => {
  it("默认口径：起盘信息 + 四项设置 + L1 全列 + 当前时点 + 方法说明", () => {
    const text = buildDecennialsSnapshotText(
      oracle.cases["dec-l1-all-day-zodiacal-valens-360"].fixture.chartObj,
      {},
    );
    expect(text.startsWith("[起盘信息]")).toBe(true);
    expect(text).toContain("出生时间：2000-01-01 12:00:00 星期六");
    expect(text).toContain("真太阳时：2000-01-01 11:57:12");
    expect(text).toContain("经纬度：116.40 39.90");
    expect(text).toContain("时区：+08:00");
    expect(text).toContain("[十年大运设置]");
    expect(text).toContain("起运主星：得时光体（日）");
    expect(text).toContain("实际起运：太阳");
    expect(text).toContain("分配次序：实际黄道次序");
    expect(text).toContain("日限体系：Valens（精确）");
    expect(text).toContain("时间口径：360天/年（按30天/月换算）");
    expect(text).toContain("[基于太阳起运]");
    expect(text).toContain("AI输出模式：输出所有L1（年主星+时间）");
    // 7 个 L1 段 + 当前段标记 + 名义时长括号
    expect(text.match(/^L1-\d：/gm)).toHaveLength(7);
    expect(text).toContain("L1-3：火星-2021-03-11 - 2031-10-15（名义：21年6个月 - 32年3个月）-当前");
    expect(text).toContain("[当前时点]");
    expect(text).toContain("导出时刻：2026-10-18 12:00");
    expect(text).toContain("盘主当前年龄：26.8 岁");
    expect(text).toContain(
      "当前所处：L1 火星期（2021-03-11 至 2031-10-15） / L2 土星期（2026-02-13 至 2028-08-01）",
    );
    expect(text).toContain("[方法说明]");
    for (const line of buildMethodNoteLines("decennials")) {
      expect(text).toContain(line);
    }
  });

  it("AI 模式切换（L2/L3/L4）真的改变输出深度，且层级编号来自真实索引", () => {
    const chartObj = oracle.cases["dec-l3-in-l2"].fixture.chartObj;
    const l1 = buildDecennialsSnapshotText(chartObj, { aiMode: "l1_all" });
    const l2 = buildDecennialsSnapshotText(chartObj, { aiMode: "l2_in_l1", aiL1Idx: 1 });
    const l3 = buildDecennialsSnapshotText(chartObj, { aiMode: "l3_in_l2", aiL1Idx: 0, aiL2Idx: 2 });
    const l4 = buildDecennialsSnapshotText(chartObj, { aiMode: "l4_in_l3", aiL1Idx: 1, aiL2Idx: 1, aiL3Idx: 3 });
    expect(l1.match(/^L1-\d：/gm)).toHaveLength(7);
    expect(l1).not.toContain("L2-1：");
    expect(l2).toContain("L1-2：");
    expect(l2.match(/^L2-\d：/gm)).toHaveLength(7);
    expect(l2).not.toContain("L3-1：");
    expect(l3).toContain("L1-1：");
    expect(l3).toContain("L2-3：");
    expect(l3.match(/^L3-\d：/gm)).toHaveLength(7);
    expect(l4).toContain("L1-2：");
    expect(l4).toContain("L2-2：");
    expect(l4).toContain("L3-4：");
    expect(l4.match(/^L4-\d：/gm)).toHaveLength(7);
    // 时级 L4 区间带时分（原版 withTime 口径），且不越出父级 L3
    expect(l4).toMatch(/L4-1：[^\n]*\d{2}:\d{2} - [^\n]*\d{2}:\d{2}/);
  });

  it("四项口径真的改变起运与顺序（不是把设置吞掉）", () => {
    const chartObj = oracle.cases["dec-l1-all-day-zodiacal-valens-360"].fixture.chartObj;
    const base = buildDecennialsSnapshotText(chartObj, {});
    const chaldean = buildDecennialsSnapshotText(chartObj, {
      orderType: "chaldean",
      dayMethod: "hephaistio",
      calendarType: "calendar_365_25",
    });
    const jupiter = buildDecennialsSnapshotText(chartObj, { startMode: "Jupiter" });
    expect(base).toContain("分配次序：实际黄道次序");
    expect(chaldean).toContain("分配次序：迦勒底星序");
    expect(chaldean).toContain("日限体系：Hephaistio（原表日数）");
    expect(chaldean).toContain("时间口径：365.25天/年");
    expect(base).not.toBe(chaldean);
    expect(jupiter).toContain("起运主星：木星");
    expect(jupiter).toContain("实际起运：木星");
    expect(jupiter).not.toBe(base);
  });

  it("夜生盘/无黄道次序黄经时如实回退（不编造起运星）", () => {
    const night = buildDecennialsSnapshotText(
      oracle.cases["dec-l1-all-night-chaldean-hephaistio-365"].fixture.chartObj,
      { orderType: "chaldean", dayMethod: "hephaistio", calendarType: "calendar_365_25" },
    );
    expect(night).toContain("起运主星：得时光体（月）");
    expect(night).toContain("盘型：夜生盘");
    const partial = buildDecennialsSnapshotText(
      oracle.cases["dec-l1-all-partial-planets"].fixture.chartObj,
      {},
    );
    // 三颗行星不足以排黄道次序 → 原版 buildZodiacalOrder 回退七政固定顺序，起运星仍取日
    expect(partial).toContain("实际起运：太阳");
    expect(partial).toContain("L1-1：太阳-");
  });
});

describe("十年大运快照 · 无真实结果不得产文本（fail-closed）", () => {
  it("null chartObj / 无出生时刻 / 坏日期 → 空串（面板据此不落库）", () => {
    expect(buildDecennialsSnapshotText(null, {})).toBe("");
    expect(buildDecennialsSnapshotText({ params: {}, chart: { isDiurnal: true } }, {})).toBe("");
    expect(
      buildDecennialsSnapshotText({ params: { date: "not-a-date", time: "xx" }, chart: { isDiurnal: true } }, {}),
    ).toBe("");
  });

  it("空文本不覆盖旧快照（原版 latest-wins + 空不覆盖语义）", () => {
    const first = saveTechniqueSnapshot("decennials", "REAL-SNAPSHOT", { tab: "decennials" });
    expect(first?.content).toBe("REAL-SNAPSHOT");
    const second = saveTechniqueSnapshot("decennials", "", { tab: "decennials" });
    expect(second).toBeNull();
    expect(loadTechniqueSnapshot("decennials")?.content).toBe("REAL-SNAPSHOT");
  });
});

describe("十年大运面板接线 · 真实 timeline → 快照（与原版逐字一致）", () => {
  function wrapChart(chartObj: any) {
    return { kind: "astro", params: chartObj.params, result: { chart: chartObj.chart } };
  }

  it("默认口径：面板挂载即落库，正文 = 同一输入的原版 builder 输出（逐字节）", () => {
    const fixture = oracle.cases["dec-l1-all-day-zodiacal-valens-360"].fixture;
    render(<AstroDecennialsOriginalPanel chart={wrapChart(fixture.chartObj)} />);
    const record = loadTechniqueSnapshot("decennials");
    expect(record).not.toBeNull();
    expect(record!.content).toBe(oracle.cases["dec-l1-all-day-zodiacal-valens-360"].expected);
    expect(record!.meta).toMatchObject({
      tab: "decennials",
      startMode: "sect_light",
      orderType: "zodiacal",
      dayMethod: "valens",
      calendarType: "calendar_360",
      mode: "l1_all",
    });
    const wrapped = wrapChart(fixture.chartObj);
    expect(record!.meta?.sourceSignature).toBe(sourceSignature(wrapped));
    expect(resolveTechniqueSnapshotForChart("decennials", wrapped)).not.toBeNull();
    expect(resolveTechniqueSnapshotForChart("decennials", {
      ...wrapped,
      params: { ...wrapped.params, lon: "121e16" },
    })).toBeNull();
    // AI 挂载读取路径（originalTechniqueRegistry 的 decennials 键 → techniqueSnapshots 解析）
    expect(resolveTechniqueSnapshot("decennials")?.content).toBe(record!.content);
    expect(screen.getByLabelText("瓦伦斯十年大运四级系统")).toBeTruthy();
  });

  it("切主管排列/日数算法/历法长度 → 快照按新口径重建（与原版同口径 case 逐字一致）", () => {
    const fixture = oracle.cases["dec-l1-all-day-chaldean-hephaistio-365"].fixture;
    render(<AstroDecennialsOriginalPanel chart={wrapChart(fixture.chartObj)} />);
    chooseSelectValue('十年大运主星排列','chaldean');
    chooseSelectValue('十年大运日数算法','hephaistio');
    chooseSelectValue('十年大运历法长度','calendar_365_25');
    const record = loadTechniqueSnapshot("decennials");
    expect(record!.content).toBe(oracle.cases["dec-l1-all-day-chaldean-hephaistio-365"].expected);
    expect(record!.meta).toMatchObject({
      orderType: "chaldean",
      dayMethod: "hephaistio",
      calendarType: "calendar_365_25",
    });
  });

  it("切换起运主星 → 快照起运星随之改变（与原版同口径 case 逐字一致）", () => {
    const fixture = oracle.cases["dec-l1-all-day-start-jupiter"].fixture;
    render(<AstroDecennialsOriginalPanel chart={wrapChart(fixture.chartObj)} />);
    chooseSelectValue('十年大运起始主星','Jupiter');
    const record = loadTechniqueSnapshot("decennials");
    expect(record!.content).toBe(oracle.cases["dec-l1-all-day-start-jupiter"].expected);
    expect(record!.content).toContain("实际起运：木星");
    expect(record!.meta).toMatchObject({ startMode: "Jupiter" });
  });

  it("空命盘不产出快照，也不覆盖已有快照", () => {
    render(<AstroDecennialsOriginalPanel />);
    expect(listTechniqueSnapshots()).toHaveLength(0);
    saveTechniqueSnapshot("decennials", "OLD-REAL", { tab: "decennials" });
    cleanup();
    render(<AstroDecennialsOriginalPanel />);
    expect(loadTechniqueSnapshot("decennials")?.content).toBe("OLD-REAL");
  });
});
