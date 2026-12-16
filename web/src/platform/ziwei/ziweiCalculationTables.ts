import { Solar } from "lunar-javascript";
import { NA_YIN_MAP } from "./ziweiConstants";
import type { BaziCivilParts } from "../baziOfflineCivilOriginal";
import type { ZiWeiEngineOptions } from "./ziweiOptions";

export const STEMS = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"] as const;
export const BRANCHES = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"] as const;

export const HOUSES = [
  "命宫", "兄弟宫", "夫妻宫", "子女宫", "财帛宫", "疾厄宫",
  "迁移宫", "交友宫", "官禄宫", "田宅宫", "福德宫", "父母宫",
] as const;

export const CHANGSHENG_12 = [
  "长生", "沐浴", "冠带", "临官", "帝旺", "衰",
  "病", "死", "墓", "绝", "胎", "养",
] as const;

export const BOSI_12 = [
  "博士", "力士", "青龙", "小耗", "将军", "奏书",
  "飞廉", "喜神", "病符", "大耗", "伏兵", "官符",
] as const;

export const TAISUI_12 = [
  "岁建", "晦气", "丧门", "贯索", "官符", "小耗",
  "岁破", "龙德", "白虎", "天德", "吊客", "病符",
] as const;

export const LIFE_MASTER_MAP: Record<string, string> = {
  子: "贪狼", 丑: "巨门", 寅: "禄存", 卯: "文曲",
  辰: "廉贞", 巳: "武曲", 午: "破军", 未: "武曲",
  申: "廉贞", 酉: "文曲", 戌: "禄存", 亥: "巨门",
};

export const BODY_MASTER_MAP: Record<string, string> = {
  子: "火星", 丑: "天相", 寅: "天梁", 卯: "天同",
  辰: "文昌", 巳: "天机", 午: "火星", 未: "天相",
  申: "天梁", 酉: "天同", 戌: "文昌", 亥: "天机",
};

/** 年支三合马（与年支表「年马」逐支同位；tianmaBasis='year' 时只出这一颗「天马」）。 */
export const YEAR_TIANMA: Record<string, string> = {
  寅: "申", 午: "申", 戌: "申",
  申: "寅", 子: "寅", 辰: "寅",
  巳: "亥", 酉: "亥", 丑: "亥",
  亥: "巳", 卯: "巳", 未: "巳",
};

export function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

export function stemIndex(stem: string): number {
  const idx = (STEMS as readonly string[]).indexOf(stem);
  return idx >= 0 ? idx : 0;
}

export function branchIndex(branch: string): number {
  const idx = (BRANCHES as readonly string[]).indexOf(branch);
  return idx >= 0 ? idx : 0;
}

export function isYangStem(stem: string): boolean {
  return stemIndex(stem) % 2 === 0;
}

export function isYangBranch(bIdx: number): boolean {
  return bIdx % 2 === 0;
}

/** 六十甲子序（用于旬空；年界线切立春时必须用有效年柱而非农历年）。 */
export function ganzhiIndex(gan: string, zhiIdx: number): number {
  const gIdx = stemIndex(gan);
  for (let n = 0; n < 60; n++) {
    if (n % 10 === gIdx && n % 12 === zhiIdx) return n;
  }
  return 0;
}

/** 次日日柱（夜子时「日柱不换、时柱用次日干」的时干取法）。 */
export function nextDayGanzhi(ganzi: string): string {
  const n = ganzhiIndex(ganzi.charAt(0), branchIndex(ganzi.charAt(1)));
  return `${STEMS[(n + 1) % 10]}${BRANCHES[(n + 1) % 12]}`;
}

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** 公历日期加天数（UTC 运算，避开宿主 DST）。 */
export function addCivilDays(parts: BaziCivilParts, days: number): BaziCivilParts {
  const d = new Date(0);
  d.setUTCFullYear(parts.year, parts.month - 1, parts.day);
  d.setUTCHours(parts.hour, parts.minute, parts.second, 0);
  d.setUTCDate(d.getUTCDate() + days);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    second: d.getUTCSeconds(),
  };
}

/** 立春换年：用 lunar-javascript 的 `getYearInGanZhiByLiChun()`（按节气时刻）。 */
export function lichunYearGanzhi(parts: BaziCivilParts): string | null {
  try {
    const solar = Solar.fromYmdHms(
      parts.year, parts.month, parts.day, parts.hour, parts.minute, parts.second,
    );
    const gz = solar.getLunar().getYearInGanZhiByLiChun();
    return gz && gz.length === 2 ? gz : null;
  } catch {
    return null;
  }
}

/** 纳音五行 */
export function getNayinElement(ganzi: string): string {
  const nayin = NA_YIN_MAP[ganzi] || "涧下水";
  if (nayin.includes("水")) return "水";
  if (nayin.includes("木")) return "木";
  if (nayin.includes("金")) return "金";
  if (nayin.includes("土")) return "土";
  if (nayin.includes("火")) return "火";
  return "水";
}

