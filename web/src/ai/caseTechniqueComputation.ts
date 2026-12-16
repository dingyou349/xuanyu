import { smallDivinationCaseKey, buildSavedSmallDivinationContext } from '../platform/smallDivinationCase';
import { buildSavedHuangjiContext } from '../platform/huangjiCase';
import { buildSavedSanshiContext } from '../platform/sanshiCase';
import { pairComputationSignature, type PairComputedResults } from './pairContext';
import { liurenEventRequests, liurenSnapshotGods, liurenSnapshotParams, optionsFrom, placeFrom, validPlace } from '../renderers/liuren/liurenSource';
import { loadTongshuSettings } from '../platform/calendar/tongshuSettings';
import { defaultAfter23NewDay, defaultLateZiHourUseNextDay } from '../platform/yizhangjing/dayBoundary.js';
import {mundaneSettingsFingerprint} from './mundaneMountComputation';
import { savedManualCaseKey, buildSavedManualCaseContext } from './savedManualCaseContext';
import { TIMEPOINT_COMPUTABLE_TECHNIQUES } from './originalTechniqueRegistry';

type DataRecord = Record<string, unknown>;
const asRec = (value: unknown): DataRecord =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as DataRecord) : {};

export type CaseTechniqueOutcome = PairComputedResults['self'][string];
type Outcome = CaseTechniqueOutcome;
export type CaseTechniqueCache = { source: string | null; tongshuSettings: string | null; dayBoundary: string | null; mundaneSettings:string|null; version: number; entries: Map<string, Outcome>; requests: Map<string, number> };
type Options = { signal?: AbortSignal; onProgress?: (result: PairComputedResults) => void; cache?: CaseTechniqueCache };
export const assertTimepointActive = (signal?: AbortSignal) => {
  if (signal?.aborted) throw Error('计算已取消');
};
export const timepointMissing = (error: unknown): Outcome => ({
  status: 'missing',
  content: `未提供：${error instanceof Error ? error.message : String(error)}`,
});
export const timepointOrigin = (chart: unknown) =>
  asRec(asRec(chart).aiSource).namespace === 'quick' ? '即时起课' : '按事盘时间补算';
export function requireTimepointPlace(chart: unknown, signal?: AbortSignal) {
  assertTimepointActive(signal);
  const chartRec = asRec(chart);
  const rawParams = chartRec.params;
  const place = rawParams && typeof rawParams === 'object' ? placeFrom(rawParams) : undefined;
  if (chartRec.recordType !== 'case' || !place || !validPlace(place)) {
    throw Error('缺少有效的起课时间、时区或地点');
  }
  return place;
}
export const timepointDateParts = (value: string) =>
  /^(-?\d{1,6})[-/](\d{1,2})[-/](\d{1,2})$/.exec(value)?.slice(1).map(Number);
export const timepointTimeParts = (value: string) =>
  /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(value)?.slice(1).map((part) => Number(part || 0));
export const sameNumberParts = (a?: number[] | null, b?: number[] | null) =>
  !!a && !!b && a.length === b.length && a.every((n, i) => n === b[i]);

const cancelled = assertTimepointActive;
const missing = timepointMissing;
const ownLiureng = (chart: DataRecord) => ['liureng-gods', 'liureng', 'liuren'].includes(String(chart.kind || ''));
const ownQimen = (chart: DataRecord) => ['qimen', 'dunjia'].includes(String(chart.kind || ''));
const ownLiuyao = (chart: DataRecord) => ['guazhan', 'liuyao', 'sixyao'].includes(String(chart.kind || ''));
const quickEvent = (chart: DataRecord) =>
  chart.recordType === 'case' && asRec(chart.aiSource).namespace === 'quick' && asRec(chart.result).aiQuickTimepoint === true;

