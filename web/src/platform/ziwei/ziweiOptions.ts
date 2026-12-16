/**
 * 紫微斗数「传本/流派」计算选项 —— 单一校验与归一入口。
 *
 * 口径参照已逐字移植的原版引擎（`platform/zeri/ZiweiCalc.js` / `ziweiOptions.ts`），
 * 但**默认值取本仓现有盘面口径**，保证未拨动开关时零回归：
 *   - timeAlg: 0 = 真太阳时（原版默认，后端盘口径）；1 = 直接时间/钟表时间
 *   - lateZi: 'zi_zheng' = 0 点换日（现有引擎不因 23 点进位）
 *   - leapMonth: 'mid_split' = 闰月十六起归下月（现有口径）
 *   - yearBoundary: 'lunar_1_1' = 正月初一换年（现有口径）
 *   - tianmaBasis: 'month' = 月马（现有表同时出「年马」与「天马」）
 *   - chartType: 1 = 四化盘（纯显示层，不参与安星）
 *
 * 非法值一律 fail-closed（抛出 ZiWeiOptionError），不静默回退默认值。
 */

import { parseBaziLongitude } from "../baziOfflineCivilOriginal";

export type ZiWeiTimeAlg = 0 | 1;
export type ZiWeiLateZi = "zi_chu" | "zi_zheng" | "midnight_split" | "dual" | "quanshu_hai";
export type ZiWeiLeapMonth = "mid_split" | "next" | "prev";
export type ZiWeiYearBoundary = "lunar_1_1" | "lichun";
export type ZiWeiTianmaBasis = "month" | "year";
export type ZiWeiChartType = 0 | 1;

export interface ZiWeiEngineOptions {
  timeAlg: ZiWeiTimeAlg;
  lateZi: ZiWeiLateZi;
  leapMonth: ZiWeiLeapMonth;
  yearBoundary: ZiWeiYearBoundary;
  tianmaBasis: ZiWeiTianmaBasis;
  /** 纯显示层：1=四化盘（自化/日干四化徽标），0=三合盘（三方四正常显、隐藏自化）。 */
  chartType: ZiWeiChartType;
}

export const DEFAULT_ZIWEI_ENGINE_OPTIONS: Readonly<ZiWeiEngineOptions> = Object.freeze({
  timeAlg: 0,
  lateZi: "zi_zheng",
  leapMonth: "mid_split",
  yearBoundary: "lunar_1_1",
  tianmaBasis: "year",
  chartType: 1,
});

export class ZiWeiOptionError extends Error {
  readonly code = "ZIWEI_INVALID_OPTION";
  readonly key: string;
  readonly value: unknown;

  constructor(key: string, value: unknown, expected: string) {
    super(`紫微传本参数非法：${key}=${JSON.stringify(value)}（允许值：${expected}）`);
    this.name = "ZiWeiOptionError";
    this.key = key;
    this.value = value;
  }
}

/**
 * 是否具备可用的出生地经度（真太阳时的前置输入）。
 * 兼容数值、`118.45`、`118e27`（东经 118°27′）等原版写法。
 */
export function hasZiWeiLongitude(params: unknown): boolean {
  const source = (params && typeof params === "object" ? params : {}) as Record<string, unknown>;
  const raw = source.lon ?? source.gpsLon ?? source.longitude;
  return parseBaziLongitude(raw) !== null;
}

export type ZiWeiOptionKey = keyof ZiWeiEngineOptions;

export const ZIWEI_ENGINE_OPTION_KEYS: readonly ZiWeiOptionKey[] = [
  "timeAlg",
  "lateZi",
  "leapMonth",
  "yearBoundary",
  "tianmaBasis",
  "chartType",
];

/** 只影响安星/年界/时支、需要走本地 TS 引擎重排的键（chartType 纯显示，不在此列）。 */
const ZIWEI_CALCULATION_OPTION_KEYS: readonly ZiWeiOptionKey[] = [
  "timeAlg",
  "lateZi",
  "leapMonth",
  "yearBoundary",
  "tianmaBasis",
];

const TIME_ALG_VALUES: readonly ZiWeiTimeAlg[] = [0, 1];
const LATE_ZI_VALUES: readonly ZiWeiLateZi[] = ["zi_chu", "zi_zheng", "midnight_split", "dual", "quanshu_hai"];
const LEAP_MONTH_VALUES: readonly ZiWeiLeapMonth[] = ["mid_split", "next", "prev"];
const YEAR_BOUNDARY_VALUES: readonly ZiWeiYearBoundary[] = ["lunar_1_1", "lichun"];
const TIANMA_BASIS_VALUES: readonly ZiWeiTianmaBasis[] = ["month", "year"];
const CHART_TYPE_VALUES: readonly ZiWeiChartType[] = [0, 1];

/** 历史/原版别名 → 本引擎规范值。 */
const LATE_ZI_ALIASES: Record<string, ZiWeiLateZi> = {
  zi_chu: "zi_chu",
  zichu: "zi_chu",
  zi_zheng: "zi_zheng",
  zizheng: "zi_zheng",
  midnight_split: "midnight_split",
  dual: "dual",
  quanshu_hai: "quanshu_hai",
  // 原版 'global'＝沿用全局日界；本仓无全局日界，落回现有口径（0 点换日）。
  global: "zi_zheng",
};

const LEAP_MONTH_ALIASES: Record<string, ZiWeiLeapMonth> = {
  mid_split: "mid_split",
  next: "next",
  next_month: "next",
  prev: "prev",
  prev_month: "prev",
};

const YEAR_BOUNDARY_ALIASES: Record<string, ZiWeiYearBoundary> = {
  lunar_1_1: "lunar_1_1",
  lunar: "lunar_1_1",
  lichun: "lichun",
};

