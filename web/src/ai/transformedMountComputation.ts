import { invokeAstroPredictiveNative } from '../direction/astroPredictiveNativeRpc';
import { readDraconicHouseMode } from '../direction/draconicHouseSettings';
import { PD_CUSTOM_TERMS_STORAGE, parsePdCustomTerms } from '../direction/pdOriginalCustomTerms';
import { civilInputDateKey, civilInputMomentWallMs } from '../platform/calendar/civilCalendar';
import { defaultAfter23NewDay, defaultLateZiHourUseNextDay } from '../platform/yizhangjing/dayBoundary.js';
import { classicalBackendOverrides, getClassicalChartGlobals } from '../renderers/astroClassical/classicalChartGlobals';
import { CLASSICAL_PARAM_SPEC } from '../renderers/astroClassical/classicalParamSpec';
import { ayanamsaParamOf, canonicalAyanamsa, customAyanamsaOf } from '../renderers/astroSettings/astroCustomAyanamsa';
import { derivedMountCoordinateDegrees, derivedMountSourceCoordinate, divisionalSettingsFingerprint } from './divisionalMountComputation';
import { buildAstroSnapshotContent } from './original/astro/astroAiSnapshot';
import { buildTransformedSnapshotLines } from './original/astro/derivedAstroSpecialty';
import { astroSnapshotCoordinates } from './original/astro/astroSnapshotPersist';

