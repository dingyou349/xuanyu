import { useEffect, useState } from 'react';
import { canonicalSourceValue } from '../../ai/sourceIdentity';
import { invalidateTechniqueSnapshot } from '../../ai/techniqueSnapshots';
import {
  getPersistentChart,
  getPersistentChartSync,
  setPersistentChart,
} from '../../platform/chartPersistentCache';
import { calculateChartNative } from '../../platform/tauriBridge';
import { CLASSICAL_GLOBALS_EVENT } from '../astroClassical/classicalChartGlobals.js';
import { GLOBAL_SETTINGS_EVENT } from '../../shell/globalSettings';
import { chartHasEastPoint, normalizeAscRaMode, withAscRaMode } from '../../platform/suzhan/ascRaMode';
import { moiraDisplayPosition, moiraUsesEcliptic } from './qizhengAspects';
import { isQizhengUnknownGender, readGuolaoGlobals } from './qizhengGlobalSettings';
import { asBodyList, asNormDegree, asRecord, isPresent } from './qizhengRecordHelpers';
import type { QizhengChartData, QizhengParams, QizhengRecord, QizhengRootResult } from './qizhengTypes';

/** 果老主盘与坚七政为不同引擎；按上游 fieldsToParams 构造完整占星盘请求。 */
type GuolaoGlobals = { planetaryHourMethod?: unknown; after23NewDay?: unknown; lateZiHourUseNextDay?: unknown };

export function buildGuolaoChartParams(
  profile: QizhengParams | QizhengRecord | null | undefined,
  fields: QizhengParams | QizhengRecord | null | undefined,
  globalSunrise: unknown,
  globals: GuolaoGlobals = {},
): QizhengRecord {
  const p = asRecord(profile) ?? {};
  const f = asRecord(fields) ?? {};
  const options = asRecord(p.options) ?? {};
  const get = (key: string): unknown => Object.prototype.hasOwnProperty.call(f, key) ? f[key]
    : isPresent(p[key]) ? p[key] : options[key];
  const mode = Number(get('doubingSu28') ?? 0);
  const sidereal = mode === 4;
  const sunrise = get('sunriseMode') ?? globalSunrise;
  const bit = (value: unknown, fallback: unknown): 0 | 1 => value === 1 || value === '1' || value === true ? 1
    : value === 0 || value === '0' || value === false ? 0 : (fallback === 0 ? 0 : 1);
  const hour = get('planetaryHourMethod') ?? globals.planetaryHourMethod;
  const gender = get('gender');
  const result: QizhengRecord = {
    date: get('date'), time: get('time'), zone: get('zone'),
    latitude: get('latitude') ?? get('lat'), longitude: get('longitude') ?? get('lon'),
    hsys: 0, zodiacal: sidereal ? 1 : 0,
    doubingSu28: mode, guolaoZhengSidereal: sidereal ? 1 : 0,
    guolaoLifeMode: get('guolaoLifeMode') || 'asc',
    sunriseMode: sunrise === 'apparent' ? 'apparent' : 'center',
    planetaryHourMethod: hour === 'unequal' || hour === 'equal24' ? hour : 'sunrise',
    after23NewDay: bit(get('after23NewDay'), globals.after23NewDay),
    lateZiHourUseNextDay: bit(get('lateZiHourUseNextDay'), globals.lateZiHourUseNextDay),
  };
  // The unknown selection is chart metadata. The reference full-chart request omits it.
  if (isPresent(gender) && !isQizhengUnknownGender(gender)) result.gender = gender;
  for (const key of ['ad', 'tradition', 'strongRecption', 'simpleAsp', 'virtualPointReceiveAsp',
    'nongliTimeAlg', 'guolaoBodyMode', 'guolaoNodeType',
    'guolaoLilithType']) {
    const value = get(key);
    if (isPresent(value)) result[key] = value;
  }
  if (mode === 6) {
    result.guolaoTuibianMethod = get('guolaoTuibianMethod') || 'jiyuan';
    result.guolaoGufaPrecess = bit(get('guolaoGufaPrecess'), 0);
  }
  if (mode === 7 || mode === 8) result.guolaoEqTropicalAnchor = get('guolaoEqTropicalAnchor') || 'dongzhi';
  const solar = get('guolaoTrueSolarTime') ?? get('trueSolarTime');
  if (isPresent(solar)) result.trueSolarTime = solar;
  // 七政选项独立于普通星盘的岁差；显式空值表示郑式默认。
  const hasGuolaoAyanamsa = Object.prototype.hasOwnProperty.call(f, 'guolaoAyanamsa')
    || Object.prototype.hasOwnProperty.call(p, 'guolaoAyanamsa')
    || Object.prototype.hasOwnProperty.call(options, 'guolaoAyanamsa');
  const ayanamsa = hasGuolaoAyanamsa
    ? Object.prototype.hasOwnProperty.call(f, 'guolaoAyanamsa') ? f.guolaoAyanamsa
      : Object.prototype.hasOwnProperty.call(p, 'guolaoAyanamsa') ? p.guolaoAyanamsa
        : options.guolaoAyanamsa
    : get('siderealAyanamsa');
  if (sidereal && isPresent(ayanamsa)) result.siderealAyanamsa = ayanamsa;
  return result;
}

