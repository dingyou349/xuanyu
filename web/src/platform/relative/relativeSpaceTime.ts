/**
 * 合盘时空转换与中点计算（拆自 relativeMath.ts，零 explicit any）。
 *
 * 原版来源：
 *   astropy/astrostudy/helper.py —— getMiddleDate / getMiddleSpace / splitDegree / convert*To*
 */
import { astroYear, civilJulday, civilRevjul, formatCivilDate } from "../calendar/civilCalendar";

/** Python int(str)：可选正负号 + 十进制整数；非法抛出。 */
export function pyInt(value: unknown): number {
  const text = String(value).trim();
  if (!/^[+-]?\d+$/.test(text)) throw new Error(`invalid literal for int(): ${text}`);
  return Number(text);
}

/** Python round(x)：银行家取整（.5 取偶）。 */
export function pyRound(value: number): number {
  const floor = Math.floor(value);
  const diff = value - floor;
  if (diff > 0.5) return floor + 1;
  if (diff < 0.5) return floor;
  return floor % 2 === 0 ? floor : floor + 1;
}

function expandExponent(text: string): string {
  const match = /^([+-]?)(\d+)(?:\.(\d+))?e([+-]\d+)$/i.exec(text);
  if (!match) return text;
  const [, sign, intPart, fracPart = "", expText] = match;
  const exp = Number(expText);
  const digits = intPart + fracPart;
  const pointAt = intPart.length + exp;
  if (pointAt <= 0) return `${sign}0.${"0".repeat(-pointAt)}${digits}`;
  if (pointAt >= digits.length) return `${sign}${digits}${"0".repeat(pointAt - digits.length)}`;
  return `${sign}${digits.slice(0, pointAt)}.${digits.slice(pointAt)}`;
}

/** Python round(x, ndigits)：按双精度真值十进制展开正确舍入（.5 取偶）。 */
export function pyRoundDigits(value: number, ndigits: number): number {
  if (!Number.isFinite(value)) return value;
  let text = value.toPrecision(17);
  if (/e/i.test(text)) text = expandExponent(text);
  const negative = text.startsWith("-");
  if (negative) text = text.slice(1);
  const [intPart, fracPart = ""] = text.split(".");
  if (fracPart.length <= ndigits) return value;
  const kept = fracPart.slice(0, ndigits);
  const next = fracPart.charCodeAt(ndigits) - 48;
  const rest = fracPart.slice(ndigits + 1);
  let roundUp = false;
  if (next > 5) roundUp = true;
  else if (next === 5) {
    if (/[1-9]/.test(rest)) roundUp = true;
    else roundUp = (kept.length > 0 ? kept.charCodeAt(kept.length - 1) - 48 : intPart.charCodeAt(intPart.length - 1) - 48) % 2 === 1;
  }
  let digits = intPart + kept;
  if (roundUp) {
    digits = String(BigInt(digits) + 1n).padStart(digits.length, "0");
  }
  const cut = digits.length - ndigits;
  const out = Number(`${digits.slice(0, cut) || "0"}.${digits.slice(cut) || "0"}`);
  return negative ? -out : out;
}

/** Python int(x)：向零截断。 */
export const pyTrunc = (value: number): number => Math.trunc(value);
/** Python '%02d'。 */
const pad2 = (value: number): string => String(Math.abs(value)).padStart(2, "0");

function splitDegree(degree: number): [number, number] {
  const deg = Math.trunc(degree);
  let minute = pyRound((degree - deg) * 60);
  let degOut = deg;
  if (minute >= 60) {
    degOut += 1;
    minute -= 60;
  } else if (minute <= -60) {
    degOut -= 1;
    minute += 60;
  }
  return [degOut, minute];
}

function minutesOf(text: string | undefined): number {
  if (!text) return 0;
  return /^[+-]?\d+$/.test(text.trim()) ? Number(text.trim()) : 0;
}

export function convertLatStrToDegree(lat: unknown): number {
  if (typeof lat === "number") return lat;
  const latstr = String(lat).toLowerCase();
  if (!latstr.includes("n") && !latstr.includes("s")) {
    const value = Number(latstr.trim() === "" ? NaN : latstr);
    return Number.isFinite(value) ? value : 0.0;
  }
  let positive = 1;
  let parts = latstr.split("n");
  if (parts.length === 1) {
    parts = latstr.split("s");
    positive = -1;
  }
  const min = minutesOf(parts[1]);
  const deg = pyInt(parts[0]!.trim());
  return (deg + min / 60.0) * positive;
}

