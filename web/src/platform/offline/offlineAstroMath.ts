// @ts-nocheck
import { referenceEquationOfTimeMinutes } from "../calendar/solarTime";
/**
 * 离线计算引擎 - 天文与球面几何数学核心 (Astronomical & Spherical Math)
 */
export const DEG2RAD = Math.PI / 180.0;
export const RAD2DEG = 180.0 / Math.PI;

// 二十八宿 (古法四象七宿)
export const LUNAR_MANSIONS_28 = [
  "角", "亢", "氐", "房", "心", "尾", "箕", // 东方青龙
  "斗", "牛", "女", "虚", "危", "室", "壁", // 北方玄武
  "奎", "娄", "胃", "昴", "毕", "觜", "参", // 西方白虎
  "井", "鬼", "柳", "星", "张", "翼", "轸", // 南方朱雀
];

// 阿拉伯 28 月宿名
export const ARABIC_MANSIONS = [
  "Al-Sharatain", "Al-Butain", "Al-Thurayya", "Al-Dabaran", "Al-Haqah", "Al-Hanah", "Al-Dhirah",
  "Al-Nathrah", "Al-Tarf", "Al-Jabhah", "Al-Zubrah", "Al-Sarfah", "Al-Awwa", "Al-Simak",
  "Al-Ghafr", "Al-Zubana", "Al-Iklil", "Al-Qalb", "Al-Shawlah", "Al-Naam", "Al-Baldah",
  "Al-Dhabih", "Saad Bula", "Saad al-Suud", "Saad al-Akhbiyah", "Al-Fargh al-Mukdim", "Al-Fargh al-Thani", "Batn al-Hut",
];

export const ZODIAC_SIGNS = [
  "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
  "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
];

export function norm360(d: number): number {
  let v = d % 360.0;
  if (v < 0) v += 360.0;
  return v;
}

export function parseCoordinate(s: any): number {
  if (typeof s === "number") return s;
  if (!s || typeof s !== "string") return 0.0;
  const trimmed = s.trim();
  const num = parseFloat(trimmed);
  if (!isNaN(num) && !/[nsew]/i.test(trimmed)) return num;

  const lower = trimmed.toLowerCase();
  let sign = 1.0;
  let parts: string[] = [];
  if (lower.includes("n")) { parts = lower.split("n"); }
  else if (lower.includes("s")) { sign = -1.0; parts = lower.split("s"); }
  else if (lower.includes("e")) { parts = lower.split("e"); }
  else if (lower.includes("w")) { sign = -1.0; parts = lower.split("w"); }
  else return 0.0;

  if (parts.length === 0) return 0.0;
  const deg = parseFloat(parts[0]) || 0.0;
  let min = 0.0;
  let sec = 0.0;
  if (parts.length > 1) {
    const rest = parts[1];
    if (rest.includes(":")) {
      const mParts = rest.split(":");
      min = parseFloat(mParts[0]) || 0.0;
      sec = parseFloat(mParts[1]) || 0.0;
    } else {
      min = parseFloat(rest) || 0.0;
    }
  }
  return sign * (deg + min / 60.0 + sec / 3600.0);
}

export function parseZoneOffset(zone: any): number {
  if (typeof zone === "number") return zone;
  if (!zone || typeof zone !== "string") return 8.0;
  const z = zone.trim();
  const sign = z.startsWith("-") ? -1.0 : 1.0;
  const clean = z.replace(/^[+-]/, "");
  const parts = clean.split(":");
  const hours = parseFloat(parts[0]) || 8.0;
  const mins = parts.length > 1 ? parseFloat(parts[1]) || 0.0 : 0.0;
  return sign * (hours + mins / 60.0);
}

export function calculateJd(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  zoneOffset: number
): { jd: number; jdn: number } {
  let utcYear = year;
  let utcMonth = month;
  let utcDay = day;

  const localTotalSecs = hour * 3600.0 + minute * 60.0 + second;
  const utcTotalSecs = localTotalSecs - zoneOffset * 3600.0;

  const dayShift = Math.floor(utcTotalSecs / 86400.0);
  const remSecs = utcTotalSecs - dayShift * 86400.0;

  utcDay += dayShift;
  while (utcDay < 1) {
    utcMonth -= 1;
    if (utcMonth < 1) {
      utcMonth = 12;
      utcYear -= 1;
    }
    utcDay += 30; // 简化月份修正
  }

  let y = utcYear;
  let m = utcMonth;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }

  const a = Math.floor(y / 100);
  let b = 2 - a + Math.floor(a / 4);

  // 1582年10月4日及以前为儒略历
  if (utcYear < 1582 || (utcYear === 1582 && (utcMonth < 10 || (utcMonth === 10 && utcDay <= 4)))) {
    b = 0;
  }

  const jdDay = Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + utcDay + b - 1524.5;
  const jd = jdDay + remSecs / 86400.0;
  const jdn = Math.floor(jd + 0.5);

  return { jd, jdn };
}

export function obliquityOfEcliptic(jd: number): number {
  const t = (jd - 2451545.0) / 36525.0;
  return 23.43929111 - (46.8150 * t + 0.00059 * t * t - 0.001813 * t * t * t) / 3600.0;
}

export function greenwichSiderealTime(jd: number): number {
  const t = (jd - 2451545.0) / 36525.0;
  let theta = 280.46061837 + 360.98564736629 * (jd - 2451545.0) + 0.000387933 * t * t - (t * t * t) / 38710000.0;
  return norm360(theta);
}

export function getAntiscia(lon: number): { antiscia: number; contra: number } {
  const antiscia = norm360(180.0 - lon);
  const contra = norm360(antiscia + 180.0);
  return { antiscia, contra };
}

export function getSignAndLon(lon: number): { sign: string; signIndex: number; signLon: number } {
  const norm = norm360(lon);
  const signIndex = Math.floor(norm / 30.0);
  const sign = ZODIAC_SIGNS[signIndex % 12];
  const signLon = norm - signIndex * 30.0;
  return { sign, signIndex, signLon };
}

export function getMansions(lon: number): { su: string; su28: string; arabicMansion: number } {
  const norm = norm360(lon);
  const idx28 = Math.floor((norm / 360.0) * 28.0) % 28;
  const su = LUNAR_MANSIONS_28[(idx28 + 14) % 28];
  const su28 = LUNAR_MANSIONS_28[(idx28 + 14) % 28];
  const arabicMansion = idx28 + 1;
  return { su, su28, arabicMansion };
}


/**
 * NOAA / Meeus 高精度均时差 (Equation of Time) 计算
 * 返回分钟数 (视太阳时 - 平太阳时)
 */
export function calcEquationOfTime(utcMs: number): number {
  return referenceEquationOfTimeMinutes(utcMs / 86400000 + 2440587.5);
}

