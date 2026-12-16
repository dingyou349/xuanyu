import type { Chart } from '../../src/types';
import { calculateChartNative, invokeUniversalBackendRpc } from '../../src/platform/tauriBridge';
import { publicApi } from '../../src/api';
import { computeTongSheFa } from '../../src/platform/tongshefa/compute';
import { buildBoardChart, fetchSuzhanChart, suzhanCoordinate, type SuZhanBirth, type SuZhanChartOptions } from '../../src/platform/suzhan/adapters';
import { buildSuzhanFields } from '../../src/platform/suzhan/fieldsAdapter';
import { buildSuzhanSnapshotForMode } from '../../src/platform/suzhan/ascRaMode';
import { buildSuZhanCase } from '../../src/platform/suzhan/suzhanCase';
import { calculateTianxingSelectedChart, tianxingSearchRequest } from '../../src/platform/election/electionNative';
import { calculateQimenZeriSelectedChart } from '../../src/platform/qimen/qimenWorkspace';
import { finishZeriSavedSearch, freezeZeriSavedSearch, type ZeriSavedSearch } from '../../src/platform/zeri/zeriCase';
import { compileTree } from '../../src/platform/zeri/conditionTypes.js';
import { compileQimenTree } from '../../src/platform/zeri/qimenConditionTypes.js';
import { buildQimenScanSeeds, explainQimenAt, scanQimen } from '../../src/platform/zeri/qimenScanEngine.js';
import { runSegmentedRemoteScan } from '../../src/platform/zeri/scanOrchestrator.js';
import { fetchElectionExplain, fetchElectionScan } from '../../src/platform/zeri/shims/electionScan.js';
import { readNativeStarque, type NativeStarqueRequest } from '../../src/renderers/tarot/starqueNativeContract';
import { parseNativeTarotArchive } from '../../src/renderers/tarot/starqueNativeArchive';
import { invokeCnyibuNativeResult } from '../../src/renderers/cnyibuNativeRpc';
import { liurenEventRequests, optionsFrom, placeFrom, validPlace } from '../../src/renderers/liuren/liurenSource';
import { canonicalSourceValue, sourceSignature } from '../../src/ai/sourceIdentity';
import { guiceCaseForArchive, guiceSnapshotTimeLines, guiceWorkspaceSourceKey } from '../../src/platform/guice/guiceCase';
import { buildMundaneCaseBody } from '../../src/ai/mundaneMountComputation';
import { buildMundaneCycleRequest } from '../../src/platform/mundane/mundaneCycleData';
import { loadMundaneCycle } from '../../src/platform/mundane/mundaneCycleStore';
import { buildMundaneCycleText } from '../../src/platform/mundane/mundaneCycleText';
import { normalizeMundaneCycleSettings } from '../../src/platform/mundane/mundaneCycleSettings';

type CaseInput = {
  kind: Chart['kind'];
  params: Chart['params'] & { options?: Record<string, any>; tradition?: number; doubingSu28?: number; after23NewDay?: number; lateZiHourUseNextDay?: number };
  settings?: Record<string, any>;
  cast?: Record<string, any>;
};
type CaseRow = { key: string; candidateInput: CaseInput };
const savedAt = '2026-11-15T00:00:10.000Z';

function archive(key: string, input: CaseInput, result: unknown, params = input.params): Chart {
  return {
    id: `synthetic-native-v314-saved-${key}`,
    kind: input.kind,
    name: `合成保存-${key}`,
    recordType: 'case',
    params,
    result,
    settings: input.settings,
    coreVersion: input.settings?.schema ?? 'saved-case',
    calculatedAt: savedAt,
  };
}

function optionsOf(input: CaseInput, key: string): Record<string, any> {
  const options = input.params.options;
  if (!options || typeof options !== 'object' || Array.isArray(options)) throw Error(`${key} 缺少保存输入选项`);
  return options;
}

