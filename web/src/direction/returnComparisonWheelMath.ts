import { ZODIAC_SIGNS } from '../renderers/astro/astroConstants';
import { asRecord, type DirectionParamsLike } from './directionTypes';
// @ts-expect-error source JS module
import { AstroMsg } from '../renderers/astroClassical/astroText';
// @ts-expect-error source JS module
import { LOTS, HouseSys, zodiacalDisplayText } from '../renderers/astroClassical/astroConst';

export const PLANETS: Record<string, string> = {
  Sun: '☉', Moon: '☽', Mercury: '☿', Venus: '♀', Mars: '♂',
  Jupiter: '♃', Saturn: '♄', Uranus: '♅', Neptune: '♆', Pluto: '♇',
  'North Node': '☊', 'South Node': '☋', Chiron: '⚷',
  Asc: 'AC', MC: 'MC', Desc: 'DC', IC: 'IC', 'Pars Fortuna': '⊗',
};

export const SIGNS = ZODIAC_SIGNS.map((sign) => sign.sym);
export const ZODIAC_SIGN_NAMES = ZODIAC_SIGNS.map((sign) => sign.zh);
export const SIGN_ELEMENT_COLORS = ZODIAC_SIGNS.map((sign) => sign.color);

export const DERIVED_SYMBOLS: Record<string, string> = {
  Syzygy: 'SY', 'Dark Moon': 'DM', 'Purple Clouds': '紫', Pholus: 'PH',
  Ceres: 'CE', Pallas: 'PA', Juno: 'JU', Vesta: 'VE',
  Intp_Apog: 'Ap', Intp_Perg: 'Pe', MoonSun: 'M/S',
  SaturnMars: 'S/M', JupiterVenus: 'J/V',
};

export type ComparisonPoint = {
  id: string;
  lon: number;
  house?: string;
  sign?: string;
  signlon?: number;
  lonspeed?: number;
  stationState?: string;
};

export type ComparisonHouse = {
  id: string;
  lon: number;
  sign?: string;
  signlon?: number;
  size?: number;
};

export type ComparisonAspectEntry = {
  id?: string;
  asp?: number | string;
  [key: string]: unknown;
};

export type ComparisonAspectMap = Record<
  string,
  {
    Exact?: ComparisonAspectEntry[];
    Separative?: ComparisonAspectEntry[];
    Applicative?: ComparisonAspectEntry[];
  }
>;

export type ComparisonChartData = {
  objects?: ComparisonPoint[];
  houses?: ComparisonHouse[];
  isDiurnal?: boolean;
};

export type ReturnComparisonChart = {
  result?: {
    chart?: ComparisonChartData;
    aspects?: { normalAsp?: ComparisonAspectMap };
    lots?: ComparisonPoint[];
  };
  chart?: ComparisonChartData;
  aspects?: { normalAsp?: ComparisonAspectMap };
  lots?: ComparisonPoint[];
};

export type ReferenceChartInfo = {
  params: DirectionParamsLike;
  date: string;
  position?: { lat?: number; lon?: number };
};

export const wrapDeg = (a: number): number => ((a % 360) + 360) % 360;

export function infoCoordinate(raw: unknown, isLatitude: boolean): string | null {
  if (typeof raw === 'string' && /^\d{1,3}[nsew]\d{1,2}(?::\d{1,2}(?:\.\d+)?)?$/i.test(raw.trim())) {
    return raw.trim().toLowerCase();
  }
  if (raw === null || raw === undefined || String(raw).trim() === '') return null;
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  const seconds = Math.round(Math.abs(n) * 3600);
  const degrees = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const dir = n < 0 ? (isLatitude ? 's' : 'w') : isLatitude ? 'n' : 'e';
  return `${degrees}${dir}${String(minutes).padStart(2, '0')}`;
}

export function referenceChartInfo(
  info: ReferenceChartInfo,
  isDiurnal: boolean | undefined,
  returnInside: boolean,
) {
  const p = asRecord(info.params);
  const birth: string[] = [];
  const target: string[] = [];
  if (p.name) birth.push(String(p.name));
  if (p.pos || p.cityName) birth.push(String(p.pos || p.cityName));
  const lon = infoCoordinate(p.lon ?? p.longitude, false);
  const lat = infoCoordinate(p.lat ?? p.latitude, true);
  if (lon !== null && lat !== null) birth.push(`经度：${lon}， 纬度：${lat}`);
  const birthDate = p.birth || [p.date ? String(p.date).replaceAll('/', '-') : null, p.time].filter(Boolean).join(' ');
  if (birthDate) birth.push(String(birthDate));
  if (p.zone) {
    birth.push(`时区：${p.zone} ${typeof isDiurnal === 'boolean' ? (isDiurnal ? '，日生盘' : '，夜生盘') : ''}`.trimEnd());
  }
  const zodiac =
    p.zodiacal === undefined || p.zodiacal === null || p.zodiacal === ''
      ? ''
      : zodiacalDisplayText(p.zodiacal, p.siderealAyanamsa);
  const hsys =
    p.hsys === undefined || p.hsys === null || p.hsys === ''
      ? ''
      : HouseSys[String(p.hsys)] || String(p.hsys);
  const mode = [zodiac, hsys].filter(Boolean).join('，');
  if (mode) birth.push(mode);
  if (returnInside) birth.push('外盘');
  const targetLat = infoCoordinate(info.position?.lat, true);
  const targetLon = infoCoordinate(info.position?.lon, false);
  if (targetLat !== null && targetLon !== null) target.push(`行运经度：${targetLon}， 纬度：${targetLat}`);
  if (info.date) target.push(`行运时间：${info.date}`);
  if (returnInside) target.push('内盘');
  return { birth, target };
}

