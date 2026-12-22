import { object } from "../../utils/resultValue";
import { JINKOU_HEZHAN_FOCUS, JINKOU_HEZHAN_TIME } from "../../platform/jinkou/JinKouCalc.js";
import { parseCoordinateDegrees, type TimePlaceValue } from "../../components/time/TimePlaceControls";
import { dayBoundaryToAfter23NewDay, lateZiHourModeToBit } from "../../platform/yizhangjing/dayBoundary.js";
import { readGlobalSettings } from "../../shell/globalSettings";

export const JINKOU_BRANCHES = Array.from("子丑寅卯辰巳午未申酉戌亥");

export type JinKouDraft = {
  place: TimePlaceValue;
  difen: string;
  yuejiang: string;
  zhanshi: string;
  timeBasis: "direct" | "trueSolar";
  after23NewDay: boolean;
  lateZiHourUseNextDay: boolean;
};

export type JinKouSchools = {
  schoolYueJiang: string;
  schoolGuiTable: string;
  schoolGuiPan: string;
  panShi: string;
  soilChangSheng: string;
};

export type JinKouTopicSettings = {
  topicKey: string;
  askKey: string;
  timeScope: string;
  shiJianKind: string;
};

export const INFO_TABS = ["overview", "gods", "analysis", "aux", "topic", "ref"] as const;
export type JinKouInfoTab = (typeof INFO_TABS)[number];

export interface JinKouPillar {
  ganzi?: string;
}

export interface JinKouNongli {
  dayGanZi?: string;
  time?: string;
  yearGanZi?: string;
  monthGanZi?: string;
  yearJieqi?: string;
  year?: string;
  solarTime?: string;
  birth?: string;
  realSunTime?: string;
  jiedelta?: string;
  [key: string]: unknown;
}

export interface JinKouLiureng {
  nongli?: JinKouNongli;
  fourColumns?: Record<string, JinKouPillar | undefined>;
  xun?: Record<string, unknown>;
  season?: Record<string, unknown>;
  gods?: Record<string, unknown>;
  godsGan?: Record<string, unknown>;
  godsMonth?: Record<string, unknown>;
  godsZi?: Record<string, unknown>;
  godsYear?: { taisui1?: Record<string, unknown>; [key: string]: unknown };
  [key: string]: unknown;
}

export interface JinKouAstroChart {
  isDiurnal?: boolean;
  objects?: Array<{ id?: string; sign?: string; [key: string]: unknown }>;
  [key: string]: unknown;
}

export interface JinKouNativeLiurengResponse {
  result?: { liureng?: JinKouLiureng };
}

export interface JinKouNativeAstroResponse {
  result?: { chart?: JinKouAstroChart | null };
}

export interface JinKouRow {
  label?: string;
  ganZhi?: string;
  gan?: string;
  content?: string;
  branch?: string;
  shenjiang?: string;
  element?: string;
  elem?: string;
  power?: string;
  nayin?: string;
  sign?: string;
  isYong?: boolean;
  [key: string]: unknown;
}

export interface JinKouBranchRelation {
  a: string;
  b: string;
  aLabel?: string;
  bLabel?: string;
  type?: string;
  desc?: string;
}

export interface JinKouDongItem {
  type?: string;
  kong?: boolean;
  from?: string;
  to?: string;
  text?: string;
}

export interface JinKouWangScoreRow extends Record<string, unknown> {
  wei?: string;
  level?: string;
  score?: number | string;
}

export interface JinKouYinPan {
  self?: string;
  selfElem?: string;
  wangScore?: JinKouWangScoreRow[];
  liuqin?: Array<{ wei?: string; qin?: string }>;
  liushen?: Array<{ wei?: string; name?: string }>;
  scoreNote?: string;
}

