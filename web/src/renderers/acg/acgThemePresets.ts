import citiesRaw from "../../direction/cities/cities.json";
import { getInterp } from "../../platform/acg/interpretations.zh.js";

export type AcgThemeId = "core" | "all" | "career" | "love" | "wealth" | "home" | "growth";
export type AcgRegionScope = "all" | "cn" | "global";

export interface AcgThemePreset {
  id: AcgThemeId;
  label: string;
  shortLabel: string;
  hint: string;
  /** Exact `Planet:Angle` line keys highlighted by this theme; null means all user-selected lines. */
  lineKeys: ReadonlySet<string> | null;
}

export interface AcgCityItem {
  name: string;
  en: string;
  region: string;
  lat: number;
  lng: number;
  p: string;
}

export interface AcgCityLineHit {
  planet: string;
  planetCn: string;
  angle: "Asc" | "Desc" | "MC" | "IC";
  angleCn: string;
  lineKey: string;
  orbDeg: number;
  distKm: number;
  strength: "peak" | "strong" | "active";
  meaning: string;
}

export interface AcgRecommendedCity {
  city: AcgCityItem;
  topHit: AcgCityLineHit;
  hits: AcgCityLineHit[];
  score: number;
  isChina: boolean;
}

export const ACG_CITIES: readonly AcgCityItem[] = citiesRaw as AcgCityItem[];

export const ACG_PLANET_CN: Record<string, string> = {
  Sun: "太阳",
  Moon: "月亮",
  Mercury: "水星",
  Venus: "金星",
  Mars: "火星",
  Jupiter: "木星",
  Saturn: "土星",
  Uranus: "天王星",
  Neptune: "海王星",
  Pluto: "冥王星",
  "North Node": "北交点",
  "South Node": "南交点",
  Chiron: "凯龙星",
  "Dark Moon": "莉莉丝",
  "Purple Clouds": "紫炁",
  Ceres: "谷神星",
  Pallas: "智神星",
  Juno: "婚神星",
  Vesta: "灶神星",
  Eris: "阋神星",
};

export const ACG_ANGLE_CN: Record<string, string> = {
  Asc: "上升",
  Desc: "下降",
  MC: "中天",
  IC: "天底",
};

export const ACG_SIGN_CN = [
  "白羊", "金牛", "双子", "巨蟹", "狮子", "处女",
  "天秤", "天蝎", "射手", "摩羯", "水瓶", "双鱼",
] as const;

const CORE_PLANETS = ["Sun", "Moon", "Venus", "Jupiter", "Saturn"] as const;
const ALL_ANGLES = ["Asc", "Desc", "MC", "IC"] as const;

function makeSet(pairs: ReadonlyArray<readonly [string, string]>): ReadonlySet<string> {
  return new Set(pairs.map(([p, a]) => `${p}:${a}`));
}

const CORE_LINES = makeSet(
  CORE_PLANETS.flatMap((planet) => ALL_ANGLES.map((angle) => [planet, angle] as const)),
);

export const ACG_THEME_PRESETS: readonly AcgThemePreset[] = [
  {
    id: "core",
    label: "精选主星",
    shortLabel: "精选",
    hint: "聚焦日月金木土五大核心角化线，清爽直观",
    lineKeys: CORE_LINES,
  },
  {
    id: "career",
    label: "事业声望",
    shortLabel: "事业",
    hint: "太阳 / 木星 / 土星 / 水星的中天与上升线，看舞台、晋升与影响力",
    lineKeys: makeSet([
      ["Sun", "MC"], ["Sun", "Asc"],
      ["Jupiter", "MC"], ["Jupiter", "Asc"],
      ["Saturn", "MC"], ["Mercury", "MC"],
      ["North Node", "MC"],
    ]),
  },
  {
    id: "love",
    label: "感情人缘",
    shortLabel: "感情",
    hint: "金星 / 月亮 / 木星的下降与上升线，看桃花、伴侣契合与社交好感",
    lineKeys: makeSet([
      ["Venus", "Desc"], ["Venus", "Asc"], ["Venus", "IC"],
      ["Moon", "Desc"], ["Moon", "Asc"],
      ["Jupiter", "Desc"], ["Sun", "Desc"],
    ]),
  },
  {
    id: "wealth",
    label: "财运贵人",
    shortLabel: "财运",
    hint: "木星 / 金星 / 太阳的中天、上升与天底线，看资源聚合与机会顺度",
    lineKeys: makeSet([
      ["Jupiter", "MC"], ["Jupiter", "Asc"], ["Jupiter", "IC"], ["Jupiter", "Desc"],
      ["Venus", "MC"], ["Venus", "Asc"],
      ["Sun", "MC"], ["North Node", "Asc"],
    ]),
  },
  {
    id: "home",
    label: "居家安定",
    shortLabel: "移居",
    hint: "月亮 / 金星 / 木星 / 太阳的天底线，看归属感、安居乐业与内心滋养",
    lineKeys: makeSet([
      ["Moon", "IC"], ["Venus", "IC"], ["Jupiter", "IC"], ["Sun", "IC"],
      ["Moon", "Asc"], ["Venus", "Asc"],
    ]),
  },
  {
    id: "growth",
    label: "成长考验",
    shortLabel: "历练",
    hint: "土星 / 火星 / 冥王星 / 天王星走线，标出高压磨砺、突破与慎行带",
    lineKeys: makeSet([
      ["Saturn", "MC"], ["Saturn", "Asc"], ["Saturn", "IC"], ["Saturn", "Desc"],
      ["Mars", "MC"], ["Mars", "Asc"],
      ["Pluto", "MC"], ["Pluto", "Asc"],
      ["Uranus", "MC"], ["Uranus", "Asc"],
    ]),
  },
  {
    id: "all",
    label: "全部走线",
    shortLabel: "全部",
    hint: "显示「行星线选择」中已勾选的全部行星与交点角化线",
    lineKeys: null,
  },
];

