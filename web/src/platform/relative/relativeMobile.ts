/**
 * 合盘（relativechart）未尽诸法 · 移动端取数与组装（非原版代码）。
 *
 * 原版这四法（影响盘比较/时空中点盘/马克斯盘/关系量化）的**算式**在 astropy 后端，前端只渲染响应；
 * 移动端无此后端，取数链改为：
 *   · 时间中点/空间中点/评分/中点表/映点 —— 本目录原版端口（relativeMath.ts，金标逐例冻结）；
 *   · 两盘真身（纳音星位）            —— 既有原生引擎 calculateChartNative（瑞士星历 Rust）；
 *   · 比较盘互摄相位/映点/中点接触与评分 —— 既有原生引擎 astro_predictive_native("relative_score_auto")
 *      （Rust astro_original_chartcomp，即原版 modern.chartcomp.ChartComp 的上游同源实现）。
 * 本文件只做「取参 + 校验 + 组装」：任何一步拿不到真实数据一律返回 null / 显式未取数，绝不补造星位或分数。
 */
import {
  convertLatStrToDegree,
  convertLonStrToDegree,
  middleDate,
  middleSpace,
  type ChartPoint,
} from "./relativeMath";
import { civilInputDateKey, civilInputDateToSlash, parseCivilInputDate } from "../calendar/civilCalendar";

export interface RelativePartnerBirth {
  name?: string;
  /** YYYY-MM-DD（原版接口口径为 YYYY/MM/DD，落请求前统一转换） */
  date: string;
  /** HH:MM 或 HH:MM:SS */
  time: string;
  zone: string;
  latitude: number;
  longitude: number;
}

export interface RelativePair {
  a: RelativePartnerBirth;
  b: RelativePartnerBirth;
}

const isDate = (v: unknown): boolean => /^-?\d{1,4}[-/]\d{1,2}[-/]\d{1,2}$/.test(String(v ?? "").trim());
const isTime = (v: unknown): boolean => /^\d{1,2}:\d{2}(:\d{2})?$/.test(String(v ?? "").trim());
const isZone = (v: unknown): boolean => /^[+-]\d{2}:\d{2}$/.test(String(v ?? "").trim());
const firstOf = (...vals: unknown[]) => vals.find((v) => v !== undefined && v !== null && String(v).trim() !== "");
/** Coordinates must be a decimal or an axis-appropriate DMS value; malformed input is not zero. */
function coordOf(value: unknown, kind: "lat" | "lon"): number {
  if (value === undefined || value === null || String(value).trim() === "") return NaN;
  if (typeof value === "number") return Number.isFinite(value) ? value : NaN;
  const text = String(value).trim().toLowerCase();
  const dms = /^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/.exec(text);
  if (dms) {
    const degrees = Number(dms[1]), minutes = Number(dms[3]), seconds = Number(dms[4] || 0);
    const max = kind === "lat" ? 90 : 180;
    if (!(kind === "lat" ? /[ns]/ : /[ew]/).test(dms[2]) || minutes >= 60 || seconds >= 60) return NaN;
    const amount = degrees + minutes / 60 + seconds / 3600;
    return amount <= max ? (/[sw]/.test(dms[2]) ? -amount : amount) : NaN;
  }
  return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text) ? Number(text) : NaN;
}

