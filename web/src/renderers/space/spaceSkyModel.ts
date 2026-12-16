import { isStarSelected } from "../astroSettings/astroSettingsConstants";

type SkyPlanet = { id: string; lon: number; sceneLon: number; lat: number; dist?: number; distDefined?: boolean; sign?: string };
type SkyHouse = { id: string; sceneLon: number; size?: number };
type SkyAspect = { a: string; b: string; degree: number };
type SkyStar = { id: string; name: string; lon: number; sceneLon: number; lat: number };
type SkyStarGroup = "su28" | "virtual28" | "polar" | "dipper" | "fixed";
export type SpaceSkyModel = { offset: number; planets: SkyPlanet[]; axes: SkyPlanet[]; houses: SkyHouse[]; aspects: SkyAspect[]; stars: Record<SkyStarGroup, SkyStar[]> };

const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const norm = (value: number) => ((value % 360) + 360) % 360;
const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
const recordList = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value) ? value.map(asRecord).filter((item): item is Record<string, unknown> => item !== null) : [];

/** Use the natal chart's actual objects, cusps and calculated aspects in the
 * tropical coordinates of the 3D result. The shared Sun fixes the sidereal
 * offset; without that real reference the two results cannot be combined. */
export function spaceSkyModel(
  space: Record<string, unknown>, natal: Record<string, unknown> | null | undefined,
  visibleStars: string[], visibleAspects: string[],
): SpaceSkyModel | null {
  const chart = asRecord(natal?.chart);
  if (space.center !== "geo" || !chart) return null;
  const objects = recordList(chart.objects);
  const bodies = recordList(space.bodies);
  const sun = objects.find(item => item.id === "Sun");
  const spaceSun = bodies.find(item => item.id === "Sun");
  if (!finite(sun?.lon) || !finite(spaceSun?.lon)) return null;
  const offset = spaceSun.lon - sun.lon;
  const point = (item: Record<string, unknown>): SkyPlanet => ({
    id: String(item.id),
    lon: item.lon as number,
    sceneLon: norm((item.lon as number) + offset),
    lat: item.lat as number,
    ...(finite(item.dist) && item.dist >= 0 ? { dist: item.dist } : {}),
    ...(typeof item.distDefined === "boolean" ? { distDefined: item.distDefined } : {}),
    ...(typeof item.sign === "string" ? { sign: item.sign } : {}),
  });
  const axes = objects.filter(item => typeof item.id === "string" && ["Asc", "Desc", "MC", "IC"].includes(item.id) &&
    finite(item.lon) && finite(item.lat) && Math.abs(item.lat) <= 90).map(point);
  const seen = new Set<string>();
  const planets: SkyPlanet[] = [];
  for (const item of objects) {
    if (typeof item.id !== "string" || seen.has(item.id) || !isStarSelected(item.id, visibleStars) ||
        !finite(item.lon) || !finite(item.lat) || Math.abs(item.lat) > 90) continue;
    seen.add(item.id);
    planets.push(point(item));
  }
  const rawHouses = recordList(chart.houses);
  const houses: SkyHouse[] = rawHouses
    .filter((h): h is Record<string, unknown> & { id: string; lon: number } =>
      typeof h.id === "string" && /^House(?:[1-9]|1[0-2])$/.test(h.id) && finite(h.lon))
    .map(h => ({ id: h.id, sceneLon: norm(h.lon + offset),
      ...(finite(h.size) && h.size > 0 && h.size <= 360 ? { size: h.size } : {}) }));
  const starGroup = (key: string): SkyStar[] => recordList(chart[key])
    .filter((star): star is Record<string, unknown> & { id: string; lon: number; lat: number } =>
      typeof star.id === "string" && finite(star.lon) && finite(star.lat) && Math.abs(star.lat) <= 90)
    .map((star) => ({ id: star.id, name: typeof star.name === "string" ? star.name : star.id,
      lon: star.lon, sceneLon: norm(star.lon + offset), lat: star.lat }));
  const stars = { su28: starGroup("su28Adjust"), virtual28: starGroup("su28Virtual"),
    polar: starGroup("beiji"), dipper: starGroup("beidou"), fixed: starGroup("fixedStars") };

  const aspectKeys = new Set(visibleAspects);
  const pairKeys = new Set<string>();
  const aspects: SkyAspect[] = [];
  const normal = asRecord(asRecord(natal?.aspects)?.normalAsp);
  if (normal) {
    for (const [a, raw] of Object.entries(normal)) {
      const groups = asRecord(raw);
      if (!seen.has(a) || !groups) continue;
      const typedBuckets = [groups.Exact, groups.Applicative, groups.Separative, groups.None];
      const hits = typedBuckets.some(Array.isArray)
        ? typedBuckets.slice(0, 3).flatMap(bucket => recordList(bucket))
        : recordList(groups.Obvious);
      for (const item of hits) {
        const b = item.id;
        const degree = item.asp;
        if (typeof b !== "string" || b === a || !seen.has(b) || !finite(degree) || !aspectKeys.has(`Asp${degree}`)) continue;
        const key = `${[a, b].sort().join("\u0000")}\u0000${degree}`;
        if (pairKeys.has(key)) continue;
        pairKeys.add(key);
        aspects.push({ a, b, degree });
      }
    }
  }
  return { offset, planets, axes, houses, aspects, stars };
}
