import { CX, CY, toCoord, type AspectLineItem } from "./astroWheelMath";
import type { AstrolabePalette } from "./astroWheelPalettes";
import type { ZODIAC_SIGNS } from "./astroConstants";
import type { AstroWheelPlanet } from "./astroTypes";

export interface SelectedAspectDetail {
  p1Id: string;
  p1Zh: string;
  p2Id: string;
  p2Zh: string;
  aspDeg: number;
  orb?: number;
  color: string;
}

export interface AstrolabePlacedPlanet {
  point: AstroWheelPlanet;
  displayLon: number;
}

export interface AstrolabeAspectItem extends AspectLineItem {
  key: string;
  idx: number;
}

export interface AstrolabeBezelTick {
  deg: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: "sign" | "major" | "mid" | "minor";
}

export interface AstrolabeCardinalAxis {
  id: "Asc" | "Desc" | "MC" | "IC";
  label: string;
  lon: number;
  deg: number;
  min: number;
  sign: (typeof ZODIAC_SIGNS)[number];
  color: string;
}

export const R_BEZEL_OUT = 394;
export const R_ZODIAC_OUT = 383;
export const R_ZODIAC_MID = 357;
export const R_ZODIAC_IN = 331;
export const R_CUSP_LABEL = 319;
export const R_PLANET_RING = 282;
export const R_PLANET_DEG = 244;
export const R_HOUSE_OUT = 216;
export const R_HOUSE_NUM = 202;
export const R_ASPECT = 188;
export const R_CENTER_RING = 38;

const normLon = (lon: number) => ((lon % 360) + 360) % 360;

export function layoutAstrolabePlanets(
  planets: readonly AstroWheelPlanet[],
  minGapDeg: number,
): AstrolabePlacedPlanet[] {
  if (!planets.length) return [];
  const ordered = planets.toSorted((a, b) => normLon(a.lon) - normLon(b.lon));
  if (ordered.length === 1) {
    return [{ point: ordered[0], displayLon: normLon(ordered[0].lon) }];
  }

  let gapIdx = 0;
  let largestGap = -1;
  for (let i = 0; i < ordered.length; i++) {
    const cur = normLon(ordered[i].lon);
    const next = normLon(ordered[(i + 1) % ordered.length].lon);
    const gap = (next - cur + 360) % 360;
    if (gap > largestGap) {
      largestGap = gap;
      gapIdx = (i + 1) % ordered.length;
    }
  }

  const rotated = [...ordered.slice(gapIdx), ...ordered.slice(0, gapIdx)];
  const angles = rotated.map((p, i) => {
    let val = normLon(p.lon);
    if (i > 0 && val < normLon(rotated[0].lon)) val += 360;
    return val;
  });

  const gap = Math.min(minGapDeg, 356 / angles.length);
  for (let pass = 0; pass < 360; pass++) {
    let maxDeficit = 0;
    for (let i = 0; i < angles.length; i++) {
      const next = (i + 1) % angles.length;
      const right = angles[next] + (next === 0 ? 360 : 0);
      const deficit = gap - (right - angles[i]);
      if (deficit > 0) {
        angles[i] -= deficit / 2;
        angles[next] += deficit / 2;
        maxDeficit = Math.max(maxDeficit, deficit);
      }
    }
    if (maxDeficit < 0.002) break;
  }

  return rotated.map((point, idx) => ({
    point,
    displayLon: normLon(angles[idx]),
  }));
}

export function buildAstrolabeBezelTicks(
  ascLon: number,
  compact: boolean,
  mobileClean: boolean,
): AstrolabeBezelTick[] {
  if (mobileClean) return [];
  const items: AstrolabeBezelTick[] = [];
  for (let deg = 0; deg < 360; deg++) {
    if (compact && deg % 5 !== 0) continue;
    const isSign = deg % 30 === 0;
    const isMajor = deg % 10 === 0;
    const isMid = deg % 5 === 0;
    const len = isSign ? 10 : isMajor ? 7.5 : isMid ? 5 : 2.6;
    const a = toCoord(deg, R_ZODIAC_OUT, ascLon, CX, CY);
    const b = toCoord(deg, R_ZODIAC_OUT + len, ascLon, CX, CY);
    items.push({
      deg,
      x1: a.x,
      y1: a.y,
      x2: b.x,
      y2: b.y,
      kind: isSign ? "sign" : isMajor ? "major" : isMid ? "mid" : "minor",
    });
  }
  return items;
}

export function buildAstrolabeAspects(
  aspectsList: readonly AspectLineItem[],
  ascLon: number,
  rAspect: number,
  palette: AstrolabePalette,
): AstrolabeAspectItem[] {
  return aspectsList.map((asp, idx) => {
    const p1Lon = typeof asp.p1?.lon === "number" ? asp.p1.lon : 0;
    const p2Lon = typeof asp.p2?.lon === "number" ? asp.p2.lon : 0;
    const c1 = toCoord(p1Lon, rAspect, ascLon, CX, CY);
    const c2 = toCoord(p2Lon, rAspect, ascLon, CX, CY);
    const mid = { x: (c1.x + c2.x) / 2, y: (c1.y + c2.y) / 2 };
    const key = `${asp.p1.id}:${asp.p2.id}:${asp.aspDeg}`;
    const color = palette.aspects[asp.aspDeg] || asp.color;
    return { ...asp, key, idx, c1, c2, mid, color };
  });
}
