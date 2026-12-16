import type { CSSProperties } from "react";
import type { Chart } from "../../types";
import type { JianChuChart, JianChuMark } from "../../platform/calendar/jianChu";
import type { QimenCellOverlayData, QimenOverlayPan } from "../../platform/qimen/qimenOverlays";
import { dayBoundaryToAfter23NewDay, lateZiHourModeToBit } from "../../platform/yizhangjing/dayBoundary.js";
import { readGlobalSettings } from "../../shell/globalSettings";
import { suzhanCoordinate } from "../../platform/suzhan/adapters";

export interface SanshiSourceChart {
  kind?: string;
  params?: {
    date?: string;
    time?: string;
    zone?: string;
    lat?: number | string;
    lon?: number | string;
    latitude?: number | string;
    longitude?: number | string;
    cityName?: string;
    place?: string;
    gender?: string;
    question?: string;
    options?: Record<string, unknown>;
    [key: string]: unknown;
  };
  result?: Record<string, unknown>;
  [key: string]: unknown;
}

export type SanshiChartInput = Chart | SanshiSourceChart | Record<string, unknown> | null | undefined;

export interface SanshiSection {
  name: string;
  body: string;
}

export interface SanshiNongliView {
  leap?: boolean;
  month?: string;
  day?: string;
  [key: string]: unknown;
}

export interface SanshiLiurengView {
  fourColumns?: {
    year?: string;
    month?: string;
    day?: string;
    time?: string;
    [key: string]: unknown;
  };
  nianMing?: string;
  sanChuan?: SanshiSanChuanView;
  [key: string]: unknown;
}

export interface SanshiDunjiaCell extends QimenCellOverlayData {
  palaceNum: number;
  palaceName?: string;
  tianGan?: string;
  diGan?: string;
  god?: string;
  tianXing?: string;
  door?: string;
  anGan?: string;
  anZhi?: string;
  [key: string]: unknown;
}

