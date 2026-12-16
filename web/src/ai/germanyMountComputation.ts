import { calculateChartNative } from '../platform/tauriBridge';
import { classicalBackendOverrides, getClassicalChartGlobals } from '../renderers/astroClassical/classicalChartGlobals';
import { CLASSICAL_PARAM_SPEC } from '../renderers/astroClassical/classicalParamSpec';
import { ayanamsaParamOf, canonicalAyanamsa, customAyanamsaOf } from '../renderers/astroSettings/astroCustomAyanamsa';
import { partnerFromChartParams } from '../platform/relative/relativeMobile';
import { compositeChart, SA_RATE } from '../platform/relative/uranianDial';
import { civilInputDateToSlash, civilInputMomentWallMs } from '../platform/calendar/civilCalendar';
import { graphicEphemerisPlanets, graphicEphemerisRange, isGraphicEphemerisBase, natalLines,
  readGraphicEphemerisDisplay, type GraphicEphemerisRange } from '../platform/germany/graphicEphemeris';
import { PD_CUSTOM_TERMS_STORAGE, parsePdCustomTerms } from '../direction/pdOriginalCustomTerms';
import { validatePcChart } from '../pc/contract';
import { buildGermanySnapshotText, graphicEphemerisText, uranianTransitContactText } from './original/astro/germanySnapshot';
import { astroSnapshotCoordinates, matchingArchivedDecimalCoordinate } from './original/astro/astroSnapshotPersist';
import { getStoredUranianDisplay, URANIAN_DIAL_BASES, URANIAN_DISPLAY_EVENT } from './original/astro/UranianDialStyle';
import { germanyMidpointRequestParams, schoolToBackendParams } from './original/astro/UranianSchools';
import { dateTimeParts } from './mountSourceValidation';
import { canonicalSourceValue, sourceSignature } from './sourceIdentity';

type Data = Record<string, unknown>;
type Calculate = (request: Data) => Promise<unknown>;
type Options = { calculate?: Calculate; signal?: AbortSignal; loadPartner?: (id: string) => Promise<unknown>; archiveOnly?: boolean };
const asRec = (value: unknown): Data => value && typeof value === 'object' && !Array.isArray(value) ? (value as Data) : {};

// Python's /germany/midpoint walks its original ordered point list. The Rust
// backend receives the same objects through a map, whose iteration order can
// change; restore the reference order before formatting the aspect table.
const TARGET_ORDER = [
  'Asc', 'Desc', 'MC', 'IC', 'Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn',
  'Uranus', 'Neptune', 'Pluto', 'Chiron', 'North Node', 'South Node', 'Syzygy', 'Pars Fortuna',
  'Dark Moon', 'Purple Clouds', 'Pholus', 'Ceres', 'Pallas', 'Juno', 'Vesta', 'Intp_Apog', 'Intp_Perg',
  'MoonSun', 'SaturnMars', 'JupiterVenus', 'Cupido', 'Hades', 'Zeus', 'Kronos', 'Apollon', 'Admetos', 'Vulcanus', 'Poseidon',
];

function coordinateSeconds(value: unknown, axis: 'lat' | 'lon'): number {
  const text = String(value ?? '').trim().toLowerCase();
  const match = /^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/.exec(text);
  const limit = axis === 'lat' ? 90 : 180;
  let degrees: number;
  if (match) {
    const [, whole, marker, minutes, seconds] = match;
    if (!(axis === 'lat' ? /[ns]/ : /[ew]/).test(marker) || Number(minutes) >= 60 || Number(seconds || 0) >= 60)
      throw Error('量化盘经纬度无效');
    degrees = (Number(whole) + Number(minutes) / 60 + Number(seconds || 0) / 3600) * (/[sw]/.test(marker) ? -1 : 1);
  } else {
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) throw Error('量化盘经纬度无效');
    degrees = Number(text);
  }
  if (!Number.isFinite(degrees) || Math.abs(degrees) > limit) throw Error('量化盘经纬度无效');
  return degrees * 3600;
}

