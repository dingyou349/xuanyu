import { object } from "../../utils/resultValue";

const SIGNS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];
const BASE = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Saturn", "Jupiter"];
const EXTRAS = ["Lilith", "Uranus", "Neptune", "Pluto"];
export type PlanetaryHouse = { house: number; sign: string; sign_zh: string };
export type PlanetaryPlacement = { planet: string; planet_zh: string; house: number; draws?: number[]; total?: number };
export type PlanetaryChart = { zodiac_table: string; first_figure: string; asc_sign: string; asc_sign_zh: string;
  houses: PlanetaryHouse[]; placements: PlanetaryPlacement[] };

const inHouse = (n: unknown): n is number => Number.isInteger(n) && Number(n) >= 1 && Number(n) <= 12;
function placement(raw: unknown, name: string, opposite?: number): PlanetaryPlacement | null {
  const p = object(raw);
  if (p.planet !== name || typeof p.planet_zh !== "string" || !p.planet_zh || !inHouse(p.house)) return null;
  if (opposite !== undefined) {
    return p.house === ((opposite - 1 + 6) % 12) + 1 && p.derived_from === "north_opposite"
      ? { planet: name, planet_zh: p.planet_zh, house: p.house } : null;
  }
  if (!Array.isArray(p.draws) || p.draws.length !== 4 || !p.draws.every((n: unknown) => Number.isInteger(n) && Number(n) >= 1 && Number(n) <= 9)) return null;
  const total = p.draws.reduce((sum: number, n: number) => sum + n, 0);
  if (p.total !== total || p.house !== (total % 12 || 12)) return null;
  return { planet: name, planet_zh: p.planet_zh, house: p.house, draws: p.draws as number[], total };
}

/** Validate the independent chart before drawing it or recording it for replay/AI. */
export function readPlanetaryChart(reading: Record<string, unknown>): PlanetaryChart | null {
  const settings = object(reading.settings), pc = object(reading.planetaryChart);
  if (settings.planetary_chart !== true || typeof pc.zodiac_table !== "string" || !["classical", "planetary_alt"].includes(pc.zodiac_table)
      || pc.zodiac_table !== settings.planetary_chart_zodiac || typeof pc.first_figure !== "string" || !pc.first_figure
      || typeof pc.asc_sign !== "string" || typeof pc.asc_sign_zh !== "string" || !pc.asc_sign_zh
      || typeof settings.planetary_chart_nodes !== "boolean" || typeof settings.planetary_chart_extras !== "boolean") return null;
  const start = SIGNS.indexOf(pc.asc_sign);
  if (start < 0 || !Array.isArray(pc.houses) || pc.houses.length !== 12) return null;
  const houses = pc.houses.map(object).sort((a, b) => Number(a.house) - Number(b.house));
  if (houses.some((h, i) => h.house !== i + 1 || h.sign !== SIGNS[(start + i) % 12]
      || typeof h.sign_zh !== "string" || !h.sign_zh) || houses[0].sign_zh !== pc.asc_sign_zh) return null;
  if (!Array.isArray(pc.planets) || pc.planets.length !== BASE.length) return null;
  const rawPlanets = pc.planets;
  const placements = BASE.map((name, i) => placement(rawPlanets[i], name));
  if (settings.planetary_chart_nodes) {
    const nodes = object(pc.nodes), north = placement(nodes.north, "NorthNode");
    placements.push(north, north ? placement(nodes.south, "SouthNode", north.house) : null);
  } else if (pc.nodes != null) return null;
  if (settings.planetary_chart_extras) {
    if (!Array.isArray(pc.extras) || pc.extras.length !== EXTRAS.length) return null;
    const rawExtras = pc.extras;
    placements.push(...EXTRAS.map((name, i) => placement(rawExtras[i], name)));
  } else if (pc.extras != null) return null;
  if (placements.some((p) => !p)) return null;
  return { zodiac_table: pc.zodiac_table, first_figure: pc.first_figure, asc_sign: pc.asc_sign,
    asc_sign_zh: pc.asc_sign_zh, houses: houses as PlanetaryHouse[], placements: placements as PlanetaryPlacement[] };
}

/** Explicit request options and successful response must describe the same chart. */
export function planetaryResultMatches(reading: Record<string, unknown>, options: Record<string, unknown>): boolean {
  const settings = object(reading.settings);
  if (settings.planetary_chart != null && typeof settings.planetary_chart !== "boolean") return false;
  if (settings.planetary_chart_nodes != null && typeof settings.planetary_chart_nodes !== "boolean") return false;
  if (settings.planetary_chart_extras != null && typeof settings.planetary_chart_extras !== "boolean") return false;
  if (settings.planetary_chart_zodiac != null && (typeof settings.planetary_chart_zodiac !== "string"
      || !["classical", "planetary_alt"].includes(settings.planetary_chart_zodiac))) return false;
  const pairs = [["planetaryChart", "planetary_chart"], ["planetaryChartZodiac", "planetary_chart_zodiac"],
    ["planetaryChartNodes", "planetary_chart_nodes"], ["planetaryChartExtras", "planetary_chart_extras"]] as const;
  const defaults: Record<string, unknown> = { planetaryChart: false, planetaryChartZodiac: "classical", planetaryChartNodes: false, planetaryChartExtras: false };
  for (const [request, response] of pairs) {
    if (options[request] != null && options[request] !== (settings[response] ?? defaults[request])) return false;
  }
  if (settings.planetary_chart === true) return !!readPlanetaryChart(reading);
  return reading.planetaryChart == null;
}
