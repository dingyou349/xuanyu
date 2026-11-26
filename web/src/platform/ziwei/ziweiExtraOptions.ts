/**
 * 紫微「传本开关」扩展键 —— 原版 `ZWEngineOptions` 里除 6 个强类型键之外的全部键。
 *
 * 为什么需要它：本端 `ZiWeiEngineOptions` 原只承载 timeAlg/lateZi/leapMonth/yearBoundary/
 * tianmaBasis/chartType 六个键，于是「流派预设」只能给出三合/飞星/全书三档 ——
 * 其余七档（中州/钦天/河洛/紫云/沈氏/透派/占验）各自需要的开关**在本端模型里无处存放**
 * （原版 `ziweiPresets.js` 的每个预设都是「四化 school + 全部 ZWEngineOptions 字段」的组合）。
 *
 * 这里按原版选项表**逐键校验后原样承载**（fail-closed：不在表内的值一律抛错，不静默回退），
 * 再由 `verbatimEngine.ts` 交给逐字引擎（`platform/zeri/ZiweiCalc.js`）消费 —— 原版就是这么做的
 * （UI 写 `ZWEngineOptions` 单例，引擎与快照都读它）。
 */
import {
  DAXIAN_SPAN_OPTIONS,
  TIANMA_BASIS_OPTIONS,
  STAR_SET_OPTIONS,
  SANPAN_OPTIONS,
  SHANGSHI_OPTIONS,
  LEAP_MONTH_OPTIONS,
  LATE_ZI_OPTIONS,
  YEAR_BOUNDARY_OPTIONS,
  HUOLING_OPTIONS,
  KONG_NAMING_OPTIONS,
  LIUNIAN_SIHUA_GAN_OPTIONS,
  LIU_YUE_BASIS_OPTIONS,
  KUIYUE_OPTIONS,
  KONGWANG_STYLE_OPTIONS,
  CHANGSHENG_DIRECTION_OPTIONS,
  CHANGSHENG_START_OPTIONS,
  LIFE_MASTER_BY_OPTIONS,
  BRIGHTNESS_SOURCE_OPTIONS,
  ZWEngineOptions,
} from "../zeri/ziweiOptions.js";
import { ZIWEI_ENGINE_OPTION_KEYS } from "./ziweiOptions";

type OptionItem = { value: unknown; label: string };

/** 选项表 → 允许值集合（原版表即值域，不另抄一份）。 */
function valuesOf(table: OptionItem[]): unknown[] {
  return table.map((item) => item.value);
}

/** 枚举型扩展键 → 允许值。键名与原版 `ZWEngineOptions` 一致。 */
export const ZIWEI_EXTRA_ENUM_VALUES: Record<string, unknown[]> = {
  daxianSpan: valuesOf(DAXIAN_SPAN_OPTIONS as OptionItem[]),
  tianmaBasis: valuesOf(TIANMA_BASIS_OPTIONS as OptionItem[]),
  starSet: valuesOf(STAR_SET_OPTIONS as OptionItem[]),
  sanPan: valuesOf(SANPAN_OPTIONS as OptionItem[]),
  shangShi: valuesOf(SHANGSHI_OPTIONS as OptionItem[]),
  leapMonth: valuesOf(LEAP_MONTH_OPTIONS as OptionItem[]),
  lateZi: valuesOf(LATE_ZI_OPTIONS as OptionItem[]),
  yearBoundary: valuesOf(YEAR_BOUNDARY_OPTIONS as OptionItem[]),
  huoling: valuesOf(HUOLING_OPTIONS as OptionItem[]),
  kongNaming: valuesOf(KONG_NAMING_OPTIONS as OptionItem[]),
  liunianSihuaGan: valuesOf(LIUNIAN_SIHUA_GAN_OPTIONS as OptionItem[]),
  liuYueBasis: valuesOf(LIU_YUE_BASIS_OPTIONS as OptionItem[]),
  kuiYue: valuesOf(KUIYUE_OPTIONS as OptionItem[]),
  kongwangStyle: valuesOf(KONGWANG_STYLE_OPTIONS as OptionItem[]),
  changshengDirection: valuesOf(CHANGSHENG_DIRECTION_OPTIONS as OptionItem[]),
  changshengStart: valuesOf(CHANGSHENG_START_OPTIONS as OptionItem[]),
  lifeMasterBy: valuesOf(LIFE_MASTER_BY_OPTIONS as OptionItem[]),
  brightnessSource: valuesOf(BRIGHTNESS_SOURCE_OPTIONS as OptionItem[]),
  // 小限顺逆：原版无独立选项表（值 '0'/'1'），此处照 `ZWEngineOptions` 注释钉住值域。
  xiaoxianMode: ["0", "1"],
};

/** 布尔型扩展键（原版「显示层 overlay 开关」+ 部分计算开关）。 */
export const ZIWEI_EXTRA_BOOL_KEYS: readonly string[] = [
  "flowLuanXi",
  "flowHuoLing",
  "flowShenshaOnChart",
  "childLimit",
  "zhongxian",
  "huoPan",
  "qishuWei",
  "borrowPalace",
  "taiSuiRuGua",
];

