import { ApiError, publicApi, pcOperation } from "../api";
import { invokeAstroPredictiveNative } from "../direction/astroPredictiveNativeRpc";
import { computeBazi } from "../platform/offline/offlineBazi";
import { COMPLETE_MODULE_DIRECTORY } from "../components/moduleForm/completeModuleDirectory";
import { allowedOptionKeysForKind } from "../platform/calculateContractParams";
// import { convertLatStrToDegree, convertLonStrToDegree } from "../platform/relative/relativeMath";
// The verbatim JavaScript engine is covered by the project's .js declaration bridge.
// Keep the same school singleton as the original engine, then restore it after each calculation.
import { ZWSchool, ZWSihuaCustom, normalizeSihuaCustomTable } from "../platform/zeri/ZWConst.js";
import { buildBaziHehunText, buildZiweiPairText } from "./pairChineseData";
import { pairComputationSignature, type PairComputedResults } from "./pairContext";
import { canonicalSourceValue, sourceSignature } from "./sourceIdentity";
import pcRegistry from "../../../pc-contract/operations.v1.json";
import { civilYmdExists } from "../platform/calendar/civilCalendar";
import { directedFigureSettingsFingerprint, isDirectedFigureKey } from '../direction/directedFigureSettings';
import { coordinateMinutes, dateTimeParts } from './mountSourceValidation';
import { natalTimingPageDefaults, natalTimingSettingsFingerprint } from './natalTimingSettings';
import { progressionDateFingerprint } from './progressionSettings';
import { buildKinastroMountSnapshot, isKinastroMountKey, kinastroParams, kinastroSettingsFingerprint } from './kinastroComputation';
import { buildXianqinMountSnapshot, xianqinNativeParams, xianqinSettingsFingerprint } from './xianqinMountSnapshot';
import { suzhanMountAscRaMode, suzhanMountOptions, suzhanMountSettingsFingerprint } from './suzhanMountSettings';
import { buildCetianMountSnapshot, cetianNativeParams, cetianSettingsFingerprint } from './cetianMountSnapshot';
import { buildQizhengkinMountSnapshot, qizhengkinParams, qizhengkinSettingsFingerprint } from './qizhengkinMountSnapshot';
import { babylonMountParams, babylonSettingsFingerprint, buildBabylonMountSnapshot } from '../platform/babylon/mountSnapshot';
import { computeGermanyMount, germanySettingsFingerprint, germanyUsesExternalPartner } from './germanyMountComputation';
import { defaultAfter23NewDay, defaultLateZiHourUseNextDay } from '../platform/yizhangjing/dayBoundary.js';
import { baziMountDayBoundaryFingerprint, baziMountParams, natalMountDayBoundaryParams } from './baziMountSettings';
import { primaryMountSettingsFingerprint } from './primaryMountComputation';
import { computeDivisionalMount, divisionalSettingsFingerprint } from './divisionalMountComputation';
import { computeRelocationMountResult, relocationMountSettingsFingerprint } from './relocationMountComputation';
import { computeTransformedMount, transformedMountSettingsFingerprint } from './transformedMountComputation';
import { guolaoMountClockFingerprint, guolaoMountTransitCivil, type GuolaoMountCivil } from './guolaoMountClock';
import { readGuolaoGlobals } from '../renderers/qizheng/qizhengGlobalSettings';
import { relocationSessionOverride } from './relocationSessionTarget';
import { indiaMountParams, validateNatalMount } from './natalMountValidation';
import { astroMountSettingsFingerprint } from './astroMountSettings';
import { predictiveMountClockFingerprint } from './predictiveMountClock';
import { validateFirdariaMount } from './firdariaMountValidation';
import { indiaMountClockFingerprint, indiaMountOptions } from './indiaMountSettings';
import { ziweiCustomSettingsFingerprint } from '../platform/zeri/ziweiCustomSettings';
import { buildHuangjiMountBody, huangjiMountParams, huangjiSettingsFingerprint } from './huangjiMountSnapshot';
import { purePredictiveMountOptions, purePredictiveSettingsFingerprint } from './purePredictiveMountSettings';
import { buildDerivedMountAggregate, DERIVED_MOUNT_PARTS } from './derivedMountKeys';
import { heluoAdvancedRequest, heluoAdvancedSnapshot, heluoSettingsForSource, validHeluoHuangdiOffset } from './heluoMountNative';
import { appendAstroChartDetails } from './astroChartDetailsMount';
import { computeAuxiliaryLabMount, auxiliaryLabMountFingerprint } from './auxiliaryLabMountComputation';
import {computeArtsMount} from './artsMountComputation';
import {artsSettingsFingerprint} from '../platform/eastasia/artsFingerprint';
import {indiaTableCalculationFingerprint} from './indiaTablesMount';
import { calculateSkillChart, skillTextFromChart } from '../techniques/chartAdapter';
import { usesSkill, techniqueProviderFingerprint } from '../techniques/settings';

type Data = Record<string, any>;
type Calculator = (kind: string, params: Data, signal?: AbortSignal) => Promise<any>;
class AutomaticTechniqueUnavailable extends Error {}
type MountBody = Pick<PairComputedResults['self'][string], 'content' | 'sourceNote'>;
export interface TechniqueComputationCache {
  get(source: Data, key: string): string | undefined;
  read(source: Data, key: string): MountBody | undefined;
  set(source: Data, key: string, value: string | MountBody): void;
  clear(): void;
}

/** In-memory, source-bound successes only; never retain aborted or failed work. */
export function createTechniqueComputationCache(): TechniqueComputationCache {
  const values = new Map<string, MountBody>();
  let size = 0;
  const identity = (source: Data, key: string) => canonicalSourceValue([
    techniqueProviderFingerprint(),
    sourceSignature(source), source.name, key,
    isDirectedFigureKey(key) ? directedFigureSettingsFingerprint([key]) : null,
    natalTimingSettingsFingerprint([key]),
    progressionDateFingerprint(source, [key]),
    baziMountDayBoundaryFingerprint([key]),
    kinastroSettingsFingerprint([key]),
    xianqinSettingsFingerprint([key]),
    suzhanMountSettingsFingerprint(source, [key]),
    cetianSettingsFingerprint([key]),
    qizhengkinSettingsFingerprint(source, [key]),
    babylonSettingsFingerprint(source, [key]),
    germanySettingsFingerprint(source, [key]),
    primaryMountSettingsFingerprint(source, [key]),
    divisionalSettingsFingerprint([key]),
    relocationMountSettingsFingerprint(source, [key]),
    transformedMountSettingsFingerprint([key]),
    auxiliaryLabMountFingerprint([key]),
    artsSettingsFingerprint(source,[key]),
    indiaTableCalculationFingerprint([key]),
    guolaoMountClockFingerprint([key]),
    astroMountSettingsFingerprint([key]),
    predictiveMountClockFingerprint([key]), indiaMountClockFingerprint([key]), ziweiCustomSettingsFingerprint([key]),
    huangjiSettingsFingerprint([key], source),
    purePredictiveSettingsFingerprint([key]),
  ]);
  const read: TechniqueComputationCache['read'] = (source, key) =>
    key === 'germany' && germanyUsesExternalPartner(source) ? undefined : values.get(identity(source, key));
  const lengthOf = (entry: MountBody) => entry.content.length + (entry.sourceNote?.length ?? 0);
  return {
    get: (source, key) => read(source, key)?.content,
    read,
    set: (source, key, value) => {
      if (key === 'germany' && germanyUsesExternalPartner(source)) return;
      const body = typeof value === 'string' ? { content: value } : value;
      const length = lengthOf(body);
      const limit = 2_000_000;
      if (length > limit) return;
      const id = identity(source, key);
      const old = values.get(id);
      if (old !== undefined) { size -= lengthOf(old); values.delete(id); }
      while (values.size && (values.size >= 64 || size + length > limit)) {
        const first = values.keys().next().value as string;
        size -= lengthOf(values.get(first)!);
        values.delete(first);
      }
      values.set(id, body); size += length;
    },
    clear: () => { values.clear(); size = 0; },
  };
}
type ComputationOptions = { calculate?: Calculator; signal?: AbortSignal; cache?: TechniqueComputationCache;
  onProgress?: (result: PairComputedResults) => void; archiveOnly?: boolean };