export interface JinKouData {
  rows?: JinKouRow[];
  diFen?: string;
  yuejiang?: string;
  timeZi?: string;
  isDay?: boolean;
  dayBasis?: string;
  dayBasisText?: string;
  daySourceNote?: string;
  schools?: { soilChangSheng?: string; [key: string]: unknown };
  topInfo?: {
    diFen?: string;
    yuejiang?: string;
    zhanshi?: string;
    xunKong?: string;
    siDaKong?: string;
  };
  yongYao?: { label?: string; sign?: string; reason?: string };
  jishi?: { hit?: boolean; text?: string };
  yinPan?: JinKouYinPan | null;
  xingNian?: {
    ganZhi?: string;
    zhi?: string;
    age?: number | string;
    gender?: string;
    birthGanZi?: string;
    xunHead?: string;
    startGanZi?: string;
    ge?: string;
    note?: string;
  } | null;
  plates?: Array<{ di?: string; tian?: string; jiang?: string; shen?: string; gui?: string }>;
  xiangyi?: {
    guishen?: { name?: string; renwu?: string; desc?: string } | null;
    yuejiang?: { name?: string; desc?: string } | null;
  };
  shenshaDocRows?: Array<{
    label?: string;
    position?: string;
    items?: Array<{ name?: string; desc?: string }>;
  }>;
  fangWeiShensha?: Array<{ name?: string; gua?: string; fang?: string; text?: string }>;
  phaseTable?: Record<string, unknown>;
  dong?: { wu?: JinKouDongItem[]; san?: JinKouDongItem[] };
  branchRelations?: JinKouBranchRelation[];
  geju?: Array<{ name?: string; text?: string }>;
  yongStrength?: { text?: string } | null;
  yingQi?: { text?: string; methods?: Array<{ fa?: string; when?: string; text?: string }> } | null;
  relations?: Array<{ from?: string; rel?: string; to?: string; text?: string }>;
  bihe?: Array<{ name?: string; text?: string }>;
  nianYueRi?: Array<{ name?: string; zhi?: string; hit?: boolean; text?: string }>;
  taixuan?: Array<{ label?: string; tokens?: unknown; num?: number | string }>;
  hezhan?: { askLabel?: string; usePosition?: string; timeLabel?: string; chain?: unknown[] } | null;
  neiwai?: { rows?: Array<{ side?: string; label?: string; yong?: boolean; content?: string }> } | null;
  sixiangShu?: Array<Record<string, unknown> & { label?: string; ganzhi?: string }>;
  sixiangWuxing?: {
    mainElem?: string;
    tianqiText?: string;
    rows?: Array<Record<string, unknown> & { label?: string; elem?: string; kong?: boolean }>;
  } | null;
  categoryRules?: Array<{ key?: string; name?: string; yongHint?: string; texts?: unknown[] }>;
  topic?: {
    title?: string;
    note?: string;
    ready?: boolean;
    needText?: string;
    result?: string;
    rows?: Array<Record<string, unknown>>;
  } | null;
  topicJue?: {
    kind?: string;
    items?: Array<{ wei?: string; zhi?: string; xiang?: string }>;
    notes?: unknown[];
  } | null;
  shiJian?: {
    title?: string;
    addAt?: string;
    diFen?: string;
    jiangZi?: string;
    jiangName?: string;
    note?: string;
  } | null;
  erDun?: {
    yuan?: string;
    gan?: string;
    thirdGan?: string;
    se?: string;
    xiang?: string;
    note?: string;
  } | null;
  cike?: Array<{
    method?: string;
    note?: string;
    guiName?: string;
    altTimeZi?: unknown;
    altDayGan?: unknown;
    altDiFen?: string;
    jiangZi?: string;
  }>;
  yiXing?: { note?: string; prevDayGan?: string; nextDayGan?: string } | null;
  [key: string]: unknown;
}

export type JinKouContextState = {
  key: string;
  status: "loading" | "error" | "ready";
  liureng?: JinKouLiureng;
  astroChart?: JinKouAstroChart | null;
  isDiurnal?: boolean | null;
  error?: string;
};

export type JinKouBirthContext = {
  sourceKey: string;
  birthKey: string;
  status: "loading" | "ready" | "error";
  yearGanZi?: string;
  error?: string;
};

export const SCHOOL_CHOICES: { key: keyof JinKouSchools; label: string; choices: [string, string][] }[] = [
  { key: "schoolYueJiang", label: "月将换将", choices: [["zhongqi", "中气换将"], ["jiaojie", "交节即换"]] },
  { key: "schoolGuiTable", label: "贵人昼夜表", choices: [["shiwu", "实务派"], ["liuren", "六壬古法"], ["gejue", "贵人歌（前支为昼）"]] },
  { key: "schoolGuiPan", label: "起贵神盘", choices: [["di", "地盘法"], ["tian", "天盘法"]] },
  { key: "panShi", label: "盘式", choices: [["yang", "传统阳盘"], ["yin", "阴盘·旺衰"]] },
  { key: "soilChangSheng", label: "土长生", choices: [["shen", "水土同宫·申"], ["yin", "火土同宫·寅"]] },
];

