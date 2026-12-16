import { invokeAstroPredictiveNative } from '../direction/astroPredictiveNativeRpc';
import { loadAgePointSettings, normalizeApSettings } from '../direction/agePointOptions';
import { loadDistSettings, normalizeDistSettings } from '../direction/distributionsOptions';
import { parsePdCustomTerms, readSavedPdCustomTerms } from '../direction/pdOriginalCustomTerms';
import { calculatePrenatalChart, rawPrenatalChart } from '../direction/prenatalChart';
import { civilInputDateToSlash, civilInputMomentWallMs } from '../platform/calendar/civilCalendar';
import { invokeUniversalBackendRpc } from '../platform/tauriBridge';
import { buildVerifiedAstroRadix, chartZoneCurrentCivil } from '../renderers/astro/astroOriginalRadixParams';
import { classicalGlobalValue } from '../renderers/astroClassical/classicalChartGlobals.js';
import { buildEphemerisSnapshotText } from './original/astro/ephemerisSnapshot';
import { buildMinorSnapshotText, minorChartObjectOf } from './original/astro/minorSnapshotPersist';
import { buildPrenatalSyzygySnapshotText } from './original/astro/prenatalSyzygySnapshot';
import { buildReturnTimelineSnapshotText } from './original/astro/returnTimelineSnapshot';
import { natalChatObjFrom } from './original/predictive/panelAdapters';

type Data = Record<string, unknown>;
const asRec = (value: unknown): Data => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Data) : {});
const finiteLon = (p: Data) => p?.id && p.lon !== null && p.lon !== undefined && String(p.lon).trim() !== '' && Number.isFinite(Number(p.lon));
const pick = (source: Data, names: string[]) => Object.fromEntries(names
  .filter(name => source[name] !== undefined && source[name] !== null && source[name] !== '')
  .map(name => [name, source[name]]));

function requireRadix(chart: Data, signal?: AbortSignal, requireMinor = false) {
  const verified = buildVerifiedAstroRadix(chart);
  if (!verified.hasBirth || (requireMinor && !minorChartObjectOf(chart))) throw Error(verified.reason || '缺少真实本命盘');
  if (signal?.aborted) throw Error('计算已取消');
  return verified;
}

/** Shared source-bound natal inputs for the reference age-point and bounds methods. */
export async function computeNatalTimingSnapshot(key: 'agepoint' | 'distributions', chart: Data, settings: Data, signal?: AbortSignal): Promise<string> {
  const verified = requireRadix(chart, signal);
  const raw = asRec(chart?.result ? asRec(chart.result).chart : chart?.chart);
  const objects: Array<Data & { id: string; lon: number }> = [...(Array.isArray(raw.objects) ? raw.objects : []), ...(Array.isArray(raw.angles) ? raw.angles : [])]
    .map(asRec)
    .filter((point): point is Data & { id: string } => typeof point.id === 'string' && Boolean(finiteLon(point)))
    .map((point) => ({ ...point, lon: Number(point.lon) }));
  const asc = objects.find(point => ['Asc', 'Ascendant', 'ASC'].includes(point.id))?.lon;
  if (!Number.isFinite(asc)) throw Error('本命盘缺少真实上升点');
  const natal = natalChatObjFrom(chart);
  if (!natal.params.birth && natal.params.date) natal.params.birth = `${String(natal.params.date).replace(/\//g, '-')} ${natal.params.time || ''}`.trim();

  if (key === 'agepoint') {
    const opts = normalizeApSettings({ ...loadAgePointSettings(), ...pick(settings, ['apMethod', 'apEvents', 'apYear', 'apMaxAge']) });
    const planets = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];
    const ids = opts.apEvents === 'full' ? [...planets, 'Uranus', 'Neptune', 'Pluto', 'North Node', 'Pars Fortuna', 'Asc', 'MC', 'Desc', 'IC'] : planets;
    if (!ids.every(id => objects.some(point => point.id === id))) throw Error('年龄点缺少所选事件需要的本命点位');
    const result: Data = await invokeAstroPredictiveNative('astro_predictive_native', { method: 'agepoint',
      params: { ...verified.params, ...opts, natalAsc: asc, natalObjects: objects } });
    if (signal?.aborted) throw Error('计算已取消');
    if (!Array.isArray(result?.points) || !result.points.length) throw Error('年龄点未返回真实推运数据');
    const { buildAgePointSnapshotText } = await import('./original/predictive/agePointSnapshot');
    return buildAgePointSnapshotText(natal, result, opts);
  }

  const opts = normalizeDistSettings({ ...loadDistSettings(), ...pick(settings, ['distReleaser', 'distMethod', 'distYear', 'distYears']) });
  const variant = Number(settings.termsVariant ?? settings.terms_variant ?? 0);
  if (![0, 1, 2, 3, 4].includes(variant)) throw Error('界推运使用的界表无效');
  const custom = variant === 4 ? parsePdCustomTerms(readSavedPdCustomTerms(chart, settings)) : null;
  const result: Data = await invokeAstroPredictiveNative('astro_predictive_native', { method: 'term_distributions',
    params: { ...verified.params, asc, objects, termsVariant: variant, ...opts,
      ...(custom ? { customTermsDay: custom.day, customTermsNight: custom.night } : {}) } });
  if (signal?.aborted) throw Error('计算已取消');
  if (!Array.isArray(result?.dist) || !result.dist.length) throw Error('界推运未返回真实推运数据');
  const { buildDistributionsSnapshotText } = await import('./original/predictive/distributionsSnapshot');
  return buildDistributionsSnapshotText(natal, result, opts);
}

