import { SIGN_EN_NAMES } from './vedicConstants';
import { normalizeDegree } from './vedicDashaHelper';
import { AstroMsg } from '../astroClassical/astroText.js';
import {
  asChartObject,
  asRecord,
  asRecordArray,
  extractVedicChartHouses,
  isVedicRecord,
  type VedicChartPoint,
  type VedicRecord,
} from './vedicTypes';

const ASTRO_GLYPHS = AstroMsg as Record<string, string | undefined>;

export function parseIndiaVariantObject(raw: unknown): VedicRecord {
  try {
    const value: unknown = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return isVedicRecord(value) ? { ...value } : {};
  } catch {
    return {};
  }
}

export interface IndiaOverlayPoint {
  signNumber: number;
  label: string;
  title: string;
}

function signNumber(point: VedicChartPoint | null | undefined): number | null {
  if (!point) return null;
  const namedSign = Object.entries(SIGN_EN_NAMES).find(([, name]) => name === point.sign);
  if (namedSign) return Number(namedSign[0]);
  if (point.lon === null || point.lon === undefined || point.lon === '') return null;
  const lon = Number(point.lon);
  return Number.isFinite(lon) ? Math.floor(normalizeDegree(lon) / 30) + 1 : null;
}

/** Re-reference the displayed houses without changing the underlying longitudes. */
export function resolveIndiaLagnaSign(objects: VedicChartPoint[], houses: VedicChartPoint[], lagnaRef = 'asc'): number {
  const asc = objects.find(point => ['Asc', 'Ascendant', 'ASC'].includes(String(point?.id ?? '')));
  const firstHouse = houses.find(house => house?.id === 'House1' || house?.id === 'house1') || houses[0];
  const ascSign = signNumber(asc) ?? signNumber(firstHouse) ?? 1;
  const houseMatch = /^house(\d+)$/.exec(lagnaRef);
  if (houseMatch) {
    const house = Number(houseMatch[1]);
    return house >= 1 && house <= 12 ? ((ascSign + house - 2) % 12) + 1 : ascSign;
  }
  // Older Horosa selections used lower-case names; keep them readable.
  const pointId = lagnaRef === 'sun' ? 'Sun' : lagnaRef === 'moon' ? 'Moon' : lagnaRef;
  return signNumber(objects.find(point => point?.id === pointId)) ?? ascSign;
}

/** The reference rounds seconds before displaying degrees and whole minutes. */
export function formatIndiaDegree(value: unknown, mode: 'degree' | 'full'): string {
  if (value === null || value === undefined || value === '') return '';
  const number = Number(value);
  if (!Number.isFinite(number)) return '';
  const withinSign = ((number % 30) + 30) % 30;
  if (mode !== 'full') return `${Math.floor(withinSign)}°`;
  const seconds = Math.round(withinSign * 3600);
  return `${Math.floor(seconds / 3600)}°${String(Math.floor((seconds % 3600) / 60)).padStart(2, '0')}′`;
}

export function indiaHouseCusp(houses: VedicChartPoint[], houseNumber: number, displayedSign: number, mode: 'degree' | 'full'): string {
  const house = houses.find(item => item?.id === `House${houseNumber}`);
  if (!house) return '';
  if (house.lon !== undefined && house.lon !== null && house.lon !== '') {
    const lon = Number(house.lon);
    if (!Number.isFinite(lon) || Math.floor(normalizeDegree(lon) / 30) + 1 !== displayedSign) return '';
    return formatIndiaDegree(lon, mode);
  }
  const houseSign = signNumber(house);
  if (houseSign && houseSign !== displayedSign) return '';
  return formatIndiaDegree(house.signlon, mode);
}

export function indiaObjectGlyph(id: string): string {
  return ASTRO_GLYPHS[id] || '';
}

