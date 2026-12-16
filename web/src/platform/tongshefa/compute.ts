/**
 * 统摄法端到端计算入口。
 *
 * 引擎是原版星阙 Windows `astrostudyui/src/components/tongshefa/TongSheFaMain.js`
 * 第 26-1086 行的逐字提取段（`tongshefaReference.js`，生成产物；与原版唯一差异为两处
 * 依赖导入路径归一化：utils/helper → ../liuyao/helper.js，components/gua/GuaConst →
 * ../liuyao/GuaConst.js，该两文件此前已逐字节随包）。
 * 金标由 scripts/generate-tongshefa-original-source-oracle.cjs 在 node 里直接执行原版
 * 未改动代码生成：8^4=4096 全组合 model/snapshot 摘要 + 256 组全字段与快照全文。
 *
 * 输入口径：四个位置（太阴·本体 / 太阳·方法 / 少阳·认识 / 少阴·宇宙）各取一个八卦。
 * 本技法起局不依赖时间、随机与后端（占问时刻仅供事盘上下文，不改卦象）。
 * 非法值/缺键回落技法默认起局（与原版 normalizeSelection 同语义），下拉如实显示所用起局；
 * 引擎未产出结果时 fail-closed（ok:false + 明确原因），不伪造盘面。
 */
import {
  DEFAULT_SELECTION,
  normalizeSelection,
  buildTongSheFaModel,
  buildTongSheFaSnapshot,
  buildShiYingSection,
  buildWuXingRelationSection,
  getBagua,
  BAGUA_LIST,
  BAGUA_MAP,
  BAGUA_SYMBOL,
  BAGUA_DETAIL,
  BAGUA_SANJIE_ORDER,
  POSITION_KEYS,
  POSITION_META,
  OBSERVE_32,
  SANJIE_TEXT,
  YAO_ORIGIN,
  LEFT_YAO_META,
  RIGHT_YAO_META,
  MATRIX_PANEL_META,
  FIVE_FRIEND_EXPLANATIONS,
  safeText,
  shortGuaName,
  linePattern,
  linePolarity,
  lineAdmit,
  lineVerb,
  relationByElem,
  groupFiveFriendItems,
  fiveFriendDynamicText,
  patternExplanation,
  fmtRise,
  fmtPatternDetail,
} from "./tongshefaReference.js";

// 计算与渲染共用的单一真值来源：全部常量/辅助函数直接来自原版提取段。
export {
  DEFAULT_SELECTION,
  buildTongSheFaModel,
  buildTongSheFaSnapshot,
  buildShiYingSection,
  buildWuXingRelationSection,
  getBagua,
  BAGUA_LIST,
  
  
  BAGUA_DETAIL,
  BAGUA_SANJIE_ORDER,
  POSITION_KEYS,
  POSITION_META,
  OBSERVE_32,
  SANJIE_TEXT,
  YAO_ORIGIN,
  LEFT_YAO_META,
  RIGHT_YAO_META,
  MATRIX_PANEL_META,
  FIVE_FRIEND_EXPLANATIONS,
  
  shortGuaName,
  
  linePolarity,
  lineAdmit,
  lineVerb,
  relationByElem,
  groupFiveFriendItems,
  fiveFriendDynamicText,
  patternExplanation,
  fmtRise,
  
};

export const TONGSHEFA_ENGINE = "tongshefa-original-source";

export const TONGSHEFA_SELECTION_KEYS = ["taiyin", "taiyang", "shaoyang", "shaoyin"] as const;
export type TongSheFaPositionKey = (typeof TONGSHEFA_SELECTION_KEYS)[number];

export interface TongSheFaSelection {
  taiyin: string;
  taiyang: string;
  shaoyang: string;
  shaoyin: string;
}

export interface TongSheFaBagua {
  key: string;
  symbol: string;
  cname: string;
  name: string;
  value: number[];
}

export interface TongSheFaGuaInfo {
  name: string;
  value?: number[];
  house?: { name?: string; elem?: string };
}

export interface TongSheFaHex {
  name?: string;
  gua: TongSheFaGuaInfo;
  upper?: TongSheFaBagua;
  lower?: TongSheFaBagua;
  lines: number[];
}

export interface TongSheFaLineInfo {
  line?: number;
  value?: number;
  pattern: string;
  branch?: string;
  elem?: string;
  kin?: string;
  shiYing?: string;
  ownRel?: string;
}

export interface TongSheFaPatternDetail {
  from: number;
  to: number;
  branchPair?: string;
  status: string;
}