const coreDate = (date: string) => date.replace(/^(-?\d{4,5})-(\d{2})-(\d{2})$/, (_match, year, month, day) => `${Number(year)}/${month}/${day}`);

export function sourceParams(chart: Data, kind: string): Data {
  const base = chart.params || {};
  const saved = chart.settings || {};
  const scoped = saved[kind] && typeof saved[kind] === "object" ? saved[kind] : {};
  const params = { ...base.options, ...base, ...saved, ...scoped };
  const birth = String(params.birth || "").split(/[ T]/);
  const sourceDate = String(params.date || birth[0] || "").replace(/\//g, "-");
  // PC records preserve source years without leading zeroes; AI uses display labels.
  const date = sourceDate.replace(/^(-?)(\d{1,5})-(\d{2})-(\d{2})$/, (_match, sign, year, month, day) => `${sign}${year.padStart(4, "0")}-${month}-${day}`);
  const dateParts = /^(-?\d{4,5})-(\d{2})-(\d{2})$/.exec(date);
  const time = String(params.time || birth[1] || "");
  const zone = String(params.zone || "");
  const rawLat = params.latitude ?? params.lat;
  const rawLon = params.longitude ?? params.lon;
  const parseGeo = (raw: any, axis: 'lat' | 'lon') => {
    if (typeof raw === 'number') return Number.isFinite(raw) ? raw : NaN;
    const value = String(raw ?? '').trim();
    if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)) return Number(value);
    const match = /^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/i.exec(value);
    if (!match || !(axis === 'lat' ? /^[ns]$/i : /^[ew]$/i).test(match[2]!) ||
        Number(match[3]) >= 60 || Number(match[4] || 0) >= 60) return NaN;
    const result = Number(match[1]) + Number(match[3]) / 60 + Number(match[4] || 0) / 3600;
    return /[sw]/i.test(match[2]!) ? -result : result;
  };
  const lat = parseGeo(rawLat, 'lat');
  const lon = parseGeo(rawLon, 'lon');
  if (!dateParts || !civilYmdExists(Number(dateParts[1]), Number(dateParts[2]), Number(dateParts[3])) || !/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(time) || !/^[+-]\d{2}:\d{2}$/.test(zone) || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    throw Error("缺少此盘完整出生日期、时刻、时区或经纬度，不能自动重算");
  }
  // The reference uses Alcabitius when an archived natal record did not
  // store a house system; an explicit 0 still means whole-sign houses.
  return { ...params, ...(kind === 'astrology' || kind === 'india' ? natalMountDayBoundaryParams(scoped, saved, base, base.options) : {}),
    date, time: time.length === 5 ? `${time}:00` : time, zone, lat, lon, latitude: lat, longitude: lon, hsys: params.hsys ?? (kind === 'astrology' ? 1 : 0), zodiacal: params.zodiacal ?? 0,
    gender: ["female", "Female", "女", "坤造", "0", 0, false].includes(params.gender) ? 0 : 1 };
}

export function ziweiPerson(source: Data) {
  const params = baziMountParams(sourceParams(source, "ziwei"));
  const opts: Data = { ...params, lateZi: params.lateZi || "global", yearBoundary: params.yearBoundary || "lunar_1_1" };
  return { birth: params, opts,
    sanPan: params.sanPan || "tian", sihua: { school: params.sihuaSchool || params.ziweiSihuaSchool || "beipai", customTable: params.sihuaCustomTable || params.sihuaCustom || params.ziweiSihuaCustom, source: params.sihuaSchool || params.ziweiSihuaSchool ? "record" : "default" } };
}

function baziParamsForTechnique(source: Data, key: string): Data {
  const base = sourceParams(source, 'bazi');
  const scoped = source.settings?.[key];
  const overrides = scoped && typeof scoped === 'object' ? scoped : {};
  const names = ['timeAlg', 'after23NewDay', 'lateZiHourUseNextDay', 'phaseType'];
  return baziMountParams({ ...base, ...Object.fromEntries(names
    .filter(name => overrides[name] !== undefined && overrides[name] !== null && overrides[name] !== '')
    .map(name => [name, overrides[name]])) });
}

function effectiveZiweiPerson(source: Data, birth: Data) {
  const person = ziweiPerson(source);
  return { ...person, birth, opts: { ...person.opts, ...birth }, sanPan: birth.sanPan,
    sihua: { ...person.sihua, school: birth.sihuaSchool, customTable: birth.sihuaCustomTable,
      localCustom: birth.sihuaSchool === 'custom' && !person.sihua.customTable } };
}

export function withZiweiScope<T>(person: ReturnType<typeof ziweiPerson>, fn: () => T): T {
  const school = ZWSchool.school;
  const custom = ZWSihuaCustom.override;
  try {
    ZWSchool.school = person.sihua.school;
    ZWSihuaCustom.override = normalizeSihuaCustomTable(person.sihua.customTable);
    return fn();
  } finally { ZWSchool.school = school; ZWSihuaCustom.override = custom; }
}

const KIND_BY_KEY: Record<string, string> = {
  natal: "astrology", astrochart: "astrology", aspects: "astrology", dignities: "astrology", firdaria: "astrology",
  bazi: "bazi", dayun: "bazi", ziwei: "ziwei", sihua: "ziwei", vedic: "india", indiachart: "india", nakshatra: "india", dasha: "india", qizheng: "qizhengkin", guolao: "qizhengkin", huangji: "wangji", prog: "secondary", zodialrelease: "zodiacalrelease", zodiacalrelease: "zodiacalrelease",
};
const RELATIVE_KEYS = new Set(["relative", "synastry", "composite"]);
const PURE_NATAL_PREDICTIVE_OPTIONS: Record<string, readonly string[]> = {
  balbillus: ['startPlanet', 'yearType', 'mode', 'subRule'],
  triplicityrulers: ['system', 'division', 'lifespan'],
  keypoints: ['mode'],
  lunationphase: [],
  persiandirected: ['rateKey', 'direction', 'maxYears', 'persianYear'],
};
const NATAL_SNAPSHOT_BUILDERS = new Set(['planetaryages', 'yearsystem129', 'decennials', 'zodialrelease', 'zodiacalrelease', 'agepoint', 'distributions', 'prog', 'vedicprog', 'jaynesprog', 'planetaryarc', 'extrareturns', 'returntimeline', 'prenatalsyzygy', 'ephemeris', 'profection', 'solararc', 'solarreturn', 'lunarreturn', 'givenyear']);