async function archivedZeriSearch(input: CaseInput, key: 'tianxing' | 'qimenzeri'): Promise<ZeriSavedSearch> {
  const cast = input.cast;
  if (!cast?.cfg || !cast.tree) throw Error(`${key} 缺少保存搜索配置`);
  const { cfg, geo = null, options = null, tree: uiTree } = cast as ZeriSavedSearch;
  const base = { cfg, geo, options, tree: uiTree };
  if (!cast.executeSearch) return freezeZeriSavedSearch({ ...base, results: null, truncated: false });
  if (!geo || !options) throw Error(`${key} 缺少搜索地点与盘式`);

  if (key === 'tianxing') {
    const tree = compileTree(uiTree);
    const payload = tianxingSearchRequest(cfg, geo, options, tree);
    const output = await runSegmentedRemoteScan({ payload, fetchFn: fetchElectionScan });
    if (!output.intervals?.length) throw Error('天星择日未取得命中区间');
    const search = freezeZeriSavedSearch({ ...base, results: output.intervals, truncated: Boolean(output.truncated) });
    return finishZeriSavedSearch(search, row => fetchElectionExplain({ ...payload, t: String(row.pick || row.start) }));
  }

  const tree = compileQimenTree(uiTree);
  const output = await scanQimen({ cfg, geoParams: geo, options, tree });
  if (!output.intervals?.length) throw Error('奇门择日未取得命中时辰');
  const search = freezeZeriSavedSearch({ ...base, results: output.intervals, truncated: Boolean(output.truncated) });
  const seeds = buildQimenScanSeeds(Number(cfg.startDate.slice(0, 4)), Number(cfg.endDate.slice(0, 4)), geo.zone);
  return finishZeriSavedSearch(search, row => explainQimenAt({ geoParams: geo, options, tree, t: row.pick || `${row.start}:00`, jieqiYearSeeds: seeds }));
}

async function archivedSuzhan(input: CaseInput) {
  const { date, time, zone, latitude, longitude, cityName, gender, hsys, zodiacal, doubingSu28 } = input.params;
  const options = optionsOf(input, 'suzhan');
  const chartOptions: SuZhanChartOptions = {
    hsys: Number(hsys), zodiacal: Number(zodiacal), doubingSu28: Number(doubingSu28),
    szchart: Number(options.szchart), szshape: Number(options.szshape), houseStartMode: Number(options.houseStartMode),
    ...(options.ascRaMode === 'improved' || options.ascRaMode === 'classic' ? { ascRaMode: options.ascRaMode } : {}),
  };
  const { lat, lon } = input.cast ?? {};
  if (typeof lat !== 'string' || typeof lon !== 'string' ||
    suzhanCoordinate(lat, true) !== latitude || suzhanCoordinate(lon, false) !== longitude) {
    throw Error('宿盘坐标与保存输入不符');
  }
  const birth: SuZhanBirth = { date, time, zone, lat, lon, cityName, gender: gender === 'female' ? 0 : 1 };
  const bundle = await fetchSuzhanChart(birth, chartOptions, { includeDrawing: false });
  const board = buildBoardChart(bundle.chartValue);
  board.nongli = bundle.nongli;
  const snapshot = buildSuzhanSnapshotForMode(board, bundle.nongli, buildSuzhanFields(birth, chartOptions), null, chartOptions.ascRaMode);
  const saved = buildSuZhanCase({ birth, options: chartOptions, bundle, snapshot, planetDisplay: null }, '合成保存-suzhan', '');
  return { ...saved.chart, ...saved.metadata, id: 'synthetic-native-v314-saved-suzhan' };
}

