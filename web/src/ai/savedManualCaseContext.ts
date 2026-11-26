import { canonicalSourceValue } from './sourceIdentity';
import { placeFrom, validPlace } from '../renderers/liureng/liurenSource';
import { coordinateToNearestMinute, liuyaoCoordinate } from '../platform/coordinateDegrees';
import { readZeriSavedSearch } from '../platform/zeri/zeriCase';
import { guiceSnapshotTimeLines } from '../platform/guice/guiceCase';

export const SAVED_MANUAL_CASE_KEYS = ['tongshefa', 'suzhan', 'tianxing', 'qimenzeri', 'geomancy', 'tarot', 'lingqi', 'guice'] as const;
export type SavedManualCaseKey = typeof SAVED_MANUAL_CASE_KEYS[number];
type Outcome = { status: 'ready' | 'missing'; content: string; sourceNote?: string };
const object = (value: any): Record<string, any> => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
const cancelled = (signal?: AbortSignal) => { if (signal?.aborted) throw Error('计算已取消'); };
const time = (value: any) => typeof value === 'string' && /^\d{2}:\d{2}$/.test(value) ? `${value}:00` : value;

/** A source's own frozen manual result is readable; a temporary timepoint is not a cast. */
export function savedManualCaseKey(chart: any): SavedManualCaseKey | null {
  if (chart?.recordType !== 'case' || chart?.aiSource?.namespace === 'quick') return null;
  if (chart.kind === 'zeri') {
    const key = chart.settings?.module;
    return key === 'tianxing' || key === 'qimenzeri' ? key : null;
  }
  const key = chart.kind === 'lingqijing' ? 'lingqi' : chart.kind;
  return SAVED_MANUAL_CASE_KEYS.includes(key) ? key : null;
}

function samePlace(params: any, stored: any): boolean {
  return params?.date === stored?.date && time(params?.time) === time(stored?.time) && params?.zone === stored?.zone &&
    (['latitude', 'longitude'] as const).every(axis => {
      const alias = axis === 'latitude' ? 'lat' : 'lon';
      const a = liuyaoCoordinate(params?.[axis] ?? params?.[alias], axis), b = liuyaoCoordinate(stored?.[axis] ?? stored?.[alias], axis);
      return a !== undefined && b !== undefined && Math.abs(a - b) < 1e-8;
    });
}

function checkedText(value: unknown): string {
  if (typeof value !== 'string' || !value.trim() || value.length > 512_000 || /\bundefined\b|\bNaN\b/.test(value)) throw Error('保存正文缺失或无效');
  return value.trim();
}

async function readTongSheFa(chart: any): Promise<string> {
  const { computeTongSheFa, normalizeTongSheFaSelection, TONGSHEFA_SELECTION_KEYS } = await import('../platform/tongshefa/compute');
  const selection = chart.result?.selection;
  const normalized = normalizeTongSheFaSelection(selection);
  if (!selection || TONGSHEFA_SELECTION_KEYS.some(key => selection[key] !== normalized[key] || chart.params?.options?.[key] !== selection[key]))
    throw Error('统摄法四象输入与保存盘面不一致');
  const result = computeTongSheFa(selection);
  if (!result.ok || checkedText(chart.result.snapshot) !== result.snapshot.trim()) throw Error('统摄法正文与保存盘面不一致');
  return result.snapshot;
}

async function readSuZhan(chart: any): Promise<string> {
  const { parseSuZhanCase } = await import('../platform/suzhan/suzhanCase');
  parseSuZhanCase({ chart, recordType: 'case', settings: chart.settings } as any);
  return checkedText(chart.settings.aiSnapshot);
}

