import { placeFrom, validPlace } from '../renderers/liuren/liurenSource';
import { parseCoordinateDegrees } from '../components/time/TimePlaceControls';

import type { CaseTechniqueOutcome as Outcome } from './caseTechniqueComputation';
type Technique = 'horary' | 'election';
type DataRecord = Record<string, unknown>;
const object = (value: unknown): DataRecord => value && typeof value === 'object' && !Array.isArray(value) ? value as DataRecord : {};
const cancelled = (signal?: AbortSignal) => { if (signal?.aborted) throw Error('计算已取消'); };
const normalizedDate = (value: unknown) => {
  const m = /^(-?\d{1,6})[-/](\d{1,2})[-/](\d{1,2})$/.exec(String(value || '').trim());
  return m ? `${Number(m[1])}/${Number(m[2])}/${Number(m[3])}` : '';
};
const normalizedTime = (value: unknown) => {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(String(value || '').trim());
  return m ? `${Number(m[1])}:${Number(m[2])}:${Number(m[3] || 0)}` : '';
};
const zoneMinutes = (value: unknown) => {
  const m = /^([+-]?)(\d{1,2})(?::(\d{2}))?$/.exec(String(value ?? '').trim());
  return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] || 0)) : null;
};

/** Reject a saved result whose own time/place explicitly contradicts its archive. */
function validateSavedSource(result: unknown, place: ReturnType<typeof placeFrom>) {
  const p = object(object(result).params);
  const birth = typeof p.birth === 'string' ? /^(\S+)\s+(\S+)$/.exec(p.birth.trim()) : null;
  const date = p.date ?? birth?.[1], time = p.time ?? birth?.[2];
  if (date != null && (!normalizedDate(date) || normalizedDate(date) !== normalizedDate(place.date))) throw Error('保存盘面与起课日期不一致');
  if (time != null && (!normalizedTime(time) || normalizedTime(time) !== normalizedTime(place.time))) throw Error('保存盘面与起课时间不一致');
  if (p.zone != null && zoneMinutes(p.zone) !== null && zoneMinutes(place.zone) !== null && zoneMinutes(p.zone) !== zoneMinutes(place.zone))
    throw Error('保存盘面与起课时区不一致');
  for (const [key, value, kind] of [['latitude', p.latitude ?? p.lat, 'latitude'], ['longitude', p.longitude ?? p.lon, 'longitude']] as const) {
    if (value == null) continue;
    const n = parseCoordinateDegrees(value, kind);
    if (n !== undefined && Math.abs(n - Number(place[key])) > 1e-4) throw Error('保存盘面与起课地点不一致');
  }
  for (const [key, value] of [['latitude', p.gpsLat], ['longitude', p.gpsLon]] as const) {
    if (value != null && value !== '' && Number.isFinite(Number(value)) && Math.abs(Number(value) - Number(place[key])) > 1e-4)
      throw Error('保存盘面与起课地点不一致');
  }
}