/** 保留盘面仪制坐标与黄经：莫氏盘及规则用前者，方盘等用途用后者。 */
export function guolaoLifeCoordinates(
  chart: QizhengChartData | QizhengRecord | null | undefined,
  fields: QizhengParams | QizhengRecord | null | undefined,
): { display: number | null; longitude: number | null } {
  const selected = guolaoChartForDisplay(chart, fields);
  const objects = asBodyList(asRecord(selected)?.objects);
  const id = String(asRecord(fields)?.guolaoLifeMode || 'asc') === 'asc' ? 'Asc' : 'LifeMasterDeg74';
  const object = objects.find((item) => item.id === id || (id === 'Asc' && item.id === 'ASC'));
  if (!object) return { display: null, longitude: null };
  return {
    display: moiraDisplayPosition(object, selected, fields)?.degree ?? null,
    longitude: asNormDegree(object.lon ?? object.longitude),
  };
}

/** 上升取法只投影赤仪显示，原始星历和方盘黄经保留真值。 */
export function guolaoChartForDisplay<T>(
  chart: T,
  params?: QizhengParams | QizhengRecord | null,
): T {
  const c = asRecord(chart) as QizhengChartData | null;
  return moiraUsesEcliptic(c, params)
    ? chart
    : withAscRaMode(chart, normalizeAscRaMode(asRecord(params)?.guolaoAscRaMode));
}

export function guolaoAscModeLines(
  chart: QizhengChartData | QizhengRecord | null | undefined,
  params?: QizhengParams | QizhengRecord | null,
): string[] {
  if (moiraUsesEcliptic(chart, params)) return [];
  if (normalizeAscRaMode(asRecord(params)?.guolaoAscRaMode) === 'improved') return ['上升取法：改进（真赤经）'];
  return [chartHasEastPoint(chart) ? '上升取法：经典（东点黄经）' : '上升取法：经典（本盘缺东点，取真赤经）'];
}

/** 上游原始北交点对应计都，本项目展示映射以罗睺为北交点；必要时仅换身份，不改变位置。 */
export function applyGuolaoNodeMode<T>(value: T, mode: unknown): T {
  if (mode !== 'north_ketu' && mode !== 'northKetuSouthRahu') return value;
  const swap = (item: unknown): unknown => {
    if (item === 'North Node') return 'South Node';
    if (item === 'South Node') return 'North Node';
    if (Array.isArray(item)) return item.map(swap);
    if (item && typeof item === 'object') {
      return Object.fromEntries(Object.entries(item as QizhengRecord).map(([key, entry]) => [String(swap(key)), swap(entry)]));
    }
    return item;
  };
  return swap(value) as T;
}

interface FullAstrologyResponse {
  result?: QizhengRootResult;
}

const GUOLAO_CACHE_NS = 'qizheng-guolao';
const guolaoInflight = new Map<string, Promise<QizhengRootResult>>();

export function guolaoFullChartCacheKey(params: QizhengRecord): string {
  return canonicalSourceValue(params);
}

