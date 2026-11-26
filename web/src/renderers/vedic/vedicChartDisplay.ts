import { SIGN_EN_NAMES } from './vedicConstants';
import { normalizeDegree } from './vedicDashaHelper';
// @ts-expect-error shared reference glyph map is JavaScript
import { AstroMsg } from '../astroClassical/astroText';

export interface IndiaOverlayPoint {
  signNumber: number;
  label: string;
  title: string;
}

function signNumber(point: any): number | null {
  if (!point) return null;
  const namedSign = Object.entries(SIGN_EN_NAMES).find(([, name]) => name === point.sign);
  if (namedSign) return Number(namedSign[0]);
  if (point.lon === null || point.lon === undefined || point.lon === '') return null;
  const lon = Number(point.lon);
  return Number.isFinite(lon) ? Math.floor(normalizeDegree(lon) / 30) + 1 : null;
}

/** Re-reference the displayed houses without changing the underlying longitudes. */
export function resolveIndiaLagnaSign(objects: any[], houses: any[], lagnaRef = 'asc'): number {
  const asc = objects.find(point => ['Asc', 'Ascendant', 'ASC'].includes(point?.id));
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

export function indiaHouseCusp(houses: any[], houseNumber: number, displayedSign: number, mode: 'degree' | 'full'): string {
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
  return AstroMsg[id] || '';
}

/** Resolve the same school-specific highlighted signs as the reference chart. */
export function indiaAspectedSigns(chartObj: any, objects: any[], source: string | null, paradigm = 'graha'): Set<number> {
  const signs = new Set<number>();
  const jyotish = chartObj?.jyotish;
  if (!jyotish || !source) return signs;
  const addSign = (name: unknown) => {
    const match = Object.entries(SIGN_EN_NAMES).find(([, value]) => value === name);
    if (match) signs.add(Number(match[0]));
  };
  const src = objects.find(point => point?.id === source);
  if (paradigm === 'rasi') {
    const srcSign = signNumber(src);
    if (!srcSign) return signs;
    const row = (jyotish.jaimini?.rasiDrishti || []).find((item: any) => item?.sign === SIGN_EN_NAMES[srcSign]);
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
    const kp = jyotish.kp || {};
    const ranked = kp.significators?.[source]?.ranked;
    const houses = chartObj?.chart?.houses || chartObj?.houses || [];
    if (!Array.isArray(ranked)) return signs;
    ranked.forEach((number: number) => {
      const cusp = Number(jyotish.engine?.chartnum || 1) === 1
        ? (kp.cuspalSubLords || []).find((item: any) => item?.house === number) : null;
      if (typeof cusp?.cuspLon === 'number' && Number.isFinite(cusp.cuspLon)) {
        signs.add(Math.floor(normalizeDegree(cusp.cuspLon) / 30) + 1);
      } else {
        const sign = signNumber(houses.find((house: any) => house?.id === `House${number}`));
        if (sign) signs.add(sign);
      }
    });
  } else if (paradigm === 'nadi') {
    if (!src) return signs;
    (jyotish.nadi?.combinations || []).forEach((item: any) => {
      if (item?.planets?.includes(source)) addSign(item.sign);
    });
    (jyotish.nadi?.exchanges || []).forEach((item: any) => {
      if (item?.a === source || item?.b === source) { addSign(item.aSign); addSign(item.bSign); }
    });
  } else {
    (jyotish.grahaDrishti || []).forEach((item: any) => {
      if (item?.giver === source) addSign(item.targetSign);
    });
  }
  return signs;
}
