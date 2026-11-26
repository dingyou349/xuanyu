import { smallDivinationCaseKey, buildSavedSmallDivinationContext } from '../platform/smallDivinationCase';
import { buildSavedHuangjiContext } from '../platform/huangjiCase';
import { buildSavedSanshiContext } from '../platform/sanshiCase';
import { pairComputationSignature, type PairComputedResults } from './pairContext';
import { liurenEventRequests, liurenSnapshotGods, liurenSnapshotParams, optionsFrom, placeFrom, validPlace } from '../renderers/liureng/liurenSource';
import { loadTongshuSettings } from '../platform/calendar/tongshuSettings';
import { defaultAfter23NewDay, defaultLateZiHourUseNextDay } from '../platform/yizhangjing/dayBoundary.js';
import {mundaneSettingsFingerprint} from './mundaneMountComputation';
import { savedManualCaseKey, buildSavedManualCaseContext } from './savedManualCaseContext';
import { TIMEPOINT_COMPUTABLE_TECHNIQUES } from './originalTechniqueRegistry';

export type CaseTechniqueOutcome = PairComputedResults['self'][string];
type Outcome = CaseTechniqueOutcome;
export type CaseTechniqueCache = { source: string | null; tongshuSettings: string | null; dayBoundary: string | null; mundaneSettings:string|null; version: number; entries: Map<string, Outcome>; requests: Map<string, number> };
type Options = { signal?: AbortSignal; onProgress?: (result: PairComputedResults) => void; cache?: CaseTechniqueCache };
const cancelled = (signal?: AbortSignal) => { if (signal?.aborted) throw Error('计算已取消'); };
const missing = (error: unknown): Outcome => ({ status: 'missing', content: `未提供：${error instanceof Error ? error.message : String(error)}` });
const ownLiureng = (chart: any) => ['liureng-gods', 'liureng', 'liuren'].includes(chart?.kind);
const ownQimen = (chart: any) => ['qimen', 'dunjia'].includes(chart?.kind);
const ownLiuyao = (chart: any) => ['guazhan', 'liuyao', 'sixyao'].includes(chart?.kind);
const quickEvent = (chart: any) => chart?.recordType === 'case' && chart.aiSource?.namespace === 'quick' && chart.result?.aiQuickTimepoint === true;

export { TIMEPOINT_COMPUTABLE_TECHNIQUES } from './originalTechniqueRegistry';
/** Match the reference's batch choice: Qimen is selected deliberately by hand. */
export const TIMEPOINT_BATCH_TECHNIQUES: readonly string[] = TIMEPOINT_COMPUTABLE_TECHNIQUES.filter(key => key !== 'qimen');
const TIMEPOINT_COMPUTABLE_SET = new Set(TIMEPOINT_COMPUTABLE_TECHNIQUES);

function canComputeCaseTechnique(chart: any, key: string, savedKey: string | null): boolean {
  if (key === savedKey) return true;
  if (key === 'guice') return quickEvent(chart);
  return TIMEPOINT_COMPUTABLE_SET.has(key) || key === 'sixyao';
}

/** Each workspace owns one bounded cache for its current source, never a global store. */
export function createCaseTechniqueCache(): CaseTechniqueCache {
  return { source: null, tongshuSettings: null, dayBoundary: null, mundaneSettings:null, version: 0, entries: new Map(), requests: new Map() };
}

export function cachedCaseTechniqueResults(cache: CaseTechniqueCache, chart: any, keys: string[]): PairComputedResults {
  const source = pairComputationSignature(chart, null, []);
  if (cache.source !== source) {
    cache.source = source;
    cache.version += 1;
    cache.entries.clear();
    cache.requests.clear();
  }
  const mundaneSettings=mundaneSettingsFingerprint(chart,['mundane']);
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
  return { signature: pairComputationSignature(chart, null, keys), self, partner: {}, relationships: [] };
}

