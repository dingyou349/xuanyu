import { DI_ZI } from "./ziweiConstants";
import { julianDayIndex } from "../shared/julianDay";

export const GANS = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"] as const;

export const LUNAR_MONTHS = [
  "正月", "二月", "三月", "四月", "五月", "六月",
  "七月", "八月", "九月", "十月", "冬月", "腊月",
] as const;

export const SHICHEN = DI_ZI;

export const WU_HU_DUN: Record<string, string> = {
  甲: "丙", 乙: "戊", 丙: "庚", 丁: "壬", 戊: "甲",
  己: "丙", 庚: "戊", 辛: "庚", 壬: "壬", 癸: "甲",
};

export const ZI_HOUR_START: Record<string, string> = {
  甲: "甲", 己: "甲", 乙: "丙", 庚: "丙", 丙: "戊",
  辛: "戊", 丁: "庚", 壬: "庚", 戊: "壬", 癸: "壬",
};

export const XIAOXIAN_START: Record<string, string> = {
  子: "戌", 丑: "未", 寅: "辰", 卯: "丑", 辰: "戌", 巳: "未",
  午: "辰", 未: "丑", 申: "戌", 酉: "未", 戌: "辰", 亥: "丑",
};

export const FLOW_JIANG_START: Record<string, string> = {
  申: "子", 子: "子", 辰: "子",
  寅: "午", 午: "午", 戌: "午",
  巳: "酉", 酉: "酉", 丑: "酉",
  亥: "卯", 卯: "卯", 未: "卯",
};

export const FLOW_JIANG_ORDER = [
  "将星", "攀鞍", "岁驿", "息神", "华盖", "劫煞",
  "灾煞", "天煞", "指背", "咸池", "月煞", "亡神",
] as const;

export const FLOW_SUI_ORDER = [
  "岁建", "晦气", "丧门", "贯索", "官符", "小耗",
  "岁破", "龙德", "白虎", "天德", "吊客", "病符",
] as const;

export const LU_CUN_POS: Record<string, string> = {
  甲: "寅", 乙: "卯", 丙: "巳", 戊: "巳", 丁: "午",
  己: "午", 庚: "申", 辛: "酉", 壬: "亥", 癸: "子",
};

export const KUI_YUE_POS: Record<string, { kui: string; yue: string }> = {
  甲: { kui: "丑", yue: "未" },
  乙: { kui: "子", yue: "申" },
  丙: { kui: "亥", yue: "酉" },
  丁: { kui: "亥", yue: "酉" },
  戊: { kui: "丑", yue: "未" },
  己: { kui: "子", yue: "申" },
  庚: { kui: "丑", yue: "未" },
  辛: { kui: "午", yue: "寅" },
  壬: { kui: "卯", yue: "巳" },
  癸: { kui: "卯", yue: "巳" },
};

export const YI_MA_POS: Record<string, string> = {
  申: "寅", 子: "寅", 辰: "寅",
  寅: "申", 午: "申", 戌: "申",
  巳: "亥", 酉: "亥", 丑: "亥",
  亥: "巳", 卯: "巳", 未: "巳",
};

export const ZW_PERIOD_PREFIX: Record<string, string> = {
  daxian: "运",
  liunian: "年",
  xiaoxian: "限",
  liuyue: "月",
  liuri: "日",
  liushi: "时",
};

export interface LuckItem {
  id: string;
  level: "daxian" | "liunian" | "xiaoxian" | "liuyue" | "liuri" | "liushi";
  mingIndex: number;
  ganzi: string;
  gan: string;
  zhi: string;
  top: string;
  sub: string;
  start?: number;
  end?: number;
  year?: number;
  age?: number;
  month?: number;
  day?: number;
  hourIdx?: number;
  sihuaGan?: string;
  houseIndex?: number;
}

export interface LuckSelection {
  daxian: LuckItem | null;
  liunian: LuckItem | null;
  xiaoxian: LuckItem | null;
  liuyue: LuckItem | null;
  liuri: LuckItem | null;
  liushi: LuckItem | null;
}

function ganIndex(gan: string): number {
  return (GANS as readonly string[]).indexOf(gan);
}

export function yearGanzi(year: number): string {
  if (!Number.isFinite(year)) return "";
  const gi = (((year - 4) % 10) + 10) % 10;
  const zi = (((year - 4) % 12) + 12) % 12;
  return GANS[gi] + DI_ZI[zi];
}

export function monthGan(yearGan: string, monthIdx: number): string {
  const start = WU_HU_DUN[yearGan] || "丙";
  const si = ganIndex(start);
  if (si < 0) return "";
  return GANS[(si + monthIdx) % 10];
}

export function hourGan(dayGan: string, hourIdx: number): string {
  const start = ZI_HOUR_START[dayGan] || "甲";
  const si = ganIndex(start);
  if (si < 0) return "";
  return GANS[(si + hourIdx) % 10];
}

const DAY_ANCHOR_JDI = julianDayIndex(2026, 5, 18);
const DAY_ANCHOR_IDX = 28; // 壬辰

export function dayGanziByDate(date: Date): string {
  const jdi = julianDayIndex(date.getFullYear(), date.getMonth() + 1, date.getDate());
  const idx = (((jdi - DAY_ANCHOR_JDI + DAY_ANCHOR_IDX) % 60) + 60) % 60;
  return GANS[idx % 10] + DI_ZI[idx % 12];
}

export function getDouJun(zidou: string, yearzi: string): string {
  const ziidx = DI_ZI.indexOf(zidou);
  const yearziIdx = DI_ZI.indexOf(yearzi);
  if (ziidx < 0 || yearziIdx < 0) return "寅";
  const idx = (ziidx + yearziIdx) % 12;
  return DI_ZI[idx];
}
