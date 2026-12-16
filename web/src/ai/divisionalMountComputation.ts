import { invokeAstroPredictiveNative } from '../direction/astroPredictiveNativeRpc';
import { calculateChartNative } from '../platform/tauriBridge';
import { civilInputDateKey, civilInputMomentWallMs } from '../platform/calendar/civilCalendar';
import { defaultAfter23NewDay, defaultLateZiHourUseNextDay } from '../platform/yizhangjing/dayBoundary.js';
import { classicalBackendOverrides, getClassicalChartGlobals } from '../renderers/astroClassical/classicalChartGlobals';
import { CLASSICAL_PARAM_SPEC } from '../renderers/astroClassical/classicalParamSpec';
import { PD_CUSTOM_TERMS_STORAGE, parsePdCustomTerms } from '../direction/pdOriginalCustomTerms';
import { ayanamsaParamOf, canonicalAyanamsa, customAyanamsaOf } from '../renderers/astroSettings/astroCustomAyanamsa';
import { buildAstroSnapshotContent } from './original/astro/astroAiSnapshot';
import { astroSnapshotCoordinates, matchingArchivedDecimalCoordinate } from './original/astro/astroSnapshotPersist';

type Data = Record<string, unknown>;
type Options = { signal?: AbortSignal; invoke?: (endpoint: string, payload: { method: string; params: Data }) => Promise<unknown>; calculate?: (request: Data) => Promise<unknown> };
const asRec = (v: unknown): Data => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Data) : {});
const ORDER = ['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune','Pluto','Chiron','North Node',
  'South Node','Syzygy','Pars Fortuna','Dark Moon','Purple Clouds','Pholus','Ceres','Pallas','Juno','Vesta','Intp_Apog','Intp_Perg','MC','IC','Asc','Desc'];
const REQUIRED = ['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune','Pluto','Pars Fortuna','Asc','MC'];
const SIGNS = ['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
const record = (v: unknown): v is Data => !!v && typeof v === 'object' && !Array.isArray(v);
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Global settings used for calculating or formatting these two snapshots. */
export function divisionalSettingsFingerprint(keys: string[]) {
  if (!keys.some(key => key === 'hellenastro' || key === 'dwadasamsa')) return null;
  let onlyRulerExaltReception = false, lifespanMethod = 'ptolemy', customTerms = '';
  try {
    const setup = JSON.parse(localStorage.getItem('globalSetup') || '{}');
    onlyRulerExaltReception = setup.showOnlyRulExaltReception === 1 || setup.showOnlyRulExaltReception === true;
    lifespanMethod = localStorage.getItem('horosa.lifespan.method') || 'ptolemy';
    customTerms = localStorage.getItem(PD_CUSTOM_TERMS_STORAGE) || '';
  } catch { /* Keep the formatter's defaults when storage is unavailable. */ }
  return { classical: getClassicalChartGlobals(), after23NewDay: defaultAfter23NewDay(),
    lateZiHourUseNextDay: defaultLateZiHourUseNextDay(), onlyRulerExaltReception, lifespanMethod, customTerms };
}

export function derivedMountCoordinateDegrees(value: unknown, axis: 'lat' | 'lon'): number {
  const s = String(value ?? '').trim();
  const m = /^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/i.exec(s);
  let n: number;
  if (m) {
    if (!(axis === 'lat' ? /^[ns]$/i : /^[ew]$/i).test(m[2]!) || Number(m[3]) >= 60 || Number(m[4] || 0) >= 60) throw Error('派生盘经纬度无效');
    n = (Number(m[1]) + Number(m[3]) / 60 + Number(m[4] || 0) / 3600) * (/[sw]/i.test(m[2]!) ? -1 : 1);
  } else n = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s) ? Number(s) : NaN;
  if (!Number.isFinite(n) || Math.abs(n) > (axis === 'lat' ? 90 : 180)) throw Error('派生盘经纬度无效');
  return n;
}
function direction(value: unknown, axis: 'lat' | 'lon'): string {
  const n = derivedMountCoordinateDegrees(value, axis), text = String(value ?? '').trim().toLowerCase();
  if (/^\d{1,3}[nsew]\d{1,2}(?::\d{1,2}(?:\.\d+)?)?$/.test(text)) return text;
  // The reference rounds seconds first, then emits whole minutes (rather
  // than rounding a decimal coordinate to the nearest minute).
  const minutes = Math.floor(Math.round(Math.abs(n) * 3600) / 60), marker = axis === 'lat' ? (n < 0 ? 's' : 'n') : (n < 0 ? 'w' : 'e');
  return `${Math.floor(minutes / 60)}${marker}${String(minutes % 60).padStart(2, '0')}`;
}
export function derivedMountSourceCoordinate(raw: Data, params: Data, axis: 'lat' | 'lon'): string {
  const long = axis === 'lat' ? 'latitude' : 'longitude';
  const effective = params[axis] ?? params[long];
  const explicit = [raw[axis], raw[long]].find(v => typeof v === 'string' && /^\d{1,3}[nsew]\d{1,2}:\d{1,2}(?:\.\d+)?$/i.test(v.trim()));
  if (explicit !== undefined) {
    if (Math.abs(derivedMountCoordinateDegrees(explicit, axis) - derivedMountCoordinateDegrees(effective, axis)) > 1e-8)
      throw Error('派生盘经纬度与命盘来源不一致');
    return direction(explicit, axis);
  }
  return matchingArchivedDecimalCoordinate(raw[axis], effective, axis) ?? direction(effective, axis);
}
export const isSiderealZodiac = (v: unknown) =>
  v === 1 || v === '1' || String(v).toLowerCase() === 'sidereal';

