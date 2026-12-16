import type { FieldSelectOption } from "../../components/shared";
import { ZIWEI_PRESET_OPTIONS } from "../../platform/zeri/ziweiPresets.js";

export function genderOf(raw: unknown): string {
  if (raw === 0 || raw === "0" || raw === "female" || raw === "女") return "female";
  if (raw === 1 || raw === "1" || raw === "male" || raw === "男") return "male";
  return "";
}

/**
 * 盘面显示开关（全部由前端渲染层真实消费，见 ZiWeiGridMatrix / ZiWeiCenterPalace）。
 */
export interface ZiWeiDisplayOptions {
  showTips: boolean;
  showOthers: boolean;
  showSmall: boolean;
  showStarLight: boolean;
  showLaiyin: boolean;
  showBodyPalace: boolean;
  showSfszLine: boolean;
  zihuaAlways: boolean;
  sixEvilBlack: boolean;
  showMingSihua: boolean;
  showDaySihua: boolean;
  showYearAges: boolean;
  showXiaoxianAges: boolean;
  centerContent: "clean" | "bazi" | "full";
}

/**
 * 流派与传本算法选项。
 */
export interface ZiWeiSchoolOptions {
  timeAlg: number;
  chartType: number;
  sihuaSchool: string;
  brightnessSource: string;
  yearBoundary: string;
  lateZi: string;
  leapMonth: string;
  tianmaBasis: string;
  [extra: string]: unknown;
}

export const ZW_DISPLAY_GROUPS = [
  {
    title: "星曜",
    options: [
      ["showTips", "星曜悬浮提示"],
      ["showOthers", "显示杂曜"],
      ["showSmall", "显示十二神", "十二神"],
      ["showStarLight", "庙旺标注"],
      ["sixEvilBlack", "六煞书黑"],
    ],
  },
  {
    title: "宫位与四化",
    options: [
      ["showLaiyin", "来因宫标记", "来因宫"],
      ["showBodyPalace", "身宫同缠标记", "身宫同缠"],
      ["showMingSihua", "命宫四化徽标", "命宫四化"],
      ["showDaySihua", "日干四化徽标", "日干四化"],
      ["zihuaAlways", "宫干自化常显", "自化常显"],
      ["showSfszLine", "三合盘对宫虚线"],
    ],
  },
  {
    title: "运限岁数",
    options: [
      ["showYearAges", "流年岁数条", "流年岁数"],
      ["showXiaoxianAges", "小限岁数条", "小限岁数"],
    ],
  },
] as const;

export const ZW_DISPLAY_OVERLAYS = [
  { key: "childLimit", label: "童限", subtitle: "上大限前逐岁本命宫" },
  { key: "zhongxian", label: "沈氏三限", subtitle: "大限细分 2.5 年中限" },
  { key: "qishuWei", label: "河洛气数位", subtitle: "官禄宫干四化回照" },
  { key: "borrowPalace", label: "中州借宫", subtitle: "空宫借对宫正曜" },
  { key: "huoPan", label: "活盘", subtitle: "点宫为太极点重排宫名" },
  { key: "taiSuiRuGua", label: "紫云太岁入卦", subtitle: "关系人生肖落宫" },
] as const;

/** 「盘面显示」三档预设（完整/标准/精简）；自定义态不高亮。 */
export const ZW_DISPLAY_PRESETS: Record<string, Partial<ZiWeiDisplayOptions>> = {
  full: {
    showOthers: true,
    showSmall: true,
    showStarLight: true,
    showLaiyin: true,
    showBodyPalace: true,
    showYearAges: true,
    showXiaoxianAges: true,
    zihuaAlways: true,
    showSfszLine: true,
  },
  standard: {
    showOthers: true,
    showSmall: false,
    showStarLight: true,
    showLaiyin: true,
    showBodyPalace: true,
    showYearAges: false,
    showXiaoxianAges: false,
    zihuaAlways: false,
    showSfszLine: true,
  },
  minimal: {
    showOthers: false,
    showSmall: false,
    showStarLight: false,
    showLaiyin: false,
    showBodyPalace: false,
    showYearAges: false,
    showXiaoxianAges: false,
    zihuaAlways: false,
    showSfszLine: false,
  },
};

const ZW_DISPLAY_PRESET_KEYS: (keyof ZiWeiDisplayOptions)[] = [
  "showOthers",
  "showSmall",
  "showStarLight",
  "showLaiyin",
  "showBodyPalace",
  "showYearAges",
  "showXiaoxianAges",
  "zihuaAlways",
  "showSfszLine",
];

