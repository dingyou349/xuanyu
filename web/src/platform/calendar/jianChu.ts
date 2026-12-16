import { Solar } from 'lunar-javascript';
import { DIZHI, JIANCHU_12, JIANCHU_JX } from '../fengshui/fengshuiData.js';
import { dayCourse } from '../fengshui/zeri.js';
import { parseCivilInputDate } from './civilCalendar';
import { isLunarJsYearReliable } from '../zeri/lunarDomainGuard.js';
import { parseZoneHours } from '../zeri/beijingTimeShift.js';

type JianChuTone = 'good' | 'bad' | 'neutral';
export type JianChuValue = { name: string; idx: number; jx: JianChuTone };
export type JianChuMark = JianChuValue & { isDay: boolean; title: string };
export type JianChuChart = { monthZhi: string; day: JianChuValue | null; hour: JianChuValue | null };
export type JianChuRing = JianChuChart & { dayZhi: string; byZhi: Record<string, JianChuMark> };
type Pillars = { month?: string; day?: string; time?: string };

const toneText = { good: '吉', bad: '凶', neutral: '平' };
const branchOf = (pillar?: string) => String(pillar ?? '').slice(-1);

function monthZhiAtEndOfLocalDay(solar: ReturnType<typeof Solar.fromYmd>, tzHours: number): string {
  const end = Solar.fromYmdHms(solar.getYear(), solar.getMonth(), solar.getDay(), 23, 59, 59);
  const lib = Solar.fromJulianDay(end.getJulianDay() + (8 - tzHours) / 24);
  if (!isLunarJsYearReliable(lib.getYear())) return '';
  return lib.getLunar().getMonthZhiExact();
}

function jianChuOf(start: string | undefined, end: string | undefined): JianChuValue | null {
  const from = DIZHI.indexOf(branchOf(start));
  const to = DIZHI.indexOf(branchOf(end));
  if (from < 0 || to < 0) return null;
  const idx = (to - from + 12) % 12;
  const name = JIANCHU_12[idx];
  return { name, idx, jx: JIANCHU_JX[name as keyof typeof JIANCHU_JX] as JianChuTone };
}

/** Compare the chart's day pillar to the almanac's civil day on either side of midnight (in the chart's local timezone). */
function matchingDayCourse(ganzhi: Pillars, dateStr?: string, zone?: string | number) {
  const date = parseCivilInputDate(String(dateStr ?? '').trim().split(/[ T]/)[0]);
  if (!date || !ganzhi.day || !isLunarJsYearReliable(date.year)) return null;
  const parsedTz = zone !== undefined && zone !== null && `${zone}` !== '' ? parseZoneHours(zone) : 8;
  const tz = Number.isFinite(parsedTz) && Math.abs(parsedTz) <= 16 ? parsedTz : 8;
  try {
    const base = Solar.fromYmd(date.year, date.month, date.day);
    const monthZhi = branchOf(ganzhi.month);
    const nextMonthZhi = DIZHI[(DIZHI.indexOf(monthZhi) + 1) % 12];
    for (const offset of [0, 1, -1]) {
      const candidate = offset === 0 ? base : base.next(offset);
      const year = candidate.getYear();
      if (!isLunarJsYearReliable(year)) continue;
      if (tz === 8) {
        const result = dayCourse(year, candidate.getMonth(), candidate.getDay());
        if (result.dayGanZhi !== ganzhi.day) continue;
        return !monthZhi || result.monthZhi === monthZhi || result.monthZhi === nextMonthZhi ? result : null;
      }
      const lunar = candidate.getLunar();
      if (lunar.getDayInGanZhi() !== `${ganzhi.day}`) continue;
      const localMonthZhi = monthZhiAtEndOfLocalDay(candidate, tz);
      if (!localMonthZhi) return null;
      if (monthZhi && localMonthZhi !== monthZhi && localMonthZhi !== nextMonthZhi) return null;
      const dayVal = jianChuOf(localMonthZhi, ganzhi.day);
      return dayVal ? { monthZhi: localMonthZhi, dayGanZhi: ganzhi.day, jianChu: dayVal } : null;
    }
  } catch {
    return null;
  }
  return null;
}

function jianChuOfChart(ganzhi?: Pillars | null, dateStr?: string, zone?: string | number): JianChuChart {
  const pillars = ganzhi ?? {};
  const civil = matchingDayCourse(pillars, dateStr, zone);
  const monthZhi = civil?.monthZhi ?? branchOf(pillars.month);
  const day = civil
    ? { ...civil.jianChu, idx: JIANCHU_12.indexOf(civil.jianChu.name) } as JianChuValue
    : jianChuOf(monthZhi, pillars.day);
  return { monthZhi, day, hour: jianChuOf(pillars.day, pillars.time) };
}

export function jianChuText(value?: JianChuValue | null): string {
  return value ? `${value.name}（${toneText[value.jx]}）` : '—';
}

export function jianChuRing(ganzhi?: Pillars | null, dateStr?: string, zone?: string | number): JianChuRing | null {
  const chart = jianChuOfChart(ganzhi, dateStr, zone);
  if (!DIZHI.includes(chart.monthZhi)) return null;
  const dayZhi = branchOf(ganzhi?.day);
  const byZhi = Object.fromEntries(DIZHI.map((branch: string) => {
    const item = jianChuOf(chart.monthZhi, branch)!;
    const isDay = branch === dayZhi;
    return [branch, { ...item, isDay, title: `${branch} 值${jianChuText(item)}${isDay ? ' · 今日日值' : ''}` }];
  }));
  return { ...chart, dayZhi, byZhi };
}

export function formatJianChuLines(value?: Pick<JianChuChart, 'day' | 'hour'> | null): string[] {
  if (!value?.day && !value?.hour) return [];
  return [`十二建星：日值${jianChuText(value.day)}、时值${jianChuText(value.hour)}（日值以节气月建起建顺数日支，交节当日按新月建；时值以日支为建顺数时支）`];
}