/**
 * 只影响**安星/盘面**（因此必须走本地引擎重排）的扩展键。
 * 其余（借宫/太岁入卦/中限/活盘/气数位/流曜/童限）是**显示层后处理**，不进此列 ——
 * 与原版 `ziweiOptions.ts` 的分组注释一致。
 */
export const ZIWEI_EXTRA_CALC_KEYS: readonly string[] = [
  "daxianSpan",
  "tianmaBasis",
  "starSet",
  "sanPan",
  "shangShi",
  "leapMonth",
  "lateZi",
  "yearBoundary",
  "huoling",
  "kongNaming",
  "lifeMasterBy",
  "liuYueBasis",
  "liunianSihuaGan",
  "changshengStart",
  "changshengDirection",
  "kuiYue",
  "kongwangStyle",
  "xiaoxianMode",
];

export const ZIWEI_EXTRA_KEYS: readonly string[] = [
  ...Object.keys(ZIWEI_EXTRA_ENUM_VALUES),
  ...ZIWEI_EXTRA_BOOL_KEYS,
];

export class ZiWeiExtraOptionError extends Error {
  readonly code = "ZIWEI_INVALID_OPTION";
  readonly key: string;
  readonly value: unknown;
  constructor(key: string, value: unknown, expected: string) {
    super(`紫微传本参数非法：${key}=${JSON.stringify(value)}（允许值：${expected}）`);
    this.name = "ZiWeiExtraOptionError";
    this.key = key;
    this.value = value;
  }
}

/** 原版 `ZWEngineOptions` 的默认值副本（本端不另立默认，避免两份口径漂移）。 */
export const DEFAULT_ZIWEI_EXTRAS: Readonly<Record<string, unknown>> = Object.freeze(
  Object.fromEntries(ZIWEI_EXTRA_KEYS.map((key) => [key, (ZWEngineOptions as Record<string, unknown>)[key]])),
);

function pickRaw(source: Record<string, unknown>, key: string): unknown {
  const nested = source.options;
  if (nested && typeof nested === "object" && !Array.isArray(nested)) {
    const v = (nested as Record<string, unknown>)[key];
    if (v !== undefined) return v;
  }
  return source[key];
}

/**
 * 读取扩展键：缺省 → 原版默认值；给值则**必须**落在值域内（否则抛错，不静默回退）。
 * 兼容 `params.options.<key>` 与 `params.<key>` 两种落点（与 `readZiWeiEngineOptions` 同口径）。
 */
export function readZiWeiExtraOptions(params: unknown): Record<string, unknown> {
  const source = (params && typeof params === "object" ? params : {}) as Record<string, unknown>;
  const out: Record<string, unknown> = { ...DEFAULT_ZIWEI_EXTRAS };
  for (const key of ZIWEI_EXTRA_KEYS) {
    const raw = pickRaw(source, key);
    if (raw === undefined || raw === null || raw === "") continue;
    if (ZIWEI_EXTRA_BOOL_KEYS.includes(key)) {
      if (typeof raw !== "boolean") throw new ZiWeiExtraOptionError(key, raw, "true / false");
      out[key] = raw;
      continue;
    }
    const allowed = ZIWEI_EXTRA_ENUM_VALUES[key] ?? [];
    // 原版 daxianSpan 允许数值 10 与字符串 'ju'；比较时按同类型严格相等。
    if (!allowed.some((v) => v === raw || String(v) === String(raw))) {
      throw new ZiWeiExtraOptionError(key, raw, allowed.map((v) => JSON.stringify(v)).join(" / "));
    }
    // 落回原表的类型（数值档要保留 number，避免 '10' 与 10 在 preset 比较里不等）
    out[key] = allowed.find((v) => v === raw || String(v) === String(raw));
  }
  return out;
}

/**
 * 是否有任一「安星级」扩展键偏离原版默认（决定是否需要本地引擎重排）。
 *
 * ⚠ 四键（`lateZi`/`leapMonth`/`yearBoundary`/`tianmaBasis`）在扩展表与本端 6 键表里**同名同义**：
 * 它们已被 `ziweiNeedsLocalEngine` + `calculateZiweiFull` 覆盖。若此处也判它们，单改「岁首定年界线」
 * 就会把整个盘从既有（金标钉死的）6 键路径切到逐字引擎 —— 属无谓口径漂移，故按名剔除。
 */
export function ziweiExtraNeedsLocalEngine(extras: Record<string, unknown> | undefined): boolean {
  const o = { ...DEFAULT_ZIWEI_EXTRAS, ...(extras || {}) };
  const ownedBySixKeyEngine = new Set<string>(ZIWEI_ENGINE_OPTION_KEYS as readonly string[]);
  return ZIWEI_EXTRA_CALC_KEYS.some(
    (key) => !ownedBySixKeyEngine.has(key) && o[key] !== DEFAULT_ZIWEI_EXTRAS[key],
  );
}

/** 返回偏离默认的扩展键（供 UI 标注与排查）。 */
export function ziweiActiveExtraKeys(extras: Record<string, unknown> | undefined): string[] {
  const o = { ...DEFAULT_ZIWEI_EXTRAS, ...(extras || {}) };
  return ZIWEI_EXTRA_KEYS.filter((key) => o[key] !== DEFAULT_ZIWEI_EXTRAS[key]);
}