/** True only when at least one selected case technique has a real computation or a saved-result reader. */
export function hasCaseTechniqueCalculation(chart: any, keys: string[]): boolean {
  if (chart?.recordType !== 'case') return false;
  const savedKey = savedManualCaseKey(chart);
  return keys.some(key => canComputeCaseTechnique(chart, key, savedKey));
}

export async function buildTimepointLiuyaoContext(chart: any, signal?: AbortSignal): Promise<Outcome> {
  return (await import('./timepointLiuyaoContext')).buildTimepointLiuyaoContext(chart, signal);
}

/** Default timepoint Jin Kou uses the event's actual horizon and direct civil time. */
export async function buildTimepointJinkouContext(chart: any, signal?: AbortSignal): Promise<Outcome> {
  try {
    cancelled(signal);
    const params = chart?.params;
    const place = params && placeFrom(params);
    if (chart?.recordType !== 'case' || !place || !validPlace(place)) throw Error('缺少有效的起课时间、时区或地点');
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
      calculateChartNative<any>(requests.calendar), calculateChartNative<any>(requests.astro),
    ]);
    cancelled(signal);
    const raw = calendar?.result?.liureng, nongli = raw?.nongli;
    const hour = (ZiList as string[]).find(branch => String(nongli?.time || '').includes(branch));
    const wuxing = GanZiWuXing[String(nongli?.dayGanZi || '').charAt(0)];
    const isDiurnal = astro?.result?.chart?.isDiurnal;
    if (!raw?.fourColumns || !nongli?.monthGanZi || !nongli?.jiedelta || !hour || !wuxing || typeof isDiurnal !== 'boolean')
      throw Error('未取得完整的同课四柱、节气或真实昼夜');
    const gender = params.gender === 'female' ? 0 : params.gender === 'male' ? 1 : -1;
    const data = buildJinKouData(raw, { diFen: hour, guirengType: 0, isDiurnal, wuxing, gender });
    if (!data?.ready || !Array.isArray(data.rows) || data.rows.length !== 4 ||
        data.rows.some((row: any) => !row?.label || !row?.content) || !data.topInfo?.yuejiang)
      throw Error('金口诀没有返回完整四位');
    // The calendar returns true solar time in birth even for civil-time pillars.
    const text = buildJinKouSnapshotText(liurenSnapshotParams(place), liurenSnapshotGods(raw), null, data, wuxing, 0, gender);
    if (!text?.trim() || !text.includes('[金口诀四位]') || /\bundefined\b|\bNaN\b/.test(text)) throw Error('金口诀快照不完整');
    const origin = chart?.aiSource?.namespace === 'quick' ? '即时起课' : '按事盘时间补算';
    return { status: 'ready', content: text, sourceNote: `${origin}（默认金口诀；直接时间；23 时换日、晚子时次日干）` };
  } catch (error) { return missing(error); }
}

/** Restore the service's real Taiyi result using the reference event defaults. */
export async function buildTimepointTaiyiContext(chart: any, signal?: AbortSignal): Promise<Outcome> {
  try {
    cancelled(signal);
    const params = chart?.params;
    const place = params && placeFrom(params);
    if (chart?.recordType !== 'case' || !place || !validPlace(place)) throw Error('缺少有效的起课时间、时区或地点');
    const [{ calculateChartNative }, { buildTaiyiBackendRequest }, { buildSavedTaiyiContext }] = await Promise.all([
      import('../platform/tauriBridge'), import('../platform/taiyi/backendRequest'), import('./savedTaiyiContext'),
    ]);
    cancelled(signal);
    const options = { style: 3, tn: 0, timeBasis: 'direct' as const, after23NewDay: true, lateZiHourUseNextDay: true, gameTheory: false };
    const request = buildTaiyiBackendRequest({
      params: { ...params, latitude: place.latitude, longitude: place.longitude },
      ...options, sex: params.gender === 'female' ? 0 : 1, includeDisplayMetadata: true,
    });
    const response = await calculateChartNative<any>(request);
    cancelled(signal);
    const result = buildSavedTaiyiContext({ recordType: 'case', kind: 'taiyi', params: { ...params, options }, result: response?.result,
      settings: { schema: 'taiyi-case-v1', source: 'backend' } });
    if (result.status !== 'ready') return result;
    const origin = chart?.aiSource?.namespace === 'quick' ? '即时起课' : '按事盘时间补算';
    return { status: 'ready', content: result.content, sourceNote: `${origin}（默认时计·统宗；直接时间）` };
  } catch (error) { return missing(error); }
}

