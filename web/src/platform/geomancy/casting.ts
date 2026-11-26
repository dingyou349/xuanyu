import { civilInputMomentWallMs, civilYmdExists } from "../calendar/civilCalendar";
import type { DivinationMoment } from "../../renderers/horary/DivinationTimeField";

export type GeomancyCastMode = "random" | "time_seed" | "manual" | "numbers" | "dice" | "coins" | "sand" | "tablets";
export const GEOMANCY_CAST_MODES: { value: GeomancyCastMode; label: string; shortLabel: string }[] = [
  { value: "random", label: "随机起卦", shortLabel: "随机" },
  { value: "time_seed", label: "时间起卦", shortLabel: "时间" },
  { value: "manual", label: "手工指定种子", shortLabel: "手工" },
  { value: "numbers", label: "报数起卦（自报十六数）", shortLabel: "报数" },
  { value: "dice", label: "掷骰子", shortLabel: "掷骰" },
  { value: "coins", label: "抛硬币", shortLabel: "硬币" },
  { value: "sand", label: "沙痕点点", shortLabel: "沙痕" },
  { value: "tablets", label: "掷片", shortLabel: "掷片" },
];

export function geomancyMode(method: unknown): GeomancyCastMode {
  const value = method === "rng" ? "random" : method === "time" ? "time_seed" : method;
  return GEOMANCY_CAST_MODES.some(option => option.value === value) ? value as GeomancyCastMode : "random";
}

/** Reference's YYMMDDHHmm value, folded into the positive 32-bit seed range. */
export function geomancyTimeSeed(moment: DivinationMoment): number | null {
  const date = /^(\d{1,6})[-/](\d{1,2})[-/](\d{1,2})$/.exec(moment.date.trim());
  const time = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(moment.time.trim());
  if (!date || !time) return null;
  const [year, month, day, hour, minute, second] = [Number(date[1]), Number(date[2]), Number(date[3]), Number(time[1]), Number(time[2]), Number(time[3] || 0)];
  if (year < 1 || !civilYmdExists(year, month, day) || hour > 23 || minute > 59 || second > 59) return null;
  return ((year % 100) * 100000000 + month * 1000000 + day * 10000 + hour * 100 + minute) % 2147483647;
}

function zoneMinutes(zone: string): number | null {
  const match = /^([+-])(\d{2}):?(\d{2})$/.exec(zone.trim());
  if (!match) return null;
  const hours = Number(match[2]), minutes = Number(match[3]);
  if (hours > 14 || minutes > 59 || (hours === 14 && minutes !== 0)) return null;
  return (hours * 60 + minutes) * (match[1] === "-" ? -1 : 1);
}

/** Like the reference's DateTime.setZone, changing place retains the wall clock. */
export function geomancyMomentInZone(moment: DivinationMoment, zone: string): DivinationMoment | null {
  if (zoneMinutes(moment.zone) === null || zoneMinutes(zone) === null
      || !Number.isFinite(civilInputMomentWallMs(`${moment.date} ${moment.time}`))) return null;
  return { ...moment, zone };
}