function direction(value: unknown, axis: 'lat' | 'lon'): string {
  const seconds = coordinateSeconds(value, axis);
  const explicit = /^(\d{1,3})([nsew])(\d{1,2}):(\d{1,2})(\.\d+)?$/i.exec(String(value ?? '').trim());
  if (explicit) return `${Number(explicit[1])}${explicit[2].toLowerCase()}${explicit[3].padStart(2, '0')}:${explicit[4].padStart(2, '0')}${explicit[5] || ''}`;
  // Reference splitDegree rounds seconds before dropping them from the
  // compass string; rounding the minutes directly moves most locations.
  const whole = Math.floor(Math.round(Math.abs(seconds)) / 60);
  const marker = axis === 'lat' ? (seconds < 0 ? 's' : 'n') : (seconds < 0 ? 'w' : 'e');
  return `${Math.floor(whole / 60)}${marker}${String(whole % 60).padStart(2, '0')}`;
}

function sourceCoordinate(configured: Data, params: Data, axis: 'lat' | 'lon'): string {
  const longKey = axis === 'lat' ? 'latitude' : 'longitude';
  const requested = params[axis] ?? params[longKey];
  const explicit = [configured[axis], configured[longKey]].find(value =>
    typeof value === 'string' && /^\d{1,3}[nsew]\d{1,2}:\d{1,2}(?:\.\d+)?$/i.test(value.trim()));
  if (explicit !== undefined) {
    if (Math.abs(coordinateSeconds(explicit, axis) - coordinateSeconds(requested, axis)) > 1e-4)
      throw Error('量化盘经纬度与命盘来源不一致');
    return direction(explicit, axis);
  }
  return matchingArchivedDecimalCoordinate(configured[axis], requested, axis) ?? direction(requested, axis);
}

function displayFor(configured: Data): Data {
  const display: Data = { ...getStoredUranianDisplay() };
  if (['classic', 'pure', 'uranian', 'cosmo'].includes(String(configured.school || ''))) display.school = configured.school;
  for (const key of ['orb', 'orbPersonal']) {
    const value = configured[key];
    if (value !== undefined && value !== null && value !== '' && Number.isFinite(Number(value))) display[key] = Number(value);
  }
  for (const key of ['strictFactors', 'showDeclination', 'showHouseFrames', 'showEastPoint', 'showDiffList']) {
    const value = configured[key];
    if (value !== undefined && value !== null && value !== '') display[key] = value === 1 || value === '1' || value === true;
  }
  if (['lon', 'ra', 'decl'].includes(String(configured.mpCoord || ''))) display.mpCoord = configured.mpCoord;
  const age = configured.diffTargetAge;
  if (age != null && String(age).trim() && Number(age) >= 0 && Number(age) <= 120) display.diffTargetAge = Number(age);
  if (typeof configured.saKey === 'string' && Object.hasOwn(SA_RATE, configured.saKey)) display.saKey = configured.saKey;
  const base = Number(configured.dialBase);
  if (URANIAN_DIAL_BASES.includes(base)) display.dialBase = base;
  if (typeof configured.transitAt === 'string') display.transitAt = configured.transitAt.trim();
  return display;
}

type GermanyMountTimeOptions = {
  transitAt?: string;
  ephemStart?: string;
  ephemEnd?: string;
  showDiffList?: string;
  diffTargetAge?: string;
  saKey?: string;
  dialBase?: string;
};

const EMPTY_TIME_OPTIONS: Readonly<GermanyMountTimeOptions> = Object.freeze({});
const mountTimeOptions = new Map<string, GermanyMountTimeOptions>();

export function readGermanyMountTimeOptions(source: Data): Readonly<GermanyMountTimeOptions> {
  return mountTimeOptions.get(JSON.stringify([source.id, sourceSignature(source)])) ?? EMPTY_TIME_OPTIONS;
}

export function setGermanyMountTimeOptions(source: Data, patch: GermanyMountTimeOptions): void {
  const previous = readGermanyMountTimeOptions(source);
  if (Object.entries(patch).every(([key, value]) => previous[key as keyof GermanyMountTimeOptions] === value)) return;
  mountTimeOptions.set(JSON.stringify([source.id, sourceSignature(source)]), { ...previous, ...patch });
  window.dispatchEvent(new Event(URANIAN_DISPLAY_EVENT));
}

