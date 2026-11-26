/**
 * 六爻起课农历：对齐星阙 Java 核心 `/nongli/time`。
 *
 * - 真太阳时 = 经度时差 + 均时差，平太阳时只使用经度时差；均时差逐字复刻
 *   `RealSunTimeOffset.equationOfTimeMinutes`（注意参考实现用 y²、y⁴ 而非标准式的 y、y²，
 *   这是参考侧既有行为，必须原样保留）。
 * - 农历四柱：年=正月初一口径，yearJieqi=立春精确时刻口径，月柱=节气精确时刻，
 *   日柱=23:00 日界（after23NewDay），时干=晚子时开关。
 */
import { Solar } from "lunar-javascript";
import type { LiuyaoNongli } from "./adapter";

import { referenceEquationOfTimeMinutes } from "../calendar/solarTime";
const STEMS = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
const BRANCHES = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];

export interface LiuyaoNongliParams {
  date?: string;
  time?: string;
  zone?: string;
  lon?: string | number;
  lat?: string | number;
  timeAlg?: number | string;
  after23NewDay?: number | boolean;
  lateZiHourUseNextDay?: number | boolean;
}

/** Java `RealSunTimeOffset.equationOfTimeMinutes` 的逐字移植（含参考式 y²/y⁴ 项）。 */
export const equationOfTimeMinutes = referenceEquationOfTimeMinutes;

/** Java `RealSunTimeOffset.getBaseLonByZone`：±HH:MM（或数值时区）→ 基准经度。 */
export function baseLonByZone(zone: string | number | undefined): number {
  if (typeof zone === "number") return zone * 15;
  const text = String(zone ?? "");
  if (text.length < 2) return 0;
  const sign = text[0] === "-" ? -1 : 1;
  const body = text[0] === "+" || text[0] === "-" ? text.slice(1) : text;
  const [h, m] = body.split(":");
  const hours = Number.parseInt(h || "0", 10) || 0;
  const minutes = Number.parseInt(m || "0", 10) || 0;
  return sign * (hours + minutes / 60) * 15;
}

/** Java `PositionUtility.convertLonStrToDegree`：116e24 / 116w24 / 116.4。 */
export function lonToDegree(lon: string | number | undefined): number {
  if (typeof lon === "number") return lon;
  const text = String(lon ?? "").trim();
  const m = text.match(/^(-?\d+(?:\.\d+)?)\s*([ewEW])?\s*(\d+(?:\.\d+)?)?$/);
  if (!m) return Number.parseFloat(text) || 0;
  const deg = Number.parseFloat(m[1]);
  const minutes = m[3] ? Number.parseFloat(m[3]) : 0;
  const value = Math.abs(deg) + minutes / 60;
  const west = (m[2] || "").toLowerCase() === "w" || deg < 0;
  return west ? -value : value;
}

/** Java `DateTimeUtility.getDateNum` 的 JD 等价式（本地钟面时刻 → JD）。 */
export function julianDay(date: string, time: string, zone: string): number {
  const [y, m, d] = String(date || "").split("-").map(Number);
  const [hh, mm, ss] = String(time || "00:00:00").split(":").map(Number);
  const base = baseLonByZone(zone) / 15; // 时区小时（含分钟）
  const utc = Date.UTC(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, ss || 0) - base * 3600000;
  return utc / 86400000 + 2440587.5;
}

export function realSunOffsetSeconds(date: string, time: string, zone: string, lon: string | number): number {
  const jd = julianDay(date, time, zone);
  const lonDeg = lonToDegree(lon);
  const lonDeltaSeconds = (lonDeg - baseLonByZone(zone)) * 240;
  return Math.round(lonDeltaSeconds + equationOfTimeMinutes(jd) * 60);
}

/** 参考端平太阳时只按时区中央经线与所在地经度之差修正。 */
export function meanSunOffsetSeconds(zone: string, lon: string | number): number {
  return Math.round((lonToDegree(lon) - baseLonByZone(zone)) * 240);
}

