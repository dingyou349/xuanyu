import { object } from "../../utils/resultValue";

const PLANETS = ["Sun", "Moon", "Venus", "Mercury", "Saturn", "Jupiter", "Mars", "NorthNode", "SouthNode"] as const;
const isHouse = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 12;
const angle = (n: unknown, max = 360): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= max;

function readNineHouses(value: unknown): Record<string, number> | null {
  const placement = object(value);
  if (Object.keys(placement).length !== PLANETS.length || !PLANETS.every((name) => isHouse(placement[name]))) return null;
  return placement as Record<string, number>;
}

export function readByTwelves(reading: Record<string, unknown>): Record<string, number> | null {
  return readNineHouses(reading.planetPlacementByTwelves);
}
export function readRealPlacement(reading: Record<string, unknown>): Record<string, number> | null {
  return readNineHouses(reading.planetPlacementReal);
}
function figurePlacement(value: unknown): boolean {
  const placement = object(value);
  return Object.keys(placement).length === PLANETS.length && PLANETS.every((name) =>
    Array.isArray(placement[name]) && (placement[name] as unknown[]).every(isHouse));
}
/** The reference can calculate cusps but fail to calculate a body's longitude. */
export function realProjectionFallsBack(reading: Record<string, unknown>): boolean {
  const settings = object(reading.settings);
  return settings.house_projection === "real_ephemeris" && settings.real_chart_requested === true
    && typeof settings.real_chart_available === "boolean" && reading.planetPlacementReal == null
    && reading.realChart == null && figurePlacement(reading.planetPlacement);
}
function realChartValid(value: unknown, houseSystem: unknown): boolean {
  const chart = object(value);
  return angle(chart.asc_lon) && angle(chart.mc_lon) && Array.isArray(chart.cusps)
    && chart.cusps.length === 12 && chart.cusps.every((c: unknown) => angle(c))
    && (houseSystem === "quadrant" ? chart.quadrant_system === "regiomontanus" : chart.quadrant_system === null);
}
function realAscValid(value: unknown, houseSystem: unknown): boolean {
  const asc = object(value), signs = Array.isArray(asc.signs) ? asc.signs : [];
  return asc.asc_source === "real_chart" && angle(asc.asc_lon) && angle(asc.asc_deg_in_sign, 30)
    && asc.figure === null && asc.from_real_chart === true && asc.degenerate_to_whole_sign === false
    && asc.house_system === houseSystem
    && (houseSystem === "quadrant" ? asc.quadrant_system === "regiomontanus" : asc.quadrant_system === null)
    && signs.length === 12 && signs.every((s: unknown, i: number) => {
      const h = object(s);
      return h.house === i + 1 && typeof h.sign === "string" && !!h.sign && angle(h.cusp_lon) && angle(h.cusp_deg_in_sign, 30);
    });
}

/** Do not attribute stale, partial or contradictory calculations to a request. */
export function projectionResultMatches(reading: Record<string, unknown>, options: Record<string, unknown>): boolean {
  const settings = object(reading.settings), projection = settings.house_projection;
  if (projection != null && (typeof projection !== "string" || !["sequential", "astro_from_chart", "astro_bytwelves", "real_ephemeris"].includes(projection))) return false;
  if (options.houseProjection != null && options.houseProjection !== projection) return false;
  if (options.ascSource != null && options.ascSource !== settings.asc_source) return false;
  if (options.houseSystem != null && options.houseSystem !== settings.house_system) return false;
  if (projection === "astro_bytwelves" ? !readByTwelves(reading) : reading.planetPlacementByTwelves != null) return false;
  const realRequested = settings.asc_source === "real_chart" || projection === "real_ephemeris";
  if (!realRequested) return reading.planetPlacementReal == null && reading.realChart == null && settings.real_chart_requested !== true;
  if (settings.real_chart_requested !== true || typeof settings.real_chart_available !== "boolean") return false;
  const er = object(reading.astroErection);
  if (settings.real_chart_available === false) {
    if (reading.planetPlacementReal != null || reading.realChart != null) return false;
    if (settings.asc_source === "real_chart" && (er.asc_source !== "h1_figure" || er.real_chart_requested !== true || typeof er.real_chart_unavailable !== "string")) return false;
    return projection !== "real_ephemeris" || realProjectionFallsBack(reading);
  }
  if (settings.asc_source === "real_chart" && !realAscValid(er, settings.house_system)) return false;
  if (projection === "real_ephemeris") {
    if (realProjectionFallsBack(reading)) return true;
    if (!readRealPlacement(reading) || !realChartValid(reading.realChart, settings.house_system)) return false;
    const rc = object(reading.realChart);
    if (settings.asc_source === "real_chart" && Math.abs(Number(rc.asc_lon) - Number(er.asc_lon)) > 1e-7) return false;
  } else if (reading.planetPlacementReal != null || reading.realChart != null) return false;
  return true;
}