export function derivedMountMomentMs(value: unknown, ad?: unknown): number {
  const parts = /^(\S+)[ T](\S+)$/.exec(String(value ?? '').trim());
  return parts ? civilInputMomentWallMs(`${civilInputDateKey(parts[1], ad)} ${parts[2]}`) : NaN;
}
export function sameDerivedMountMoment(a: unknown, b: unknown, adA?: unknown, adB?: unknown): boolean {
  const first = derivedMountMomentMs(a, adA);
  const second = derivedMountMomentMs(b, adB);
  return Number.isFinite(first) && Number.isFinite(second) && first === second;
}
export function equalDerivedCoordinate(left: unknown, right: unknown, axis: 'lat' | 'lon'): boolean {
  try {
    return Math.abs(derivedMountCoordinateDegrees(left, axis) - derivedMountCoordinateDegrees(right, axis)) <= 1e-8;
  } catch {
    return false;
  }
}
function verifyEcho(actual: Data, request: Data, calendar = false) {
  if (!actual || !sameDerivedMountMoment(actual.birth, `${request.date} ${request.time}`, actual.ad, request.ad) || actual.zone !== request.zone ||
      !equalDerivedCoordinate(actual.lat, request.lat, 'lat') ||
      !equalDerivedCoordinate(actual.lon, request.lon, 'lon') ||
      actual.hsys == null || actual.hsys === '' || actual.zodiacal == null || actual.zodiacal === '' ||
      Number(actual.hsys) !== Number(request.hsys)) throw Error(calendar ? '农历来源与出生资料不一致' : '派生盘来源与出生资料不一致');
  if (isSiderealZodiac(actual.zodiacal) !== isSiderealZodiac(request.zodiacal) ||
      (isSiderealZodiac(request.zodiacal) && canonicalAyanamsa(actual.siderealAyanamsa) !== canonicalAyanamsa(request.siderealAyanamsa)))
    throw Error('派生盘黄道或岁差设置不一致');
}
export function derivedClassicalRequestOptions(raw: Data, invalidMessage = '派生盘设置无效'): Data {
  const globals = getClassicalChartGlobals();
  let stored: { day: unknown[]; night: unknown[] | null } | null = null;
  if (Number(raw.termsVariant ?? globals.termsVariant) === 4 && raw.customTermsDay == null) {
    try {
      const value = localStorage.getItem(PD_CUSTOM_TERMS_STORAGE);
      if (value) stored = parsePdCustomTerms(value);
    } catch { /* Invalid or inaccessible stored tables must not silently substitute a different system. */ }
  }
  const get = (key: string) => {
    const spec = (CLASSICAL_PARAM_SPEC as Data[]).find(row => row.key === key);
    const present = (v: unknown) => v !== undefined && v !== null && v !== '';
    if (present(raw[key])) return raw[key];
    if (typeof spec?.backendKey === 'string' && present(raw[spec.backendKey])) return raw[spec.backendKey];
    if (key === 'customTermsDay') return stored?.day;
    if (key === 'customTermsNight') return stored?.night;
    return (globals as Data)[key];
  };
  for (const spec of CLASSICAL_PARAM_SPEC as Data[]) {
    const v = get(String(spec.key || ''));
    if (v == null || v === '') continue;
    const normalized = spec.valueType === 'int' ? (v === true ? 1 : v === false ? 0 : Number(v)) : spec.valueType === 'float' ? Number(v) : String(v);
    if ((typeof normalized === 'number' && !Number.isFinite(normalized)) ||
        (Array.isArray(spec.options) && !spec.options.some((o: Data) => o.value === normalized)))
      throw Error(`${invalidMessage}：${String(spec.key || '')}`);
  }
  if (Number(get('termsVariant')) === 4) {
    if (!Array.isArray(get('customTermsDay'))) throw Error('派生盘缺少自定义界表');
    parsePdCustomTerms(JSON.stringify({ day: get('customTermsDay'), night: get('customTermsNight') ?? null }));
  }
  return classicalBackendOverrides(get);
}
const requestOptions = derivedClassicalRequestOptions;

