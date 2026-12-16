/**
 * 合盘（relativechart）未尽诸法 · 原版纯算法 TS 端口（非逐字 JS 副本）。
 *
 * 原版来源：
 *   astropy/astrostudy/helper.py              —— relativeSpaceTime.ts
 *   astropy/astrostudy/astroextra.py          —— score_relative_comp
 *   astropy/astrostudy/germany/midpoint.py    —— MidPoint.getMidpoints
 *   astropy/astrostudy/modern/chartcomp.py    —— antiAtoB / cantiAtoB / midpointAtoB / 相位
 *   astropy/astrostudy/modern/chartcomposite.py —— 逐因子短弧中点
 */
import { sameValue, tieSort } from "./stableOrder.js";
import {
  convertLatStrToDegree,
  convertLonStrToDegree,
  middleDate,
  middleSpace,
  pyRoundDigits,
  pyTrunc,
  type MiddleDateResult,
  type MiddleSpaceResult,
} from "./relativeSpaceTime";

export {
  convertLatStrToDegree,
  convertLonStrToDegree,
  middleDate,
  middleSpace,
  type MiddleDateResult,
  type MiddleSpaceResult,
};

// ───────────────────────── astroextra.py：关系量化评分 ─────────────────────────
const RELATIVE_ASPECT_WEIGHT: Record<number, number> = { 0: 6, 60: 3, 90: -4, 120: 4, 180: -5 };
const CROSS_ASPECT_ORB = 1;
const RELATIVE_BODY_WEIGHT_DEFAULT = 0.1;
const RELATIVE_BODY_WEIGHT: Record<string, number> = {
  Sun: 1.0, Moon: 1.0, Mercury: 1.0, Venus: 1.0, Mars: 1.0, Jupiter: 1.0, Saturn: 1.0,
  Asc: 1.0, Desc: 1.0, MC: 1.0, IC: 1.0,
  Uranus: 0.6, Neptune: 0.6, Pluto: 0.6,
  Juno: 0.5,
  "North Node": 0.4, "South Node": 0.4,
  Ceres: 0.2, Pallas: 0.2, Vesta: 0.2, Pholus: 0.2, Chiron: 0.2,
  "Dark Moon": 0.1, "Purple Clouds": 0.1, Syzygy: 0.1, "Pars Fortuna": 0.1,
  Intp_Apog: 0.1, Intp_Perg: 0.1,
};

export interface RelativeScoreItem {
  a: string;
  b: string;
  aspect: number;
  orb: number;
  impact: number;
  direction: string;
}

export interface RelativeScoreResult {
  score: number;
  aspects: RelativeScoreItem[];
  highlights: RelativeScoreItem[];
  challenges: RelativeScoreItem[];
}

interface CompAspectEntry {
  id?: string;
  idB?: string;
  obj?: string;
  aspect?: unknown;
  orb?: unknown;
  delta?: unknown;
}

interface CompAspectRow {
  id: string;
  objects?: CompAspectEntry[];
}

export interface RelativeCompInput {
  crossOrb?: unknown;
  outToInAsp?: CompAspectRow[];
  inToOutAsp?: CompAspectRow[];
  [key: string]: unknown;
}

