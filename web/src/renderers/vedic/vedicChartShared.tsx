import React, { useMemo } from "react";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader } from "../../components/shared/SectionHeader";
import { Card as SharedCard } from "../../components/ui/card";
import { hasPlanetGlyph, PlanetIcon } from "../../components/shared/PlanetIcon";
import { ZodiacGlyph } from "../astro/ZodiacGlyph";
import {
  SIGN_NAMES,
  INDIA_PLANET_CN_NAMES,
  INDIA_PLANET_COLORS,
  formatVedicPlanetShort,
  type VedicPlanetNotation,
} from "./vedicConstants";
import { normalizeDegree } from "./vedicDashaHelper";
import { VedicPlanetAction } from "./VedicPlanetAction";
import {
  formatIndiaDegree,
  indiaAspectedSigns,
  indiaHouseCusp,
  indiaObjectGlyph,
  resolveIndiaLagnaSign,
  type IndiaOverlayPoint,
} from "./vedicChartDisplay";
import {
  extractVedicChartHouses,
  extractVedicChartLots,
  extractVedicChartObjects,
  type VedicChartPoint,
} from "./vedicTypes";

export interface VedicChartBaseProps {
  chartObj: unknown;
  referenceObjects?: VedicChartPoint[];
  chartnum?: number;
  label?: string;
  lagnaRef?: string;
  degreeDisplayMode?: "degree" | "full";
  planetGlyphMode?: "text" | "glyph";
  planetNotationMode?: VedicPlanetNotation;
  aspectSourceId?: string | null;
  selectedHouseNumber?: number | null;
  aspectParadigm?: string;
  overlayPoint?: IndiaOverlayPoint;
  onPlanetClick?: (planetId: string) => void;
  onHouseClick?: (houseNumber: number, signNumber: number) => void;
  ayanamsaLabel?: string;
  hsysLabel?: string;
}

export function useVedicChartData(
  props: Pick<
    VedicChartBaseProps,
    "chartObj" | "referenceObjects" | "lagnaRef" | "planetGlyphMode" | "planetNotationMode" | "aspectSourceId" | "aspectParadigm"
  >,
  options?: { sortBySignLon?: boolean },
) {
  const {
    chartObj,
    referenceObjects,
    lagnaRef = "asc",
    planetGlyphMode = "text",
    planetNotationMode,
    aspectSourceId = null,
    aspectParadigm = "graha",
  } = props;
  const effectiveNotation: VedicPlanetNotation = planetNotationMode ?? (planetGlyphMode === "glyph" ? "glyph" : "abbr");
  const { objects, houses, ascSignNumber } = useMemo(() => {
    const rawObjects = extractVedicChartObjects(chartObj);
    const rawLots = extractVedicChartLots(chartObj);
    const rawHouses = extractVedicChartHouses(chartObj);
    const combined: VedicChartPoint[] = [];
    rawObjects.forEach((obj) => {
      if (obj && obj.id) combined.push(obj);
    });
    rawLots.forEach((lot) => {
      if (lot && (lot.id || lot.name)) combined.push(lot);
    });
    const reference = referenceObjects ?? combined;
    return {
      objects: combined,
      houses: rawHouses,
      ascSignNumber: resolveIndiaLagnaSign(reference, rawHouses, lagnaRef),
    };
  }, [chartObj, lagnaRef, referenceObjects]);

  const sortBySignLon = Boolean(options?.sortBySignLon);
  const objectsBySign = useMemo(() => {
    const bySign: Record<number, VedicChartPoint[]> = {};
    for (let s = 1; s <= 12; s++) bySign[s] = [];
    objects.forEach((obj) => {
      const lon = obj.lon !== undefined && obj.lon !== null ? normalizeDegree(obj.lon) : null;
      if (lon === null) return;
      const signNum = Math.floor(lon / 30) + 1;
      if (bySign[signNum]) bySign[signNum].push(obj);
    });
    if (sortBySignLon) {
      Object.keys(bySign).forEach((key) => {
        bySign[Number(key)].sort((a, b) => (normalizeDegree(a.lon || 0) % 30) - (normalizeDegree(b.lon || 0) % 30));
      });
    }
    return bySign;
  }, [objects, sortBySignLon]);

  const objectsByHouse = useMemo(() => {
    const byHouse: Record<number, VedicChartPoint[]> = {};
    for (let h = 1; h <= 12; h++) byHouse[h] = [];
    objects.forEach((obj) => {
      const lon = obj.lon !== undefined ? normalizeDegree(obj.lon) : null;
      if (lon === null) return;
      const signNum = Math.floor(lon / 30) + 1;
      const houseNum = ((signNum - ascSignNumber + 12) % 12) + 1;
      byHouse[houseNum].push(obj);
    });
    return byHouse;
  }, [objects, ascSignNumber]);

  const aspectedSigns = useMemo(
    () => indiaAspectedSigns(chartObj, referenceObjects ?? objects, aspectSourceId, aspectParadigm),
    [chartObj, referenceObjects, objects, aspectSourceId, aspectParadigm],
  );

  return { effectiveNotation, objects, houses, ascSignNumber, aspectedSigns, objectsBySign, objectsByHouse };
}