/** Recalculate a genuine divisional chart and the reference-page snapshot. */
export async function computeDivisionalMount(source: Data, params: Data, key: 'hellenastro' | 'dwadasamsa', options: Options = {}): Promise<string> {
  if (!['hellenastro', 'dwadasamsa'].includes(key)) throw Error('未知分盘');
  if (options.signal?.aborted) throw Error('计算已取消');
  const srcParams = asRec(source.params);
  const srcSettings = asRec(source.settings);
  const raw: Data = { ...asRec(srcParams.options), ...srcParams, ...srcSettings, ...asRec(srcSettings[key]) };
  const settings: Data = { ...raw, ...params };
  const date = String(params.date || '').replace(/-/g, '/'), time = String(params.time || '');
  const zone = String(params.zone || ''), z = /^([+-])(\d{2}):(\d{2})$/.exec(zone);
  if (!sameDerivedMountMoment(`${date} ${time}`, `${date} ${time}`, settings.ad, settings.ad) || !z || Number(z[2]) > 14 || Number(z[3]) > 59 || (Number(z[2]) === 14 && Number(z[3]) !== 0)) throw Error('派生盘缺少有效出生时间或时区');
  const strong = Number(settings.strongRecption ?? 0);
  if (![0, 1].includes(strong)) throw Error('派生盘接纳设置无效');
  const zodiacal = settings.zodiacal ?? 0, hsys = settings.hsys ?? asRec(settings.options).hsys ?? 1;
  const ayanamsa = String(ayanamsaParamOf(settings) ?? '');
  if (![0, 1, '0', '1', 'Tropical', 'Sidereal'].includes(zodiacal as string | number) || !Number.isInteger(Number(hsys)) || Number(hsys) < 0 || Number(hsys) >= 25) throw Error('派生盘宫制或黄道设置无效');
  if ((zodiacal === 1 || zodiacal === '1' || zodiacal === 'Sidereal') && !ayanamsa) throw Error('派生盘缺少恒星黄道岁差制');
  const request: Data = { date, time, zone, lat: derivedMountSourceCoordinate(raw, params, 'lat'), lon: derivedMountSourceCoordinate(raw, params, 'lon'),
    ad: settings.ad ?? 1, gpsLat: settings.gpsLat ?? 0, gpsLon: settings.gpsLon ?? 0, hsys, zodiacal, siderealAyanamsa: ayanamsa,
    // The reference Java /chart13 and /chart12 add this field before computing the planetary hour.
    doubingSu28: settings.doubingSu28 ?? 0,
    tradition: settings.tradition ?? 0, strongRecption: strong, simpleAsp: settings.simpleAsp ?? 0,
    virtualPointReceiveAsp: settings.virtualPointReceiveAsp ?? 0, predictive: 0, name: source.name ?? settings.name ?? '', pos: settings.pos ?? '',
    after23NewDay: settings.after23NewDay ?? defaultAfter23NewDay(), lateZiHourUseNextDay: settings.lateZiHourUseNextDay ?? defaultLateZiHourUseNextDay(),
    ...requestOptions(settings), ...(settings.orbs ? { orbs: settings.orbs } : {}), ...(settings.orbScale ? { orbScale: settings.orbScale } : {}),
    ...(ayanamsa.toLowerCase() === 'user' ? customAyanamsaOf(settings.userAyanT0, settings.userAyanDeg) : {}) };
  const minute = { ...request, time: time.slice(0, 5) + ':00' };
  const calc = options.calculate || (calculateChartNative as unknown as (request: Data) => Promise<unknown>);
  const [resultRaw, natalRaw] = await Promise.all([
    options.invoke
      ? options.invoke('astro_predictive_native', { method: key === 'hellenastro' ? 'chart13' : 'chart12', params: request })
      : invokeAstroPredictiveNative<Data>('astro_predictive_native', { method: key === 'hellenastro' ? 'chart13' : 'chart12', params: request }),
    calc({ kind: 'astrology', name: '派生盘农历', params: minute, fullAstrology: true,
      chartDefaults: 'derived', preserveCoordinates: true }),
  ]);
  if (options.signal?.aborted) throw Error('计算已取消');
  const result = asRec(resultRaw), natal = asRec(natalRaw);
  const natalResult = asRec(natal.result), natalChart = asRec(natalResult.chart), natalParams = asRec(natalResult.params);
  const derived = asRec(result.chart), chart = asRec(derived.chart), positions = result.positions;
  verifyEcho(asRec(derived.params), request);
  verifyEcho(natalParams, minute, true);
  const nongli = asRec(natalChart.nongli);
  if (!nongli.birth || !Number.isFinite(derivedMountMomentMs(nongli.birth, natalParams.ad))) throw Error('派生盘缺少真实农历时间');
  const houses = chart.houses, objects = chart.objects;
  const firstCusp = Array.isArray(objects) ? asRec(objects.find((p: unknown) => asRec(p).id === 'Asc')).lon : undefined;
  if (!Array.isArray(houses) || houses.length !== 12 || new Set(houses.map((h: unknown) => asRec(h).id)).size !== 12 ||
      !finite(firstCusp) || houses.some((rawH: unknown) => {
        const h = asRec(rawH);
        const number = /^House([1-9]|1[0-2])$/.exec(String(h.id));
        const expected = number ? (Math.floor(firstCusp / 30) * 30 + (Number(number[1]) - 1) * 30) % 360 : NaN;
        return !number || !finite(h.lon) || Math.abs(h.lon - expected) > 1e-7 || h.hsysDerived !== 'wholeFromAsc';
      }) ||
      !Array.isArray(objects) || new Set(objects.map((o: unknown) => asRec(o).id)).size !== objects.length ||
      !Array.isArray(positions) || new Set(positions.map((p: unknown) => asRec(p).id)).size !== positions.length || !REQUIRED.every(id => {
        const o = objects.find((p: unknown) => asRec(p).id === id), p = positions.find((v: unknown) => asRec(v).id === id);
        const oRec = asRec(o), pRec = asRec(p);
        return o && p && finite(oRec.lon) && oRec.lon >= 0 && oRec.lon < 360 && oRec.sign === SIGNS[Math.floor(oRec.lon / 30)] &&
          finite(oRec.signlon) && oRec.signlon >= 0 && oRec.signlon < 30 && Math.abs(oRec.signlon - (oRec.lon % 30)) < 1e-7 &&
          finite(pRec.lon) && Math.abs(oRec.lon - pRec.lon) < 1e-7;
      }) || typeof chart.isDiurnal !== 'boolean' || !record(chart.antiscias) || !Array.isArray(chart.antiscias.antiscia) || !Array.isArray(chart.antiscias.cantiscia) ||
      !record(derived.aspects) || !['normalAsp', 'immediateAsp', 'signAsp'].every(k => record(asRec(derived.aspects)[k])) ||
      !record(derived.receptions) || !record(derived.mutuals) || !['normal', 'abnormal'].every(k => Array.isArray(asRec(derived.receptions)[k]) && Array.isArray(asRec(derived.mutuals)[k])) ||
      !record(derived.surround) || !['planets', 'attacks', 'houses'].every(k => record(asRec(derived.surround)[k])) || !Array.isArray(derived.surround.besiegement) ||
      !record(derived.guoStarSect) || !Array.isArray(derived.guoStarSect.houses) || !Array.isArray(derived.lots) || !record(derived.declParallel) ||
      !Array.isArray(derived.declParallel.parallel) || !record(derived.declParallel.contraParallel))
    throw Error('派生盘星体、宫位或计算数据不完整');
  const contra = asRec(derived.declParallel.contraParallel);
  if (Object.keys(contra).some(k => !ORDER.includes(k) || !Array.isArray(contra[k]))) throw Error('派生盘赤纬数据不完整');
  const assembled = { ...derived, chart: { ...chart, nongli },
    declParallel: { ...derived.declParallel, contraParallel: Object.fromEntries(ORDER.filter(k => k in contra).map(k => [k, contra[k]])) } };
  const fields = Object.fromEntries(Object.entries({ ...request, ...astroSnapshotCoordinates(raw, request) })
    .map(([k, value]) => [k, { value }]));
  const content = String(buildAstroSnapshotContent(assembled, fields) || '').trim();
  if (!content.includes('[起盘信息]') || !content.includes('[宫位宫头]') || !content.includes('[星与虚点]') || !content.includes('[行星]')) throw Error('派生盘快照缺少必要段落');
  return content;
}