export function subscribeGermanyMountTimeOptions(listener: () => void): () => void {
  window.addEventListener(URANIAN_DISPLAY_EVENT, listener);
  return () => window.removeEventListener(URANIAN_DISPLAY_EVENT, listener);
}

export function configuredGermanyMountTimeOptions(source: Data, transient: Readonly<GermanyMountTimeOptions>): GermanyMountTimeOptions {
  const config: Data = { ...configuredFor(source, false), ...transient };
  const showDiffList = [true, 1, '1'].includes(config.showDiffList as string | number | boolean)
    ? '1' : [false, 0, '0'].includes(config.showDiffList as string | number | boolean) ? '0' : '';
  return { transitAt: typeof config.transitAt === 'string' ? config.transitAt : '',
    ephemStart: typeof config.ephemStart === 'string' ? config.ephemStart : '',
    ephemEnd: typeof config.ephemEnd === 'string' ? config.ephemEnd : '',
    showDiffList, diffTargetAge: String(config.diffTargetAge ?? ''), saKey: String(config.saKey ?? ''),
    dialBase: String(config.dialBase ?? '') };
}

function configuredFor(source: Data, includeTransient = true): Data {
  const params = asRec(source.params);
  const settings = asRec(source.settings);
  return { ...asRec(params.options), ...params, ...settings, ...asRec(settings.germany),
    ...(includeTransient ? readGermanyMountTimeOptions(source) : null) };
}

// The reference seeds fields from the global classical settings before the
// per-chart fields are restored. Saved chart values, including backend aliases,
// must win over those seeds even when a saved value equals a default.
function classicalOverrides(configured: Data): Data {
  const globals = getClassicalChartGlobals() as Data;
  const aliases: Record<string, string> = Object.fromEntries(
    (CLASSICAL_PARAM_SPEC as Data[]).filter((spec) => spec.backendKey).map((spec) => [String(spec.key), String(spec.backendKey)]),
  );
  let stored: { day: unknown[]; night: unknown[] | null } | null = null;
  if (Number(configured.termsVariant ?? globals.termsVariant) === 4 && !Array.isArray(configured.customTermsDay)) {
    try {
      const raw = localStorage.getItem(PD_CUSTOM_TERMS_STORAGE);
      if (raw) stored = parsePdCustomTerms(raw);
    } catch { /* The reference falls back to the standard table if no valid custom table exists. */ }
  }
  return classicalBackendOverrides((key: string) => configured[key] ?? configured[aliases[key] ?? ''] ??
    (key === 'customTermsDay' ? stored?.day : key === 'customTermsNight' ? stored?.night : undefined) ?? globals[key]);
}

const SNAPSHOT_DISPLAY_KEYS = ['school', 'orb', 'orbPersonal', 'strictFactors', 'showDeclination', 'showHouseFrames',
  'showEastPoint', 'showVertex', 'mpCoord', 'crossPointer', 'showAntiscia', 'showMidpointList', 'showPlanetPicture',
  'showSumPoints', 'showArcOpenings', 'showComposite', 'showDavison', 'synastryPeople', 'extendedAxes', 'showTnp',
  'showDiffList', 'diffTargetAge', 'saKey', 'dialBase', 'transitAt', 'rectifyEvents', 'formula', 'focusFactor'];

function germanyGraphicEphemerisSettings(config: Data, display: Data) {
  const range = graphicEphemerisRange(config.ephemStart, config.ephemEnd);
  if (!range) return null;
  const page = readGraphicEphemerisDisplay();
  const mountBase = Number(display.dialBase);
  const base = isGraphicEphemerisBase(mountBase) ? mountBase : isGraphicEphemerisBase(page.base) ? page.base : 90;
  return { range, base, includeMoon: Boolean(page.includeMoon) };
}

