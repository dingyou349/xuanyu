import { civilInputDateKey, parseCivilInputDate } from '../platform/calendar/civilCalendar';
import { buildPersonalizedDates, personBazi } from '../platform/calendar/riziEngine.js';
import { buildRiziSnapshotText } from '../platform/calendar/riziSnapshot.js';
import { EVENT_CATEGORIES } from '../platform/calendar/tongshuData.js';
import { runElectionScan, type ElectionGeo } from '../platform/election/electionNative';
import { runElection } from '../platform/election/electionEngine.js';
import { ELECTION_PARAM_SPEC } from '../platform/election/electionParams.js';
import { buildElectionSnapshot } from '../platform/election/electionSnapshot.js';
import { TOPIC_MASTER } from '../platform/election/topicMaster.js';
import { buildScanRecommendation } from '../platform/election/workflow.js';
import { schoolOf, WEST_SCHOOL_ORDER } from '../platform/election/westernSchools.js';
import { judgeLayerOverrides } from '../platform/horary/judgeLayerOverrides.js';
import { buildSnapshot, computeLiqi, liqiDefaultState, SCHOOL_CN } from '../platform/fengshui/liqiWorkspaceState.js';
import { implOf } from '../platform/fengshui/liqi/registry.js';
import { defaultAfter23NewDay, defaultLateZiHourUseNextDay } from '../platform/yizhangjing/dayBoundary.js';
import { buildFacts } from '../renderers/astroClassical/chartFacts.js';
import { parseBirthInput } from './birthInput.js';
import { castDivinationChart, divinationChartParamNote, divinationGeo, divinationRecordOptions, hasValue, validDivinationGeo } from './divination';
import {
  fieldsOfHeadlessRecord, headlessGender, normalizeHeadlessSource, objectRecord, readHeadlessSourceRecord, recordMoment, toolFailure, zoneOffsetSeconds,
  type HeadlessSource, type ToolRecord,
} from './source';
import type { HeadlessWebContext } from './types';

const stopped = () => toolFailure('E_ABORTED', '本次计算已停止');
const text = (value: unknown) => typeof value === 'string' ? value.trim() : '';
const why = (error: unknown) => error instanceof Error ? error.message : String(error);

export async function searchRizi(args: ToolRecord, runtime: HeadlessWebContext) {
  if (runtime.signal.aborted) return stopped();
  const event = text(args.event), year = Number(args.year), topN = Number(args.topN ?? 15);
  if (!EVENT_CATEGORIES.some((item: { key: string }) => item.key === event) || !Number.isInteger(year) || year < 1 || year > 9999 ||
      !Number.isInteger(topN) || topN < 1 || topN > 60 || !Array.isArray(args.persons) || args.persons.length < 1 || args.persons.length > 6)
    return toolFailure('E_ARGS_INVALID', '请填写有效的事项、年份和 1–6 位当事人');
  const persons = [];
  for (const [index, value] of args.persons.entries()) {
    const spec = objectRecord(value);
    const who = `第 ${index + 1} 位当事人`;
    const role = ['self', 'spouse', 'family'].includes(text(spec.role)) ? text(spec.role) : index === 0 ? 'self' : 'family';
    const recordId = text(spec.recordId);
    let zone = text(spec.zone), name = text(spec.name), gender = spec.gender;
    let date: string, time: string;
    if (recordId) {
      const record = readHeadlessSourceRecord(runtime, recordId);
      if (!record) return toolFailure('E_RECORD_NOT_FOUND', `未找到命盘 ${recordId}`);
      const { params, recordType } = fieldsOfHeadlessRecord(record);
      if (recordType !== 'natal') return toolFailure('E_RECORD_NOT_FOUND', `未找到命盘 ${recordId}`);
      const moment = recordMoment(record, params, '12:00:00');
      if (!moment) return toolFailure('E_BIRTH_UNPARSEABLE', `${who}的命盘缺少有效出生资料`);
      ({ date, time } = moment);
      zone ||= text(params.zone ?? record.zone);
      name ||= text(record.name ?? record.title ?? params.name);
      gender ??= params.gender ?? record.gender;
    } else {
      if (!text(spec.birth)) return toolFailure('E_ARGS_INVALID', `${who}要给 recordId 或 birth`);
      const parsed = parseBirthInput(spec.birth, { calendar: spec.calendar === 'lunar' ? 'lunar' : 'solar' });
      if (!parsed.ok) return toolFailure(parsed.code, `${who}出生时间无法解析`);
      [date, time] = parsed.birth.split(' ');
      zone ||= parsed.zoneHint ?? '';
    }
    zone ||= '+08:00';
    if (zoneOffsetSeconds(zone) === null) return toolFailure('E_ARGS_INVALID', `${who}的时区无效`);
    const sex = gender == null || headlessGender(gender) === 'male' ? 1 : headlessGender(gender) === 'female' ? 0 : -1;
    try {
      persons.push({ role, name, gender: sex, bazi: personBazi({ date, time, zone, gender: sex,
        after23NewDay: defaultAfter23NewDay() ? 1 : 0, lateZiHourUseNextDay: defaultLateZiHourUseNextDay() ? 1 : 0 }) });
    } catch (error) { return toolFailure('E_ARGS_INVALID', `${who}八字未取到：${why(error)}`); }
  }

  try {
    const result = buildPersonalizedDates({ event, persons, year, topN, strongOnly: args.strongOnly === true });
    const content = buildRiziSnapshotText({ event, year, persons, result, selectedYmd: null }).trim();
    const dates = (result.list || []).map(({ ymd, score, lunar, ganzhi }: { ymd: string; score: number; lunar: string; ganzhi: string }) =>
      ({ ymd, score, lunar, ganzhi }));
    return runtime.signal.aborted ? stopped() : { ok: true as const, data: { content, count: result.count || 0, dates },
      summary: `日子馆 ${result.label || event} ${year} 年 ${dates.length} 日` };
  } catch (error) { return toolFailure('E_ARGS_INVALID', `日子馆未取到结果：${why(error)}`); }
}

