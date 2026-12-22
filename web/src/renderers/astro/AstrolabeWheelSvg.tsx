import React, { useMemo, useState } from "react";
import type { AspectLineItem } from "./astroWheelMath";
import type { AstrolabePalette } from "./astroWheelPalettes";
import { isStarSelected } from "./AstroSettingsSidebar";
import type {
  AstroHouseLike,
  AstroRawObjectLike,
  AstroWheelAngleInfo,
  AstroWheelPlanet,
} from "./astroTypes";
import {
  R_ASPECT,
  R_BEZEL_OUT,
  R_HOUSE_NUM,
  R_PLANET_RING,
  R_ZODIAC_IN,
  R_ZODIAC_MID,
  R_ZODIAC_OUT,
  buildAstrolabeAspects,
  buildAstrolabeBezelTicks,
  layoutAstrolabePlanets,
  type AstrolabeCardinalAxis,
  type SelectedAspectDetail,
} from "./astrolabeWheelGeometry";
import { AstrolabeBackdropAndHousesLayer } from "./AstrolabeWheelLayers";
import { AstrolabeAspectsLayer } from "./AstrolabeWheelAspects";
import { AstrolabePlanetsLayer } from "./AstrolabeWheelPlanets";

export type { SelectedAspectDetail };

export interface AstrolabeWheelSvgProps {
  palette: AstrolabePalette;
  ascLon: number;
  houses: AstroHouseLike[];
  sortedPlanets: AstroWheelPlanet[];
  aspectsList: AspectLineItem[];
  ascObj?: AstroWheelAngleInfo | null;
  descObj?: AstroWheelAngleInfo | null;
  mcObj?: AstroWheelAngleInfo | null;
  icObj?: AstroWheelAngleInfo | null;
  effectiveShowHouses: boolean;
  effectiveShowPlanets: boolean;
  effectiveShowAspects: boolean;
  effectiveShowAngles: boolean;
  effectiveShowDegrees: boolean;
  showCuspDegrees?: boolean;
  colorWithSign?: boolean;
  effectiveVisibleStars?: string[];
  compact?: boolean;
  mobileClean?: boolean;
  selectedId?: string | null;
  activeHover?: string | null;
  highlightedAspectPair?: [string, string] | null;
  activeAspectFilter?: number | null;
  onPlanetMouseEnter?: (planetId: string, e: React.MouseEvent) => void;
  onPlanetMouseMove?: (e: React.MouseEvent) => void;
  onPlanetMouseLeave?: () => void;
  onPlanetClick?: (planetId: string, e: React.MouseEvent) => void;
  onSelectObject?: (obj: AstroRawObjectLike, trigger: SVGElement) => unknown;
  onSelectAspect?: (aspect: SelectedAspectDetail | null) => void;
  selectedAspectKey?: string | null;
  keyHouseIds?: string[];
  ariaLabel?: string;
  natalPresentation?: boolean;
}