export { TIMEPOINT_COMPUTABLE_TECHNIQUES } from './originalTechniqueRegistry';
/** Match the reference's batch choice: Qimen is selected deliberately by hand. */
export const TIMEPOINT_BATCH_TECHNIQUES: readonly string[] = TIMEPOINT_COMPUTABLE_TECHNIQUES.filter(key => key !== 'qimen');
const TIMEPOINT_COMPUTABLE_SET = new Set(TIMEPOINT_COMPUTABLE_TECHNIQUES);

function canComputeCaseTechnique(chart: DataRecord, key: string, savedKey: string | null): boolean {
  if (key === savedKey) return true;
  if (key === 'guice') return quickEvent(chart);
  return TIMEPOINT_COMPUTABLE_SET.has(key) || key === 'sixyao';
}

/** Each workspace owns one bounded cache for its current source, never a global store. */
export function createCaseTechniqueCache(): CaseTechniqueCache {
  return { source: null, tongshuSettings: null, dayBoundary: null, mundaneSettings:null, version: 0, entries: new Map(), requests: new Map() };
}

export function cachedCaseTechniqueResults(cache: CaseTechniqueCache, chart: unknown, keys: string[]): PairComputedResults {
  const chartRec = asRec(chart);
  const source = pairComputationSignature(chartRec, null, []);
  if (cache.source !== source) {
    cache.source = source;
    cache.version += 1;
    cache.entries.clear();
    cache.requests.clear();
  }
  const mundaneSettings=mundaneSettingsFingerprint(chartRec,['mundane']);
  if(cache.mundaneSettings!==mundaneSettings){cache.mundaneSettings=mundaneSettings;cache.version++;cache.entries.delete('mundane');cache.requests.delete('mundane');}
  const tongshuSettings = JSON.stringify(loadTongshuSettings());
  if (cache.tongshuSettings !== tongshuSettings) {
    cache.tongshuSettings = tongshuSettings;
    cache.version += 1;
    cache.entries.delete('tongshu');
    cache.requests.delete('tongshu');
  }
  const dayBoundary = `${defaultAfter23NewDay()}/${defaultLateZiHourUseNextDay()}`;
  if (cache.dayBoundary !== dayBoundary) {
    cache.dayBoundary = dayBoundary;
    cache.version += 1;
    for (const key of ['qimen', 'sanshiunited', 'shenyishu', 'taixuan', 'wuzhao', 'huangji', 'guice', 'sixyao', 'liuyao']) {
      cache.entries.delete(key);
      cache.requests.delete(key);
    }
  }
  const self: PairComputedResults['self'] = {};
  for (const key of new Set(keys)) {
    const value = cache.entries.get(key);
    if (value) self[key] = value;
  }
  return { signature: pairComputationSignature(chartRec, null, keys), self, partner: {}, relationships: [] };
}

/** True only when at least one selected case technique has a real computation or a saved-result reader. */
export function hasCaseTechniqueCalculation(chart: unknown, keys: string[]): boolean {
  const chartRec = asRec(chart);
  if (chartRec.recordType !== 'case') return false;
  const savedKey = savedManualCaseKey(chartRec);
  return keys.some(key => canComputeCaseTechnique(chartRec, key, savedKey));
}

export async function buildTimepointLiuyaoContext(chart: unknown, signal?: AbortSignal): Promise<Outcome> {
  return (await import('./timepointLiuyaoContext')).buildTimepointLiuyaoContext(chart, signal);
}

