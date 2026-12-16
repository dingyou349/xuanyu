import { partnerFromChartParams } from "../../platform/relative/relativeMobile";
import DateTime from "../../platform/mundane/nativeDateTime";
import { chartZoneCurrentCivil } from "../astro/astroOriginalRadixParams";
import { PLANET_ZH } from "../astro/astroConstants";
import { URANIAN_DIAL_BASES } from "../../ai/original/astro/UranianDialStyle";
import * as AstroText from "../astroClassical/astroText.js";
import { pairKey } from "../astroClassical/uranianMeanings.js";

export type UranianRecord = Record<string, unknown>;
export type UranianPoint = { id: string; lon: number; speed?: number | null };
export type UranianRing = { key: string; label: string; points: UranianPoint[]; synastry?: boolean };
export type UranianReadout = { kind: string; id?: string; a?: string; b?: string; sep: number; ring: string; cross?: boolean };
export type DeclinationContact = { a: string; b: string; decA: number; decB: number; delta: number };
export type UranianLoad = { key: string; points?: UranianPoint[]; error?: string; warning?: string; target?: string; progressedDate?: string };
export type UranianPerson = { id: string; label: string; source: "current" | "library" };
export type SynLoad = { key: string; points?: UranianPoint[]; params?: UranianRecord; error?: string; warning?: string };
export type DirectionRow = { a: string; b: string | null; arc: number; age: number; type: string; due: boolean; fold?: string };
export type DirectionSort = { column: "arc" | "age"; ascending: boolean };
export type UranianTabId = "reading" | "midpoint" | "solararc" | "contact" | "rectify" | "tnp";
export type MidpointTreeRow = { a: string; b: string; sep: number };
export type MidpointListRow = { a: string; b: string; lon: number };
export type PlanetaryPictureRow = { a: string; b: string; c: string; d: string; sep: number };
export type MirrorContactRow = { a: string; b: string; sep: number };
export type FormulaHit = { kind: string; a: string; b?: string; sep: number };
export type FormulaResult =
  | { ok: true; lon: number; hits: FormulaHit[] }
  | { ok: false; error?: string };
export type SchoolOption = { value: string; label: string };
export type SchoolComparisonRow = { k: string; classic: string; pure: string; uranian: string; cosmo: string };

export interface UranianDavisonData {
  points: UranianRecord[];
  angles?: Record<string, unknown>;
  errors?: unknown[];
}

export interface UranianDeclinationData {
  decls?: Record<string, unknown>;
  parallel?: DeclinationContact[];
  contraParallel?: DeclinationContact[];
}

export interface UranianQuantResult {
  midpoints?: unknown[];
  tnp?: UranianRecord[];
  houseFrames?: { eastPoint?: unknown; vertex?: unknown };
  declination?: UranianDeclinationData;
  davison?: UranianDavisonData;
  davisonError?: string;
}

export type QuantLoad = { key: string; result?: UranianQuantResult; error?: string; davisonError?: string };

export interface UranianDisplayState {
  dialStyle: string;
  dialBase: number;
  showTnp: boolean;
  orb: number;
  showPicture: boolean;
  showTransit: boolean;
  showSolarArc: boolean;
  showProgressed: boolean;
  onlyPersonal: boolean;
  saKey: string;
  showPlanetPicture: boolean;
  showMidpointList: boolean;
  showAntiscia: boolean;
  openPanels: string[];
  activeRightTab: string;
  school: string;
  crossPointer: boolean;
  orbPersonal: number;
  showHouseFrames: boolean;
  showDeclination: boolean;
  strictFactors: boolean;
  showComposite: boolean;
  showDavison: boolean;
  showEastPoint: boolean;
  showVertex: boolean;
  extendedAxes: boolean;
  cosmogram: boolean;
  showSumPoints: boolean;
  showArcOpenings: boolean;
  showDiffList: boolean;
  diffTargetAge: number;
  synastryPeople: string[];
  rectifyEvents: unknown[];
  formula: string;
  focusFactor: string;
  mpCoord?: string;
  [key: string]: unknown;
}

export const BODY_IDS = new Set([
  "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
  "Uranus", "Neptune", "Pluto", "North Node", "South Node", "Asc", "MC",
]);
export const TNP_IDS = new Set(["Cupido", "Hades", "Zeus", "Kronos", "Apollon", "Admetos", "Vulcanus", "Poseidon"]);
export const BASES = URANIAN_DIAL_BASES as number[];
export const uranianName = (id?: string): string =>
  id ? ((AstroText.AstroMsgCN as Record<string, string>)[id] || PLANET_ZH[id] || id) : "";
const IMPORTANT_MIDPOINTS = new Set([pairKey("Sun", "Moon"), pairKey("Asc", "MC")]);
export const isImportantMidpoint = (row: { a: string; b: string }): boolean =>
  IMPORTANT_MIDPOINTS.has(pairKey(row.a, row.b));