/** 紫微星定位 */
export function calculateZiweiPos(day: number, ju: number): number {
  const q = Math.floor(day / ju);
  const r = day % ju;
  let bu = 0;
  let shang = q;
  if (r === 0) {
    bu = 0;
    shang = q;
  } else {
    bu = ju - r;
    shang = q + 1;
  }
  const base = mod(2 + shang - 1, 12); // 寅(2)起
  return bu % 2 === 0 ? mod(base + bu, 12) : mod(base - bu, 12);
}

/** 天府星定位 */
export function calculateTianfuPos(ziweiIdx: number): number {
  return mod(4 - ziweiIdx, 12);
}

export interface ZiWeiStarDetail {
  name: string;
  starlight?: string;
  sihua?: string;
  sihuaStarlight?: string;
}

export interface ZiWeiHouseFull {
  name: string;
  ganzi: string;
  branch: string;
  phase: string;
  isLife: boolean;
  isBody: boolean;
  direction: [number, number];
  smallDirection: number[];
  starsMain: ZiWeiStarDetail[];
  starsAssist: ZiWeiStarDetail[];
  starsEvil: ZiWeiStarDetail[];
  starsOthersGood: ZiWeiStarDetail[];
  starsOthersBad: ZiWeiStarDetail[];
  starsSmall: ZiWeiStarDetail[];
  stars: string[];
}

export interface ZiWeiPatternResult {
  name: string;
  category: string;
  duanyi: string;
}

export interface ZiWeiPalaceCompat {
  index: number;
  name: string;
  branch: string;
  mainStars: string[];
  isBodyPalace: boolean;
  ganzi: string;
}

export interface ZiWeiCalculationParams {
  date?: string;
  time?: string;
  zone?: string | number;
  gender?: string | number | boolean;
  lon?: unknown;
  gpsLon?: unknown;
  longitude?: unknown;
  lat?: unknown;
  latitude?: unknown;
  after23NewDay?: unknown;
  lateZiHourUseNextDay?: unknown;
  lifeMasterBy?: unknown;
  options?: Partial<ZiWeiEngineOptions> | Record<string, unknown>;
  [key: string]: unknown;
}

export interface ZiWeiNongliSummary {
  birth: string;
  clockTime: string;
  year: string;
  yearGanZi: string;
  month: string;
  day: string;
  dayInt: number;
  monthInt: number;
  time: string;
  leap: boolean;
  ziweiDayInt: number;
  ziweiMonthInt: number;
  ziweiLeap: boolean;
  timeAlgApplied: boolean;
  timeAlgFallbackReason: string | null;
  lateZiAdvancedDay: boolean;
}

export interface ZiWeiCalculatedChart {
  birth: string;
  gender: string;
  yearGan: string;
  yearZi: string;
  yearPolar: string;
  timeZi: string;
  quanshuHai?: boolean;
  lifeHouseIndex: number;
  bodyHouseIndex: number;
  wuxingJu: number;
  wuxingJuText: string;
  ziweiIndex: number;
  lifeMaster: string;
  bodyMaster: string;
  zidou: string;
  doujun: string;
  nongli: ZiWeiNongliSummary;
  fourPillars: { year: string; month: string; day: string; time: string };
  houses: ZiWeiHouseFull[];
  patterns: ZiWeiPatternResult[];
  engineOptions: ZiWeiEngineOptions;
  timeAlg: ZiWeiEngineOptions["timeAlg"];
  timeAlgApplied: boolean;
  timeAlgFallbackReason: string | null;
  lateZi: ZiWeiEngineOptions["lateZi"];
  lateZiAdvancedDay: boolean;
  leapMonth: ZiWeiEngineOptions["leapMonth"];
  yearBoundary: ZiWeiEngineOptions["yearBoundary"];
  tianmaBasis: ZiWeiEngineOptions["tianmaBasis"];
  chartType: ZiWeiEngineOptions["chartType"];
  displayMode: "sanhe" | "sihua";
  dualAlt?: ZiWeiCalculatedChart;
  dualLabels?: [string, string];
  dualAvailable?: boolean;
  [key: string]: unknown;
}

export interface ZiWeiFullCalculationResult {
  kind: string;
  chart: ZiWeiCalculatedChart;
  houses: ZiWeiHouseFull[];
  palaces: ZiWeiPalaceCompat[];
  wuxingJuText: string;
  lifePalace: ZiWeiHouseFull;
  bodyPalace: ZiWeiHouseFull;
  dayMaster?: string;
  lifeLord?: string;
  bodyLord?: string;
  patterns?: ZiWeiPatternResult[];
  engineOptions: ZiWeiEngineOptions;
  timeAlgApplied: boolean;
  timeAlgFallbackReason: string | null;
  lateZiAdvancedDay: boolean;
  dualAlt?: ZiWeiCalculatedChart;
  [key: string]: unknown;
}