async function readZeri(chart: any, key: 'tianxing' | 'qimenzeri'): Promise<string> {
  if (chart.settings?.schema !== (key === 'tianxing' ? 'zeri-tianxing-v1' : 'zeri-qimen-v1')) throw Error('择日事盘版本或分册不匹配');
  const savedSearch = readZeriSavedSearch(chart.settings.search);
  const search = savedSearch && { ...savedSearch, explainAt: (_row: unknown, index: number) => savedSearch.explanations?.[index] };
  if (key === 'qimenzeri') {
    const { buildSavedQimenContext } = await import('./savedQimenContext');
    const base = buildSavedQimenContext({ ...chart, kind: 'qimen' });
    if (base.status !== 'ready') throw Error(base.content.replace(/^未提供：/, ''));
    if (!search) return base.content;
    const { buildQimenZeriSnapshotExtra } = await import('../platform/zeri/qimenZeriSnapshot.js');
    return `${base.content}\n\n${buildQimenZeriSnapshotExtra(search)}`;
  }
  const { validateNatalMount } = await import('./natalMountValidation');
  const place = placeFrom(chart.params);
  validateNatalMount(chart.result, { ...chart.params, lat: place.latitude, lon: place.longitude }, 'astrology');
  const { buildTianxingSnapshot } = await import('../platform/zeri/tianxingSnapshot.js');
  const { astroChartObjectOf } = await import('./original/astro/astroSnapshotPersist');
  const params = chart.params, resultParams = chart.result.params ?? {};
  const fields = Object.fromEntries(Object.entries({ ...resultParams, ...params.options, ...params,
    lat: search ? coordinateToNearestMinute(Number(place.latitude), 'n', 's') : params.lat ?? params.latitude,
    lon: search ? coordinateToNearestMinute(Number(place.longitude), 'e', 'w') : params.lon ?? params.longitude,
    pos: params.cityName ?? params.place ?? '', time: time(params.time),
  }).map(([key, value]) => [key, { value }]));
  const context = search && { ...search, cfg: { ...search.options, ...search.geo, ...search.cfg } };
  // Some original formatters sort nested arrays. A saved result is immutable.
  const content = buildTianxingSnapshot(astroChartObjectOf(JSON.parse(JSON.stringify(chart))), fields, null, context);
  if (!content.includes('[选中时刻星盘]')) throw Error('天星择日选中星盘正文缺失');
  return content;
}

async function readGeomancy(chart: any): Promise<{ text: string; sourceNote?: string }> {
  const { buildManticVerbatimSnapshot } = await import('./original/mantic');
  const { geomancyDerivedFigureLabel } = await import('./original/mantic/geomancySnapshot');
  const result = chart.result, reading = result?.reading, options = chart.params?.options;
  if (options?.seed !== undefined && String(reading?.seed) !== String(options.seed))
    throw Error('地占保存种子与盘面不一致');
  if (options?.turnTo != null && Number(options.turnTo) !== reading?.derived?.turn_to)
    throw Error('地占保存转宫与盘面不一致');
  const text = buildManticVerbatimSnapshot('geomancy', result, { originalDerivedFigureFields: true });
  if (!text) throw Error('地占事盘缺少完整护盾或结构资料');
  const figure = reading?.derived?.figure, label = geomancyDerivedFigureLabel(figure);
  const sourceNote = label && !geomancyDerivedFigureLabel(figure, true) ? `保存盘面中的派生宫图：${label}` : undefined;
  return { text, sourceNote };
}

async function readTarot(chart: any, signal?: AbortSignal): Promise<string> {
  const { parseNativeTarotArchive, compareNativeTarotArchive } = await import('../renderers/tarot/starqueNativeArchive');
  const { readNativeStarque } = await import('../renderers/tarot/starqueNativeContract');
  const { buildTarotSnapshotText } = await import('./tarotSnapshot');
  const archive = parseNativeTarotArchive(chart.result?.tarot?.nativeSnapshot);
  const context = archive.context, moment = context?.castTime.match(/^(-?\d{4,6}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})$/);
  if (!context || !moment || !samePlace(chart.params, { date: moment[1], time: moment[2], zone: context.zone, lat: context.lat, lon: context.lon }))
    throw Error('塔罗保存时地与牌阵不一致');
  cancelled(signal);
  // The exact stored request includes its frozen seed. Verify it; never obtain a new seed.
  const verified = await readNativeStarque(archive.request);
  cancelled(signal);
  compareNativeTarotArchive(archive, verified);
  return verified.reportPreview || buildTarotSnapshotText(verified, archive.request, context);
}

