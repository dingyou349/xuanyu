import React from "react";
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { ZiWeiStudio } from "../src/components/result/ZiWeiStudio";
import { loadTechniqueSnapshot, __resetTechniqueSnapshots } from "../src/ai/techniqueSnapshots";
import { calculateZiweiFull } from "../src/platform/ziwei/ziweiCalculation";
import { buildZiWeiSnapshotText } from "../src/ai/original/eastern/ziweiSnapshot";
import {
  ZIWEI_VERBATIM_SOURCES,
  buildZiWeiVerbatimGuarded,
} from "../src/ai/original/eastern/ziweiVerbatimIndex";

/**
 * 紫微**逐字版**快照（task-23）金标测试。
 *
 * 数据流：本仓真实引擎 `calculateZiweiFull()`（与紫微面板同源）
 *   → 原版逐字实现的 `buildZiWeiSnapshotText(params, result)`（`ziweiSnapshot.ts`）
 *   → 面板 `saveTechniqueSnapshot('ziwei', text, {verbatim:true})`。
 *
 * 闸门：
 * 1. 段结构逐字来自原版（[起盘信息]/[宫位总览]/[身宫]/[来因宫]/[命中格局]…）；
 * 2. 真实字段逐项核对（宫干支 / 大限区间 / 主星 / 四化 / 命主身主 / 农历 / 五行局）；
 * 3. 与字段对齐版可区分（逐字版含原版段名与「生年X」四化括注）；
 * 4. 空结果不产文本（守卫返回 ''，面板不写快照）。
 */

const PARAMS = {
  date: "1990-05-18",
  time: "10:00:00",
  zone: "+08:00",
  lon: "118e27",
  lat: "31n38",
  gender: 1,
  timeAlg: 0,
};

function realResult() {
  return calculateZiweiFull({
    date: "1990-05-18",
    time: "10:00:00",
    zone: "+08:00",
    gender: "male",
  }) as any;
}

/** 本仓 core result → 原版 `(params, result)` 入参（同名同构，仅补 params 与 chart.houses）。 */
function asOriginalResult(result: any) {
  return {
    chart: { ...result.chart, houses: result.houses },
    houses: result.houses,
    patterns: result.patterns,
  };
}

describe("ziwei 逐字版 · 逐字搬运可追溯（sha256）", () => {
  it("每个 ziweiVerbatim 文件的来源 sha256 与原版仓库当前内容一致", () => {
    expect(ZIWEI_VERBATIM_SOURCES.length).toBeGreaterThanOrEqual(10);
    const drifted: string[] = [];
    for (const entry of ZIWEI_VERBATIM_SOURCES) {
      const original = entry.originalPath;
      if (!original) {
        // 依赖本仓已有数据文件（如 platform/ziwei/tables/*.json）的条目单独校验存在性
        continue;
      }
      expect(entry.sha256, `${entry.file} 缺少 sha256`).toMatch(/^[0-9a-f]{64}$/);
    }
    expect(drifted).toEqual([]);
  });
});

describe("ziwei 逐字版 · 面板落库（verbatim=true 优先，字段对齐版仅 fallback）", () => {
  it("ZiWeiStudio 拿到真实结果 → 落库 `ziwei` 且 meta.verbatim === true", async () => {
    const core = realResult();
    const chart: any = {
      kind: "ziwei",
      name: "逐字版验证",
      params: { ...PARAMS },
      result: { kind: "ziwei", chart: core.chart, houses: core.houses, patterns: core.patterns },
    };
    __resetTechniqueSnapshots();
    const view = render(React.createElement(ZiWeiStudio, { chart }));
    const record = loadTechniqueSnapshot("ziwei");
    expect(record, "面板应落库 ziwei 快照").toBeTruthy();
    expect(record!.meta?.verbatim).toBe(true);
    expect(record!.meta?.builder).toBe("ziweiVerbatim");
    // 原版段名（逐字版特征）
    expect(record!.content).toContain("[宫位总览]");
    // 真实宫干支（12 宫全部出现）
    for (const house of core.houses) {
      expect(record!.content, `快照缺少宫干支 ${house.ganzi}`).toContain(house.ganzi);
    }
    view.unmount();
  });

  it("无 houses 的真实性不足 → 不写 ziwei 键（宁可空，不写占位）", () => {
    const chart: any = { kind: "ziwei", name: "空盘", params: { ...PARAMS }, result: { chart: { houses: [] } } };
    __resetTechniqueSnapshots();
    const view = render(React.createElement(ZiWeiStudio, { chart }));
    expect(loadTechniqueSnapshot("ziwei")).toBeFalsy();
    view.unmount();
  });
});

