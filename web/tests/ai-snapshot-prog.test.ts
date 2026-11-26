import { readFileSync } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildProgSnapshotText,
  buildVedicProgSnapshotText,
  MINOR_VARIANT_LABEL,
} from "../src/ai/original/astro/progSnapshot";
import { buildReturnTimelineSnapshotText } from "../src/ai/original/astro/returnTimelineSnapshot";
import { applyUnavailableEclipsesNote, buildEphemerisSnapshotText, ephemerisLimitsText } from "../src/ai/original/astro/ephemerisSnapshot";
import { buildPrenatalSyzygySnapshotText } from "../src/ai/original/astro/prenatalSyzygySnapshot";
import { __resetTechniqueSnapshots, loadTechniqueSnapshot, saveTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { v315EphemerisExpected } from "./support/westernSnapshotReference";

/**
 * 占星推运格式层 5 键金标（task-20）：prog / vedicprog / returntimeline / prenatalsyzygy。
 *
 * 期望值来源（**非本仓自证**）：`tests/fixtures/ai-prog-oracle.json`，
 * 由 `scripts/ai-oracle/gen-prog-oracle.mjs` 生成 —— 按 sha256 校验原版文件后，按 1-based 行区间
 * **逐字节抽取**原版格式段（取数段以入参替代，替换事实见 fixture.meta.normalizations），
 * esbuild 打包后在 node 内以冻结时钟执行。
 *
 * 口径（lead 已批）：**格式层逐字 + 取数层替换**；本测试断言格式化输出与原版**逐字节相同**。
 */
const oracle: any = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/ai-prog-oracle.json"), "utf8"),
);
const FROZEN_NOW = oracle.meta.frozenNow as string;
const ALL_KEYS = ["prog", "vedicprog", "returntimeline", "prenatalsyzygy", "ephemeris"];

function sha256Upper(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex").toUpperCase();
}

