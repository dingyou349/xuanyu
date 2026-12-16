import { PLANET_ZH, ZODIAC_SIGNS } from "../renderers/astro/astroConstants";
import { AstroTxtMsg } from "../renderers/astroClassical/astroText.js";
import { normalizeStarId } from "../renderers/astroSettings/astroSettingsConstants";
import type { SpaceCoordinate } from "../renderers/space/spaceProjectionModel";
import type {
  SpaceAspectRow,
  SpaceDetailState,
  SpaceLotRow,
  SpaceOrbitEntry,
  SpacePlanetRecord,
} from "./types";

export const fin = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function recordList(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  const items: Record<string, unknown>[] = [];
  for (const entry of value) {
    const rec = asRecord(entry);
    if (rec) items.push(rec);
  }
  return items;
}

export function isValidSpaceCoordinate(v: unknown): v is SpaceCoordinate {
  const rec = asRecord(v);
  if (!rec) return false;
  if (!fin(rec.lon) || !fin(rec.lat) || !fin(rec.dist)) return false;
  return Math.abs(rec.lat) <= 90 && rec.dist >= 0 && rec.dist <= 1e6;
}

export const bodyName = (id: string) =>
  id === "Earth" ? "地球" : PLANET_ZH[id] || AstroTxtMsg[id] || id;

export function bodyPriority(id: string): number {
  const norm = normalizeStarId(id);
  if (norm === "Sun" || norm === "Moon") return 100;
  if (["Mercury", "Venus", "Mars", "Jupiter", "Saturn"].includes(norm)) return 85;
  if (["Uranus", "Neptune", "Pluto", "Chiron"].includes(norm)) return 70;
  return 55;
}

export const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

export function classifyAspectDegree(
  degree: number,
): "conjunction" | "harmonious" | "tense" | "minor" {
  const abs = Math.abs(Math.round(degree));
  if (abs === 0) return "conjunction";
  if (abs === 60 || abs === 120) return "harmonious";
  if (abs === 45 || abs === 90 || abs === 135 || abs === 180) return "tense";
  return "minor";
}

/** 由真实黄经推导星座与座内度数（换算，不是新读数）。 */
export function zodiacTextOf(lon: number): string {
  const norm = ((lon % 360) + 360) % 360;
  const index = Math.min(11, Math.floor(norm / 30));
  const degree = norm - index * 30;
  const deg = Math.floor(degree);
  const minute = Math.floor((degree - deg) * 60);
  const sign = ZODIAC_SIGNS[index];
  return `${sign.zh} ${deg}°${String(minute).padStart(2, "0")}′`;
}

/** 从既有结果里取数组字段（支持 result.x 与 result.chart.x 两种既有形状）。 */
export function pickArray(
  source: Record<string, unknown>,
  keys: string[],
): Record<string, unknown>[] {
  const chart = asRecord(source.chart);
  for (const key of keys) {
    const direct = source[key];
    if (Array.isArray(direct)) return recordList(direct);
    const nested = chart?.[key];
    if (Array.isArray(nested)) return recordList(nested);
  }
  return [];
}

/**
 * 相位行：只做字段名归一（normalAsp / 平铺数组两种既有形状），
 * 不在这里计算相位角、不设默认容许度——没有就是没有。
 */
