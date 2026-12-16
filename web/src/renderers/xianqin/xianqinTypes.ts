import { DIZHI_TO_IDX } from "../../platform/yanqin/yanqinConst.js";
import { QIZHENG_CHANGSHENG, SUOBO_DETAIL, SUOBO_POSITIONS } from "../../platform/yanqin/yanqinData.js";

export interface YanqinMansion {
  idx: number;
  name: string;
  yao: string;
  animal?: string;
  quad?: string;
}

export interface YanqinDaoJiang {
  ciJiang: YanqinMansion;
  zhuJiang: YanqinMansion;
}

export interface YanqinCast {
  ganzhi: string;
  yuan: number;
  jiang: number;
  ziStart: YanqinMansion | null;
  weekday: string;
  yearQin: YanqinMansion;
  dayQin: YanqinMansion;
  hourQin: YanqinMansion | null;
  fanQin: YanqinMansion | null;
  daoJiang: YanqinDaoJiang | null;
  huoYao: YanqinMansion | null;
  hourBranch: number | null;
}

export type YanqinWoBiRole = "shi" | "fan" | "dao";

export interface YanqinWoBiResolution {
  me: YanqinWoBiRole;
  they: YanqinWoBiRole;
  note: string;
}

export interface YanqinSettings {
  school: string;
  schoolBase?: string;
  woBi: "fan" | "shi" | "daoWo";
  xunOffset: boolean;
  monthVerse: "A" | "B";
  huoYaoVariant: "off" | "fanqin" | "fanqin2";
  sansuo: "both" | "suobo" | "fanqin";
  qinWuxing: "std" | "wangfu";
}

export type YanqinSettingSwitchKey = Exclude<keyof YanqinSettings, "school" | "schoolBase">;

export interface YanqinPresetMeta {
  label: string;
  group: string;
  hidden?: boolean;
  overrides: Partial<YanqinSettings>;
  note: string;
}

export interface YanqinSchoolOption {
  value: string;
  label: string;
}

export interface YanqinOptionChoice {
  value: string | boolean;
  label: string;
}

export interface YanqinOptionMetaItem {
  key: YanqinSettingSwitchKey;
  label: string;
  options: readonly YanqinOptionChoice[];
}

export interface XianQinChartParams {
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
  calendarMode?: string;
  lunarYear?: number | string;
  lunarMonth?: number | string;
  lunarDay?: number | string;
  options?: Record<string, unknown>;
}

export interface XianQinChartInput {
  kind?: string;
  name?: string;
  dateStr?: string;
  timeStr?: string;
  coreVersion?: string;
  calculatedAt?: string;
  params?: XianQinChartParams;
  result?: unknown;
}

export interface SuoboEntry {
  tone: string;
  text: string;
}

export interface SuoboResult extends SuoboEntry {
  pos: string;
}

export interface ZhiriEntry {
  head?: string;
  nature?: string;
  verse?: string;
  yi?: string;
  ji?: string;
}

export interface FenleiEntry {
  key: string;
  label: string;
  text: string;
  pending?: boolean;
}

export interface ThirtySixXihaoEntry {
  place: string;
  qin: string[];
}

export interface ZiweiEntry {
  zi: string;
  ji: boolean;
}

export interface DingjuRiqinRow {
  ganzhi: string;
  cells: string[];
}

export interface DingjuYueqinRow {
  yao: string;
  cells: string[];
}

export interface DingjuNianqinRow {
  year: number;
  name: string;
}

export interface BamenEntry {
  name: string;
  ji: string;
  use: string;
}

export interface ChaiziChartResult {
  yuXing: YanqinMansion;
  liuXing: YanqinMansion[];
  zhuXing: YanqinMansion;
}

export function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

export function hourToBranch(h: number): number {
  return Math.floor(((h + 1) % 24) / 2);
}

export function mainGender(value: unknown): "male" | "female" | null {
  const raw = value && typeof value === "object" && "value" in value
    ? (value as { value?: unknown }).value
    : value;
  if (raw === 1 || raw === true || (typeof raw === "string" && ["1", "男", "male", "Male", "M"].includes(raw))) {
    return "male";
  }
  if (raw === 0 || raw === false || (typeof raw === "string" && ["0", "女", "female", "Female", "F"].includes(raw))) {
    return "female";
  }
  return null;
}

/** 性别→1(男)/0(女)，兼容旧档案的数字、布尔值和文本。 */
export function resolveMaleFlag(propGender: unknown, fieldGender: unknown): 0 | 1 {
  let raw: unknown = 1;
  if (propGender !== undefined && propGender !== null) {
    raw = propGender;
  } else if (fieldGender && typeof fieldGender === "object" && "value" in fieldGender && (fieldGender as { value?: unknown }).value !== undefined) {
    raw = (fieldGender as { value?: unknown }).value;
  } else if (fieldGender !== undefined && fieldGender !== null) {
    raw = fieldGender;
  }
  return mainGender(raw) === "female" ? 0 : 1;
}

const CHANGSHENG_MAP = QIZHENG_CHANGSHENG as Record<string, string>;
const DIZHI_IDX_MAP = DIZHI_TO_IDX as Record<string, number>;
const SUOBO_MAP = SUOBO_DETAIL as Record<string, SuoboEntry>;

/** 锁泊：本禽长生位起「山」，顺数至用时（原版同式）。 */
export function suoboOf(mansion: YanqinMansion | null | undefined, timeBranchIdx: number): SuoboResult | null {
  if (!mansion) return null;
  const cs = CHANGSHENG_MAP[mansion.yao];
  if (cs == null) return null;
  const pos = (SUOBO_POSITIONS as string[])[mod(timeBranchIdx - DIZHI_IDX_MAP[cs], 12)];
  return { pos, ...SUOBO_MAP[pos] };
}
