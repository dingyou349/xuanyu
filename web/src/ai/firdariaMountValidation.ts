import { civilInputDateKey, civilJdnOfYmd, parseCivilInputDate } from '../platform/calendar/civilCalendar';

type Data = Record<string, unknown>;
const asRec = (value: unknown): Data => value && typeof value === 'object' && !Array.isArray(value) ? (value as Data) : {};
const SUBS = ['Sun', 'Venus', 'Mercury', 'Moon', 'Saturn', 'Jupiter', 'Mars'];
const DAY = [...SUBS, 'North Node', 'South Node'];
const NIGHT = ['Moon', 'Saturn', 'Jupiter', 'Mars', 'North Node', 'South Node', 'Sun', 'Venus', 'Mercury'];
const YEARS: Record<string, number> = { Sun: 10, Venus: 8, Mercury: 13, Moon: 9, Saturn: 11, Jupiter: 12, Mars: 7, 'North Node': 3, 'South Node': 2 };
const TROPICAL_YEAR_DAYS = 365.2421904;

function dateNumber(value: unknown): number {
  const parsed = parseCivilInputDate(value);
  return parsed ? civilJdnOfYmd(parsed.year, parsed.month, parsed.day) : NaN;
}

/** Reject incomplete or cross-source predictive rows instead of mounting placeholder data. */
export function validateFirdariaMount(result: Data, requested: Data): void {
  const periods = asRec(result?.predictives).firdaria;
  const day = asRec(result?.chart).isDiurnal ?? result?.isDiurnal;
  const sequence = day === true ? DAY : day === false ? NIGHT : null;
  const birth = dateNumber(civilInputDateKey(requested?.date, requested?.ad));
  let previous = -Infinity;
  let first = NaN;
  let elapsed = 0;
  if (!sequence || !Number.isFinite(birth) || !Array.isArray(periods) || periods.length !== sequence.length) {
    throw Error('法达星限不完整或缺少真实昼夜盘');
  }
  for (let i = 0; i < sequence.length; i++) {
    const main = sequence[i];
    const period = asRec(periods[i]);
    const index = SUBS.indexOf(main);
    const subs = index < 0 ? [main] : SUBS.map((_, offset) => SUBS[(index + offset) % SUBS.length]);
    if (period.mainDirect !== main || !Array.isArray(period.subDirect) || period.subDirect.length !== subs.length) {
      throw Error('法达星限主期或子期不完整');
    }
    for (let j = 0; j < subs.length; j++) {
      const sub = asRec(period.subDirect[j]);
      const date = dateNumber(sub.date);
      if (sub.subDirect !== subs[j] || !Number.isFinite(date) || date <= previous) {
        throw Error('法达星限子期日期或顺序无效');
      }
      if (!Number.isFinite(first)) first = date;
      // Source uses one tropical year per year and seven equal stellar
      // subperiods. Allow two civil days for midnight/UT1 rounding while
      // rejecting plausible-looking but mistimed rows.
      if (Math.abs(date - first - elapsed) > 2) throw Error('法达星限子期长度不符合来源');
      previous = date;
      elapsed += YEARS[main] * TROPICAL_YEAR_DAYS / subs.length;
    }
  }
  // The original Swiss date conversion can give the previous local date at
  // midnight. Allow that one-day boundary without accepting another birth.
  if (Math.abs(first - birth) > 1) throw Error('法达星限起点与当前命盘不一致');
}
