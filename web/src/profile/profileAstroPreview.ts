import { Solar } from "lunar-javascript";
import { getZodiacSign } from "./profileManager";

export interface ProfileAstroPreview {
  valid: boolean;
  zodiac: string;
  shengxiao: string;
  lunarText: string;
  baziPillars: [string, string, string, string];
  baziLine: string;
  trueSolarOffsetMin: number;
  trueSolarTime: string;
}

function parseZoneHours(zone: string): number {
  const m = /^([+-])(\d{2}):(\d{2})$/.exec(zone.trim());
  if (!m) return 8;
  const sign = m[1] === "-" ? -1 : 1;
  return sign * (Number(m[2]) + Number(m[3]) / 60);
}

/** Equation of time approximation (minutes) for display telemetry only. */
function approxEquationOfTimeMinutes(dayOfYear: number): number {
  const b = (2 * Math.PI * (dayOfYear - 81)) / 364;
  return 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
}

const pad2 = (n: number) => String(n).padStart(2, "0");

/**
 * Zero-latency local preview of Lunar calendar date, Four Pillars (八字),
 * Western solar sign, and longitude/EoT true solar time offset.
 */
export function computeProfileAstroPreview(params: {
  date: string;
  time: string;
  longitude: number;
  zone: string;
  isDst?: boolean;
}): ProfileAstroPreview | null {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec((params.date || "").trim());
  if (!dateMatch) return null;
  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);
  const timeMatch = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec((params.time || "12:00:00").trim());
  const hour = timeMatch ? Number(timeMatch[1]) : 12;
  const minute = timeMatch ? Number(timeMatch[2]) : 0;
  const second = timeMatch && timeMatch[3] ? Number(timeMatch[3]) : 0;

  try {
    const zoneHours = parseZoneHours(params.zone || "+08:00");
    const stdMeridian = zoneHours * 15;
    const lon = Number.isFinite(params.longitude) ? params.longitude : stdMeridian;
    const startOfYear = Date.UTC(year, 0, 1);
    const currentUtc = Date.UTC(year, month - 1, day);
    const dayOfYear = Math.floor((currentUtc - startOfYear) / 86_400_000) + 1;

    const dstOffsetMin = params.isDst ? -60 : 0;
    const lonOffsetMin = (lon - stdMeridian) * 4;
    const eotMin = approxEquationOfTimeMinutes(dayOfYear);
    const totalOffsetMin = Math.round(lonOffsetMin + eotMin + dstOffsetMin);

    const baseDate = new Date(year, month - 1, day, hour, minute, second);
    const solarAdjusted = new Date(baseDate.getTime() + totalOffsetMin * 60_000);
    const trueSolarTime = `${pad2(solarAdjusted.getHours())}:${pad2(solarAdjusted.getMinutes())}`;

    const solar = Solar.fromYmdHms(
      year,
      month,
      day,
      hour,
      minute,
      second,
    );
    const lunar = solar.getLunar();
    const eightChar = lunar.getEightChar();
    const pillars: [string, string, string, string] = [
      eightChar.getYear(),
      eightChar.getMonth(),
      eightChar.getDay(),
      eightChar.getTime(),
    ];
    const lunarMonth = lunar.getMonthInChinese();
    const lunarDay = lunar.getDayInChinese();
    const shengxiao = lunar.getYearShengXiao();
    const lunarText = `${lunar.getYearInGanZhi()}年 ${lunarMonth}月${lunarDay}`;

    return {
      valid: true,
      zodiac: getZodiacSign(params.date),
      shengxiao,
      lunarText,
      baziPillars: pillars,
      baziLine: pillars.join(" "),
      trueSolarOffsetMin: totalOffsetMin,
      trueSolarTime,
    };
  } catch {
    return null;
  }
}
