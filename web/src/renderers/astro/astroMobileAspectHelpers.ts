import {
  HOUSE_ZH_NAMES,
  PLANET_ZH,
  ZODIAC_SIGNS,
  splitDeg,
} from "./astroConstants";
import type { AspectDisplaySelection, AspectPhase } from "./astroWheelMath";
import {
  EGYPTIAN_TERMS,
  TERMS_TABLES_BY_VARIANT,
  faceAt,
  termsTableForVariant,
} from "./astroClassicalBridge";
import {
  asArray,
  asNullableRecord,
  asRecord,
  extractAstroEnvelope,
  extractRawHouses,
  extractRawObjects,
  type AstroHouseLike,
  type AstroRawObjectLike,
} from "./astroTypes";

export const SIGN_RULERS_MAP: Record<string, readonly string[]> = {
  Aries: ["Mars"],
  Taurus: ["Venus"],
  Gemini: ["Mercury"],
  Cancer: ["Moon"],
  Leo: ["Sun"],
  Virgo: ["Mercury"],
  Libra: ["Venus"],
  Scorpio: ["Mars", "Pluto"],
  Sagittarius: ["Jupiter"],
  Capricorn: ["Saturn"],
  Aquarius: ["Saturn", "Uranus"],
  Pisces: ["Jupiter", "Neptune"],
};

export const ASPECT_ZH_LABELS: Record<number, string> = {
  0: "合相",
  30: "半六合",
  45: "半刑",
  60: "六合",
  90: "刑克",
  120: "三合",
  135: "补八分",
  150: "梅花",
  180: "对分",
};

const ASPECT_NAME_TO_DEG: Record<string, number> = {
  Conjunction: 0,
  SemiSextile: 30,
  SemiSquare: 45,
  Sextile: 60,
  Square: 90,
  Trine: 120,
  Sesquiquadrate: 135,
  Quincunx: 150,
  Opposition: 180,
};

export const CORE_MATRIX_ORDER = [
  "Sun",
  "Moon",
  "Mercury",
  "Venus",
  "Mars",
  "Jupiter",
  "Saturn",
  "Uranus",
  "Neptune",
  "Pluto",
  "North Node",
  "Asc",
  "MC",
  "Chiron",
  "Dark Moon",
  "Pars Fortuna",
  "South Node",
  "Desc",
  "IC",
] as const;

const OUTER_BODIES = new Set(["Uranus", "Neptune", "Pluto", "Chiron"]);

const BODY_ALIAS: Record<string, string> = {
  ASC: "Asc",
  Ascendant: "Asc",
  DSC: "Desc",
  Dsc: "Desc",
  Descendant: "Desc",
  Midheaven: "MC",
  NorthNode: "North Node",
  SouthNode: "South Node",
  Lilith: "Dark Moon",
  Fortune: "Pars Fortuna",
  LotOfFortune: "Pars Fortuna",
};

const EXTRA_PLANET_ZH: Record<string, string> = {
  "Dark Moon": "莉莉丝",
  Chiron: "凯龙",
  "Pars Fortuna": "福点",
  "North Node": "北交",
  "South Node": "南交",
  Asc: "上升",
  MC: "中天",
  Desc: "下降",
  IC: "天底",
};

export type AspectHandedness = "右" | "左" | "成";

export interface MatrixBodyVM {
  id: string;
  zh: string;
  lon: number;
  signId: string;
  signColor: string;
}

export interface MobileAspectMatrixCell {
  rowId: string;
  colId: string;
  rowZh: string;
  colZh: string;
  aspDeg: number;
  aspectLabel: string;
  orb: number | null;
  phase: AspectPhase | null;
  compactOrb: string;
  color: string;
  handedness: AspectHandedness | null;
  pair: [string, string];
}

export interface MobileAspectMatrixVM {
  bodies: MatrixBodyVM[];
  /** Indexed by [rowIndex][colIndex] where colIndex < rowIndex. */
  cells: Array<Array<MobileAspectMatrixCell | null>>;
  aspectCount: number;
  hasAspectSource: boolean;
}