export function isRecord(value: unknown): value is UranianRecord {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

export function validLon(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function validDeclinationContact(value: unknown): value is DeclinationContact {
  if (!isRecord(value)) return false;
  return typeof value.a === "string" && typeof value.b === "string" &&
    validLon(value.decA) && validLon(value.decB) && validLon(value.delta);
}

export function validTnpRows(value: unknown): value is Array<{ id: string; lon: number; lonspeed?: unknown }> {
  return Array.isArray(value) && value.every(
    (point) => isRecord(point) && typeof point.id === "string" && validLon(point.lon),
  );
}

// The reference permits individual ephemeris failures. Keep the returned
// points usable, but disclose when the requested school lacks some of them.
export function tnpWarning(rows: unknown, school: string): string {
  if (school === "cosmo") return "";
  const list = Array.isArray(rows) ? rows : [];
  const present = new Set(list.map((point) => (isRecord(point) && typeof point.id === "string" ? point.id : "")));
  const missing = [...TNP_IDS].filter((id) => !present.has(id)).length;
  return missing ? `虚星不完整（缺少 ${missing} 项）` : "";
}

// Live dial settings own these keys. Remove both levels before applying them,
// so omitted default options cannot leak back in when the bridge flattens
// params.options. Other chart settings keep the bridge's original precedence.
export function germanyChartParams(params: UranianRecord): UranianRecord {
  const { options, ...top } = params || {};
  const values: UranianRecord = { ...(isRecord(options) ? options : {}), ...top };
  for (const key of ["school", "orb", "personalOrb", "frames", "declination", "strictFactors", "mpCoord", "davison"]) {
    delete values[key];
  }
  return values;
}

/** The reference dial accepts only its selected planets, Asc/MC and TNP points. */
export function pointsFrom(chart: unknown, tnp: unknown[], includeAries: boolean): UranianPoint[] {
  const root = isRecord(chart) ? chart : {};
  const result = isRecord(root.result) ? root.result : root;
  const inner = isRecord(result.chart) ? result.chart : result;
  const rows = [
    ...(Array.isArray(inner.objects) ? inner.objects : []),
    ...(Array.isArray(inner.angles) ? inner.angles : []),
  ];
  const seen = new Set<string>();
  const out: UranianPoint[] = [];
  const add = (row: unknown, allowed: Set<string>) => {
    if (!isRecord(row) || typeof row.id !== "string" || !allowed.has(row.id) || seen.has(row.id) || !validLon(row.lon)) {
      return;
    }
    seen.add(row.id);
    // Keep the source precision: the dial math folds longitudes itself, and
    // normalizing here changes the order of near-equal planetary pictures.
    out.push({
      id: row.id,
      lon: row.lon,
      speed: validLon(row.lonspeed) ? row.lonspeed : null,
    });
  };
  rows.forEach((row) => add(row, BODY_IDS));
  tnp.forEach((row) => add(row, TNP_IDS));
  if (includeAries && out.some((p) => BODY_IDS.has(p.id))) out.push({ id: "AriesPoint", lon: 0 });
  return out;
}

export function baseLabel(base: number): string {
  const totalSec = Math.round(base * 3600);
  const degrees = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return `H${Math.round(360 / base)} ${degrees}°${minutes || seconds ? `${minutes}′` : ""}${seconds ? `${seconds}″` : ""}`;
}

export function currentInput(zone: string): string {
  const value = chartZoneCurrentCivil(new Date(), zone);
  return `${value.date}T${value.time.slice(0, 5)}`;
}

// The original computes age from the chart's civil Julian day and its zone,
// rather than interpreting birth in the browser's local time zone.
export function currentAgeForRadix(radix: { hasBirth: boolean; params: UranianRecord }): number | null {
  if (!radix.hasBirth) return null;
  const { date, time, zone } = radix.params;
  try { chartZoneCurrentCivil(new Date(0), String(zone)); } catch { return null; }
  const birth = new DateTime().setZone(String(zone));
  if (!birth.parse(`${date} ${time}`)) return null;
  const jd = birth.calcJdn().jd;
  if (jd === null || !Number.isFinite(jd)) return null;
  const years = (Date.now() - (jd - 2440587.5) * 86400000) / (86400000 * 365.2422);
  return Math.max(0, Math.round(years * 10) / 10);
}

// Explicit transit coordinates are decimal degrees in the reference UI.
// Encode seconds so the common bridge does not round them to whole minutes.
export function transitCoordinate(value: number, latitude: boolean): string | number {
  if (Math.abs(value) > (latitude ? 90 : 180)) return value;
  const microseconds = Math.round(Math.abs(value) * 3_600_000_000);
  const degrees = Math.floor(microseconds / 3_600_000_000);
  const minutes = Math.floor((microseconds % 3_600_000_000) / 60_000_000);
  const seconds = ((microseconds % 60_000_000) / 1_000_000).toFixed(6).replace(/\.?0+$/, "").padStart(2, "0");
  const direction = latitude ? (value < 0 ? "s" : "n") : (value < 0 ? "w" : "e");
  return `${degrees}${direction}${String(minutes).padStart(2, "0")}:${seconds}`;
}

export function partnerParams(chart: unknown): UranianRecord {
  const source = isRecord(chart) && isRecord(chart.params) ? chart.params : {};
  const input: UranianRecord = { ...(isRecord(source.options) ? source.options : {}), ...source };
  const birth = partnerFromChartParams(input);
  if (!birth) throw new Error("该命盘缺少有效出生日期、时间、时区或经纬度");
  // Preserve explicit DMS seconds for the original endpoint. Numeric profile
  // coordinates are converted by the shared request bridge to its minute rule.
  const result: UranianRecord = {
    ...birth,
    lat: input.lat ?? input.latitude,
    lon: input.lon ?? input.longitude,
    latitude: input.latitude ?? input.lat,
    longitude: input.longitude ?? input.lon,
  };
  for (const key of [
    "gender", "hsys", "zodiacal", "siderealAyanamsa", "userAyanT0", "userAyanDeg",
    "ayanamsa", "westNodeType", "guolaoNodeType", "topocentricMoon", "southchart",
    "termsVariant", "triplicity", "lotReversal", "sectBuffer", "lotsDocReverse",
  ]) {
    if (input[key] !== undefined) result[key] = input[key];
  }
  return result;
}