function buildForKey(key: string): string {
  const fixture = oracle.cases[key].fixture;
  if (key === "prog") return buildProgSnapshotText(fixture.chartObj, fixture.opts, "prog", fixture.progResult);
  if (key === "vedicprog") return buildVedicProgSnapshotText(fixture.chartObj, fixture.opts, fixture.progResult);
  if (key === "returntimeline") return buildReturnTimelineSnapshotText(fixture.chartObj, fixture.opts, fixture.rows);
  if (key === "ephemeris") return buildEphemerisSnapshotText(fixture.chartObj, fixture.opts, fixture.ephemerisResult);
  return buildPrenatalSyzygySnapshotText(fixture.chartObj, fixture.syzygy, fixture.syzygyChart);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(FROZEN_NOW));
  __resetTechniqueSnapshots();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("推运格式层快照 · 与原版格式段逐字一致", () => {
  it("oracle 元信息完整（来源文件 + sha256 + 抽取行区间 + 取数层替换声明）", () => {
    expect(oracle.meta.generatedBy).toContain("gen-prog-oracle.mjs");
    expect(oracle.meta.frozenNow).toBe(FROZEN_NOW);
    const files = oracle.meta.sources.map((source: any) => source.file);
    expect(files).toContain("components/astro/astroProgSnapshot.js");
    expect(files).toContain("components/astro/AstroReturnTimeline.js");
    expect(files).toContain("components/astro/AstroPrenatalSyzygy.js");
    expect(files).toContain("components/astro/AstroExtraCommon.js");
    for (const source of oracle.meta.sources) {
      if (source.sha256) expect(source.sha256).toMatch(/^[0-9A-F]{64}$/);
      expect(source.ranges.length).toBeGreaterThan(0);
    }
    expect(oracle.meta.normalizations.join("\n")).toMatch(/取数层替换/);
    expect(Object.keys(oracle.cases).sort()).toEqual([...ALL_KEYS].sort());
  });

  it.each(ALL_KEYS)("%s：本仓移植输出 = 原版格式段输出（逐字节）", (key) => {
    const expected = oracle.cases[key].expected as string;
    expect(expected.length, `${key} 期望文本不能为空`).toBeGreaterThan(0);
    expect(sha256Upper(expected)).toBe(oracle.cases[key].expectedSha256);
    const actual = buildForKey(key);
    expect(actual).toBe(key === 'ephemeris' ? v315EphemerisExpected(expected) : expected);
  });

  it("prog：三法小节 + ◆ 子块 + 月长算法档（真实字段逐项落文本）", () => {
    const fixture = oracle.cases.prog.fixture;
    const text = buildProgSnapshotText(fixture.chartObj, fixture.opts, "prog", fixture.progResult);
    expect(text.startsWith("[二次推运（回归黄道）]")).toBe(true);
    expect(text).toContain("目标日期：2026-10-19 12:00:00");
    expect(text).toContain("[本命盘配置]");
    expect(text).toContain("[时段盘配置 二次推运位置]");
    expect(text).toMatch(/\| 日(阳)? \|/);
    expect(text).toContain("◆ 三次推运 推运位置");
    expect(text).toContain("◆ 三次推运 与本命相位");
    expect(text).toContain("| 推运点 | 相位 | 本命点 | 误差 |");
    expect(text).toContain(`月长算法：${MINOR_VARIANT_LABEL.synodic}`);
    expect(text).toContain("[方法说明]");
  });

  it("vedicprog：恒星黄道支段头/列名与回归支不同（同一 builder 按 variant 出文）", () => {
    const fixture = oracle.cases.vedicprog.fixture;
    const text = buildVedicProgSnapshotText(fixture.chartObj, fixture.opts, fixture.progResult);
    expect(text.startsWith("[恒星推运（Vedic Sidereal）]")).toBe(true);
    expect(text).toContain("恒星推运位置");
    expect(text).not.toContain("| 推运位置 |");
  });

  it("returntimeline：区间行 + 五行表（日月返照与两盘上升）", () => {
    const fixture = oracle.cases.returntimeline.fixture;
    const text = buildReturnTimelineSnapshotText(fixture.chartObj, fixture.opts, fixture.rows);
    expect(text).toContain("[太阳/月亮返照时间轴]");
    expect(text).toContain("区间：2026 年起 3 年");
    expect(text).toContain("| 年份 | 太阳返照 | 首个月亮返照 | 太阳返照上升 | 月亮返照上升 |");
    expect(text).toContain("2026-04-12 14:22:11");
    expect(text).toContain("2027-05-16 17:03:22");
  });

  it("prenatalsyzygy：类型/时刻/出生前/取度发光体/取度 + 朔望盘星体表", () => {
    const fixture = oracle.cases.prenatalsyzygy.fixture;
    const text = buildPrenatalSyzygySnapshotText(fixture.chartObj, fixture.syzygy, fixture.syzygyChart);
    expect(text).toContain("[产前朔望]");
    expect(text).toContain("类型：望（日月冲）");
    expect(text).toContain("时刻：1990-03-27 05:12:00");
    expect(text).toContain("出生前：16.14 天");
    expect(text).toMatch(/取度发光体：月(亮)?（望→地平之上发光体度）/);
    expect(text).toContain("[产前朔望盘·星体位置]");
    expect(text).toContain("| 星体 | 星座 | 座内度 |");
  });
});

describe("星历事件（ephemeris）· 五表 + 截断说明 + 行运触发", () => {
  it("格式段覆盖入座/留逆/朔望弦/食相/行运触发五张表，并写明截断说明", () => {
    const fixture = oracle.cases.ephemeris.fixture;
    const text = buildEphemerisSnapshotText(fixture.chartObj, fixture.opts, fixture.ephemerisResult);
    expect(text).toContain("[星历事件（入座 · 留逆 · 朔望弦 · 食相）]");
    expect(text).toContain("区间：2026-10-19 至 2027-01-17");
    expect(text).toContain("截断说明：区间超过 60 天上限");
    expect(text).toContain("每日位置只列前 60 天");
    expect(text).toContain("行运触发共 78 条，按时间先后只列前 60 条");
    for (const header of [
      "| 时间 | 星体 | 进入 | 位置 |",
      "| 时间 | 星体 | 方向 | 位置 |",
      "| 时间 | 月相 | 月亮位置 |",
      "| 时间 | 类型 | 细分 | 位置 | 食分 |",
      "| 时间 | 行运 | 相位 | 本命 | 误差 |",
    ]) {
      expect(text).toContain(header);
    }
    expect(text).toContain("[行运触发本命]");
    expect(text).toContain("0.004");
  });

  it("行运触发未勾选时如实写「未纳入」，不伪造空表", () => {
    const fixture = oracle.cases.ephemeris.fixture;
    const text = buildEphemerisSnapshotText(fixture.chartObj, { ...fixture.opts, includeTransits: false }, fixture.ephemerisResult);
    expect(text).toContain("（未纳入：本次未勾选「行运触发本命」。）");
    expect(text).not.toContain("| 时间 | 行运 | 相位 | 本命 | 误差 |");
  });

  it("applyUnavailableEclipsesNote：食相段整段替换为显式「未提供（未查询）」，不留占位空表", () => {
    const fixture = oracle.cases.ephemeris.fixture;
    const raw = buildEphemerisSnapshotText(fixture.chartObj, fixture.opts, fixture.ephemerisResult);
    // 原版语义下 eclipses 会给表格行（此处 fixture 有 2 条）
    expect(raw).toContain("| 时间 | 类型 | 细分 | 位置 | 食分 |");
    const honest = applyUnavailableEclipsesNote(raw);
    expect(honest).toContain("食相：本机后端未提供（未查询），本段不输出占位表。");
    expect(honest).not.toContain("| 时间 | 类型 | 细分 | 位置 | 食分 |");
    // 其余段逐字不变（入座/留逆/朔望弦/行运触发/尾部）
    expect(honest).toContain("入座：");
    expect(honest).toContain("留与顺逆转向：");
    expect(honest).toContain("朔望弦：");
    expect(honest).toContain("[行运触发本命]");
    expect(honest).toContain("[方法说明]");
    expect(honest.length).toBeLessThan(raw.length);
  });

  it("ephemerisLimitsText：无 limits 返回空串（截断说明不硬造）", () => {
    expect(ephemerisLimitsText(null)).toBe("");
    expect(ephemerisLimitsText({})).toBe("");
    expect(ephemerisLimitsText({ limits: {} })).toBe("");
  });
});