export interface SanshiDunjiaView extends QimenOverlayPan {
  yiMa?: { yimaZhi?: string; [key: string]: unknown };
  cells?: SanshiDunjiaCell[];
  realSunTime?: string;
  yinYangDun?: string;
  juShu?: number | string;
  juText?: string;
  jianChu?: Pick<JianChuChart, "day" | "hour"> & {
    byZhi?: Record<string, JianChuMark>;
    [key: string]: unknown;
  };
  shenSha?: {
    allItems?: Array<{ name: string; value?: unknown }>;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface SanshiLrLayoutView {
  yue?: string;
  downZi?: string[];
  upZi?: string[];
  houseTianJiang?: string[];
  [key: string]: unknown;
}

export interface SanshiKeDataView {
  raw?: Array<[string, string?, string?] | string[]>;
  [key: string]: unknown;
}

export interface SanshiSanChuanView {
  name?: string;
  cuang?: Array<string | { zhi?: string; branch?: string; name?: string; label?: string }>;
  tianJiang?: string[];
  chu?: unknown;
  first?: unknown;
  zhong?: unknown;
  second?: unknown;
  mo?: unknown;
  third?: unknown;
  [key: string]: unknown;
}

export interface SanshiOuterDataView {
  housesByBranch?: Record<string, string[]>;
  starsByBranch?: Record<string, string[]>;
  starsByBranchFull?: Record<string, string[]>;
  [key: string]: unknown;
}

export interface SanshiOuterRingSlot {
  branch: string;
  side: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface SanshiWeakSolidItem {
  solid?: boolean;
  weak?: boolean;
  solidPillars?: string[];
  weakPillars?: string[];
}

export interface SanshiRingPos {
  kind: string;
  left: string;
  top: string;
}

export interface SanshiQimenPos {
  left: string;
  top: string;
}

export type SanshiWeakSolidPosMap = Record<string, CSSProperties>;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function asSanshiSourceChart(chart: unknown): SanshiSourceChart | undefined {
  return isRecord(chart) ? (chart as SanshiSourceChart) : undefined;
}

export function decimalCoordinate(value: string | number | undefined, latitude: boolean): number | undefined {
  if (value === undefined) return undefined;
  try {
    return suzhanCoordinate(value, latitude);
  } catch {
    return undefined;
  }
}

export function splitSanshiSections(snapshot: string): SanshiSection[] {
  const out: SanshiSection[] = [];
  let current: SanshiSection | null = null;
  for (const raw of String(snapshot || "").split("\n")) {
    const matched = /^【(.+)】$/.exec(raw.trim());
    if (matched) {
      current = { name: matched[1], body: "" };
      out.push(current);
      continue;
    }
    if (current) current.body += `${current.body ? "\n" : ""}${raw}`;
  }
  return out.map((item) => ({ name: item.name, body: item.body.replace(/\s+$/, "") }));
}

export const SANSHI_PROMOTED_SECTIONS = [
  { key: "yongshen", title: "用神", sectionName: "奇门用神分论", source: "遁甲快照「用神分论」段（三式合一挑段重发）" },
  { key: "huajie", title: "化解", sectionName: "奇门化解方案", source: "遁甲快照「化解方案」段（三式合一挑段重发）" },
  { key: "sihua", title: "紫微四化", sectionName: "紫微四化", source: "SanShiZiWeiSihua 段（生年/大运/流年四化）" },
] as const;

export type SanshiPromotedKey = (typeof SANSHI_PROMOTED_SECTIONS)[number]["key"];

export const SANSHI_DEEP_TABS = [
  { key: "overview", label: "概览", sections: ["概览"] },
  { key: "taiyi-overview", label: "太乙·概览", sections: ["太乙"] },
  { key: "taiyi-palaces", label: "太乙·十六宫", sections: ["太乙十六宫"] },
  { key: "taiyi-bamen", label: "太乙·八门", sections: ["太乙八门与宿曜"] },
  { key: "taiyi-judge", label: "太乙·断法", sections: ["太乙断法", "太乙七大兵法", "太乙博弈", "太乙命法", "太乙命宫行限"] },
  { key: "taiyi-life", label: "太乙·命法", sections: ["太乙命法", "太乙命宫行限"] },
  { key: "liureng-dage", label: "六壬·大格", sections: ["六壬大格"] },
  { key: "liureng-xiaoju", label: "六壬·小局", sections: ["六壬小局"] },
  { key: "liureng-bifa", label: "六壬·毕法", sections: ["毕法（已命中）"] },
  { key: "liureng-reference", label: "六壬·参考", sections: ["六壬参考"] },
  { key: "liureng-overview", label: "六壬·概览", sections: ["大六壬", "六壬概览", "十二盘式", "常用神煞", "年月神煞", "三传旺衰"] },
  { key: "liureng-qizheng", label: "六壬·七政", sections: ["七政"] },
  { key: "qimen-palaces", label: "遁甲·八宫", sections: ["八宫详解", "神煞", "正北坎宫", "东北艮宫", "正东震宫", "东南巽宫", "正南离宫", "西南坤宫", "正西兑宫", "西北乾宫"] },
  { key: "qimen-yongshen", label: "遁甲·用神", sections: ["奇门用神分论"] },
  { key: "qimen-huajie", label: "遁甲·化解", sections: ["奇门化解方案", "奇门六害总览", "奇门八门化气大阵"] },
  { key: "ziwei-sihua", label: "紫微四化", sections: ["紫微四化"] },
  { key: "all", label: "合参全段", sections: [] },
] as const;

export type SanshiDeepTabKey = (typeof SANSHI_DEEP_TABS)[number]["key"];

export const SANSHI_TAB_GROUPS = [
  { value: "overview", label: "概览", tabs: ["overview"] },
  { value: "taiyi", label: "太乙", tabs: ["taiyi-overview", "taiyi-palaces", "taiyi-bamen", "taiyi-judge"] },
  { value: "liureng", label: "六壬", tabs: ["liureng-dage", "liureng-xiaoju", "liureng-bifa", "liureng-reference", "liureng-overview", "liureng-qizheng"] },
  { value: "qimen", label: "遁甲", tabs: ["qimen-palaces", "qimen-yongshen", "qimen-huajie"] },
  { value: "ziwei", label: "紫微四化", tabs: ["ziwei-sihua"] },
] as const;

export type SanshiTabGroup = (typeof SANSHI_TAB_GROUPS)[number]["value"];

export const SANSHI_PALACES = ["乾", "坎", "艮", "震", "巽", "离", "坤", "兑"] as const;
export type SanshiPalace = (typeof SANSHI_PALACES)[number];

export function initialSanshiTab(chart: unknown): SanshiDeepTabKey {
  const saved = asSanshiSourceChart(chart)?.params?.options?.sanshiInfoTab;
  if (typeof saved === "string" && SANSHI_TAB_GROUPS.some((group) => group.tabs.some((tab) => tab === saved))) {
    return saved as SanshiDeepTabKey;
  }
  return "overview";
}

export function initialSanshiPalace(chart: unknown): SanshiPalace {
  const saved = asSanshiSourceChart(chart)?.params?.options?.sanshiPalace;
  if (typeof saved === "string" && SANSHI_PALACES.some((item) => item === saved)) {
    return saved as SanshiPalace;
  }
  return "乾";
}

export function palaceSection(sections: SanshiSection[], palace: SanshiPalace): SanshiSection | null {
  const body = sections.find((section) => section.name === "八宫详解")?.body || "";
  const lines = body.split("\n");
  const start = lines.findIndex((line) => line.trim() === `${palace}宫：`);
  if (start < 0) return null;
  const end = lines.findIndex((line, index) => index > start && SANSHI_PALACES.some((item) => line.trim() === `${item}宫：`));
  return { name: `${palace}宫`, body: lines.slice(start + 1, end < 0 ? undefined : end).join("\n").trim() };
}

export function pickSanshiPromotedSections(sections: SanshiSection[]): Record<SanshiPromotedKey, SanshiSection | null> {
  const out = {} as Record<SanshiPromotedKey, SanshiSection | null>;
  for (const item of SANSHI_PROMOTED_SECTIONS) {
    out[item.key] = sections.find((section) => section.name === item.sectionName) ?? null;
  }
  return out;
}

function savedBoundaryBit(value: unknown): 0 | 1 | null {
  if (value === 0 || value === "0" || value === false) return 0;
  if (value === 1 || value === "1" || value === true) return 1;
  return null;
}

export function initialSanshiOptions(chart: unknown) {
  const source = asSanshiSourceChart(chart);
  const saved = source?.params?.options ?? {};
  const day = savedBoundaryBit(saved.after23NewDay);
  const hour = savedBoundaryBit(saved.lateZiHourUseNextDay);
  const global = readGlobalSettings();
  const rawGuireng = saved.guireng === null || saved.guireng === "" ? NaN : Number(saved.guireng);
  const rawSex = saved.sex ?? source?.params?.gender;
  const sex = rawSex === 0 || rawSex === "0" || rawSex === "female" || rawSex === "女" ? 0 : 1;
  const selectedNumber = (value: unknown, choices: readonly number[], fallback: number): number =>
    choices.find((choice) => String(choice) === String(value)) ?? fallback;
  const selectedString = (value: unknown, choices: readonly string[], fallback: string): string =>
    choices.find((choice) => String(choice) === String(value)) ?? fallback;
  const overrides = {
    day: saved.sanshiDayFollowsGlobal === true ? false : day !== null,
    hour: saved.sanshiLateZiFollowsGlobal === true ? false : hour !== null,
  };
  return {
    values: {
      guireng: Number.isInteger(rawGuireng) && rawGuireng >= 0 && rawGuireng <= 4 ? rawGuireng : 2,
      sex,
      taiyiStyle: selectedNumber(saved.taiyiStyle, [0, 1, 2, 3, 4], 3),
      taiyiAccum: selectedNumber(saved.taiyiAccum, [0, 1, 2, 3], 0),
      paiPanType: selectedNumber(saved.paiPanType, [0, 1, 2, 3, 4, 6], 3),
      school: selectedString(saved.school, ["转盘", "飞盘", "混合"], "转盘"),
      qijuMethod: selectedString(saved.qijuMethod, ["zhirun", "chaibu", "maoshan", "wurun", "shuzi", "yinpan_time"], "zhirun"),
      shuziReportNumber: String(saved.shuziReportNumber ?? ""),
      yueJiangMethod: selectedString(saved.yueJiangMethod, ["zhongqi", "jieqi", "richan"], "zhongqi"),
      fenZhouYe: selectedString(saved.fenZhouYe, ["chenhun", "maoyou", "yinshen"], "chenhun"),
      timeAlg: Number(saved.timeAlg) === 1 ? 1 : 0,
      taiyiTimeBasis: saved.taiyiTimeBasis === "trueSolar" ? ("trueSolar" as const) : ("direct" as const),
      chartCategory: saved.chartCategory === "ming" ? ("ming" as const) : ("shi" as const),
      faRelatedPeople: String(saved.faRelatedPeople || ""),
      after23NewDay: day ?? dayBoundaryToAfter23NewDay(global.dayBoundary),
      lateZiHourUseNextDay: hour ?? lateZiHourModeToBit(global.lateZiHourMode),
      sanshiDayFollowsGlobal: !overrides.day,
      sanshiLateZiFollowsGlobal: !overrides.hour,
    },
    overrides,
  };
}
