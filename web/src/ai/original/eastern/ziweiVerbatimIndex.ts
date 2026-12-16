/**
 * 紫微**逐字版**快照入口（task-23）
 *
 * ## 端到端数据流
 * 面板 `ZiWeiStudio`（真实 `calculateZiweiFull()` / 原生 ziwei 结果）
 *   → 本文件 `buildZiWeiVerbatimGuarded(params, result)`
 *   → `./ziweiSnapshot.ts :: buildZiWeiSnapshotText`（原版 `ZiWeiMain.js` 逐字提取）
 *   → `saveTechniqueSnapshot('ziwei', text, { verbatim: true })`
 *
 * ## 依赖闭包（全部逐字搬运到 `./ziweiVerbatim/**`，头记来源 + sha256）
 * | 文件 | 原版来源 | 版本方式 |
 * |---|---|---|
 * | ZWConst.ts | constants/ZWConst.js | 整文件逐字 |
 * | ZWText.ts | constants/ZWText.js | 整文件逐字 |
 * | ziweiSchools.ts | components/ziwei/ziweiSchools.js | 整文件逐字 |
 * | ziweiTables.ts | components/ziwei/data/ziweiTables.js | 整文件逐字（16 张表 JSON 复用本仓 platform/ziwei/tables） |
 * | ziweiOptions.ts | components/ziwei/ziweiOptions.js | 整文件逐字 |
 * | ziweiOverlays.ts | components/ziwei/ziweiOverlays.js | 整文件逐字 |
 * | ziweiCore.ts | components/ziwei/ziweiCore.js | 整文件逐字 |
 * | ZiWeiHelper.ts | components/ziwei/ZiWeiHelper.js | 整文件逐字 |
 * | ZWLuckPanel.ts | components/ziwei/ZWLuckPanel.js | **符号闭包逐字**（只搬快照用到的 8 个函数 + 其依赖，不搬 React 组件类） |
 * | ganzhiYearBase.ts | utils/ganzhiYearBase.js | 整文件逐字 |
 * | julianDayIndex.ts | utils/julianDayIndex.js | 整文件逐字 |
 *
 * 取数层说明：原版 `buildZiweiSnapshotForParams` 是 async 取数包装（cachedPost `/ziwei/birth`），
 * 本仓改为**面板已拿到的真实结果**直接喂入；除取数外，排版层逐字未改（含 `·旺/·庙` 亮度、
 * `（生年忌，自化权）` 四化括注、`6~15` 大限区间格式）。
 */

export interface ZiWeiVerbatimSource {
  /** 本仓文件（相对 ai/original/eastern） */
  readonly file: string;
  /** 原版来源（相对 astrostudyui/src） */
  readonly originalPath: string;
  /** 原版源文件 sha256（与本文件头逐字一致） */
  readonly sha256: string;
}

/** 与各文件头部「源文件 sha256」逐字对应；测试校验一致性。 */
export const ZIWEI_VERBATIM_SOURCES: readonly ZiWeiVerbatimSource[] = [
  { file: "ziweiVerbatim/ZWConst.ts", originalPath: "constants/ZWConst.js", sha256: "9c885d0d6a7ae12ef98e72769ada9d7225f903374540fa03b37f39c1df777cf7" },
  { file: "ziweiVerbatim/ZWText.ts", originalPath: "constants/ZWText.js", sha256: "11bb044f6fd19e382598fb0646de2d09502642dfbdc96e2286c4f2696fc8e0d5" },
  { file: "ziweiVerbatim/ziweiSchools.ts", originalPath: "components/ziwei/ziweiSchools.js", sha256: "f7775dbeadde8c291caebfc734354954aef9fd44a517653709af895cbad3bc58" },
  { file: "ziweiVerbatim/ziweiTables.ts", originalPath: "components/ziwei/data/ziweiTables.js", sha256: "3a96ae5c89b8216b3f2272eaedf61834cdb1d93bde1443e0cace91ba89839d37" },
  { file: "ziweiVerbatim/ziweiOptions.ts", originalPath: "components/ziwei/ziweiOptions.js", sha256: "2dee23eb6ebf02576538b1f469376e5fa5aaf9bcbdc61d739a27cb0f9471d0c3" },
  { file: "ziweiVerbatim/ziweiOverlays.ts", originalPath: "components/ziwei/ziweiOverlays.js", sha256: "deac3971ce82ea813e7d99bb2f17c58df51b9ab619fecd7c878e9d140130aff6" },
  { file: "ziweiVerbatim/ziweiCore.ts", originalPath: "components/ziwei/ziweiCore.js", sha256: "3d044ebf9b1b95613c9af0a9e7c24c4dd6c209c1d3f6c48f04a51d0d1cabf97c" },
  { file: "ziweiVerbatim/ZiWeiHelper.ts", originalPath: "components/ziwei/ZiWeiHelper.js", sha256: "0891dc79758ab07ff25b49fe6c349884572805b6c2edc008f41d5dab2ebf647f" },
  { file: "ziweiVerbatim/ZWLuckPanel.ts", originalPath: "components/ziwei/ZWLuckPanel.js", sha256: "b2e441379e6037f4a08358beb7251945e1cf0734c0e05100ed9b067a869f28ef" },
  { file: "ziweiVerbatim/ganzhiYearBase.ts", originalPath: "utils/ganzhiYearBase.js", sha256: "27973506fd184a341ffbd730dbb07113df7453aa2730e72f6e6973b8fac4f6fc" },
  { file: "ziweiVerbatim/julianDayIndex.ts", originalPath: "utils/julianDayIndex.js", sha256: "253f0be002475daa1cf009cf192be0c407ad958773227ec270b0193168e5da93" },
  { file: "ziweiSnapshot.ts", originalPath: "components/ziwei/ZiWeiMain.js", sha256: "1c23c9067e67a1c3c9511df211f713ece1e15391090330f8dbf431074115c3aa" },
] as const;

