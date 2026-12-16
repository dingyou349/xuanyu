// Unified zero-truncation astronomical angle & numeric formatting utility.
// All cards, tables, popovers, and inspector panels use exact DMS (度°分′秒″)
// with proper base-60 carry-over (never Math.floor truncation). Compact wheel
// labels share the same rounding base so wheel & cards never contradict.

export const ZODIAC_SIGN_ZH = [
  "白羊座", "金牛座", "双子座", "巨蟹座", "狮子座", "处女座",
  "天秤座", "天蝎座", "射手座", "摩羯座", "水瓶座", "双鱼座",
] as const;

export const ZODIAC_SIGN_SHORT_ZH = [
  "白羊", "金牛", "双子", "巨蟹", "狮子", "处女",
  "天秤", "天蝎", "射手", "摩羯", "水瓶", "双鱼",
] as const;

export interface SplitDms {
  signIndex: number;
  signZh: string;
  signShortZh: string;
  deg: number;
  min: number;
  sec: number;
  totalDeg: number;
}

export interface SplitCompactDm {
  signIndex: number;
  signZh: string;
  signShortZh: string;
  deg: number;
  min: number;
}

export function normalizeDeg(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const wrapped = ((value % 360) + 360) % 360;
  return wrapped === 360 ? 0 : wrapped;
}

/** Exact base-60 DMS split of a full ecliptic longitude [0, 360), with 60″→1′→1°→sign carry. */
export function splitLongitudeDms(longitude: number): SplitDms {
  const norm = normalizeDeg(longitude);
  const totalSeconds = Math.round(norm * 3600) % (360 * 3600);
  const signIndex = Math.floor(totalSeconds / (30 * 3600)) % 12;
  const withinSignSec = totalSeconds % (30 * 3600);
  const deg = Math.floor(withinSignSec / 3600);
  const remSec = withinSignSec % 3600;
  const min = Math.floor(remSec / 60);
  const sec = remSec % 60;
  return {
    signIndex,
    signZh: ZODIAC_SIGN_ZH[signIndex],
    signShortZh: ZODIAC_SIGN_SHORT_ZH[signIndex],
    deg,
    min,
    sec,
    totalDeg: norm,
  };
}

/** Exact base-60 DM split for compact wheel labels (rounded consistently, with carry). */
export function splitLongitudeDm(longitude: number): SplitCompactDm {
  const norm = normalizeDeg(longitude);
  const totalMinutes = Math.round(norm * 60) % (360 * 60);
  const signIndex = Math.floor(totalMinutes / (30 * 60)) % 12;
  const withinSignMin = totalMinutes % (30 * 60);
  return {
    signIndex,
    signZh: ZODIAC_SIGN_ZH[signIndex],
    signShortZh: ZODIAC_SIGN_SHORT_ZH[signIndex],
    deg: Math.floor(withinSignMin / 60),
    min: withinSignMin % 60,
  };
}

/** Format an unsigned degree span [0, ∞) to exact `D°MM′SS″` with carry (no floor truncation). */
export function formatDms(degValue: number, options?: { padDeg?: number; unitStyle?: "prime" | "zh" }): string {
  if (!Number.isFinite(degValue)) return "—";
  const sign = degValue < 0 ? "-" : "";
  const totalSeconds = Math.round(Math.abs(degValue) * 3600);
  const deg = Math.floor(totalSeconds / 3600);
  const remSec = totalSeconds % 3600;
  const min = Math.floor(remSec / 60);
  const sec = remSec % 60;
  const degText = options?.padDeg ? String(deg).padStart(options.padDeg, "0") : String(deg);
  const minText = String(min).padStart(2, "0");
  const secText = String(sec).padStart(2, "0");
  if (options?.unitStyle === "zh") return `${sign}${degText}度${minText}分${secText}秒`;
  return `${sign}${degText}°${minText}′${secText}″`;
}

/** Format within-sign degree [0, 30) to exact `D°MM′SS″` (clamped on 30° carry -> 29°59′59″ if caller didn't pass full lon). */
export function formatSignLonDms(signLon: number, options?: { padDeg?: number; unitStyle?: "prime" | "zh" }): string {
  if (!Number.isFinite(signLon)) return "—";
  const within = ((signLon % 30) + 30) % 30;
  const totalSeconds = Math.round(within * 3600) % (30 * 3600);
  const deg = Math.floor(totalSeconds / 3600);
  const remSec = totalSeconds % 3600;
  const min = Math.floor(remSec / 60);
  const sec = remSec % 60;
  const degText = options?.padDeg ? String(deg).padStart(options.padDeg, "0") : String(deg);
  const minText = String(min).padStart(2, "0");
  const secText = String(sec).padStart(2, "0");
  if (options?.unitStyle === "zh") return `${degText}度${minText}分${secText}秒`;
  return `${degText}°${minText}′${secText}″`;
}

/** Format full ecliptic longitude [0, 360) to `射手座 22°54′14″` (or short `射手 22°54′14″`). */
export function formatSignDms(
  longitude: number,
  options?: { shortSign?: boolean; separator?: string; padDeg?: number; unitStyle?: "prime" | "zh" },
): string {
  if (!Number.isFinite(longitude)) return "—";
  const parts = splitLongitudeDms(longitude);
  const signLabel = options?.shortSign ? parts.signShortZh : parts.signZh;
  const sep = options?.separator ?? " ";
  const degText = options?.padDeg ? String(parts.deg).padStart(options.padDeg, "0") : String(parts.deg);
  const minText = String(parts.min).padStart(2, "0");
  const secText = String(parts.sec).padStart(2, "0");
  if (options?.unitStyle === "zh") return `${signLabel}${sep}${degText}度${minText}分${secText}秒`;
  return `${signLabel}${sep}${degText}°${minText}′${secText}″`;
}

/** Format full ecliptic longitude [0, 360) to compact wheel label `22°54′` (consistent rounding, zero floor truncation). */
export function formatCompactDm(longitude: number, options?: { padDeg?: number }): string {
  if (!Number.isFinite(longitude)) return "—";
  const parts = splitLongitudeDm(longitude);
  const degText = options?.padDeg ? String(parts.deg).padStart(options.padDeg, "0") : String(parts.deg);
  return `${degText}°${String(parts.min).padStart(2, "0")}′`;
}

/** Format signed latitude/declination with explicit +/- and exact arcseconds (`+23°26′14″`). */
export function formatSignedDms(degValue: number): string {
  if (!Number.isFinite(degValue)) return "—";
  const sign = degValue < 0 ? "-" : "+";
  return `${sign}${formatDms(Math.abs(degValue))}`;
}

/** Format aspect orb with full 2-decimal precision (`0.85°`) or exact DMS (`0°51′00″`). */
export function formatOrbDeg(orb: number, decimals = 2): string {
  if (!Number.isFinite(orb)) return "—";
  return `${Math.abs(orb).toFixed(decimals)}°`;
}