export interface FocusedPlanetAspectRow {
  key: string;
  targetId: string;
  targetZh: string;
  targetGlyph: string;
  targetSignColor: string;
  aspDeg: number;
  aspectLabel: string;
  handedness: AspectHandedness | null;
  phase: AspectPhase | null;
  phaseLabel: "正合" | "入相" | "出相" | null;
  orb: number | null;
  orbText: string;
  compactOrb: string;
  color: string;
  pair: [string, string];
}

export interface FocusedPlanetReportVM {
  id: string;
  zh: string;
  lon: number | null;
  signId: string | null;
  signZh: string | null;
  signColor: string;
  deg: number | null;
  min: number | null;
  coordText: string;
  houseNum: number | null;
  houseName: string | null;
  isRetrograde: boolean;
  ruledHouses: number[];
  termRuler: string | null;
  termRulerZh: string | null;
  decanRuler: string | null;
  decanRulerZh: string | null;
  hasAspectSource: boolean;
  aspects: FocusedPlanetAspectRow[];
}

export interface RawAspectEdge {
  p1: string;
  p2: string;
  aspDeg: number;
  orb: number | null;
  phaseFromP1: AspectPhase | null;
}

export interface ExtractedBodyEntry {
  id: string;
  lon: number;
  raw: AstroRawObjectLike;
}

export function normalizeAstroBodyId(raw: unknown): string {
  const s = String(raw ?? "").trim();
  return BODY_ALIAS[s] || s;
}

export function astroBodyLabelZh(id: string): string {
  const canonical = normalizeAstroBodyId(id);
  return EXTRA_PLANET_ZH[canonical] || PLANET_ZH[canonical] || canonical;
}

/**
 * Determine Dexter ("右") / Sinister ("左") / Mutual ("成") handedness for two ecliptic longitudes.
 */
export function resolveAspectHandedness(
  lonA: number,
  lonB: number,
  aspDeg: number,
): AspectHandedness {
  if (aspDeg === 0 || aspDeg === 180) return "成";
  const fwd = (((lonB - lonA) % 360) + 360) % 360;
  return fwd > 180 ? "右" : "左";
}

/**
 * Format compact orb string matching mobile triangular aspect matrix cells (e.g. "0°34′A", "4°36′S").
 */
export function formatCompactOrb(
  orb: number | null | undefined,
  phase?: AspectPhase | null,
): string {
  if (typeof orb !== "number" || !Number.isFinite(orb)) return "";
  const [deg, min] = splitDeg(Math.abs(orb));
  const suffix =
    phase === "Applicative"
      ? "A"
      : phase === "Separative"
        ? "S"
        : phase === "Exact"
          ? "E"
          : "";
  return `${deg}°${String(min).padStart(2, "0")}′${suffix}`;
}

export function normLon(lon: number): number {
  return ((lon % 360) + 360) % 360;
}