export function AstrolabeWheelSvg({
  palette,
  ascLon,
  houses,
  sortedPlanets,
  aspectsList,
  ascObj,
  descObj,
  mcObj,
  icObj,
  effectiveShowHouses,
  effectiveShowPlanets,
  effectiveShowAspects,
  effectiveShowAngles,
  effectiveShowDegrees,
  showCuspDegrees = true,
  colorWithSign = true,
  effectiveVisibleStars,
  compact = false,
  mobileClean = false,
  selectedId = null,
  activeHover = null,
  highlightedAspectPair = null,
  activeAspectFilter = null,
  onPlanetMouseEnter,
  onPlanetMouseMove,
  onPlanetMouseLeave,
  onPlanetClick,
  onSelectObject,
  onSelectAspect,
  selectedAspectKey = null,
  keyHouseIds = [],
  ariaLabel = "本命占星星盘",
  natalPresentation = false,
}: AstrolabeWheelSvgProps) {
  const [hoveredAspectKey, setHoveredAspectKey] = useState<string | null>(null);
  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, "");

  const rBezelOut = mobileClean ? 397 : R_BEZEL_OUT;
  const rZodiacOut = mobileClean ? 396 : R_ZODIAC_OUT;
  const rZodiacMid = mobileClean ? 368 : R_ZODIAC_MID;
  const rZodiacIn = mobileClean ? 340 : R_ZODIAC_IN;
  const rHouseNum = mobileClean ? 322 : R_HOUSE_NUM;
  const rPlanetRing = R_PLANET_RING;
  const rAspect = mobileClean ? 228 : R_ASPECT;

  const placedPlanets = useMemo(
    () => layoutAstrolabePlanets(sortedPlanets, mobileClean ? 10.0 : compact ? 12.2 : 11.5),
    [sortedPlanets, compact, mobileClean],
  );

  const astrolabeAspects = useMemo(
    () => buildAstrolabeAspects(aspectsList, ascLon, rAspect, palette),
    [aspectsList, ascLon, palette, rAspect],
  );

  const activeSingleAspectKey = hoveredAspectKey || selectedAspectKey;
  const activeSingleAspect = useMemo(
    () => (activeSingleAspectKey ? astrolabeAspects.find((a) => a.key === activeSingleAspectKey) ?? null : null),
    [activeSingleAspectKey, astrolabeAspects],
  );

  const pairFocus = useMemo<[string, string] | null>(() => {
    if (activeSingleAspect) return [activeSingleAspect.p1.id, activeSingleAspect.p2.id];
    return highlightedAspectPair;
  }, [activeSingleAspect, highlightedAspectPair]);

  const pairHasMatchingAspect = Boolean(
    pairFocus &&
      astrolabeAspects.some(
        (a) =>
          (a.p1.id === pairFocus[0] && a.p2.id === pairFocus[1]) ||
          (a.p1.id === pairFocus[1] && a.p2.id === pairFocus[0]),
      ),
  );
  const focusPlanetId = pairFocus ? null : activeHover || selectedId || null;
  const hasAnyFocus = Boolean(pairFocus || focusPlanetId || activeAspectFilter !== null);
  const hasAspectFocus = Boolean(
    activeSingleAspect || pairHasMatchingAspect || focusPlanetId || activeAspectFilter !== null,
  );

  const connectedPlanetIds = useMemo(() => {
    const set = new Set<string>();
    if (pairFocus) {
      set.add(pairFocus[0]);
      set.add(pairFocus[1]);
      return set;
    }
    if (!focusPlanetId || !effectiveShowAspects) return set;
    for (const asp of astrolabeAspects) {
      if (asp.p1.id === focusPlanetId) set.add(asp.p2.id);
      else if (asp.p2.id === focusPlanetId) set.add(asp.p1.id);
    }
    return set;
  }, [pairFocus, focusPlanetId, effectiveShowAspects, astrolabeAspects]);

  const bezelTicks = useMemo(
    () => buildAstrolabeBezelTicks(ascLon, compact, mobileClean),
    [ascLon, compact, mobileClean],
  );

  const cardinalAxes = useMemo(() => {
    const list: AstrolabeCardinalAxis[] = [];
    const allow = (id: string) => !effectiveVisibleStars || isStarSelected(id, effectiveVisibleStars);
    if (ascObj && allow("Asc")) list.push({ id: "Asc", label: "ASC", ...ascObj, color: palette.horizonAxis });
    if (descObj && allow("Desc")) list.push({ id: "Desc", label: "DSC", ...descObj, color: palette.horizonAxis });
    if (mcObj && allow("MC")) list.push({ id: "MC", label: "MC", ...mcObj, color: palette.meridianAxis });
    if (icObj && allow("IC")) list.push({ id: "IC", label: "IC", ...icObj, color: palette.meridianAxis });
    return list;
  }, [ascObj, descObj, mcObj, icObj, effectiveVisibleStars, palette.horizonAxis, palette.meridianAxis]);

  const discGradId = `astrolabe-disc-${uid}`;
  const skyGradId = `astrolabe-sky-${uid}`;
  const glowId = `astrolabe-glow-${uid}`;

  return (
    <svg
      viewBox={mobileClean ? "-38 -38 876 876" : "-46 -46 892 892"}
      className={`pc-astro-svg astrolabe-wheel-svg${compact ? " is-compact" : ""}${mobileClean ? " is-mobile-clean" : ""}`}
      data-astrolabe-wheel="true"
      data-astrolabe-palette={palette.id}
      data-mobile-wheel={compact ? "true" : undefined}
      data-mobile-clean={mobileClean ? "true" : undefined}
      role={natalPresentation && onSelectObject ? "group" : "img"}
      aria-label={ariaLabel}
      style={compact ? { width: "100%", height: "100%", aspectRatio: "1 / 1" } : { aspectRatio: "1 / 1" }}
    >
      <defs>
        <radialGradient id={discGradId} cx="50%" cy="46%" r="54%">
          <stop offset="0%" stopColor={palette.discCenter} />
          <stop offset="100%" stopColor={palette.discEdge} />
        </radialGradient>
        <radialGradient id={skyGradId} cx="50%" cy="45%" r="55%">
          <stop offset="0%" stopColor={palette.innerSkyCenter} />
          <stop offset="100%" stopColor={palette.innerSkyEdge} />
        </radialGradient>
        <filter id={glowId} x="-25%" y="-25%" width="150%" height="150%">
          <feGaussianBlur stdDeviation="2.1" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      <AstrolabeBackdropAndHousesLayer
        palette={palette}
        ascLon={ascLon}
        discGradId={discGradId}
        skyGradId={skyGradId}
        rBezelOut={rBezelOut}
        rZodiacOut={rZodiacOut}
        rZodiacMid={rZodiacMid}
        rZodiacIn={rZodiacIn}
        rHouseNum={rHouseNum}
        rAspect={rAspect}
        bezelTicks={bezelTicks}
        houses={houses}
        keyHouseIds={keyHouseIds}
        cardinalAxes={cardinalAxes}
        ascObj={ascObj}
        mcObj={mcObj}
        effectiveShowHouses={effectiveShowHouses}
        effectiveShowAngles={effectiveShowAngles}
        showCuspDegrees={showCuspDegrees}
        compact={compact}
        mobileClean={mobileClean}
        selectedId={selectedId}
        onSelectObject={onSelectObject}
      />

      {effectiveShowAspects && (
        <AstrolabeAspectsLayer
          palette={palette}
          astrolabeAspects={astrolabeAspects}
          activeAspectFilter={activeAspectFilter}
          pairFocus={pairFocus}
          activeSingleAspectKey={activeSingleAspectKey}
          focusPlanetId={focusPlanetId}
          hasAspectFocus={hasAspectFocus}
          mobileClean={mobileClean}
          compact={compact}
          glowId={glowId}
          selectedAspectKey={selectedAspectKey}
          onHoverAspectKey={setHoveredAspectKey}
          onSelectAspect={onSelectAspect}
        />
      )}

      {effectiveShowPlanets && (
        <AstrolabePlanetsLayer
          palette={palette}
          ascLon={ascLon}
          rZodiacIn={rZodiacIn}
          rPlanetRing={rPlanetRing}
          rAspect={rAspect}
          placedPlanets={placedPlanets}
          pairFocus={pairFocus}
          focusPlanetId={focusPlanetId}
          connectedPlanetIds={connectedPlanetIds}
          hasAnyFocus={hasAnyFocus}
          activeAspectFilter={activeAspectFilter}
          colorWithSign={colorWithSign}
          effectiveShowDegrees={effectiveShowDegrees}
          compact={compact}
          mobileClean={mobileClean}
          selectedId={selectedId}
          onPlanetMouseEnter={onPlanetMouseEnter}
          onPlanetMouseMove={onPlanetMouseMove}
          onPlanetMouseLeave={onPlanetMouseLeave}
          onPlanetClick={onPlanetClick}
          onSelectObject={onSelectObject}
          onSelectAspect={onSelectAspect}
        />
      )}
    </svg>
  );
}