/** Effective request and text settings; changing an unrelated panel is not a new calculation. */
export function germanySettingsFingerprint(source: Data | null, keys?: string[]): string | null {
  if (!source || (keys && !keys.includes('germany'))) return null;
  const configured = configuredFor(source), display = displayFor(configured);
  const graphicEphemeris = germanyGraphicEphemerisSettings(configured, display);
  return canonicalSourceValue({ display: Object.fromEntries(SNAPSHOT_DISPLAY_KEYS.map(key => [key, display[key]])),
    classical: classicalOverrides(configured), ...(graphicEphemeris ? { graphicEphemeris } : {}) });
}

/** These modes depend on a separate mutable archive record and must not use a source-only cache. */
export function germanyUsesExternalPartner(source: Data | null): boolean {
  if (!source) return false;
  const display = displayFor(configuredFor(source));
  return Boolean(display.showComposite || display.showDavison);
}

function orderedAspects(aspects: Data): Data {
  return Object.fromEntries(Object.entries(aspects).sort(([a], [b]) => {
    const ai = TARGET_ORDER.indexOf(a), bi = TARGET_ORDER.indexOf(b);
    return (ai < 0 ? TARGET_ORDER.length : ai) - (bi < 0 ? TARGET_ORDER.length : bi);
  }));
}

const DIAL_BODY_IDS = new Set(['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn',
  'Uranus', 'Neptune', 'Pluto', 'North Node', 'South Node', 'Asc', 'MC']);
function chartToPoints(chart: Data, midpoint: Data): Data[] {
  const inner = asRec(chart.chart || chart), seen = new Set<string>(), points: Data[] = [];
  const objs = Array.isArray(inner.objects) ? inner.objects : [];
  const angles = Array.isArray(inner.angles) ? inner.angles : [];
  for (const rawPoint of [...objs, ...angles]) {
    const point = asRec(rawPoint);
    const id = String(point.id || '');
    if (DIAL_BODY_IDS.has(id) && Number.isFinite(Number(point.lon)) && !seen.has(id)) {
      points.push({ id, lon: Number(point.lon) }); seen.add(id);
    }
  }
  const tnp = Array.isArray(midpoint.tnp) ? midpoint.tnp : [];
  for (const rawPoint of tnp) {
    const point = asRec(rawPoint);
    points.push({ id: point.id, lon: point.lon });
  }
  return points;
}

async function germanyTransitSection(
  calculate: Calculate, natal: Data[], params: Data, display: Data,
): Promise<string> {
  const at = typeof display.transitAt === 'string' ? display.transitAt : '';
  if (!Number.isFinite(civilInputMomentWallMs(at))) return '';
  const [datePart, timePart = '12:00'] = at.split(/[ T]/);
  const date = datePart!.replace(/(?!^)-/g, '/');
  const time = [...timePart.split(':'), '00'].slice(0, 3).map(part => part.padStart(2, '0')).join(':');
  const transit = { ...params, date, time };
  const [chartResponse, midpointResponse] = await Promise.all([
    calculate({ kind: 'astrology', name: '量化盘行运', params: transit, fullAstrology: true,
      chartDefaults: 'derived', preserveCoordinates: true }),
    calculate({ kind: 'germany', name: '量化盘行运中点', params: { ...transit, ...schoolToBackendParams(String(display.school || '')) },
      fullGermany: true, preserveCoordinates: true }),
  ]);
  const chart = asRec(asRec(chartResponse).result), midpoint = asRec(asRec(midpointResponse).result);
  const chartParams = asRec(chart.params), innerChart = asRec(chart.chart);
  const expected = dateTimeParts(`${date} ${time}`), actual = dateTimeParts(chartParams.birth);
  if (!expected || !actual || expected.some((part, index) => part !== actual[index]) ||
      chartParams.zone !== params.zone || !Array.isArray(innerChart.objects) || !Array.isArray(midpoint.tnp)) return '';
  const points = chartToPoints(chart, midpoint);
  return points.length ? uranianTransitContactText(natal, points, {
    base: Number(display.dialBase) || 90, orb: Number(display.orb) || 1, at,
  }) : '';
}

