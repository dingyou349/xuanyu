import {
  assertTimepointActive as cancelled,
  timepointMissing,
  type CaseTechniqueOutcome as Outcome,
} from './caseTechniqueComputation';
import { parseTimepointCivilBasis } from './timepointOtherDivination';

/** Calculate the deterministic time cast using only this event's civil time and time rules. */
export async function buildTimepointLiuyaoContext(chart: unknown, signal?: AbortSignal): Promise<Outcome> {
  try {
    const {
      params, place, normalizedDate, normalizedTime, zone, timeAlg, after23NewDay, lateZiHourUseNextDay, origin, basis,
    } = parseTimepointCivilBasis(chart, signal, '六爻时间起卦暂支持公历 1583 至 9998 年');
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
    return { status: 'ready', content: text, sourceNote: `${origin}（六爻时间起卦；${basis}；${after23NewDay ? '23 时' : '24 时'}换日；晚子时${lateZiHourUseNextDay ? '次日' : '当日'}干）` };
  } catch (error) {
    return timepointMissing(error);
  }
}