async function defaultCalculate(kind: string, params: Data, signal?: AbortSignal) {
  if (signal?.aborted) throw Error("计算已取消");
  if (kind === 'heluo-native-birth' || kind === 'heluo-native-manual') {
    const { invokeChartRpc } = await import('../platform/tauriBridge');
    const result = await invokeChartRpc(kind === 'heluo-native-birth' ? 'shusuan/heluo-from-birth' : 'shusuan/heluo-select-period', { params });
    if (signal?.aborted) throw Error('计算已取消');
    return result;
  }
  if (kind === 'ziwei-contract') {
    const { calculateChartNative } = await import('../platform/tauriBridge');
    const chart = await calculateChartNative<any>(params as any);
    if (signal?.aborted) throw Error('计算已取消');
    return chart;
  }
  if (kind === "guolao-full") {
    const { calculateChartNative } = await import("../platform/tauriBridge");
    const chart = await calculateChartNative<any>({ kind: "astrology", name: "AI 七政盘", params, fullAstrology: true });
    if (signal?.aborted) throw Error("计算已取消");
    return chart;
  }
  if (kind === "astrology") {
    if (usesSkill('astrochart')) return calculateSkillChart({ kind, name: 'AI 本命重算', params }, signal);
    const fields = pcRegistry.operations["astro.chart"].fields;
    const input = Object.fromEntries(Object.entries({ ...params, date: coreDate(params.date), lat: String(params.lat), lon: String(params.lon) }).filter(([key, value]) => Object.hasOwn(fields, key) && value !== undefined));
    const { response, coreVersion, receivedAt } = await pcOperation({ version: 1, operation: "astro.chart", params: input }, signal);
    if (response?.ResultCode != null && Number(response.ResultCode) !== 0) throw Error("本命星盘计算失败");
    return { kind, params, result: response.Result || response, coreVersion, calculatedAt: receivedAt };
  }
  if (kind === "synastry") {
    const second = params.options || {};
    const advanced = { hsys: params.hsys ?? 0, zodiacal: params.zodiacal ?? 0, ...(params.siderealAyanamsa ? { siderealAyanamsa: params.siderealAyanamsa } : {}) };
    const response = await invokeAstroPredictiveNative<any>("astro_predictive_native", { method: "relative_score_auto", params: {
      ...advanced, inner: { ...params, date: coreDate(params.date), ...advanced },
      outer: { date: coreDate(second.secondDate), time: second.secondTime, zone: second.secondZone, lat: second.secondLatitude, lon: second.secondLongitude, ...advanced },
    } });
    const data = response?.result || response;
    const raw = data?.raw || data;
    if (!Array.isArray(raw?.inToOutAsp) && !Array.isArray(raw?.outToInAsp)) throw Error("比较盘核心未返回真实互摄相位");
    return { kind, params, result: raw };
  }
  if (kind === "india") {
    const { invokeUniversalBackendRpc } = await import("../platform/tauriBridge");
    const response = await invokeUniversalBackendRpc<any>("india/chart", { ...params, date: coreDate(params.date), gender: params.gender === 1, chartnum: params.chartnum ?? params.fractal ?? 1 });
    if (response?.ResultCode != null && Number(response.ResultCode) !== 0) throw Error(response.ResultMessage || "印度占星计算失败");
    return { kind, params, result: response?.Result || response?.result || response };
  }
  if (kind === 'xianqin') {
    const { invokeUniversalBackendRpc } = await import('../platform/tauriBridge');
    const response = await invokeUniversalBackendRpc<any>('mingother/xianqin/main', xianqinNativeParams(params));
    if (signal?.aborted) throw Error('计算已取消');
    if (response?.ResultCode !== 0 || !response.Result) throw Error(response?.ResultMessage || '演禽计算失败');
    return { kind, params, result: response.Result };
  }
  if (kind === 'cetian') {
    const { invokeUniversalBackendRpc } = await import('../platform/tauriBridge');
    const response = await invokeUniversalBackendRpc<any>('mingother/cetian/ai-mount', params);
    if (signal?.aborted) throw Error('计算已取消');
    if (response?.ResultCode !== 0 || !response.Result) throw Error(response?.ResultMessage || '策天计算失败');
    return { kind, params, result: response.Result };
  }
  const allowed = allowedOptionKeysForKind(kind);
  const requestOptions = { ...(params.options || {}) };
  for (const key of allowed) if (params[key] !== undefined) requestOptions[key] = params[key];
  return publicApi("/charts/calculate", "POST", { kind, name: "AI 双盘重算", params: { ...params, options: requestOptions, gender: params.gender === 0 ? "female" : "male" } }, signal);
}

