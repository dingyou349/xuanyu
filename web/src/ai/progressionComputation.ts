import { invokeAstroPredictiveNative } from '../direction/astroPredictiveNativeRpc';
import { hasCompleteProgressionResult } from '../direction/progressionResult';
import { astroYear, civilJdnOfYmd, civilYmdExists, civilYmdOfJdn, formatCivilDate, parseCivilInputDate } from '../platform/calendar/civilCalendar';
import { buildVerifiedAstroRadix, chartZoneCurrentCivil } from '../renderers/astro/astroOriginalRadixParams';
import { buildMinorSnapshotText, minorChartObjectOf } from './original/astro/minorSnapshotPersist';
import { buildProgSnapshotText } from './original/astro/progSnapshot';

type Data = Record<string, unknown>;
const asRec = (value: unknown): Data => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Data) : {});
type Key = 'prog' | 'vedicprog' | 'jaynesprog';
const SCAN_CAP = 30;
const clockPattern = /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/;
const text = (value: unknown) => String(value ?? '').trim();

type DateParts = { year: number; month: number; day: number };
function format(date: DateParts): string { return formatCivilDate(astroYear(date.year), date.month, date.day); }
function nextYear(year: number): number { return year === -1 ? 1 : year + 1; }
function advance(date: DateParts, step: 'd' | 'm' | 'y'): DateParts {
  if (step === 'd') return civilYmdOfJdn(civilJdnOfYmd(date.year, date.month, date.day) + 1);
  let { year, month, day } = date;
  if (step === 'y') year = nextYear(year);
  else if (++month === 13) { month = 1; year = nextYear(year); }
  // The reference rolls an invalid day to the first of the following month.
  if (!civilYmdExists(year, month, day)) {
    if (year === 1582 && month === 10 && day >= 5 && day <= 14) day += 10;
    else { day = 1; if (++month === 13) { month = 1; year = nextYear(year); } }
  }
  return { year, month, day };
}

export function scanDates(start: string, end: string, step: string, excludeEndDay = false): { points: string[]; truncated: boolean } {
  if (!end || !['d', 'm', 'y'].includes(step)) return { points: [start], truncated: false };
  let current = parseCivilInputDate(start);
  const last = parseCivilInputDate(end);
  if (!current || !last || civilJdnOfYmd(last.year, last.month, last.day) < civilJdnOfYmd(current.year, current.month, current.day))
    return { points: [start], truncated: false };
  const lastDay = civilJdnOfYmd(last.year, last.month, last.day) - (excludeEndDay ? 1 : 0);
  if (lastDay < civilJdnOfYmd(current.year, current.month, current.day)) return { points: [start], truncated: false };
  const points: string[] = [];
  while (civilJdnOfYmd(current.year, current.month, current.day) <= lastDay && points.length < SCAN_CAP) {
    points.push(format(current));
    current = advance(current, step as 'd' | 'm' | 'y');
  }
  return { points, truncated: civilJdnOfYmd(current.year, current.month, current.day) <= lastDay };
}

/** Rebuild the reference progression text with the real native result for this natal source. */
export async function computeProgressionSnapshot(key: Key, natal: Data, settings: Data, signal?: AbortSignal): Promise<string> {
  const verified = buildVerifiedAstroRadix(natal);
  const chart = minorChartObjectOf(natal);
  if (!verified.hasBirth || !chart) throw Error(verified.reason || '缺少真实本命盘');
  const targetDate = text(settings.targetDate) || chartZoneCurrentCivil(new Date(), text(verified.params.zone)).date;
  const targetTime = text(settings.targetTime) || '12:00:00';
  const minorVariant = text(settings.minorVariant) || 'synodic';
  if (!parseCivilInputDate(targetDate) || !clockPattern.test(targetTime)) throw Error('推运目标日期或时间无效');
  if (!['synodic', 'sidereal', 'engine'].includes(minorVariant)) throw Error('推运月长算法无效');
  const scan = scanDates(targetDate, text(settings.datetimeEnd), text(settings.scanStep));
  const sections: string[] = [];
  for (const [index, date] of scan.points.entries()) {
    if (signal?.aborted) throw Error('计算已取消');
    const result: Data = await invokeAstroPredictiveNative('astro_predictive_native', { method: key === 'jaynesprog' ? 'jaynesprog' : 'progressions', params: {
      ...verified.params, ...(key === 'vedicprog' ? { zodiacal: 1 } : {}),
      targetDate: date, targetTime, minorVariant, orb: key === 'jaynesprog' ? 1 : 1.5,
      ...(key === 'jaynesprog' ? {} : { tradition: false, predictive: false }),
    } });
    if (signal?.aborted) throw Error('计算已取消');
    const methods: Data[] = Array.isArray(result?.methods) ? result.methods : [];
    const secondary = methods.find((item: Data) => item.method === 'secondary');
    if (key === 'jaynesprog') {
      if (!Array.isArray(result.natalDeclinations) || !result.natalDeclinations.length
        || !['secondary', 'tertiary', 'minor'].every(name => {
          const method = methods.find(item => item.method === name);
          return method?.progressedDate && Array.isArray(method.declinations) && method.declinations.length && Array.isArray(method.parallels);
        }) || !Array.isArray(secondary?.parallels) || !secondary.parallels.length) throw Error('赤纬推运结果不完整');
    } else if (!hasCompleteProgressionResult(result) || !Array.isArray(secondary?.positions) || !secondary.positions.length) throw Error('推运结果不完整');
    // The native response may expose date/time separately while the reference
    // formatter reads datetime; both describe the same returned instant.
    const adapted = { ...result, methods: methods.map((method: Data) => {
      const value = asRec(method.progressedDate);
      return { ...method, progressedDate: { ...value, datetime: value.datetime || `${value.date} ${value.timeFull || value.time}` } };
    }) };
    const opts = { targetDate: date, targetTime, minorVariant };
    const snapshot = (key === 'jaynesprog' ? buildMinorSnapshotText('jaynesprog', natal, opts, adapted)
      : buildProgSnapshotText(chart, opts, key, adapted)).trim();
    if (!snapshot) throw Error('推运快照缺少实际数据');
    sections.push(scan.points.length > 1 ? `—— 时段 ${index + 1}/${scan.points.length} · ${date} ——\n${snapshot}` : snapshot);
  }
  if (scan.truncated) sections.push(`（区间扫描已达单次上限 ${SCAN_CAP} 段，后续时段已截断；如需更细请缩小区间或加大步进。）`);
  return sections.join('\n\n');
}