function shiftDateTime(date: string, time: string, seconds: number): { date: string; time: string } {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm, ss] = time.split(":").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, ss || 0) + seconds * 1000);
  const pad = (v: number) => String(v).padStart(2, "0");
  return {
    date: `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`,
    time: `${pad(dt.getUTCHours())}:${pad(dt.getUTCMinutes())}:${pad(dt.getUTCSeconds())}`,
  };
}

function hourBranchIndex(hour: number): number {
  return Math.floor(((hour + 1) % 24) / 2);
}

function stemIndexOf(gz: string): number {
  return STEMS.indexOf(String(gz || "").charAt(0));
}

/** 五鼠遁：日干 + 时支 → 时干。 */
function timeGanZhi(dayGz: string, hour: number): string {
  const stem = stemIndexOf(dayGz);
  const branch = hourBranchIndex(hour);
  if (stem < 0) return "";
  return STEMS[((stem % 5) * 2 + branch) % 10] + BRANCHES[branch];
}

export function buildLiuyaoNongli(params: LiuyaoNongliParams): LiuyaoNongli | null {
  const dateStr = String(params.date || "").replace(/\//g, "-");
  const timeStr = String(params.time || "00:00:00");
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return null;
  const zone = String(params.zone || "+08:00");
  const [hh, mm, ss] = timeStr.split(":").map(Number);
  if (hh === undefined || hh === null || Number.isNaN(hh)) return null;

  const timeAlg = Number(params.timeAlg ?? 0);
  const lon = params.lon ?? 120;
  const trueSolar = shiftDateTime(dateStr, timeStr, realSunOffsetSeconds(dateStr, timeStr, zone, lon));
  // 参考端 2（春分定卯时）实际按直接时间计算；3 为平太阳时，未知值回退真太阳时。
  const direct = timeAlg === 1 || timeAlg === 2;
  const adjusted = direct ? { date: dateStr, time: timeStr }
    : timeAlg === 3 ? shiftDateTime(dateStr, timeStr, meanSunOffsetSeconds(zone, lon))
      : trueSolar;
  const [ay, am, ad] = adjusted.date.split("-").map(Number);
  const [ah, ami, as] = adjusted.time.split(":").map(Number);

  const lunar = Solar.fromYmdHms(ay, am, ad, ah, ami, as).getLunar();
  const after23 = params.after23NewDay === undefined ? true : Number(params.after23NewDay) !== 0;
  const lateZiNext = params.lateZiHourUseNextDay === undefined ? true : Number(params.lateZiHourUseNextDay) !== 0;

  const yearGz = lunar.getYearInGanZhi();
  const yearJieqi = lunar.getYearInGanZhiExact();
  const monthGz = lunar.getMonthInGanZhiExact();
  const dayGz = after23 ? lunar.getDayInGanZhiExact() : lunar.getDayInGanZhiExact2();
  // 时干开关独立于日柱换日开关：晚子时可使用次日日干或当日日干。
  const timeDayGz = ah === 23
    ? (lateZiNext ? lunar.getDayInGanZhiExact() : lunar.getDayInGanZhiExact2())
    : dayGz;
  const timeGz = timeGanZhi(timeDayGz, ah);
  const monthNum = lunar.getMonth();

  return {
    year: yearGz,
    yearGanZi: yearGz,
    yearGZByLunar: yearGz,
    yearJieqi,
    monthGanZi: monthGz,
    dayGanZi: dayGz,
    timeGanZi: timeGz,
    hourGanZi: timeGz,
    monthInt: Math.abs(monthNum),
    dayInt: lunar.getDay(),
    time: timeGz,
    jieqi: lunar.getJieQi() || (null as unknown as string),
    leap: monthNum < 0,
    // 参考服务的平太阳时结果中，birth 仍是展示用真太阳时；干支取上面的平太阳时。
    birth: `${direct ? dateStr : trueSolar.date} ${(direct ? timeStr : trueSolar.time).slice(0, 8)}`,
    solarTime: `${trueSolar.date} ${trueSolar.time.slice(0, 8)}`,
    clockTime: `${dateStr} ${timeStr.slice(0, 8)}`,
    date: adjusted.date,
  } as LiuyaoNongli;
}