/** Default timepoint Jin Kou uses the event's actual horizon and direct civil time. */
export async function buildTimepointJinkouContext(chart: unknown, signal?: AbortSignal): Promise<Outcome> {
  try {
    const chartRec = asRec(chart);
    const params = asRec(chartRec.params);
    const place = requireTimepointPlace(chartRec, signal);
    // Other event types' options are not 金口诀 settings. These are explicit
    // defaults, including the boundary convention, rather than saved settings.
    const basis = { ...params, options: { timeAlg: 1, after23NewDay: true, lateZiHourUseNextDay: true } };
    const requests = liurenEventRequests(basis, optionsFrom(basis, true));
    const [{ calculateChartNative }, { buildJinKouData }, { buildJinKouSnapshotText }, { GanZiWuXing, ZiList }] = await Promise.all([
      import('../platform/tauriBridge'), import('../platform/jinkou/JinKouCalc.js'),
      import('./original/mantic/jinkouSnapshot'), import('../platform/liureng/LRConst.js'),
    ]);
    cancelled(signal);
    const [calendar, astro] = await Promise.all([
      calculateChartNative<DataRecord>(requests.calendar), calculateChartNative<DataRecord>(requests.astro),
    ]);
    cancelled(signal);
    const raw = asRec(asRec(calendar?.result).liureng), nongli = asRec(raw.nongli);
    const hour = (ZiList as string[]).find(branch => String(nongli.time || '').includes(branch));
    const wuxing = GanZiWuXing[String(nongli.dayGanZi || '').charAt(0)];
    const isDiurnal = asRec(asRec(astro?.result).chart).isDiurnal;
    if (!raw.fourColumns || !nongli.monthGanZi || !nongli.jiedelta || !hour || !wuxing || typeof isDiurnal !== 'boolean')
      throw Error('未取得完整的同课四柱、节气或真实昼夜');
    const gender = params.gender === 'female' ? 0 : params.gender === 'male' ? 1 : -1;
    const data = buildJinKouData(raw, { diFen: hour, guirengType: 0, isDiurnal, wuxing, gender });
    if (!data?.ready || !Array.isArray(data.rows) || data.rows.length !== 4 ||
        data.rows.some((row: unknown) => { const r = asRec(row); return !r.label || !r.content; }) || !data.topInfo?.yuejiang)
      throw Error('金口诀没有返回完整四位');
    // The calendar returns true solar time in birth even for civil-time pillars.
    const text = buildJinKouSnapshotText(liurenSnapshotParams(place), liurenSnapshotGods(raw), null, data, wuxing, 0, gender);
    if (!text?.trim() || !text.includes('[金口诀四位]') || /\bundefined\b|\bNaN\b/.test(text)) throw Error('金口诀快照不完整');
    return { status: 'ready', content: text, sourceNote: `${timepointOrigin(chartRec)}（默认金口诀；直接时间；23 时换日、晚子时次日干）` };
  } catch (error) { return missing(error); }
}

/** Restore the service's real Taiyi result using the reference event defaults. */
export async function buildTimepointTaiyiContext(chart: unknown, signal?: AbortSignal): Promise<Outcome> {
  try {
    const chartRec = asRec(chart);
    const params = asRec(chartRec.params);
    const place = requireTimepointPlace(chartRec, signal);
    const [{ calculateChartNative }, { buildTaiyiBackendRequest }, { buildSavedTaiyiContext }] = await Promise.all([
      import('../platform/tauriBridge'), import('../platform/taiyi/backendRequest'), import('./savedTaiyiContext'),
    ]);
    cancelled(signal);
    const options = { style: 3, tn: 0, timeBasis: 'direct' as const, after23NewDay: true, lateZiHourUseNextDay: true, gameTheory: false };
    const request = buildTaiyiBackendRequest({
      params: { ...params, latitude: place.latitude, longitude: place.longitude },
      ...options, sex: params.gender === 'female' ? 0 : 1, includeDisplayMetadata: true,
    });
    const response = await calculateChartNative<DataRecord>(request);
    cancelled(signal);
    const result = buildSavedTaiyiContext({ recordType: 'case', kind: 'taiyi', params: { ...params, options }, result: response?.result,
      settings: { schema: 'taiyi-case-v1', source: 'backend' } });
    if (result.status !== 'ready') return result;
    return { status: 'ready', content: result.content, sourceNote: `${timepointOrigin(chartRec)}（默认时计·统宗；直接时间）` };
  } catch (error) { return missing(error); }
}

