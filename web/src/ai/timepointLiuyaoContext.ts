import { placeFrom, validPlace } from '../renderers/liureng/liurenSource';
import { defaultAfter23NewDay, defaultLateZiHourUseNextDay } from '../platform/yizhangjing/dayBoundary.js';

import type { CaseTechniqueOutcome as Outcome } from './caseTechniqueComputation';
const cancelled = (signal?: AbortSignal) => { if (signal?.aborted) throw Error('计算已取消'); };

/** Calculate the deterministic time cast using only this event's civil time and time rules. */
export async function buildTimepointLiuyaoContext(chart: any, signal?: AbortSignal): Promise<Outcome> {
  try {
    cancelled(signal);
    const params = chart?.params;
    const place = params && placeFrom(params);
    if (chart?.recordType !== 'case' || !place || !validPlace(place)) throw Error('缺少有效的起课时间、时区或地点');
    // The local lunar engine uses JS Date and the proleptic Gregorian calendar.
    // Do not present its pre-reform or out-of-range dates as historical results.
    const date = /^(\d{1,4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(place.date);
    const year = Number(date?.[1]);
    if (!date || year < 1583 || year > 9998) throw Error('六爻时间起卦暂支持公历 1583 至 9998 年');
    const time = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(place.time)!;
    const pad = (value: string) => value.padStart(2, '0');
    const normalizedDate = `${date[1].padStart(4, '0')}-${pad(date[2])}-${pad(date[3])}`;
    const normalizedTime = `${pad(time[1])}:${time[2]}:${time[3] || '00'}`;
    const zone = place.zone.trim().replace(/^([+-]\d{2})(\d{2})$/, '$1:$2');
    const sourceOptions = params.options && typeof params.options === 'object' && !Array.isArray(params.options) ? params.options : {};
    const pick = (key: string) => sourceOptions[key] !== undefined ? sourceOptions[key] : params[key];
    const rawAlg = pick('timeAlg');
    const timeAlg = rawAlg === undefined || rawAlg === null || rawAlg === '' ? 0
      : typeof rawAlg === 'number' || (typeof rawAlg === 'string' && /^[0-3]$/.test(rawAlg)) ? Number(rawAlg) : NaN;
    if (!Number.isInteger(timeAlg) || ![0, 1, 2, 3].includes(timeAlg)) throw Error('事盘的时间算法无效');
    const rule = (key: string, fallback: () => number) => {
      const value = pick(key);
      if (value === undefined || value === null || value === '') return fallback();
      if (value === true || value === 1 || value === '1') return 1;
      if (value === false || value === 0 || value === '0') return 0;
      throw Error(`事盘的${key === 'after23NewDay' ? '日界' : '晚子时'}设置无效`);
    };
    const after23NewDay = rule('after23NewDay', defaultAfter23NewDay);
    const lateZiHourUseNextDay = rule('lateZiHourUseNextDay', defaultLateZiHourUseNextDay);
    const [{ computeLiuyaoCase }, { loadDoctrine }, { buildReferenceLiuyaoCaseText }, { loadLiuyaoCastScriptures }] = await Promise.all([
      import('../platform/liuyao/compute'), import('../platform/liuyao/data/liuyaoDoctrineCache.js'),
      import('./referenceLiuyaoCaseText'), import('../platform/liuyao/guaScripture'),
    ]);
    cancelled(signal);
    // Never inherit another case type's cast, frozen result, school settings or cached nongli.
    const result = computeLiuyaoCase({ date: normalizedDate, time: normalizedTime, zone,
      lon: place.longitude, lat: place.latitude, timeAlg, after23NewDay, lateZiHourUseNextDay, castMode: 'time' });
    if (!result.ok || !result.analysis || !result.cast || !result.context || !result.nongli)
      throw Error(result.error || '未取得完整的六爻结果');
    const [doctrine, scriptures] = await Promise.all([loadDoctrine(), loadLiuyaoCastScriptures(result.cast.lines, result.cast.moving)]);
    cancelled(signal);
    const text = buildReferenceLiuyaoCaseText({ result: result.analysis, cast: result.cast, nongli: result.nongli,
      context: result.context, params: { date: normalizedDate, time: normalizedTime, zone, longitude: place.longitude, latitude: place.latitude, gender: params.gender }, castMode: 'time',
      settings: {}, doctrine }, scriptures);
    if (!text.trim()) throw Error('六爻结果未通过一致性校验');
    cancelled(signal);
    const origin = chart?.aiSource?.namespace === 'quick' ? '即时起课' : '按事盘时间补算';
    const basis = ['真太阳时', '直接时间', '直接时间（春分定卯时）', '平太阳时'][timeAlg];
    return { status: 'ready', content: text, sourceNote: `${origin}（六爻时间起卦；${basis}；${after23NewDay ? '23 时' : '24 时'}换日；晚子时${lateZiHourUseNextDay ? '次日' : '当日'}干）` };
  } catch (error) {
    return { status: 'missing', content: `未提供：${error instanceof Error ? error.message : String(error)}` };
  }
}
