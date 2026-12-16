import type { Chart } from "../../types";
import type { TimePlaceValue } from "../../components/time/TimePlaceControls";
import { DEFAULT_TAIYI_SCHOOL, TAIYI_SCHOOL_OPTIONS } from "../../platform/taiyi/compute";

export const SCHOOL_AXES: Array<{ key: string; label: string }> = [
  { key: "jishen", label: "计神方向" },
  { key: "wenchang", label: "文昌重留" },
  { key: "keJianChen", label: "客算间辰" },
  { key: "sanji", label: "三基起宫" },
  { key: "youshen", label: "游神方向" },
];

export const TAIYI_TABS = [
  { key: "overview", label: "概览" },
  { key: "palaces", label: "十六宫" },
  { key: "spirits", label: "神煞" },
  { key: "doors", label: "八门" },
  { key: "rulings", label: "断法" },
  { key: "life", label: "命法" },
] as const;

export type TaiyiTabKey = (typeof TAIYI_TABS)[number]["key"];
export const DOOR_LIST_FIELDS = ["八门分布", "八宫旺衰"] as const;
export const DOOR_FIELDS: readonly string[] = ["八门值事", ...DOOR_LIST_FIELDS];
export const LIFE_HEXAGRAM_FIELDS: readonly string[] = ["出身卦", "年卦", "月卦", "日卦", "时卦", "分卦"];

export interface TaiyiSearchContext {
  timePlace: TimePlaceValue;
  options: Record<string, unknown>;
}

export interface TaiyiSectionRow {
  label?: unknown;
  value?: unknown;
  sourceKey?: unknown;
}

export interface TaiyiSection {
  title?: unknown;
  rows?: TaiyiSectionRow[];
}

export interface TaiyiPalaceRow {
  palace: string;
  items?: string[];
  [key: string]: unknown;
}

export interface TaiyiBranchRow {
  branch: string;
  items?: string[];
  [key: string]: unknown;
}

export interface TaiyiGejuItem {
  name?: string;
  text?: string;
  from?: string;
  to?: string;
  kind?: string;
  [key: string]: unknown;
}

export interface TaiyiShuliInfo {
  home?: unknown;
  away?: unknown;
  set?: unknown;
  yinYang?: unknown;
  [key: string]: unknown;
}

export interface TaiyiVictoryInfo {
  side?: unknown;
  verdict?: unknown;
  reasons?: unknown[];
  [key: string]: unknown;
}

export interface TaiyiShiJingItem {
  name?: unknown;
  at?: unknown;
  role?: unknown;
  [key: string]: unknown;
}

export interface TaiyiHeShenInfo {
  hegod?: unknown;
  he?: unknown;
  [key: string]: unknown;
}

export interface TaiyiShenSuanItem {
  value?: unknown;
  tags?: unknown;
  [key: string]: unknown;
}

export interface TaiyiDoorInfo {
  door?: unknown;
  jixiong?: unknown;
  [key: string]: unknown;
}

export interface TaiyiOptionItem {
  value: string | number;
  label: string;
}

export interface TaiyiPanData {
  kook?: { text?: string; yinYang?: string; num?: number | string; year?: string; [key: string]: unknown };
  palace16?: TaiyiPalaceRow[];
  palaces?: TaiyiPalaceRow[];
  branch12?: TaiyiBranchRow[];
  sections?: TaiyiSection[];
  raw?: Record<string, unknown>;
  ganzhi?: { year?: string; month?: string; day?: string; time?: string; [key: string]: unknown };
  options?: {
    styleLabel?: string;
    accumLabel?: string;
    methodLabel?: string;
    methodSource?: string;
    sexLabel?: string;
    [key: string]: unknown;
  };
  taiyiNum?: unknown;
  taiyiPalace?: string;
  skyeyes?: string;
  sf?: string;
  se?: string;
  jigod?: string;
  hegod?: string;
  taishui?: string;
  flybird?: string;
  homeCal?: unknown;
  awayCal?: unknown;
  setCal?: unknown;
  homeGeneral?: unknown;
  homeGeneralPalace?: string;
  awayGeneral?: unknown;
  awayGeneralPalace?: string;
  setGeneral?: unknown;
  setGeneralPalace?: string;
  homeVGen?: unknown;
  homeVGenPalace?: string;
  awayVGen?: unknown;
  awayVGenPalace?: string;
  setVGen?: unknown;
  setVGenPalace?: string;
  wufuNum?: unknown;
  wufuPalace?: string;
  bigyoNum?: unknown;
  smyoNum?: unknown;
  kingbase?: unknown;
  officerbase?: unknown;
  pplbase?: unknown;
  fgd?: unknown;
  skyyi?: unknown;
  earthyi?: unknown;
  zhifu?: unknown;
  flyfu?: unknown;
  kingfu?: unknown;
  taijun?: unknown;
  threewindNum?: unknown;
  fivewindNum?: unknown;
  eightwindNum?: unknown;
  clockTime?: string;
  realSunTime?: string;
  calculationTime?: string;
  lunarText?: string;
  jiedelta?: string;
  reignYear?: string;
  calendarEra?: string;
  jiyuan?: string;
  jiyuanByYear?: string;
  accNum?: unknown;
  zhao?: string;
  sex?: unknown;
  dateStr?: string;
  timeStr?: string;
  _schoolNote?: string;
  [key: string]: unknown;
}