const TIANMA_BASIS_ALIASES: Record<string, ZiWeiTianmaBasis> = {
  month: "month",
  month_horse: "month",
  year: "year",
  year_horse: "year",
};

function pickRaw(source: Record<string, unknown>, key: string): unknown {
  const value = source[key];
  if (value === undefined || value === null || value === "") return undefined;
  return value;
}

function parseTimeAlg(value: unknown): ZiWeiTimeAlg {
  const n = typeof value === "number" ? value : Number(value);
  if (Number.isFinite(n) && (TIME_ALG_VALUES as readonly number[]).includes(n)) {
    return n as ZiWeiTimeAlg;
  }
  throw new ZiWeiOptionError("timeAlg", value, "0=真太阳时 / 1=直接时间");
}

function parseLateZi(value: unknown): ZiWeiLateZi {
  const key = String(value);
  const normalized = LATE_ZI_ALIASES[key];
  if (normalized) return normalized;
  throw new ZiWeiOptionError("lateZi", value, LATE_ZI_VALUES.join(" / "));
}

function parseLeapMonth(value: unknown): ZiWeiLeapMonth {
  const key = String(value);
  const normalized = LEAP_MONTH_ALIASES[key];
  if (normalized) return normalized;
  throw new ZiWeiOptionError("leapMonth", value, "mid_split / next(next_month) / prev(prev_month)");
}

function parseYearBoundary(value: unknown): ZiWeiYearBoundary {
  const key = String(value);
  const normalized = YEAR_BOUNDARY_ALIASES[key];
  if (normalized) return normalized;
  throw new ZiWeiOptionError("yearBoundary", value, YEAR_BOUNDARY_VALUES.join(" / "));
}

function parseTianmaBasis(value: unknown): ZiWeiTianmaBasis {
  const key = String(value);
  const normalized = TIANMA_BASIS_ALIASES[key];
  if (normalized) return normalized;
  throw new ZiWeiOptionError("tianmaBasis", value, TIANMA_BASIS_VALUES.join(" / "));
}

function parseChartType(value: unknown): ZiWeiChartType {
  const n = typeof value === "number" ? value : Number(value);
  if (Number.isFinite(n) && (CHART_TYPE_VALUES as readonly number[]).includes(n)) {
    return n as ZiWeiChartType;
  }
  throw new ZiWeiOptionError("chartType", value, "0=三合盘 / 1=四化盘");
}

/**
 * 从排盘入参读取并校验传本选项。
 *
 * 兼容两种落点（`params.options.<key>` 优先于 `params.<key>`）：
 *   - 平铺：`{ date, time, lateZi: 'dual' }`
 *   - 嵌套：`{ date, time, options: { lateZi: 'dual' } }`
 *
 * 缺省键 → 本仓现有口径默认值；非法值 → 抛 ZiWeiOptionError。
 */
export function readZiWeiEngineOptions(params: unknown): ZiWeiEngineOptions {
  const source = (params && typeof params === "object" ? params : {}) as Record<string, unknown>;
  const nested = source.options && typeof source.options === "object" && !Array.isArray(source.options)
    ? (source.options as Record<string, unknown>)
    : {};
  const raw = (key: string) => pickRaw(nested, key) ?? pickRaw(source, key);

  const options: ZiWeiEngineOptions = { ...DEFAULT_ZIWEI_ENGINE_OPTIONS };
  const timeAlg = raw("timeAlg");
  if (timeAlg !== undefined) options.timeAlg = parseTimeAlg(timeAlg);
  const lateZi = raw("lateZi");
  if (lateZi !== undefined) options.lateZi = parseLateZi(lateZi);
  const leapMonth = raw("leapMonth");
  if (leapMonth !== undefined) options.leapMonth = parseLeapMonth(leapMonth);
  const yearBoundary = raw("yearBoundary");
  if (yearBoundary !== undefined) options.yearBoundary = parseYearBoundary(yearBoundary);
  const tianmaBasis = raw("tianmaBasis");
  if (tianmaBasis !== undefined) options.tianmaBasis = parseTianmaBasis(tianmaBasis);
  const chartType = raw("chartType");
  if (chartType !== undefined) options.chartType = parseChartType(chartType);
  return options;
}

/** 是否任一「真安星」选项偏离本仓默认口径（需要本地 TS 引擎重排）。 */
export function ziweiNeedsLocalEngine(options: Partial<ZiWeiEngineOptions> | undefined): boolean {
  const o = { ...DEFAULT_ZIWEI_ENGINE_OPTIONS, ...(options || {}) };
  return (
    o.timeAlg !== DEFAULT_ZIWEI_ENGINE_OPTIONS.timeAlg ||
    o.lateZi !== DEFAULT_ZIWEI_ENGINE_OPTIONS.lateZi ||
    o.leapMonth !== DEFAULT_ZIWEI_ENGINE_OPTIONS.leapMonth ||
    o.yearBoundary !== DEFAULT_ZIWEI_ENGINE_OPTIONS.yearBoundary ||
    o.tianmaBasis !== DEFAULT_ZIWEI_ENGINE_OPTIONS.tianmaBasis
  );
}

/** 返回偏离默认口径的键（供 UI 如实标注「本地引擎已接管」）。 */
function ziweiActiveEngineKeys(options: Partial<ZiWeiEngineOptions> | undefined): ZiWeiOptionKey[] {
  const o = { ...DEFAULT_ZIWEI_ENGINE_OPTIONS, ...(options || {}) };
  return ZIWEI_CALCULATION_OPTION_KEYS.filter(
    (key) => o[key] !== DEFAULT_ZIWEI_ENGINE_OPTIONS[key],
  );
}