type Data = Record<string, any>;
type Options = { signal?: AbortSignal; invoke?: (endpoint: string, payload: any) => Promise<any> };
type Method = 'harmonic' | 'draconic';
const POINTS = ['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune','Pluto','Pars Fortuna','Asc','MC'];
const SIGNS = ['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
const ORDER = ['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune','Pluto','Chiron','North Node',
  'South Node','Syzygy','Pars Fortuna','Dark Moon','Purple Clouds','Pholus','Ceres','Pallas','Juno','Vesta','Intp_Apog','Intp_Perg','MC','IC','Asc','Desc'];
const record = (v: unknown): v is Data => !!v && typeof v === 'object' && !Array.isArray(v);
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const normalize = (n: number) => ((n % 360) + 360) % 360;
const diff = (a: number, b: number) => Math.abs(normalize(a - b + 180) - 180);
const sidereal = (v: unknown) => v === 1 || v === '1' || String(v).toLowerCase() === 'sidereal';

/** Global formatting, classical calculation and dragon-house settings used by these snapshots. */
export function transformedMountSettingsFingerprint(keys: string[]): unknown {
  if (!keys.some(key => key === 'harmonic' || key === 'draconic')) return null;
  return { common: divisionalSettingsFingerprint(['hellenastro']),
    ...(keys.includes('draconic') ? { draconicHouseMode: readDraconicHouseMode() } : {}) };
}

function moment(value: unknown, ad?: unknown): number {
  const parts = /^(\S+)[ T](\S+)$/.exec(String(value ?? '').trim());
  return parts ? civilInputMomentWallMs(`${civilInputDateKey(parts[1], ad)} ${parts[2]}`) : NaN;
}
function requestOptions(raw: Data): Data {
  const globals = getClassicalChartGlobals();
  let stored: { day: unknown[]; night: unknown[] | null } | null = null;
  if (Number(raw.termsVariant ?? globals.termsVariant) === 4 && raw.customTermsDay == null) {
    try {
      const value = localStorage.getItem(PD_CUSTOM_TERMS_STORAGE);
      if (value) stored = parsePdCustomTerms(value);
    } catch { /* Do not substitute a different table for an invalid saved table. */ }
  }
  const get = (key: string) => {
    const spec = (CLASSICAL_PARAM_SPEC as Data[]).find(row => row.key === key);
    const present = (v: unknown) => v !== undefined && v !== null && v !== '';
    if (present(raw[key])) return raw[key];
    if (spec?.backendKey && present(raw[spec.backendKey])) return raw[spec.backendKey];
    if (key === 'customTermsDay') return stored?.day;
    if (key === 'customTermsNight') return stored?.night;
    return globals[key];
  };
  for (const spec of CLASSICAL_PARAM_SPEC as Data[]) {
    const value = get(spec.key);
    if (value == null || value === '') continue;
    const normalized = spec.valueType === 'int' ? (value === true ? 1 : value === false ? 0 : Number(value)) :
      spec.valueType === 'float' ? Number(value) : String(value);
    if ((typeof normalized === 'number' && !Number.isFinite(normalized)) ||
        (Array.isArray(spec.options) && !spec.options.some((o: Data) => o.value === normalized))) throw Error(`派生盘口径无效：${spec.key}`);
  }
  if (Number(get('termsVariant')) === 4) {
    if (!Array.isArray(get('customTermsDay'))) throw Error('派生盘缺少自定义界表');
    parsePdCustomTerms(JSON.stringify({ day: get('customTermsDay'), night: get('customTermsNight') ?? null }));
  }
  return classicalBackendOverrides(get);
}
function checkEcho(actual: Data, request: Data) {
  const first = moment(actual?.birth, actual?.ad), second = moment(`${request.date} ${request.time}`, request.ad);
  if (!Number.isFinite(first) || first !== second || actual.zone !== request.zone ||
      Math.abs(derivedMountCoordinateDegrees(actual.lat, 'lat') - derivedMountCoordinateDegrees(request.lat, 'lat')) > 1e-8 ||
      Math.abs(derivedMountCoordinateDegrees(actual.lon, 'lon') - derivedMountCoordinateDegrees(request.lon, 'lon')) > 1e-8 ||
      actual.hsys == null || actual.hsys === '' || Number(actual.hsys) !== Number(request.hsys) ||
      actual.zodiacal == null || actual.zodiacal === '' || sidereal(actual.zodiacal) !== sidereal(request.zodiacal) ||
      (sidereal(request.zodiacal) && canonicalAyanamsa(actual.siderealAyanamsa) !== canonicalAyanamsa(request.siderealAyanamsa)))
    throw Error('派生盘与出生资料或黄道设置不一致');
  const wantedNode = request.westNodeType === true || request.westNodeType === 'true';
  const actualNode = actual.westNodeType === true || actual.westNodeType === 'true';
  if (wantedNode !== actualNode || Number(actual.termsVariant ?? 0) !== Number(request.termsVariant ?? 0)) throw Error('派生盘交点或界表口径不一致');
}
function positionValid(p: Data): boolean {
  return finite(p?.lon) && p.lon >= 0 && p.lon < 360 && finite(p.signlon) && p.signlon >= 0 && p.signlon < 30 &&
    p.sign === SIGNS[Math.floor(p.lon / 30)] && Math.abs(p.signlon - p.lon % 30) < 1e-7;
}
function checkResult(result: Data, request: Data, method: Method) {
  const derived = result?.chart, chart = derived?.chart;
  checkEcho(derived?.params, request);
  const objects = chart?.objects, positions = result?.positions, houses = chart?.houses;
  if (!Array.isArray(objects) || new Set(objects.map((o: Data) => o?.id)).size !== objects.length ||
      !Array.isArray(positions) || new Set(positions.map((p: Data) => p?.id)).size !== positions.length ||
      !Array.isArray(houses) || houses.length !== 12 || new Set(houses.map((h: Data) => h?.id)).size !== 12 ||
      typeof chart.isDiurnal !== 'boolean' || !record(chart.antiscias) || !Array.isArray(chart.antiscias.antiscia) || !Array.isArray(chart.antiscias.cantiscia) ||
      !record(derived.aspects) || !['normalAsp','immediateAsp','signAsp'].every(k => record(derived.aspects[k])) ||
      !record(derived.receptions) || !record(derived.mutuals) || !['normal','abnormal'].every(k => Array.isArray(derived.receptions[k]) && Array.isArray(derived.mutuals[k])) ||
      !Array.isArray(derived.lots) || !record(derived.declParallel) || !Array.isArray(derived.declParallel.parallel) || !record(derived.declParallel.contraParallel) ||
      !Array.isArray(result.conjunctions)) throw Error('派生盘缺少星体、宫位或计算数据');
  if (method === 'harmonic' && result.harmonic !== request.harmonic) throw Error('调波阶数与请求不一致');
  if (method === 'draconic' && (!finite(result.nodeLon) || result.nodeLon < 0 || result.nodeLon >= 360 ||
      derived.params.draconicHouses !== request.draconicHouses ||
      !finite(objects.find((o: Data) => o?.id === 'North Node')?.lon) || diff(objects.find((o: Data) => o?.id === 'North Node').lon, 0) > 1e-7))
    throw Error('龙盘缺少真实交点或宫位口径不一致');
  const hasTopocentricMoon = request.topocentricMoon === 1 || request.topocentricMoon === true || request.topocentricMoon === '1';
  if (!POINTS.every(id => {
    const p = positions.find((row: Data) => row?.id === id), o = objects.find((row: Data) => row?.id === id);
    if (!p || !o || !finite(p.natalLon) || p.natalLon < 0 || p.natalLon >= 360 || !positionValid(p) || !positionValid(o)) return false;
    const expected = method === 'harmonic' ? normalize(p.natalLon * request.harmonic) : normalize(p.natalLon - result.nodeLon);
    return diff(p.lon, expected) < 1e-7 && (id === 'Pars Fortuna' || (id === 'Moon' && hasTopocentricMoon) || diff(p.lon, o.lon) < 1e-7);
  })) throw Error('派生盘缺少完整星体或变换算法不一致');
  const asc = objects.find((o: Data) => o.id === 'Asc').lon;
  if (houses.some((h: Data) => {
    const m = /^House([1-9]|1[0-2])$/.exec(String(h?.id));
    if (!m || !finite(h.lon) || h.lon < 0 || h.lon >= 360) return true;
    if (method === 'draconic' && request.draconicHouses === 'shift') return h.hsysDerived === 'wholeFromAsc';
    return h.hsysDerived !== 'wholeFromAsc' || diff(h.lon, (Math.floor(asc / 30) * 30 + (Number(m[1]) - 1) * 30) % 360) > 1e-7;
  })) throw Error('派生盘十二宫与所选宫位口径不一致');
  if (result.conjunctions.some((c: Data) => !POINTS.includes(c?.a) || !POINTS.includes(c?.b) || c.a === c.b || !finite(c.orb) || c.orb < 0 || c.orb > 2))
    throw Error('派生盘同频表无效');
  const contra = derived.declParallel.contraParallel;
  if (Object.keys(contra).some(k => !ORDER.includes(k) || !Array.isArray(contra[k]))) throw Error('派生盘赤纬数据不完整');
  return { ...derived, declParallel: { ...derived.declParallel, contraParallel: Object.fromEntries(ORDER.filter(k => k in contra).map(k => [k, contra[k]])) } };
}
/** Calculate and verify a source-bound H-chart or draconic chart and its reference snapshot. */
export async function computeTransformedMount(source: Data, params: Data, method: Method, options: Options = {}): Promise<string> {
  if (method !== 'harmonic' && method !== 'draconic') throw Error('未知派生盘');
  if (options.signal?.aborted) throw Error('计算已取消');
  const scoped = record(source.settings?.[method]) ? source.settings[method] : {};
  const raw = { ...source.params?.options, ...source.params, ...source.settings, ...scoped };
  const settings = { ...raw, ...params };
  const date = String(params.date || '').replace(/-/g, '/'), time = String(params.time || ''), zone = String(params.zone || '');
  const z = /^([+-])(\d{2}):(\d{2})$/.exec(zone);
  if (!Number.isFinite(moment(`${date} ${time}`, settings.ad)) || !z || Number(z[2]) > 14 || Number(z[3]) > 59 || (Number(z[2]) === 14 && Number(z[3]) !== 0))
    throw Error('派生盘缺少有效出生时间或时区');
  const zodiacal = settings.zodiacal ?? 0, hsys = settings.hsys ?? 1, ayanamsa = String(ayanamsaParamOf(settings) ?? '');
  if (![0,1,'0','1','Tropical','Sidereal'].includes(zodiacal) || !Number.isInteger(Number(hsys)) || Number(hsys) < 0 || Number(hsys) >= 25 || (sidereal(zodiacal) && !ayanamsa))
    throw Error('派生盘宫制或黄道设置无效');
  const request: Data = { date, time, ad: settings.ad ?? 1, zone, lat: derivedMountSourceCoordinate(raw, params, 'lat'), lon: derivedMountSourceCoordinate(raw, params, 'lon'),
    hsys, zodiacal, siderealAyanamsa: ayanamsa, tradition: false, predictive: false, ...requestOptions(settings),
    ...(settings.orbs ? { orbs: settings.orbs } : {}), ...(settings.orbScale ? { orbScale: settings.orbScale } : {}),
    ...(ayanamsa.toLowerCase() === 'user' ? customAyanamsaOf(settings.userAyanT0, settings.userAyanDeg) : {}), orb: 2 };
  if (method === 'harmonic') {
    const value = record(settings.harmonic) ? scoped.harmonic : settings.harmonic;
    const h = value === undefined || value === null ? 9 :
      (typeof value === 'number' || (typeof value === 'string' && /^\d+$/.test(value.trim()))) ? Number(value) : NaN;
    if (!Number.isInteger(h) || h < 1 || h > 360) throw Error('调波阶数必须是 1 至 360 的整数');
    request.harmonic = h;
  } else {
    const mode = settings.draconicHouses ?? scoped.houseMode ?? readDraconicHouseMode();
    if (mode !== 'whole' && mode !== 'shift') throw Error('龙盘宫位口径无效');
    request.draconicHouses = mode;
  }
  const result = await (options.invoke || invokeAstroPredictiveNative)('astro_predictive_native', { method, params: request });
  if (options.signal?.aborted) throw Error('计算已取消');
  const derived = checkResult(result, request, method);
  const fields = Object.fromEntries(Object.entries({ ...request, ...astroSnapshotCoordinates(raw, request),
    after23NewDay: settings.after23NewDay ?? defaultAfter23NewDay(),
    lateZiHourUseNextDay: settings.lateZiHourUseNextDay ?? defaultLateZiHourUseNextDay() }).map(([key, value]) => [key, { value }]));
  const base = String(buildAstroSnapshotContent(derived, fields) || '').trim();
  if (!base.includes('[起盘信息]') || !base.includes('[宫位宫头]') || !base.includes('[星与虚点]') || !base.includes('[行星]')) throw Error('派生盘快照缺少必要段落');
  return `${base}\n\n${buildTransformedSnapshotLines(method, result, request).join('\n')}`;
}
