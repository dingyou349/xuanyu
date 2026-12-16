import { invokeAstroPredictiveNative } from '../direction/astroPredictiveNativeRpc';
import { transitOrbDefault } from '../direction/transitOrbFollow';
import { civilJdnOfYmd, civilLastDayOfMonth, parseCivilInputDate } from '../platform/calendar/civilCalendar';
import { buildVerifiedAstroRadix, chartZoneCurrentCivil } from '../renderers/astro/astroOriginalRadixParams';
import { buildPredictiveSnapshotText } from './original/predictive/predictiveAiSnapshot';
import { natalChatObjFrom } from './original/predictive/panelAdapters';
import { scanDates } from './progressionComputation';
import { projectTechniqueText } from '../techniques/client';
import { asRecord, type DataRecord } from './pairComputationSources';

type Data = DataRecord;
type TimedKey = 'profection' | 'solararc' | 'solarreturn' | 'lunarreturn' | 'givenyear';
const text = (value: unknown) => String(value ?? '').trim();
const pattern = /^(-?\d{4,5}-\d{2}-\d{2})[ T]((?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?)$/;
export function predictiveMomentParts(value: string) {
  const match = pattern.exec(value);
  return match && parseCivilInputDate(match[1]) ? { date: match[1], time: match[2] } : null;
}

function birthdayMoment(birth: unknown, now: { date: string; time: string }): string {
  const parts = text(birth).split(/[ T]/);
  const source = parseCivilInputDate(parts[0] || '');
  if (!source) return `${now.date} ${now.time.slice(0, 5)}`;
  const year = Number(now.date.slice(0, 4));
  let { month, day } = source;
  if (month === 2 && day === 29 && civilLastDayOfMonth(year, 2) < 29) { month = 3; day = 1; }
  const clock = /^(?:[01]\d|2[0-3]):[0-5]\d/.exec(parts[1] || '')?.[0] || '12:00';
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')} ${clock}`;
}

/** Reference's day/month/year scan uses the same clock time for each point. */
export function scanPredictiveMoments(target: string, endValue: string, step: string, invalidMessage = '推运目标日期或时间无效') {
  const start = predictiveMomentParts(target);
  if (!start) throw Error(invalidMessage);
  const end = predictiveMomentParts(endValue);
  const a = parseCivilInputDate(start.date)!;
  const b = end ? parseCivilInputDate(end.date)! : null;
  const startDay = civilJdnOfYmd(a.year, a.month, a.day);
  const endDay = b ? civilJdnOfYmd(b.year, b.month, b.day) : NaN;
  const scanning = !!end && ['d', 'm', 'y'].includes(step)
    && (endDay > startDay || (endDay === startDay && end.time.slice(0, 5) >= start.time.slice(0, 5)));
  const scan = scanning ? scanDates(start.date, end!.date, step, end!.time.slice(0, 5) < start.time.slice(0, 5))
    : { points: [start.date], truncated: false };
  return { points: scan.points.map(date => scanning ? `${date} ${start.time.slice(0, 5)}` : target.replace('T', ' ')),
    rawPoints: scan.points, startClock: start.time.slice(0, 5), truncated: scan.truncated };
}

/** Calculate each target from this natal source and format it like the reference mount. */
export async function computeTimedPredictiveSnapshot(key: TimedKey, natal: unknown, settings: Data, signal?: AbortSignal): Promise<string> {
  const verified = buildVerifiedAstroRadix(natal as Parameters<typeof buildVerifiedAstroRadix>[0]);
  const chart = natalChatObjFrom(natal);
  if (!verified.hasBirth || !chart?.chart) throw Error(verified.reason || '缺少真实本命盘');
  const now = chartZoneCurrentCivil(new Date(), text(verified.params.zone));
  const isSolarOrLunar = key === 'solarreturn' || key === 'lunarreturn';
  const isReturn = isSolarOrLunar || key === 'givenyear';
  const np = chart.params || {};
  const defaultTarget = isReturn && np.birth ? birthdayMoment(np.birth, now) : `${now.date} ${now.time.slice(0, 5)}`;
  const target = text(settings.datetime) || defaultTarget;
  const scan = scanPredictiveMoments(target, text(settings.datetimeEnd), text(settings.scanStep));
  const inputOrb = settings.asporb;
  const asporb = inputOrb !== undefined && inputOrb !== null && text(inputOrb) !== '' && Number.isFinite(Number(inputOrb))
    ? Number(inputOrb) : transitOrbDefault();
  const nodeRetrograde = settings.nodeRetrograde === true || settings.nodeRetrograde === 1 || settings.nodeRetrograde === '1';
  const dirZone = text(settings.dirZone) || text(np.zone) || text(verified.params.zone);
  const hasDirLat = settings.dirLat !== undefined && settings.dirLat !== null && text(settings.dirLat) !== '';
  const hasDirLon = settings.dirLon !== undefined && settings.dirLon !== null && text(settings.dirLon) !== '';
  const dirLat = hasDirLat ? settings.dirLat : np.lat;
  const dirLon = hasDirLon ? settings.dirLon : np.lon;
  const birth = text(np.birth).split(/[ T]/);
  const base = { ...np, date: np.date || birth[0], time: np.time || birth[1],
    dirZone, tmType: 'y', asporb, nodeRetrograde, ...(isReturn ? { dirLat, dirLon } : {}) };
  // These are text-only settings in the reference; do not send them to the calculator.
  const { profGrain: _grain, profStart: _start, ...nativeParams } = verified.params;
  const sections: string[] = [];
  for (const [index, datetime] of scan.points.entries()) {
    if (signal?.aborted) throw Error('计算已取消');
    const moment = predictiveMomentParts(datetime)!;
    const method = isSolarOrLunar ? 'solar_lunar_return' : key === 'givenyear' ? 'transits' : key === 'solararc' ? 'solar_arc' : 'profection';
    const result: Data = await invokeAstroPredictiveNative('astro_predictive_native', { method, params: {
      ...nativeParams, datetime, dirZone, asporb, nodeRetrograde,
      ...(key === 'solararc' || isSolarOrLunar ? { targetDate: moment.date, targetTime: moment.time } : {}),
      // Native return accepts coordinate strings at full precision. Numeric
      // coordinates retain the legacy arcminute conversion for other callers.
      ...(isSolarOrLunar ? { lat: text(nativeParams.lat), lon: text(nativeParams.lon),
        returnType: key === 'solarreturn' ? 'solar' : 'lunar', returnZone: dirZone,
        returnLat: text(hasDirLat ? dirLat : verified.params.lat),
        returnLon: text(hasDirLon ? dirLon : verified.params.lon) } : key === 'givenyear' ? { dirLat, dirLon } : {}),
    } });
    if (signal?.aborted) throw Error('计算已取消');
    const resultChart = asRecord(result.chart);
    const resultDirInner = asRecord(asRecord(result.dirChart).chart);
    if (!Array.isArray(resultChart.objects) || !resultChart.objects.length || !Array.isArray(resultChart.aspects))
      throw Error('推运未返回真实星体位置或相位结构');
    if (isSolarOrLunar && (!text(result.date) || !Array.isArray(resultDirInner.objects) || !resultDirInner.objects.length))
      throw Error('返照未返回真实时刻和独立星盘');
    const params = { ...base, datetime, ...(key === 'profection' ? { profGrain: settings.profGrain, profStart: settings.profStart } : {}) };
    const snapshot = result.techniqueResult
      ? projectTechniqueText(result.techniqueResult as Parameters<typeof projectTechniqueText>[0])
      : buildPredictiveSnapshotText(chart, params, result, key);
    if (!snapshot.trim()) throw Error('推运快照缺少实际数据');
    sections.push(scan.points.length > 1 ? `—— 时段 ${index + 1}/${scan.points.length} · ${datetime} ——\n${snapshot}` : snapshot);
  }
  if (scan.truncated) sections.push('（区间扫描已达单次上限 30 段，后续时段已截断；如需更细请缩小区间或加大步进。）');
  return sections.join('\n\n');
}
