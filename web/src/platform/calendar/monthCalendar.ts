import { Solar } from "lunar-javascript";
import { createNativeTableCache } from "../nativeTableCache";
import { astroYear, displayYear, civilJdnOfYmd, civilMonthDays, formatCivilDate, parseCivilInputDate } from "./civilCalendar";

/**
 * 农历与老黄历共用月历。桌面和 Web 走同一本地历法接口，
 * 服务启动期间或不可达时用随包历法库保留离线阅读。
 */
export interface CalendarDayRow {
  /** YYYY-MM-DD */
  date: string;
  /** 农历日（初一…三十） */
  day: string;
  /** 农历月（正月…腊月/闰月） */
  monthCn: string;
  /** 当日干支（如 甲子） */
  dayGanZi: string;
  /** 当日恰逢节气名（否则空串） */
  jieqi: string;
  /** 0=周日 … 6=周六 */
  dayOfWeek: number;
  birth: string;
  dayInt: number;
  month: string;
  monthInt: number;
  leap: boolean;
  year: string;
  yearJieqi: string;
  monthGanZi: string;
  time: string;
  yearNaying?: string;
  jieqiTime?: string;
  jieqiJdn?: number;
  moonTime?: string;
  moonJdn?: number;
  jiedelta?: string;
  chef?: string;
  qimengYearGua?: string;
}

interface CalendarMonth {
  prevDays: CalendarDayRow[];
  days: CalendarDayRow[];
  nextDays: CalendarDayRow[];
}

function civilWeekday(year: number, month: number, day: number): number {
  const jdn = civilJdnOfYmd(year, month, day);
  return ((jdn + 1) % 7 + 7) % 7; // The civil day numbered 0 is a Monday.
}

function buildMonthDays(year: number, month: number, limit?: number): CalendarDayRow[] {
  const dates = civilMonthDays(year, month).slice(0, limit);
  if (!dates.length) throw Error("Invalid civil calendar month");
  const rows: CalendarDayRow[] = [];
  for (const d of dates) {
    const solar = Solar.fromYmdHms(astroYear(year), month, d, 12, 0, 0);
    const lunar = solar.getLunar();
    const date = formatCivilDate(astroYear(year), month, d);
    const monthCn = lunar.getMonthInChinese();
    const jieqi = lunar.getJieQi() || "";
    const leap = lunar.getMonth() < 0;
    rows.push({
      date,
      birth: `${date} 12:00:00`,
      day: lunar.getDayInChinese(),
      dayInt: lunar.getDay(),
      monthCn,
      month: `${monthCn.replace(/^闰/, "")}月`,
      monthInt: Math.abs(lunar.getMonth()),
      leap,
      year: lunar.getYearInGanZhi(),
      yearJieqi: lunar.getYearInGanZhiExact(),
      monthGanZi: lunar.getMonthInGanZhiExact(),
      dayGanZi: lunar.getDayInGanZhi(),
      time: lunar.getTimeInGanZhi(),
      jieqi,
      jieqiTime: jieqi ? lunar.getJieQiTable()[jieqi]?.toYmdHms() : undefined,
      dayOfWeek: civilWeekday(year, month, d),
    });
  }
  return rows;
}

/** 返回当月整月行 + 上月整月行（供首周补位），与既有月历渲染字段口径一致。 */
export function buildMonthCalendar(year: number, month: number): CalendarMonth {
  const prevYear = month === 1 ? displayYear(astroYear(year) - 1) : year;
  const prevMonth = month === 1 ? 12 : month - 1;
  const days = buildMonthDays(year, month);
  return {
    prevDays: buildMonthDays(prevYear, prevMonth),
    days,
    nextDays: buildMonthDays(month === 12 ? displayYear(astroYear(year) + 1) : year, month === 12 ? 1 : month + 1, 6),
  };
}

export interface CalendarMonthRequest {
  date: string;
  ad: 1 | -1;
  zone: string;
  lon: string;
}

export function calendarMonthRequest(year: number, month: number, params?: { zone?: unknown; longitude?: unknown; lon?: unknown }): CalendarMonthRequest {
  return {
    date: formatCivilDate(astroYear(year), month, 1),
    ad: year < 0 ? -1 : 1,
    zone: String(params?.zone || "+08:00"),
    lon: String(params?.lon ?? params?.longitude ?? "120e00"),
  };
}

function readReferenceDay(value: unknown): CalendarDayRow {
  const row = value as Partial<CalendarDayRow> | null;
  const date = parseCivilInputDate(row?.date);
  const time = row?.birth?.split(" ")[1];
  if (!row || !date || !time || typeof row.leap !== "boolean" ||
    ![row.dayInt, row.monthInt, row.dayOfWeek].every(Number.isInteger) ||
    ![row.year, row.yearJieqi, row.month, row.day, row.monthGanZi, row.dayGanZi, row.time].every((item) => typeof item === "string" && item.length > 0)) {
    throw Error("本地月历日数据不完整");
  }
  const canonicalDate = formatCivilDate(astroYear(date.year), date.month, date.day);
  return {
    ...row as CalendarDayRow,
    date: canonicalDate,
    birth: `${canonicalDate} ${time}`,
    // The service's weekday follows the chart's true-solar JD. The grid and
    // exported weekday follow the printed civil date, independent of its zone.
    dayOfWeek: civilWeekday(date.year, date.month, date.day),
    monthCn: `${row.leap ? "闰" : ""}${row.month!.replace(/月$/, "")}`,
    jieqi: row.jieqi || "",
  };
}

const referenceMonths = createNativeTableCache<CalendarMonthRequest, CalendarMonth>(
  "calendar/month", JSON.stringify, (value, request) => {
    const month = value as { days?: unknown[]; prevDays?: unknown[] } | null;
    if (!Array.isArray(month?.days) || !Array.isArray(month.prevDays)) throw Error("本地月历未返回日期");
    const monthPrefix = request.date.slice(0, -2);
    const rows = month.days.map(readReferenceDay);
    const days = rows.filter((row) => row.date.startsWith(monthPrefix));
    const requested = parseCivilInputDate(request.date)!;
    const expected = civilMonthDays(requested.year, requested.month);
    if (days.length !== expected.length || days.some((row, index) => Number(row.date.slice(-2)) !== expected[index])) {
      throw Error("本地月历的日期范围不完整");
    }
    return {
      days,
      prevDays: month.prevDays.map(readReferenceDay).reverse(),
      nextDays: rows.slice(rows.indexOf(days[days.length - 1]) + 1),
    };
  },
);

export const requestReferenceCalendarMonth = referenceMonths.load;
export const getReferenceCalendarMonth = referenceMonths.get;

export function lunarDayLabel(day: CalendarDayRow): string {
  return day.jieqi || (day.dayInt === 1 ? `${day.leap ? "闰" : ""}${day.month}` : day.day);
}

/** 从 chart.params.date 解析年月（缺省用当天），供月历组件在无后端结果时本地生成。 */
export function monthFromDateParam(date: unknown): { year: number; month: number } {
  const parsed = /^(-?\d{1,6})[-/](\d{1,2})(?:[-/]|$)/.exec(String(date ?? "").trim());
  const y = Number(parsed?.[1]), m = Number(parsed?.[2]);
  const now = new Date();
  return {
    year: Number.isFinite(y) && y ? y : now.getFullYear(),
    month: Number.isFinite(m) && m >= 1 && m <= 12 ? m : now.getMonth() + 1,
  };
}