function partnerFrom(source: Record<string, unknown>, second: boolean): RelativePartnerBirth | null {
  // 模块表单键名：本盘小写（date/time/zone/latitude/longitude + birth），第二人 second + 首字母大写。
  const get = (name: string) => (second ? source[`second${name}`] : source[name.toLowerCase()]);
  const birth = String(get("Birth") ?? "").trim();
  const [birthDate, birthTime] = birth.split(/[ T]/);
  const rawDate = String(firstOf(get("Date"), birthDate) ?? "").trim();
  const date = civilInputDateKey(rawDate, get("Ad")).replace(/\//g, "-");
  const time = String(firstOf(get("Time"), birthTime) ?? "").trim();
  const zone = String(get("Zone") ?? "").trim();
  // 经纬两种键名都收：latitude/longitude（模块表单）与 lat/lon（原版记录 / 原生回显）。
  const latitude = coordOf(firstOf(get("Latitude"), get("Lat")), "lat");
  const longitude = coordOf(firstOf(get("Longitude"), get("Lon")), "lon");
  const name = get("Name") !== undefined ? String(get("Name")) : undefined;
  if (!isDate(date) || !isTime(time) || !isZone(zone)) return null;
  if (!Number.isFinite(latitude) || Math.abs(latitude) > 90) return null;
  if (!Number.isFinite(longitude) || Math.abs(longitude) > 180) return null;
  return { name, date, time: time.length === 5 ? `${time}:00` : time, zone, latitude, longitude };
}

/**
 * 从图表参数中解析两张真实出生盘（A=内盘/本盘，B=第二人）。
 * 接受两种来源：模块表单（date/time/zone/latitude/longitude + secondXxx）与
 * 原版记录 / 原生回显（birth + lon/lat 或 latitude/longitude）。缺任一项 → null（显式未取数）。
 */
export function partnersFromChartParams(params: unknown): RelativePair | null {
  if (!params || typeof params !== "object") return null;
  const source = params as Record<string, unknown>;
  const options = (source.options && typeof source.options === "object")
    ? { ...(source.options as Record<string, unknown>), ...source }
    : source;
  const a = partnerFrom(options, false);
  const b = partnerFrom(options, true);
  if (!a || !b) return null;
  return { a, b };
}

/** One saved person's validated birth fields, including an independently stored BCE era. */
export function partnerFromChartParams(params: unknown): RelativePartnerBirth | null {
  if (!params || typeof params !== "object") return null;
  const source = params as Record<string, unknown>;
  const fields = source.options && typeof source.options === "object"
    ? { ...(source.options as Record<string, unknown>), ...source } : { ...source };
  const person = partnerFrom(fields, false);
  if (!person) return null;
  const date = civilInputDateKey(person.date, fields.ad).replace(/\//g, "-");
  const [hour, minute, second] = person.time.split(":").map(Number);
  const zone = /^([+-])(\d{2}):(\d{2})$/.exec(person.zone);
  if (!parseCivilInputDate(date) || hour > 23 || minute > 59 || second > 59 || !zone ||
      Number(zone[2]) > 14 || Number(zone[3]) > 59 || (Number(zone[2]) === 14 && Number(zone[3]) !== 0)) return null;
  return { ...person, date };
}

// Original /modern/relative forwards only these shared calculation options.
// A saved page can hold them either at the top level or inside options.
const COMPARISON_KEYS = ["hsys", "zodiacal", "siderealAyanamsa", "userAyanT0", "userAyanDeg",
  "westNodeType", "sectBuffer", "lotReversal", "houseCuspAdvance", "triplicity", "cazimiOrb", "combustOrb",
  "underBeamsOrb", "vocMode", "vocIncludeOuter", "starOrb", "starOrbMode", "antisciaOrb", "viaCombustaVariant",
  "combustOwnChariotExempt", "westLilithType", "topocentricMoon", "stationMarking", "planetaryHourMethod", "sunriseMode",
  "vulcanCalc", "hermeticLotsReversal", "erosConstruction", "lotFortuneVariant", "lotFatherCombustAlt",
  "lotProjection", "termsVariant", "leoBoundFirst", "geminiBoundEmended", "customTermsDay", "customTermsNight",
  "lotsDocReverse", "nodeExaltation", "dignityDebilities", "almutenTripMode", "orbSystem", "luminaryOrbBonus",
  "aspectIncludeCusps", "aspectIncludeLots", "aspectIncludeMidpoints"] as const;

/** The reference omits defaults and cleared values rather than forwarding null. */
export function relativeOrbOptions(values: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const orbs = values.orbs;
  if (orbs && typeof orbs === "object" && !Array.isArray(orbs) && Object.keys(orbs).length) out.orbs = orbs;
  const rawScale = values.orbScale;
  const scale = rawScale === undefined || rawScale === null || rawScale === "" ? NaN : Number(rawScale);
  if (Number.isFinite(scale) && scale > 0 && Math.abs(scale - 1) > 1e-9) out.orbScale = scale;
  return out;
}

export function relativeComparisonOptions(params?: Record<string, unknown>): Record<string, unknown> {
  const options = params?.options && typeof params.options === "object" && !Array.isArray(params.options)
    ? params.options as Record<string, unknown> : {};
  const merged = { ...options, ...params };
  return { ...Object.fromEntries(COMPARISON_KEYS.filter(key => merged[key] !== undefined).map(key => [key, merged[key]])),
    ...relativeOrbOptions(merged) };
}

/** The reference score endpoint receives only birth fields inside each party.
 * Shared chart settings remain at the top level; nesting them changes scoring. */
export function relativeScoreParams(pair: RelativePair, params?: Record<string, unknown>): Record<string, unknown> {
  const birth = (person: RelativePartnerBirth) => ({
    date: civilInputDateToSlash(person.date), time: person.time, zone: person.zone,
    lat: person.latitude, lon: person.longitude,
  });
  return { ...relativeComparisonOptions(params), inner: birth(pair.a), outer: birth(pair.b) };
}

/** 原版接口口径的每盘参数（webmodernsrv.relative 灌 hsys/zodiacal/siderealAyanamsa 前的 inner/outer）。 */
export function partnerToOriginalParams(birth: RelativePartnerBirth, gender?: unknown): Record<string, unknown> {
  const genderValue = typeof gender === "boolean" ? gender :
    ["male", "1", "男", "乾造"].includes(String(gender).toLowerCase()) ? true :
    ["female", "0", "女", "坤造"].includes(String(gender).toLowerCase()) ? false : undefined;
  return {
    date: civilInputDateToSlash(birth.date),
    time: birth.time,
    zone: birth.zone,
    latitude: birth.latitude,
    longitude: birth.longitude,
    lat: birth.latitude,
    lon: birth.longitude,
    birth: `${birth.date} ${birth.time}`,
    ...(genderValue === undefined ? {} : { gender: genderValue }),
  };
}

/** 原生响应 → 盘体（与既有合盘面板同键：result.chart / Result.chart / chart）。 */
export function nativeChartBody(response: unknown): Record<string, unknown> | null {
  const asObj = (v: unknown): Record<string, unknown> | null =>
    v && typeof v === "object" ? (v as Record<string, unknown>) : null;
  const root = asObj(response);
  const result = asObj(root?.result);
  const Result = asObj(root?.Result);
  const chart = result?.chart ?? Result?.chart ?? root?.chart;
  return chart && typeof chart === "object" ? (chart as Record<string, unknown>) : null;
}

/** 原生本命盘响应 → 真实星位表（objects 数组；缺日月拒绝，与既有合盘面板同律）。 */
export function chartPointsFromNative(response: unknown): ChartPoint[] {
  const objects = nativeChartBody(response)?.objects;
  if (!Array.isArray(objects)) return [];
  return objects
    .filter((o): o is { id: string; lon: number } =>
      Boolean(o && typeof o === "object" && typeof (o as { id?: unknown }).id === "string"
        && typeof (o as { lon?: unknown }).lon === "number" && Number.isFinite((o as { lon: number }).lon)))
    .map((o) => ({ id: o.id, lon: o.lon }));
}

/** 原生本命盘响应 → 四轴/宫头黄经（时空中点盘盘体摘录用；缺则空，不补造）。 */
export function chartAxisPoints(response: unknown): ChartPoint[] {
  const chart = nativeChartBody(response);
  const out: ChartPoint[] = [];
  const angles = chart?.angles;
  if (Array.isArray(angles)) {
    for (const angle of angles) {
      const rec = angle && typeof angle === "object" ? (angle as { id?: unknown; lon?: unknown }) : null;
      if (rec && typeof rec.id === "string" && typeof rec.lon === "number") out.push({ id: rec.id, lon: rec.lon });
    }
  }
  const houses = chart?.houses;
  if (Array.isArray(houses)) {
    for (const house of houses) {
      const rec = house && typeof house === "object" ? (house as { id?: unknown; lon?: unknown }) : null;
      if (rec && typeof rec.id === "string" && typeof rec.lon === "number") out.push({ id: rec.id, lon: rec.lon });
    }
  }
  return out;
}

/** 时空中点盘/马克斯盘的起盘参（时间中点 + 空间中点；原版 helper.getMiddleDate/getMiddleSpace 端口）。 */
export interface MiddleChartInput {
  date: string;
  time: string;
  zone: unknown;
  lat: string;
  lon: string;
}
export function timeSpaceInput(pair: RelativePair): MiddleChartInput {
  const dt = middleDate(civilInputDateToSlash(pair.a.date), pair.a.time, civilInputDateToSlash(pair.b.date), pair.b.time, pair.a.zone, pair.b.zone);
  const place = middleSpace(pair.a.latitude, pair.a.longitude, pair.b.latitude, pair.b.longitude);
  return { date: dt.date, time: dt.time, zone: dt.zone, lat: place.lat, lon: place.lon };
}
/** 马克斯盘：把每盘与中点盘再取中点（时间/空间各一次；原版 chartmarks 同式：第二盘时刻按 zone1=本盘区表达）。 */
export function marksInputs(pair: RelativePair): { middle: MiddleChartInput; a: MiddleChartInput; b: MiddleChartInput } {
  const middle = timeSpaceInput(pair);
  const a = {
    ...middleDate(civilInputDateToSlash(pair.a.date), pair.a.time, middle.date, middle.time, pair.a.zone, pair.a.zone),
  };
  const aPlace = middleSpace(pair.a.latitude, pair.a.longitude, middle.lat, middle.lon);
  const bDate = middleDate(civilInputDateToSlash(pair.b.date), pair.b.time, middle.date, middle.time, pair.b.zone, pair.a.zone);
  const bPlace = middleSpace(pair.b.latitude, pair.b.longitude, middle.lat, middle.lon);
  return {
    middle,
    a: { date: a.date, time: a.time, zone: pair.a.zone, lat: aPlace.lat, lon: aPlace.lon },
    b: { date: bDate.date, time: bDate.time, zone: pair.b.zone, lat: bPlace.lat, lon: bPlace.lon },
  };
}

/** 原生本命调用参数（与原版起盘同键：date/time/zone/lat/lon + birth）。 */
export function middleChartNativeParams(
  input: MiddleChartInput,
  advanced: Record<string, unknown> = {},
  name = "时空中点盘",
): Record<string, unknown> {
  return {
    ...advanced,
    name,
    date: input.date.replace(/\//g, "-"),
    // A derived instant may cross the era boundary; its era belongs to the
    // derived date, not the birth chart whose settings were inherited.
    ad: input.date.startsWith("-") ? -1 : 1,
    time: input.time.length === 5 ? `${input.time}:00` : input.time,
    zone: input.zone,
    lat: input.lat,
    lon: input.lon,
    latitude: convertLatStrToDegree(input.lat),
    longitude: convertLonStrToDegree(input.lon),
    birth: `${input.date.replace(/\//g, "-")} ${input.time}`,
  };
}