function safeFloat(value: unknown, fallback: number): number {
  const n = typeof value === "string" ? Number(value.trim() === "" ? NaN : value) : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function scoreRelativeComp(
  comp: RelativeCompInput | null | undefined,
  bodyWeight?: Record<string, number>,
): RelativeScoreResult {
  const weights = bodyWeight === undefined ? RELATIVE_BODY_WEIGHT : bodyWeight;
  const crossOrb = safeFloat(comp?.crossOrb, CROSS_ASPECT_ORB) || CROSS_ASPECT_ORB;
  const bw = (name: string) => (weights[name] !== undefined ? weights[name] : RELATIVE_BODY_WEIGHT_DEFAULT);
  let score = 50;
  const highlights: RelativeScoreItem[] = [];
  const challenges: RelativeScoreItem[] = [];
  const flat: RelativeScoreItem[] = [];
  const seen = new Set<string>();
  for (const groupKey of ["outToInAsp", "inToOutAsp"] as const) {
    const groupRows = Array.isArray(comp?.[groupKey]) ? (comp![groupKey] as CompAspectRow[]) : [];
    for (const row of groupRows) {
      const key = row.id;
      for (const asp of (row.objects || [])) {
        const deg = pyTrunc(asp.aspect !== undefined ? Number(asp.aspect) : -999);
        const weight = RELATIVE_ASPECT_WEIGHT[deg] !== undefined ? RELATIVE_ASPECT_WEIGHT[deg] : 0;
        const bId = asp.id || asp.idB || asp.obj || "";
        const pair = groupKey === "outToInAsp" ? [key, bId, deg] : [bId, key, deg];
        const pairKey = JSON.stringify(pair);
        if (seen.has(pairKey)) continue;
        seen.add(pairKey);
        const orb = safeFloat(asp.orb !== undefined ? asp.orb : (asp.delta !== undefined ? asp.delta : 0), 0);
        const bodyMult = bw(key) * bw(bId);
        const impact = weight * bodyMult * Math.max(0.2, 1.0 - Math.min(orb, crossOrb) / crossOrb);
        score += impact;
        const item: RelativeScoreItem = { a: key, b: bId, aspect: deg, orb, impact, direction: groupKey };
        flat.push(item);
        if (impact > 0) highlights.push(item);
        else if (impact < 0) challenges.push(item);
      }
    }
  }
  const byImpactDesc = (x: RelativeScoreItem, y: RelativeScoreItem) => Math.abs(y.impact) - Math.abs(x.impact);
  return {
    score: Math.max(0, Math.min(100, pyRoundDigits(score, 1))),
    aspects: flat.toSorted(byImpactDesc).slice(0, 80),
    highlights: highlights.toSorted((x, y) => y.impact - x.impact).slice(0, 20),
    challenges: challenges.toSorted((x, y) => x.impact - y.impact).slice(0, 20),
  };
}

// ───────────────────────── germany/midpoint.py：中点表（合盘历史路径） ─────────────────────────
const MIDPOINT_FACTOR_IDS: string[] = [
  "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
  "North Node", "South Node", "Uranus", "Neptune", "Pluto",
  "Dark Moon", "Purple Clouds",
];
const LIST_SIGNS = [
  "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
  "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
];

export interface ChartPoint {
  id: string;
  lon: number;
}
export interface MidpointRow {
  lon: number;
  signlon: number;
  sign: string;
  idA: string;
  idB: string;
}

export function originalMidpoints(factors: ChartPoint[]): MidpointRow[] {
  const byId = new Map<string, ChartPoint>();
  for (const factor of factors) byId.set(factor.id, { id: factor.id, lon: pyMod360(factor.lon) });
  const objs = MIDPOINT_FACTOR_IDS.filter((id) => byId.has(id)).map((id) => byId.get(id)!);
  const middegrees = new Set<number>();
  const mids: MidpointRow[] = [];
  for (const objA of objs) {
    for (const objB of objs) {
      if (objA.id === objB.id) continue;
      let mid = (objA.lon + objB.lon) / 2.0;
      const gap = Math.abs(mid - objA.lon);
      if (sameValue(gap, 90)) mid = Math.min(mid % 360, (mid + 180) % 360);
      else if (gap > 90) mid = (mid + 180) % 360;
      if (middegrees.has(mid)) continue;
      const sigidx = Math.trunc(mid / 30);
      mids.push({ lon: mid, signlon: mid % 30, sign: LIST_SIGNS[sigidx]!, idA: objA.id, idB: objB.id });
      middegrees.add(mid);
    }
  }
  return tieSort(mids, (row: MidpointRow) => row.lon);
}

// ───────────────────────── modern/chartcomp.py：相位/映点/反映点/中点接触 ─────────────────────────
function pyMod360(value: number): number {
  const r = value % 360;
  return r < 0 ? r + 360 : r;
}
function antisciaPointLon(lon: number): number {
  return pyMod360((360 - lon) + 180);
}
function cantisciaPointLon(lon: number): number {
  return pyMod360(360 - lon);
}
function shortestDelta(a: number, b: number): number {
  let delta = Math.abs(a - b);
  if (delta > 180) delta = 360 - delta;
  return delta;
}

export interface AspectRow {
  id: string;
  objects: { id: string; aspect: number; delta: number }[];
}

export function aspectRows(targets: ChartPoint[], others: ChartPoint[]): AspectRow[] {
  const res: AspectRow[] = [];
  for (const target of targets) {
    const found: AspectRow["objects"] = [];
    const targetLon = pyMod360(target.lon);
    for (const other of others) {
      const delta = shortestDelta(targetLon, pyMod360(other.lon));
      let aspect = -1;
      let out = delta;
      if (delta < CROSS_ASPECT_ORB) aspect = 0;
      else if (Math.abs(delta - 60) < CROSS_ASPECT_ORB) { aspect = 60; out = Math.abs(delta - 60); }
      else if (Math.abs(delta - 90) < CROSS_ASPECT_ORB) { aspect = 90; out = Math.abs(delta - 90); }
      else if (Math.abs(delta - 120) < CROSS_ASPECT_ORB) { aspect = 120; out = Math.abs(delta - 120); }
      else if (Math.abs(delta - 180) < CROSS_ASPECT_ORB) { aspect = 180; out = Math.abs(delta - 180); }
      if (aspect >= 0) found.push({ id: other.id, aspect, delta: out });
    }
    res.push({ id: target.id, objects: found });
  }
  return res;
}

export interface AntisciaContact {
  idA: string;
  idB: string;
  delta: number;
}

export function antiContacts(objsA: ChartPoint[], objsB: ChartPoint[], contra: boolean): AntisciaContact[] {
  const res: AntisciaContact[] = [];
  for (const objA of objsA) {
    const lonA = pyMod360(objA.lon);
    for (const objB of objsB) {
      if (objA.id === objB.id) continue;
      const lonB = pyMod360(objB.lon);
      const point = contra ? cantisciaPointLon(lonB) : antisciaPointLon(lonB);
      const delta = shortestDelta(lonA, point);
      if (delta < 1) res.push({ idA: objA.id, idB: objB.id, delta });
    }
  }
  return res;
}

export interface MidpointContact {
  midpoint: MidpointRow;
  delta: number;
  aspect: number;
}

export function midpointContacts(targets: ChartPoint[], factorSource: ChartPoint[]): Record<string, MidpointContact[]> {
  const mids = originalMidpoints(factorSource);
  const asps: Record<string, MidpointContact[]> = {};
  for (const obj of targets) {
    const rows: MidpointContact[] = [];
    const targetLon = pyMod360(obj.lon);
    for (const mid of mids) {
      let delta = Math.abs(targetLon - mid.lon);
      if (delta > 180) delta = 360 - delta;
      if (delta < 1) {
        rows.push({ midpoint: mid, delta, aspect: 0 });
      } else if (Math.abs(delta - 90) < 1 || Math.abs(delta - 270) < 1) {
        let tmpdelta = Math.abs(delta - 90);
        if (tmpdelta > 1) tmpdelta = Math.abs(delta - 270);
        rows.push({ midpoint: mid, delta: tmpdelta, aspect: 90 });
      } else if (Math.abs(delta - 180) < 1) {
        rows.push({ midpoint: mid, delta: Math.abs(delta - 180), aspect: 180 });
      }
    }
    asps[obj.id] = rows;
  }
  return asps;
}

// ───────────────────────── modern/chartcomposite.py：组合盘逐因子短弧中点 ─────────────────────────
const ANGLE_IDS = ["Asc", "Desc", "MC", "IC"];
export function compositeOfCharts(ptsA: ChartPoint[], ptsB: ChartPoint[]): ChartPoint[] {
  const byIdB = new Map<string, ChartPoint>();
  for (const point of ptsB) byIdB.set(point.id, point);
  const out: ChartPoint[] = [];
  for (const point of ptsA) {
    const other = byIdB.get(point.id);
    if (!other) continue;
    if (ANGLE_IDS.includes(point.id) !== ANGLE_IDS.includes(other.id)) continue;
    let deg = (point.lon + other.lon) / 2;
    if (Math.abs(deg - point.lon) > 90) deg = (deg + 180) % 360;
    out.push({ id: point.id, lon: deg });
  }
  return out;
}

// ───────────────────────── 原版 PerChart 顺序 ─────────────────────────
export const PERCHART_OBJECT_ORDER: string[] = [
  "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto",
  "Chiron", "North Node", "South Node", "Syzygy", "Pars Fortuna", "Dark Moon", "Purple Clouds",
  "Pholus", "Ceres", "Pallas", "Juno", "Vesta", "Intp_Apog", "Intp_Perg",
  "MoonSun", "SaturnMars", "JupiterVenus", "Asc", "Desc", "MC", "IC",
];

export function orderOriginalObjects(points: ChartPoint[]): ChartPoint[] {
  const rank = new Map<string, number>();
  PERCHART_OBJECT_ORDER.forEach((id, i) => rank.set(id, i));
  return points.toSorted((a, b) => {
    const ra = rank.has(a.id) ? rank.get(a.id)! : PERCHART_OBJECT_ORDER.length;
    const rb = rank.has(b.id) ? rank.get(b.id)! : PERCHART_OBJECT_ORDER.length;
    return ra - rb;
  });
}