/** Reference double-chart sizing, normalized to this SVG's 224-unit sign rim. */
export function referenceDoubleWheelGeometry(size: number, showPlanets: boolean, showTerms = false) {
  const canvas = Number.isFinite(size) ? Math.max(680, size) : 856;
  const signRadius = canvas / 2 - 45;
  const planetOuter = signRadius - 38 - (showTerms ? 20 : 0);
  const outerBand = Math.max(88, Math.min(118, planetOuter * 0.28));
  const innerRadius = planetOuter - outerBand;
  const innerBand = Math.max(90, Math.min(128, innerRadius * 0.5));
  const houseOuter = showPlanets ? innerRadius - innerBand : innerRadius;
  const scale = 224 / signRadius;
  return {
    signRadius,
    innerRadius: innerRadius * scale,
    houseOuter: houseOuter * scale,
    houseInner: (houseOuter - 27) * scale,
    scale,
  };
}

/** Display-only glyph spacing; all coordinate anchors remain true. */
export function spacedLabels(objects: ComparisonPoint[], minGap = 12, balanced = false): number[] {
  if (objects.length < 2) return objects.map((p) => wrapDeg(p.lon));
  const points = objects
    .map((p, index) => ({ index, angle: wrapDeg(p.lon) }))
    .sort((a, b) => a.angle - b.angle);
  let largestGap = -1;
  let start = 0;
  for (let i = 0; i < points.length; i++) {
    const j = (i + 1) % points.length;
    const gap = wrapDeg(points[j].angle - points[i].angle);
    if (gap > largestGap) {
      largestGap = gap;
      start = j;
    }
  }
  const textGap = Math.min(minGap, 345 / objects.length);
  const assigned = new Array<number>(objects.length);
  if (balanced) {
    const ordered = points.map((_, i) => points[(start + i) % points.length]);
    const angles = ordered.map((p) => p.angle + (p.angle < points[start].angle ? 360 : 0));
    const blocks: { sum: number; count: number }[] = [];
    angles.forEach((angle, i) => {
      blocks.push({ sum: angle - i * textGap, count: 1 });
      while (blocks.length > 1) {
        const a = blocks[blocks.length - 2];
        const b = blocks[blocks.length - 1];
        if (a.sum / a.count <= b.sum / b.count) break;
        a.sum += b.sum;
        a.count += b.count;
        blocks.pop();
      }
    });
    const values = blocks.flatMap((b) => Array(b.count).fill(b.sum / b.count) as number[]);
    const slack = 360 - objects.length * textGap;
    let low = values[0] - slack;
    let high = values[values.length - 1];
    if (high - values[0] > slack) {
      for (let pass = 0; pass < 50; pass++) {
        const mid = (low + high) / 2;
        const derivative = values.reduce((sum, v) => sum + (v < mid ? mid - v : v > mid + slack ? mid + slack - v : 0), 0);
        if (derivative < 0) low = mid;
        else high = mid;
      }
      const base = (low + high) / 2;
      values.forEach((v, i) => {
        values[i] = Math.max(base, Math.min(base + slack, v));
      });
    }
    ordered.forEach((p, i) => {
      assigned[p.index] = wrapDeg(values[i] + i * textGap);
    });
    return assigned;
  }
  let last = points[start].angle;
  for (let j = 0; j < points.length; j++) {
    const p = points[(start + j) % points.length];
    const actual = p.angle + (p.angle < points[start].angle ? 360 : 0);
    const label = j === 0 ? actual : Math.max(actual, last + textGap);
    assigned[p.index] = wrapDeg(label);
    last = label;
  }
  return assigned;
}

export function returnComparisonSource(
  chart: ReturnComparisonChart | undefined,
  showDerivedPoints: boolean,
  includeLots: boolean,
) {
  const inner = chart?.result?.chart || chart?.chart;
  const lots = chart?.result?.lots || chart?.lots;
  const combined = [
    ...(Array.isArray(inner?.objects) ? inner.objects : []),
    ...(includeLots && Array.isArray(lots) ? lots.filter((p) => LOTS.includes(p?.id)) : []),
  ];
  const seen = new Set<string>();
  const objects = combined
    .filter((p) => p && typeof p.id === 'string' && typeof p.lon === 'number' && Number.isFinite(p.lon))
    .filter(
      (p) =>
        Object.prototype.hasOwnProperty.call(PLANETS, p.id) ||
        (showDerivedPoints &&
          (Object.prototype.hasOwnProperty.call(DERIVED_SYMBOLS, p.id) || (includeLots && Boolean(AstroMsg[p.id])))),
    )
    .filter((p) => !seen.has(p.id) && Boolean(seen.add(p.id)));
  const houses = (Array.isArray(inner?.houses) ? inner.houses : []).filter(
    (h) => h && /^House(?:[1-9]|1[0-2])$/.test(h.id) && typeof h.lon === 'number' && Number.isFinite(h.lon),
  );
  return { objects, houses, isDiurnal: Boolean(inner?.isDiurnal) };
}
