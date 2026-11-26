import cities from '../direction/cities/cities.json';
import foldMap from '../direction/cities/cityTradSimpMap.json';
import { searchCitiesScored, toCityItem } from '../direction/cities/cityMatch.js';
import { dstAwareZoneAt, ianaTimezoneAt } from '../direction/cities/timezone.js';
import { convertLatToStr, convertLonToStr } from '../platform/horary/astroHelper.js';

type PlaceCandidate = {
  name: string;
  en: string;
  region: string;
  gpsLat: number;
  gpsLon: number;
};
type PlaceResult = {
  resolved: boolean;
  confidence: 'high' | 'medium' | null;
  candidates: PlaceCandidate[];
  place?: PlaceCandidate & {
    lat: string;
    lon: string;
    zone: string;
    zoneSource: 'dst-aware' | 'fallback';
    iana: string | null;
    advisory?: string;
  };
  code?: 'E_PLACE_NOT_FOUND';
};

let fullCities: Promise<unknown[]> | undefined;

function loadCityLibrary() {
  fullCities ??= import('../direction/cities/citiesFull.json?raw')
    .then(module => JSON.parse(module.default) as unknown[])
    .catch(() => {
      fullCities = undefined;
      return [];
    });
  return fullCities;
}

function search(query: string, lists: unknown[][]) {
  const matches: Array<{ place: PlaceCandidate; score: number }> = [];
  for (const hit of searchCitiesScored(query, lists, foldMap, 40)) {
    const item = toCityItem(hit.c);
    if (!Number.isFinite(item.lat) || !Number.isFinite(item.lng)) continue;
    const { name, en, region, lat: gpsLat, lng: gpsLon } = item;
    const duplicate = matches.some(row => Math.abs(row.place.gpsLat - gpsLat) <= 0.25 &&
      Math.abs(row.place.gpsLon - gpsLon) <= 0.25 && row.score <= hit.score);
    if (!duplicate) matches.push({ score: hit.score, place: { name, en, region, gpsLat, gpsLon } });
  }
  return matches;
}

/** Offline city scoring and unique-place selection used by StarQue's headless tools. */
export async function resolvePlace(query: string, date?: string, limit = 5): Promise<PlaceResult> {
  query = query.trim();
  if (!query) return { resolved: false, confidence: null, candidates: [], code: 'E_PLACE_NOT_FOUND' };
  const lists = [cities, await loadCityLibrary()];
  let hits = search(query, lists);
  let regionHint = '';
  for (let length = 2; !hits.length && length <= Math.min(4, query.length - 1); length++) {
    const region = query.slice(0, -length);
    hits = search(query.slice(-length), lists).filter(({ place }) =>
      place.region.includes(region) || place.name.includes(region) || place.en.includes(region.toLowerCase()));
    if (hits.length) regionHint = region;
  }
  if (!hits.length) return { resolved: false, confidence: null, candidates: [], code: 'E_PLACE_NOT_FOUND' };

  const candidates = hits.slice(0, Math.max(1, Math.min(10, limit))).map(({ place }) => place);
  const exact = hits.filter(hit => hit.score === 0);
  const byRegion = exact.filter(({ place }) => place.region && query.includes(place.region));
  const exactMatch = exact.length === 1 || regionHint ? exact[0]
    : byRegion.length === 1 ? byRegion[0] : undefined;
  const first = hits[0];
  const prefixMatch = exact.length === 0 && first && first.score <= 2 &&
    (!hits[1] || hits[1].score > first.score) ? first : undefined;
  const matched = exactMatch ?? prefixMatch;
  if (!matched) return { resolved: false, confidence: null, candidates };

  const { gpsLat, gpsLon } = matched.place;
  const geo = dstAwareZoneAt(gpsLat, gpsLon, date || new Date().toISOString().slice(0, 10));
  const place = { ...matched.place, lat: convertLatToStr(gpsLat), lon: convertLonToStr(gpsLon),
    iana: ianaTimezoneAt(gpsLat, gpsLon), zone: geo?.offset || '+08:00',
    zoneSource: geo ? 'dst-aware' as const : 'fallback' as const,
    ...(geo?.advisory ? { advisory: geo.advisory } : {}) };
  return { resolved: true, confidence: exactMatch ? 'high' : 'medium', candidates, place };
}
