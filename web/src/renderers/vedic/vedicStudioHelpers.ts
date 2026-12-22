import {
  INDIA_SCHOOL_DEFAULTS,
  SIGN_NAMES,
  VARGA_LIST,
  VEDIC_DEFAULT_LOTS,
  VEDIC_DEFAULT_OBJECTS,
  normalizeIndiaAyanamsa,
  normalizeIndiaHouseSystem,
  normalizeIndiaSchool,
} from './vedicConstants';
import { parseIndiaVariantObject, type IndiaOverlayPoint } from './vedicChartDisplay';
import {
  asChartObject,
  asRecord,
  asString,
  extractVedicChartLots,
  extractVedicChartObjects,
  type VedicChartObject,
  type VedicChartPoint,
  type VedicFields,
  type VedicStudioChartProp,
} from './vedicTypes';

const VEDIC_PLANET_ANCHOR_MAP: Record<string, string> = {
  sun: 'Sun', 太阳: 'Sun',
  moon: 'Moon', 月亮: 'Moon',
  mars: 'Mars', 火星: 'Mars',
  mercury: 'Mercury', 水星: 'Mercury',
  jupiter: 'Jupiter', 木星: 'Jupiter',
  venus: 'Venus', 金星: 'Venus',
  saturn: 'Saturn', 土星: 'Saturn',
  rahu: 'North Node', 'north node': 'North Node', 罗睺: 'North Node', 北交点: 'North Node',
  ketu: 'South Node', 'south node': 'South Node', 计都: 'South Node', 南交点: 'South Node',
  asc: 'Asc', ascendant: 'Asc', 上升: 'Asc', 上升点: 'Asc',
};

export function resolveVedicAnchorPlanet(raw: string | undefined): string | null {
  const clean = String(raw ?? '').trim().toLowerCase();
  if (!clean) return null;
  if (VEDIC_PLANET_ANCHOR_MAP[clean]) return VEDIC_PLANET_ANCHOR_MAP[clean];
  for (const [alias, id] of Object.entries(VEDIC_PLANET_ANCHOR_MAP)) {
    if (alias.length >= 2 && clean.includes(alias)) return id;
  }
  return null;
}

export function settingsFields(params: VedicFields, zeriMode = false): VedicFields {
  const school = normalizeIndiaSchool(params.indiaSchool);
  return {
    ...params,
    date: params.date || (zeriMode ? '' : '2003-11-28'),
    time: params.time || (zeriMode ? '' : '16:30:25'),
    cityName: params.cityName || (zeriMode ? '' : '黄浦区'),
    longitude: params.longitude ?? params.lon ?? (zeriMode ? '' : 121.25),
    latitude: params.latitude ?? params.lat ?? (zeriMode ? '' : 20.65),
    chartnum: Number(params.chartnum ?? 1),
    indiaSchool: school,
    indiaAyanamsa: normalizeIndiaAyanamsa(params.indiaAyanamsa ?? params.siderealMode),
    hsys: normalizeIndiaHouseSystem(params.indiaHsys ?? params.hsys),
    indiaNodeType: params.indiaNodeType || 'mean',
    indiaLagnaRef: params.indiaLagnaRef || 'asc',
    indiaAspectParadigm: params.indiaAspectParadigm || INDIA_SCHOOL_DEFAULTS[school].aspect,
    indiaDirection: params.indiaDirection || 'anticlockwise',
    dashaVariants: parseIndiaVariantObject(params.dashaVariants),
    vargaVariant: parseIndiaVariantObject(params.vargaVariant),
    dashaSystem: params.dashaSystem || 'vimshottari',
    dashaSeed: params.dashaSeed || 'moon',
    dashaYearLength: params.dashaYearLength ?? 365.25,
  };
}

export const REQUEST_IDENTITY_FIELDS = [
  'date', 'time', 'zone', 'latitude', 'longitude', 'gender', 'chartnum', 'hsys', 'indiaHsys',
  'indiaAyanamsa', 'indiaNodeType', 'dashaSystem', 'dashaSeed', 'dashaYearLength',
  'indiaSchool', 'karakaScheme', 'yuddhaCriterion', 'panelBasis',
] as const;

export const PLAIN_VARGAS = [1, 9, 10].flatMap((fractal) => VARGA_LIST.filter((varga) => varga.fractal === fractal));
export const QUICK_VARGAS = [
  ...[1, 9, 10].flatMap((fractal) => VARGA_LIST.filter((varga) => varga.fractal === fractal)),
  ...VARGA_LIST.filter((varga) => ![1, 9, 10].includes(varga.fractal)),
];

export function matchesRequest(params: VedicFields, requested: VedicFields): boolean {
  const normalized = (key: string, raw: unknown) => {
    const value = String(raw);
    if (key === 'time' && /^\d{2}:\d{2}$/.test(value)) return `${value}:00`;
    if (key === 'gender') return ['0', 'female', 'Female', '女', '坤造'].includes(value) ? 'female' : 'male';
    return value;
  };
  return REQUEST_IDENTITY_FIELDS.every(
    (key) => params[key] == null || requested[key] == null || normalized(key, params[key]) === normalized(key, requested[key]),
  );
}

export function resolveVedicChartObj(result: unknown, chart: VedicStudioChartProp): VedicChartObject {
  const root = asRecord(result || chart?.result) ?? {};
  return asChartObject(root.india || root.vedic || root);
}

export function resolveEffectiveParams(chartObj: VedicChartObject, chart: VedicStudioChartProp): VedicFields {
  const chartParams = asRecord(chart?.params) ?? {};
  const chartOptions = asRecord(chartParams.options) ?? {};
  const objParams = asRecord(chartObj.params) ?? {};
  return {
    ...objParams,
    ...chartOptions,
    ...chartParams,
    chartnum: objParams.chartnum ?? chartParams.chartnum ?? chartOptions.chartnum ?? 1,
  };
}

export function buildVedicDisplayChart(chartObj: VedicChartObject): VedicChartObject {
  if (!chartObj.chart) return chartObj;
  const points = new Set<string>(VEDIC_DEFAULT_OBJECTS);
  if (points.has('Asc')) {
    points.add('Ascendant');
    points.add('ASC');
  }
  const lots = new Set<string>(VEDIC_DEFAULT_LOTS);
  const keep = (item: VedicChartPoint) =>
    Boolean(item.id) && (points.has(String(item.id)) || lots.has(String(item.id))) && Number.isFinite(Number(item.lon));
  return {
    ...chartObj,
    chart: {
      ...chartObj.chart,
      objects: extractVedicChartObjects(chartObj).filter(keep),
    },
    lots: extractVedicChartLots(chartObj).filter(keep),
  };
}

export function resolveVedicOverlayPoint(chartObj: VedicChartObject, overlayBB: boolean): IndiaOverlayPoint | undefined {
  const nadi = asRecord(asRecord(chartObj.jyotish)?.nadi);
  const point = asRecord(nadi?.bhriguBindu);
  const index = typeof point?.signIndex === 'number' ? point.signIndex : undefined;
  if (!overlayBB || index === undefined || !Number.isInteger(index) || index < 0 || index >= 12) return undefined;
  const degree = Number(point?.signlon);
  const position = point?.signlon != null && Number.isFinite(degree) ? ` ${degree.toFixed(1)}°` : '';
  return {
    signNumber: index + 1,
    label: 'BB',
    title: `Bhrigu Bindu ${asString(point?.signLabel) || SIGN_NAMES[index + 1]}${position}`,
  };
}
