import { invokeAstroPredictiveNative } from '../direction/astroPredictiveNativeRpc';
import { civilInputDateToSlash, civilInputMomentWallMs, parseCivilInputDate } from '../platform/calendar/civilCalendar';
import { ashtakootaCancelLabel, ashtakootaSideForPair, KOOTA_LABELS, requestAshtakootaScore,
  type FetchAshtakootaScore, type ScoredAshtakootaPair } from '../platform/relative/ashtakoota';
import { relativeComparisonOptions, type RelativePair } from '../platform/relative/relativeMobile';
import { invokeUniversalBackendRpc, pcOperation } from '../platform/tauriBridge';
import { ZODIAC_SIGNS } from '../renderers/astro/astroConstants';
import { buildAstroSnapshotContent } from './original/astro/astroAiSnapshot';
import { buildRelativeSnapshotText } from './original/misc/relativeSnapshot';
import { canonicalSourceValue } from './sourceIdentity';

type Data = Record<string, unknown>;
type Kind = 'relative' | 'synastry' | 'composite';
type Birth = { date: string; time: string; zone: string; lat: number; lon: number };
export type RelativeMountExtra = 'timespace' | 'marks';
type Options = {
  signal?: AbortSignal;
  native?: (method: string, params: Data) => Promise<unknown>;
  pc?: (operation: string, params: Data) => Promise<unknown>;
  ashtakoota?: FetchAshtakootaScore;
  extras?: readonly RelativeMountExtra[];
  /** Keep the captured source's sexagesimal coordinates in report headers. */
  referenceCoordinates?: boolean;
  /** The isolated tool assembles complete pieces without bursting the core. */
  serial?: boolean;
};
const asRec = (v: unknown): Data => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Data) : {});
type Piece = { name: string; tab: 'Comp' | 'Composite' | 'Synastry' | 'TimeSpace' | 'Marks' | 'Score'; result: Data } |
  { name: '八重合'; tab: 'Ashtakoota'; result: ScoredAshtakootaPair };
export type RelativeMountSection = {
  name: string;
  content: string;
  /** Omits the birth header when an earlier relationship section already supplies it. */
  contextContent?: string;
  status: 'ready' | 'missing';
};

// Python inserts these keys in planet order; the native JSON map may be sorted.
const ORDER = ['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune','Pluto','Chiron','North Node',
  'South Node','Syzygy','Pars Fortuna','Dark Moon','Purple Clouds','Pholus','Ceres','Pallas','Juno','Vesta','Intp_Apog','Intp_Perg','MC','IC','Asc','Desc'];
const object = (v: unknown): v is Data => !!v && typeof v === 'object' && !Array.isArray(v);
const cancelled = (signal?: AbortSignal) => { if (signal?.aborted) throw Error('计算已取消'); };
const sidereal = (v: unknown) => v === 1 || v === '1' || String(v).toLowerCase() === 'sidereal';