const liqiSchoolKeys: Record<string, readonly string[]> = {
  xuankong: ['yun', 'xiangShan', 'year', 'month', 'jian', 'tiVariant', 'xkDeep'],
  sanhe: ['shuiKou', 'waterFlow', 'sanheDeep', 'sands'], zibai: ['year', 'month', 'zbDate'], qiankun: ['zuoGua', 'waters'],
  bazhai: ['zuoGua', 'ming', 'zhaiMode', 'bazhaiDeep', 'yun'], jinsuo: ['sectors', 'jsDeep', 'jsShans', 'jsXings'],
  fuxing: ['fx', 'fxWaters'], jingyin: ['jy'], dagua: ['dg', 'yun', 'year'], xingshi: ['xs'],
  zeri: ['zr'], liufa: ['lf'], mingli: ['ml'], luopan: ['lp'],
};

function mergedLiqiParams(defaults: ToolRecord, params: ToolRecord) {
  return Object.fromEntries(Object.entries(defaults).map(([key, fallback]) => {
    if (!Object.hasOwn(params, key)) return [key, fallback];
    const value = params[key];
    if (!Object.keys(objectRecord(fallback)).length || !value || typeof value !== 'object' || Array.isArray(value)) return [key, value];
    return [key, { ...objectRecord(fallback), ...objectRecord(value) }];
  }));
}

