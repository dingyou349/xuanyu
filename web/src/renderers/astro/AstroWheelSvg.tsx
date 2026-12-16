import React from "react";
import {
  R_ASPECT,
  R_CUSP_DEG,
  R_CUSP_IN,
  R_HOUSE_DIV,
  R_HOUSE_NUM,
  R_OUTER,
  referenceHiddenPlanetRadii,
  referenceSingleWheelGeometry,
  type AspectLineItem,
} from "./astroWheelMath";
import type { CenterExtra } from "./referenceCenterExtras";
import type { AngularTriad } from "./referenceAngularTriads";
import type { Su27Data } from "./referenceSu27";
import { useAstroMeaningTooltip } from "./AstroMeaningTooltip";
import type { AstroTermsTable } from "./astroClassicalBridge";
import type {
  AstroFixedStarEntry,
  AstroHouseLike,
  AstroRawObjectLike,
  AstroWheelAngleInfo,
  AstroWheelPlanet,
} from "./astroTypes";
import { AstroWheelSvgOuterRings } from "./AstroWheelSvgRings";
import { AstroWheelSvgHousesAxes } from "./AstroWheelSvgHousesAxes";
import { AstroWheelSvgPlanets } from "./AstroWheelSvgPlanets";
import {
  AstroWheelSvgAspectChords,
  AstroWheelSvgOverlays,
  type HoraryOverlayConfig,
} from "./AstroWheelSvgOverlays";

export interface AstroWheelSvgProps {
  backgroundGradient: string;
  strokeColor: string;
  strokeSubtle: string;
  houseNumColor: string;
  minuteTextColor: string;
  degTextColor: string;
  retroColor: string;
  centerDiscFill: string;
  effectiveShowHouses: boolean;
  houses: AstroHouseLike[];
  effectiveShowAngles: boolean;
  showCuspDegrees?: boolean;
  referenceAngleLines?: boolean;
  referenceAxisPoints?: Array<{ id: string; lon: number }>;
  boundsTable?: AstroTermsTable;
  boundsColorWithSign?: boolean;
  outerDegreeTicks?: boolean;
  innerDegreeTicks?: boolean;
  ascObj: AstroWheelAngleInfo | null;
  descObj?: AstroWheelAngleInfo | null;
  mcObj: AstroWheelAngleInfo | null;
  effectiveShowAspects: boolean;
  referenceAspectStyle?: boolean;
  natalPresentation?: boolean;
  referencePalette?: boolean;
  referenceGeometry?: ReturnType<typeof referenceSingleWheelGeometry>;
  centerExtras?: CenterExtra[];
  centerExtrasScale?: number;
  angularTriads?: AngularTriad[];
  angularTriadScale?: number;
  showSu28Text?: boolean;
  fixedStarSu28?: AstroFixedStarEntry[];
  su27Data?: Su27Data | null;
  aspectsList: AspectLineItem[];
  effectiveShowPlanets: boolean;
  effectiveShowDegrees?: boolean;
  referencePointStyle?: { colorWithSign: boolean; textForward: boolean };
  zodiacBand?: boolean;
  zodiacHighlightSign?: string | null;
  zodiacBandRulers?: boolean;
  zodiacBandTriplicity?: boolean;
  zodiacBandTriplicitySystem?: string;
  zodiacBandDiurnal?: boolean;
  keyHouseIds?: string[];
  horaryOverlay?: HoraryOverlayConfig | null;
  horaryObjects?: AstroRawObjectLike[];
  sortedPlanets: AstroWheelPlanet[];
  activeHover: string | null;
  effectiveVisibleStars?: string[];
  ascLon: number;
  onPlanetMouseEnter: (planetId: string, e: React.MouseEvent) => void;
  onPlanetMouseMove: (e: React.MouseEvent) => void;
  onPlanetMouseLeave: () => void;
  onPlanetClick?: (planetId: string, e: React.MouseEvent) => void;
  onSelectObject?: (obj: AstroWheelPlanet, trigger: SVGElement) => unknown;
  selectedId?: string | null;
  highlightedAspectPair?: [string, string] | null;
  astrolabeStyle?: boolean;
  ariaLabel?: string;
}

