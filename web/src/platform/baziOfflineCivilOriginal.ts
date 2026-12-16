/**
 * Faithful civil-time input rules from Windows astro-study baziLunarLocal.js:
 * parseDateTime (249-261), parseGeoDegrees (226-247),
 * applyApparentSolarTime (297-335), dateStrSafe.parseDateParts (10-26).
 * Only the PC lunar-javascript reliable domain (AD 1..9999) is supported by
 * the Web fallback; BCE and future dates require the Rust ephemeris backend.
 */
export type BaziCivilParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

export interface BaziCivilTimeParams {
  date?: unknown;
  time?: unknown;
  timeAlg?: unknown;
  lon?: unknown;
  gpsLon?: unknown;
  longitude?: unknown;
  latitude?: unknown;
  zone?: unknown;
  [key: string]: unknown;
}

export function parseBaziDisplayDate(input: unknown): Pick<BaziCivilParts, "year" | "month" | "day"> {
  const str = String(input ?? "").trim().split(" ")[0].replace(/\//g, "-");
  const match = /^(-?)(\d{1,5})-(\d{1,2})-(\d{1,2})$/.exec(str);
  if (!match) throw new Error("invalid bazi date");
  const year = (match[1] === "-" ? -1 : 1) * Number(match[2]);
  const month = Number(match[3]);
  const day = Number(match[4]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    throw new Error("Invalid Bazi civil date");
  }
  return { year, month, day };
}

export function parseBaziCivilTime(params: BaziCivilTimeParams | null | undefined): BaziCivilParts {
  const { year, month, day } = parseBaziDisplayDate(params?.date);
  // Reference baziLunarLocal.js: lunar-javascript 1..9999 only.
  if (year < 1 || year > 9999) {
    throw new Error(`公元 1~9999 年之外(输入 ${year} 年)的农历/干支需走星历实算路径,本地速算不适用`);
  }
  const parts = String(params?.time || "00:00:00").split(":").map(Number);
  const hour = Number.isFinite(parts[0]) ? parts[0]! : 0;
  const minute = Number.isFinite(parts[1]) ? parts[1]! : 0;
  const second = Number.isFinite(parts[2]) ? parts[2]! : 0;
  // In the PC, timeAlg=0/3 normalizes 24:00 via Date before Lunar Solar.
  const solarNormalization = Number(params?.timeAlg) === 0 || Number(params?.timeAlg) === 3;
  if (
    !Number.isFinite(hour) || hour < 0 || hour > (solarNormalization ? 24 : 23)
    || !Number.isFinite(minute) || minute < 0 || minute > 59
    || !Number.isFinite(second) || second < 0 || second > 59
  ) {
    throw new Error(hour < 0 || hour > 23 ? `wrong hour ${hour}` : "Invalid Bazi civil time");
  }
  const gregorian = year > 1582 || (year === 1582 && (month > 10 || (month === 10 && day >= 15)));
  const gap = year === 1582 && month === 10 && day >= 5 && day <= 14;
  const leap = year % 4 === 0 && (!gregorian || year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (gap) throw new Error(`wrong solar year ${year} month ${month} day ${day}`);
  if (day > daysInMonth[month - 1]!) throw new Error("Invalid Bazi civil date");
  return { year, month, day, hour, minute, second };
}

export function parseBaziLongitude(value: unknown): number | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value === "number") return Number.isFinite(value) && Math.abs(value) <= 180 ? value : null;
  const str = String(value).trim().toLowerCase();
  const compass = str.match(/^(\d+(?:\.\d+)?)([ewns])(?:(\d+(?:\.\d+)?))?$/);
  if (compass) {
    const deg = Number(compass[1]);
    const min = Number(compass[3] || 0);
    const sign = compass[2] === "w" || compass[2] === "s" ? -1 : 1;
    const v = sign * (deg + min / 60);
    return Number.isFinite(v) && Math.abs(v) <= 180 ? v : null;
  }
  const n = Number(str);
  return str !== "" && Number.isFinite(n) && Math.abs(n) <= 180 ? n : null;
}

export function parseBaziZoneHours(value: unknown): number {
  if (typeof value === "number") return value;
  if (value === undefined || value === null || value === "") return 8;
  const str = String(value);
  const match = /^([+-]?)(\d{1,2})(?::?(\d{2}))?/.exec(str);
  if (match) return (match[1] === "-" ? -1 : 1) * (Number(match[2]) + Number(match[3] || 0) / 60);
  const fallback = Number(str);
  return Number.isFinite(fallback) ? fallback : 8;
}

export function makeBaziUtcDate(parts: BaziCivilParts): Date {
  const date = new Date(0);
  date.setUTCFullYear(parts.year, parts.month - 1, parts.day);
  date.setUTCHours(parts.hour, parts.minute, parts.second, 0);
  return date;
}

export function adjustBaziSolarParts(
  input: BaziCivilParts,
  params: BaziCivilTimeParams | null | undefined,
  equationOfTime: (utcMs: number) => number,
): BaziCivilParts {
  const alg = Number(params?.timeAlg);
  if (alg !== 0 && alg !== 3) return input;
  const longitude = parseBaziLongitude(params?.lon) ?? parseBaziLongitude(params?.gpsLon);
  if (longitude === null) return input;
  const zone = parseBaziZoneHours(params?.zone);
  const wall = makeBaziUtcDate(input);
  const utcMs = wall.getTime() - zone * 3600000;
  const longitudeSeconds = (longitude - zone * 15) * 4 * 60;
  const eotSeconds = alg === 0 ? equationOfTime(utcMs) * 60 : 0;
  const adjusted = new Date(wall.getTime() + Math.round(longitudeSeconds + eotSeconds) * 1000);
  return {
    year: adjusted.getUTCFullYear(),
    month: adjusted.getUTCMonth() + 1,
    day: adjusted.getUTCDate(),
    hour: adjusted.getUTCHours(),
    minute: adjusted.getUTCMinutes(),
    second: adjusted.getUTCSeconds(),
  };
}