describe("推运格式层快照 · 无真实结果不得产文本（fail-closed）", () => {
  it("prog/vedicprog：无 methods/positions 返回空串（面板因此不落库、不覆盖旧值）", () => {
    const fixture = oracle.cases.prog.fixture;
    expect(buildProgSnapshotText(null, fixture.opts, "prog", fixture.progResult)).toBe("");
    expect(buildProgSnapshotText(fixture.chartObj, fixture.opts, "unknown-variant", fixture.progResult)).toBe("");
    expect(buildProgSnapshotText(fixture.chartObj, fixture.opts, "prog", {})).toBe("");
    expect(buildProgSnapshotText(fixture.chartObj, fixture.opts, "prog", { methods: [{ method: "secondary", positions: [] }] })).toBe("");
  });

  it("returntimeline / prenatalsyzygy：缺 rows / 缺 syzygy 返回空串", () => {
    const rt = oracle.cases.returntimeline.fixture;
    expect(buildReturnTimelineSnapshotText(rt.chartObj, rt.opts, [])).toBe("");
    expect(buildReturnTimelineSnapshotText(null, rt.opts, rt.rows)).toBe("");
    const eph = oracle.cases.ephemeris.fixture;
    expect(buildEphemerisSnapshotText(eph.chartObj, eph.opts, null)).toBe("");
    expect(buildEphemerisSnapshotText(null, eph.opts, eph.ephemerisResult)).toBe("");
    expect(buildEphemerisSnapshotText(eph.chartObj, eph.opts, { ingresses: [], stations: [], lunarPhases: [], eclipses: [], transitAspects: [] })).toBe("");
    const ps = oracle.cases.prenatalsyzygy.fixture;
    expect(buildPrenatalSyzygySnapshotText(ps.chartObj, null, ps.syzygyChart)).toBe("");
    expect(buildPrenatalSyzygySnapshotText(null, ps.syzygy, ps.syzygyChart)).toBe("");
    // 朔望解在但盘缺 → 原版「产前朔望盘暂缺」分支（不是空串，也不是假星位）
    const noChart = buildPrenatalSyzygySnapshotText(ps.chartObj, ps.syzygy, null);
    expect(noChart).toContain("（产前朔望盘暂缺：未能以朔望时刻排盘。）");
  });

  it("saveTechniqueSnapshot：空文本不覆盖旧值（保留上次真实快照）", () => {
    expect(saveTechniqueSnapshot("prog", "")).toBeNull();
    expect(loadTechniqueSnapshot("prog")).toBeNull();
    const fixture = oracle.cases.prog.fixture;
    const text = buildProgSnapshotText(fixture.chartObj, fixture.opts, "prog", fixture.progResult);
    expect(saveTechniqueSnapshot("prog", text, { tab: "prog" })?.module).toBe("prog");
    expect(saveTechniqueSnapshot("prog", "   ")).toBeNull();
    expect(loadTechniqueSnapshot("prog")?.content).toContain("[二次推运（回归黄道）]");
  });
});
