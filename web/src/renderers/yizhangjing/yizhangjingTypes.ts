import type { YiZhangJingOpts } from "../../platform/yizhangjing";

export interface YiZhangJingBaziLike {
  nongli?: Record<string, unknown>;
  fourColumns?: Record<string, unknown>;
  gender?: unknown;
}

export interface YiZhangJingChartParams {
  date?: string;
  time?: string;
  zone?: string;
  gender?: unknown;
  latitude?: number | string;
  longitude?: number | string;
  lat?: number | string;
  lon?: number | string;
  cityName?: string;
  place?: string;
  timeAlg?: number | string;
  after23NewDay?: number | string;
  lateZiHourUseNextDay?: number | string;
  options?: Record<string, unknown>;
}

export interface YiZhangJingChartInput {
  kind?: string;
  name?: string;
  dateStr?: string;
  coreVersion?: string;
  calculatedAt?: string;
  bazi?: YiZhangJingBaziLike;
  nongli?: Record<string, unknown>;
  fourColumns?: Record<string, unknown>;
  gender?: unknown;
  params?: YiZhangJingChartParams;
  result?: unknown;
}

export type YiZhangJingSavedOpts = YiZhangJingOpts & {
  yizhangjingPreset?: string;
  yizhangjingPresetName?: string;
};

export interface YiZhangJingSishiRow {
  pillar: string;
  shi: string;
  age: string;
  weight: number;
  star: string;
  grade: string;
}

export interface YiZhangJingDaoRow {
  dao: string;
  term?: string;
  count: number;
  traits?: string;
  prevLife?: string[];
}

export interface YiZhangJingRepeatRow {
  star: string;
  count: number;
  detail?: string;
  alpha?: string;
  beta?: string;
  chosen?: "alpha" | "beta";
}

export interface YiZhangJingPillarQuickHit {
  pillar: string;
  stars?: string[];
  text: string;
}

export interface YiZhangJingPosQuickItem {
  label: string;
  star: string;
  text?: string;
}

export interface YiZhangJingClashHit {
  type: string;
  a?: string;
  b?: string;
  group?: string;
  present?: string[];
  pillars?: string[];
}

export interface YiZhangJingHarmText {
  branch: string;
  text: string;
}

export interface YiZhangJingPairHit {
  a?: string;
  b?: string;
  text: string;
}

export interface YiZhangJingPillarWuxingRow {
  pillar: string;
  branch: string;
  star?: string;
  wuxing: string;
  state: string;
  stateText?: string;
  omen: string;
}

export interface YiZhangJingTongxianRow {
  age: number;
  idx: number;
  branch: string;
  star: string;
  palace: string;
  dao: string;
  grade: string;
}

export interface YiZhangJingXunRole {
  role: string;
  pillar: string;
  branch?: string;
  star?: string;
  shen: string;
}

export interface YiZhangJingFlowSubPoint {
  idx: number;
  branch: string;
  star: string;
}

export interface YiZhangJingShenshaHit {
  name: string;
  group: string;
  branch: string;
  palace: string;
  palaceOrder?: number;
  star: string;
  text?: string;
}

export interface YiZhangJingHourDetail {
  range?: string;
  prose?: string;
  poems?: string[];
}

export interface YiZhangJingDayStarPick {
  star: string;
  days: string;
  text: string;
}

export interface YiZhangJingHourGroupPick {
  key: string;
  branches?: string[];
  poem?: string;
}

export interface YiZhangJingDataMap {
  data?: Record<string, { jingyue?: string }>;
  gradeTables?: { chongfanRule?: string };
  general?: {
    male?: string;
    female?: string;
    pureYang?: string;
    tianE?: string;
    femaleNote?: string;
  };
}

export interface YiZhangJingLoreMap {
  poems?: {
    hourMain?: Record<string, { text?: string; range?: string }>;
    month?: Record<string, { poem?: string; prose?: string }>;
  };
  starFull?: Record<string, string>;
}

export const MONTH_LABELS = ["", "正月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "十一月", "十二月"];
export const DAO_ALL = ["佛道", "仙道", "人道", "畜生道", "鬼道", "修羅道"];
export const PALACE_POSITIONS: Record<string, readonly [number, number]> = {
  巳: [1, 1], 午: [2, 1], 未: [3, 1], 申: [4, 1], 辰: [1, 2], 酉: [4, 2],
  卯: [1, 3], 戌: [4, 3], 寅: [1, 4], 丑: [2, 4], 子: [3, 4], 亥: [4, 4],
};
export const PILLAR_LABELS = ["年 · 祖上", "月 · 父母事业", "日 · 夫妻", "时 · 自身主星"];

export const gradeClass = (grade: string) =>
  grade === "上品" ? "text-xy-gold" : grade === "下品" ? "text-xy-danger" : "text-xy-text-secondary";
export const stripParen = (s: unknown) => `${s || ""}`.replace(/\(.*\)/, "");
export const stripParens = (s: unknown) => `${s || ""}`.replace(/（.*?）/g, "");