export function convertLonStrToDegree(lon: unknown): number {
  if (typeof lon === "number") return lon;
  const lonstr = String(lon).toLowerCase();
  if (!lonstr.includes("e") && !lonstr.includes("w")) {
    const value = Number(lonstr.trim() === "" ? NaN : lonstr);
    return Number.isFinite(value) ? value : 0.0;
  }
  let positive = 1;
  let parts = lonstr.split("e");
  if (parts.length === 1) {
    parts = lonstr.split("w");
    positive = -1;
  }
  const min = minutesOf(parts[1]);
  const deg = pyInt(parts[0]!.trim());
  return (deg + min / 60.0) * positive;
}

function convertLatToStr(degree: number): string {
  const [deg, minute] = splitDegree(degree);
  const latdeg = deg >= 0 ? deg : -deg;
  const latmin = minute >= 0 ? minute : -minute;
  const dir = deg >= 0 ? "n" : "s";
  return String(latdeg) + dir + (latmin >= 10 ? String(latmin) : "0" + String(latmin));
}

function convertLonToStr(degree: number): string {
  const [deg, minute] = splitDegree(degree);
  const londeg = deg >= 0 ? deg : -deg;
  const lonmin = minute >= 0 ? minute : -minute;
  const dir = deg >= 0 ? "e" : "w";
  return String(londeg) + dir + (lonmin >= 10 ? String(lonmin) : "0" + String(lonmin));
}

function zoneHours(z: unknown): number {
  try {
    const s = String(z !== undefined && z !== null ? z : "+00:00").trim();
    const sign = s.startsWith("-") ? -1.0 : 1.0;
    const hp = (s.replace(/^[+-]/, "").split(":").concat(["0"])).slice(0, 2);
    const h = Number(hp[0]);
    const m = Number(hp[1]);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return 0.0;
    return sign * (h + m / 60.0);
  } catch {
    return 0.0;
  }
}

function dateTimeParts(d: unknown, t: unknown): [number, number, number, number, number] {
  const ds = String(d).trim();
  const neg = ds.startsWith("-");
  const p = ds.replace(/^-/, "").split("-").flatMap((chunk) => chunk.split("/"));
  const tp = String(t).split(":").concat(["0", "0"]).slice(0, 3);
  return [
    pyInt(p[0]) * (neg ? -1 : 1),
    pyInt(p[1]),
    pyInt(p[2]),
    pyInt(tp[0]),
    pyInt(tp[1]),
  ];
}

export interface MiddleDateResult {
  date: string;
  time: string;
  zone: unknown;
}

export function middleDate(
  date1: unknown, time1: unknown, date2: unknown, time2: unknown, zone1?: unknown, zone2?: unknown,
): MiddleDateResult {
  const [y1, m1, d1, hh1, mi1] = dateTimeParts(date1, time1);
  const [y2, m2, d2, hh2, mi2] = dateTimeParts(date2, time2);
  const z1 = zoneHours(zone1);
  const z2 = zoneHours(zone2);
  const jd1 = civilJulday(astroYear(y1), m1, d1, hh1 + mi1 / 60.0 - z1);
  const jd2 = civilJulday(astroYear(y2), m2, d2, hh2 + mi2 / 60.0 - z2);
  let jdm = (jd1 + jd2) / 2.0 + z1 / 24.0;
  jdm = pyRound(jdm * 1440.0) / 1440.0;
  let [year, month, day, ut] = civilRevjul(jdm);
  let hh = pyTrunc(ut + 1e-6);
  let mi = pyTrunc(pyRound((ut - hh) * 60.0));
  if (mi === 60) {
    [year, month, day, ut] = civilRevjul(jdm + 30.0 / 86400.0);
    hh = pyTrunc(ut + 1e-6);
    mi = 0;
  }
  return {
    date: formatCivilDate(year, month, day, "/"),
    time: `${pad2(hh)}:${pad2(mi)}`,
    zone: zone1,
  };
}

export interface MiddleSpaceResult {
  lat: string;
  lon: string;
}

export function middleSpace(lat1: unknown, lon1: unknown, lat2: unknown, lon2: unknown): MiddleSpaceResult {
  const latdeg1 = convertLatStrToDegree(lat1);
  const londeg1 = convertLonStrToDegree(lon1);
  const latdeg2 = convertLatStrToDegree(lat2);
  const londeg2 = convertLonStrToDegree(lon2);
  const latdeg = (latdeg1 + latdeg2) / 2;
  const d = ((londeg2 - londeg1 + 540.0) % 360.0) - 180.0;
  const londeg = ((londeg1 + d / 2.0 + 540.0) % 360.0) - 180.0;
  return { lat: convertLatToStr(latdeg), lon: convertLonToStr(londeg) };
}
