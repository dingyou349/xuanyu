import { useEffect, useState } from 'react';
import { invalidateTechniqueSnapshot } from '../../ai/techniqueSnapshots';
import { calculateChartNative } from '../../platform/tauriBridge';
import { CLASSICAL_GLOBALS_EVENT } from '../astroClassical/classicalChartGlobals.js';
import { GLOBAL_SETTINGS_EVENT } from '../../shell/globalSettings';
import { chartHasEastPoint, normalizeAscRaMode, withAscRaMode } from '../../platform/suzhan/ascRaMode';
import { moiraDisplayPosition, moiraUsesEcliptic } from './qizhengAspects';
import { isQizhengUnknownGender, readGuolaoGlobals } from './qizhengGlobalSettings';

const present = (value: any) => value !== undefined && value !== null && value !== '';

/** 果老主盘与坚七政为不同引擎；按上游 fieldsToParams 构造完整占星盘请求。 */
type GuolaoGlobals = { planetaryHourMethod?: unknown; after23NewDay?: unknown; lateZiHourUseNextDay?: unknown };

export function buildGuolaoChartParams(profile: any, fields: any, globalSunrise: unknown, globals: GuolaoGlobals = {}): Record<string, any> {
  const options = profile?.options && typeof profile.options === 'object' ? profile.options : {};
  const get = (key: string) => Object.prototype.hasOwnProperty.call(fields || {}, key) ? fields[key]
    : present(profile?.[key]) ? profile[key] : options[key];
  const mode = Number(get('doubingSu28') ?? 0);
  const sidereal = mode === 4;
  const sunrise = get('sunriseMode') ?? globalSunrise;
  const bit = (value: any, fallback: any) => value === 1 || value === '1' || value === true ? 1
    : value === 0 || value === '0' || value === false ? 0 : (fallback === 0 ? 0 : 1);
  const hour = get('planetaryHourMethod') ?? globals.planetaryHourMethod;
  const gender = get('gender');
  const result: Record<string, any> = {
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
  if (present(gender) && !isQizhengUnknownGender(gender)) result.gender = gender;
  for (const key of ['ad', 'tradition', 'strongRecption', 'simpleAsp', 'virtualPointReceiveAsp',
    'nongliTimeAlg', 'guolaoBodyMode', 'guolaoNodeType',
    'guolaoLilithType']) {
    const value = get(key);
    if (present(value)) result[key] = value;
  }
  if (mode === 6) {
    result.guolaoTuibianMethod = get('guolaoTuibianMethod') || 'jiyuan';
    result.guolaoGufaPrecess = bit(get('guolaoGufaPrecess'), 0);
  }
  if (mode === 7 || mode === 8) result.guolaoEqTropicalAnchor = get('guolaoEqTropicalAnchor') || 'dongzhi';
  const solar = get('guolaoTrueSolarTime') ?? get('trueSolarTime');
  if (present(solar)) result.trueSolarTime = solar;
  // 七政选项独立于普通星盘的岁差；显式空值表示郑式默认。
  const hasGuolaoAyanamsa = Object.prototype.hasOwnProperty.call(fields || {}, 'guolaoAyanamsa') ||
    Object.prototype.hasOwnProperty.call(profile || {}, 'guolaoAyanamsa') ||
    Object.prototype.hasOwnProperty.call(options, 'guolaoAyanamsa');
  const ayanamsa = hasGuolaoAyanamsa
    ? Object.prototype.hasOwnProperty.call(fields || {}, 'guolaoAyanamsa') ? fields.guolaoAyanamsa
      : Object.prototype.hasOwnProperty.call(profile || {}, 'guolaoAyanamsa') ? profile.guolaoAyanamsa
        : options.guolaoAyanamsa
    : get('siderealAyanamsa');
  if (sidereal && present(ayanamsa)) result.siderealAyanamsa = ayanamsa;
  return result;
}

const safeNumber = (value: any): number | null => {
  if (!present(value)) return null;
  const n = Number(value);
  return Number.isFinite(n) ? ((n % 360) + 360) % 360 : null;
};

/** 保留盘面仪制坐标与黄经：莫氏盘及规则用前者，方盘等用途用后者。 */
export function guolaoLifeCoordinates(chart: any, fields: any): { display: number | null; longitude: number | null } {
  const selected = guolaoChartForDisplay(chart, fields);
  const objects = Array.isArray(selected?.objects) ? selected.objects : [];
  const id = String(fields?.guolaoLifeMode || 'asc') === 'asc' ? 'Asc' : 'LifeMasterDeg74';
  const object = objects.find((item: any) => item?.id === id || (id === 'Asc' && item?.id === 'ASC'));
  if (!object) return { display: null, longitude: null };
  return { display: moiraDisplayPosition(object, selected, fields)?.degree ?? null,
    longitude: safeNumber(object.lon ?? object.longitude) };
}

/** 上升取法只投影赤仪显示，原始星历和方盘黄经保留真值。 */
export function guolaoChartForDisplay<T>(chart: T, params: any): T {
  return moiraUsesEcliptic(chart, params) ? chart : withAscRaMode(chart, normalizeAscRaMode(params?.guolaoAscRaMode));
}

export function guolaoAscModeLines(chart: any, params: any): string[] {
  if (moiraUsesEcliptic(chart, params)) return [];
  if (normalizeAscRaMode(params?.guolaoAscRaMode) === 'improved') return ['上升取法：改进（真赤经）'];
  return [chartHasEastPoint(chart) ? '上升取法：经典（东点黄经）' : '上升取法：经典（本盘缺东点，取真赤经）'];
}

/** 上游原始北交点对应计都，本项目展示映射以罗睺为北交点；必要时仅换身份，不改变位置。 */
export function applyGuolaoNodeMode<T>(value: T, mode: unknown): T {
  if (mode !== 'north_ketu' && mode !== 'northKetuSouthRahu') return value;
  const swap = (item: any): any => {
    if (item === 'North Node') return 'South Node';
    if (item === 'South Node') return 'North Node';
    if (Array.isArray(item)) return item.map(swap);
    if (item && typeof item === 'object') return Object.fromEntries(Object.entries(item).map(([key, entry]) => [swap(key), swap(entry)]));
    return item;
  };
  return swap(value);
}

export function useGuolaoFullChart(profile: any, fields: any, enabled: boolean, name: string) {
  const [globals, setGlobals] = useState(readGuolaoGlobals);
  const [state, setState] = useState<{ key: string; value?: any; error?: string } | null>(null);
  useEffect(() => {
    const update = () => setGlobals(readGuolaoGlobals());
    window.addEventListener(CLASSICAL_GLOBALS_EVENT, update);
    window.addEventListener(GLOBAL_SETTINGS_EVENT, update);
    window.addEventListener('storage', update);
    return () => { window.removeEventListener(CLASSICAL_GLOBALS_EVENT, update); window.removeEventListener(GLOBAL_SETTINGS_EVENT, update); window.removeEventListener('storage', update); };
  }, []);

  const params = buildGuolaoChartParams(profile, fields, globals.sunrise, globals);
  const complete = ['date', 'time', 'zone', 'latitude', 'longitude'].every(key => present(params[key]));
  const key = JSON.stringify(params);
  useEffect(() => {
    if (!enabled || !complete) {
      if (enabled) invalidateTechniqueSnapshot('guolao');
      setState(null); return;
    }
    let cancelled = false;
    invalidateTechniqueSnapshot('guolao');
    setState({ key });
    const requestParams = JSON.parse(key);
    void calculateChartNative<any>({ kind: 'astrology', fullAstrology: true, name, params: requestParams })
      .then(data => {
        if (cancelled) return;
        const root = data?.result;
        if (!Array.isArray(root?.chart?.objects) || !root.chart.objects.length)
          throw new Error('完整果老盘没有返回真实星体');
        if (!Array.isArray(root.chart.fixedStarSu28) || root.chart.fixedStarSu28.length !== 28 ||
            !root.chart.fixedStarSu28.every((star: any) => present(star?.name) && safeNumber(star?.ra) !== null))
          throw new Error('完整果老盘没有返回所选二十八宿');
        const life = guolaoLifeCoordinates(root.chart, requestParams);
        if (life.display === null || life.longitude === null) throw new Error('完整果老盘没有返回所选命度');
        setState({ key, value: { ...root, guolaoSource: 'full-astrology' } });
      })
      .catch(error => { if (!cancelled) setState({ key, error: String(error instanceof Error ? error.message : error) }); });
    return () => { cancelled = true; };
  }, [enabled, complete, key, name]);
  if (!enabled) return { status: 'disabled' as const, value: null, error: '', params };
  if (!complete) return { status: 'invalid' as const, value: null, error: '请填写完整出生时间、时区和地点', params };
  if (!state || state.key !== key || (!state.value && !state.error)) return { status: 'pending' as const, value: null, error: '', params };
  if (state.error) return { status: 'error' as const, value: null, error: state.error, params };
  return { status: 'ready' as const, value: state.value, error: '', params };
}