function coordinate(raw: unknown, axis: 'lat' | 'lon'): number {
  const text = String(raw ?? '').trim();
  const match = /^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/i.exec(text);
  let value: number;
  if (match) {
    if (!(axis === 'lat' ? /^[ns]$/i : /^[ew]$/i).test(match[2]!) || Number(match[3]) >= 60 || Number(match[4] || 0) >= 60)
      throw Error('关系盘经纬度无效');
    value = (Number(match[1]) + Number(match[3]) / 60 + Number(match[4] || 0) / 3600) * (/[sw]/i.test(match[2]!) ? -1 : 1);
  } else value = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text) ? Number(text) : NaN;
  if (!Number.isFinite(value) || Math.abs(value) > (axis === 'lat' ? 90 : 180)) throw Error('关系盘经纬度无效');
  return value;
}
function birthOf(source: Data): Birth {
  const date = String(source.date ?? '').trim(), time = String(source.time ?? '').trim(), zone = String(source.zone ?? '').trim();
  const z = /^([+-])(\d{2}):(\d{2})$/.exec(zone);
  if (!parseCivilInputDate(date) || !/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(time) || !z ||
      Number(z[2]) > 14 || Number(z[3]) > 59 || (Number(z[2]) === 14 && Number(z[3]) !== 0))
    throw Error('关系盘缺少有效出生日期、时刻或时区');
  return { date: civilInputDateToSlash(date), time: time.length === 5 ? `${time}:00` : time, zone,
    lat: coordinate(source.lat ?? source.latitude, 'lat'), lon: coordinate(source.lon ?? source.longitude, 'lon') };
}
function validateChart(chart: Data, birth: Birth, settings: Data, allowHouseFallback = false): void {
  const p = asRec(chart.params);
  const expectedTime = civilInputMomentWallMs(`${birth.date} ${birth.time}`);
  const actualTime = civilInputMomentWallMs(p.birth);
  if (!object(chart.params) || !Number.isFinite(actualTime) || actualTime !== expectedTime || p.zone !== birth.zone ||
      Math.abs(coordinate(p.lat, 'lat') - birth.lat) > 1e-7 || Math.abs(coordinate(p.lon, 'lon') - birth.lon) > 1e-7 ||
      (Number(p.hsys) !== Number(settings.hsys) && !(allowHouseFallback && chart.compositeHouseNote)) ||
      p.zodiacal == null || sidereal(p.zodiacal) !== sidereal(settings.zodiacal) ||
      (sidereal(settings.zodiacal) && String(p.siderealAyanamsa ?? '').toLowerCase() !== String(settings.siderealAyanamsa ?? '').toLowerCase()))
    throw Error('关系盘返回的出生资料或计算口径与来源不一致');
  validateChartShape(chart);
}
function validateChartShape(chart: Data): void {
  const c = asRec(chart.chart);
  if (!object(chart.chart)) throw Error('关系盘缺少盘面数据');
  const objects = c.objects, houses = c.houses;
  const declParallel = asRec(chart.declParallel);
  if (!Array.isArray(objects) || !Array.isArray(houses) || houses.length !== 12 ||
      new Set(houses.map((h: unknown) => asRec(h).id)).size !== 12 || new Set(objects.map((o: unknown) => asRec(o).id)).size !== objects.length ||
      houses.some((rawH: unknown) => { const h = asRec(rawH); return !/^House(?:[1-9]|1[0-2])$/.test(String(h.id)) || typeof h.lon !== 'number' || !Number.isFinite(h.lon); }) ||
      !['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','Asc','MC'].every(id => objects.some((rawO: unknown) => { const o = asRec(rawO); return o.id === id && typeof o.lon === 'number' && Number.isFinite(o.lon); })) ||
      !object(chart.aspects) || !object(chart.declParallel) || !object(declParallel.contraParallel))
    throw Error('关系盘缺少完整星体、宫位或盘面数据');
}
function normalizedChart(chart: Data): Data {
  const declParallel = asRec(chart.declParallel);
  const contra = asRec(declParallel.contraParallel);
  if (!object(declParallel.contraParallel)) return chart;
  const keys = [...ORDER.filter(key => Object.hasOwn(contra, key)), ...Object.keys(contra).filter(key => !ORDER.includes(key))];
  return { ...chart, declParallel: { ...declParallel, contraParallel: Object.fromEntries(keys.map(key => [key, contra[key]])) } };
}
function compareBodies(raw: Data, full: Data): void {
  const rawObjs = Array.isArray(asRec(raw.chart).objects) ? (asRec(raw.chart).objects as unknown[]) : [];
  const fullObjs = Array.isArray(asRec(full.chart).objects) ? (asRec(full.chart).objects as unknown[]) : [];
  for (const id of ['Sun', 'Moon', 'Asc', 'MC']) {
    const a = asRec(rawObjs.find((p: unknown) => asRec(p).id === id)).lon;
    const b = asRec(fullObjs.find((p: unknown) => asRec(p).id === id)).lon;
    if (typeof a !== 'number' || typeof b !== 'number' || !Number.isFinite(a) || !Number.isFinite(b) || Math.abs(((a - b + 540) % 360) - 180) > 0.0003)
      throw Error('比较盘与双盘正文的星位不一致');
  }
}
async function realPc(operation: string, params: Data): Promise<unknown> {
  const envelope = asRec(await pcOperation({ version: 1, operation, params }));
  const response = asRec(envelope.response);
  if (envelope.operation !== operation || canonicalSourceValue(envelope.input) !== canonicalSourceValue(params) ||
      Number(response.ResultCode) !== 0 || !response.Result)
    throw Error('关系盘服务返回的请求或结果不匹配');
  return response.Result;
}
const realNative = (method: string, params: Data) => invokeAstroPredictiveNative('astro_predictive_native', { method, params });

