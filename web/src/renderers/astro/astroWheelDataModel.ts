import { isStarSelected } from "./AstroSettingsSidebar";
import { ZODIAC_SIGNS, splitDeg } from "./astroConstants";
import {
  R_ASPECT,
  calculateAspectLines,
  declusterPlanets,
  referenceHiddenPlanetRadii,
  referenceSingleWheelGeometry,
  synthesizeHouses,
  type AspectLineItem,
} from "./astroWheelMath";
import { referenceCenterExtras, type CenterExtra } from "./referenceCenterExtras";
import { referenceAngularTriads, type AngularTriad } from "./referenceAngularTriads";
import { referenceSu27Data, type Su27Data } from "./referenceSu27";
import type { AstroTermsTable } from "./astroClassicalBridge";
import {
  asNullableRecord,
  asRecord,
  extractAstroEnvelope,
  extractRawHouses,
  extractRawObjects,
  type AstroFixedStarEntry,
  type AstroHouseLike,
  type AstroRawObjectLike,
  type AstroWheelAngleInfo,
  type AstroWheelPlanet,
  type AstroWheelSettings,
} from "./astroTypes";
import {
  CARDINAL_AXIS_IDS,
  buildAstrolabePlanets,
  mapWheelPlanets,
  mobileWheelNeedsDetailed,
  needsClassicalWheelOverlay,
  resolveWheelHudMeta,
  singleWheelBounds,
} from "./astroWheelPointModel";

export { mobileWheelNeedsDetailed, needsClassicalWheelOverlay };

export interface AstroWheelComputedModel {
  rawObjects: AstroRawObjectLike[];
  houses: AstroHouseLike[];
  keyHouseIds: string[];
  ascLon: number;
  ascObj: AstroWheelAngleInfo;
  descObj: AstroWheelAngleInfo;
  mcObj: AstroWheelAngleInfo;
  icObj: AstroWheelAngleInfo;
  mobileAxes: Array<{ id: string; lon: number }>;
  referenceAxisPoints: Array<{ id: string; lon: number }>;
  isDiurnal: boolean;
  hasRealSect: boolean;
  boundsTable?: AstroTermsTable;
  centerExtras: CenterExtra[];
  angularTriads: AngularTriad[];
  wantsSu27: boolean;
  su27Data: Su27Data | null;
  referenceGeometry: ReturnType<typeof referenceSingleWheelGeometry>;
  sortedPlanets: AstroWheelPlanet[];
  astrolabePlanets: AstroWheelPlanet[];
  aspectsList: AspectLineItem[];
  standaloneInspectableIds: string[];
  fixedStarSu28?: AstroFixedStarEntry[];
  hudHouseLabel: string | null;
  hudZodiacLabel: string | null;
  hudDayer: string | null;
  hudTimer: string | null;
  zodiacBandTriplicitySystem?: string;
  zodiacBandDiurnal: boolean;
}

