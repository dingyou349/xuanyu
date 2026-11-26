/**
 * 希腊化占星「流派预设」—— 星阙原版 `components/astro/schoolPresets.js` 的逐字移植。
 *
 * 原版权威表：`astrostudyui/src/components/astro/schoolPresets.js`（AstroChartMain.js
 * 「盘制 / 流派」面板的「流派预设」下拉即消费此表）。
 * 一档 = 一组已有维度的快捷写入：
 *   zodiac          黄道下拉复合值 'tropical' | 'sidereal:<ayan>'
 *   hsys            分宫枚举值(0 整宫 / 1 Alcabitus / 2 Regiomontanus / 9 Porphyry …)
 *   termsVariant    界系 0 埃及(默认) / 1 托勒密校勘 / 2 托勒密经典
 *   tripSystem      三分体系 'Dorothean'(默认) / 'Ptolemaic' / 'PtolemaicWaterVariant'
 *   lotReversal     福点昼夜反转 1 反转(默认) / 0 恒昼式
 *   sectBuffer      昼夜判定缓冲 'geo' 几何地平(默认) / 'ptolemy5' 上升前 5°
 *   aspectModel     相位模型 'whole' 整座相位(默认口径) / 'degree' 度数相位(古典 moiety)
 *   lotsDocReverse  四点文档序公式(婚·子·友·疾)1 开 / 0 关(默认)
 *
 *  零回归铁律：'brennan' 档的全部维度必须 = 本仓内建默认值，使默认/首选 Brennan 与改动前一致。
 *    本仓默认(astroSettingsConstants.DEFAULT_ASTRO_SETTINGS)：zodiacal 0→'tropical'；
 *    hsys 1(Alcabitius)；termsVariant 0；triplicity 'Dorothean'；lotReversal 1；
 *    sectBuffer 'geo'；aspectModel 'whole'；lotsDocReverse 0。
 */

export const SCHOOL_PRESET_CUSTOM = "custom";

export interface AstroSchoolPreset {
  label: string;
  zodiac: string;
  hsys: number;
  termsVariant: number;
  tripSystem: string;
  lotReversal: number;
  sectBuffer: string;
  aspectModel: "whole" | "degree";
  lotsDocReverse: number;
}

/**
 * 各档 → 八维取值（键为内部档名，label 为界面显示）。
 * 与星阙原版 `schoolPresets.js` 的 SCHOOL_PRESETS 全等；Dykes 以度数相位区别于 Valens。
 */
export const SCHOOL_PRESETS: Record<string, AstroSchoolPreset> = {
  brennan: {
    label: "Brennan",
    zodiac: "tropical",
    hsys: 1,
    termsVariant: 0,
    tripSystem: "Dorothean",
    lotReversal: 1,
    sectBuffer: "geo",
    aspectModel: "whole",
    lotsDocReverse: 0,
  },
  valens: {
    label: "Valens",
    zodiac: "tropical",
    hsys: 0,
    termsVariant: 0,
    tripSystem: "Dorothean",
    lotReversal: 1,
    sectBuffer: "geo",
    aspectModel: "whole",
    lotsDocReverse: 0,
  },
  ptolemy: {
    label: "Ptolemy",
    zodiac: "tropical",
    hsys: 9,
    termsVariant: 1,
    tripSystem: "Ptolemaic",
    lotReversal: 0,
    sectBuffer: "ptolemy5",
    aspectModel: "degree",
    lotsDocReverse: 1,
  },
  dykes: {
    label: "Dykes",
    zodiac: "tropical",
    hsys: 0,
    termsVariant: 0,
    tripSystem: "Dorothean",
    lotReversal: 1,
    sectBuffer: "geo",
    aspectModel: "degree",
    lotsDocReverse: 0,
  },
  houlding: {
    label: "Houlding",
    zodiac: "tropical",
    hsys: 2,
    termsVariant: 1,
    tripSystem: "Ptolemaic",
    lotReversal: 1,
    sectBuffer: "geo",
    aspectModel: "degree",
    lotsDocReverse: 0,
  },
  zoller: {
    label: "Zoller",
    zodiac: "tropical",
    hsys: 1,
    termsVariant: 0,
    tripSystem: "Dorothean",
    lotReversal: 1,
    sectBuffer: "geo",
    aspectModel: "degree",
    lotsDocReverse: 0,
  },
};

/** 默认档(零回归锚)。 */
export const SCHOOL_PRESET_DEFAULT = "brennan";

/** 下拉选项：六档 + 自定。自定不可主动选(单项覆盖后的派生态)，但需受控显示。 */
export const SCHOOL_PRESET_OPTIONS = [
  ...Object.keys(SCHOOL_PRESETS).map((k) => ({ value: k, label: SCHOOL_PRESETS[k].label })),
  { value: SCHOOL_PRESET_CUSTOM, label: "自定" },
];

/** 规范化档名：未知 → 默认 brennan。 */
export function normalizeSchoolPreset(preset?: string): string {
  if (preset === SCHOOL_PRESET_CUSTOM) return SCHOOL_PRESET_CUSTOM;
  return preset && SCHOOL_PRESETS[preset] ? preset : SCHOOL_PRESET_DEFAULT;
}