export function displayPresetOf(options: ZiWeiDisplayOptions): string {
  for (const [key, flags] of Object.entries(ZW_DISPLAY_PRESETS)) {
    if (ZW_DISPLAY_PRESET_KEYS.every((k) => Boolean(options[k]) === Boolean(flags[k]))) return key;
  }
  return "custom";
}

/** preset 字段名 → 本端选项字段名（sihua → sihuaSchool）。 */
export function presetToSchoolOptions(preset: Record<string, unknown>): Partial<ZiWeiSchoolOptions> {
  const { label: _label, sihua, ...rest } = preset as {
    label?: unknown;
    sihua?: unknown;
  } & Record<string, unknown>;
  return {
    ...(rest as Partial<ZiWeiSchoolOptions>),
    ...(sihua !== undefined ? { sihuaSchool: String(sihua) } : {}),
  };
}

export function displayPresetLabel(preset: string): string {
  if (preset === "full") return "完整";
  if (preset === "standard") return "标准";
  if (preset === "minimal") return "精简";
  return "自定义";
}

export const ZIWEI_PRESET_SELECT_OPTIONS: FieldSelectOption<string>[] =
  ZIWEI_PRESET_OPTIONS as unknown as FieldSelectOption<string>[];

export const ZIWEI_SIHUA_SCHOOL_OPTIONS: FieldSelectOption<string>[] = [
  { value: "beipai", label: "通用飞星派 (庚太阴科/天同忌)", shortLabel: "通用飞星派" },
  { value: "zhongzhou", label: "王亭之中州派 (戊右弼科/庚天府科)", shortLabel: "王亭之中州派" },
  { value: "quanshu", label: "紫微斗数全书系 (庚天同科/太阴忌)", shortLabel: "紫微斗数全书系" },
  { value: "beixiang", label: "北派秘传 (天同科/天相忌)", shortLabel: "北派秘传" },
  { value: "custom", label: "自定义…（编辑十干四化并存入本机）", shortLabel: "自定义四化" },
];

export const ZIWEI_BRIGHTNESS_SOURCE_OPTIONS: FieldSelectOption<string>[] = [
  { value: "zi_jian", label: "经典通用（默认，中州五档）", shortLabel: "经典通用 · 五档" },
  { value: "quanshu", label: "《紫微斗数全书》煞星改订", shortLabel: "全书煞星改订" },
  { value: "quanshu_full", label: "《紫微斗数全书》七档全表", shortLabel: "全书七档全表" },
  { value: "custom", label: "自定义…（可视化星曜亮度表）", shortLabel: "自定义亮度" },
];

export const ZIWEI_CHART_TYPE_OPTIONS: FieldSelectOption<number>[] = [
  { value: 1, label: "四化盘 (宫干自化/日干四化徽标)", shortLabel: "四化盘" },
  { value: 0, label: "三合盘 (三方四正常显，隐藏自化徽标)", shortLabel: "三合盘" },
];

export const ZIWEI_LATE_ZI_OPTIONS: FieldSelectOption<string>[] = [
  { value: "zi_zheng", label: "子正换日 (0点为日界，默认·现盘口径)", shortLabel: "子正换日 (0点)" },
  { value: "zi_chu", label: "子初换日 (23点起算次日，主流)", shortLabel: "子初换日 (23点)" },
  { value: "dual", label: "双盘 (23点生辰：当日盘/次日盘)", shortLabel: "23点双盘对照" },
  { value: "quanshu_hai", label: "照《全书》：23 点作亥时", shortLabel: "23点作亥时" },
];

export const ZIWEI_LEAP_MONTH_OPTIONS: FieldSelectOption<string>[] = [
  { value: "mid_split", label: "月半分界 (十五前随本月，十六后随下月，默认)", shortLabel: "月半分界 (默认)" },
  { value: "next_month", label: "并入下月 (全按下一月计算)", shortLabel: "并入下月" },
];

export const ZIWEI_YEAR_BOUNDARY_OPTIONS: FieldSelectOption<string>[] = [
  { value: "lunar_1_1", label: "正月初一 (斗数传统，默认)", shortLabel: "正月初一换年" },
  { value: "lichun", label: "立春交节 (随八字节气换年)", shortLabel: "立春交节换年" },
];

export const ZIWEI_TIANMA_BASIS_OPTIONS: FieldSelectOption<string>[] = [
  { value: "month", label: "月马 (月支起天马，默认·现盘口径)", shortLabel: "月支起天马" },
  { value: "year", label: "年支三合马 (年支起天马，通行主流)", shortLabel: "年支三合起马" },
];