/** Match the reference snapshot's five-return series for Saturn, Jupiter and Node. */
export async function computeExtraReturnsSnapshot(natal: Data, signal?: AbortSignal): Promise<string> {
  const verified = requireRadix(natal, signal, true);
  const results: Data = {};
  for (const body of ['Saturn', 'Jupiter', 'Node']) {
    if (signal?.aborted) throw Error('计算已取消');
    const result: Data = await invokeAstroPredictiveNative('astro_predictive_native', {
      method: 'planetreturn', params: { ...verified.params, body, count: 5 },
    });
    if (signal?.aborted) throw Error('计算已取消');
    if (!Array.isArray(result?.returns) || !result.returns.length) throw Error(`${body} 返照结果缺失`);
    results[body] = result;
  }
  const snapshot = buildMinorSnapshotText('extrareturns', natal, {}, results);
  if (!snapshot.trim()) throw Error('多重回归快照缺少实际数据');
  return snapshot;
}

/** Match the reference's chart-local 90-day window and full event endpoint. */
export async function computeEphemerisSnapshot(natal: Data, signal?: AbortSignal): Promise<string> {
  const verified = requireRadix(natal, signal);
  const startDate = chartZoneCurrentCivil(new Date(), String(verified.params.zone)).date;
  const end = new Date(`${startDate}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() + 90);
  const endDate = end.toISOString().slice(0, 10);
  const eclipseTimeMode = String(classicalGlobalValue('eclipseTimeMode') || 'max');
  const response = asRec(await invokeUniversalBackendRpc('astroextra/ephemeris', {
    ...verified.params, startDate, endDate, includeTransits: true,
    ...(eclipseTimeMode === 'max' ? {} : { eclipseTimeMode }),
  }));
  if (signal?.aborted) throw Error('计算已取消');
  if (response?.ResultCode != null && Number(response.ResultCode) !== 0) throw Error('星历计算失败');
  const result = asRec(response?.Result ?? response);
  if (!result || !['ingresses', 'stations', 'lunarPhases', 'eclipses', 'transitAspects']
    .every(key => Array.isArray(result[key]))) throw Error('星历事件数据不完整，食相或其他事件未取得');
  const text = buildEphemerisSnapshotText(natalChatObjFrom(natal), { startDate, endDate, includeTransits: true }, result);
  if (!text.trim()) throw Error('星历未取得可用事件');
  return text;
}

/** Reference automatic mount uses the current chart-local year and twelve rows. */
export async function computeReturnTimelineSnapshot(natal: Data, signal?: AbortSignal): Promise<string> {
  const verified = requireRadix(natal, signal);
  const startYear = Number(chartZoneCurrentCivil(new Date(), String(verified.params.zone)).date.slice(0, 4));
  const count = 12;
  const result: Data = await invokeAstroPredictiveNative('astro_predictive_native', {
    method: 'returns', params: { ...verified.params, startYear, count },
  });
  if (signal?.aborted) throw Error('计算已取消');
  const rows = result?.rows;
  const validMoment = (value: unknown) => typeof value === 'string'
    && /[ T]\d{1,2}:\d{2}/.test(value) && Number.isFinite(civilInputMomentWallMs(value));
  if (!Array.isArray(rows) || rows.length !== count || rows.some((rawRow: unknown, index: number) => {
    const row = asRec(rawRow);
    return Number(row.year) !== startYear + index || !validMoment(asRec(row.solarReturn).datetime)
      || !validMoment(asRec(row.lunarReturn).datetime);
  })) {
    throw Error('太阳/月亮返照时间轴缺少年份或真实返照时刻');
  }
  const text = buildReturnTimelineSnapshotText(natalChatObjFrom(natal), { startYear, count }, rows);
  if (!text.trim()) throw Error('太阳/月亮返照时间轴未取得可用正文');
  return text;
}

/** Compute the actual prenatal event, then a separate chart at that instant. */
export async function computePrenatalSnapshot(natal: Data, signal?: AbortSignal): Promise<string> {
  const verified = requireRadix(natal, signal);
  const syzygy: Data = await invokeAstroPredictiveNative('astro_predictive_native', {
    method: 'prenatal_syzygy', params: verified.params,
  });
  if (signal?.aborted) throw Error('计算已取消');
  const datetime = String(syzygy?.datetime || '').trim();
  const parts = /^([+-]?\d{1,6}[-/]\d{1,2}[-/]\d{1,2})[ T](\d{1,2}:\d{2}(?::\d{2})?)$/.exec(datetime);
  const eventMs = civilInputMomentWallMs(datetime);
  const birthMs = civilInputMomentWallMs(`${verified.params.date} ${verified.params.time}`);
  if (!['new', 'full'].includes(String(syzygy?.type || '')) || !parts || !Number.isFinite(eventMs)
    || !Number.isFinite(birthMs) || eventMs > birthMs || !Number.isFinite(Number(syzygy.daysBeforeBirth))
    || Number(syzygy.daysBeforeBirth) < 0 || !['Sun', 'Moon'].includes(String(syzygy.hylegBody || ''))
    || !syzygy.hylegSign || !Number.isFinite(Number(syzygy.hylegSignlon))) {
    throw Error('未取得有效的产前朔望时刻和取度');
  }
  const derived = await calculatePrenatalChart(verified.params, { date: civilInputDateToSlash(parts[1]), time: parts[2] });
  if (signal?.aborted) throw Error('计算已取消');
  const chart = rawPrenatalChart(derived);
  if (!Array.isArray(chart?.objects) || !chart.objects.length) throw Error('产前朔望盘缺少真实星体位置');
  const text = buildPrenatalSyzygySnapshotText(natalChatObjFrom(natal), syzygy, { chart });
  if (!text.trim()) throw Error('产前朔望未取得可用正文');
  return text;
}
