import { searchRegions } from "../../data/chinaRegions";
import { searchCities } from "../../direction/cities/cityMatch.js";
import cities from "../../direction/cities/cities.json";
import cityTradSimpMap from "../../direction/cities/cityTradSimpMap.json";
import { dstAwareZoneAt } from "../../direction/cities/timezone.js";

export interface CityCandidate {
  title: string;
  subtitle: string;
  lng: number;
  lat: number;
  zone: string;
}

export const DEFAULT_CITY: CityCandidate = {
  title: "北京",
  subtitle: "中国",
  lng: 116.4074,
  lat: 39.9042,
  zone: "+08:00",
};

export const DEFAULT_SAMPLE_DATE = "1990-01-01";
export const LUNAR_YEARS = Array.from({ length: 151 }, (_, idx) => 1900 + idx);
export const pad2 = (value: number): string => String(value).padStart(2, "0");

export const formatCoordTag = (lng: number, lat: number): string =>
  `${Math.abs(lng).toFixed(2)}°${lng >= 0 ? "E" : "W"}, ${Math.abs(lat).toFixed(2)}°${lat >= 0 ? "N" : "S"}`;

export function findOnboardingCities(query: string, dateForZone: string): CityCandidate[] {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const merged: CityCandidate[] = [];
  const seen = new Set<string>();
  const pushItem = (item: CityCandidate) => {
    const key = `${item.title}|${item.lng.toFixed(2)}|${item.lat.toFixed(2)}`;
    if (seen.has(key)) return;
    seen.add(key);
    merged.push(item);
  };
  for (const hit of searchRegions(trimmed).slice(0, 6)) {
    pushItem({ title: hit.title, subtitle: hit.subtitle, lng: Number(hit.lng.toFixed(4)), lat: Number(hit.lat.toFixed(4)), zone: hit.zone });
  }
  for (const hit of searchCities(trimmed, [cities], cityTradSimpMap, 8)) {
    const zone = dstAwareZoneAt(hit.lat, hit.lng, dateForZone)?.offset || "+08:00";
    pushItem({ title: hit.name, subtitle: hit.region || hit.en || "全球城市", lng: Number(hit.lng.toFixed(4)), lat: Number(hit.lat.toFixed(4)), zone });
  }
  return merged.slice(0, 8);
}