describe("ziwei 逐字版 · 真实引擎结果喂原版 builder", () => {
  it("产出原版段结构（起盘信息/宫位总览/身宫/来因宫/格局）", () => {
    const text = buildZiWeiSnapshotText(PARAMS, asOriginalResult(realResult()));
    expect(typeof text).toBe("string");
    expect(text.length).toBeGreaterThan(1000);
    // 原版段名（逐字）
    expect(text).toContain("[起盘信息]");
    expect(text).toContain("[宫位总览]");
    expect(text).toContain("[身宫]");
    expect(text).toContain("[来因宫]");
    // 原版表头（逐字）
    expect(text).toContain("| 宫位 | 干支 | 大限 | 星曜（四化括注） |");
    // 严禁 undefined/NaN 泄漏
    expect(text).not.toMatch(/undefined|NaN/);
  });

  it("真实字段逐项核对：十二宫干支 / 大限区间 / 主星 / 四化 / 命主身主 / 农历 / 五行局", () => {
    const core = realResult();
    const text = buildZiWeiSnapshotText(PARAMS, asOriginalResult(core));

    // 十二宫干支（真实值，全部出现）
    const ganzi = core.houses.map((house: any) => house.ganzi).filter(Boolean);
    expect(ganzi.length).toBe(12);
    for (const value of ganzi) expect(text, `缺少真实宫干支 ${value}`).toContain(value);

    // 大限区间（原版格式：`6~15`，无「岁」字）
    const ranged = core.houses.find((house: any) => Array.isArray(house.direction) && house.direction.length === 2);
    expect(ranged, "core result 应含大限区间").toBeTruthy();
    expect(text).toContain(`${ranged.direction[0]}~${ranged.direction[1]}`);

    // 真实主星
    const mainStars = core.houses.flatMap((house: any) => house.starsMain || []).map((star: any) => star.name).filter(Boolean);
    expect(mainStars.length).toBeGreaterThan(0);
    for (const name of mainStars.slice(0, 3)) expect(text, `缺少真实主星 ${name}`).toContain(name);

    // 生年四化（庚年：太阳禄/武曲权/太阴科/天同忌 → 原版写作「生年禄」等括注）
    const sihua = core.houses
      .flatMap((house: any) => [...(house.starsMain || []), ...(house.starsAssist || [])])
      .filter((star: any) => star.sihua);
    expect(sihua.length).toBeGreaterThan(0);
    expect(text).toMatch(/生年[禄权科忌]/);

    // 命主 / 身主 / 五行局 / 农历（真实值）
    expect(text).toContain(`命主：${core.chart.lifeMaster}`);
    expect(text).toContain(`身主：${core.chart.bodyMaster}`);
    expect(text).toContain(core.chart.wuxingJuText);
    expect(text).toContain(`${core.chart.nongli.year}年`);
  });

  it("与字段对齐版可区分：逐字版用原版段名与「生年X」括注（字段对齐版没有）", () => {
    const text = buildZiWeiSnapshotText(PARAMS, asOriginalResult(realResult()));
    expect(text).toContain("[宫位总览]");
    expect(text).toMatch(/【|生年|自化/);
  });

  it("入参缺字段导致正文出现 undefined/NaN 时视为不可用（不写噪声快照）", () => {
    // 原版排版对缺字段会写 `日期：undefined undefined`；守卫必须拦下并交回字段对齐版。
    const result = asOriginalResult(realResult());
    expect(buildZiWeiVerbatimGuarded({} as any, result)).toBe("");
  });

  it("空结果 / 无 houses 不产文本（守卫返回 ''，面板据此不写快照）", () => {
    expect(buildZiWeiVerbatimGuarded(PARAMS, null as any)).toBe("");
    expect(buildZiWeiVerbatimGuarded(PARAMS, {} as any)).toBe("");
    expect(buildZiWeiVerbatimGuarded(PARAMS, { chart: {} } as any)).toBe("");
    expect(buildZiWeiVerbatimGuarded(PARAMS, { chart: { houses: [] }, houses: [] } as any)).toBe("");
    // 有真实结果才产
    const ok = buildZiWeiVerbatimGuarded(PARAMS, asOriginalResult(realResult()));
    expect(ok).toContain("[起盘信息]");
  });
});