export function extractChartObjectsAndAxes(
  chartData: unknown,
  options?: { synthesizeHouseAxes?: boolean },
): {
  bodyMap: Map<string, ExtractedBodyEntry>;
  houses: AstroHouseLike[];
} {
  const { result: r, chart: c } = extractAstroEnvelope(chartData);
  const houses = extractRawHouses(r, c);
  const rawObjects = extractRawObjects(r, c);
  const rawLots = asArray(r.lots).filter(
    (item): item is AstroRawObjectLike => Boolean(item && typeof item === "object"),
  );

  const bodyMap = new Map<string, ExtractedBodyEntry>();
  const upsert = (idRaw: unknown, item: AstroRawObjectLike) => {
    const id = normalizeAstroBodyId(idRaw);
    if (!id || typeof item.lon !== "number" || !Number.isFinite(item.lon)) return;
    if (!bodyMap.has(id)) {
      bodyMap.set(id, { id, lon: normLon(item.lon), raw: item });
    }
  };

  for (const o of rawObjects) upsert(o.id || o.name, o);
  for (const lot of rawLots) upsert(lot.id || lot.name, lot);

  const synth = options?.synthesizeHouseAxes === true;
  const cAxes = asRecord(c.axes);
  const rAxes = asRecord(r.axes);
  const axisLon = (key: string) => asRecord(cAxes[key]).lon ?? asRecord(rAxes[key]).lon;
  const axisSources = [
    ["Asc", axisLon("Asc") ?? asRecord(c.asc).lon ?? (synth ? houses[0]?.lon : undefined)],
    ["MC", axisLon("MC") ?? (synth ? houses[9]?.lon : undefined)],
    ["Desc", axisLon("Desc") ?? (synth ? houses[6]?.lon : undefined)],
    ["IC", axisLon("IC") ?? (synth ? houses[3]?.lon : undefined)],
  ] as const;

  for (const [axisId, lon] of axisSources) {
    if (!bodyMap.has(axisId) && typeof lon === "number" && Number.isFinite(lon)) {
      const normalized = normLon(lon);
      bodyMap.set(axisId, { id: axisId, lon: normalized, raw: { id: axisId, lon: normalized } });
    }
  }
  return { bodyMap, houses };
}

export function phasePriority(phase: AspectPhase | null): number {
  if (phase === "Exact") return 0;
  if (phase === "Applicative") return 1;
  if (phase === "Separative") return 2;
  return 3;
}

export function extractAspectEdges(
  chartData: unknown,
  aspectSelection?: AspectDisplaySelection,
): { hasSource: boolean; edges: RawAspectEdge[] } {
  const { result: r, chart: c } = extractAstroEnvelope(chartData);
  const cAspects = asNullableRecord(c.aspects);
  const rAspectsObj = asNullableRecord(r.aspects);
  const rawAspectMap =
    c.normalAsp ??
    r.normalAsp ??
    cAspects?.normalAsp ??
    rAspectsObj?.normalAsp ??
    (Array.isArray(r.aspects) ? r.aspects : rAspectsObj);

  if (!rawAspectMap) {
    return { hasSource: false, edges: [] };
  }

  const edges: RawAspectEdge[] = [];
  const acceptAspect = (p1: string, p2: string, aspDeg: number) => {
    if (!Number.isFinite(aspDeg)) return false;
    if (!aspectSelection) return true;
    if (!aspectSelection.enabled.includes(`Asp${aspDeg}`)) return false;
    if (!aspectSelection.includeOuter && OUTER_BODIES.has(p1) && OUTER_BODIES.has(p2)) return false;
    return true;
  };

  if (Array.isArray(rawAspectMap)) {
    for (const rawAsp of rawAspectMap) {
      const asp = asRecord(rawAsp);
      const p1 = normalizeAstroBodyId(asp.p1 || asp.planet1);
      const p2 = normalizeAstroBodyId(asp.p2 || asp.planet2);
      const type = String(asp.type || asp.aspect || "");
      const deg = Number(asp.aspectDeg ?? asp.deg ?? asp.asp ?? ASPECT_NAME_TO_DEG[type]);
      if (!p1 || !p2 || !acceptAspect(p1, p2, deg)) continue;
      const rawOrb = typeof asp.delta === "number" ? asp.delta : typeof asp.orb === "number" ? asp.orb : null;
      const orb = rawOrb !== null && Number.isFinite(rawOrb) ? Math.abs(rawOrb) : null;
      const phase =
        asp.phase === "Exact" || asp.phase === "Applicative" || asp.phase === "Separative" || asp.phase === "None"
          ? asp.phase
          : null;
      edges.push({ p1, p2, aspDeg: deg, orb, phaseFromP1: phase });
    }
    return { hasSource: true, edges };
  }

  if (typeof rawAspectMap === "object") {
    const bucketDefs: Array<[string, AspectPhase]> = [
      ["Exact", "Exact"],
      ["Applicative", "Applicative"],
      ["Separative", "Separative"],
      ["None", "None"],
      ["Obvious", "None"],
    ];
    for (const [rawP1, rawObj] of Object.entries(asRecord(rawAspectMap))) {
      if (!rawObj || typeof rawObj !== "object") continue;
      const obj = asRecord(rawObj);
      const p1 = normalizeAstroBodyId(rawP1);
      for (const [bucketKey, phase] of bucketDefs) {
        const list = asArray(obj[bucketKey]);
        for (const rawAsp of list) {
          const asp = asRecord(rawAsp);
          const p2 = normalizeAstroBodyId(asp.id || asp.target || asp.p2);
          const deg = Number(asp.asp ?? asp.deg ?? asp.aspectDeg);
          if (!p1 || !p2 || !acceptAspect(p1, p2, deg)) continue;
          const rawOrb = typeof asp.delta === "number" ? asp.delta : typeof asp.orb === "number" ? asp.orb : null;
          const orb = rawOrb !== null && Number.isFinite(rawOrb) ? Math.abs(rawOrb) : null;
          edges.push({ p1, p2, aspDeg: deg, orb, phaseFromP1: phase });
        }
      }
    }
    return { hasSource: true, edges };
  }

  return { hasSource: false, edges: [] };
}