export const DEFAULT_SCHOOLS: JinKouSchools = {
  schoolYueJiang: "zhongqi",
  schoolGuiTable: "shiwu",
  schoolGuiPan: "di",
  panShi: "yang",
  soilChangSheng: "shen",
};

const SCHOOL_SETTINGS_KEY = "horosa.jinkou.settings.v1";

export const TOPIC_OPTIONS = [
  { value: "", label: "不用" },
  { value: "yunyu", label: "测孕育" },
  { value: "xuntiangang", label: "寻天罡 · 失物" },
  { value: "jiazhai", label: "测家宅" },
  { value: "guijian", label: "测贵贱" },
  { value: "banzhi", label: "测瘢痣" },
  { value: "dajing", label: "测打井" },
  { value: "fujiashi", label: "复加时 · 十二方位" },
];

export const DI_FEN_SOURCES = ["zhi", "number", "stroke", "color", "shengxiao", "book"];

export function jinkouDraft(chartParams: unknown, result: Record<string, unknown>): JinKouDraft {
  const params = object(chartParams);
  const options = object(params.options);
  const global = readGlobalSettings();
  const branch = (value: unknown, fallback: string) =>
    value === "auto" || (typeof value === "string" && JINKOU_BRANCHES.includes(value)) ? String(value) : fallback;
  const bit = (value: unknown, fallback: boolean) =>
    value === true || value === 1 || value === "1" ? true : value === false || value === 0 || value === "0" ? false : fallback;
  return {
    place: {
      date: String(params.date || ""),
      time: String(params.time || ""),
      zone: String(params.zone || ""),
      latitude: parseCoordinateDegrees(params.latitude ?? params.lat, "latitude"),
      longitude: parseCoordinateDegrees(params.longitude ?? params.lon, "longitude"),
      cityName: String(params.cityName || params.place || ""),
    },
    difen: branch(options.difen, branch(result.difen, "auto")),
    yuejiang: branch(options.yuejiang, "auto"),
    zhanshi: branch(options.zhanshi, "auto"),
    timeBasis: options.timeBasis === "trueSolar" ? "trueSolar" : "direct",
    after23NewDay: bit(options.after23NewDay, dayBoundaryToAfter23NewDay(global.dayBoundary) === 1),
    lateZiHourUseNextDay: bit(options.lateZiHourUseNextDay, lateZiHourModeToBit(global.lateZiHourMode) === 1),
  };
}

export function schoolsFrom(params: unknown): JinKouSchools {
  const options = object(object(params).options);
  let saved: Record<string, unknown> = {};
  try {
    saved = object(JSON.parse(localStorage.getItem(SCHOOL_SETTINGS_KEY) || "{}"));
  } catch {
    /* storage can be unavailable */
  }
  const next = { ...DEFAULT_SCHOOLS };
  for (const { key, choices } of SCHOOL_CHOICES) {
    const value = options[key] ?? saved[key];
    if (typeof value === "string" && choices.some(([choice]) => choice === value)) next[key] = value;
  }
  return next;
}

export function saveSchools(schools: JinKouSchools): void {
  try {
    const prior = object(JSON.parse(localStorage.getItem(SCHOOL_SETTINGS_KEY) || "{}"));
    localStorage.setItem(SCHOOL_SETTINGS_KEY, JSON.stringify({ ...prior, ...schools }));
  } catch {
    /* the selected settings still apply in this session */
  }
}

export function schoolDefaults(schools: JinKouSchools): boolean {
  return SCHOOL_CHOICES.every(({ key }) => schools[key] === DEFAULT_SCHOOLS[key]);
}

export function topicSettingsFrom(params: unknown): JinKouTopicSettings {
  const options = object(object(params).options);
  return {
    topicKey: TOPIC_OPTIONS.some((option) => option.value === options.topicKey) ? String(options.topicKey) : "",
    askKey: typeof options.askKey === "string" && Object.hasOwn(JINKOU_HEZHAN_FOCUS, options.askKey) ? options.askKey : "",
    timeScope: typeof options.timeScope === "string" && Object.hasOwn(JINKOU_HEZHAN_TIME, options.timeScope) ? options.timeScope : "default",
    shiJianKind: ["year", "month", "day"].includes(String(options.shiJianKind)) ? String(options.shiJianKind) : "",
  };
}

export function infoTabFrom(params: unknown): JinKouInfoTab {
  const tab = object(object(params).options).jinkouInfoTab;
  return typeof tab === "string" && INFO_TABS.includes(tab as JinKouInfoTab) ? (tab as JinKouInfoTab) : "overview";
}
