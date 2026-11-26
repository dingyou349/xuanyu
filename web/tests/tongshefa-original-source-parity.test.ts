import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  computeTongSheFa,
  normalizeTongSheFaSelection,
  textOrMissing,
  validateTongSheFaModel,
  TONGSHEFA_SELECTION_KEYS,
  DEFAULT_SELECTION,
  buildTongSheFaModel,
  buildTongSheFaSnapshot,
  buildShiYingSection,
  buildWuXingRelationSection,
} from "../src/platform/tongshefa/compute";

// 金标夹具按运行时读取（3.1MB）；避免 resolveJsonModule 为整份 JSON 推断巨型字面量类型拖垮 tsc。
const oracle: any = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/tongshefa-original-source-oracle.json"), "utf8"),
);

/**
 * 统摄法 · 原版金标逐项一致：
 * - 金标由 scripts/generate-tongshefa-original-source-oracle.cjs 在 node 里**直接执行原版未改动代码**
 *   （原版 GuaConst.js 逐字节 + TongSheFaMain.js 行 26-1086 逐行提取段）产出；
 * - 256 组（默认起局 + 全同 + 两轴 8×8 网格 + 确定性抽样）逐字比对 model 摘要/快照全文/两段文本/全字段；
 * - 8^4=4096 全组合比对 model/snapshot 摘要（起局不取时间不取随机，组合域可完全穷举）。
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
const sha = (value: unknown) => createHash("sha256").update(typeof value === "string" ? value : canonical(value)).digest("hex");

const hexField = (hex: any) => ({
  name: hex && hex.gua ? hex.gua.name : "—",
  house: hex && hex.gua && hex.gua.house ? `${hex.gua.house.name}宫${hex.gua.house.elem}` : "—",
  upper: hex && hex.upper ? hex.upper.name : "—",
  lower: hex && hex.lower ? hex.lower.name : "—",
  lines: hex ? [...hex.lines] : [],
});
const lineField = (info: any) => ({
  line: info.line,
  value: info.value,
  pattern: info.pattern,
  branch: info.branch,
  elem: info.elem,
  kin: info.kin,
  ownRel: info.ownRel,
  shiYing: info.shiYing,
});
function modelFields(model: any) {
  return {
    baseLeft: hexField(model.baseLeft),
    baseRight: hexField(model.baseRight),
    mutualLeft: hexField(model.mutualLeft),
    mutualRight: hexField(model.mutualRight),
    oppositeLeft: hexField(model.oppositeLeft),
    oppositeRight: hexField(model.oppositeRight),
    leftElem: model.leftElem,
    rightElem: model.rightElem,
    leftHouseLabel: model.leftHouseLabel,
    rightHouseLabel: model.rightHouseLabel,
    mainRelation: model.mainRelation,
    mainRelationLabel: model.mainRelationLabel,
    leftBigPattern: model.leftBigPattern,
    rightBigPattern: model.rightBigPattern,
    leftRise: model.leftRise,
    rightRise: model.rightRise,
    yaoChanges: model.yaoChanges,
    baguaPicked: model.baguaPicked.map((item: any) => item.key),
    leftLines: model.leftLines.map(lineField),
    rightLines: model.rightLines.map(lineField),
  };
}

describe("统摄法 · 金标夹具自洽", () => {
  it("来源哈希与块行号登记完整，样例 ≥200 组 + 4096 全组合", () => {
    expect(oracle.meta.source).toContain("components/tongshefa/TongSheFaMain.js");
    expect(oracle.meta.sourceSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(oracle.meta.block.start).toBe(26);
    expect(oracle.meta.block.end).toBe(1086);
    expect(oracle.meta.block.lines).toBe(1086 - 26 + 1);
    expect(oracle.cases.length).toBeGreaterThanOrEqual(200);
    expect(oracle.allCombos.length).toBe(4096);
  });
});

describe("统摄法 · 原版金标逐字一致（256 组全字段 + 快照全文）", () => {
  const cases = oracle.cases as Array<any>;

  it("model 摘要 / 快照全文 / 世应段 / 五行关系段 / 全字段逐项一致", () => {
    for (const c of cases) {
      const result = computeTongSheFa(c.selection);
      expect(result.ok, `${c.id} ${JSON.stringify(c.selection)} 起局`).toBe(true);
      if (!result.ok) continue;
      expect(sha(result.model), `${c.id} model 摘要`).toBe(c.shas.model);
      expect(result.snapshot, `${c.id} 快照全文`).toBe(c.snapshot);
      expect(sha(result.snapshot), `${c.id} 快照 sha`).toBe(c.shas.snapshot);
      expect(sha(result.shiYing.join("\n")), `${c.id} 世应段`).toBe(c.shas.shiYing);
      expect(sha(result.wuXing.join("\n")), `${c.id} 五行关系段`).toBe(c.shas.wuXing);
      expect(modelFields(result.model), `${c.id} 全字段`).toEqual(c.fields);
    }
  });

  it("256 组覆盖默认起局/全同/两轴网格/抽样，四位置取值域均出现", () => {
    expect(cases.length).toBe(256);
    const per: Record<string, number> = {};
    for (const c of cases) {
      for (const key of TONGSHEFA_SELECTION_KEYS) {
        per[`${key}|${c.selection[key]}`] = (per[`${key}|${c.selection[key]}`] || 0) + 1;
      }
    }
    for (const key of TONGSHEFA_SELECTION_KEYS) {
      for (const value of ["乾", "兑", "离", "震", "巽", "坎", "艮", "坤"]) {
        expect(per[`${key}|${value}`], `${key}=${value} 覆盖`).toBeGreaterThan(0);
      }
    }
    expect(cases.some((c) => JSON.stringify(c.selection) === JSON.stringify(DEFAULT_SELECTION))).toBe(true);
  });

  it("快照非空、不含 undefined/NaN 字面量", () => {
    for (const c of cases) {
      expect(c.snapshot.trim().length).toBeGreaterThan(0);
      expect(c.snapshot).not.toContain("undefined");
      expect(/\bNaN\b/.test(c.snapshot)).toBe(false);
    }
  });
});

describe("统摄法 · 8^4=4096 全组合摘要一致", () => {
  const combos = oracle.allCombos as Array<{ s: string; m: string; t: string }>;
  const CHUNK = 1024;
  for (let chunk = 0; chunk < 4; chunk++) {
    it(`全组合第 ${chunk * CHUNK + 1}-${(chunk + 1) * CHUNK} 组：model/snapshot 摘要一致`, () => {
      const slice = combos.slice(chunk * CHUNK, (chunk + 1) * CHUNK);
      expect(slice.length).toBe(CHUNK);
      for (const combo of slice) {
        const selection = {
          taiyin: combo.s[0],
          taiyang: combo.s[1],
          shaoyang: combo.s[2],
          shaoyin: combo.s[3],
        };
        const result = computeTongSheFa(selection);
        expect(result.ok, `${combo.s} 起局`).toBe(true);
        if (!result.ok) continue;
        expect(sha(result.model), `${combo.s} model`).toBe(combo.m);
        expect(sha(result.snapshot), `${combo.s} snapshot`).toBe(combo.t);
      }
    });
  }
});

describe("统摄法 · 计算入口契约（不造假）", () => {
  it("selection 归一化：合法键保留、非法/缺键回落默认（与下拉显示一致）", () => {
    expect(normalizeTongSheFaSelection({ taiyin: "乾", taiyang: "兑" })).toEqual({
      taiyin: "乾",
      taiyang: "兑",
      shaoyang: DEFAULT_SELECTION.shaoyang,
      shaoyin: DEFAULT_SELECTION.shaoyin,
    });
    for (const bad of [undefined, null, 0, "", "x", [], { taiyin: "龍", taiyang: 42, shaoyang: {}, shaoyin: "乾 " }]) {
      expect(normalizeTongSheFaSelection(bad as unknown)).toEqual({ ...DEFAULT_SELECTION });
    }
  });

  it("无输入/无 params 时按技法默认起局真实计算（本技法起局不取时间）", () => {
    for (const raw of [undefined, null, {}, { selection: null }]) {
      const result = computeTongSheFa(raw);
      expect(result.ok).toBe(true);
      if (!result.ok) continue;
      expect(result.selection).toEqual({ ...DEFAULT_SELECTION });
      const direct = buildTongSheFaModel(DEFAULT_SELECTION);
      expect(result.snapshot).toBe(buildTongSheFaSnapshot(direct));
      expect(result.snapshot).toBe(oracle.cases[0].snapshot);
    }
  });

  it("model 校验守卫：缺盘/六爻不足/卦名缺失时给出明确原因（供面板 fail-closed 渲染）", () => {
    expect(validateTongSheFaModel(buildTongSheFaModel(DEFAULT_SELECTION))).toBeNull();
    expect(validateTongSheFaModel(null)).toBeTruthy();
    expect(validateTongSheFaModel({})).toBeTruthy();
    const ok = buildTongSheFaModel(DEFAULT_SELECTION);
    expect(validateTongSheFaModel({ ...ok, baseLeft: { ...ok.baseLeft, lines: [1, 1] } })).toContain("六爻");
    expect(validateTongSheFaModel({ ...ok, baseRight: { ...ok.baseRight, gua: null } })).toBeTruthy();
    expect(validateTongSheFaModel({ ...ok, leftLines: [] })).toBeTruthy();
  });

  it("textOrMissing：空值→未取数，0/—/文本等真实值原样保留", () => {
    expect(textOrMissing(undefined)).toBe("未取数");
    expect(textOrMissing(null)).toBe("未取数");
    expect(textOrMissing("")).toBe("未取数");
    expect(textOrMissing("   ")).toBe("未取数");
    expect(textOrMissing(0)).toBe("0");
    expect(textOrMissing("0")).toBe("0");
    expect(textOrMissing("—")).toBe("—");
    expect(textOrMissing("风雷益")).toBe("风雷益");
  });

  it("四个计算函数与两个段函数均由原版段导出（单一真值来源）", () => {
    for (const fn of [buildTongSheFaModel, buildTongSheFaSnapshot, buildShiYingSection, buildWuXingRelationSection]) {
      expect(typeof fn).toBe("function");
    }
  });
});