/** Compute the pan and snapshot once for both event Qimen and the three-style cast. */
export async function calculateTimepointQimenCase(chart: any, signal?: AbortSignal) {
  cancelled(signal);
  const params = chart?.params;
  const place = params && placeFrom(params);
  if (chart?.recordType !== 'case' || !place || !validPlace(place)) throw Error('缺少有效的起课时间、时区或地点');
  const year = Number(/^(-?\d+)/.exec(place.date)?.[1]);
  if (!Number.isInteger(year)) throw Error('起课年份无效');
  const settings = chart.settings?.qimen;
  const [{ calculateChartNative }, { fetchPreciseJieqiSeed }, { calcDunJia, buildDunJiaSnapshotText }, { formatQimenSnapshotOverview },
    { buildLocalJieqiYearSeed }, { qimenTimeOptions }, { addDisplayYears }] = await Promise.all([
    import('../platform/tauriBridge'), import('../platform/mundane/nativeRequest'),
    import('../platform/qimen/DunJiaCalc'), import('../platform/qimen/qimenSnapshotOverview'),
    import('../platform/zeri/localNongliAdapter.js'), import('../platform/qimen/qimenAdapter'), import('../platform/qimen/dateStrSafe.js'),
  ]);
  cancelled(signal);
  const timeOptions = qimenTimeOptions({ options: {
    after23NewDay: defaultAfter23NewDay(), lateZiHourUseNextDay: defaultLateZiHourUseNextDay(), ...settings,
  } });
  const request = liurenEventRequests(params, optionsFrom({ options: timeOptions }, true)).calendar;
  const calendar = calculateChartNative<any>(request);
  const solarCalendar = timeOptions.timeAlg === 0 ? calendar : calculateChartNative<any>({
    ...request, params: { ...request.params, options: { ...request.params.options, timeAlg: 0 } },
  }).catch(() => null);
  const seedYears = [addDisplayYears(year, -1), year, addDisplayYears(year, 1)];
  const [calendarResult, solarResult, ...seeds] = await Promise.all([
    calendar, solarCalendar,
    ...seedYears.map(seedYear => buildLocalJieqiYearSeed(seedYear, place.zone) ?? fetchPreciseJieqiSeed({ year: seedYear, zone: place.zone })),
  ]);
  cancelled(signal);
  const raw = calendarResult?.result?.liureng;
  const nongli = raw?.nongli;
  if (!nongli?.birth || !nongli?.yearJieqi || !nongli?.monthGanZi || !nongli?.dayGanZi || !nongli?.time || !raw?.fourColumns)
    throw Error('未取得完整的同课农历四柱');
  if (seeds.some(seed => !seed || Object.keys(seed).length !== 24 || Object.values(seed).some((value: any) => !value?.time)))
    throw Error('未取得完整的节气数据');
  const jieqiYearSeeds = Object.fromEntries(seeds.map((seed, index) => [seedYears[index], seed]));
  const fields = { date: { value: place.date }, time: { value: place.time }, zone: { value: place.zone } };
  const pan = calcDunJia(fields, { ...nongli, bazi: { fourColumns: raw.fourColumns } }, {
    paiPanType: 3, chartCategory: 'shi', qijuMethod: 'zhirun', school: '转盘', kongMode: 'day', yimaMode: 'day',
    shiftPalace: 0, fengJu: false, zhirunLeapDays: 9, zhiShiType: 0, yueJiaQiJuType: 0,
    sex: params.gender === 'female' ? 0 : 1, ...settings, ...timeOptions,
  }, { jieqiYearSeeds, displaySolarTime: solarResult?.result?.liureng?.nongli?.birth ?? nongli.birth });
  cancelled(signal);
  if (!pan || !Array.isArray(pan.cells) || pan.cells.length !== 9) throw Error('奇门没有返回完整九宫');
  pan.faRelatedPeople = [];
  const content = formatQimenSnapshotOverview(buildDunJiaSnapshotText(pan));
  if (!content?.trim() || !content.includes('[九宫方盘]') || /\bundefined\b|\bNaN\b/.test(content)) throw Error('奇门快照不完整');
  return { pan, content, timeAlg: timeOptions.timeAlg };
}