function computeGuolaoFullChartOnce(
  key: string,
  requestParams: QizhengRecord,
  name: string,
): Promise<QizhengRootResult> {
  const existing = guolaoInflight.get(key);
  if (existing) return existing;
  const promise = (async () => {
    const l2Hit = await getPersistentChart<QizhengRootResult>(GUOLAO_CACHE_NS, key);
    if (l2Hit) return l2Hit;
    const data = await calculateChartNative<FullAstrologyResponse>({
      kind: 'astrology',
      fullAstrology: true,
      name,
      params: requestParams,
    });
    const root = data?.result;
    const chart = root?.chart;
    if (!Array.isArray(chart?.objects) || !chart.objects.length) {
      throw new Error('完整果老盘没有返回真实星体');
    }
    if (
      !Array.isArray(chart.fixedStarSu28) ||
      chart.fixedStarSu28.length !== 28 ||
      !chart.fixedStarSu28.every((star) => isPresent(star?.name) && asNormDegree(star?.ra) !== null)
    ) {
      throw new Error('完整果老盘没有返回所选二十八宿');
    }
    const life = guolaoLifeCoordinates(chart, requestParams);
    if (life.display === null || life.longitude === null) throw new Error('完整果老盘没有返回所选命度');
    const resolved: QizhengRootResult = { ...root, guolaoSource: 'full-astrology' };
    setPersistentChart(GUOLAO_CACHE_NS, key, resolved);
    return resolved;
  })().finally(() => {
    if (guolaoInflight.get(key) === promise) guolaoInflight.delete(key);
  });
  guolaoInflight.set(key, promise);
  return promise;
}

/** Speculatively launches Guolao full chart computation in parallel with qizhengkin contract entry. */
export function prefetchGuolaoFullChart(
  profile: QizhengParams | QizhengRecord | null | undefined,
  fields: QizhengParams | QizhengRecord | null | undefined,
  name: string,
): void {
  if (typeof indexedDB === 'undefined') return;
  const globals = readGuolaoGlobals();
  const params = buildGuolaoChartParams(profile, fields, globals.sunrise, globals);
  const complete = ['date', 'time', 'zone', 'latitude', 'longitude'].every((k) => isPresent(params[k]));
  if (!complete) return;
  const key = guolaoFullChartCacheKey(params);
  if (!getPersistentChartSync<QizhengRootResult>(GUOLAO_CACHE_NS, key)) {
    void computeGuolaoFullChartOnce(key, params, name).catch(() => {});
  }
}

export function useGuolaoFullChart(
  profile: QizhengParams | QizhengRecord | null | undefined,
  fields: QizhengParams | QizhengRecord | null | undefined,
  enabled: boolean,
  name: string,
) {
  const [globals, setGlobals] = useState(readGuolaoGlobals);
  const [state, setState] = useState<{ key: string; value?: QizhengRootResult; error?: string } | null>(null);
  useEffect(() => {
    const update = () => setGlobals(readGuolaoGlobals());
    window.addEventListener(CLASSICAL_GLOBALS_EVENT, update);
    window.addEventListener(GLOBAL_SETTINGS_EVENT, update);
    window.addEventListener('storage', update);
    return () => {
      window.removeEventListener(CLASSICAL_GLOBALS_EVENT, update);
      window.removeEventListener(GLOBAL_SETTINGS_EVENT, update);
      window.removeEventListener('storage', update);
    };
  }, []);

  const params = buildGuolaoChartParams(profile, fields, globals.sunrise, globals);
  const complete = ['date', 'time', 'zone', 'latitude', 'longitude'].every((key) => isPresent(params[key]));
  const key = guolaoFullChartCacheKey(params);
  const paramsJson = JSON.stringify(params);
  const syncCached = enabled && complete ? getPersistentChartSync<QizhengRootResult>(GUOLAO_CACHE_NS, key) : null;

  useEffect(() => {
    if (!enabled || !complete) {
      if (enabled) invalidateTechniqueSnapshot('guolao');
      setState(null);
      return;
    }
    const immediate = getPersistentChartSync<QizhengRootResult>(GUOLAO_CACHE_NS, key);
    if (immediate) {
      setState({ key, value: immediate });
      return;
    }
    let cancelled = false;
    invalidateTechniqueSnapshot('guolao');
    setState({ key });
    const requestParams = JSON.parse(paramsJson) as QizhengRecord;
    void computeGuolaoFullChartOnce(key, requestParams, name)
      .then((value) => {
        if (!cancelled) setState({ key, value });
      })
      .catch((error: unknown) => {
        if (!cancelled) setState({ key, error: String(error instanceof Error ? error.message : error) });
      });
    return () => { cancelled = true; };
  }, [enabled, complete, key, paramsJson, name]);
  if (!enabled) return { status: 'disabled' as const, value: null, error: '', params };
  if (!complete) return { status: 'invalid' as const, value: null, error: '请填写完整出生时间、时区和地点', params };
  if (syncCached) return { status: 'ready' as const, value: syncCached, error: '', params };
  if (!state || state.key !== key || (!state.value && !state.error)) return { status: 'pending' as const, value: null, error: '', params };
  if (state.error) return { status: 'error' as const, value: null, error: state.error, params };
  return { status: 'ready' as const, value: state.value ?? null, error: '', params };
}
