import { describe, expect, it } from "vitest";
import { restoreProjectDisplaySource } from "./helpers/restoreProjectDisplaySource";
import oracle from "./fixtures/liuyao-original-source-oracle.json";
import migrations from "./fixtures/eastern-v3132-source-updates.json";
import { restoreHistoricalSource } from "./helpers/restoreHistoricalSource";
import { guaFromLines, analyzeLiuyao } from "../src/platform/liuyao/liuyaoFacade.js";
import { Gua8, getXunEmpty } from "../src/platform/liuyao/GuaConst.js";
import { yarrowYaoFromRoll } from "../src/platform/liuyao/LiuYaoConst.js";
import {
  castTimeGua,
  castByYarrowRolls,
  castByCoins,
  castByNumber,
  castByCustom,
  castByManual,
  analyzeLiuyaoCase,
  buildAnalysisContext,
} from "../src/platform/liuyao/adapter";

/**
 * 六爻引擎逐字移植验收：引擎文件是原版星阙 Windows `components/gua/*.js` 的副本，
 * 金标由 `scripts/generate-liuyao-original-source-oracle.cjs` 直接执行**原版文件**生成。
 */
const canonical = (value: unknown): string => {
  const seen = new WeakSet<object>();
  const walk = (v: any): any => {
    if (v === null || typeof v !== "object") return v;
    if (seen.has(v)) return "[circular]";
    seen.add(v);
    if (Array.isArray(v)) return v.map(walk);
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(v).sort()) out[key] = walk(v[key]);
    return out;
  };
  return JSON.stringify(walk(value));
};