/**
 * 面板 → 原版 builder 的入参适配。
 *
 * 本仓 core result（`calculateZiweiFull()` / 原生 ziwei）与原版 `/ziwei/birth` 的 Result 同构：
 * - `chart`（birth/gender/yearGan/yearZi/yearPolar/timeZi/lifeHouseIndex/bodyHouseIndex/
 *   wuxingJu/wuxingJuText/ziweiIndex/lifeMaster/bodyMaster/zidou/doujun/nongli/fourPillars）
 * - `houses[]`（name/ganzi/branch/phase/isLife/isBody/direction/starsMain…starsSmall）
 * - `patterns[]`
 * 这里只做**字段搬运**（把 houses 挂到 chart 上，因为原版 builder 从 `result.chart.houses` 取宫位），
 * 不新增、不补默认值。
 */
type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as UnknownRecord) : null;
}

export interface NormalizedZiWeiResult {
  chart: UnknownRecord;
  houses: unknown[];
  patterns: unknown;
}

export function asOriginalZiWeiResult(result: unknown): NormalizedZiWeiResult | null {
  const resultRec = asRecord(result);
  if (!resultRec) return null;
  const chart = asRecord(resultRec.chart);
  if (!chart) return null;
  const houses = Array.isArray(resultRec.houses) && resultRec.houses.length
    ? resultRec.houses
    : Array.isArray(chart.houses)
      ? chart.houses
      : [];
  if (!houses.length) return null;
  return {
    chart: { ...chart, houses: Array.isArray(chart.houses) && chart.houses.length ? chart.houses : houses },
    houses,
    patterns: resultRec.patterns ?? chart.patterns,
  };
}

import { buildZiWeiSnapshotText } from "./ziweiSnapshot";
import { ZWSchool, ZWSihuaCustom, normalizeSihuaCustomTable } from "./ziweiVerbatim/ZWConst";
import { resetHuaMap } from "./ziweiVerbatim/ZiWeiHelper";
import { ZWEngineOptions } from "./ziweiVerbatim/ziweiOptions";
import { ZWBrightnessCustom, normalizeBrightnessCustomTable, resetBrightnessCustomCache } from "./ziweiVerbatim/ziweiTables";

/**
 * 逐字版快照（面板用）。守卫语义同原版 async 包装：
 * 取不到真实结果 → 返回 `''`（`saveTechniqueSnapshot` 对空串不覆盖旧快照）。
 */
export function buildZiWeiVerbatimGuarded(params: unknown, result: unknown): string {
  const normalized = asOriginalZiWeiResult(result);
  if (!normalized) return "";
  const p = asRecord(params);
  const sihuaState = ZWSihuaCustom as { override?: unknown };
  const brightnessState = ZWBrightnessCustom as { override?: unknown };
  const engine = ZWEngineOptions as { taiSuiRelatives?: unknown };
  const previousSihua = sihuaState.override;
  const previousBrightness = brightnessState.override;
  const previousRelatives = engine.taiSuiRelatives;
  try {
    // Match the reference's per-record overrides without writing localStorage.
    // The caller has already scoped the selected school and engine switches.
    const customSihua = ZWSchool.school === "custom" && p?.sihuaCustomTable
      ? normalizeSihuaCustomTable(p.sihuaCustomTable) : null;
    if (customSihua) sihuaState.override = customSihua;
    const customBrightness = p?.brightnessCustomTable
      ? normalizeBrightnessCustomTable(p.brightnessCustomTable) : null;
    if (customBrightness) brightnessState.override = customBrightness;
    if (typeof p?.taiSuiRelatives === "string" && p.taiSuiRelatives.trim()) {
      engine.taiSuiRelatives = p.taiSuiRelatives.trim().split(/[,，\s]+/)
        .filter(Boolean).map((branch: string) => ({ branch }));
    }
    // Four-hua lookup caches are shared between snapshots; rebuild against this
    // chart's active school and custom table before formatting any star.
    resetHuaMap();
    resetBrightnessCustomCache();
    const text = `${buildZiWeiSnapshotText(p || {}, normalized) || ""}`.trim();
    // 原版排版会在入参缺字段时把 `undefined` / `NaN` 直接写进正文（JS 模板串语义）。
    // 这种文本对 AI 是噪声、对外是失真，故视为「逐字版不可用」→ 返回空串由调用方回退字段对齐版。
    if (!text || /undefined|NaN/.test(text)) return "";
    return text;
  } catch {
    // 逐字版依赖链任何一环缺字段都应 fail-closed：返回空串由调用方回退字段对齐版，
    // 绝不返回半截文本。
    return "";
  } finally {
    sihuaState.override = previousSihua;
    brightnessState.override = previousBrightness;
    engine.taiSuiRelatives = previousRelatives;
    resetHuaMap();
    resetBrightnessCustomCache();
  }
}