export async function buildTimepointQimenContext(chart: any, signal?: AbortSignal): Promise<Outcome> {
  try {
    const { content, timeAlg } = await calculateTimepointQimenCase(chart, signal);
    const origin = chart?.aiSource?.namespace === 'quick' ? '即时起课' : '按事盘时间补算';
    const choice = chart.settings?.qimen ? '奇门' : '默认时家转盘·置闰';
    return { status: 'ready', content, sourceNote: `${origin}（${choice}；${timeAlg === 0 ? '真太阳时' : '直接时间'}）` };
  } catch (error) { return missing(error); }
}

/** Restore the source's saved result first; time-based supplements are separate, source-bound layers. */
export async function prepareCaseTechniqueResults(chart: any, keys: string[], options: Options = {}): Promise<PairComputedResults> {
  cancelled(options.signal);
  const result: PairComputedResults = options.cache
    ? cachedCaseTechniqueResults(options.cache, chart, keys)
    : { signature: pairComputationSignature(chart, null, keys), self: {}, partner: {}, relationships: [] };
  const cacheVersion = options.cache?.version;
  if (Object.keys(result.self).length) options.onProgress?.({ ...result, self: { ...result.self } });
  const savedKey = savedManualCaseKey(chart);
  const tasks = [...new Set(keys)].filter(key => !result.self[key] && canComputeCaseTechnique(chart, key, savedKey));
  await Promise.all(tasks.map(async key => {
    const requestVersion = options.cache ? (options.cache.requests.get(key) ?? 0) + 1 : 0;
    options.cache?.requests.set(key, requestVersion);
    let value: Outcome;
    try {
      if (key === smallDivinationCaseKey(chart)) {
        value = buildSavedSmallDivinationContext(chart, key as import('../platform/smallDivinationCase').SmallDivinationKey);
      } else if (['taixuan','jingjue','shenyishu','wuzhao'].includes(key) && (await import('./savedManticCaseContext')).savedNativeManticCaseKey(chart) === key) {
        value = (await import('./savedManticCaseContext')).buildSavedNativeManticContext(chart, key as import('./savedManticCaseContext').SavedNativeManticKey);
      } else if (key === savedKey) {
        value = await buildSavedManualCaseContext(chart, savedKey, options.signal);
      } else if (key === 'guice') {
        value = await (await import('./timepointGuiceContext')).buildTimepointGuiceContext(chart, options.signal);
      } else if (key === 'liureng') {
        const { buildSavedLiurengContext } = await import('./savedLiurengContext');
        // Other event types don't supply a person's birth or six-ren settings.
        const input = ownLiureng(chart) ? chart : { ...chart, kind: 'liureng-gods', result: {},
          params: { ...chart.params, options: { liurengBirth: '' } } };
        value = await buildSavedLiurengContext(input, options.signal);
        if (!ownLiureng(chart) && value.status === 'ready') value = { ...value, sourceNote: '按事盘时间补算（六壬默认起课法）' };
      } else if (key === 'qimen') {
        value = ownQimen(chart) && chart?.aiSource?.namespace !== 'quick'
          ? (await import('./savedQimenContext')).buildSavedQimenContext(chart)
          : await buildTimepointQimenContext(chart, options.signal);
      } else if (key === 'taiyi') {
        value = chart.kind === 'taiyi' && chart?.aiSource?.namespace !== 'quick'
          ? (await import('./savedTaiyiContext')).buildSavedTaiyiContext(chart)
          : await buildTimepointTaiyiContext(chart, options.signal);
      } else if (key === 'jinkou') {
        value = chart.kind === 'jinkou' && chart?.aiSource?.namespace !== 'quick'
          ? await (await import('./savedJinkouContext')).buildSavedJinkouContext(chart, options.signal)
          : await buildTimepointJinkouContext(chart, options.signal);
      } else if (key === 'sanshiunited') {
        const savedModule = chart?.settings?.module;
        value = (['sanshi', 'sanshiunited'].includes(chart.kind) || savedModule === 'sanshiunited') && chart?.aiSource?.namespace !== 'quick'
          ? buildSavedSanshiContext(chart)
          : await (await import('./timepointSanshi')).buildTimepointSanshiContext(chart, options.signal);
      } else if (key === 'shenyishu') {
        value = (chart.kind === key || chart?.settings?.module === key) && chart?.aiSource?.namespace !== 'quick'
          ? { status: 'missing', reason: 'unsupported', content: '未提供：请使用该事盘的已存神易数盘面' }
          : await (await import('./timepointShenyishu')).buildTimepointShenyishuContext(chart, options.signal);
      } else if (key === 'jingjue' || key === 'taixuan') {
        value = (chart.kind === key || chart?.settings?.module === key) && chart?.aiSource?.namespace !== 'quick'
          ? { status: 'missing', reason: 'unsupported', content: '未提供：请使用该事盘的已存盘面' }
          : await (await import('./timepointSeeded')).buildTimepointSeeded(chart, key, options.signal);
      } else if (key === 'wuzhao') {
        value = (chart.kind === key || chart?.settings?.module === key) && chart?.aiSource?.namespace !== 'quick'
          ? { status: 'missing', reason: 'unsupported', content: '未提供：请使用该事盘的已存五兆盘面' }
          : await (await import('./timepointWuzhao')).buildTimepointWuzhao(chart, options.signal);
      } else if (key === 'huangji') {
        value = (['huangji', 'wangji'].includes(chart.kind) || ['huangji', 'wangji'].includes(chart?.settings?.module)) && chart?.aiSource?.namespace !== 'quick'
          ? buildSavedHuangjiContext(chart)
          : await (await import('./timepointHuangji')).buildTimepointHuangji(chart, options.signal);
      } else if (key === 'horary' || key === 'election') {
        value = await (await import('./horaryElectionContext')).buildHoraryElectionContext(chart, key, options.signal);
      } else if(key==='mundane'){
        value=await (await import('./mundaneMountComputation')).buildMundaneCaseContext(chart,options.signal);
      } else if (key === 'huangli' || key === 'tongshu') {
        value = chart.kind === key && chart?.aiSource?.namespace !== 'quick'
          ? { status: 'missing', reason: 'unsupported', content: '未提供：请使用该事盘的已存日课' }
          : await (await import('./timepointCalendar')).buildTimepointCalendar(chart, key, options.signal);
      } else if (key === 'xiaoliuren' || key === 'xiaochengtu' || key === 'feigong') {
        // A saved cast can contain manual or random inputs. Never replace it
        // with a different time-derived result; permit only a same-source snapshot.
        value = chart.kind === key && chart?.aiSource?.namespace !== 'quick'
          ? { status: 'missing', reason: 'unsupported', content: '未提供：请使用该事盘的已存盘面' }
          : await (await import('./timepointOtherDivination')).buildTimepointOtherDivination(chart, key, options.signal);
      } else {
        value = ownLiuyao(chart) && chart?.aiSource?.namespace !== 'quick'
          ? await (await import('./savedLiuyaoContext')).buildSavedLiuyaoMountContext(chart)
          : await buildTimepointLiuyaoContext(chart, options.signal);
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
