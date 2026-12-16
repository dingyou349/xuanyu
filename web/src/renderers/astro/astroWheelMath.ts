import { ASP_COLORS, ASTRO_GLYPHS, UNICODE_FALLBACK } from "./astroConstants";
import { AstroMsg } from "./astroClassicalBridge";
import { asArray, asRecord, type AstroHouseLike } from "./astroTypes";

export const CX = 400;
export const CY = 400;
export const R_OUTER = 370;        // Outermost boundary ring
export const R_CUSP_DEG = 356;     // Outer house cusp degree/sign/minute text radius
export const R_CUSP_IN = 338;      // Inner line of house cusp degree band
export const R_HOUSE_DIV = 180;    // Outer line of the house numbers band
export const R_ASPECT = 142;       // Aspect circle radius & inner line of house numbers band
export const R_HOUSE_NUM = 161;    // House numbers placement radius

/** Radius of the house and aspect bands when the reference hides its planet band. */
export function referenceHiddenPlanetRadii(hasBounds: boolean) {
  const houseOuter = R_CUSP_IN - (hasBounds ? 20 : 0);
  return { houseOuter, aspect: houseOuter - 27 };
}

/** Convert the reference renderer's pixel-based radii to this wheel's 800-unit viewBox. */
export function referenceSingleWheelGeometry(size: number, hasPlanets: boolean, hasBounds: boolean, showSu28Text = false, showDegrees = true, showSu27 = false) {
  if (!Number.isFinite(size) || size < 480) return null;
  const scale=800/size;
  const outer=size/2-45;
  const cuspInner=outer-38;
  const planetOuter=cuspInner-(hasBounds?20:0);
  let starStep=Math.max(132,Math.min(188,Math.round(planetOuter*0.45)));
  if(showSu28Text&&showDegrees)starStep+=60;
  starStep=Math.max(50,Math.round(starStep*1.04));
  let houseOuter=planetOuter-starStep;
  if (houseOuter<90) {
    houseOuter=90;
    starStep=Math.max(50,planetOuter-houseOuter);
  }
  if (!hasPlanets) houseOuter=planetOuter;
  const houseInner=houseOuter-27;
  const aspect=houseInner-(showSu27?90:0);
  const planetInset=Math.max(32,Math.round(starStep*0.22));
  return {
    scale,
    outer:outer*scale,
    cuspInner:cuspInner*scale,
    cuspText:(outer-19)*scale,
    planetOuter:planetOuter*scale,
    houseOuter:houseOuter*scale,
    houseInner:houseInner*scale,
    aspect:aspect*scale,
    houseNumber:(houseOuter-13.5)*scale,
    planetText:(planetOuter-planetInset)*scale,
  };
}

/**
 * Convert Astrological Longitude to Screen Coordinates
 * ascLon lands exactly at 9 o'clock (Math.PI / 180° on screen)
 * Longitude increases counter-clockwise (downwards to 6 o'clock, then 3 o'clock)
 */
function toScreenAngle(lon: number, ascLon: number): number {
  return Math.PI - ((lon - ascLon) * Math.PI) / 180;
}

export function toCoord(
  lon: number,
  radius: number,
  ascLon: number,
  cx = CX,
  cy = CY,
): { x: number; y: number } {
  const a = toScreenAngle(lon, ascLon);
  return {
    x: cx + radius * Math.cos(a),
    y: cy + radius * Math.sin(a),
  };
}

/**
 * Anti-collision De-clustering for Planets (PC Edition Logic)
 * When multiple planets have similar longitudes, separate their display columns
 */
export function declusterPlanets<T extends { lon: number; poslon?: number }>(
  planets: readonly T[],
  minAngleOffset = 7.5,
): Array<T & { poslon: number }> {
  if (planets.length === 0) return [];
  const list: Array<T & { poslon: number }> = planets
    .toSorted((a, b) => a.lon - b.lon)
    .map((p) => Object.assign(p, { poslon: p.poslon ?? p.lon }));
  if (list.length === 1) {
    list[0].poslon = list[0].lon;
    return list;
  }

  // Find the maximum gap to start declustering sequence
  let startIdx = 0;
  let maxGap = -1;
  for (let k = 0; k < list.length; k++) {
    const cur = list[k].lon;
    const next = list[(k + 1) % list.length].lon;
    const gap = (((next - cur) % 360) + 360) % 360;
    if (gap > maxGap) {
      maxGap = gap;
      startIdx = (k + 1) % list.length;
    }
  }

  let prev: number | null = null;
  let base = list[startIdx].lon;

  for (let k = 0; k < list.length; k++) {
    const p = list[(startIdx + k) % list.length];
    let lon = p.lon;
    while (lon < base - 1e-6) {
      lon += 360;
    }
    base = lon;
    if (prev !== null && lon < prev + minAngleOffset) {
      lon = prev + minAngleOffset;
    }
    prev = lon;
    p.poslon = lon % 360;
  }

  return list;
}