/** Compute the pan and snapshot once for both event Qimen and the three-style cast. */
export async function calculateTimepointQimenCase(chart: unknown, signal?: AbortSignal) {
  const chartRec = asRec(chart);
  const params = asRec(chartRec.params);
  const place = requireTimepointPlace(chartRec, signal);
  const year = Number(/^(-?\d+)/.exec(place.date)?.[1]);
  if (!Number.isInteger(year)) throw Error('起课年份无效');
  const settings = asRec(asRec(chartRec.settings).qimen);
  const [{ calculateChartNative }, { fetchPreciseJieqiSeed }, { calcDunJia, buildDunJiaSnapshotText }, { formatQimenSnapshotOverview },
    { buildLocalJieqiYearSeed }, { qimenTimeOptions }, { addDisplayYears }] = await Promise.all([
    import('../platform/tauriBridge'), import('../platform/mundane/nativeRequest'),
    import('../platform/qimen/DunJiaCalc'), import('../platform/qimen/qimenSnapshotOverview'),
    import('../platform/zeri/localNongliAdapter.js'), import('../platform/qimen/qimenFormat'), import('../platform/qimen/dateStrSafe.js'),
  ]);
  cancelled(signal);
  const timeOptions = qimenTimeOptions({ options: {
    after23NewDay: defaultAfter23NewDay(), lateZiHourUseNextDay: defaultLateZiHourUseNextDay(), ...settings,
  } });
  const request = liurenEventRequests(params, optionsFrom({ options: timeOptions }, true)).calendar;
  const calendar = calculateChartNative<DataRecord>(request);
  const solarCalendar = timeOptions.timeAlg === 0 ? calendar : calculateChartNative<DataRecord>({
    ...request, params: { ...request.params, options: { ...request.params.options, timeAlg: 0 } },
  }).catch(() => null);
  const seedYears = [addDisplayYears(year, -1), year, addDisplayYears(year, 1)];
  const [calendarResult, solarResult, ...seeds] = await Promise.all([
    calendar, solarCalendar,
    ...seedYears.map(seedYear => buildLocalJieqiYearSeed(seedYear, place.zone) ?? fetchPreciseJieqiSeed({ year: seedYear, zone: place.zone })),
  ]);
  cancelled(signal);
  const raw = asRec(asRec(calendarResult?.result).liureng);
  const nongli = asRec(raw.nongli);
  if (!nongli.birth || !nongli.yearJieqi || !nongli.monthGanZi || !nongli.dayGanZi || !nongli.time || !raw.fourColumns)
    throw Error('未取得完整的同课农历四柱');
  if (seeds.some(seed => !seed || Object.keys(seed).length !== 24 || Object.values(seed).some((value: unknown) => !asRec(value).time)))
    throw Error('未取得完整的节气数据');
  const jieqiYearSeeds = Object.fromEntries(seeds.map((seed, index) => [seedYears[index], seed]));
  const fields = { date: { value: place.date }, time: { value: place.time }, zone: { value: place.zone } };
  const solarNongli = asRec(asRec(asRec(solarResult?.result).liureng).nongli);
  const pan = calcDunJia(fields, { ...nongli, bazi: { fourColumns: raw.fourColumns } }, {
    paiPanType: 3, chartCategory: 'shi', qijuMethod: 'zhirun', school: '转盘', kongMode: 'day', yimaMode: 'day',
    shiftPalace: 0, fengJu: false, zhirunLeapDays: 9, zhiShiType: 0, yueJiaQiJuType: 0,
    sex: params.gender === 'female' ? 0 : 1, ...settings, ...timeOptions,
  }, { jieqiYearSeeds, displaySolarTime: solarNongli.birth ?? nongli.birth });
  cancelled(signal);
  if (!pan || !Array.isArray(pan.cells) || pan.cells.length !== 9) throw Error('奇门没有返回完整九宫');
  pan.faRelatedPeople = [];
  const content = formatQimenSnapshotOverview(buildDunJiaSnapshotText(pan));
  if (!content?.trim() || !content.includes('[九宫方盘]') || /\bundefined\b|\bNaN\b/.test(content)) throw Error('奇门快照不完整');
  return { pan, content, timeAlg: timeOptions.timeAlg };
}