function ashtakootaText(result: ScoredAshtakootaPair): string {
  const doshas = result.doshas.filter(item => item.present).map(item => {
    const conditions = item.cancel.map(ashtakootaCancelLabel);
    const note = conditions.length ? `满足化解条件:${conditions.join('、')}` : '没有满足本页列出的化解条件';
    return `有 ${item.koota} Dosha(${KOOTA_LABELS[item.koota]})(该项 0 分);${note}`;
  });
  return [
    '[八重合]',
    `合计 ${result.total} / ${result.max}(另一套传统表 ${result.classicTotal}),岁差 ${result.ayanamsa}`,
    `男方:${result.maleSide === 'outer' ? '星盘 B' : '星盘 A'},月亮 ${ZODIAC_SIGNS[result.groomSign]!.zh} 第 ${result.groomNakshatra} 宿;女方:月亮 ${ZODIAC_SIGNS[result.brideSign]!.zh} 第 ${result.brideNakshatra} 宿`,
    '| 项 | 满分 | 通行表 | 传统表 |',
    '| --- | --- | --- | --- |',
    ...result.rows.map(row => `| ${KOOTA_LABELS[row.name]}(${row.name}) | ${row.max} | ${row.score} | ${row.classic} |`),
    ...(doshas.length ? [...doshas, '化解条件只作标注,分数照原样;各家认不认、认哪几条说法不一'] :
      ['Dosha:脉、星座距两项都不是 0 分,没有 Nadi / Bhakoot Dosha']),
  ].join('\n');
}