export interface TongSheFaBigPattern {
  type: string;
  details?: TongSheFaPatternDetail[];
}

export interface TongSheFaRiseAttack {
  from: number;
  targets: number[];
}

export interface TongSheFaYaoChange {
  line: number;
  changed: boolean;
}

export interface TongSheFaModel {
  selected: Record<string, string>;
  taiyin: TongSheFaBagua;
  taiyang: TongSheFaBagua;
  shaoyang: TongSheFaBagua;
  shaoyin: TongSheFaBagua;
  baseLeft: TongSheFaHex;
  baseRight: TongSheFaHex;
  mutualLeft: TongSheFaHex;
  mutualRight: TongSheFaHex;
  oppositeLeft: TongSheFaHex;
  oppositeRight: TongSheFaHex;
  leftElem: string;
  rightElem: string;
  leftLines: TongSheFaLineInfo[];
  rightLines: TongSheFaLineInfo[];
  leftHouseLabel: string;
  rightHouseLabel: string;
  mainRelation: string;
  mainRelationLabel: string;
  leftBigPattern?: TongSheFaBigPattern | null;
  rightBigPattern?: TongSheFaBigPattern | null;
  leftRise?: TongSheFaRiseAttack[];
  rightRise?: TongSheFaRiseAttack[];
  yaoChanges: TongSheFaYaoChange[];
  baguaPicked: TongSheFaBagua[];
}

export type TongSheFaComputation =
  | {
      ok: true;
      engine: typeof TONGSHEFA_ENGINE;
      selection: TongSheFaSelection;
      model: TongSheFaModel;
      snapshot: string;
      shiYing: string[];
      wuXing: string[];
    }
  | { ok: false; engine: typeof TONGSHEFA_ENGINE; reason: string };

/** 空值 → 「未取数」；0/—/文本等真实值原样保留（原版合法值 '—'/'0' 不得改写）。 */
export function textOrMissing(value: unknown, fallback = "未取数"): string {
  if (value === undefined || value === null) return fallback;
  const text = `${value}`.trim();
  return text === "" ? fallback : text;
}

/** 起局输入归一化：与原版 normalizeSelection 同语义（合法八卦键保留，非法/缺键回落默认起局）。 */
export function normalizeTongSheFaSelection(raw: unknown): TongSheFaSelection {
  return normalizeSelection(raw) as TongSheFaSelection;
}

const isRec = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

/** 统摄盘校验（fail-closed 守卫）：缺盘/六爻不足/卦名缺失时返回明确原因，否则 null。 */
export function validateTongSheFaModel(model: unknown): string | null {
  if (!isRec(model)) return "统摄盘未生成（模型为空）";
  for (const key of ["baseLeft", "baseRight", "mutualLeft", "mutualRight", "oppositeLeft", "oppositeRight"] as const) {
    const hex = model[key];
    if (!isRec(hex) || !isRec(hex.gua) || !`${hex.gua.name || ""}`.trim()) return `统摄盘缺少 ${key} 的卦象`;
    if (!Array.isArray(hex.lines) || hex.lines.length !== 6) return `统摄盘 ${key} 六爻不足`;
  }
  if (!Array.isArray(model.leftLines) || model.leftLines.length !== 6) return "左卦六爻未取数";
  if (!Array.isArray(model.rightLines) || model.rightLines.length !== 6) return "右卦六爻未取数";
  return null;
}

/** 起局并全链推演：统摄盘 model + 快照文本 + 世应/五行关系两段。 */
export function computeTongSheFa(raw?: unknown): TongSheFaComputation {
  const selection = normalizeTongSheFaSelection(raw);
  try {
    const model = buildTongSheFaModel(selection) as TongSheFaModel;
    const invalid = validateTongSheFaModel(model);
    if (invalid) return { ok: false, engine: TONGSHEFA_ENGINE, reason: invalid };
    const snapshot = `${buildTongSheFaSnapshot(model) || ""}`.trim();
    if (!snapshot) return { ok: false, engine: TONGSHEFA_ENGINE, reason: "统摄盘未产出推演文本（快照为空）" };
    return {
      ok: true,
      engine: TONGSHEFA_ENGINE,
      selection,
      model,
      snapshot,
      shiYing: (buildShiYingSection(model) || []) as string[],
      wuXing: (buildWuXingRelationSection(model) || []) as string[],
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message : `${err}`;
    return { ok: false, engine: TONGSHEFA_ENGINE, reason: `统摄法起局失败：${reason}` };
  }
}
