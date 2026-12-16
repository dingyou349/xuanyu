import { ASTRO_GLYPHS, PLANET_ZH, ZODIAC_SIGNS, splitDeg } from "./astroConstants";
import { CX, CY, declusterPlanets, toCoord } from "./astroWheelMath";
import { astroWheelPlanetGlyph } from "./astroWheelPresentation";
import type { AstroElementKey } from "./astroWheelPalettes";

export interface DualWheelPlanet {
  id: string;
  name?: string;
  lon: number;
  sign?: string;
  signlon?: number;
  house?: number | string;
  movedir?: string;
}

export interface DualWheelHouse {
  id: string;
  lon: number;
}

export interface DualWheelCrossAspect {
  pA: string;
  pB: string;
  degA: number;
  degB: number;
  orb: number;
  aspect: string;
  symbol: string;
  nature: "harmonic" | "tense" | "neutral";
}

export interface DeclusteredDualPlanet extends DualWheelPlanet {
  poslon: number;
  zh: string;
  glyph: string;
  deg: number;
  min: number;
  signZh: string;
  signColor: string;
}

export interface DualWheelAspectChord {
  idA: string;
  idB: string;
  c1: { x: number; y: number };
  c2: { x: number; y: number };
  mid: { x: number; y: number };
  color: string;
  glyph: string;
  aspDeg: number;
  orb: number;
}

export const DUAL_R_OUTER = 370;
export const DUAL_R_CUSP_IN = 338;
export const DUAL_R_OUTER_PLANETS = 296;
export const DUAL_R_OUTER_DEG = 270;
export const DUAL_R_DIVIDER = 246;
export const DUAL_R_INNER_PLANETS = 212;
export const DUAL_R_INNER_DEG = 186;
export const DUAL_R_HOUSE_DIV = 166;
export const DUAL_R_ASPECT = 138;
export const DUAL_R_CENTER = 42;

export function declusterDualRing(
  points: readonly DualWheelPlanet[],
  elements?: Record<AstroElementKey, string>,
): DeclusteredDualPlanet[] {
  return declusterPlanets(
    points.map((p) => {
      const id = p.id || p.name || "";
      const signIdx = Math.floor((((p.lon % 360) + 360) % 360) / 30);
      const signObj = ZODIAC_SIGNS[signIdx] || ZODIAC_SIGNS[0];
      const [deg, min] = splitDeg(typeof p.signlon === "number" ? p.signlon : p.lon % 30);
      return {
        ...p,
        id,
        zh: PLANET_ZH[id] || id,
        glyph: astroWheelPlanetGlyph(id),
        deg,
        min,
        signZh: signObj.zh,
        signColor: elements?.[signObj.element as AstroElementKey] || signObj.color,
      };
    }),
    8.5,
  );
}

export function computeDualWheelCrossAspects(params: {
  propCrossAspects?: DualWheelCrossAspect[];
  declusteredInner: readonly DeclusteredDualPlanet[];
  declusteredOuter: readonly DeclusteredDualPlanet[];
  ascLon: number;
  aspectColor: (deg: number) => string;
}): DualWheelAspectChord[] {
  const { propCrossAspects, declusteredInner, declusteredOuter, ascLon, aspectColor } = params;
  const coord = (lon: number, radius: number) => toCoord(lon, radius, ascLon, CX, CY);

  if (propCrossAspects) {
    return propCrossAspects.map((asp) => {
      let aspDeg = 0;
      if (asp.aspect.includes("合") && !asp.aspect.includes("六")) aspDeg = 0;
      else if (asp.aspect.includes("六合")) aspDeg = 60;
      else if (asp.aspect.includes("刑")) aspDeg = 90;
      else if (asp.aspect.includes("拱")) aspDeg = 120;
      else if (asp.aspect.includes("冲")) aspDeg = 180;

      const color = aspectColor(aspDeg);
      const glyph = ASTRO_GLYPHS.aspects[aspDeg];

      const pAObj = declusteredInner.find((p) => p.id === asp.pA);
      const pBObj = declusteredOuter.find((p) => p.id === asp.pB);
      const lonA = pAObj ? pAObj.lon : asp.degA;
      const lonB = pBObj ? pBObj.lon : asp.degB;

      const c1 = coord(lonA, DUAL_R_ASPECT);
      const c2 = coord(lonB, DUAL_R_ASPECT);
      const mid = { x: (c1.x + c2.x) / 2, y: (c1.y + c2.y) / 2 };

      return { idA: asp.pA, idB: asp.pB, c1, c2, mid, color, glyph, aspDeg, orb: asp.orb };
    });
  }

  const defs = [
    { deg: 0, color: aspectColor(0), glyph: ASTRO_GLYPHS.aspects[0], maxOrb: 7 },
    { deg: 60, color: aspectColor(60), glyph: ASTRO_GLYPHS.aspects[60], maxOrb: 5 },
    { deg: 90, color: aspectColor(90), glyph: ASTRO_GLYPHS.aspects[90], maxOrb: 6 },
    { deg: 120, color: aspectColor(120), glyph: ASTRO_GLYPHS.aspects[120], maxOrb: 7 },
    { deg: 180, color: aspectColor(180), glyph: ASTRO_GLYPHS.aspects[180], maxOrb: 7 },
  ];

  const res: DualWheelAspectChord[] = [];
  declusteredInner.forEach((pA) => {
    declusteredOuter.forEach((pB) => {
      let delta = Math.abs(pA.lon - pB.lon) % 360;
      if (delta > 180) delta = 360 - delta;
      for (const def of defs) {
        const orb = Math.abs(delta - def.deg);
        if (orb <= def.maxOrb) {
          const c1 = coord(pA.lon, DUAL_R_ASPECT);
          const c2 = coord(pB.lon, DUAL_R_ASPECT);
          res.push({
            idA: pA.id,
            idB: pB.id,
            c1,
            c2,
            mid: { x: (c1.x + c2.x) / 2, y: (c1.y + c2.y) / 2 },
            color: def.color,
            glyph: def.glyph,
            aspDeg: def.deg,
            orb: Math.round(orb * 10) / 10,
          });
          break;
        }
      }
    });
  });
  return res.slice(0, 20);
}
