import { invokeAstroPredictiveNative } from '../direction/astroPredictiveNativeRpc';
import { transitOrbDefault } from '../direction/transitOrbFollow';
import { civilJdnOfYmd, parseCivilInputDate } from '../platform/calendar/civilCalendar';
import { buildVerifiedAstroRadix, chartZoneCurrentCivil } from '../renderers/astroOriginalRadixParams';
import { buildMinorSnapshotText, minorChartObjectOf, planetaryArcResultOf } from './original/astro/minorSnapshotPersist';
import { scanDates } from './progressionComputation';

type Data = Record<string, any>;
const ARC_SOURCES = ['Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Sun'];
const text = (value: unknown) => String(value ?? '').trim();
const momentPattern = /^(-?\d{4,5}-\d{2}-\d{2})[ T]((?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?)$/;
function parts(value: string) {
  const match = momentPattern.exec(value);
  return match && parseCivilInputDate(match[1]) ? { date: match[1], time: match[2] } : null;
}

/** Rebuild the reference headless planetary-arc snapshot for this natal source. */
export async function computePlanetaryArcSnapshot(natal: Data, settings: Data, signal?: AbortSignal): Promise<string> {
  const verified = buildVerifiedAstroRadix(natal);
  if (!verified.hasBirth || !minorChartObjectOf(natal)) throw Error(verified.reason || '缺少真实本命盘');
  const tomorrow = chartZoneCurrentCivil(new Date(Date.now() + 86400000), text(verified.params.zone));
  const target = text(settings.targetDatetime) || `${tomorrow.date} ${tomorrow.time}`;
  const start = parts(target);
  if (!start) throw Error('行星弧目标日期或时间无效');
  const end = parts(text(settings.datetimeEnd));
  const step = text(settings.scanStep);
  const startDate = parseCivilInputDate(start.date)!;
  const endDate = end ? parseCivilInputDate(end.date)! : null;
  const startDay = civilJdnOfYmd(startDate.year, startDate.month, startDate.day);
  const endDay = endDate ? civilJdnOfYmd(endDate.year, endDate.month, endDate.day) : NaN;
  const scanning = !!end && ['d', 'm', 'y'].includes(step)
    && (endDay > startDay || (endDay === startDay && end.time.slice(0, 5) >= start.time.slice(0, 5)));
  const scan = scanning ? scanDates(start.date, end!.date, step, end!.time.slice(0, 5) < start.time.slice(0, 5))
    : { points: [start.date], truncated: false };
  // The reference quantizes multi-point scan entries to minutes. A single
  // point keeps seconds from the selected or default target.
  const moments = scan.points.length > 1
    ? scan.points.map(date => `${date} ${start.time.slice(0, 5)}`)
    : [target.replace('T', ' ')];
  const arcSource = ARC_SOURCES.includes(text(settings.arcSource)) ? text(settings.arcSource) : 'Moon';
  const inputOrb = settings.asporb;
  const asporb = inputOrb !== undefined && inputOrb !== null && text(inputOrb) !== '' && Number.isFinite(Number(inputOrb))
    ? Number(inputOrb) : transitOrbDefault();
  const nodeRetrograde = settings.nodeRetrograde === true || settings.nodeRetrograde === 1 || settings.nodeRetrograde === '1';
  const sections: string[] = [];
  for (const [index, datetime] of moments.entries()) {
    if (signal?.aborted) throw Error('计算已取消');
    const moment = parts(datetime)!;
    const native: Data = await invokeAstroPredictiveNative('astro_predictive_native', { method: 'planetary_arc', params: {
      ...verified.params, datetime, targetDate: moment.date, targetTime: moment.time,
      dirZone: verified.params.zone, arcSource, asporb, nodeRetrograde,
    } });
    if (signal?.aborted) throw Error('计算已取消');
    const result = planetaryArcResultOf(native);
    if (!result?.chart?.objects?.length) throw Error('行星弧未返回真实位置或相位');
    const snapshot = buildMinorSnapshotText('planetaryarc', natal, { arcSource, datetime, asporb, nodeRetrograde }, result).trim();
    if (!snapshot) throw Error('行星弧快照缺少实际数据');
    sections.push(moments.length > 1 ? `—— 时段 ${index + 1}/${moments.length} · ${datetime} ——\n${snapshot}` : snapshot);
  }
  if (scan.truncated) sections.push('（区间扫描已达单次上限 30 段，后续时段已截断；如需更细请缩小区间或加大步进。）');
  return sections.join('\n\n');
}
