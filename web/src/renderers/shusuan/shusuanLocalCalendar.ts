/**
 * 数算专用历法适配层（只读复用，不另写历法）。
 *
 * 真值来源：`src/platform/offline/offlineBazi.ts` 的 `computeBazi` —— 星阙桌面端
 * `utils/baziLunarLocal.js` 的前端引擎逐字移植，已由
 * `tests/bazi-local-derived-desktop-parity.test.ts` 等金标锁定（lunar-javascript 历法）。
 *
 * 本文件只做三件事：
 *  1. 从 chart.params 的 date/time/zone(+经纬度/日界选项) 调用上述引擎；
 *  2. 校验引擎返回的四柱确为「一位天干 + 一位地支」；
 *  3. 取原版农历月/日/闰月（按原版 23 点日界口径的 ziwei* 字段优先）。
 *
 * 任何参数不足或引擎异常都返回空四柱/空农历，由调用方显示「未取数」，
 * 绝不回退到示例四柱或近似历法。
 */
import { computeBazi } from "../../platform/offline/offlineBazi";

export type ShuSuanPillarKey = "year" | "month" | "day" | "hour";
export type ShuSuanFourPillars = Record<ShuSuanPillarKey, string>;

export interface ShuSuanLunarDate {
  month: number;
  day: number;
  leap: boolean;
}

export interface ShuSuanLocalCalendar {
  /** 四柱；不完整时对应项为空字符串。 */
  pillars: ShuSuanFourPillars;
  /** 农历月/日/闰月；引擎未返回合法值时 null。 */
  lunar: ShuSuanLunarDate | null;
  /** 四柱是否齐全（年/月/日/时四项均通过干支校验）。 */
  complete: boolean;
  /** 调用方未提供时区，引擎按原版默认 +08:00 换算（供 UI 如实披露）。 */
  zoneDefaulted: boolean;
  /** 为空表示成功；否则为失败原因（供 UI 如实提示）。 */
  error: string;
}

const STEMS = "甲乙丙丁戊己庚辛壬癸";
const BRANCHES = "子丑寅卯辰巳午未申酉戌亥";

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** 校验六十甲子：天干、地支必须同为阴或同为阳。 */
export function isShuSuanGanzhi(value: unknown): value is string {
  return typeof value === "string"
    && value.length === 2
    && STEMS.includes(value[0]!)
    && BRANCHES.includes(value[1]!)
    && STEMS.indexOf(value[0]!) % 2 === BRANCHES.indexOf(value[1]!) % 2;
}

function emptyPillars(): ShuSuanFourPillars {
  return { year: "", month: "", day: "", hour: "" };
}

function pillarGanzhi(column: unknown): string {
  const col = record(column);
  const direct = typeof col.ganzi === "string" ? col.ganzi
    : typeof col.ganZhi === "string" ? col.ganZhi : "";
  if (isShuSuanGanzhi(direct.trim())) return direct.trim();
  const stem = record(col.stem).cell;
  const branch = record(col.branch).cell;
  const combined = `${typeof stem === "string" ? stem : ""}${typeof branch === "string" ? branch : ""}`;
  return isShuSuanGanzhi(combined) ? combined : "";
}

/**
 * 从 chart.params 推导四柱与农历。
 *
 * 必填：date + time（缺一即 fail-closed）。
 * zone 缺省时沿用原版引擎的 +08:00 默认；经度/日界/晚子时选项原样透传，
 * 与八字页同口径（不自造第二套规则）。
 */
export function deriveShuSuanLocalCalendar(input: unknown): ShuSuanLocalCalendar {
  const params = record(input);
  const date = typeof params.date === "string" ? params.date.trim() : "";
  const time = typeof params.time === "string" ? params.time.trim() : "";
  const zoneDefaulted = params.zone === undefined || params.zone === null
    || String(params.zone).trim() === "";
  if (!date || !time) {
    return {
      pillars: emptyPillars(),
      lunar: null,
      complete: false,
      zoneDefaulted,
      error: "缺少出生日期或时刻",
    };
  }
  try {
    const out = computeBazi({
      ...params,
      date,
      time,
      lon: params.lon ?? params.longitude ?? params.gpsLon,
      lat: params.lat ?? params.latitude ?? params.gpsLat,
    });
    const bazi = record(out?.bazi);
    const columns = record(bazi.fourColumns);
    const pillars: ShuSuanFourPillars = {
      year: pillarGanzhi(columns.year),
      month: pillarGanzhi(columns.month),
      day: pillarGanzhi(columns.day),
      hour: pillarGanzhi(columns.time),
    };
    const nongli = record(bazi.nongli || out?.nongli);
    const rawMonth = Number(nongli.ziweiMonthNum ?? nongli.monthNum);
    const rawDay = Number(nongli.ziweiDayNum ?? nongli.dayNum);
    const leapRaw = nongli.ziweiLeap ?? nongli.leap;
    const lunar = Number.isInteger(rawMonth) && rawMonth >= 1 && rawMonth <= 12
      && Number.isInteger(rawDay) && rawDay >= 1 && rawDay <= 30
      ? { month: rawMonth, day: rawDay, leap: leapRaw === true }
      : null;
    const complete = (["year", "month", "day", "hour"] as const)
      .every((key) => isShuSuanGanzhi(pillars[key]));
    return {
      pillars,
      lunar,
      complete,
      zoneDefaulted,
      error: complete ? "" : "本地历法引擎未返回完整四柱",
    };
  } catch (error) {
    return {
      pillars: emptyPillars(),
      lunar: null,
      complete: false,
      zoneDefaulted,
      error: error instanceof Error ? error.message : String(error || "本地历法引擎计算失败"),
    };
  }
}

export function isCompletePillarSet(pillars: Partial<ShuSuanFourPillars> | null | undefined): boolean {
  return (["year", "month", "day", "hour"] as const).every((key) => isShuSuanGanzhi(pillars?.[key]));
}