/** Return source-bound relationship text, retaining successful sections when another section fails. */
export async function computeRelativeMount(a: Data, b: Data, kind: Kind, options: Options = {}): Promise<{content: string; missing: string[]; sections: RelativeMountSection[]}> {
  cancelled(options.signal);
  if (!['relative', 'synastry', 'composite'].includes(kind)) throw Error('未知关系盘类型');
  const inner = birthOf(a), outer = birthOf(b);
  const settings: Data = { ...relativeComparisonOptions(a as Parameters<typeof relativeComparisonOptions>[0]), hsys: a.hsys ?? 1, zodiacal: a.zodiacal ?? 0, siderealAyanamsa: a.siderealAyanamsa ?? '' };
  if (!Number.isInteger(Number(settings.hsys)) || Number(settings.hsys) < 0 || Number(settings.hsys) > 24 || ![0, 1, '0', '1'].includes(settings.zodiacal as string | number))
    throw Error('关系盘宫制或黄道设置无效');
  const params = { ...settings, inner, outer };
  const native = options.native || realNative, pc = options.pc || realPc;
  const formatChart = (chart: Data, source: Data) => {
    const normalized = normalizedChart(chart);
    if (!options.referenceCoordinates) return normalized;
    const normParams = asRec(normalized.params);
    return { ...normalized, params: { ...normParams,
      lat: source.lat ?? normParams.lat, lon: source.lon ?? normParams.lon } };
  };
  const compare = async (): Promise<Piece> => {
    const [rawVal, fullInnerVal, fullOuterVal] = await Promise.all([
      native('relative_compare', params),
      pc('astro.relative.chart', { ...inner, ...settings }),
      pc('astro.relative.chart', { ...outer, ...settings }),
    ]);
    cancelled(options.signal);
    const raw = asRec(rawVal), fullInner = asRec(fullInnerVal), fullOuter = asRec(fullOuterVal);
    if (!object(rawVal) || !Array.isArray(raw.inToOutAsp) || !Array.isArray(raw.outToInAsp)) throw Error('比较盘缺少真实互摄相位');
    validateChart(fullInner, inner, settings); validateChart(fullOuter, outer, settings);
    compareBodies(asRec(raw.inner), fullInner); compareBodies(asRec(raw.outer), fullOuter);
    return { name: '比较盘', tab: 'Comp', result: { ...raw, inner: formatChart(fullInner, a), outer: formatChart(fullOuter, b) } };
  };
  const derived = async (code: 1 | 2): Promise<Piece> => {
    const result = asRec(await pc('astro.relative', { ...params, relative: code }));
    cancelled(options.signal);
    if (code === 1) {
      validateChart(result, inner, settings, true);
      return { name: '组合盘', tab: 'Composite', result: formatChart(result, a) };
    }
    const resInner = asRec(result.inner), resOuter = asRec(result.outer);
    validateChart(resInner, inner, settings); validateChart(resOuter, outer, settings);
    return { name: '影响盘', tab: 'Synastry', result: { ...result, inner: formatChart(resInner, a), outer: formatChart(resOuter, b) } };
  };
  const score = async (): Promise<Piece> => {
    const resultVal = await native('relative_score_auto', params);
    const result = asRec(resultVal);
    cancelled(options.signal);
    if (!object(resultVal) || typeof result.score !== 'number' || !Number.isFinite(result.score) || result.score < 0 || result.score > 100 ||
        !Array.isArray(result.highlights) || !Array.isArray(result.challenges)) throw Error('关系量化没有返回真实评分');
    return { name: '关系量化', tab: 'Score', result };
  };
  const extra = async (code: 3 | 4): Promise<Piece> => {
    const response = asRec(await invokeUniversalBackendRpc('reference/java/modern/relative', { ...params, relative: code }));
    cancelled(options.signal);
    if (response.ResultCode !== 0 || !response.Result) throw Error('关系盘未返回请求的派生盘');
    const result = asRec(response.Result);
    if (code === 3) {
      validateChartShape(result);
      return { name: '时空中点盘', tab: 'TimeSpace', result: normalizedChart(result) };
    }
    const resInner = asRec(result.inner), resOuter = asRec(result.outer);
    validateChartShape(resInner);
    validateChartShape(resOuter);
    return { name: '马克斯盘', tab: 'Marks', result: { ...result, inner: normalizedChart(resInner), outer: normalizedChart(resOuter) } };
  };
  const eightfold = async (): Promise<Piece> => {
    const person = ({ date, time, zone, lat, lon }: Birth) => ({ date, time, zone, latitude: lat, longitude: lon });
    const pair: RelativePair = { a: person(inner), b: person(outer) };
    const side = () => ashtakootaSideForPair(pair, a.gender as string | undefined, b.gender as string | undefined);
    const maleSide = side();
    const result = await requestAshtakootaScore(pair, String(settings.siderealAyanamsa ?? ''), maleSide, options.ashtakoota);
    cancelled(options.signal);
    if (side() !== maleSide) throw Error('八重合男方设置已变化，请重新计算');
    return { name: '八重合', tab: 'Ashtakoota', result };
  };
  const tasks: { name: string; run: () => Promise<Piece> }[] = kind === 'composite'
    ? [{ name: '组合盘', run: () => derived(1) }]
    : kind === 'synastry' ? [{ name: '比较盘', run: compare }]
    : [{ name: '比较盘', run: compare }, { name: '组合盘', run: () => derived(1) }, { name: '影响盘', run: () => derived(2) },
      ...(options.extras?.includes('timespace') ? [{ name: '时空中点盘', run: () => extra(3) }] : []),
      ...(options.extras?.includes('marks') ? [{ name: '马克斯盘', run: () => extra(4) }] : []),
      { name: '关系量化', run: score }, { name: '八重合', run: eightfold }];
  const results: PromiseSettledResult<Piece>[] = options.serial ? [] : await Promise.allSettled(tasks.map(task => task.run()));
  if (options.serial) for (const task of tasks) {
    cancelled(options.signal);
    const [result] = await Promise.allSettled([task.run()]);
    results.push(result!);
  }
  cancelled(options.signal);
  const parts: string[] = [], missing: string[] = [], explanations: string[] = [], sections: RelativeMountSection[] = [];
  const record = (source: Data, birth: Birth) => ({ record: { name: source.name || '', birth: `${birth.date.replaceAll('/', '-')} ${birth.time}`,
    lon: options.referenceCoordinates ? source.lon ?? birth.lon : birth.lon,
    lat: options.referenceCoordinates ? source.lat ?? birth.lat : birth.lat } });
  for (let i = 0; i < tasks.length; i++) {
    const result = results[i]!;
    if (result.status === 'rejected') {
      const name = tasks[i]!.name, message = result.reason instanceof Error ? result.reason.message : String(result.reason);
      const content = `[未提供] ${name}：${message}`;
      missing.push(name); explanations.push(content); sections.push({ name, content, status: 'missing' }); continue;
    }
    const piece = result.value;
    const text = piece.tab === 'Ashtakoota' ? ashtakootaText(piece.result) :
      buildRelativeSnapshotText({ currentTab: piece.tab, result: piece.result, chartA: record(a, inner), chartB: record(b, outer),
      params: { hsys: settings.hsys, zodiacal: settings.zodiacal, siderealAyanamsa: settings.siderealAyanamsa, unifiedByA: true } }, buildAstroSnapshotContent);
    const next = text.startsWith('[关系起盘信息]\n') ? text.indexOf('\n[') : -1;
    const contextContent = parts.length && next > 0 ? text.slice(next + 1) : undefined;
    sections.push({ name: piece.name, content: text, status: 'ready', ...(contextContent ? { contextContent } : {}) });
    parts.push(contextContent ?? text);
  }
  if (!parts.length) throw Error(explanations.join('；') || '关系盘没有取得结果');
  return { content: [...parts, ...explanations].join('\n\n'), missing, sections };
}