export async function buildTimepointQimenContext(chart: unknown, signal?: AbortSignal): Promise<Outcome> {
  try {
    const chartRec = asRec(chart);
    const { content, timeAlg } = await calculateTimepointQimenCase(chartRec, signal);
    const choice = asRec(chartRec.settings).qimen ? '奇门' : '默认时家转盘·置闰';
    return { status: 'ready', content, sourceNote: `${timepointOrigin(chartRec)}（${choice}；${timeAlg === 0 ? '真太阳时' : '直接时间'}）` };
  } catch (error) { return missing(error); }
}

/** Restore the source's saved result first; time-based supplements are separate, source-bound layers. */
export async function prepareCaseTechniqueResults(chart: unknown, keys: string[], options: Options = {}): Promise<PairComputedResults> {
  cancelled(options.signal);
  const chartRec = asRec(chart);
  const chartKind = String(chartRec.kind || '');
  const chartSettings = asRec(chartRec.settings);
  const chartAiSource = asRec(chartRec.aiSource);
  const chartParams = asRec(chartRec.params);
  const result: PairComputedResults = options.cache
    ? cachedCaseTechniqueResults(options.cache, chartRec, keys)
    : { signature: pairComputationSignature(chartRec, null, keys), self: {}, partner: {}, relationships: [] };
  const cacheVersion = options.cache?.version;
  if (Object.keys(result.self).length) options.onProgress?.({ ...result, self: { ...result.self } });
  const savedKey = savedManualCaseKey(chartRec);
  const tasks = [...new Set(keys)].filter(key => !result.self[key] && canComputeCaseTechnique(chartRec, key, savedKey));
  await Promise.all(tasks.map(async key => {
    const requestVersion = options.cache ? (options.cache.requests.get(key) ?? 0) + 1 : 0;
    options.cache?.requests.set(key, requestVersion);
    let value: Outcome;
    try {
      if (key === smallDivinationCaseKey(chartRec)) {
        value = buildSavedSmallDivinationContext(chartRec, key as import('../platform/smallDivinationCase').SmallDivinationKey);
      } else if (['taixuan','jingjue','shenyishu','wuzhao'].includes(key) && (await import('./savedManticCaseContext')).savedNativeManticCaseKey(chartRec) === key) {
        value = (await import('./savedManticCaseContext')).buildSavedNativeManticContext(chartRec, key as import('./savedManticCaseContext').SavedNativeManticKey);
      } else if (key === savedKey) {
        value = await buildSavedManualCaseContext(chartRec, savedKey, options.signal);
      } else if (key === 'guice') {
        value = await (await import('./timepointGuiceContext')).buildTimepointGuiceContext(chartRec, options.signal);
      } else if (key === 'liureng') {
        const { buildSavedLiurengContext } = await import('./savedLiurengContext');
        // Other event types don't supply a person's birth or six-ren settings.
        const input = ownLiureng(chartRec) ? chartRec : { ...chartRec, kind: 'liureng-gods', result: {},
          params: { ...chartParams, options: { liurengBirth: '' } } };
        value = await buildSavedLiurengContext(input, options.signal);
        if (!ownLiureng(chartRec) && value.status === 'ready') value = { ...value, sourceNote: '按事盘时间补算（六壬默认起课法）' };
      } else if (key === 'qimen') {
        value = ownQimen(chartRec) && chartAiSource.namespace !== 'quick'
          ? (await import('./savedQimenContext')).buildSavedQimenContext(chartRec)
          : await buildTimepointQimenContext(chartRec, options.signal);
      } else if (key === 'taiyi') {
        value = chartKind === 'taiyi' && chartAiSource.namespace !== 'quick'
          ? (await import('./savedTaiyiContext')).buildSavedTaiyiContext(chartRec)
          : await buildTimepointTaiyiContext(chartRec, options.signal);
      } else if (key === 'jinkou') {
        value = chartKind === 'jinkou' && chartAiSource.namespace !== 'quick'
          ? await (await import('./savedJinkouContext')).buildSavedJinkouContext(chartRec, options.signal)
          : await buildTimepointJinkouContext(chartRec, options.signal);
      } else if (key === 'sanshiunited') {
        const savedModule = chartSettings.module;
        value = (['sanshi', 'sanshiunited'].includes(chartKind) || savedModule === 'sanshiunited') && chartAiSource.namespace !== 'quick'
          ? buildSavedSanshiContext(chartRec)
          : await (await import('./timepointSanshi')).buildTimepointSanshiContext(chartRec, options.signal);
      } else if (key === 'shenyishu') {
        value = (chartKind === key || chartSettings.module === key) && chartAiSource.namespace !== 'quick'
          ? { status: 'missing', reason: 'unsupported', content: '未提供：请使用该事盘的已存神易数盘面' }
          : await (await import('./timepointShenyishu')).buildTimepointShenyishuContext(chartRec, options.signal);
      } else if (key === 'jingjue' || key === 'taixuan') {
        value = (chartKind === key || chartSettings.module === key) && chartAiSource.namespace !== 'quick'
          ? { status: 'missing', reason: 'unsupported', content: '未提供：请使用该事盘的已存盘面' }
          : await (await import('./timepointSeeded')).buildTimepointSeeded(chartRec, key, options.signal);
      } else if (key === 'wuzhao') {
        value = (chartKind === key || chartSettings.module === key) && chartAiSource.namespace !== 'quick'
          ? { status: 'missing', reason: 'unsupported', content: '未提供：请使用该事盘的已存五兆盘面' }
          : await (await import('./timepointWuzhao')).buildTimepointWuzhao(chartRec, options.signal);
      } else if (key === 'huangji') {
        value = (['huangji', 'wangji'].includes(chartKind) || ['huangji', 'wangji'].includes(String(chartSettings.module || ''))) && chartAiSource.namespace !== 'quick'
          ? buildSavedHuangjiContext(chartRec)
          : await (await import('./timepointHuangji')).buildTimepointHuangji(chartRec, options.signal);
      } else if (key === 'horary' || key === 'election') {
        value = await (await import('./horaryElectionContext')).buildHoraryElectionContext(chartRec, key, options.signal);
      } else if(key==='mundane'){
        value=await (await import('./mundaneMountComputation')).buildMundaneCaseContext(chartRec,options.signal);
      } else if (key === 'huangli' || key === 'tongshu') {
        value = chartKind === key && chartAiSource.namespace !== 'quick'
          ? { status: 'missing', reason: 'unsupported', content: '未提供：请使用该事盘的已存日课' }
          : await (await import('./timepointCalendar')).buildTimepointCalendar(chartRec, key, options.signal);
      } else if (key === 'xiaoliuren' || key === 'xiaochengtu' || key === 'feigong') {
        // A saved cast can contain manual or random inputs. Never replace it
        // with a different time-derived result; permit only a same-source snapshot.
        value = chartKind === key && chartAiSource.namespace !== 'quick'
          ? { status: 'missing', reason: 'unsupported', content: '未提供：请使用该事盘的已存盘面' }
          : await (await import('./timepointOtherDivination')).buildTimepointOtherDivination(chartRec, key, options.signal);
      } else {
        value = ownLiuyao(chartRec) && chartAiSource.namespace !== 'quick'
          ? await (await import('./savedLiuyaoContext')).buildSavedLiuyaoMountContext(chartRec)
          : await buildTimepointLiuyaoContext(chartRec, options.signal);
      }
    } catch (error) { value = missing(error); }
    cancelled(options.signal);
    if (value.status === 'ready' && options.cache && options.cache.version === cacheVersion && options.cache.requests.get(key) === requestVersion)
      options.cache.entries.set(key, value);
    result.self[key] = value;
    options.onProgress?.({ ...result, self: { ...result.self } });
  }));
  cancelled(options.signal);
  return result;
}