export function AstroWheelSvg({
  backgroundGradient,
  strokeColor,
  strokeSubtle,
  houseNumColor,
  minuteTextColor,
  degTextColor,
  retroColor,
  centerDiscFill,
  effectiveShowHouses,
  houses,
  effectiveShowAngles,
  showCuspDegrees = true,
  referenceAngleLines,
  referenceAxisPoints = [],
  boundsTable,
  boundsColorWithSign = true,
  outerDegreeTicks = false,
  innerDegreeTicks = false,
  ascObj,
  mcObj,
  effectiveShowAspects,
  referenceAspectStyle = false,
  natalPresentation = false,
  referencePalette = false,
  referenceGeometry,
  centerExtras = [],
  centerExtrasScale = 1,
  angularTriads = [],
  angularTriadScale = 1,
  showSu28Text = false,
  fixedStarSu28,
  su27Data,
  aspectsList,
  effectiveShowPlanets,
  effectiveShowDegrees = true,
  referencePointStyle,
  zodiacBand = false,
  zodiacHighlightSign,
  zodiacBandRulers = false,
  zodiacBandTriplicity = false,
  zodiacBandTriplicitySystem = "Dorothean",
  zodiacBandDiurnal = true,
  keyHouseIds = [],
  horaryOverlay,
  horaryObjects = [],
  sortedPlanets,
  activeHover,
  effectiveVisibleStars,
  ascLon,
  onPlanetMouseEnter,
  onPlanetMouseMove,
  onPlanetMouseLeave,
  onPlanetClick,
  onSelectObject,
  selectedId,
  highlightedAspectPair = null,
  astrolabeStyle = false,
  ariaLabel = "高精度古典占星盘 · 实际行星黄经",
}: AstroWheelSvgProps) {
  const meaning = useAstroMeaningTooltip();
  const { close: closeMeaning } = meaning;
  React.useEffect(() => closeMeaning(), [sortedPlanets, houses, aspectsList, closeMeaning]);

  const hiddenPlanetRadii =
    referenceAngleLines !== undefined && !effectiveShowPlanets ? referenceHiddenPlanetRadii(!!boundsTable) : null;
  const outerRadius = referenceGeometry?.outer ?? R_OUTER;
  const cuspInner = referenceGeometry?.cuspInner ?? R_CUSP_IN;
  const cuspText = referenceGeometry?.cuspText ?? R_CUSP_DEG;
  const scale = referenceGeometry?.scale ?? 1;
  const planetOuter = referenceGeometry?.planetOuter ?? R_CUSP_IN - (boundsTable ? 20 : 0);
  const houseOuter = referenceGeometry?.houseOuter ?? hiddenPlanetRadii?.houseOuter ?? R_HOUSE_DIV;
  const houseInner = referenceGeometry?.houseInner ?? hiddenPlanetRadii?.aspect ?? R_ASPECT;
  const houseNumberRadius =
    referenceGeometry?.houseNumber ?? (hiddenPlanetRadii ? (houseOuter + houseInner) / 2 : R_HOUSE_NUM);
  const aspectRadius = referenceGeometry?.aspect ?? houseInner - (su27Data ? 90 : 0);
  const referenceSectors = referencePalette && !!referenceGeometry && referenceAngleLines !== undefined;
  const useAstrolabeDecor = Boolean(astrolabeStyle && natalPresentation && !referencePalette && !referenceSectors);

  const focusId = activeHover || selectedId || null;
  const pairSet = React.useMemo(
    () => (highlightedAspectPair ? new Set(highlightedAspectPair) : null),
    [highlightedAspectPair],
  );
  const hasAnyFocus = Boolean(pairSet || focusId);
  const connectedPlanetIds = React.useMemo(() => {
    const connected = new Set<string>();
    if (pairSet) {
      pairSet.forEach((id) => connected.add(id));
      return connected;
    }
    if (!focusId || !effectiveShowAspects) return connected;
    for (const asp of aspectsList) {
      if (asp.p1?.id === focusId && asp.p2?.id) connected.add(asp.p2.id);
      else if (asp.p2?.id === focusId && asp.p1?.id) connected.add(asp.p1.id);
    }
    return connected;
  }, [pairSet, focusId, effectiveShowAspects, aspectsList]);
  const showDefaultHorologicalBezel = !outerDegreeTicks && !referenceSectors && !su27Data;

  return (
    <>
      <svg
        data-reference-palette={referencePalette ? "true" : undefined}
        viewBox="0 0 800 800"
        className="pc-astro-svg"
        style={{
          width: natalPresentation ? undefined : "100%",
          height: natalPresentation ? undefined : "100%",
          aspectRatio: "1 / 1",
          background: natalPresentation ? undefined : backgroundGradient,
          borderRadius: "50%",
        }}
        role={natalPresentation && onSelectObject ? "group" : "img"}
        aria-label={ariaLabel}
      >
        <defs>
          <filter id="planet-hover-glow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="2.6" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
          <filter id="aspect-focus-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="1.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <AstroWheelSvgOuterRings
          ascLon={ascLon}
          outerRadius={outerRadius}
          cuspInner={cuspInner}
          cuspText={cuspText}
          scale={scale}
          referenceGeometry={referenceGeometry}
          referenceSectors={referenceSectors}
          referencePalette={referencePalette}
          referenceAngleLines={referenceAngleLines}
          referencePointStyle={referencePointStyle}
          useAstrolabeDecor={useAstrolabeDecor}
          natalPresentation={natalPresentation}
          outerDegreeTicks={outerDegreeTicks}
          showDefaultHorologicalBezel={showDefaultHorologicalBezel}
          zodiacBand={zodiacBand}
          zodiacHighlightSign={zodiacHighlightSign}
          zodiacBandRulers={zodiacBandRulers}
          zodiacBandTriplicity={zodiacBandTriplicity}
          zodiacBandTriplicitySystem={zodiacBandTriplicitySystem}
          zodiacBandDiurnal={zodiacBandDiurnal}
          boundsTable={boundsTable}
          boundsColorWithSign={boundsColorWithSign}
          showCuspDegrees={showCuspDegrees}
          houses={houses}
          centerExtrasScale={centerExtrasScale}
          strokeColor={strokeColor}
          strokeSubtle={strokeSubtle}
          degTextColor={degTextColor}
          meaning={meaning}
        />

        <AstroWheelSvgHousesAxes
          ascLon={ascLon}
          cuspText={cuspText}
          scale={scale}
          planetOuter={planetOuter}
          houseOuter={houseOuter}
          houseInner={houseInner}
          houseNumberRadius={houseNumberRadius}
          referenceGeometry={referenceGeometry}
          referenceSectors={referenceSectors}
          referenceAngleLines={referenceAngleLines}
          referenceAxisPoints={referenceAxisPoints}
          useAstrolabeDecor={useAstrolabeDecor}
          natalPresentation={natalPresentation}
          outerDegreeTicks={outerDegreeTicks}
          innerDegreeTicks={innerDegreeTicks}
          zodiacBand={zodiacBand}
          effectiveShowHouses={effectiveShowHouses}
          effectiveShowPlanets={effectiveShowPlanets}
          effectiveShowAngles={effectiveShowAngles}
          showCuspDegrees={showCuspDegrees}
          houses={houses}
          ascObj={ascObj}
          mcObj={mcObj}
          effectiveVisibleStars={effectiveVisibleStars}
          su27Data={su27Data}
          strokeColor={strokeColor}
          strokeSubtle={strokeSubtle}
          centerDiscFill={centerDiscFill}
          degTextColor={degTextColor}
          houseNumColor={houseNumColor}
          minuteTextColor={minuteTextColor}
          meaning={meaning}
        />

        {effectiveShowAspects && (
          <AstroWheelSvgAspectChords
            aspectsList={aspectsList}
            pairSet={pairSet}
            highlightedAspectPair={highlightedAspectPair}
            focusId={focusId}
            hasAnyFocus={hasAnyFocus}
            useAstrolabeDecor={useAstrolabeDecor}
            natalPresentation={natalPresentation}
            referenceAspectStyle={referenceAspectStyle}
            scale={scale}
            ascLon={ascLon}
            centerDiscFill={centerDiscFill}
            meaning={meaning}
          />
        )}

        {effectiveShowPlanets && (
          <AstroWheelSvgPlanets
            sortedPlanets={sortedPlanets}
            aspectsList={aspectsList}
            pairSet={pairSet}
            focusId={focusId}
            hasAnyFocus={hasAnyFocus}
            connectedPlanetIds={connectedPlanetIds}
            effectiveShowAspects={effectiveShowAspects}
            effectiveShowDegrees={effectiveShowDegrees}
            referenceGeometry={referenceGeometry}
            referencePointStyle={referencePointStyle}
            referencePalette={referencePalette}
            useAstrolabeDecor={useAstrolabeDecor}
            natalPresentation={natalPresentation}
            scale={scale}
            ascLon={ascLon}
            strokeColor={strokeColor}
            degTextColor={degTextColor}
            minuteTextColor={minuteTextColor}
            retroColor={retroColor}
            showSu28Text={showSu28Text}
            fixedStarSu28={fixedStarSu28}
            selectedId={selectedId}
            meaning={meaning}
            onPlanetMouseEnter={onPlanetMouseEnter}
            onPlanetMouseMove={onPlanetMouseMove}
            onPlanetMouseLeave={onPlanetMouseLeave}
            onPlanetClick={onPlanetClick}
            onSelectObject={onSelectObject}
          />
        )}

        <AstroWheelSvgOverlays
          ascLon={ascLon}
          outerRadius={outerRadius}
          cuspInner={cuspInner}
          planetOuter={planetOuter}
          houseInner={houseInner}
          aspectRadius={aspectRadius}
          scale={scale}
          strokeColor={strokeColor}
          houses={houses}
          keyHouseIds={keyHouseIds}
          boundsTable={boundsTable}
          horaryOverlay={horaryOverlay}
          horaryObjects={horaryObjects}
          centerExtras={centerExtras}
          centerExtrasScale={centerExtrasScale}
          angularTriads={angularTriads}
          angularTriadScale={angularTriadScale}
        />
      </svg>
      {meaning.tooltip}
    </>
  );
}
