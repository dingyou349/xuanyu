import {
  astroYear,
  displayYear,
  civilLastDayOfMonth,
  civilPartsFromWallMs,
  civilWallMs,
  civilYmdExists,
  formatCivilDate,
  parseCivilInputDate,
} from "../calendar/civilCalendar";

export { chartZoneCurrentCivil } from "./civilZone";

/**
 * 跨技法共享民用历步进工具（支持公元前与 1582 儒略/格里历切换，不依赖宿主 DST）。
 */
export type CivilStep = "1m" | "4m" | "5m" | "10m" | "15m" | "30m" | "1h" | "2h" | "1d" | "1mo" | "1y";
export type AstroCivilStep = CivilStep;
export type CivilTime = { date: string; time: string };
export type AstroCivilTime = CivilTime;
export type DivinationMoment = { date: string; time: string; zone: string };
export type TimePlaceValue = DivinationMoment & {
  longitude?: string | number;
  latitude?: string | number;
  cityName: string;
};

/** 解析完整可编辑民用时间戳，不依赖宿主时区。 */
export function parseCivilTime(value: string): CivilTime {
  const match = /^\s*([+-]?\d{1,6}[-/]\d{1,2}[-/]\d{1,2})\s+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?\s*$/.exec(value);
  const date = match && parseCivilInputDate(match[1]);
  const hour = Number(match?.[2]);
  const minute = Number(match?.[3]);
  const second = Number(match?.[4] ?? 0);
  if (!date || hour > 23 || minute > 59 || second > 59) {
    throw Error("日期或时间无效，请输入 YYYY-MM-DD HH:mm:ss");
  }
  const pad = (n: number) => String(n).padStart(2, "0");
  const year = (date.year < 0 ? "-" : "") + String(Math.abs(date.year)).padStart(4, "0");
  return {
    date: `${year}-${pad(date.month)}-${pad(date.day)}`,
    time: `${pad(hour)}:${pad(minute)}:${pad(second)}`,
  };
}

export function shiftCivilTime(date: string, time: string, step: CivilStep, direction: 1 | -1): CivilTime {
  const d = /^(-?\d{4,6})[-/](\d{1,2})[-/](\d{1,2})$/.exec(date.trim());
  const t = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(time.trim());
  if (!d || !t || (direction !== 1 && direction !== -1)) {
    throw Error("输入日期或时间格式无效");
  }
  const year = Number(d[1]);
  const month = Number(d[2]);
  const day = Number(d[3]);
  const hour = Number(t[1]);
  const minute = Number(t[2]);
  const second = Number(t[3] || 0);
  if (Math.abs(year) > 999999 || !civilYmdExists(year, month, day) || hour > 23 || minute > 59 || second > 59) {
    throw Error("输入日期或时间在民用历无效");
  }
  let wall = civilWallMs(year, month, day, hour, minute, second);
  if (step === "1mo" || step === "1y") {
    let ay = astroYear(year);
    let mm = month;
    if (step === "1mo") {
      const total = ay * 12 + (month - 1) + direction;
      ay = Math.floor(total / 12);
      mm = ((total % 12) + 12) % 12 + 1;
    } else {
      ay += direction;
    }
    const yy = displayYear(ay);
    let dd = Math.min(day, civilLastDayOfMonth(yy, mm));
    if (yy === 1582 && mm === 10 && dd >= 5 && dd <= 14) dd = direction > 0 ? dd + 10 : 4;
    wall = civilWallMs(yy, mm, dd, hour, minute, second);
  } else {
    const units: Record<string, number> = {
      "1m": 1, "4m": 4, "5m": 5, "10m": 10, "15m": 15, "30m": 30, "1h": 60, "2h": 120, "1d": 1440,
    };
    if (!(step in units)) throw Error("不支持的时间微调步长");
    wall += direction * units[step] * 60000;
  }
  const result = civilPartsFromWallMs(wall);
  if (!result || Math.abs(result.year) > 999999) throw Error("日期超出有效年份范围");
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    date: formatCivilDate(astroYear(result.year), result.month, result.day),
    time: `${pad(result.hour)}:${pad(result.minute)}:${pad(result.second)}`,
  };
}

export function parseAstroCivilTime(value: string): CivilTime {
  return parseCivilTime(value);
}

export function shiftAstroCivilTime(date: string, time: string, step: CivilStep, direction: 1 | -1): CivilTime {
  return shiftCivilTime(date, time, step, direction);
}
