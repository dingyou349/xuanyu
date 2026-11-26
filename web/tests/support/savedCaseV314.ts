import { calculateChartNative, invokeUniversalBackendRpc } from '../../src/platform/tauriBridge';
import { computeTongSheFa, DEFAULT_SELECTION } from '../../src/platform/tongshefa/compute';
import { SUZHAN_DEFAULT_OPTIONS, buildBoardChart, fetchSuzhanChart } from '../../src/platform/suzhan/adapters';
import { buildSuzhanFields } from '../../src/platform/suzhan/fieldsAdapter';
import { buildSuzhanSnapshotText } from '../../src/platform/suzhan/suzhanCore.js';
import { buildSuZhanCase } from '../../src/platform/suzhan/suzhanCase';
import { originalDefaults, readNativeStarque, sourceDeck } from '../../src/renderers/tarot/starqueNativeContract';
import { buildManticVerbatimSnapshot } from '../../src/ai/original/mantic';
import { computeQimenFull } from '../../src/platform/qimen/qimenAdapter';
import { publicApi } from '../../src/api';
import { liurenEventRequests, optionsFrom } from '../../src/renderers/liureng/liurenSource';

/** Fixed manual inputs and real native outputs. No model requests or random recasts. */
export async function savedCasesV314() {
  const params = { date: '2020-06-01', time: '12:00:00', zone: '+08:00', latitude: 30, longitude: 120,
    lat: 30, lon: 120, cityName: '合成地点', gender: 'male' };
  const make = (kind: string, result: any, settings?: any, input: any = params) => ({
    kind, result, params: input, name: `合成保存-${kind}`, recordType: 'case',
    coreVersion: 'v314-saved-case-acceptance', calculatedAt: '2026-11-15T00:00:00Z', ...(settings ? { settings } : {}),
  });
  const cases: Array<{ key: string; chart: any; expected?: string; includes: string }> = [];
  const tong = computeTongSheFa(DEFAULT_SELECTION);
  if (!tong.ok) throw Error(tong.reason);
  cases.push({ key: 'tongshefa', chart: make('tongshefa', { selection: tong.selection, snapshot: tong.snapshot },
    { schema: 'tongshefa-case-v1', module: 'tongshefa' }, { ...params, options: tong.selection }), expected: tong.snapshot, includes: '【本卦】' });

  const birth = { date: params.date, time: params.time, zone: params.zone, lat: '30n00', lon: '120e00', gender: 1 as const, cityName: params.cityName };
  const bundle = await fetchSuzhanChart(birth, SUZHAN_DEFAULT_OPTIONS, { includeDrawing: false });
  const board = buildBoardChart(bundle.chartValue); board.nongli = bundle.nongli;
  const suText = buildSuzhanSnapshotText({ chart: board, nongli: bundle.nongli }, buildSuzhanFields(birth, SUZHAN_DEFAULT_OPTIONS), null);
  const su = buildSuZhanCase({ birth, options: SUZHAN_DEFAULT_OPTIONS, bundle, snapshot: suText, planetDisplay: null }, '合成宿盘', '');
  cases.push({ key: 'suzhan', chart: { ...su.chart, ...su.metadata }, expected: suText.trim(), includes: '[起盘信息]' });

  const astroParams = { ...params, hsys: 1, zodiacal: 0 };
  const astro = await calculateChartNative<any>({ kind: 'astrology', name: '合成保存天星', fullAstrology: true, params: astroParams });
  cases.push({ key: 'tianxing', chart: make('zeri', astro.result, { schema: 'zeri-tianxing-v1', module: 'tianxing' }, astroParams), includes: '[选中时刻星盘]' });
  const qimenParams = { ...params, options: { paiPanType: 3, qijuMethod: 'zhirun', school: '转盘', timeAlg: 0, after23NewDay: 1, lateZiHourUseNextDay: 1 } };
  const qimen = computeQimenFull(qimenParams);
  cases.push({ key: 'qimenzeri', chart: make('zeri', qimen,
    { schema: 'zeri-qimen-v1', module: 'qimenzeri' }, qimenParams), includes: '[九宫方盘]' });

  const geo: any = await publicApi('/charts/calculate', 'POST', { kind: 'geomancy', name: '合成保存地占',
    params: { date: params.date, time: params.time, zone: params.zone, latitude: 30, longitude: 120, gender: 'male', options: { seed: 7 } } });
  const geoText = buildManticVerbatimSnapshot('geomancy', geo.result);
  if (!geoText) throw Error('真实地占快照未取得');
  cases.push({ key: 'geomancy', chart: make('geomancy', geo.result, undefined, geo.params), expected: geoText, includes: '问题' });

  const request = { deckId: 'rws', spreadType: 'three', seed: 'v314-saved-manual-17',
    settings: { ...originalDefaults(sourceDeck('rws')), question: '合成档案测试' }, reportOptions: { clarifier: false } };
  const tarot = await readNativeStarque(request);
  const context = { castTime: `${params.date} ${params.time}`, lat: '30', lon: '120', zone: params.zone, cityName: params.cityName, seedMode: 'manual' as const };
  cases.push({ key: 'tarot', chart: make('tarot', { tarot: { nativeSnapshot: { version: 1, formatRevision: 2,
    savedAt: '2026-11-15T00:00:00Z', request, result: tarot, context } } }), includes: tarot.reportPreview!.slice(0, 30) });

  const lingqi: any = await invokeUniversalBackendRpc('lingqijing/pan', { ...params,
    faces: [[true, false, false, false], [true, false, false, false], [true, false, false, false]] });
  if (lingqi.ResultCode !== 0) throw Error('真实灵棋没有返回');
  cases.push({ key: 'lingqi', chart: make('lingqijing', { ...lingqi.Result, lingqiWorkspace: {
    moment: params, manualMode: true, question: '保存的问事', category: 'career', textMode: 'simplified',
    visible: { yan: true, he: true, chen: true, liu: true, ke: true, shi: true },
  } }), includes: '保存的问事' });

  const rpc = async (endpoint: string, family: string, method: string, args: unknown[]) => {
    const raw: any = await invokeUniversalBackendRpc(endpoint, { family, method, args });
    if (raw.ResultCode !== 0) throw Error(`${method}没有返回`);
    return raw.Result;
  };
  const calendar = await calculateChartNative<any>(liurenEventRequests(params, optionsFrom(params, true)).calendar);
  const nl = calendar.result.liureng.nongli, fc = calendar.result.liureng.fourColumns;
  const pillars = ['year', 'month', 'day', 'time'].map(key => fc[key].ganzi);
  const course = { year: 2020, yearZhi: pillars[0][1], monthZhi: pillars[1][1], lunarMonth: nl.monthInt,
    lunarDay: nl.dayInt, hourZhi: pillars[3][1], dayGan: pillars[2][0], pillars };
  const settings = { fa: 'baoshu', school: 'default', yanshuFa: 'ce', qiguaShu: 'xiantian', jiGongMode: 'ganrou', shuXi: 'zhouyi',
    shiyingSet: 'xinyifawei', dadingTable: 'xinyifawei', shenSha: false, shiFang: false };
  const inputs = { nums: '12,8', fangKey: '', askEvent: '保存的轨策问事' };
  const qi = await rpc('cnyibu/guice-complete-native', 'qigua', 'qiGua', ['baoshu', { ...course, nums: [12, 8] }]);
  const pan = await rpc('cnyibu/guice-full-pan-native', 'pan', 'buildGuicePan', [{ gua: qi, ctx: { ...course, ...inputs }, settings: { ...settings, qiguaFa: settings.fa }, shiyingInputs: {} }]);
  const snapshotText = await rpc('cnyibu/guice-full-pan-native', 'snapshot', 'buildGuiceSnapshotText', [pan, {}]);
  cases.push({ key: 'guice', chart: make('guice', { schema: 'guice-case-v1', guiceWorkspace: {
    moment: params, settings, inputs, qi, pan, course, snapshotText,
  } }, { schema: 'guice-case-v1', module: 'guice' }, { ...params, options: settings }), expected: snapshotText.trim(), includes: '[占事直断]' });
  return cases;
}