async function archivedGuice(input: CaseInput) {
  const params = input.params;
  const settings = optionsOf(input, 'guice');
  const cast = input.cast;
  if (!cast || !Array.isArray(cast.nums) || cast.nums.length !== 2 || settings.fa !== 'baoshu') throw Error('轨策缺少报数输入');
  const moment = placeFrom(params);
  const cal = await calculateChartNative<any>(liurenEventRequests(params, optionsFrom(params, true)).calendar);
  const { nongli, fourColumns } = cal.result?.liureng ?? {};
  const pillars = ['year', 'month', 'day', 'time'].map(key => fourColumns?.[key]?.ganzi);
  if (!nongli || pillars.some(value => typeof value !== 'string' || !/^.{2}$/u.test(value))) throw Error('轨策同课历法不完整');
  const course = {
    year: Number(params.date.slice(0, 4)), yearZhi: pillars[0][1], monthZhi: pillars[1][1],
    lunarMonth: nongli.monthInt, lunarDay: nongli.dayInt, hourZhi: pillars[3][1], dayGan: pillars[2][0], pillars,
  };
  const inputs = { nums: cast.nums.join(','), fangKey: cast.fangKey ?? '', askEvent: cast.askEvent };
  const rpcOptions = { requireFalse: ['completeModuleAvailable'], label: '皇极轨策' };
  const qi = await invokeCnyibuNativeResult('cnyibu/guice-complete-native', {
    family: 'qigua', method: 'qiGua', args: [settings.fa, { ...course, ...inputs, nums: cast.nums }],
  }, rpcOptions);
  const pan = await invokeCnyibuNativeResult('cnyibu/guice-full-pan-native', {
    family: 'pan', method: 'buildGuicePan', args: [{ gua: qi, ctx: { ...course, fangKey: inputs.fangKey, askEvent: inputs.askEvent },
      settings: { ...settings, qiguaFa: settings.fa }, shiyingInputs: cast.shiyingInputs }],
  }, rpcOptions);
  const savedCourse = { ...course, lunarYear: nongli.year, leap: nongli.leap, momentKey: canonicalSourceValue(moment) };
  const timeLines = guiceSnapshotTimeLines(moment, savedCourse);
  const snapshot = await invokeCnyibuNativeResult<string>('cnyibu/guice-full-pan-native', {
    family: 'snapshot', method: 'buildGuiceSnapshotText', args: [pan, { timeLines }],
  }, rpcOptions);
  const chart = archive('guice', input, {});
  const workspace = { moment, settings, inputs, qi, pan, course: savedCourse, snapshotTimeLines: timeLines, snapshotText: snapshot.trim() };
  return guiceCaseForArchive(chart, {
    version: 1, module: 'guice', content: workspace.snapshotText, createdAt: savedAt,
    meta: { sourceSignature: sourceSignature(chart), guiceSourceKey: guiceWorkspaceSourceKey(chart), guiceWorkspace: workspace },
  });
}