/** Real chart + native judgment engine. A saved case is never silently replaced by a new chart. */
export async function buildHoraryElectionContext(chart: unknown, technique: Technique, signal?: AbortSignal): Promise<Outcome> {
  try {
    cancelled(signal);
    const chartRec = object(chart);
    const params = object(chartRec.params), place = placeFrom(params);
    if (chartRec.recordType !== 'case' || !validPlace(place)) throw Error('缺少有效的起课时间、时区或地点');
    const settings = object(chartRec.settings);
    const own = chartRec.kind === 'germany' && settings.schema === `divination-${technique}-v1` && settings.module === technique;
    const extra = own ? object(settings.extra) : {};
    const [{ calculateChartNative }, horary, election, { judgeLayerOverrides }] = await Promise.all([
      import('../platform/tauriBridge'), import('../platform/horary/index'), import('../platform/election/index'),
      import('../platform/horary/judgeLayerOverrides.js'),
    ]);
    cancelled(signal);
    let result: DataRecord | undefined;
    if (own) {
      result = chartRec.result && typeof chartRec.result === 'object' ? object(chartRec.result) : undefined;
      validateSavedSource(result, place);
    } else {
      const defaults = technique === 'horary' ? horary.horaryBackendFields('classical') : { hsys: 1, tradition: 0 };
      const basis = { date: place.date, time: place.time, zone: place.zone, latitude: place.latitude, longitude: place.longitude,
        lat: place.latitude, lon: place.longitude, gpsLat: place.latitude, gpsLon: place.longitude,
        gender: 'unknown', zodiacal: 0, siderealAyanamsa: '', ...defaults };
      const response = await calculateChartNative<DataRecord>({ kind: 'astrology', name: technique === 'horary' ? '卜卦事盘' : '择日事盘',
        params: basis, fullAstrology: true, ...(technique === 'election' ? { chartDefaults: 'derived' as const } : {}) });
      cancelled(signal);
      if (response?.result && typeof response.result === 'object') {
        const resObj = object(response.result);
        result = { ...resObj, params: { ...basis, ...object(response.params), ...object(resObj.params) } };
      }
    }
    const problem = horary.horaryResultProblem(result);
    if (problem) throw Error(problem);
    // The judge's parans module reads gpsLat. It is the validated source latitude,
    // not a derived or guessed chart value; saved events may only carry latitude.
    result = { ...object(result), params: { ...object(object(result).params), gpsLat: place.latitude, gpsLon: place.longitude } };
    const global = judgeLayerOverrides();
    const prefix = own ? '按存档盘面判读（未重新排盘；判读使用当前全局口径）' :
      `${object(chartRec.aiSource).namespace === 'quick' ? '即时起课' : '按事盘时间补算'}（事时而非出生时；${technique === 'horary' ? '经典主流、综合问题' : '现代主流、婚姻用事'}）`;
    let text: string;
    if (technique === 'horary') {
      const school = String(extra.horarySchool ?? 'classical'), topic = String(extra.questionCategory ?? 'general');
      if (!Object.hasOwn(horary.HORARY_SCHOOLS, school) || !Object.hasOwn(horary.CATEGORY_DEF, topic)) throw Error('存档卜卦流派或问题类别无效');
      if (extra.horaryOverrides != null && (typeof extra.horaryOverrides !== 'object' || Array.isArray(extra.horaryOverrides))) throw Error('存档卜卦判读选项无效');
      for (const key of ['sincerityConfirmed', 'confirmYouthMatch', 'isEventChart'])
        if (extra[key] !== undefined && typeof extra[key] !== 'boolean') throw Error('存档卜卦定盘选项无效');
      const opts = { ...horary.horaryJudgeOpts(school, extra.horaryOverrides || null, global),
        ...(extra.sincerityConfirmed !== undefined ? { sincerityConfirmed: extra.sincerityConfirmed } : {}),
        ...(extra.confirmYouthMatch !== undefined ? { confirmYouthMatch: extra.confirmYouthMatch } : {}),
        ...(extra.isEventChart !== undefined ? { isEventChart: extra.isEventChart } : {}) };
      text = horary.buildHorarySnapshot(horary.runHorary(result, topic, opts), result,
        { questionText: extra.questionText, castingCamp: extra.castingCamp });
      if (!text?.includes('[起卦信息]')) throw Error('卜卦判读未返回完整快照');
    } else {
      const topic = String(extra.topicId ?? 'marriage'), school = String(extra.westSchool ?? 'modern_main');
      if (!election.TOPIC_MASTER[topic] || !election.WEST_SCHOOL_ORDER.includes(school)) throw Error('存档择日流派或用事类别无效');
      if (extra.electionParams != null && (typeof extra.electionParams !== 'object' || Array.isArray(extra.electionParams))) throw Error('存档择日判读选项无效');
      if (own && settings.aiSnapshot !== undefined && settings.aiSnapshot !== '') {
        if (typeof settings.aiSnapshot !== 'string' || !settings.aiSnapshot.includes('[起盘信息]') || !settings.aiSnapshot.includes('用事类型：'))
          throw Error('保存的择日快照不完整');
        text = settings.aiSnapshot;
      } else {
        const opts = { ...global, westSchool: school, electionParams: extra.electionParams || null,
          tradeSide: extra.tradeSide || '', talismanStar: extra.talismanStar || null,
          surgeryPart: extra.surgeryPart || null, surgeryPartOpposite: extra.surgeryPartOpposite === true };
        const report = object(election.runElection(result, topic, null, null, opts));
        if (!report.overall) throw Error('择日判读未返回总评');
        text = election.buildElectionSnapshot(report as Parameters<typeof election.buildElectionSnapshot>[0]).replace(
          '- 空亡口径：无入相即空（1647·现行）', '- 空亡口径：无入相即空（1647 · 现行）');
        if (extra.crisisDate) text += '\n[取数说明]\n存档含危急日期，但未保存当日月亮位置；相关合参未纳入本次重建。';
      }
      if (!text?.includes('[起盘信息]')) throw Error('择日判读未返回完整快照');
    }
    cancelled(signal);
    if (/\bundefined\b|\bNaN\b/.test(text)) throw Error('判读快照含无效数据');
    const warnings = horary.horaryResultWarnings(result);
    const frozen = own && technique === 'election' && Boolean(settings.aiSnapshot);
    const notes = technique === 'horary' ? prefix : frozen
      ? '择日事盘（按保存快照展示）。存档未记录是否曾比较其他候选时刻。'
      : `${prefix}\n本轮仅针对当前时刻，未比较其他候选时刻。正文的筛选说明是报告固定文案。`;
    const missingOptions = own && !frozen && (technique === 'horary'
      ? !extra.horarySchool || !extra.questionCategory : !extra.westSchool || !extra.topicId);
    return { status: 'ready', content: `${text}${warnings.length ? `\n[取数说明]\n未取得：${warnings.join('、')}；相关判据不可判。` : ''}`,
      sourceNote: `${notes}${missingOptions ? '\n存档未完整记录流派或类别，缺失项按默认值判读。' : ''}` };
  } catch (error) {
    return { status: 'missing', content: `未提供：${error instanceof Error ? error.message : String(error)}` };
  }
}