export interface PresetDimensions {
  zodiac?: string | null;
  hsys?: number | string | null;
  termsVariant?: number | string | null;
  tripSystem?: string | null;
  lotReversal?: number | string | null;
  sectBuffer?: string | null;
  aspectModel?: string | null;
  lotsDocReverse?: number | string | boolean | null;
}

/**
 * 由当前八维实值反查命中的档名；无任何档完全匹配 → 'custom'。
 * 缺省时按各自默认补齐(termsVariant→0, tripSystem→'Dorothean', lotReversal→1,
 * sectBuffer→'geo', aspectModel→'whole', lotsDocReverse 缺省不参与) —— 逐字移植原版 presetOf。
 */
export function presetOf({
  zodiac,
  hsys,
  termsVariant,
  tripSystem,
  lotReversal,
  sectBuffer,
  aspectModel,
  lotsDocReverse,
}: PresetDimensions): string {
  const z = zodiac == null ? "tropical" : `${zodiac}`;
  const h = Number(hsys);
  // 界系 3(迦勒底)/4(自定义)不属任何档 → 保留原值使反查落「自定」。
  const tRaw =
    termsVariant === undefined || termsVariant === null || termsVariant === ""
      ? 0
      : Number(termsVariant);
  const t = Number.isFinite(tRaw) ? tRaw : 0;
  const tr = tripSystem || "Dorothean";
  const lr = lotReversal === 0 || lotReversal === "0" ? 0 : 1;
  const sb = sectBuffer || "geo";
  const am = aspectModel || "whole";
  // 第八维 lotsDocReverse：缺省(老调用方不传)按各档自身值视为命中；显式传值才参与反查。
  const ldr =
    lotsDocReverse === undefined || lotsDocReverse === null
      ? null
      : lotsDocReverse === 1 || lotsDocReverse === "1" || lotsDocReverse === true
        ? 1
        : 0;
  const hit = Object.keys(SCHOOL_PRESETS).find((k) => {
    const p = SCHOOL_PRESETS[k];
    return (
      `${p.zodiac}` === z &&
      Number(p.hsys) === h &&
      Number(p.termsVariant) === t &&
      p.tripSystem === tr &&
      Number(p.lotReversal) === lr &&
      p.sectBuffer === sb &&
      p.aspectModel === am &&
      (ldr === null || Number(p.lotsDocReverse || 0) === ldr)
    );
  });
  return hit || SCHOOL_PRESET_CUSTOM;
}

export interface PresetSettingsView {
  zodiacal?: number;
  siderealAyanamsa?: string;
  hsys?: number;
  termsVariant?: number;
  triplicity?: string;
  lotReversal?: number;
  sectBuffer?: string;
  aspectModel?: string;
  orbs?: Record<string, unknown> | null;
  lotsDocReverse?: number;
}

// Reference defaults and the moiety differences from AstroOrbSetting.js.  An
// explicit map is authoritative even if an older saved aspectModel disagrees.
const DEFAULT_ORBS: Record<string, number> = {
  Sun: 15, Moon: 12, Mercury: 7, Venus: 8, Mars: 8, Jupiter: 9,
  Saturn: 9, Uranus: 5, Neptune: 5, Pluto: 5, "North Node": 12,
};
const MOIETY_OVERRIDES: Record<string, number> = { Venus: 7 };

export function aspectModelFromOrbs(orbs: Record<string, unknown> | null | undefined): "whole" | "degree" | "custom" {
  if (!orbs || typeof orbs !== "object") return "whole";
  const changed = Object.keys(orbs).filter(key => DEFAULT_ORBS[key] === undefined || Number(orbs[key]) !== DEFAULT_ORBS[key]);
  const moietyKeys = Object.keys(MOIETY_OVERRIDES);
  if (changed.length === moietyKeys.length && moietyKeys.every(key => Number(orbs[key]) === MOIETY_OVERRIDES[key])) return "degree";
  return changed.length ? "custom" : "whole";
}

/** 黄道下拉复合值（原版 AstroConst.zodiacSelectValue 等价）：回归 → 'tropical'；恒星 → 'sidereal:<ayan>'。 */
export function zodiacSelectValue(zodiacal?: number, siderealAyanamsa?: string): string {
  return Number(zodiacal) === 1 ? `sidereal:${siderealAyanamsa || ""}` : "tropical";
}

/** 从本仓 AstroSettings 反查当前流派档（自定当单项被改后落到 'custom'）。 */
export function currentSchoolPreset(settings: PresetSettingsView | undefined): string {
  const s = settings || {};
  return presetOf({
    zodiac: zodiacSelectValue(s.zodiacal, s.siderealAyanamsa),
    hsys: s.hsys,
    termsVariant: s.termsVariant,
    tripSystem: s.triplicity,
    lotReversal: s.lotReversal,
    sectBuffer: s.sectBuffer,
    aspectModel: Object.prototype.hasOwnProperty.call(s, "orbs") ? aspectModelFromOrbs(s.orbs) : s.aspectModel,
    lotsDocReverse: s.lotsDocReverse,
  });
}

export default {
  SCHOOL_PRESETS,
  SCHOOL_PRESET_OPTIONS,
  SCHOOL_PRESET_DEFAULT,
  SCHOOL_PRESET_CUSTOM,
  normalizeSchoolPreset,
  presetOf,
  zodiacSelectValue,
  currentSchoolPreset,
};