/** Source-bound results live in the AI view; never overwrite another page's latest snapshot. */
export async function preparePairTechniqueResults(self: Data, partner: Data | null, keys: string[], options: ComputationOptions = {}): Promise<PairComputedResults> {
  const calculated: PairComputedResults = { signature: pairComputationSignature(self, partner, keys), self: {}, partner: {}, relationships: [] };
  const calculate = options.calculate || defaultCalculate;
  const selected = [...new Set(keys)];
  const cache = [new Map<string, Promise<any>>(), new Map<string, Promise<any>>()];
  const localSnapshots = [new Map<string, Promise<string>>(), new Map<string, Promise<string>>()];
  const ziweiCharts: Array<Promise<{ params: Data; result: any }> | undefined> = [undefined, undefined];
  const astroSnapshots: Array<Promise<{ content: string; complete: boolean }> | undefined> = [undefined, undefined];
  const incomplete = [new Set<string>(), new Set<string>()];
  const publish = () => {
    if (!options.signal?.aborted) options.onProgress?.({
      ...calculated, self: { ...calculated.self }, partner: { ...calculated.partner }, relationships: [...calculated.relationships],
    });
  };
  function ziweiChart(source: Data, index: number) {
    let task = ziweiCharts[index];
    if (!task) {
      task = import('./ziweiMountSnapshot').then((mount) => mount.calculateZiweiMountChart(
        ziweiPerson(source).birth, options.signal, (payload) => calculate('ziwei-contract', payload, options.signal),
      ));
      ziweiCharts[index] = task;
    }
    return task;
  }
  async function compute(source: Data, index: number, key: string): Promise<string | MountBody> {
    if (options.signal?.aborted) throw Error("计算已取消");
    if (['astrochart', 'natal', 'bazi'].includes(key) && usesSkill(key === 'bazi' ? 'bazi' : 'astrochart')) {
      const params = key === 'bazi' ? baziMountParams(sourceParams(source, 'bazi')) : sourceParams(source, 'astrology');
      const chart = await calculateSkillChart({ kind: key === 'bazi' ? 'bazi' : 'astrology', name: source.name || 'AI 重算', params }, options.signal);
      if (!chart.techniqueResult?.complete) incomplete[index]!.add(key);
      return skillTextFromChart(chart)!;
    }
    if(key==='dongya'||key==='zhufang')return computeArtsMount(source,key,{signal:options.signal});
    const kind = KIND_BY_KEY[key] || key;
    if (key === 'transformchart' || key === 'zodiacsystems') return computeAuxiliaryLabMount(source, sourceParams(source, 'astrology'), key, { signal: options.signal });
    if (key === 'germany') return computeGermanyMount(source, sourceParams(source, key), { signal: options.signal, archiveOnly: options.archiveOnly });
    if (key === 'harmonic' || key === 'draconic') {
      const natal = sourceParams(source, 'astrology');
      const scoped = source.settings?.[key] && typeof source.settings[key] === 'object' ? source.settings[key] : {};
      const originalHarmonic = source.params?.harmonic ?? source.params?.options?.harmonic;
      const settings = { ...source.settings, [key]: { ...source.settings?.astrology, ...scoped,
        ...(key === 'harmonic' && !Object.hasOwn(scoped, 'harmonic') && originalHarmonic !== undefined ? { harmonic: originalHarmonic } : {}),
        hsys: scoped.hsys ?? natal.hsys, zodiacal: scoped.zodiacal ?? natal.zodiacal } };
      return computeTransformedMount(source, sourceParams({ ...source, settings }, key), key, { signal: options.signal });
    }
    if (key === 'relocation') {
      const natalParams = sourceParams(source, 'astrology');
      const scoped = source.settings?.relocation && typeof source.settings.relocation === 'object' ? source.settings.relocation : {};
      const saved = { ...source.result?.params?.options, ...source.result?.params };
      const raw = { ...natalParams };
      for (const name of ['relocLat', 'relocLon', 'relocZone']) {
        if (Object.hasOwn(scoped, name)) raw[name] = scoped[name];
        else if (!Object.hasOwn(raw, name) && Object.hasOwn(saved, name)) raw[name] = saved[name];
      }
      const override = relocationSessionOverride(source);
      if (override.active) {
        raw.relocLat = override.target?.relocLat;
        raw.relocLon = override.target?.relocLon;
        delete raw.relocZone;
      }
      let task = cache[index]!.get('astrology');
      if (!task) {
        task = calculate('astrology', natalParams, options.signal);
        cache[index]!.set('astrology', task);
      }
      const original = { ...source.params?.options, ...source.params, ...source.settings, ...source.settings?.astrology };
      const displayCoordinates = { lat: original.latitude ?? original.lat, lon: original.longitude ?? original.lon };
      const result = await computeRelocationMountResult(await task, raw, { signal: options.signal, displayCoordinates });
      if (!result.complete) incomplete[index]!.add(key);
      return result.content;
    }
    if (key === 'hellenastro' || key === 'dwadasamsa') {
      const natal = sourceParams(source, 'astrology');
      const scoped = source.settings?.[key] && typeof source.settings[key] === 'object' ? source.settings[key] : {};
      const settings = { ...source.settings, [key]: { ...source.settings?.astrology, ...scoped,
        hsys: scoped.hsys ?? natal.hsys, zodiacal: scoped.zodiacal ?? natal.zodiacal } };
      const params = sourceParams({ ...source, settings }, key);
      return computeDivisionalMount(source, params, key, { signal: options.signal });
    }
    if (key === 'babylon') {
      const saved = source.settings || {};
      const explicit = { ...source.params?.options, ...source.params, ...saved, ...saved.babylon };
      const params = { ...sourceParams(source, key), hsys: explicit.hsys ?? sourceParams(source, 'astrology').hsys };
      const chart = await calculate('astrology', babylonMountParams(params), options.signal);
      return buildBabylonMountSnapshot(chart?.result, params, options.signal);
    }
    if (isKinastroMountKey(key)) {
      const params = kinastroParams(key, sourceParams(source, key));
      const chart = await calculate(key, params, options.signal);
      return buildKinastroMountSnapshot(key, chart?.result, params);
    }
    if (key === 'qizhengkin') {
      const params = qizhengkinParams(sourceParams(source, key));
      const chart = await calculate(key, params, options.signal);
      return buildQizhengkinMountSnapshot(chart?.result, params);
    }
    if (key === 'xianqin') {
      const params = sourceParams(source, key);
      const native = xianqinNativeParams(params);
      const { calendarMode, lunarYear, lunarMonth, lunarDay, ...autoParams } = native;
      const mainTask = calculate(key, native, options.signal);
      const autoTask = calendarMode && calendarMode !== 'autoLunar'
        ? calculate(key, autoParams, options.signal) : mainTask;
      const [main, auto] = await Promise.all([mainTask, autoTask]);
      if (options.signal?.aborted) throw Error('计算已取消');
      return buildXianqinMountSnapshot(main?.result, params, auto?.result);
    }
    if (key === 'cetian') {
      const params = cetianNativeParams(sourceParams(source, key));
      const chart = await calculate(key, params, options.signal);
      if (options.signal?.aborted) throw Error('计算已取消');
      return buildCetianMountSnapshot(chart?.result, params);
    }
    if (isDirectedFigureKey(key)) {
      const {computeDirectedFigureSnapshot} = await import('./directedFigureComputation');
      return computeDirectedFigureSnapshot(source,sourceParams(source,key),key,options.signal);
    }
    if (key === 'primarydirect' || key === 'primarydirchart') {
      // Both outputs must use this source's freshly calculated natal chart.
      // Start from its actual house/zodiac defaults before applying only this
      // technique's overrides, so an absent house system remains Alcabitius.
      const natalParams = sourceParams(source, 'astrology');
      const scoped = source.settings?.[key];
      const settings = { ...natalParams, ...(scoped && typeof scoped === 'object' ? scoped : {}) };
      let task = cache[index]!.get('astrology');
      if (!task) {
        task = calculate('astrology', natalParams, options.signal);
        cache[index]!.set('astrology', task);
      }
      const natal = await task;
      const { computePrimaryDirectMount, computePrimaryDirChartMount } = await import('./primaryMountComputation');
      const original = { ...source.params?.options, ...source.params, ...source.settings, ...source.settings?.astrology };
      const displayCoordinates = { lat: original.latitude ?? original.lat, lon: original.longitude ?? original.lon };
      return key === 'primarydirect'
        ? computePrimaryDirectMount(natal, settings, { signal: options.signal, displayCoordinates })
        : computePrimaryDirChartMount(natal, settings, { signal: options.signal, displayCoordinates });
    }
    if (Object.hasOwn(PURE_NATAL_PREDICTIVE_OPTIONS, key)) {
      // The reference derives these techniques from the natal chart, rather
      // than calling a similarly named generic chart endpoint.
      const natalParams = sourceParams(source, 'astrology');
      const settings = sourceParams(source, key);
      let task = cache[index]!.get('astrology');
      if (!task) {
        task = calculate('astrology', natalParams, options.signal);
        cache[index]!.set('astrology', task);
      }
      const natal = await task;
      validateNatalMount(natal?.result, natalParams, 'astrology');
      const { buildMinorSnapshotText } = await import('./original/astro/minorSnapshotPersist');
      const builderOptions = purePredictiveMountOptions(key, settings);
      return buildMinorSnapshotText(key as 'balbillus' | 'triplicityrulers' | 'keypoints' | 'lunationphase' | 'persiandirected', natal, builderOptions);
    }
    if (NATAL_SNAPSHOT_BUILDERS.has(key)) {
      const natalParams = sourceParams(source, 'astrology');
      const rawSettings = key === 'zodiacalrelease' || key === 'zodialrelease'
        ? { ...sourceParams(source, key === 'zodiacalrelease' ? 'zodialrelease' : 'zodiacalrelease'), ...(source.settings?.[key] || {}) }
        : sourceParams(source, key);
      const settings = natalTimingPageDefaults(key, rawSettings);
      let task = cache[index]!.get('astrology');
      if (!task) {
        task = calculate('astrology', natalParams, options.signal);
        cache[index]!.set('astrology', task);
      }
      const natal = await task;
      validateNatalMount(natal?.result, natalParams, 'astrology');
      if (key === 'profection' || key === 'solararc' || key === 'solarreturn' || key === 'lunarreturn' || key === 'givenyear') {
        const { computeTimedPredictiveSnapshot } = await import('./timedPredictiveComputation');
        return computeTimedPredictiveSnapshot(key, natal, settings, options.signal);
      }
      if (key === 'ephemeris') {
        const { computeEphemerisSnapshot } = await import('./ephemerisComputation');
        return computeEphemerisSnapshot(natal, options.signal);
      }
      if (key === 'prenatalsyzygy') {
        const { computePrenatalSnapshot } = await import('./prenatalComputation');
        return computePrenatalSnapshot(natal, options.signal);
      }
      if (key === 'returntimeline') {
        const { computeReturnTimelineSnapshot } = await import('./returnTimelineComputation');
        return computeReturnTimelineSnapshot(natal, options.signal);
      }
      if (key === 'extrareturns') {
        const { computeExtraReturnsSnapshot } = await import('./extraReturnsComputation');
        return computeExtraReturnsSnapshot(natal, options.signal);
      }
      if (key === 'planetaryarc') {
        const { computePlanetaryArcSnapshot } = await import('./planetaryArcComputation');
        return computePlanetaryArcSnapshot(natal, settings, options.signal);
      }
      if (key === 'prog' || key === 'vedicprog' || key === 'jaynesprog') {
        const { computeProgressionSnapshot } = await import('./progressionComputation');
        return computeProgressionSnapshot(key, natal, settings, options.signal);
      }
      if (key === 'agepoint' || key === 'distributions') {
        const { computeNatalTimingSnapshot } = await import('./natalTimingComputation');
        return computeNatalTimingSnapshot(key, natal, settings, options.signal);
      }
      if (key === 'planetaryages') {
        const { buildPlanetaryAgesSnapshotText } = await import('./original/predictive/planetaryAgesSnapshot');
        const { minorChartObjectOf } = await import('./original/astro/minorSnapshotPersist');
        return buildPlanetaryAgesSnapshotText(minorChartObjectOf(natal));
      }
      if (key === 'yearsystem129') {
        const { buildYearSystem129SnapshotText } = await import('./original/astro/yearSystem129');
        const { minorChartObjectOf } = await import('./original/astro/minorSnapshotPersist');
        const names = ['startPlanet', 'order', 'yearType', 'subRule'];
        const opts = Object.fromEntries(names.map(name => [name, settings[`ys129${name[0].toUpperCase()}${name.slice(1)}`]])
          .filter(([, value]) => value !== undefined && value !== null && value !== ''));
        return buildYearSystem129SnapshotText(minorChartObjectOf(natal), opts);
      }
      if (key === 'zodialrelease' || key === 'zodiacalrelease') {
        const { buildZodialReleaseSnapshotText } = await import('./original/predictive/zrSnapshot');
        const { minorChartObjectOf } = await import('./original/astro/minorSnapshotPersist');
        const names = ['basePoint', 'aiMode', 'aiL1Idx', 'aiL2Idx', 'aiL3Idx'];
        const opts = Object.fromEntries(names.filter(name => settings[name] !== undefined && settings[name] !== null && settings[name] !== '')
          .map(name => [name, settings[name]]));
        return buildZodialReleaseSnapshotText(minorChartObjectOf(natal), opts);
      }
      const { buildDecennialsSnapshotText } = await import('./original/predictive/decennialsSnapshot');
      const { minorChartObjectOf } = await import('./original/astro/minorSnapshotPersist');
      const opts = Object.fromEntries(['startMode', 'orderType', 'dayMethod', 'calendarType', 'aiMode', 'aiL1Idx', 'aiL2Idx', 'aiL3Idx']
        .filter(name => settings[name] !== undefined && settings[name] !== null && settings[name] !== '')
        .map(name => [name, settings[name]]));
      return buildDecennialsSnapshotText(minorChartObjectOf(natal), opts);
    }
    if (key === 'zhengchuan') {
      const { computeZhengchuanReferenceMount, zhengchuanSettingsForSource } = await import('./zhengchuanComputation');
      return computeZhengchuanReferenceMount(sourceParams(source, 'bazi'),
        zhengchuanSettingsForSource(source, sourceParams(source, key)), options.signal);
    }
    if (key === 'yizhangjing') {
      // Reference derives this technique from the same natal Bazi, then applies
      // only its own school settings to the original Yizhangjing model.
      const params = sourceParams(source, 'bazi');
      const settings = sourceParams(source, key);
      const baziParams = baziParamsForTechnique(source, key);
      const names = ['shunniRule', 'mingGongMethod', 'dayunLength', 'dayunStartAge', 'xiaoxianStart',
        'xiaoxianDir', 'annualMethod', 'flowShenSet', 'chongfanKou', 'dingYue', 'leapRule',
        'starNaming', 'daoTerm', 'gradeSet', 'zaoZiAdjust', 'tongxianShow', 'shenshaLayer'];
      const opts = Object.fromEntries(names.filter(name => settings[name] !== undefined && settings[name] !== null && settings[name] !== '')
        .map(name => [name, settings[name]]));
      const { buildYizhangjingModel, buildYizhangjingSnapshotText } = await import('../platform/yizhangjing');
      const model = buildYizhangjingModel(computeBazi(baziParams).bazi, opts);
      const content = buildYizhangjingSnapshotText(model);
      if (!content?.trim()) throw Error('一掌经未取得完整的本命四柱');
      return content;
    }
    if (key === 'canping') {
      const params = sourceParams(source, 'bazi');
      const settings = sourceParams(source, key);
      const baziParams = baziParamsForTechnique(source, key);
      const bazi: Data = computeBazi(baziParams).bazi;
      const fc = bazi?.fourColumns || {};
      const gz = (pillar: Data) => String(pillar?.ganzi || pillar?.ganZhi || '');
      const [yearGz, monthGz, dayGz, hourGz] = [fc.year, fc.month, fc.day, fc.time].map(gz);
      if ([yearGz, monthGz, dayGz, hourGz].some(pillar => pillar.length < 2)) throw Error('参评数缺少完整本命四柱');
      const lunar = bazi.lunar || bazi.nongli || {};
      const methodValue = ['gu', 'ming'].includes(settings.method) ? settings.method : settings.canpingMethod;
      const method = methodValue === 'gu' ? 'gu' : 'ming';
      const dayunRule = ['mingGongQiyun', 'mingGongOne', 'baziStyle'].includes(settings.dayunRule)
        ? settings.dayunRule : 'mingGongQiyun';
      const yun = dayunRule === 'baziStyle' && Array.isArray(bazi.direction) ? bazi.direction.map((item: Data) => {
        const ganzi = String(item.mainDirect?.ganzi || item.mainDirect?.ganZhi || '');
        return { branch: ganzi.charAt(1), ganzi, ageStart: item.age, ageEnd: item.age + 9,
          startYear: item.startYear, endYear: item.endYear };
      }).filter((item: Data) => item.branch) : null;
      // 参评诀沿用原版档案挂载的出生农历月日，晚子时口径已用于上面的四柱。
      const inputs = { yearGz, monthBranch: monthGz.charAt(1), dayBranch: dayGz.charAt(1), hourBranch: hourGz.charAt(1),
        gender: bazi.gender === 'Female' ? '女' : '男', method, qiyunAge: 1,
        lunarMonth: Number(settings.lunarMonth ?? lunar.monthNum ?? lunar.month) || 0,
        lunarDay: Number(settings.lunarDay ?? lunar.dayNum ?? lunar.day) || 0,
        dayunRule, baziYun: yun?.length ? yun : null };
      const [{ calculate: canpingCalculate, liunianSeries, buildSnapshotText }, { ganzhiYearBase }] = await Promise.all([
        import('./original/shusuan/canpingLocal.js'), import('./original/eastern/ziweiVerbatim/ganzhiYearBase'),
      ]);
      const birthYear = ganzhiYearBase(Number(/^(-?\d+)/.exec(params.date)?.[1]), yearGz);
      const result = canpingCalculate(inputs);
      const rows = liunianSeries({ ...inputs, birthYear, startAge: 1, endAge: 120 })?.rows;
      const content = buildSnapshotText(result, { liunianRows: rows });
      if (!content?.trim()) throw Error('参评数未取得完整盘面');
      return content;
    }
    if (key === 'heluo') {
      const params = sourceParams(source, 'bazi');
      const settings = heluoSettingsForSource(source, sourceParams(source, key));
      const baziParams = { ...baziParamsForTechnique(source, key),
        timeAlg: settings.heluoTimeAlg ?? settings.timeAlg ?? 1,
        after23NewDay: settings.heluoAfter23NewDay ?? settings.after23NewDay ?? defaultAfter23NewDay(),
        lateZiHourUseNextDay: settings.heluoLateZiHourUseNextDay ?? settings.lateZiHourUseNextDay ?? defaultLateZiHourUseNextDay() };
      const offset = settings.huangdiOffset ?? 2697;
      if (!validHeluoHuangdiOffset(offset)) throw Error('黄帝纪元差须为0–16799的整数。');
      const opts = { ziShuMode: settings.ziShuMode || 'pair', jiGongMode: settings.jiGongMode || 'manualSanYuan',
        zhiZunEnabled: ![0, false, '0'].includes(settings.zhiZunEnabled), pureGanKunVariant: settings.pureGanKunVariant || 'current',
        liunianStep2: settings.liunianStep2 || settings.liuNianStep2 || 'ying', liuYueMode: settings.liuYueMode || 'ying',
        huangdiOffset: Number(offset) };
      if ([true, 1, '1'].includes(settings.heluoAdvanced) || (settings.heluoSouthMonth ?? settings.southMonth) === 'chong') {
        const request = heluoAdvancedRequest(baziParams, settings, { ...opts, liuNianStep2: opts.liunianStep2 });
        const response = await calculate(request.kind, request.input, options.signal);
        if (options.signal?.aborted) throw Error('计算已取消');
        return heluoAdvancedSnapshot(response, request.input, request.kind === 'heluo-native-birth');
      }
      const bazi: Data = computeBazi(baziParams).bazi;
      const fc = bazi?.fourColumns || {};
      const gz = (pillar: Data) => String(pillar?.ganzi || pillar?.ganZhi || '');
      const fourPillars = { year: gz(fc.year), month: gz(fc.month), day: gz(fc.day), hour: gz(fc.time) };
      if (Object.values(fourPillars).some(pillar => pillar.length < 2)) throw Error('河洛理数缺少完整本命四柱');
      const [{ calculate: heluoCalculate, daYun, judge, heluoSolarTermOfDate, buildSnapshotText }, { ganzhiYearBase }] = await Promise.all([
        import('./original/shusuan/heluoLocal.js'), import('./original/eastern/ziweiVerbatim/ganzhiYearBase'),
      ]);
      const birthYear = ganzhiYearBase(Number(/^(-?\d+)/.exec(params.date)?.[1]), fourPillars.year);
      const monthZhi = fourPillars.month.charAt(1);
      const chart = heluoCalculate({ fourPillars, gender: bazi.gender === 'Female' ? '女' : '男',
        hourZhi: fourPillars.hour.charAt(1), birthYear, monthZhi, opts });
      if (!chart?.xian?.name || !chart?.hou?.name) throw Error('河洛理数缺少先后天卦');
      const dy = daYun(chart.xian, chart.hou, birthYear);
      const quHuaGong = ['tuWangKunGen', 'siFangBoOnly'].includes(settings.quHuaGong) ? settings.quHuaGong : 'tuWangKunGen';
      const st = heluoSolarTermOfDate(params.date, params.zone, quHuaGong);
      const jg = judge(chart, fourPillars, monthZhi, st);
      const detail = { fourPillars, monthZhi, st, nayin: fc.year?.naying || fc.year?.nayin || '', birthYear };
      const content = buildSnapshotText(chart, jg, dy, { monthZhi, opts, detail });
      if (!content?.trim()) throw Error('河洛理数未取得完整盘面');
      return content;
    }
    if (key === "suzhan") {
      const params = sourceParams(source, key);
      const { fetchSuzhanChart, SUZHAN_DEFAULT_OPTIONS, su28DataSupport } = await import('../platform/suzhan/adapters');
      const { buildSuzhanSnapshotForMode } = await import('../platform/suzhan/ascRaMode');
      const configured = suzhanMountOptions(source);
      const optionKeys = ['szchart', 'szshape', 'doubingSu28', 'houseStartMode', 'hsys', 'zodiacal',
        'siderealAyanamsa', 'userAyanT0', 'userAyanDeg', 'after23NewDay', 'lateZiHourUseNextDay'];
      const chartOptions: typeof SUZHAN_DEFAULT_OPTIONS & Data = { ...SUZHAN_DEFAULT_OPTIONS, ...Object.fromEntries(optionKeys
        .filter(name => configured[name] !== undefined && configured[name] !== null)
        .map(name => [name, configured[name]])) };
      if (chartOptions.after23NewDay == null || chartOptions.after23NewDay === '') chartOptions.after23NewDay = defaultAfter23NewDay();
      if (chartOptions.lateZiHourUseNextDay == null || chartOptions.lateZiHourUseNextDay === '') chartOptions.lateZiHourUseNextDay = defaultLateZiHourUseNextDay();
      const birth = { date: params.date, time: params.time, zone: params.zone,
        lat: configured.lat ?? params.lat, lon: configured.lon ?? params.lon, gender: params.gender };
      const bundle = await fetchSuzhanChart(birth, chartOptions, { includeDrawing: false });
      if (options.signal?.aborted) throw Error('计算已取消');
      const actual = bundle.calculationParams;
      const expectedTime = dateTimeParts(`${params.date} ${params.time}`);
      const returnedTime = dateTimeParts(actual?.birth);
      if (!expectedTime || !returnedTime || expectedTime.some((part, index) => part !== returnedTime[index]) || actual?.zone !== params.zone)
        throw Error('宿盘时间或时区与当前命盘不一致');
      for (const axis of ['lat', 'lon'] as const) {
        const expectedCoordinate = coordinateMinutes(params[axis], axis);
        // Native full charts can retain GPS precision separately from the
        // minute-formatted display coordinate.
        const returnedCoordinate = coordinateMinutes(actual?.[axis === 'lat' ? 'gpsLat' : 'gpsLon'] ?? actual?.[axis], axis);
        if (expectedCoordinate === null || returnedCoordinate === null || Math.abs(expectedCoordinate - returnedCoordinate) > 1e-6)
          throw Error('宿盘经纬度与当前命盘不一致');
      }
      const sidereal = (value: unknown) => value === 1 || value === '1' || String(value).toLowerCase() === 'sidereal';
      const requestedSidereal = Number(chartOptions.doubingSu28) === 4 || sidereal(chartOptions.zodiacal);
      if (Number(actual?.hsys) !== Number(chartOptions.hsys) || Number(actual?.doubingSu28) !== Number(chartOptions.doubingSu28) ||
          sidereal(actual?.zodiacal ?? bundle.boardChart?.zodiacal) !== requestedSidereal ||
          (requestedSidereal && chartOptions.siderealAyanamsa &&
            String(actual?.siderealAyanamsa || '').toLowerCase() !== String(chartOptions.siderealAyanamsa).toLowerCase()))
        throw Error('宿盘计算设置与当前命盘不一致');
      const support = su28DataSupport(bundle.boardChart);
      if (!support.ok) throw Error(support.reason || '宿盘星曜与宿界不完整');
      const houses = bundle.boardChart?.houses;
      if (!Array.isArray(houses) || houses.length !== 12 || new Set(houses.map((house: Data) => house?.id)).size !== 12 ||
          houses.some((house: Data) => !/^House(?:[1-9]|1[0-2])$/.test(String(house?.id)) || house.lon == null || !Number.isFinite(Number(house.lon))))
        throw Error('宿盘缺少完整十二宫');
      if (!['Sun', 'Moon', 'Asc'].every(id => bundle.boardChart.objects.some((object: Data) =>
        object?.id === id && object.ra != null && Number.isFinite(Number(object.ra)))))
        throw Error('宿盘缺少太阳、太阴或上升点');
      if (Number(chartOptions.houseStartMode) === 0 && !bundle.nongli?.bazi?.time?.branch?.cell)
        throw Error('八字公式起盘缺少时柱，不能以其他起盘法代替');
      const content = buildSuzhanSnapshotForMode(
        bundle.boardChart, bundle.nongli, bundle.fields, null, suzhanMountAscRaMode(configured),
      ).trim();
      if (!content.includes('[宿盘宫位与二十八宿星曜]') || !content.includes('| 宫位 |'))
        throw Error('宿盘快照缺少宫宿表');
      return content;
    }
    if (!COMPLETE_MODULE_DIRECTORY.some((item) => item.kind === kind)) throw new AutomaticTechniqueUnavailable("此技法尚未接入按命盘自动重算，请先在对应技法页取得本盘结果");
    const sourceSettings = sourceParams(source, kind);
    const params = kind === 'india' ? indiaMountOptions(indiaMountParams(sourceSettings)) : sourceSettings;
    if (key === "qizheng" || key === "guolao") {
      const { buildGuolaoChartParams } = await import('../renderers/qizheng/qizhengFullChart');
      const { readQizhengDisplay } = await import('../renderers/qizheng/qizhengDisplayStore');
      const globals = readGuolaoGlobals();
      const requestParams = buildGuolaoChartParams(params, {}, globals.sunrise, globals);
      const chart = await calculate('guolao-full', requestParams, options.signal);
      if (options.signal?.aborted) throw Error('计算已取消');
      const { buildGuolaoReferenceMount } = await import('./guolaoMountSnapshot');
      let transit: { result?: Data; civil: GuolaoMountCivil } | undefined;
      try {
        const civil = guolaoMountTransitCivil({ ...params, zone: requestParams.zone });
        transit = { civil };
        const currentChart = await calculate('guolao-full', {
          ...requestParams, date: civil.date, time: civil.time, ad: 1,
        }, options.signal);
        transit.result = currentChart?.result;
      } catch (error) {
        if (options.signal?.aborted) throw Error('计算已取消');
        // A failed current chart must not hide the verified natal result.
      }
      return buildGuolaoReferenceMount(chart?.result, { guolaoAscRaMode: readQizhengDisplay().ascRaMode, ...params, ...requestParams,
        referenceLon: source.params?.lon ?? source.params?.longitude, referenceLat: source.params?.lat ?? source.params?.latitude }, transit);
    }
    if (kind === "bazi") {
      let task = localSnapshots[index]!.get(kind);
      if (!task) {
        // AI's reference mount defaults differ from the low-level engine's
        // missing-value fallbacks. Use one set for both calculation and text.
        const baziParams = baziMountParams(params);
        task = import("./original/eastern").then(({ buildBaziSnapshotTextGuarded }) =>
          buildBaziSnapshotTextGuarded(baziParams, computeBazi(baziParams)));
        localSnapshots[index]!.set(kind, task);
      }
      return { content: await task,
        sourceNote: "小运表流年按排盘所用的出生月日取值；流年行运概略按大运流年表列示。立春前后两者可能不同。" };
    }
    if (kind === "ziwei") {
      let task = localSnapshots[index]!.get(kind);
      if (!task) {
        task = Promise.all([
          import("./ziweiMountSnapshot"), import("./original/eastern/ziweiVerbatim/ZWConst"),
          import("./original/eastern/ziweiVerbatim/ziweiOptions"), ziweiChart(source, index),
        ]).then(([mount, snapshotConst, snapshotOptions, chart]) => {
          const person = effectiveZiweiPerson(source, chart.params);
          return withZiweiScope(person, () => {
            // The snapshot renderer has its own option and school singletons, separate
            // from the calculation engine. Scope both to this source and restore them.
            const scopedOptions: Data = snapshotOptions.ZWEngineOptions;
            const scopedCustom: Data = snapshotConst.ZWSihuaCustom;
            const previousOptions = { ...scopedOptions };
            const previousSchool = snapshotConst.ZWSchool.school;
            const previousCustom = scopedCustom.override;
            try {
              for (const key of Object.keys(scopedOptions)) {
                if (person.opts[key] !== undefined && person.opts[key] !== null) scopedOptions[key] = person.opts[key];
              }
              snapshotConst.ZWSchool.school = person.sihua.school;
              scopedCustom.override = snapshotConst.normalizeSihuaCustomTable(person.sihua.customTable);
              const text = mount.buildZiWeiAutomaticSnapshot(person.birth, chart.result);
              if (!text.trim()) throw Error('紫微盘无法生成完整正文');
              return text;
            } finally {
              Object.assign(scopedOptions, previousOptions);
              snapshotConst.ZWSchool.school = previousSchool;
              scopedCustom.override = previousCustom;
            }
          });
        });
        localSnapshots[index]!.set(kind, task);
      }
      return task;
    }
    // A backend result alone is not the reference technique snapshot.  Only
    // call the generic calculator for routes with a formatter below; otherwise
    // allow a source-matched page snapshot to supply the layer instead.
    if (kind !== 'astrology' && kind !== 'india' && key !== 'qizhengkin' && kind !== 'wangji') {
      throw new AutomaticTechniqueUnavailable('此技法尚未接入按命盘自动重算，请先在对应技法页取得本盘结果');
    }
    let task = cache[index]!.get(kind);
    if (!task) { task = calculate(kind, kind === 'wangji' ? huangjiMountParams(params, source) : params, options.signal); cache[index]!.set(kind, task); }
    const chart = await task;
    if (!chart?.result || typeof chart.result !== "object" || !Object.keys(chart.result).length) throw Error("核心没有返回此技法的真实结果");
    if (kind === "astrology") {
      validateNatalMount(chart.result, params, 'astrology');
      if (key === "firdaria") {
        validateFirdariaMount(chart.result, params);
        const { buildFirdariaSnapshotText } = await import("./original/predictive/firdariaSnapshot");
        return buildFirdariaSnapshotText(chart.result);
      }
      const { buildAstroSnapshotTextForChart } = await import("./original/astro/astroSnapshotPersist");
      let snapshot = astroSnapshots[index];
      if (!snapshot) {
        const displaySource = { ...source.params?.options, ...source.params, ...source.settings, ...source.settings?.astrology };
        const displayCoordinates = {
          lat: typeof displaySource.latitude === 'string' ? displaySource.latitude : displaySource.lat,
          lon: typeof displaySource.longitude === 'string' ? displaySource.longitude : displaySource.lon,
        };
        snapshot = import('./astroMountAnalysis').then(async ({ appendAstroClassicalAnalysis }) => {
          const classical = await appendAstroClassicalAnalysis(buildAstroSnapshotTextForChart(chart, {}, displayCoordinates), params, options.signal);
          // Each independently verified section remains usable when another
          // fails. A partial result must remain visible and retryable.
          const details = await appendAstroChartDetails(classical.content, {
            ...params, lat: displayCoordinates.lat ?? params.lat, lon: displayCoordinates.lon ?? params.lon,
          }, options.signal);
          return {
            content: [details.content,
              ...(!classical.complete ? ['[古典格局未提供]\n分析暂不可用，请重试。'] : []),
              ...(!details.complete && !details.content.includes('[盘面细节]') ? ['[盘面细节未提供]\n细节计算暂不可用，请重试。'] : []),
            ].join('\n\n'),
            complete: classical.complete && details.complete,
          };
        });
        astroSnapshots[index] = snapshot;
      }
      const result = await snapshot;
      if (!result.complete) {
        incomplete[index]!.add(key);
      }
      return result.content;
    }
    if (kind === "india") {
      validateNatalMount(chart.result, params, 'india');
      const [eastern, tables] = await Promise.all([import('./original/eastern'), import('./indiaTablesMount')]);
      const fields = tables.indiaReferenceSnapshotFields(params, source);
      let snapshot = localSnapshots[index]!.get(kind);
      if (!snapshot) {
        snapshot = import('./indiaExtraVargaMount').then(async extras => {
          const main = eastern.buildIndiaSnapshotTextGuarded(chart.result, fields, Number(params.chartnum ?? params.fractal ?? 1), true);
          const withVargas=await extras.appendIndiaExtraVargas(main, params, fields, (extra, signal) => calculate('india', extra, signal), options.signal);
          const withTransit=await tables.appendIndiaTransitSnapshot(withVargas,params,{signal:options.signal});
          if(!withTransit.complete)for(const alias of selected){
            if(KIND_BY_KEY[alias]==='india')incomplete[index]!.add(alias);
          }
          return withTransit.content;
        });
        localSnapshots[index]!.set(kind, snapshot);
      }
      return { content: await snapshot, sourceNote: eastern.indiaMountSourceNote(tables.indiaSnapshotFields(params)) };
    }
    if (kind === "wangji") return buildHuangjiMountBody(params, chart.result, source);
    throw new AutomaticTechniqueUnavailable('此技法尚未接入按命盘自动重算，请先在对应技法页取得本盘结果');
  }
  const selectedSet = new Set(selected);
  const withAggregate = selectedSet.has('astrochart_like');
  const jobKeys = selected.filter(key => !RELATIVE_KEYS.has(key) && key !== 'astrochart_like');
  if (withAggregate) for (const [key] of DERIVED_MOUNT_PARTS) if (!jobKeys.includes(key)) jobKeys.push(key);
  const derivedParts: Array<PairComputedResults['self']> = [{}, {}];
  const publishAggregate = (index: number) => {
    const parts = derivedParts[index]!;
    if (!DERIVED_MOUNT_PARTS.every(([key]) => parts[key])) return;
    (index ? calculated.partner : calculated.self).astrochart_like = {
      ...buildDerivedMountAggregate(parts),
      parts: { ...parts },
    };
  };
  const jobs = jobKeys.flatMap(key =>
    (partner ? [self, partner] : [self]).map((source, index) => ({ key, source, index })));
  let next = 0;
  async function worker() {
    while (next < jobs.length && !options.signal?.aborted) {
      const { key, source, index } = jobs[next++]!;
      const target = index ? calculated.partner : calculated.self;
      let entry: PairComputedResults['self'][string];
      // Archive-only Germany omits data that an interactive snapshot may contain.
      const resultCache = options.archiveOnly && key === 'germany' ? undefined : options.cache;
      try {
        const value = resultCache?.read(source, key) ?? await compute(source, index, key);
        const body = typeof value === 'string' ? { content: value } : value;
        if (options.signal?.aborted) break;
        if (!body.content.trim() || /\bundefined\b|\bNaN\b/.test(body.content)) throw Error("未取得可用的完整快照");
        entry = { ...body, status: "ready",...(incomplete[index]!.has(key)?{partial:true}:{}) };
        // Do not store an old default-date result under a new day if the
        // computation happened to cross midnight in the chart's time zone.
        if (!incomplete[index]!.has(key) && calculated.signature === pairComputationSignature(self, partner, keys)) resultCache?.set(source, key, body);
      } catch (error) {
        if (options.signal?.aborted) break;
        entry = { content: `未提供：${error instanceof Error ? error.message : String(error)}`, status: "missing",
          ...(error instanceof AutomaticTechniqueUnavailable || (error instanceof ApiError && error.status === 501 && error.code === 'NOT_MIGRATED')
            ? { reason: 'unsupported' as const } : {}) };
      }
      if (selectedSet.has(key)) target[key] = entry;
      if (withAggregate && DERIVED_MOUNT_PARTS.some(([part]) => part === key)) {
        derivedParts[index]![key] = entry;
        publishAggregate(index);
      }
      publish();
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, jobs.length) }, () => worker()));
  if (options.signal?.aborted) throw Error('计算已取消');
  if (!partner) return calculated;
  function relationship(key: string, title: string, builder: () => string) {
    try { calculated.relationships.push({ key: `relationship:${key}`, title, content: builder(), status: "ready" }); }
    catch (error) { calculated.relationships.push({ key: `relationship:${key}`, title, content: `未提供：${error instanceof Error ? error.message : String(error)}`, status: "missing" }); }
    publish();
  }
  if (selected.includes("bazi") && calculated.self.bazi?.status === "ready" && calculated.partner.bazi?.status === "ready") {
    relationship("bazi", "使用技法：八字合婚（本人 × 对方）", () => buildBaziHehunText(baziMountParams(sourceParams(self, "bazi")), baziMountParams(sourceParams(partner, "bazi")), { selfName: self.name, otherName: partner.name }));
  }
  if (selected.includes("ziwei") && calculated.self.ziwei?.status === "ready" && calculated.partner.ziwei?.status === "ready") {
    try {
      // Text caches do not contain the source chart. Recompute it if necessary
      // rather than silently substituting another engine for either person.
      const [a, b] = await Promise.all([ziweiChart(self, 0), ziweiChart(partner, 1)]);
      if (options.signal?.aborted) throw Error('计算已取消');
      relationship("ziwei", "使用技法：紫微合盘（本人 × 对方）", () => buildZiweiPairText(
        { ...effectiveZiweiPerson(self, a.params), chart: a.result.chart },
        { ...effectiveZiweiPerson(partner, b.params), chart: b.result.chart },
        { selfName: self.name, otherName: partner.name },
      ));
    } catch (error) {
      if (options.signal?.aborted) throw Error('计算已取消');
      relationship("ziwei", "使用技法：紫微合盘（本人 × 对方）", () => { throw error; });
    }
  }
  for (const key of selected.filter((key) => RELATIVE_KEYS.has(key))) {
    const kind = key as 'relative' | 'synastry' | 'composite';
    const title = `使用技法：${key === 'relative' ? '合盘' : key === 'composite' ? '组合盘' : '比较盘'}（本人 × 对方）`;
    try {
      // The reference unifies both persons under A's natal astrology options.
      const a = { ...sourceParams(self, 'astrology'), name: self.name };
      const b = { ...sourceParams(partner, 'astrology'), name: partner.name };
      const { computeRelativeMount } = await import('./relativeMountComputation');
      const result = await computeRelativeMount(a, b, kind, { signal: options.signal });
      // Separate sections share the context budget fairly, including failures.
      result.sections.forEach((section, index) => calculated.relationships.push({
        key: `relationship:${key}${index ? `:${index}` : ''}`,
        title: key === 'relative' ? `使用技法：合盘 · ${section.name}（本人 × 对方）` : title,
        content: section.contextContent ?? section.content, status: section.status,
      }));
    } catch (error) { calculated.relationships.push({ key: `relationship:${key}`, title, content: `未提供：${error instanceof Error ? error.message : String(error)}`, status: "missing" }); }
    if (options.signal?.aborted) throw Error('计算已取消');
    publish();
  }
  return calculated;
}