export function aspectRows(source: Record<string, unknown>): SpaceAspectRow[] {
  const chart = asRecord(source.chart);
  const raw = source.aspects ?? chart?.aspects;
  const rawObj = asRecord(raw);
  const normal = rawObj?.normalAsp;
  let list: Record<string, unknown>[] = [];
  if (Array.isArray(raw)) {
    list = recordList(raw);
  } else if (Array.isArray(normal)) {
    list = recordList(normal);
  } else {
    const normalObj = asRecord(normal);
    if (normalObj) {
      list = Object.entries(normalObj).flatMap(([p1, rawBuckets]) => {
        const buckets = asRecord(rawBuckets);
        if (!buckets) return [];
        const hits = ["Applicative", "Exact", "Separative", "None"].flatMap((bucket) =>
          recordList(buckets[bucket]),
        );
        const rows = hits.length ? hits : recordList(buckets.Obvious);
        return rows.map((item) => ({ p1, ...item }));
      });
    }
  }
  return list
    .map((a) => {
      const aId = String(a.p1 ?? a.a ?? "");
      const bId = String(a.p2 ?? a.b ?? a.id ?? "");
      const rawDegree = a.aspectDeg ?? a.aspect ?? a.asp;
      const degree = rawDegree == null ? NaN : Number(rawDegree);
      const orb = a.orb == null ? NaN : Number(a.orb);
      return {
        aId,
        bId,
        degree: Number.isFinite(degree) ? degree : null,
        orb: Number.isFinite(orb) ? orb : null,
        type: typeof a.type === "string" ? a.type : "",
      };
    })
    .filter((row) => row.aId && row.bId);
}

/** 希腊点/阿拉伯点行：同样只归一既有字段。 */
export function lotRows(source: Record<string, unknown>): SpaceLotRow[] {
  const raw = [...pickArray(source, ["lots"]), ...pickArray(source, ["pars"])];
  const objects = recordList(asRecord(source.chart)?.objects);
  raw.push(...objects.filter((item) => item.id === "Pars Fortuna"));
  const seen = new Set<string>();
  return raw
    .map((lot) => ({
      id: String(lot.id ?? lot.name ?? ""),
      lon: fin(lot.lon) ? lot.lon : null,
      house: typeof lot.house === "string" ? lot.house : "",
    }))
    .filter((lot) => {
      if (!lot.id || seen.has(lot.id)) return false;
      seen.add(lot.id);
      return true;
    });
}

export function parseSpaceBodiesAndOrbits(result: Record<string, unknown>): {
  bodies: SpaceCoordinate[];
  orbits: SpaceOrbitEntry[];
  maxDistance: number;
} {
  const bodies = (Array.isArray(result.bodies) ? result.bodies : [])
    .filter(isValidSpaceCoordinate)
    .slice(0, 40);
  const rawOrbits = asRecord(result.orbits);
  const orbitEntries = Object.entries(rawOrbits ?? {}).slice(0, 20);
  const orbits: SpaceOrbitEntry[] = orbitEntries.map(([id, orbit]) => {
    const samples = asRecord(orbit)?.samples;
    return {
      id,
      points: (Array.isArray(samples) ? samples : [])
        .filter(isValidSpaceCoordinate)
        .slice(0, 360),
    };
  });
  const maxDistance = Math.max(
    1,
    ...bodies.map((body) => body.dist),
    ...orbits.flatMap((orbit) => orbit.points.map((point) => point.dist)),
  );
  return { bodies, orbits, maxDistance };
}

export function extractSpacePlanets(
  detailObjects: Record<string, unknown>[],
  hasDetailObjectsArray: boolean,
  details: SpaceDetailState | undefined,
  bodies: SpaceCoordinate[],
): SpacePlanetRecord[] {
  if (hasDetailObjectsArray) {
    return detailObjects
      .filter((item) => typeof item.id === "string" && fin(item.lon))
      .map((item) => ({
        id: item.id as string,
        lon: item.lon as number,
        ...(fin(item.lat) ? { lat: item.lat } : {}),
        ...(fin(item.dist) ? { dist: item.dist } : {}),
        ...(typeof item.distDefined === "boolean" ? { distDefined: item.distDefined } : {}),
        ...(fin(item.speed) ? { speed: item.speed } : {}),
        ...(fin(item.lonspeed) ? { lonspeed: item.lonspeed } : {}),
        ...(typeof item.house === "string" ? { house: item.house } : {}),
        ...(fin(item.ra) ? { ra: item.ra } : {}),
        ...(fin(item.decl) ? { decl: item.decl } : {}),
        ...(typeof item.nodeType === "string" ? { nodeType: item.nodeType } : {}),
        ...(item.nodeSource !== undefined ? { nodeSource: item.nodeSource } : {}),
      }));
  }
  return details ? [] : bodies;
}