describe("六爻 · 原版源码引擎逐字移植", () => {
  it("引擎与金标来源文件哈希一致（防止后续误改副本）", async () => {
    const { createHash } = await import("node:crypto");
    const fs = await import("node:fs/promises");
    const path = await import("node:path");
    const root = path.resolve(process.cwd(), "src/platform/liuyao");
    // 3.13.2 流派改动先还原到历史副本，再按既有导入路径归一化金标逐字核对。
    const normalized = oracle.meta.normalizedFiles as Record<string, string>;
    expect(Object.keys(normalized).length).toBeGreaterThan(0);
    for (const [name, expected] of Object.entries(normalized)) {
      const bytes = restoreProjectDisplaySource(await fs.readFile(path.join(root, name)), path.join(root, name));
      const historical = name === "liuyaoSchools.js"
        ? restoreHistoricalSource(bytes, migrations.files["web/src/platform/liuyao/liuyaoSchools.js"], name)
        : bytes;
      const actual = createHash("sha256").update(historical).digest("hex");
      expect(actual, `${name} 必须与原版逐字节一致（除导入路径）`).toBe(expected);
    }
  });

  it("全部矩阵用例的分析结果与原版金标 SHA-256 完全一致", () => {
    const matrix = oracle.matrix as Array<any>;
    expect(matrix.length).toBeGreaterThan(1000);
    let checked = 0;
    for (const item of matrix) {
      const gua = guaFromLines(item.lines);
      expect(gua, `${item.id} 起卦`).toBeTruthy();
      const result = analyzeLiuyao(gua, item.moving, item.ctx, item.settings ?? undefined);
      expect(result, `${item.id} 分析`).toBeTruthy();
      const cloned = JSON.parse(JSON.stringify(result));
      const digest = require("node:crypto").createHash("sha256").update(canonical(cloned)).digest("hex");
      expect(digest, `${item.id} 全字段`).toBe(item.sha256);
      checked += 1;
    }
    expect(checked).toBe(matrix.length);
  });

  it("完整结果深比较（含装卦/神煞/断诀/古法/应期/天时全部字段）", () => {
    const cases = oracle.cases as Array<any>;
    expect(cases.length).toBe(12);
    for (const item of cases) {
      const gua = guaFromLines(item.lines);
      const result = analyzeLiuyao(gua, item.moving, item.ctx, item.settings ?? undefined);
      expect(result, item.id).toEqual(item.expected);
    }
  });

  it("时间起卦公式与原版 buildTimeGua 金标一致", () => {
    for (const item of oracle.timeCasting as Array<any>) {
      const cast = castTimeGua(item.nongli);
      expect(cast.ok, `${item.nongli.year} 时间卦`).toBe(true);
      expect(cast.lines).toEqual(item.lines);
      expect(cast.moving).toEqual([item.moving]);
      expect(Gua8[item.up].name).toBe(item.upName);
      expect(Gua8[item.down].name).toBe(item.downName);
    }
  });

  it("蓍草起卦概率表与原版 yarrowYaoFromRoll 一致", () => {
    for (const item of oracle.yarrowCasting as Array<any>) {
      const cast = castByYarrowRolls(Array(6).fill(item.roll));
      expect(cast.ok).toBe(true);
      for (let i = 0; i < 6; i++) expect(cast.lines[i]).toBe(item.value);
      const expectedMoving = item.change ? [1, 2, 3, 4, 5, 6] : [];
      expect(cast.moving).toEqual(expectedMoving);
      const direct = yarrowYaoFromRoll(item.roll);
      expect(direct.value).toBe(item.value);
      expect(Boolean(direct.change)).toBe(Boolean(item.change));
    }
  });

  it("摇卦（三钱）规则：三背老阳、三字老阴、一背少阳、两背少阴", () => {
    const rows = [
      [true, true, true],   // 老阳
      [false, false, false], // 老阴
      [true, false, false],  // 少阳
      [true, true, false],   // 少阴
      [true, false, false],  // 少阳
      [false, false, false], // 老阴
    ];
    const cast = castByCoins(rows);
    expect(cast.ok).toBe(true);
    expect(cast.lines).toEqual([1, 0, 1, 0, 1, 0]);
    expect(cast.moving).toEqual([1, 2, 6]);
    expect(cast.guaName).toBe("水火既济");
  });

  it("数字卦与自定义起卦遵循原版取卦/动爻公式", () => {
    // 123456：前半 1+2+3=6 → 上卦 6%8-1=5(坎)；后半 4+5+6=15 → 下卦 15%8-1=6(艮)；动爻 21%6-1=2
    const byNumber = castByNumber(123456);
    expect(byNumber.ok).toBe(true);
    expect(byNumber.lines).toEqual([...Gua8[6].value, ...Gua8[5].value]);
    expect(byNumber.moving).toEqual([3]);

    // up=7(坤) / down=0(乾) → 地天泰；输入顺序为「上卦, 下卦」
    const custom = castByCustom(7, 0, 2);
    expect(custom.ok).toBe(true);
    expect(custom.lines).toEqual([1, 1, 1, 0, 0, 0]);
    expect(custom.moving).toEqual([2]);
    expect(custom.guaName).toBe("地天泰");

    const manual = castByManual([1, 0, 1, 0, 1, 0], [1, 6]);
    expect(manual.guaName).toBe("水火既济");
    expect(manual.moving).toEqual([1, 6]);
  });

  it("旬空表与原版 getXunEmpty 一致", () => {
    for (const item of oracle.xunEmpty as Array<any>) {
      expect(getXunEmpty(item.dayGan, item.dayZhi), `${item.dayGan}${item.dayZhi}`).toBe(item.kong);
    }
  });

  it("完整排盘上下文与原版 getLiuyaoAnalysis 同口径（年界线/月建索引/时支）", () => {
    const nongli = {
      year: "乙巳", yearGanZi: "乙巳", yearGZByLunar: "甲辰", yearJieqi: "乙巳",
      monthGanZi: "丙寅", dayGanZi: "甲子", timeGanZi: "庚午", hourGanZi: "庚午",
      monthInt: 1, dayInt: 5, time: "庚午", jieqi: "立春",
    };
    expect(buildAnalysisContext(nongli, null)).toEqual({
      dayGan: "甲", dayZhi: "子", monthGan: "丙", monthZhi: "寅", monthNum: 1,
      yearGan: "乙", yearZhi: "巳", hourZhi: "午", jieqiName: "立春",
    });
    // 定年界线=正月初一 → 取 yearGZByLunar
    expect(buildAnalysisContext(nongli, { yearBoundary: "lunar" }).yearZhi).toBe("辰");

    const analysis = analyzeLiuyaoCase([1, 1, 1, 0, 0, 0], [2], nongli, null);
    expect(analysis.ok).toBe(true);
    expect(analysis.result.yaos).toHaveLength(6);
    expect(analysis.result.palaceType.palace).toBe("坤");
  });

  it("拒绝无农历/非法线值的起卦，不返回伪卦", () => {
    expect(castTimeGua(null as any).ok).toBe(false);
    expect(castByCoins([[true, true]] as any).ok).toBe(false);
    expect(castByManual([1, 1, 1], []).ok).toBe(false);
    expect(castByNumber("abc").ok).toBe(false);
    expect(castByCustom(9, 0, 1).ok).toBe(false);
  });
});