/**
 * Reorders a real 12-house list starting at House 1.
 * 严禁造假：宫位数据缺失或不是 12 项时返回空数组（fail-closed），
 * 由调用方跳过宫位绘制，绝不伪造 12 等宫。
 */
export function synthesizeHouses<T = AstroHouseLike>(
  rawHouseList: readonly T[],
  _ascLon: number,
): T[] {
  if (!Array.isArray(rawHouseList) || rawHouseList.length !== 12) {
    return [];
  }
  const sorted = [...rawHouseList];
  const h1Idx = sorted.findIndex((item) => {
    const h = asRecord(item);
    return h.id === "House1" || h.id === "house1" || h.house === 1 || h.num === 1;
  });
  if (h1Idx > 0) {
    return [...sorted.slice(h1Idx), ...sorted.slice(0, h1Idx)];
  }
  return sorted;
}

export type AspectPhase = "Exact" | "Applicative" | "Separative" | "None";

export interface AspectLinePoint {
  id: string;
  lon: number;
  poslon: number;
  zh?: string;
  signColor?: string;
  [key: string]: unknown;
}

export interface AspectLineItem {
  p1: AspectLinePoint;
  p2: AspectLinePoint;
  c1: { x: number; y: number };
  c2: { x: number; y: number };
  mid: { x: number; y: number };
  aspDeg: number;
  color: string;
  glyph: string;
  sym: string;
  orb?: number;
  phase?: AspectPhase;
}

export interface AspectDisplaySelection {
  enabled: readonly (string | number)[];
  includeOuter: boolean;
}

const OUTER_ASPECT_BODIES = new Set(["Uranus", "Neptune", "Pluto", "Chiron"]);

/**
 * Calculate Aspect Lines & Midpoint Symbols
 */
export function calculateAspectLines(
  normalAsp: unknown,
  sortedPlanets: readonly AspectLinePoint[],
  ascLon: number,
  rAspect = R_ASPECT,
  reference?: AspectDisplaySelection,
  selection = reference,
): AspectLineItem[] {
  const res: AspectLineItem[] = [];
  const processedPairs = new Set<string>();

  if (normalAsp && typeof normalAsp === "object") {
    for (const [p1Key, rawP1Obj] of Object.entries(asRecord(normalAsp))) {
      if (!rawP1Obj || typeof rawP1Obj !== "object") continue;
      const p1Obj = asRecord(rawP1Obj);
      const buckets: Array<{ items: unknown[]; phase: AspectPhase }> = [
        { items: asArray(p1Obj.Exact), phase: "Exact" },
        { items: asArray(p1Obj.Separative), phase: "Separative" },
        { items: asArray(p1Obj.Applicative), phase: "Applicative" },
        ...(!reference && Array.isArray(p1Obj.Obvious)
          ? [{ items: p1Obj.Obvious, phase: "None" as const }]
          : []),
      ];
      for (const bucket of buckets) {
        for (const rawAsp of bucket.items) {
          const asp = asRecord(rawAsp);
          const p2Key = typeof asp.id === "string" ? asp.id : "";
          if (!p2Key) continue;
          const pairKey = [p1Key, p2Key].sort().join("-");
          if (!reference && processedPairs.has(pairKey)) continue;
          processedPairs.add(pairKey);

          const pos1 = sortedPlanets.find((p) => p.id === p1Key);
          const pos2 = sortedPlanets.find((p) => p.id === p2Key);
          if (pos1 && pos2) {
            const aspDeg = Number(asp.asp);
            if (
              selection &&
              (!selection.enabled.includes("Asp" + aspDeg) ||
                (!selection.includeOuter && OUTER_ASPECT_BODIES.has(p1Key) && OUTER_ASPECT_BODIES.has(p2Key)))
            ) {
              continue;
            }
            const color = ASP_COLORS[aspDeg] || "#d7a94f";
            const glyph = reference ? AstroMsg["Asp" + aspDeg] || "" : ASTRO_GLYPHS.aspects[aspDeg] || "M";
            const sym = UNICODE_FALLBACK.aspects[aspDeg] || "*";
            const c1 = toCoord(pos1.poslon, rAspect, ascLon);
            const c2 = toCoord(pos2.poslon, rAspect, ascLon);
            const mid = { x: (c1.x + c2.x) / 2, y: (c1.y + c2.y) / 2 };
            const rawOrb = typeof asp.delta === "number" ? asp.delta : typeof asp.orb === "number" ? asp.orb : undefined;
            const orb = typeof rawOrb === "number" && Number.isFinite(rawOrb) ? Math.abs(rawOrb) : undefined;

            res.push({ p1: pos1, p2: pos2, c1, c2, mid, aspDeg, color, glyph, sym, orb, phase: bucket.phase });
          }
        }
      }
    }
  }

  // 严禁造假：无 normalAsp 时不画任何相位线（不做硬编码容许度自算），
  // 由调用方在空结果下自然跳过绘制。

  return res;
}