export function visibleBodyAllowed(id: string, visibleStars?: string[]): boolean {
  if (!Array.isArray(visibleStars) || visibleStars.length === 0) return true;
  if (id === "Asc" || id === "MC") return visibleStars.includes(id) || true;
  return visibleStars.some((entry) => normalizeAstroBodyId(entry) === id);
}

function capitalizePlanet(name: string | null | undefined): string | null {
  if (!name) return null;
  const s = String(name).trim();
  if (!s) return null;
  return s[0].toUpperCase() + s.slice(1).toLowerCase();
}

export function resolveClassicalTermAndDecan(
  lon: number,
  chartData: unknown,
  settings?: unknown,
): { termRuler: string | null; decanRuler: string | null } {
  const norm = normLon(lon);
  const signIdx = Math.floor(norm / 30) % 12;
  const signId = ZODIAC_SIGNS[signIdx]?.id;
  const withinDeg = norm % 30;
  const { result: r, chart: c, params } = extractAstroEnvelope(chartData);
  const settingsRec = asRecord(settings);
  const isDiurnal =
    typeof c.isDiurnal === "boolean" ? c.isDiurnal : typeof r.isDiurnal === "boolean" ? r.isDiurnal : true;
  const variant = params.termsVariant ?? settingsRec.termsVariant ?? 0;

  let termRuler: string | null = null;
  try {
    const termsTable = termsTableForVariant(
      variant,
      isDiurnal,
      TERMS_TABLES_BY_VARIANT,
      EGYPTIAN_TERMS,
      params,
    );
    const segs = (termsTable && signId ? termsTable[signId] : null) || [];
    for (const seg of segs) {
      if (Array.isArray(seg) && withinDeg >= seg[1] && withinDeg < seg[2]) {
        termRuler = capitalizePlanet(seg[0]);
        break;
      }
    }
    if (!termRuler && segs.length > 0) {
      termRuler = capitalizePlanet(segs[segs.length - 1]?.[0]);
    }
  } catch {
    termRuler = null;
  }

  let decanRuler: string | null = null;
  try {
    const face = faceAt(norm);
    decanRuler = capitalizePlanet(face?.ruler);
  } catch {
    decanRuler = null;
  }

  return { termRuler, decanRuler };
}

export function phaseLabelZh(phase: AspectPhase | null): "正合" | "入相" | "出相" | null {
  if (phase === "Exact") return "正合";
  if (phase === "Applicative") return "入相";
  if (phase === "Separative") return "出相";
  return null;
}

export function resolveHouseNameZh(houseNum: number | null): string | null {
  return houseNum !== null ? HOUSE_ZH_NAMES[houseNum] || `第${houseNum}宫` : null;
}