/** Prepare each archive from its captured inputs using the current app's calculations. */
export async function buildSavedReferenceCandidate({ key, candidateInput: input }: CaseRow): Promise<Chart> {
  const params = input.params;
  if (!validPlace(placeFrom(params))) throw Error(`${key} 的合成盘缺少有效时地`);
  switch (key) {
  case 'guice':
    return archivedGuice(input);
  case 'tongshefa': {
    const value = computeTongSheFa(optionsOf(input, key));
    if (!value.ok) throw Error(value.reason);
    return archive(key, input, { selection: value.selection, snapshot: value.snapshot }, { ...params, options: { ...value.selection } });
  }
  case 'suzhan':
    return archivedSuzhan(input);
  case 'tianxing': {
    const { date, time, zone, latitude, longitude, hsys, zodiacal, after23NewDay, lateZiHourUseNextDay } = params;
    if (hsys === undefined || zodiacal === undefined || after23NewDay === undefined || lateZiHourUseNextDay === undefined)
      throw Error('天星择日缺少保存盘式与日界');
    const result = await calculateTianxingSelectedChart(date, time, { zone, lat: latitude, lon: longitude, hsys, zodiacal,
      backendOverrides: { after23NewDay, lateZiHourUseNextDay } });
    const search = await archivedZeriSearch(input, key);
    return archive(key, { ...input, settings: { ...input.settings, search } }, result,
      { ...result.params, ...params, tradition: result.params.tradition as number | undefined, lat: latitude, lon: longitude, pos: params.cityName } as typeof params);
  }
  case 'qimenzeri': {
    const options = optionsOf(input, key);
    const search = await archivedZeriSearch(input, key);
    const stored = { ...params, options, paiPanType: options.paiPanType, qijuMethod: options.qijuMethod, school: options.school };
    const selected = await calculateQimenZeriSelectedChart(stored);
    return archive(key, { ...input, settings: { ...input.settings, search } }, selected.result, selected.params);
  }
  case 'mundane': {
    const extra = input.settings?.extra;
    if (!extra?.cycleSettings || !extra?.cycleYears) throw Error('世俗盘缺少保存的周期表设置');
    const { date, time, zone, latitude, longitude, hsys, zodiacal } = params;
    const result = await calculateTianxingSelectedChart(date, time, { zone, lat: latitude, lon: longitude, hsys, zodiacal,
      backendOverrides: { after23NewDay: params.after23NewDay ?? 1, lateZiHourUseNextDay: params.lateZiHourUseNextDay ?? 1 } });
    const stored = { ...params, ...result.params };
    const cycleSettings = normalizeMundaneCycleSettings(extra.cycleSettings);
    const cycle = await loadMundaneCycle(buildMundaneCycleRequest(stored, cycleSettings, extra.cycleYears));
    const cycleText = buildMundaneCycleText(cycle.result, cycle.request);
    if (!cycleText) throw Error('世俗盘没有取得保存用的周期表');
    const snapshot = buildMundaneCaseBody({ ...result, params: stored }, extra, cycleText);
    return { ...archive(key, input, { ...result, params: stored }, stored), coreVersion: 'mundane-v1',
      settings: { ...input.settings, extra: { ...extra, cycleSettings }, aiSnapshot: snapshot } };
  }
  case 'geomancy': {
    const response = await publicApi<Chart>('/charts/calculate', 'POST', { kind: 'geomancy', name: '合成保存-geomancy', params });
    if (!response?.result) throw Error('地占没有取得真实盘面');
    return archive(key, input, response.result, { ...response.params, ...params });
  }
  case 'tarot': {
    const options = optionsOf(input, key);
    const reportOptions = input.cast?.reportOptions;
    if (typeof reportOptions?.clarifier !== 'boolean') throw Error('塔罗缺少保存的报告设置');
    const request: NativeStarqueRequest = {
      deckId: options.deckId, spreadType: options.spreadType, seed: options.seed, settings: options.settings, reportOptions,
    };
    const result = await readNativeStarque(request);
    const context = { castTime: `${params.date} ${params.time}`, lat: String(params.latitude), lon: String(params.longitude),
      zone: params.zone, cityName: params.cityName ?? '', seedMode: options.seedMode };
    const nativeSnapshot = parseNativeTarotArchive({ version: 1, formatRevision: 2, savedAt, request, result, context });
    return archive(key, input, { tarot: { nativeSnapshot } });
  }
  case 'lingqi': {
    const cast = input.cast;
    if (!cast || !Array.isArray(cast.faces)) throw Error('灵棋缺少冻结棋面');
    const { faces, ...display } = cast;
    const data = await invokeUniversalBackendRpc<{ ResultCode?: number; Result?: Record<string, unknown> } | null>('lingqijing/pan', { ...params, faces });
    if (data?.ResultCode !== 0 || !data.Result) throw Error('灵棋没有返回冻结棋面的盘面');
    return archive(key, input, { ...data.Result, lingqiWorkspace: { ...display, moment: placeFrom(params) } });
  }
  default:
    throw Error(`未登记的已存参考场景 ${key}`);
  }
}