async function readLingqi(chart: any, signal?: AbortSignal): Promise<string> {
  const raw = chart.result, workspace = object(raw?.lingqiWorkspace);
  const { fromNativeLingqi, formatLingqiLunarDate } = await import('../renderers/lingqi/lingqiConstants');
  if (!fromNativeLingqi(raw) || !Array.isArray(raw.faces) || raw.faces.length !== 3 || raw.faces.some((row: any, i: number) =>
    !Array.isArray(row) || row.length !== 4 || row.some((face: any) => typeof face !== 'boolean') || row.filter(Boolean).length !== raw.counts[i]))
    throw Error('灵棋保存棋面与三才数不一致');
  if (workspace.moment && !samePlace(chart.params, workspace.moment)) throw Error('灵棋保存时地与棋面不一致');
  const { calculateChartNative } = await import('../platform/tauriBridge');
  const { liurenEventRequests, optionsFrom } = await import('../renderers/liureng/liurenSource');
  const { buildLingqiSnapshotText } = await import('./original/mantic/lingqiSnapshot');
  const params = chart.params;
  const request = liurenEventRequests(params, optionsFrom(params, true)).calendar;
  const calendar = await calculateChartNative<any>(request);
  cancelled(signal);
  const lr = calendar?.result?.liureng, nl = lr?.nongli, fc = lr?.fourColumns;
  const pillars = ['year', 'month', 'day', 'time'].map(key => fc?.[key]?.ganzi);
  if (!nl || pillars.some(value => typeof value !== 'string' || !/^.{2}$/u.test(value))) throw Error('灵棋保存时间的四柱未取得');
  const timeLines = [`起卦时间:${params.date} ${time(params.time)}(${params.zone})`];
  const lunarDate = formatLingqiLunarDate(nl, { ...request.params, ...request.params.options, lon: request.params.longitude });
  if (lunarDate) timeLines.push(`农历:${lunarDate}`);
  timeLines.push(`四柱:${pillars.map((value, i) => `${value}${['年', '月', '日', '时'][i]}`).join(' ')}`);
  return buildLingqiSnapshotText({ counts: raw.counts, question: workspace.question, category: workspace.category,
    zhuVisible: workspace.visible, wuDay: pillars[2].startsWith('戊'), timeLines });
}

async function readGuice(chart: any, signal?: AbortSignal): Promise<string> {
  const workspace = chart.result?.guiceWorkspace;
  if (chart.result?.schema !== 'guice-case-v1' || !workspace || !samePlace(chart.params, workspace.moment) ||
    canonicalSourceValue(chart.params.options) !== canonicalSourceValue(workspace.settings) ||
    !workspace.qi || !workspace.pan?.yan || !workspace.pan?.bian || !workspace.pan?.duan || !workspace.pan?.ying ||
    ['up', 'lo', 'dongYao', 'fa'].some(key => workspace.qi[key] === undefined || workspace.qi[key] !== workspace.pan.gua?.[key])) throw Error('轨策事盘缺少同一次冻结卦的完整盘面');
  const timeLines = workspace.snapshotTimeLines;
  if (timeLines !== undefined && (workspace.course?.momentKey !== canonicalSourceValue(workspace.moment) || !Array.isArray(timeLines) ||
    canonicalSourceValue(timeLines) !== canonicalSourceValue(guiceSnapshotTimeLines(workspace.moment, workspace.course)))) throw Error('轨策保存时间与盘面不一致');
  const { invokeCnyibuNativeResult } = await import('../renderers/cnyibuNativeRpc');
  const buildText = (options: { timeLines?: string[] }) => invokeCnyibuNativeResult('cnyibu/guice-full-pan-native',
    { family: 'snapshot', method: 'buildGuiceSnapshotText', args: [workspace.pan, options] },
    { requireFalse: ['completeModuleAvailable'], label: '皇极轨策' });
  cancelled(signal);
  const storedText = checkedText(await buildText(timeLines === undefined ? {} : { timeLines }));
  cancelled(signal);
  if (storedText !== checkedText(workspace.snapshotText)) throw Error('轨策保存正文与盘面不一致');
  // The saved case omits the live workspace's calendar lines.
  return timeLines?.length ? checkedText(await buildText({})) : storedText;
}

export async function buildSavedManualCaseContext(chart: any, key: SavedManualCaseKey, signal?: AbortSignal): Promise<Outcome> {
  try {
    cancelled(signal);
    if (savedManualCaseKey(chart) !== key || !validPlace(placeFrom(chart.params || {}))) throw Error('缺少该技法的有效已存事盘');
    let text: string, sourceNote: string | undefined;
    if (key === 'tongshefa') text = await readTongSheFa(chart);
    else if (key === 'suzhan') text = await readSuZhan(chart);
    else if (key === 'tianxing' || key === 'qimenzeri') text = await readZeri(chart, key);
    else if (key === 'geomancy') ({ text, sourceNote } = await readGeomancy(chart));
    else if (key === 'tarot') text = await readTarot(chart, signal);
    else if (key === 'lingqi') text = await readLingqi(chart, signal);
    else text = await readGuice(chart, signal);
    cancelled(signal);
    return { status: 'ready', content: checkedText(text), ...(sourceNote ? { sourceNote } : {}) };
  } catch (error) {
    return { status: 'missing', content: `未提供：${error instanceof Error ? error.message : String(error)}` };
  }
}