export async function castFengshui(args: ToolRecord, runtime: HeadlessWebContext) {
  if (runtime.signal.aborted) return stopped();
  const school = text(args.school), impl = implOf(school);
  const keys = Object.hasOwn(liqiSchoolKeys, school) ? liqiSchoolKeys[school] : null;
  if (!impl && !keys) return toolFailure('E_ARGS_INVALID', '风水流派无效');
  const base = liqiDefaultState(runtime.now());
  const defaults: ToolRecord = impl ? { ...impl.defaults } : Object.fromEntries(keys!.map(key => [key, (base as ToolRecord)[key]]));
  const label = (SCHOOL_CN as Record<string, string>)[school] || school;
  if (args.showDefaults === true) return { ok: true as const, data: { school, defaults,
    content: `【风水·${label}】可填参数(值为页面初值):\n${JSON.stringify(defaults, null, 1)}` }, summary: `${label} 参数清单` };

  const params = objectRecord(args.params);
  const values = mergedLiqiParams(defaults, params);
  const ignoredParams = Object.keys(params).filter(key => !Object.hasOwn(defaults, key));
  const state = impl ? { ...base, regStates: { [school]: values } } : { ...base, ...values };
  try {
    const result = computeLiqi(school, state);
    if (!result || result.available === false) return {
      ...toolFailure('E_ARGS_INVALID', school === 'mingli'
        ? `${label}参数不全：在 params 里填写命主出生年与性别`
        : `${label}参数不全：请补齐 params 中的必填项`),
      data: { school, available: false },
    };
    let content = buildSnapshot(school, result).trim();
    const maxChars = Number(args.maxChars);
    if (Number.isInteger(maxChars) && maxChars > 0 && content.length > maxChars)
      content = `${content.slice(0, maxChars)}\n…(已截断,调大 maxChars 看全文)`;
    return runtime.signal.aborted ? stopped() : { ok: true as const, data: { school, available: true, content,
      ...(ignoredParams.length ? { ignoredParams } : {}) }, summary: `风水·${label} 起局` };
  } catch (error) { return toolFailure('E_ARGS_INVALID', `${label}起局失败：${why(error)}。先用 showDefaults:true 看参数形状`); }
}

async function prepareElection(source: HeadlessSource, options: ToolRecord, runtime: HeadlessWebContext, assumptions: string[]) {
  const { payload, extra, settings } = divinationRecordOptions(source);
  const base = { ...extra, ...payload };
  const topic = text(options.topicId) || text(base.topicId) || 'marriage';
  const savedSchool = text(extra.westSchool) || 'modern_main';
  const school = text(options.westSchool) || text(base.westSchool) || savedSchool;
  if (!Object.hasOwn(TOPIC_MASTER, topic) || !WEST_SCHOOL_ORDER.includes(school))
    return toolFailure('E_ARGS_INVALID', '择日流派或用事类别无效');

  const hsys = hasValue(options.hsys) ? options.hsys : school !== savedSchool ? schoolOf(school).hsys ?? settings.hsys
    : hasValue(settings.hsys) ? settings.hsys : schoolOf(school).hsys;
  const geo = divinationGeo(source, settings, options, hsys);
  if (!validDivinationGeo(geo))
    return toolFailure('E_ARGS_INVALID', '宫制或黄道设置无效');
  const castChart = (moment: string, location: ElectionGeo) => castDivinationChart(runtime, moment, location);

  const electionParams = { ...objectRecord(base.electionParams) };
  for (const spec of ELECTION_PARAM_SPEC) {
    const key = `ep_${spec.key}`;
    const value = options[key] !== undefined ? options[key] : base[key];
    if (value === '') delete electionParams[spec.key];
    else {
      const choice = spec.options.find((item: { value: unknown }) => String(item.value) === String(value));
      if (choice) electionParams[spec.key] = choice.value;
    }
  }
  const pick = (key: string) => options[key] !== undefined ? options[key] : base[key];
  const runOpts = { ...judgeLayerOverrides(), westSchool: school, electionParams,
    tradeSide: text(pick('tradeSide')), talismanStar: text(pick('talismanStar')),
    surgeryPart: text(pick('surgeryPart')), surgeryPartOpposite: [true, 1, '1'].includes(pick('surgeryPartOpposite') as boolean | number | string),
    crisisBase: base.crisisBase };
  const natalId = text(pick('natalRecordId'));
  const crisisInput = text(pick('crisisDate'));
  if (crisisInput && !parseCivilInputDate(crisisInput)) return toolFailure('E_ARGS_INVALID', '危象日日期无效');
  const crisisDate = crisisInput && civilInputDateKey(crisisInput).replaceAll('/', '-');
  const natal = natalId ? await normalizeHeadlessSource({ kind: 'record', cid: natalId }, runtime) : null;
  let natalFacts: ReturnType<typeof buildFacts> | undefined;
  if (natal?.ok && natal.source.recordType === 'natal') {
    try {
      const person = natal.source;
      natalFacts = buildFacts(await castChart(`${person.date} ${person.time}`, { ...geo, zone: person.zone, lat: person.lat,
        lon: person.lon, gpsLat: person.latitude, gpsLon: person.longitude }));
    } catch { /* Optional comparisons are independent of the election chart. */ }
  }
  if (natalId && !natalFacts) assumptions.push('本命盘未取到，本次按无本命合参判读');
  if (crisisDate) {
    runOpts.crisisBase = null;
    try {
      const moonLon = buildFacts(await castChart(`${crisisDate} 12:00:00`, geo))?.planets?.moon?.lon;
      if (typeof moonLon === 'number' && Number.isFinite(moonLon)) runOpts.crisisBase = { date: crisisDate, moonLon };
    } catch { /* Optional comparisons are independent of the election chart. */ }
    if (!runOpts.crisisBase) assumptions.push('危象日未取得月亮位置');
  }
  return runtime.signal.aborted ? stopped() : { ok: true as const, topic, geo, castChart, natalFacts, runOpts };
}