const THEME_BY_ID = new Map<AcgThemeId, AcgThemePreset>(
  ACG_THEME_PRESETS.map((item) => [item.id, item]),
);

const BENEFIC_WEIGHT: Record<string, number> = {
  Jupiter: 1.35,
  Venus: 1.3,
  Sun: 1.15,
  Moon: 1.05,
  Mercury: 0.95,
  "North Node": 1.0,
  Saturn: 0.72,
  Mars: 0.75,
  Uranus: 0.8,
  Neptune: 0.8,
  Pluto: 0.75,
};

export function getAcgThemePreset(id: AcgThemeId): AcgThemePreset {
  return THEME_BY_ID.get(id) ?? ACG_THEME_PRESETS[0];
}

export function filterAcgLinesByTheme(
  userLinesSet: Set<string>,
  theme: AcgThemeId,
): Set<string> {
  const preset = getAcgThemePreset(theme);
  if (!preset.lineKeys) return userLinesSet;
  const next = new Set<string>();
  for (const key of preset.lineKeys) {
    if (userLinesSet.has(key)) next.add(key);
  }
  return next.size > 0 ? next : userLinesSet;
}

function wrap180(deltaLon: number): number {
  let d = ((deltaLon + 180) % 360 + 360) % 360 - 180;
  if (d === -180) d = 180;
  return d;
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = Math.PI / 180;
  const dLat = (lat2 - lat1) * toRad;
  const dLon = wrap180(lon2 - lon1) * toRad;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
}

export function isChinaCity(city: AcgCityItem): boolean {
  return city.region === "中国" || city.region.startsWith("中国·");
}

export function searchAcgCities(query: string, limit = 8): AcgCityItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return ACG_CITIES.slice(0, limit);
  const compact = q.replace(/\s+/g, "");
  const scored: Array<{ city: AcgCityItem; rank: number }> = [];
  for (const city of ACG_CITIES) {
    const name = city.name.toLowerCase();
    const en = city.en.toLowerCase();
    const region = city.region.toLowerCase();
    const pinyin = city.p.toLowerCase();
    const pinyinFlat = pinyin.replace(/\s+/g, "");
    let rank = 99;
    if (name === q || en === q || pinyinFlat === compact) rank = 0;
    else if (name.startsWith(q) || en.startsWith(q) || pinyinFlat.startsWith(compact)) rank = 1;
    else if (name.includes(q) || en.includes(q) || pinyin.includes(q) || pinyinFlat.includes(compact)) rank = 2;
    else if (region.includes(q)) rank = 3;
    if (rank < 99) scored.push({ city, rank });
  }
  scored.sort((a, b) => a.rank - b.rank || a.city.name.length - b.city.name.length);
  return scored.slice(0, limit).map((item) => item.city);
}

export function findNearestAcgCity(lat: number, lon: number, maxKm = 220): AcgCityItem | null {
  let best: AcgCityItem | null = null;
  let bestKm = maxKm;
  for (const city of ACG_CITIES) {
    const km = haversineKm(lat, lon, city.lat, city.lng);
    if (km < bestKm) {
      bestKm = km;
      best = city;
    }
  }
  return best;
}

interface AcgCurvePoint {
  lat: number;
  lon: number;
}

interface AcgPlanetEntry {
  lines?: {
    mc?: { lon?: number };
    ic?: { lon?: number };
    asc?: AcgCurvePoint[];
    desc?: AcgCurvePoint[];
  };
}