async function germanyGraphicEphemerisSection(
  chart: Data, params: Data, settings: { range: GraphicEphemerisRange; base: number; includeMoon: boolean },
): Promise<string> {
  const { range, base, includeMoon } = settings;
  const { fetchGraphicEphemerisDailyPositions } = await import('../platform/germany/graphicEphemerisRequest');
  const { date, time, zone, lat, lon, gpsLat, gpsLon, hsys, zodiacal, siderealAyanamsa } = params;
  const planets = graphicEphemerisPlanets(includeMoon);
  const daily = await fetchGraphicEphemerisDailyPositions({ date, time, zone, lat, lon, gpsLat, gpsLon, hsys,
    zodiacal, siderealAyanamsa, startDate: civilInputDateToSlash(range.start), endDate: civilInputDateToSlash(range.end),
    startTime: '00:00:00', endTime: '00:00:00', planets, includeTransits: false } as Parameters<typeof fetchGraphicEphemerisDailyPositions>[0]);
  return daily.length ? graphicEphemerisText(daily, planets, natalLines(chart), base, range) : '';
}

async function resolvePartner(display: Data, options: Options): Promise<Data> {
  const selected = Array.isArray(display.synastryPeople) ? display.synastryPeople[0] : '';
  // The reference headless builder can resolve a library record only. "cur"
  // refers to another live screen whose fields are absent in this context.
  if (typeof selected !== 'string' || !selected.startsWith('lib:') || !selected.slice(4))
    throw Error('量化盘组合盘或戴维森盘需要可解析的命盘库叠盘对象');
  const load = options.loadPartner || (await import('../archive/repository')).archiveRepository.getLocal;
  const record = asRec(await load(selected.slice(4)));
  if (options.signal?.aborted) throw Error('计算已取消');
  if (!Object.keys(record).length || record.recordType !== 'chart' || !record.chart) throw Error('量化盘叠盘对象不在命盘库中');
  let chart = asRec(record.chart);
  if (chart.calculationFormat === 'pc-v1') {
    validatePcChart(chart as Parameters<typeof validatePcChart>[0]);
    const primaryInput = asRec(asRec(asRec(chart.result).primary).input);
    chart = { ...chart, params: { ...primaryInput, ...asRec(chart.params) } };
  }
  const chartParams = asRec(chart.params);
  const configured: Data = { ...asRec(chartParams.options), ...chartParams };
  const birth = partnerFromChartParams(configured);
  if (!birth) throw Error('量化盘叠盘对象出生资料不完整');
  const ayanamsa = String(ayanamsaParamOf(configured) ?? '');
  return { date: birth.date.replace(/(?!^)-/g, '/'), time: birth.time, zone: birth.zone,
    lat: matchingArchivedDecimalCoordinate(configured.lat, birth.latitude, 'lat') ?? direction(configured.lat ?? configured.latitude, 'lat'),
    lon: matchingArchivedDecimalCoordinate(configured.lon, birth.longitude, 'lon') ?? direction(configured.lon ?? configured.longitude, 'lon'),
    gpsLat: configured.gpsLat ?? 0, gpsLon: configured.gpsLon ?? 0, hsys: configured.hsys ?? 1,
    zodiacal: configured.zodiacal ?? 0, siderealAyanamsa: ayanamsa,
    tradition: false, predictive: 0, name: record.name || chart.name || '', pos: configured.pos || '',
    ...classicalOverrides(configured),
    ...(ayanamsa.toLowerCase() === 'user'
      ? customAyanamsaOf(configured.userAyanT0, configured.userAyanDeg) : {}),
  };
}

