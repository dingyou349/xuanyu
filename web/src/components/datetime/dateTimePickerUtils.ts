import { astroYear, formatCivilDate, parseCivilInputDate } from "../../platform/calendar/civilCalendar";
import { DI_ZHI, TIAN_GAN } from "../../utils/lunarSolarUtils";

export type DateTimeStepField = "year" | "month" | "day" | "hour" | "minute";

export interface WheelOption {
  label: string;
  value: number;
}

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function localZoneOffset(now: Date): string {
  const offsetMin = -now.getTimezoneOffset();
  const abs = Math.abs(offsetMin);
  return `${offsetMin >= 0 ? "+" : "-"}${pad2(Math.floor(abs / 60))}:${pad2(abs % 60)}`;
}

export function dateText(year: number, month: number, day: number): string {
  return formatCivilDate(astroYear(year), month, day);
}

export function readClock(value: string) {
  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(value.trim());
  if (!match) return null;
  const [hour, minute, second] = [Number(match[1]), Number(match[2]), Number(match[3] || 0)];
  return hour <= 23 && minute <= 59 && second <= 59 ? { hour, minute, second } : null;
}

export function clockText(hour: number, minute: number, second: number): string {
  return `${pad2(hour)}:${pad2(minute)}:${pad2(second)}`;
}

export function readDate(value: string) {
  return /^-?\d{4,5}[-/]\d{1,2}[-/]\d{1,2}$/.test(value.trim()) ? parseCivilInputDate(value) : null;
}

// This local preview table covers 1900-01-31 through 2050. Historical
// birth inputs still go to the real calculation engine without this preview.
export function hasLocalPreview(year: number, month: number, day: number) {
  return year >= 1900 && year <= 2050 && (year !== 1900 || month > 1 || day >= 31);
}

export const rangeItems = (from: number, to: number, suffix: string): WheelOption[] =>
  Array.from({ length: to - from + 1 }, (_, i) => ({ label: `${from + i}${suffix}`, value: from + i }));

export const MONTH_ITEMS: WheelOption[] = rangeItems(1, 12, "月");
export const HOUR_ITEMS: WheelOption[] = rangeItems(0, 23, "时");
export const MINUTE_ITEMS: WheelOption[] = rangeItems(0, 59, "分");

export const LUNAR_YEAR_ITEMS: WheelOption[] = (() => {
  const items: WheelOption[] = [];
  for (let y = 1900; y <= 2050; y++) {
    const yOffset = (y - 4) % 60;
    const gz = `${TIAN_GAN[(yOffset % 10 + 10) % 10]}${DI_ZHI[(yOffset % 12 + 12) % 12]}`;
    items.push({ label: `${y}年 ${gz}`, value: y });
  }
  return items;
})();

export const STEP_BUTTONS: readonly { field: DateTimeStepField; delta: number; label: string; title: string }[] = [
  { field: "year", delta: -1, label: "-1年", title: "减1年" }, { field: "year", delta: 1, label: "+1年", title: "加1年" },
  { field: "month", delta: -1, label: "-1月", title: "减1月" }, { field: "month", delta: 1, label: "+1月", title: "加1月" },
  { field: "day", delta: -1, label: "-1天", title: "减1天" }, { field: "day", delta: 1, label: "+1天", title: "加1天" },
  { field: "hour", delta: -1, label: "-1时", title: "减1小时" }, { field: "hour", delta: 1, label: "+1时", title: "加1小时" },
  { field: "minute", delta: -10, label: "-10分", title: "减10分钟" }, { field: "minute", delta: 10, label: "+10分", title: "加10分钟" },
];

export const SHICHEN_LIST = [
  { name: "子时", range: "23:00-01:00", hour: 0 }, { name: "丑时", range: "01:00-03:00", hour: 2 },
  { name: "寅时", range: "03:00-05:00", hour: 4 }, { name: "卯时", range: "05:00-07:00", hour: 6 },
  { name: "辰时", range: "07:00-09:00", hour: 8 }, { name: "巳时", range: "09:00-11:00", hour: 10 },
  { name: "午时", range: "11:00-13:00", hour: 12 }, { name: "未时", range: "13:00-15:00", hour: 14 },
  { name: "申时", range: "15:00-17:00", hour: 16 }, { name: "酉时", range: "17:00-19:00", hour: 18 },
  { name: "戌时", range: "19:00-21:00", hour: 20 }, { name: "亥时", range: "21:00-23:00", hour: 22 },
] as const;