/** Resolve the same school-specific highlighted signs as the reference chart. */
export function indiaAspectedSigns(chartObj: unknown, objects: VedicChartPoint[], source: string | null, paradigm = 'graha'): Set<number> {
  const signs = new Set<number>();
  const root = asChartObject(chartObj);
  const jyotish = asRecord(root.jyotish);
  if (!jyotish || !source) return signs;
  const addSign = (name: unknown) => {
    const match = Object.entries(SIGN_EN_NAMES).find(([, value]) => value === name);
    if (match) signs.add(Number(match[0]));
  };
  const src = objects.find(point => point?.id === source);
  if (paradigm === 'rasi') {
    const srcSign = signNumber(src);
    if (!srcSign) return signs;
    const jaimini = asRecord(jyotish.jaimini);
    const row = asRecordArray(jaimini?.rasiDrishti).find(item => item.sign === SIGN_EN_NAMES[srcSign]);
    if (Array.isArray(row?.aspects) && row.aspects.length) {
      row.aspects.forEach(addSign);
      return signs;
    }
    const i = srcSign - 1;
    const movable = [0, 3, 6, 9], fixed = [1, 4, 7, 10];
    const hits = movable.includes(i) ? fixed.filter(n => n !== (i + 1) % 12)
      : fixed.includes(i) ? movable.filter(n => n !== (i + 11) % 12)
      : [2, 5, 8, 11].filter(n => n !== i);
    hits.forEach(n => signs.add(n + 1));
  } else if (paradigm === 'tajika') {
    const deept: Record<string, number> = { Sun: 15, Moon: 12, Mars: 8, Mercury: 7, Jupiter: 9, Venus: 7, Saturn: 9, 'North Node': 8, 'South Node': 8 };
    if (!src || !Number.isFinite(Number(src.lon))) return signs;
    Object.keys(deept).forEach(id => {
      const other = objects.find(point => point?.id === id);
      if (id === source || !other || !Number.isFinite(Number(other.lon))) return;
      let distance = normalizeDegree(Number(src.lon) - Number(other.lon));
      if (distance > 180) distance = 360 - distance;
      const orb = ((deept[source] || 8) + (deept[id] || 8)) / 2;
      if ([0, 60, 90, 120, 180].some(angle => Math.abs(distance - angle) <= orb)) {
        const sign = signNumber(other);
        if (sign) signs.add(sign);
      }
    });
  } else if (paradigm === 'kp') {
    const kp = asRecord(jyotish.kp) ?? {};
    const significators = asRecord(kp.significators);
    const sourceSig = asRecord(significators?.[source]);
    const ranked = sourceSig?.ranked;
    const houses = extractVedicChartHouses(root);
    const engine = asRecord(jyotish.engine);
    const cuspalSubLords = asRecordArray(kp.cuspalSubLords);
    if (!Array.isArray(ranked)) return signs;
    ranked.forEach((rawNumber: unknown) => {
      const number = Number(rawNumber);
      if (!Number.isInteger(number)) return;
      const cusp = Number(engine?.chartnum || 1) === 1
        ? cuspalSubLords.find(item => item.house === number) : null;
      if (typeof cusp?.cuspLon === 'number' && Number.isFinite(cusp.cuspLon)) {
        signs.add(Math.floor(normalizeDegree(cusp.cuspLon) / 30) + 1);
      } else {
        const sign = signNumber(houses.find(house => house?.id === `House${number}`));
        if (sign) signs.add(sign);
      }
    });
  } else if (paradigm === 'nadi') {
    if (!src) return signs;
    const nadi = asRecord(jyotish.nadi);
    asRecordArray(nadi?.combinations).forEach(item => {
      if (Array.isArray(item.planets) && item.planets.includes(source)) addSign(item.sign);
    });
    asRecordArray(nadi?.exchanges).forEach(item => {
      if (item.a === source || item.b === source) { addSign(item.aSign); addSign(item.bSign); }
    });
  } else {
    asRecordArray(jyotish.grahaDrishti).forEach(item => {
      if (item.giver === source) addSign(item.targetSign);
    });
  }
  return signs;
}

export const INDIA_MISSING_TEXT = '暂无数据';

export const hasIndiaValue = (value: unknown): boolean =>
  value !== undefined && value !== null && value !== '';

export const indiaText = (value: unknown): string =>
  hasIndiaValue(value) ? String(value) : INDIA_MISSING_TEXT;

export const indiaJoin = (parts: Array<string | null | undefined>): string => {
  const kept = parts.filter((part): part is string => typeof part === 'string' && part.length > 0);
  return kept.length > 0 ? kept.join(' · ') : INDIA_MISSING_TEXT;
};
