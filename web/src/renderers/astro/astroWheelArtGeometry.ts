import {
  ASTRO_GLYPHS,
  PLANET_ZH,
  UNICODE_FALLBACK,
  ZODIAC_SIGNS,
  splitReferenceDegree,
} from "./astroConstants";
import { isStarSelected } from "./AstroSettingsSidebar";
import type { SharedWheelArt } from "../astroSettings/wheelArtStore";
import { AstroMsgCN } from "./astroClassicalBridge";
import {
  asArray,
  asNullableRecord,
  asRecord,
  type AstroRawObjectLike,
  type AstroWheelSettings,
} from "./astroTypes";

export type WheelArtType = SharedWheelArt;
export type HouseArea = readonly [left: number, top: number, width: number, height: number];
export type AngularArt = Exclude<WheelArtType, "classic" | "southIndian">;

export interface WheelArtPoint extends AstroRawObjectLike {
  id: string;
  zh: string;
  glyph: string;
  deg: number;
  min: number;
  signDeg: number;
  isRetrograde: boolean;
  isAngle: boolean;
}

export const HELLENISTIC_HOUSE_LABEL_POSITIONS: Record<number, [number, number]> = {
  1: [5, 50], 2: [5, 88], 3: [12, 95], 4: [50, 95], 5: [88, 95], 6: [95, 88],
  7: [95, 50], 8: [95, 12], 9: [88, 5], 10: [50, 5], 11: [12, 5], 12: [5, 12],
};

export const HELLENISTIC_SIGN_BADGE_POSITIONS: Record<number, [number, number]> = {
  1: [29, 50], 2: [27, 70], 3: [30, 73], 4: [50, 71], 5: [70, 73], 6: [73, 70],
  7: [71, 50], 8: [73, 30], 9: [70, 27], 10: [50, 29], 11: [30, 27], 12: [27, 30],
};

export const HELLENISTIC_OBJECT_ANCHOR_POSITIONS: Record<number, [number, number, number, number]> = {
  1: [16.7, 50, 18, 16], 2: [11.5, 77.5, 14, 14], 3: [22.5, 88.5, 14, 14],
  4: [50, 83.5, 18, 16], 5: [77.5, 88.5, 14, 14], 6: [88.5, 77.5, 14, 14],
  7: [83.5, 50, 18, 16], 8: [88.5, 22.5, 14, 14], 9: [77.5, 11.5, 14, 14],
  10: [50, 16.5, 18, 16], 11: [22.5, 11.5, 14, 14], 12: [11.5, 22.5, 14, 14],
};

export const NORTHART_HOUSE_LABEL_POSITIONS: Record<number, [number, number]> = {
  1: [50, 5], 2: [12, 5], 3: [5, 12], 4: [8, 50], 5: [5, 88], 6: [12, 95],
  7: [50, 95], 8: [88, 95], 9: [95, 88], 10: [92, 50], 11: [95, 12], 12: [88, 5],
};

export const NORTHART_SIGN_BADGE_POSITIONS: Record<number, [number, number]> = {
  1: [50, 39], 2: [25, 20], 3: [20, 25], 4: [40, 50], 5: [20, 75], 6: [25, 80],
  7: [50, 61], 8: [75, 80], 9: [80, 75], 10: [60, 50], 11: [80, 25], 12: [75, 20],
};

export const NORTHART_OBJECT_ANCHOR_POSITIONS: Record<number, [number, number, number, number]> = {
  1: [50, 25, 18, 16], 2: [25, 12, 14, 14], 3: [12, 25, 13, 16],
  4: [25, 50, 16, 17], 5: [12, 75, 13, 16], 6: [25, 88, 14, 14],
  7: [50, 75, 18, 16], 8: [75, 88, 14, 14], 9: [88, 75, 13, 16],
  10: [75, 50, 16, 17], 11: [88, 25, 13, 16], 12: [75, 12, 14, 14],
};

export const MEDIEVAL_HOUSE_LABEL_POSITIONS: Record<number, [number, number]> = {
  1: [22.5, 50], 2: [20, 76.5], 3: [23.5, 80], 4: [50, 77.5], 5: [76.5, 80], 6: [80, 76.5],
  7: [77.5, 50], 8: [80, 23.5], 9: [76.5, 20], 10: [50, 22.5], 11: [23.5, 20], 12: [20, 23.5],
};

export const MEDIEVAL_SIGN_BADGE_POSITIONS: Record<number, [number, number]> = {
  1: [12.5, 37.5], 2: [12.5, 62.5], 3: [12.5, 87.5], 4: [37.5, 87.5],
  5: [62.5, 87.5], 6: [87.5, 87.5], 7: [87.5, 62.5], 8: [87.5, 37.5],
  9: [87.5, 12.5], 10: [62.5, 12.5], 11: [37.5, 12.5], 12: [12.5, 12.5],
};