export function VedicPlanetBadge({
  obj,
  idx,
  effectiveNotation,
  degreeDisplayMode,
  aspectSourceId,
  onPlanetClick,
  variant,
}: {
  obj: VedicChartPoint;
  idx: number;
  effectiveNotation: VedicPlanetNotation;
  degreeDisplayMode: "degree" | "full";
  aspectSourceId: string | null;
  onPlanetClick?: (planetId: string) => void;
  variant: "square" | "diagram";
}) {
  const objId = String(obj.id ?? "");
  const retro = Number(obj.lonspeed) < 0;
  const labelText = formatVedicPlanetShort(objId, effectiveNotation, obj.name);
  const glyph = indiaObjectGlyph(objId);
  const degree = formatIndiaDegree(obj.signlon ?? obj.lon, degreeDisplayMode);
  const color = INDIA_PLANET_COLORS[objId] || "var(--vedic-graha-asc)";
  const cnName = INDIA_PLANET_CN_NAMES[objId] || obj.name || objId;
  const description = `${cnName} ${degree}${retro ? " 逆行" : ""}`;
  const iconNode =
    effectiveNotation === "glyph" && (hasPlanetGlyph(objId) || glyph) ? (
      <PlanetIcon planet={objId} size="1.05em" fallback={<span style={{ fontFamily: "ywastrochart" }}>{glyph}</span>} />
    ) : null;

  if (variant === "square") {
    return (
      <VedicPlanetAction
        key={`${objId}_${idx}`}
        planetId={objId}
        label={description}
        selected={aspectSourceId === objId}
        onPlanetClick={onPlanetClick}
        className="text-[var(--india-object-color)] xuanyu-india-square-object"
        style={{ "--india-object-color": color } as React.CSSProperties}
      >
        {iconNode ? (
          <span className="xuanyu-india-square-object-name xuanyu-india-square-object-glyph">{iconNode}</span>
        ) : (
          <span className="xuanyu-india-square-object-name">{labelText}</span>
        )}
        <span className="xuanyu-india-square-object-degree">{degree}</span>
        {retro && <span className="xuanyu-india-square-retro">R</span>}
      </VedicPlanetAction>
    );
  }

  return (
    <VedicPlanetAction
      key={`${objId}_${idx}`}
      planetId={objId}
      label={description}
      selected={aspectSourceId === objId}
      onPlanetClick={onPlanetClick}
      className="xuanyu-india-diagram-planet"
      style={{ "--india-object-color": color } as React.CSSProperties}
    >
      <span className="xuanyu-india-diagram-planet-text">
        {iconNode ?? labelText} {degree}
        {retro ? <span className="xuanyu-india-diagram-planet-retro"> R</span> : null}
      </span>
    </VedicPlanetAction>
  );
}