/** Reuse the same source-bound calculations without issuing a second person's requests. */
export function prepareSingleTechniqueResults(source: Data, keys: string[], options: ComputationOptions = {}): Promise<PairComputedResults> {
  return preparePairTechniqueResults(source, null, keys, options);
}

/** Single-chart counterpart of pair computation, kept local to the AI view. */
export async function prepareSingleDirectedFigureResults(source:Data,keys:string[],signal?:AbortSignal,
 onProgress?:(results:Record<string,{content:string;status:'ready'|'missing'}>)=>void):Promise<Record<string,{content:string;status:'ready'|'missing'}>> {
 const {computeDirectedFigureSnapshot}=await import('./directedFigureComputation');
 const results:Record<string,{content:string;status:'ready'|'missing'}>={};
 await Promise.all([...new Set(keys)].filter(isDirectedFigureKey).map(async key=>{
  try {
   const content=await computeDirectedFigureSnapshot(source,sourceParams(source,key),key,signal);
   if(signal?.aborted)return;
   results[key]={content,status:'ready'};
  } catch(error) {
   if(signal?.aborted)return;
   results[key]={content:`未提供：${error instanceof Error?error.message:String(error)}`,status:'missing'};
  }
  if(!signal?.aborted)onProgress?.({...results});
 }));
 if(signal?.aborted)throw Error('计算已取消');
 return results;
}