/** The reference regenChart fetches the complete natal chart and midpoint result separately. */
export async function computeGermanyMount(source: Data, params: Data, options: Options = {}): Promise<string> {
  if (options.signal?.aborted) throw Error('计算已取消');
  const configured = configuredFor(source, !options.archiveOnly);
  const display = displayFor(configured);
  const graphicEphemeris = germanyGraphicEphemerisSettings(configured, display);
  // The task selected a single archive. Dialog preferences may refer to another person or their events.
  const disp = options.archiveOnly
    ? { ...display, showComposite: false, showDavison: false, synastryPeople: [], rectifyEvents: [] }
    : display;
  const partner = disp.showComposite || disp.showDavison ? await resolvePartner(disp, options) : null;
  const lat = sourceCoordinate(configured, params, 'lat');
  const lon = sourceCoordinate(configured, params, 'lon');
  const date = String(params.date || '').replace(/(?!^)-/g, '/');
  const time = String(params.time || '');
  const zone = String(params.zone || '');
  if (!dateTimeParts(`${date} ${time}`) || !zone) throw Error('量化盘缺少有效出生时间或时区');
  const hsys = configured.hsys ?? 1;
  const zodiacal = configured.zodiacal ?? 0;
  const ayanamsa = String(ayanamsaParamOf(configured) ?? '');
  const nativeParams: Data = {
    date, time, zone, lat, lon,
    gpsLat: configured.gpsLat ?? 0, gpsLon: configured.gpsLon ?? 0,
    hsys, zodiacal, siderealAyanamsa: ayanamsa,
    tradition: configured.tradition ?? 0, strongRecption: configured.strongRecption ?? 0,
    simpleAsp: configured.simpleAsp ?? 0, virtualPointReceiveAsp: configured.virtualPointReceiveAsp ?? 0,
    predictive: 0, name: source.name ?? configured.name ?? '', pos: configured.pos ?? '',
    ...classicalOverrides(configured),
    ...(ayanamsa.toLowerCase() === 'user' ? customAyanamsaOf(configured.userAyanT0, configured.userAyanDeg) : {}),
  };
  const midpointParams = { ...nativeParams, ...germanyMidpointRequestParams(disp, disp.showDavison ? partner : null) };
  const calculate: Calculate = options.calculate || (calculateChartNative as unknown as Calculate);
  const [natalResponse, midpointResponse] = await Promise.all([
    calculate({ kind: 'astrology', name: '量化盘本命', params: nativeParams, fullAstrology: true,
      chartDefaults: 'derived', preserveCoordinates: true }),
    calculate({ kind: 'germany', name: '量化盘', params: midpointParams, fullGermany: true, preserveCoordinates: true }),
  ]);
  if (options.signal?.aborted) throw Error('计算已取消');
  const chart = asRec(asRec(natalResponse).result);
  const actual = asRec(chart.params), innerChart = asRec(chart.chart);
  const expectedTime = dateTimeParts(`${date} ${time}`), returnedTime = dateTimeParts(actual.birth);
  if (!expectedTime || !returnedTime || expectedTime.some((part, i) => part !== returnedTime[i]) || actual.zone !== zone)
    throw Error('量化盘本命时间或时区不一致');
  if (Math.abs(coordinateSeconds(actual.lat, 'lat') - coordinateSeconds(lat, 'lat')) > 1e-4 ||
      Math.abs(coordinateSeconds(actual.lon, 'lon') - coordinateSeconds(lon, 'lon')) > 1e-4) throw Error('量化盘本命经纬度不一致');
  const sidereal = (value: unknown) => value === 1 || value === '1' || String(value).toLowerCase() === 'sidereal';
  if (Number(actual.hsys) !== Number(hsys) || sidereal(actual.zodiacal) !== sidereal(zodiacal) ||
      (sidereal(zodiacal) && ayanamsa && canonicalAyanamsa(actual.siderealAyanamsa) !== canonicalAyanamsa(ayanamsa)))
    throw Error('量化盘本命计算设置不一致');
  if (!Array.isArray(innerChart.houses) || innerChart.houses.length !== 12 || !Array.isArray(innerChart.objects) ||
      !['Sun', 'Moon', 'Asc'].every(id => (innerChart.objects as unknown[]).some((row: unknown) => {
        const r = asRec(row);
        return r.id === id && Number.isFinite(Number(r.lon));
      })))
    throw Error('量化盘本命宫位或主要星体不完整');
  const result = asRec(asRec(midpointResponse).result);
  if (!Array.isArray(result.midpoints) || !result.midpoints.length || !result.aspects || typeof result.aspects !== 'object' ||
      !Array.isArray(result.tnp) || (disp.school === 'cosmo' ? result.tnp.length !== 0 : result.tnp.length !== 8))
    throw Error('量化盘中点、相位或虚星数据不完整');
  if (midpointParams.frames && !asRec(result.houseFrames).frames) throw Error('量化盘缺少所选六宫框');
  if (midpointParams.declination && !result.declination) throw Error('量化盘缺少所选赤纬接触');
  if (['ra', 'decl'].includes(String(disp.mpCoord || '')) && asRec(result.coordMidpoints).coord !== disp.mpCoord)
    throw Error('量化盘缺少所选中点坐标');
  if (disp.showDavison && (!Array.isArray(asRec(result.davison).points) || !asRec(result.davison).points || !(asRec(result.davison).points as unknown[]).length))
    throw Error('量化盘缺少所选戴维森盘');
  let extras = null;
  if (disp.showComposite && partner) {
    const [partnerChartResponse, partnerMidpointResponse] = await Promise.all([
      calculate({ kind: 'astrology', name: '量化盘叠盘人', params: partner, fullAstrology: true,
        chartDefaults: 'derived', preserveCoordinates: true }),
      calculate({ kind: 'germany', name: '量化盘叠盘人中点', params: { ...partner, ...schoolToBackendParams(String(disp.school || '')) },
        fullGermany: true, preserveCoordinates: true }),
    ]);
    if (options.signal?.aborted) throw Error('计算已取消');
    const partnerChart = asRec(asRec(partnerChartResponse).result), partnerMidpoint = asRec(asRec(partnerMidpointResponse).result);
    const partnerParams = asRec(partnerChart.params), partnerInner = asRec(partnerChart.chart);
    const expected = dateTimeParts(`${partner.date} ${partner.time}`), partnerActual = dateTimeParts(partnerParams.birth);
    if (!expected || !partnerActual || expected.some((part, i) => part !== partnerActual[i]) || partnerParams.zone !== partner.zone ||
        Math.abs(coordinateSeconds(partnerParams.lat, 'lat') - coordinateSeconds(partner.lat, 'lat')) > 1e-4 ||
        Math.abs(coordinateSeconds(partnerParams.lon, 'lon') - coordinateSeconds(partner.lon, 'lon')) > 1e-4 ||
        !Array.isArray(partnerInner.objects) || !Array.isArray(partnerMidpoint.tnp) ||
        (disp.school === 'cosmo' ? partnerMidpoint.tnp.length !== 0 : partnerMidpoint.tnp.length !== 8))
      throw Error('量化盘叠盘对象的真实星位不完整或来源不匹配');
    const points = compositeChart(chartToPoints(chart, result), chartToPoints(partnerChart, partnerMidpoint));
    if (!points.length) throw Error('量化盘组合盘缺少可计算的共同因子');
    extras = { compositePts: points, partnerLabel: partner.name || '叠盘对象' };
  }
  const displayParams = { ...nativeParams, ...astroSnapshotCoordinates(configured, nativeParams) };
  const fields: Data = Object.fromEntries(Object.entries(displayParams).map(([key, value]) => [key, { value }]));
  fields.date = { value: { format: (fmt: string) => fmt === 'YYYY/MM/DD' ? date : date.replace(/\//g, '-') } };
  fields.time = { value: { format: () => time } };
  const text = String(buildGermanySnapshotText(displayParams, chart, { ...result, aspects: orderedAspects(asRec(result.aspects)) }, fields, extras, disp) || '').trim();
  if (!text.includes('[宫位宫头]') || !text.includes('[行星]') || !text.includes('[中点]') || !text.includes('[中点相位]'))
    throw Error('量化盘快照缺少必要段落');
  if (!disp.transitAt && !graphicEphemeris) return text;
  const [transit, ephemeris] = await Promise.all([
    disp.transitAt ? germanyTransitSection(calculate, chartToPoints(chart, result), nativeParams, disp).catch(() => '') : '',
    graphicEphemeris ? germanyGraphicEphemerisSection(chart, nativeParams, graphicEphemeris).catch(() => '') : '',
  ]);
  if (options.signal?.aborted) throw Error('计算已取消');
  return [text, transit, ephemeris].filter(Boolean).join('\n\n');
}