export interface TaiyiDerivedSuccess {
  sanyuan: unknown;
  taisuiAlias: unknown;
  shenSuan: unknown;
  fenye: unknown;
  door: TaiyiDoorInfo | null | undefined;
  ehui: unknown;
  limitYun: unknown;
  shiJing: TaiyiShiJingItem[] | null | undefined;
  wuziyuan: unknown;
  heShen: TaiyiHeShenInfo | null | undefined;
  shuli: TaiyiShuliInfo | null | undefined;
  geju: TaiyiGejuItem[];
  nayin: unknown;
  victory: TaiyiVictoryInfo | null | undefined;
  snapshot: string[];
}

export type TaiyiDerivedState = TaiyiDerivedSuccess | { error: string } | null;

export interface TaiyiSourceChart {
  kind?: string;
  name?: string;
  recordType?: string;
  params?: Record<string, unknown>;
  result?: unknown;
  settings?: Record<string, unknown>;
  [key: string]: unknown;
}

export type TaiyiChartInput = Chart | TaiyiSourceChart | Record<string, unknown> | null | undefined;

export const EMPTY_PARAMS: Record<string, unknown> = {};

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function asTaiyiSourceChart(chart: unknown): TaiyiSourceChart | undefined {
  return isRecord(chart) ? (chart as TaiyiSourceChart) : undefined;
}

export function asTaiyiPan(value: unknown): TaiyiPanData | null {
  return isRecord(value) ? (value as TaiyiPanData) : null;
}

export function displayText(value: unknown): string {
  if (value === null || value === undefined || value === "") return "暂无数据";
  if (Array.isArray(value)) {
    return value.length ? value.map((item) => displayText(item)).join("、") : "暂无数据";
  }
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export function windText(pan: TaiyiPanData | null | undefined, prefix: string): string {
  const palace = displayText(pan?.[`${prefix}Palace`]);
  const num = displayText(pan?.[`${prefix}Num`]);
  if (palace === "暂无数据" && num === "暂无数据") return "暂无数据";
  if (palace === "暂无数据") return `暂无数据(${num})`;
  return num === "暂无数据" ? palace : `${palace}(${num})`;
}

export function panSectionValue(pan: TaiyiPanData | null | undefined, keys: string[]): unknown {
  const sections = Array.isArray(pan?.sections) ? pan.sections : [];
  for (const section of sections) {
    const rows = Array.isArray(section?.rows) ? section.rows : [];
    for (const row of rows) {
      const key = row?.sourceKey ?? row?.label;
      if (key !== undefined && keys.includes(String(key))) return row?.value;
    }
  }
  return undefined;
}

export function panSectionRows(pan: TaiyiPanData | null | undefined, title: string): TaiyiSectionRow[] {
  const sections = Array.isArray(pan?.sections) ? pan.sections : [];
  const rows = sections.find((section) => String(section?.title ?? "") === title)?.rows;
  return Array.isArray(rows) ? rows : [];
}

export function fenyeText(fenye: unknown): string | null {
  if (!isRecord(fenye)) return null;
  const one = (item: unknown) =>
    isRecord(item)
      ? `${displayText(item.gong)}${displayText(item.gua)}·${displayText(item.zhou)}（${displayText(item.men)}·${displayText(item.qi)}）·${displayText(item.omen)}`
      : "暂无数据";
  const parts: string[] = [];
  if (fenye.taiyi) parts.push(`太乙临${one(fenye.taiyi)}`);
  if (fenye.shiji) parts.push(`始击临${one(fenye.shiji)}`);
  return parts.length ? parts.join("；") : null;
}

export function limitYunText(limitYun: unknown): string | null {
  if (!isRecord(limitYun)) return null;
  const daxian = isRecord(limitYun.daxian) ? limitYun.daxian : {};
  const xiaoxian = isRecord(limitYun.xiaoxian) ? limitYun.xiaoxian : {};
  const erxian = isRecord(limitYun.erxian) ? limitYun.erxian : {};
  return `大限太乙临${displayText(daxian.at)}（${displayText(daxian.span)}）·小限文昌临${displayText(xiaoxian.at)}（${displayText(xiaoxian.span)}）·二限大游${displayText(erxian.dayou)}/小游${displayText(erxian.xiaoyou)}`;
}

export function nayinText(nayin: unknown): string | null {
  if (!isRecord(nayin)) return null;
  return `${displayText(nayin.pillar)}柱 ${displayText(nayin.ganzhi)}·${displayText(nayin.nayin)}（${displayText(nayin.element)}）`;
}

export function taiyiSex(value: unknown): number {
  if (value === 0 || value === "0" || value === "女" || String(value).toLowerCase() === "female") return 0;
  if (value === -1 || value === "-1" || value === "未知" || value === "unknown") return -1;
  return 1;
}

export function boundaryBit(value: unknown): number | undefined {
  if (value === 1 || value === "1" || value === true) return 1;
  if (value === 0 || value === "0" || value === false) return 0;
  return undefined;
}

export function savedSchool(value: unknown): Record<string, string> {
  const result: Record<string, string> = { ...DEFAULT_TAIYI_SCHOOL };
  if (!isRecord(value)) return result;
  for (const { key } of SCHOOL_AXES) {
    const choices = (TAIYI_SCHOOL_OPTIONS as Record<string, Array<{ value: string }>>)[key] || [];
    const candidate = value[key];
    if (typeof candidate === "string" && choices.some((choice) => choice.value === candidate)) {
      result[key] = candidate;
    }
  }
  return result;
}