export const MEDIEVAL_OBJECT_ANCHOR_POSITIONS: Record<number, [number, number, number, number]> = {
  1: [16.5, 50, 11, 16], 2: [8.3, 75, 10, 14], 3: [25, 91.7, 14, 10],
  4: [50, 83.5, 14, 10], 5: [75, 91.7, 14, 10], 6: [91.7, 75, 10, 14],
  7: [83.5, 50, 11, 16], 8: [91.7, 25, 10, 14], 9: [75, 8.3, 14, 10],
  10: [50, 16.5, 14, 10], 11: [25, 8.3, 14, 10], 12: [8.3, 25, 10, 14],
};

export const SOUTHART_SIGN_GRID: ReadonlyArray<ReadonlyArray<number | null>> = [
  [12, 1, 2, 3],
  [11, null, null, 4],
  [10, null, null, 5],
  [9, 8, 7, 6],
];

export const HOUSE_CONTENT_AREAS: Record<AngularArt, readonly HouseArea[]> = {
  hellenistic: [
    [3, 36, 27, 28], [2, 69, 12, 15], [16, 85, 14, 13], [36, 69, 28, 28],
    [70, 85, 14, 13], [86, 69, 12, 15], [70, 36, 27, 28], [86, 16, 12, 15],
    [70, 2, 14, 13], [36, 3, 28, 28], [16, 2, 14, 13], [2, 16, 12, 15],
  ],
  medieval: [
    [3, 41, 13, 18], [2, 66.5, 14, 17], [13, 87.5, 24, 11], [38, 77, 24, 10.5],
    [63, 87.5, 24, 11], [84, 66.5, 14, 17], [84, 41, 13, 18], [84, 16.5, 14, 17],
    [63, 1.5, 24, 11], [38, 12.5, 24, 10.5], [13, 1.5, 24, 11], [2, 16.5, 14, 17],
  ],
  northIndian: [
    [38, 13, 24, 24], [12, 2, 26, 9.5], [2, 17, 14, 16], [13, 38, 24, 24],
    [2, 67, 14, 16], [12, 88.5, 26, 9.5], [38, 63, 24, 24], [62, 88.5, 26, 9.5],
    [84, 67, 14, 16], [63, 38, 24, 24], [84, 17, 14, 16], [62, 2, 26, 9.5],
  ],
};

export function pointLabel(point: WheelArtPoint): string {
  return `${point.zh || point.id} ${point.deg}°${String(point.min).padStart(2, "0")}′${point.isRetrograde ? " 逆行" : ""}`;
}

export function normalizeDegree(lon: unknown): number {
  const num = Number(lon);
  if (!Number.isFinite(num)) return 0;
  return ((num % 360) + 360) % 360;
}

export function splitDegree(deg: number): [number, number] {
  const totalMinutes = Math.round((((deg % 360) + 360) % 360) * 60) % (360 * 60);
  return [Math.floor(totalMinutes / 60), totalMinutes % 60];
}

function unwrapArtChart(chartObj: unknown) {
  const top = asRecord(chartObj);
  const r = asNullableRecord(top.result) ?? top;
  const c = asRecord(r.chart);
  return { top, r, c };
}

export function getObjectSignNumber(obj: unknown): number | null {
  const rec = asNullableRecord(obj);
  if (!rec) return null;
  const byName = ZODIAC_SIGNS.findIndex((sign) => sign.id === rec.sign);
  if (byName >= 0) return byName + 1;
  return rec.lon !== undefined && rec.lon !== null ? Math.floor(normalizeDegree(rec.lon) / 30) + 1 : null;
}

export function getAscSignNumber(chartObj: unknown, referenceAppearance = false): number {
  const { c } = unwrapArtChart(chartObj);
  if (referenceAppearance) {
    const asc = asArray(c.objects).find((o) => asRecord(o).id === "Asc");
    const sign = getObjectSignNumber(asc);
    if (sign) return sign;
  }
  const houses = asArray(c.houses);
  const house1 = houses.find((h) => asRecord(h).id === "House1") ?? houses[0];
  if (referenceAppearance) {
    const sign = getObjectSignNumber(house1);
    if (sign) return sign;
  }
  const h1Rec = asNullableRecord(house1);
  if (h1Rec && h1Rec.lon !== undefined && h1Rec.lon !== null) {
    return Math.floor(normalizeDegree(h1Rec.lon) / 30) + 1;
  }
  return 1;
}

export function signNumberForHouse(houseNumber: number, ascSignNumber: number): number {
  return ((ascSignNumber + houseNumber - 2) % 12) + 1;
}