function minCurveAngularDeg(
  pts: readonly AcgCurvePoint[],
  lat: number,
  lon: number,
  cosLat: number,
): number {
  let minDeg = Number.POSITIVE_INFINITY;
  for (let i = 0; i < pts.length; i += 1) {
    const p = pts[i];
    if (!p || typeof p.lat !== "number" || typeof p.lon !== "number") continue;
    const dLat = p.lat - lat;
    if (Math.abs(dLat) > minDeg) continue;
    const dLon = wrap180(p.lon - lon) * cosLat;
    const dist = Math.hypot(dLat, dLon);
    if (dist < minDeg) minDeg = dist;
  }
  return minDeg;
}

export function computeCityLineHits(
  acgData: { planets?: Record<string, AcgPlanetEntry> } | null | undefined,
  lat: number,
  lon: number,
  allowedLines?: ReadonlySet<string> | null,
  maxOrbDeg = 3.2,
): AcgCityLineHit[] {
  const planets = acgData?.planets;
  if (!planets || typeof planets !== "object") return [];
  const cosLat = Math.max(0.12, Math.cos((lat * Math.PI) / 180));
  const hits: AcgCityLineHit[] = [];

  const pushHit = (
    planet: string,
    angle: "Asc" | "Desc" | "MC" | "IC",
    orbDeg: number,
  ) => {
    if (!Number.isFinite(orbDeg) || orbDeg > maxOrbDeg) return;
    const lineKey = `${planet}:${angle}`;
    if (allowedLines && !allowedLines.has(lineKey)) return;
    const rounded = Math.round(orbDeg * 100) / 100;
    const strength: AcgCityLineHit["strength"] =
      rounded <= 1.0 ? "peak" : rounded <= 2.0 ? "strong" : "active";
    hits.push({
      planet,
      planetCn: ACG_PLANET_CN[planet] ?? planet,
      angle,
      angleCn: ACG_ANGLE_CN[angle] ?? angle,
      lineKey,
      orbDeg: rounded,
      distKm: Math.round(orbDeg * 111.32),
      strength,
      meaning: String(getInterp(planet, angle) || ""),
    });
  };

  for (const [planet, entry] of Object.entries(planets)) {
    const lines = entry?.lines;
    if (!lines) continue;
    if (typeof lines.mc?.lon === "number") {
      pushHit(planet, "MC", Math.abs(wrap180(lon - lines.mc.lon)) * cosLat);
    }
    if (typeof lines.ic?.lon === "number") {
      pushHit(planet, "IC", Math.abs(wrap180(lon - lines.ic.lon)) * cosLat);
    }
    if (Array.isArray(lines.asc) && lines.asc.length > 1) {
      pushHit(planet, "Asc", minCurveAngularDeg(lines.asc, lat, lon, cosLat));
    }
    if (Array.isArray(lines.desc) && lines.desc.length > 1) {
      pushHit(planet, "Desc", minCurveAngularDeg(lines.desc, lat, lon, cosLat));
    }
  }

  hits.sort((a, b) => a.orbDeg - b.orbDeg);
  return hits;
}

export function recommendCitiesForTheme(
  acgData: { planets?: Record<string, AcgPlanetEntry> } | null | undefined,
  theme: AcgThemeId,
  userLinesSet: Set<string>,
  scope: AcgRegionScope = "all",
  limit = 6,
): AcgRecommendedCity[] {
  if (!acgData?.planets) return [];
  const effectiveLines = filterAcgLinesByTheme(userLinesSet, theme);
  const preferGrowth = theme === "growth";
  const ranked: AcgRecommendedCity[] = [];

  for (const city of ACG_CITIES) {
    const cn = isChinaCity(city);
    if (scope === "cn" && !cn) continue;
    if (scope === "global" && cn) continue;
    const hits = computeCityLineHits(acgData, city.lat, city.lng, effectiveLines, 3.0);
    if (hits.length === 0) continue;
    let score = 0;
    for (const h of hits.slice(0, 3)) {
      const proximity = Math.max(0.15, 3.2 - h.orbDeg);
      const weight = preferGrowth ? 1.15 : (BENEFIC_WEIGHT[h.planet] ?? 0.9);
      const angleWeight = h.angle === "MC" || h.angle === "Asc" ? 1.12 : 1.0;
      score += proximity * weight * angleWeight;
    }
    ranked.push({ city, topHit: hits[0], hits: hits.slice(0, 3), score, isChina: cn });
  }

  ranked.sort((a, b) => b.score - a.score || a.topHit.orbDeg - b.topHit.orbDeg);
  return ranked.slice(0, limit);
}

export function formatCoordPair(lat: number, lon: number): string {
  return `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? "N" : "S"} · ${Math.abs(lon).toFixed(2)}°${lon >= 0 ? "E" : "W"}`;
}

export function formatSignDeg(lon: number): string {
  const norm = ((lon % 360) + 360) % 360;
  const idx = Math.floor(norm / 30);
  return `${ACG_SIGN_CN[idx] ?? ""} ${(norm % 30).toFixed(1)}°`;
}