export async function castElectionMoment(source: HeadlessSource, options: ToolRecord, runtime: HeadlessWebContext, assumptions: string[]) {
  if (runtime.signal.aborted) return stopped();
  const prepared = await prepareElection(source, options, runtime, assumptions);
  if (!prepared.ok) return prepared;
  const { topic, geo, castChart, natalFacts, runOpts } = prepared;
  try {
    const chart = await castChart(`${source.date} ${source.time}`, geo);
    const report = runElection(chart, topic, natalFacts, undefined, runOpts);
    const content = report?.overall ? buildElectionSnapshot(report, {}) : '';
    if (!content) return toolFailure('E_SNAPSHOT_MISSING', '择日盘未返回完整的判读正文');
    return { ok: true as const, content: divinationChartParamNote(content, options) };
  } catch (error) {
    return runtime.signal.aborted ? stopped() : { ...toolFailure('E_CAST_BACKEND_FAILED', why(error)), retryable: true };
  }
}

export async function scanElectionMoments(args: ToolRecord, runtime: HeadlessWebContext) {
  if (runtime.signal.aborted) return stopped();
  const mode = args.mode === 'days' ? 'days' : 'hours';
  const limit = Number(args.limit ?? 5);
  if (!Number.isInteger(limit) || limit < 1 || limit > 17 || (args.mode != null && args.mode !== 'days' && args.mode !== 'hours'))
    return toolFailure('E_ARGS_INVALID', '扫描方式或返回名次数无效');
  const built = await normalizeHeadlessSource(args.source, runtime);
  if (!built.ok) return built;
  const { source, assumptions } = built;
  if (runtime.signal.aborted) return stopped();
  try {
    const prepared = await prepareElection(source, objectRecord(args.options), runtime, assumptions);
    if (!prepared.ok) return prepared;
    const { geo, topic, castChart, natalFacts, runOpts } = prepared;
    const scans = await runElectionScan({ mode, baseMoment: `${source.date} ${source.time}`, geo, topicId: topic,
      castChart, natalFacts, runOpts, concurrency: 4, isCancelled: () => runtime.signal.aborted,
      onProgress: ({ done, total }) => { if (!runtime.signal.aborted) runtime.progress(`已评 ${done}/${total} 个时刻`, done, total); },
    });
    if (scans.cancelled || runtime.signal.aborted) return stopped();
    const best = scans.rows[0];
    if (!best) return { ...toolFailure('E_CAST_BACKEND_FAILED', '候选时刻一个也没排出来，请检查本机计算服务'), retryable: true };
    const ranked = scans.rows.slice(0, limit).map(({ moment, score, grade, crit, high }) => ({ time: moment, score, grade, crit, high }));
    return { ok: true as const, data: { mode, total: scans.rows.length, failed: scans.errors.length, ranked,
      recommendation: buildScanRecommendation(scans.rows) },
      summary: `${mode === 'days' ? '14 日' : '当日逐时'}择优：${scans.rows.length} 个时刻已评，最高 ${best.score} 分（${best.moment}）`,
      ...(assumptions.length ? { assumptions } : {}) };
  } catch (error) { return runtime.signal.aborted ? stopped() : toolFailure('E_ARGS_INVALID', why(error)); }
}