export function buildAstroWheelModel(input: {
  chartData: unknown;
  settings?: AstroWheelSettings;
  orientationLon?: number;
  sectOverride: boolean | null;
  wheelSize: number;
  isClassicWheel: boolean;
  effectiveShowPlanets: boolean;
}): AstroWheelComputedModel {
  const { chartData, settings, orientationLon, sectOverride, wheelSize, isClassicWheel, effectiveShowPlanets } = input;
  const { result: r, chart: c, params: boundsParams } = extractAstroEnvelope(chartData);
  const rawHouseList = extractRawHouses(r, c);
  const rawObjects = extractRawObjects(r, c);

  const rawAscObj = rawObjects.find(
    (o) =>
      o.id === "Asc" ||
      o.name === "Asc" ||
      o.id === "ASC" ||
      o.name === "ASC" ||
      o.id === "Ascendant" ||
      o.name === "Ascendant",
  );
  const rawHouse1 =
    rawHouseList.find((h) => h.id === "House1" || h.id === "house1" || h.id === "1" || h.house === 1 || h.num === 1) ||
    rawHouseList[0];

  const cAxes = asRecord(c.axes);
  const rAxes = asRecord(r.axes);
  const axisLon = (key: string) => {
    const cVal = asRecord(cAxes[key]).lon;
    if (typeof cVal === "number") return cVal;
    const rVal = asRecord(rAxes[key]).lon;
    return typeof rVal === "number" ? rVal : undefined;
  };
  const axisAscLon =
    axisLon("Asc") ??
    (typeof asRecord(c.asc).lon === "number" ? (asRecord(c.asc).lon as number) : undefined) ??
    (typeof asRecord(r.asc).lon === "number" ? (asRecord(r.asc).lon as number) : undefined) ??
    (typeof r.asc === "number" ? r.asc : undefined);

  const suppliedAxis = (id: string, ...values: unknown[]) => {
    const value = values.find((item): item is number => typeof item === "number" && Number.isFinite(item));
    return typeof value === "number" ? { id, lon: ((value % 360) + 360) % 360 } : null;
  };
  const suppliedAsc = suppliedAxis("Asc", rawAscObj?.lon, axisAscLon);
  const suppliedMc = suppliedAxis(
    "MC",
    rawObjects.find((o) => o.id === "MC" || o.name === "MC")?.lon,
    axisLon("MC"),
  );
  const suppliedDesc = suppliedAxis(
    "Desc",
    rawObjects.find((o) => o.id === "Desc" || o.name === "Desc")?.lon,
    axisLon("Desc"),
    suppliedAsc ? suppliedAsc.lon + 180 : undefined,
  );
  const suppliedIc = suppliedAxis(
    "IC",
    rawObjects.find((o) => o.id === "IC" || o.name === "IC")?.lon,
    axisLon("IC"),
    suppliedMc ? suppliedMc.lon + 180 : undefined,
  );

  const ascLon: number =
    typeof orientationLon === "number" && Number.isFinite(orientationLon)
      ? orientationLon
      : settings?.referenceAspects && typeof rawHouse1?.lon === "number"
        ? rawHouse1.lon
        : typeof rawAscObj?.lon === "number"
          ? rawAscObj.lon
          : typeof rawHouse1?.lon === "number"
            ? rawHouse1.lon
            : typeof axisAscLon === "number"
              ? axisAscLon
              : 0;

  const makeAngle = (lon: number, signLonOverride?: number): AstroWheelAngleInfo => {
    const signIdx = Math.floor((((lon % 360) + 360) % 360) / 30);
    const sign = ZODIAC_SIGNS[signIdx] || ZODIAC_SIGNS[0];
    const [deg, min] = splitDeg(signLonOverride ?? lon % 30);
    return { lon, deg, min, sign };
  };

  const ascObj = makeAngle(ascLon, typeof rawAscObj?.signlon === "number" ? rawAscObj.signlon : undefined);
  const descObj = makeAngle((ascLon + 180) % 360);

  const rawMcObj = rawObjects.find((o) => o.id === "MC" || o.name === "MC" || o.id === "Midheaven");
  const rawHouse10 = rawHouseList.find(
    (h) => h.id === "House10" || h.id === "house10" || h.id === "10" || h.house === 10 || h.num === 10,
  );
  const mcLon: number =
    typeof rawMcObj?.lon === "number"
      ? rawMcObj.lon
      : typeof rawHouse10?.lon === "number"
        ? rawHouse10.lon
        : typeof axisLon("MC") === "number"
          ? (axisLon("MC") as number)
          : (ascLon + 270) % 360;
  const mcObj = makeAngle(mcLon, typeof rawMcObj?.signlon === "number" ? rawMcObj.signlon : undefined);
  const icObj = makeAngle((mcLon + 180) % 360);

  const houses = synthesizeHouses(rawHouseList, ascLon);

  const keyHouseIds: string[] = [];
  if (Array.isArray(settings?.keyPlanets) && houses.length === 12) {
    const selected = new Set<string>();
    for (const id of settings.keyPlanets) {
      const point = rawObjects.find((object) => object.id === id);
      if (!point) continue;
      const assigned = typeof point.house === "number" ? `House${point.house}` : point.house;
      const house = houses.find((item) => item.id === assigned);
      if (house?.id) {
        selected.add(house.id);
        continue;
      }
      if (typeof point.lon !== "number" || !Number.isFinite(point.lon)) continue;
      const fallback = houses.find((item, index) => {
        if (typeof item.lon !== "number" || !Number.isFinite(item.lon)) return false;
        const next = houses[(index + 1) % houses.length];
        const size =
          typeof item.size === "number" && Number.isFinite(item.size)
            ? item.size
            : (next.lon - item.lon + 360) % 360;
        return Number.isFinite(size) && ((point.lon as number) - item.lon + 360) % 360 <= size;
      });
      if (fallback?.id) selected.add(fallback.id);
    }
    keyHouseIds.push(...selected);
  }

  const isDiurnal = sectOverride !== null ? sectOverride : typeof c.isDiurnal === "boolean" ? c.isDiurnal : true;
  const centerExtras = referenceCenterExtras(
    c,
    boundsParams,
    Boolean(settings?.showCenterHours),
    Boolean(settings?.showCenterRamc),
  );
  const angularTriads =
    settings?.showAngularTriad && wheelSize / 2 - 45 >= 240
      ? referenceAngularTriads(rawHouseList, boundsParams, Boolean(c.isDiurnal))
      : [];
  const boundsTable = settings?.showBounds ? singleWheelBounds(boundsParams, isDiurnal) : undefined;
  const wantsSu27 = isClassicWheel && Boolean(settings?.showSu27);
  const su27Data = wantsSu27 ? referenceSu27Data(r.guoStarSect) : null;
  const referenceGeometry = settings?.referenceAspects
    ? referenceSingleWheelGeometry(
        wheelSize,
        effectiveShowPlanets,
        Boolean(boundsTable),
        Boolean(settings?.showSu28Text),
        settings?.showDegrees ?? true,
        Boolean(su27Data),
      )
    : null;

  const effectiveVisibleStars = settings?.visibleStars;
  const mobileAxes = [suppliedAsc, suppliedDesc, suppliedMc, suppliedIc].filter(
    (axis): axis is { id: string; lon: number } =>
      axis !== null && (!effectiveVisibleStars || isStarSelected(axis.id, effectiveVisibleStars)),
  );

  const planets = mapWheelPlanets({
    rawObjects,
    rawLots: r.lots,
    houses,
    settings,
    effectiveShowPlanets,
  });

  let minAngle = 7.5;
  if (referenceGeometry && planets.length > 1) {
    const glyphWidth = ((settings?.showDegrees ?? true) ? 30 : 43) + 2;
    const ratio = Math.min(1, (glyphWidth * referenceGeometry.scale) / (2 * referenceGeometry.planetText));
    const needed = (2 * Math.asin(ratio) * 180) / Math.PI;
    minAngle = Math.max(7.5, Math.min(needed, Math.max(7.5, 360 / planets.length)));
  }
  const positionedPoints = declusterPlanets([...planets], minAngle);
  const sortedPlanets =
    settings?.referenceAspects || settings?.includeAxisObjects
      ? positionedPoints
      : positionedPoints.filter((p) => !CARDINAL_AXIS_IDS.has(p.id));

  const aspectRadius =
    referenceGeometry?.aspect ??
    (settings?.referenceAspects
      ? (effectiveShowPlanets ? R_ASPECT : referenceHiddenPlanetRadii(Boolean(boundsTable)).aspect) -
        (su27Data ? 90 : 0)
      : su27Data
        ? R_ASPECT - 90
        : undefined);
  const aspectsList = calculateAspectLines(
    asNullableRecord(r.aspects)?.normalAsp,
    settings?.referenceAspects ? positionedPoints : sortedPlanets,
    ascLon,
    aspectRadius,
    settings?.referenceAspects,
    settings?.aspectSelection,
  );

  const astrolabePlanets = buildAstrolabePlanets(sortedPlanets);
  const standaloneInspectableIds = sortedPlanets.map((p) => p.id).filter(Boolean);
  for (const axis of ["Asc", "MC", "Desc", "IC"]) {
    if (mobileAxes.some((a) => a.id === axis) && !standaloneInspectableIds.includes(axis)) {
      standaloneInspectableIds.push(axis);
    }
  }

  const referenceAxisPoints = rawObjects
    .filter(
      (p): p is AstroRawObjectLike & { id: string; lon: number } =>
        typeof p.id === "string" &&
        ["Asc", "Desc", "MC", "IC"].includes(p.id) &&
        typeof p.lon === "number" &&
        Number.isFinite(p.lon),
    )
    .map((p) => ({ id: p.id, lon: p.lon }));

  const hud = resolveWheelHudMeta(r, c, boundsParams);

  return {
    rawObjects,
    houses,
    keyHouseIds,
    ascLon,
    ascObj,
    descObj,
    mcObj,
    icObj,
    mobileAxes,
    referenceAxisPoints,
    isDiurnal,
    hasRealSect: hud.hasRealSect,
    boundsTable,
    centerExtras,
    angularTriads,
    wantsSu27,
    su27Data,
    referenceGeometry,
    sortedPlanets,
    astrolabePlanets,
    aspectsList,
    standaloneInspectableIds,
    fixedStarSu28: Array.isArray(c.fixedStarSu28) ? (c.fixedStarSu28 as AstroFixedStarEntry[]) : undefined,
    hudHouseLabel: hud.hudHouseLabel,
    hudZodiacLabel: hud.hudZodiacLabel,
    hudDayer: hud.hudDayer,
    hudTimer: hud.hudTimer,
    zodiacBandTriplicitySystem: typeof boundsParams.triplicity === "string" ? boundsParams.triplicity : undefined,
    zodiacBandDiurnal: Boolean(c.isDiurnal),
  };
}
