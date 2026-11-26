/**
 * 七政页面本地补算：仅用于契约未提供的展示字段（真太阳时 / 农历 /
 * 日出日落 / 报时星 / 身宫身度），全部从真实输入与盘面黄经推导，
 * 缺输入时返回空串，由 UI 显示「未取数」。
 */
import { Solar } from "lunar-javascript";
import { adjustBaziSolarParts, parseBaziCivilTime, parseBaziLongitude, parseBaziZoneHours } from "../../platform/baziOfflineCivilOriginal";
import { calcEquationOfTime } from "../../platform/offline/offlineAstroMath";
import { guolaoLifeCoordinates } from "./qizhengFullChart";
import { moiraDisplayPosition } from "./qizhengAspects";

const DIZHI = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
const GAN = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];

export interface QizhengCivilParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

export function qizhengCivilParts(params: any): QizhengCivilParts | null {
  try {
    const parsed = parseBaziCivilTime(params);
    if (parsed) return parsed as QizhengCivilParts;
  } catch {
    /* fall through */
  }
  const m = String(params?.date || "").match(/^(-?\d{1,4})-(\d{1,2})-(\d{1,2})/);
  const t = String(params?.time || "12:00:00").match(/^(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?/);
  if (!m) return null;
  return {
    year: Number(m[1]),
    month: Number(m[2]),
    day: Number(m[3]),
    hour: Number(t?.[1] ?? 12),
    minute: Number(t?.[2] ?? 0),
    second: Number(t?.[3] ?? 0),
  };
}

const pad2 = (n: number) => String(n).padStart(2, "0");

/** 真太阳时：经度差 + 均时差（原版报时星「真太阳时」档）。 */
export function qizhengTrueSolarText(params: any): string {
  const parts = qizhengCivilParts(params);
  if (!parts) return "";
  const lon = parseBaziLongitude(params?.longitude ?? params?.lon);
  if (lon === null) return "";
  try {
    const adj = adjustBaziSolarParts(
      { year: parts.year, month: parts.month, day: parts.day, hour: parts.hour, minute: parts.minute, second: parts.second },
      { ...params, timeAlg: 0, longitude: lon, lon },
      calcEquationOfTime,
    );
    return `${adj.year}-${pad2(adj.month)}-${pad2(adj.day)} ${pad2(adj.hour)}:${pad2(adj.minute)}:${pad2(adj.second)}`;
  } catch {
    return "";
  }
}

/** 农历（含时辰地支；原版农历行口径）。 */
export function qizhengLunarText(params: any): string {
  const p = qizhengCivilParts(params);
  if (!p) return "";
  try {
    const solar = Solar.fromYmdHms(p.year, p.month, p.day, p.hour, p.minute, p.second);
    const lunar = solar.getLunar();
    const year = lunar.getYearInGanZhiByLiChun?.() || lunar.getYearInGanZhi?.() || "";
    const month = lunar.getMonthInChinese?.() || "";
    const day = lunar.getDayInChinese?.() || "";
    const time = lunar.getTimeZhi?.() || "";
    return `${year}年 ${month}月${day} ${time}时`.replace(/\s+/g, " ").trim();
  } catch {
    return "";
  }
}

/** 农历月序（1..12；闰月取绝对值），供月限计算。 */
export function qizhengLunarMonth(params: any): number | null {
  const p = qizhengCivilParts(params);
  if (!p) return null;
  try {
    const lunar = Solar.fromYmdHms(p.year, p.month, p.day, p.hour, p.minute, p.second).getLunar();
    const month = Math.abs(Number(lunar.getMonth?.()));
    return Number.isInteger(month) && month >= 1 && month <= 12 ? month : null;
  } catch {
    return null;
  }
}

function julianDay0(year: number, month: number, day: number): number {
  let y = year;
  let m = month;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const a = Math.floor(y / 100);
  const b = 2 - a + Math.floor(a / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + b - 1524.5;
}

function sunDeclinationEqTime(jd: number): { dec: number; eqTime: number } {
  const rad = Math.PI / 180;
  const T = (jd - 2451545) / 36525;
  const L0 = (280.46646 + T * (36000.76983 + T * 0.0003032)) % 360;
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C =
    Math.sin(M * rad) * (1.914602 - T * (0.004817 + 0.000014 * T)) +
    Math.sin(2 * M * rad) * (0.019993 - 0.000101 * T) +
    Math.sin(3 * M * rad) * 0.000289;
  const trueLong = L0 + C;
  const omega = 125.04 - 1934.136 * T;
  const lambda = trueLong - 0.00569 - 0.00478 * Math.sin(omega * rad);
  const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos(omega * rad);
  const dec = Math.asin(Math.sin(eps * rad) * Math.sin(lambda * rad)) / rad;
  const y = Math.tan((eps * rad) / 2) ** 2;
  const eqTime =
    (4 *
      (y * Math.sin(2 * L0 * rad) -
        2 * e * Math.sin(M * rad) +
        4 * e * y * Math.sin(M * rad) * Math.cos(2 * L0 * rad) -
        0.5 * y * y * Math.sin(4 * L0 * rad) -
        1.25 * e * e * Math.sin(2 * M * rad))) /
    rad;
  return { dec, eqTime };
}

function localClock(minutesUtc: number, zoneHours: number): string {
  let t = minutesUtc + zoneHours * 60;
  t = ((t % 1440) + 1440) % 1440;
  const hh = Math.floor(t / 60);
  const mm = Math.floor(t % 60);
  const ss = Math.round((t - Math.floor(t)) * 60);
  return `${pad2(hh)}:${pad2(mm)}:${pad2(Math.min(59, ss))}`;
}

export interface QizhengSunTimes {
  sunrise: string;
  sunset: string;
  sunriseMinutes: number | null;
  sunsetMinutes: number | null;
}

/** NOAA/Meeus 日出日落（太阳高度 -0.833°，含大气折射与日面半径）。 */
export function qizhengSunTimes(params: any): QizhengSunTimes {
  const p = qizhengCivilParts(params);
  const lat = Number(params?.latitude ?? params?.lat);
  const lon = parseBaziLongitude(params?.longitude ?? params?.lon);
  if (!p || !Number.isFinite(lat) || lon === null) {
    return { sunrise: "", sunset: "", sunriseMinutes: null, sunsetMinutes: null };
  }
  const zoneHours = Number.isFinite(Number(params?.zoneHours))
    ? Number(params.zoneHours)
    : parseBaziZoneHours(params?.zone);
  const jd = julianDay0(p.year, p.month, p.day) + 0.5;
  const { dec, eqTime } = sunDeclinationEqTime(jd);
  const rad = Math.PI / 180;
  const cosH =
    (Math.cos(90.17 * rad) - Math.sin(lat * rad) * Math.sin(dec * rad)) /
    (Math.cos(lat * rad) * Math.cos(dec * rad));
  if (cosH > 1 || cosH < -1) {
    return { sunrise: "", sunset: "", sunriseMinutes: null, sunsetMinutes: null };
  }
  const H = (Math.acos(cosH) * 180) / Math.PI;
  const noonUtc = 720 - 4 * lon - eqTime;
  const sunriseUtc = noonUtc - 4 * H;
  const sunsetUtc = noonUtc + 4 * H;
  const localMinutes = (utc: number) => {
    let t = utc + zoneHours * 60;
    t = ((t % 1440) + 1440) % 1440;
    return t;
  };
  return {
    sunrise: localClock(sunriseUtc, zoneHours),
    sunset: localClock(sunsetUtc, zoneHours),
    sunriseMinutes: localMinutes(sunriseUtc),
    sunsetMinutes: localMinutes(sunsetUtc),
  };
}

const PLANET_HOUR_ORDER = ["土", "木", "火", "日", "金", "水", "月"];
const DAY_RULER = ["日", "月", "火", "水", "木", "金", "土"]; // 周日..周六
const PLANET_CN: Record<string, string> = {
  日: "太阳", 月: "太阴", 金: "金星", 木: "木星", 水: "水星", 火: "火星", 土: "土星",
};

/** 报时星（时星）：行星时统治者（Chaldean 顺序；周日起太阳）。 */
export function qizhengReportStar(params: any, sun: QizhengSunTimes): string {
  const p = qizhengCivilParts(params);
  if (!p || !sun.sunriseMinutes || !sun.sunsetMinutes) return "";
  const mode = String(params?.guolaoTrueSolarTime || "true");
  let clockMinutes = p.hour * 60 + p.minute + p.second / 60;
  if (mode === "true") {
    const trueSolar = qizhengTrueSolarText(params);
    const tm = trueSolar.match(/(\d{1,2}):(\d{1,2}):(\d{1,2})$/);
    if (tm) clockMinutes = Number(tm[1]) * 60 + Number(tm[2]) + Number(tm[3]) / 60;
  } else if (mode === "mean") {
    const lon = parseBaziLongitude(params?.longitude ?? params?.lon);
    if (lon !== null) clockMinutes += (lon - 15 * Number(parseBaziZoneHours(params?.zone))) * 4;
  }
  const dayRuler = DAY_RULER[(new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay() + 0) % 7];
  let index = PLANET_HOUR_ORDER.indexOf(dayRuler);
  let ruler = dayRuler;
  if (clockMinutes >= sun.sunriseMinutes && clockMinutes < sun.sunsetMinutes) {
    const dayHour = (sun.sunsetMinutes - sun.sunriseMinutes) / 12;
    const step = Math.floor((clockMinutes - sun.sunriseMinutes) / dayHour);
    index = (PLANET_HOUR_ORDER.indexOf(dayRuler) + step) % 7;
    ruler = PLANET_HOUR_ORDER[index];
  } else {
    // 夜间：日落后按 12 夜时推进；跨午夜时从上一日日落起算。
    let elapsed = clockMinutes - sun.sunsetMinutes;
    if (elapsed < 0) elapsed += 1440;
    const nightLength = 1440 - (sun.sunsetMinutes - sun.sunriseMinutes);
    const nightHour = nightLength / 12;
    const step = Math.floor(elapsed / nightHour);
    const dayHours = 12;
    index = (PLANET_HOUR_ORDER.indexOf(dayRuler) + dayHours + step) % 7;
    ruler = PLANET_HOUR_ORDER[index];
  }
  return PLANET_CN[ruler] || "";
}

const SIGN_TO_ZI = (signIndex: number) => DIZHI[((10 - signIndex) % 12 + 12) % 12];
const ZI_TO_SIGN = (zi: string) => {
  const idx = DIZHI.indexOf(zi);
  return idx < 0 ? -1 : ((10 - idx) % 12 + 12) % 12;
};

/** 命身事实使用盘面的黄仪/赤仪坐标；保留真实黄经供方盘等用途。 */
export function qizhengLifeFields(chart: any, params: any): Record<string, unknown> {
  const mode = String(params?.guolaoLifeMode || "asc");
  const objects = Array.isArray(chart?.objects) ? chart.objects : null;
  const finite = (v: unknown) => v === null || v === undefined || v === '' ? null : (Number.isFinite(Number(v)) ? Number(v) : null);
  // 完整盘命度必须取当前选项对应的真实对象；旧契约则维持其数值字段。
  const coordinates = objects ? guolaoLifeCoordinates(chart, params) : null;
  const fromObjects = coordinates?.display ?? null;
  const asc = finite(chart?.ascendant);
  const liming = finite(chart?.liming);
  const lon = objects ? fromObjects : (mode === "asc" ? (asc ?? liming) : (liming ?? asc));
  if (lon === null) return {};
  const normalizedLon = ((lon % 360) + 360) % 360;
  const signIndex = Math.floor(normalizedLon / 30);
  const fixed = Array.isArray(chart?.fixedStarSu28) ? chart.fixedStarSu28 : [];
  const displayDegree = normalizedLon;
  let hostName = "";
  let hostDegree: number | null = null;
  if (fixed.length && displayDegree !== null) {
    const normalized = fixed
      .map((s: any) => {
        const position = objects ? s?.ra : (s?.ra ?? s?.lon);
        return { name: String(s?.name || ""), lon: position === null || position === undefined || position === ''
          ? NaN : ((Number(position) % 360) + 360) % 360 };
      })
      .filter((s: any) => s.name && Number.isFinite(s.lon))
      .sort((a: any, b: any) => a.lon - b.lon);
    for (let i = 0; i < normalized.length; i += 1) {
      const cur = normalized[i];
      const next = normalized[(i + 1) % normalized.length];
      const span = ((next.lon - cur.lon + 360) % 360) || 360;
      const offset = ((displayDegree - cur.lon + 360) % 360);
      if (offset < span) {
        hostName = cur.name;
        hostDegree = offset;
        break;
      }
    }
  }
  return {
    lifeLongitude: normalizedLon,
    ...(coordinates?.longitude !== null && coordinates?.longitude !== undefined ? { lifeEclipticLongitude: coordinates.longitude } : {}),
    mingGongBranchName: SIGN_TO_ZI(signIndex),
    ...(hostName ? { mingDuMansion: hostName } : {}),
    ...(hostDegree !== null ? { mingDuDegree: hostDegree } : {}),
  };
}

/** 身宫法：太阴落宫（默认）/逢酉/自定地支；完整盘按当前仪制取身度。 */
export function qizhengSelfFields(chart: any, params: any): Record<string, unknown> {
  const planets = Array.isArray(chart?.objects) ? chart.objects : (Array.isArray(chart?.planets) ? chart.planets : []);
  const moon = planets.find((p: any) => p?.id === "Moon" || p?.name === "太阴" || p?.name === "Moon");
  const isFullChart = Array.isArray(chart?.objects);
  const rawMoonLon = isFullChart ? moiraDisplayPosition(moon, chart, params)?.degree : (moon?.longitude ?? moon?.lon);
  if (rawMoonLon === undefined || rawMoonLon === null || rawMoonLon === '') return {};
  const moonLon = Number(rawMoonLon);
  if (!Number.isFinite(moonLon)) return {};
  const bodyMode = String(params?.guolaoBodyMode || "taiyin");
  let signIndex = Math.floor((((moonLon % 360) + 360) % 360) / 30);
  let lon = ((moonLon % 360) + 360) % 360;
  if (bodyMode === "youjin") {
    const hour = Number(String(params?.time || "0").split(":")[0]);
    const hourBranch = Math.floor(((Number.isFinite(hour) ? hour : 0) + 1) / 2) % 12;
    signIndex = ((signIndex + 9 - hourBranch) % 12 + 12) % 12;
    lon = signIndex * 30;
  } else if (bodyMode.length === 1 && ZI_TO_SIGN(bodyMode) >= 0) {
    signIndex = ZI_TO_SIGN(bodyMode);
    lon = signIndex * 30;
  }
  const zi = SIGN_TO_ZI(signIndex);
  const fixed = Array.isArray(chart?.fixedStarSu28) ? chart.fixedStarSu28 : [];
  let hostName = "";
  let hostDegree: number | null = null;
  if (fixed.length) {
    const normalized = fixed
      .map((s: any) => {
        const position = isFullChart ? s?.ra : s?.lon;
        return { name: String(s?.name || ""), lon: position === null || position === undefined || position === ''
          ? NaN : ((Number(position) % 360) + 360) % 360 };
      })
      .filter((s: any) => s.name && Number.isFinite(s.lon))
      .sort((a: any, b: any) => a.lon - b.lon);
    if (normalized.length) {
      for (let i = 0; i < normalized.length; i += 1) {
        const cur = normalized[i];
        const next = normalized[(i + 1) % normalized.length];
        const span = ((next.lon - cur.lon + 360) % 360) || 360;
        const offset = ((lon - cur.lon + 360) % 360);
        if (offset < span) {
          hostName = cur.name;
          hostDegree = offset;
          break;
        }
      }
    }
  }
  if (!hostName && bodyMode === "taiyin" && moon?.mansionName) {
    hostName = String(moon.mansionName).charAt(0);
    hostDegree = Number.isFinite(Number(moon?.mansionDegree)) ? Number(moon.mansionDegree) : null;
  }
  return {
    shenLongitude: lon,
    shenGongBranchName: zi,
    shenGongLongitude: lon,
    shenDuMansion: hostName || undefined,
    shenDuDegree: hostDegree ?? undefined,
  };
}