export function VedicDiagramHousePolygon({
  polygon,
  houseNumber,
  signNumber,
  aspectedSigns,
  selectedHouseNumber,
  onHouseClick,
}: {
  polygon: string;
  houseNumber: number;
  signNumber: number;
  aspectedSigns: Set<number>;
  selectedHouseNumber: number | null;
  onHouseClick?: (houseNumber: number, signNumber: number) => void;
}) {
  return (
    <polygon
      className={`xuanyu-india-diagram-house${onHouseClick ? " is-house-clickable" : ""}`}
      data-india-asc={houseNumber === 1 ? "" : undefined}
      data-india-aspected-sign={aspectedSigns.has(signNumber) ? signNumber : undefined}
      data-india-selected-house={selectedHouseNumber === houseNumber ? "" : undefined}
      points={polygon}
      vectorEffect="non-scaling-stroke"
      onClick={onHouseClick ? () => onHouseClick(houseNumber, signNumber) : undefined}
    />
  );
}

export function VedicDiagramSlotLayer({
  houseNumber,
  signNumber,
  houses,
  objs,
  outerPos,
  signPos,
  planetPos,
  slotKind,
  maxWidth,
  degreeDisplayMode,
  effectiveNotation,
  aspectSourceId,
  overlayPoint,
  onPlanetClick,
}: {
  houseNumber: number;
  signNumber: number;
  houses: VedicChartPoint[];
  objs: VedicChartPoint[];
  outerPos: readonly [number, number];
  signPos: readonly [number, number];
  planetPos: readonly number[];
  slotKind: string;
  maxWidth: string;
  degreeDisplayMode: "degree" | "full";
  effectiveNotation: VedicPlanetNotation;
  aspectSourceId: string | null;
  overlayPoint?: IndiaOverlayPoint;
  onPlanetClick?: (planetId: string) => void;
}) {
  const crowdTier = objs.length >= 4 ? "crowded" : objs.length >= 2 ? "multi" : "single";
  return (
    <>
      <div className="xuanyu-india-outer-house-tag" style={{ position: "absolute", left: `${outerPos[0]}%`, top: `${outerPos[1]}%` }}>
        <span className="xuanyu-india-outer-house-num">{houseNumber}</span>
        <span className="xuanyu-india-outer-house-cusp">{indiaHouseCusp(houses, houseNumber, signNumber, degreeDisplayMode)}</span>
      </div>
      <div className="xuanyu-india-inner-sign-tag" title={SIGN_NAMES[signNumber]} style={{ position: "absolute", left: `${signPos[0]}%`, top: `${signPos[1]}%` }}>
        <ZodiacGlyph sign={signNumber} />
      </div>
      <div
        className="xuanyu-india-house-planets"
        data-slot-kind={slotKind}
        data-planet-count={crowdTier}
        style={{ position: "absolute", left: `${planetPos[0]}%`, top: `${planetPos[1]}%`, maxWidth }}
      >
        {objs.map((obj, idx) => (
          <VedicPlanetBadge
            key={`${obj.id}_${idx}`}
            obj={obj}
            idx={idx}
            effectiveNotation={effectiveNotation}
            degreeDisplayMode={degreeDisplayMode}
            aspectSourceId={aspectSourceId}
            onPlanetClick={onPlanetClick}
            variant="diagram"
          />
        ))}
        {overlayPoint?.signNumber === signNumber && (
          <span className="xuanyu-india-flag-badge is-good" title={overlayPoint.title} data-india-overlay-sign={signNumber}>
            {overlayPoint.label}
          </span>
        )}
      </div>
    </>
  );
}

export function VedicDiagramCenterEmblem({
  chartnum,
  label,
  ayanamsaLabel,
  hsysLabel,
}: {
  chartnum: number;
  label: string;
  ayanamsaLabel: string;
  hsysLabel: string;
}) {
  return (
    <div className="xuanyu-india-diagram-center-emblem" style={{ position: "absolute" }}>
      <div className="xuanyu-india-diagram-center-d">D{chartnum}</div>
      <div className="xuanyu-india-diagram-center-label">{label}</div>
      <div className="xuanyu-india-diagram-center-note">
        {ayanamsaLabel} · {hsysLabel}
      </div>
    </div>
  );
}

export function VedicInfoCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <SharedCard as="section" size="sm" variant="default" className={`${INFO_CARD} xuanyu-info-card`}>
      <SectionHeader title={title} titleAs="h3" className="xuanyu-info-card-title" />
      {children}
    </SharedCard>
  );
}