export function getHouseNumberForSign(signNumber: number, ascSignNumber: number): number {
  return ((signNumber - ascSignNumber + 12) % 12) + 1;
}

export function getArtCuspParts(
  chartObj: unknown,
  houseNumber: number,
  referenceAppearance = false,
): { deg: string; min: string } | null {
  const { c } = unwrapArtChart(chartObj);
  const house = asArray(c.houses).find((item) => asRecord(item).id === `House${houseNumber}`);
  const hRec = asNullableRecord(house);
  if (!hRec || hRec.lon === undefined || hRec.lon === null) return null;

  const lon = normalizeDegree(hRec.lon);
  const inSign = lon % 30;
  const [deg, min] = referenceAppearance ? splitReferenceDegree(inSign) : splitDegree(inSign);
  if (referenceAppearance && deg === 0 && min === 0) return null;
  return { deg: `${deg}°`, min: `${String(min).padStart(2, "0")}′` };
}

export function groupWheelArtObjectsBySign(
  chartData: unknown,
  settings: AstroWheelSettings | undefined,
  referenceAppearance: boolean,
): Record<number, WheelArtPoint[]> {
  const { top, r, c } = unwrapArtChart(chartData);
  const planetsMap = asNullableRecord(r.planets);
  let rawObjects: AstroRawObjectLike[] = Array.isArray(c.objects)
    ? c.objects.filter((item): item is AstroRawObjectLike => Boolean(item && typeof item === "object"))
    : planetsMap
      ? Object.values(planetsMap).filter((item): item is AstroRawObjectLike => Boolean(item && typeof item === "object"))
      : [];
  if (referenceAppearance) {
    const lots = asArray<AstroRawObjectLike>(r.lots).length
      ? asArray<AstroRawObjectLike>(r.lots)
      : asArray<AstroRawObjectLike>(top.lots);
    rawObjects = rawObjects.concat(lots);
  }

  const showPlanets = settings?.showPlanets ?? true;
  const objectsBySign: Record<number, WheelArtPoint[]> = {};
  for (let i = 1; i <= 12; i++) objectsBySign[i] = [];

  if (showPlanets || referenceAppearance) {
    const selected = new Set<string>();
    if (referenceAppearance) {
      const stars = Array.isArray(settings?.visibleStars) ? settings.visibleStars : [];
      const lots = Array.isArray(settings?.visibleLots) ? settings.visibleLots : [];
      stars.forEach((id) => selected.add(id));
      lots.forEach((id) => selected.add(id));
      if (stars.length) {
        selected.add("Asc");
        selected.add("MC");
      }
    }
    rawObjects.forEach((obj) => {
      if (!obj || (!referenceAppearance && (typeof obj.lon !== "number" || Number.isNaN(obj.lon)))) return;
      const id = obj.id || obj.name || "";
      if (
        referenceAppearance
          ? !obj.id || (selected.size > 0 && !selected.has(obj.id))
          : settings?.visibleStars && !isStarSelected(id, settings.visibleStars)
      ) {
        return;
      }
      const signIdx = referenceAppearance
        ? getObjectSignNumber(obj)
        : Math.floor(normalizeDegree(obj.lon) / 30) + 1;
      if (!signIdx) return;
      const signDegRaw =
        obj.signlon !== undefined && obj.signlon !== null ? Number(obj.signlon) : normalizeDegree(obj.lon) % 30;
      const signDeg = referenceAppearance ? ((signDegRaw % 30) + 30) % 30 : signDegRaw;
      const [deg, min] = referenceAppearance ? splitReferenceDegree(signDeg) : splitDegree(signDeg);
      const isRetrograde = referenceAppearance
        ? Number(obj.lonspeed) < 0
        : obj.movedir === "Retrograde" || (typeof obj.lonspeed === "number" && obj.lonspeed < 0);
      const objId = obj.id || "";
      const glyph =
        ASTRO_GLYPHS.planets[objId] ||
        UNICODE_FALLBACK.planets[objId] ||
        (objId ? objId.slice(0, 2) : "");
      const zh = referenceAppearance
        ? AstroMsgCN[objId] || obj.name || objId || ""
        : PLANET_ZH[objId] || objId || "";
      const isAngle =
        objId === "Asc" ||
        objId === "MC" ||
        (!referenceAppearance && (objId === "Desc" || objId === "IC"));
      if (!referenceAppearance && isAngle && settings?.showAngles === false) return;

      objectsBySign[signIdx].push({
        ...obj,
        id,
        zh,
        glyph,
        deg,
        min,
        signDeg,
        isRetrograde,
        isAngle,
      });
    });

    Object.keys(objectsBySign).forEach((key) => {
      objectsBySign[Number(key)].sort((a, b) => a.signDeg - b.signDeg);
    });
  }

  return objectsBySign;
}
