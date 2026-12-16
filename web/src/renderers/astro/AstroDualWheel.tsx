import React, { useId, useMemo, useState } from "react";
import { ThemeId } from "../../theme/index";
import { getChartAspectColor, useChartPalette } from "../../design/useChartPalette";
import { useAstroWheelAppearance } from "./useAstroWheelAppearance";
import { AstroWheelToolbar } from "./AstroWheelToolbar";
import { AspectIcon } from "../../components/shared/AspectIcon";
import { PLANET_ZH, ZODIAC_SIGNS, splitDeg } from "./astroConstants";
import { synthesizeHouses } from "./astroWheelMath";
import {
  computeDualWheelCrossAspects,
  declusterDualRing,
  type DeclusteredDualPlanet,
  type DualWheelCrossAspect,
  type DualWheelHouse,
  type DualWheelPlanet,
} from "./astroDualWheelModel";
import { DualWheelAspectsAndPlanetsLayer, DualWheelStructureLayer } from "./AstroDualWheelRings";

export type { DualWheelPlanet, DualWheelHouse, DualWheelCrossAspect };

export interface AstroDualWheelProps {
  innerPoints: DualWheelPlanet[];
  outerPoints: DualWheelPlanet[];
  innerHouses?: DualWheelHouse[];
  outerHouses?: DualWheelHouse[];
  innerLabel?: string;
  outerLabel?: string;
  ascLon?: number;
  theme?: ThemeId;
  ariaLabel?: string;
  crossAspects?: DualWheelCrossAspect[];
  /** External [innerId, outerId] pair for bidirectional cross-aspect highlighting. */
  highlightedPair?: [string, string] | null;
  onSelectObject?: (obj: DeclusteredDualPlanet) => void;
}

export function AstroDualWheel({
  innerPoints,
  outerPoints,
  innerHouses = [],
  innerLabel = "星盘A (内盘)",
  outerLabel = "星盘B (外盘)",
  ascLon: propAscLon,
  theme,
  ariaLabel = "合盘星图轮盘",
  crossAspects: propCrossAspects,
  highlightedPair = null,
  onSelectObject,
}: AstroDualWheelProps) {
  const glowFilterId = `dual-aspect-glow-${useId().replace(/:/g, "")}`;
  const [activeHover, setActiveHover] = useState<{ ring: "inner" | "outer"; id: string } | null>(null);
  const chartPalette = useChartPalette(theme);
  const {
    visualStyle: wheelVisualStyle,
    palette: mineralPalette,
    isAstrolabe: isAstrolabeStyle,
  } = useAstroWheelAppearance(theme);

  const elementColors = isAstrolabeStyle ? mineralPalette.elements : chartPalette.elements;
  const aspectColor = (deg: number) =>
    (isAstrolabeStyle ? mineralPalette.aspects[deg] : undefined) || getChartAspectColor(chartPalette, deg);
  const strokeColor = isAstrolabeStyle
    ? mineralPalette.ringStroke
    : theme
      ? chartPalette.stroke
      : `var(--theme-ring-stroke, ${chartPalette.stroke})`;
  const strokeSubtle = isAstrolabeStyle
    ? mineralPalette.ringSubtle
    : theme
      ? chartPalette.strokeSubtle
      : `var(--theme-ring-stroke-subtle, ${chartPalette.strokeSubtle})`;
  const backgroundGradient = isAstrolabeStyle ? mineralPalette.discEdge : chartPalette.disc;
  const houseNumColor = isAstrolabeStyle ? mineralPalette.houseNum : chartPalette.textMuted;
  const minuteTextColor = isAstrolabeStyle ? mineralPalette.textMuted : chartPalette.textMuted;
  const degTextColor = isAstrolabeStyle ? mineralPalette.textPrimary : chartPalette.text;
  const centerDiscFill = isAstrolabeStyle ? mineralPalette.innerSkyCenter : chartPalette.surfaceRaised;
  const bezelRing = isAstrolabeStyle ? mineralPalette.ringSubtle : chartPalette.strokeSubtle;
  const tickMajor = isAstrolabeStyle ? mineralPalette.tickMajor : chartPalette.stroke;
  const tickMedium = isAstrolabeStyle ? mineralPalette.tickMid : chartPalette.strokeSubtle;
  const tickMinor = isAstrolabeStyle ? mineralPalette.tickMinor : chartPalette.spoke;
  const horizonAccent = isAstrolabeStyle ? mineralPalette.horizonAxis : chartPalette.axisHorizon;

  const innerAsc =
    propAscLon ??
    innerPoints.find((p) => p.id === "Asc" || p.name === "Asc" || p.id === "ASC")?.lon ??
    innerHouses.find((h) => h.id === "House1" || h.id === "house1")?.lon ??
    0;

  const ascLon = ((innerAsc % 360) + 360) % 360;

  const houses = useMemo(() => synthesizeHouses(innerHouses, ascLon), [innerHouses, ascLon]);

  const planetElements = isAstrolabeStyle ? mineralPalette.elements : undefined;
  const declusteredInner = useMemo(() => declusterDualRing(innerPoints, planetElements), [innerPoints, planetElements]);
  const declusteredOuter = useMemo(() => declusterDualRing(outerPoints, planetElements), [outerPoints, planetElements]);

  const aspectsList = useMemo(
    () =>
      computeDualWheelCrossAspects({
        propCrossAspects,
        declusteredInner,
        declusteredOuter,
        ascLon,
        aspectColor,
      }),
    [propCrossAspects, declusteredInner, declusteredOuter, ascLon, isAstrolabeStyle, mineralPalette, chartPalette],
  );

  const ascSignIdx = Math.floor(ascLon / 30);
  const ascSignObj = ZODIAC_SIGNS[ascSignIdx] || ZODIAC_SIGNS[0];
  const [ascDeg, ascMin] = splitDeg(ascLon % 30);

  const hoveredPlanet = useMemo(() => {
    if (!activeHover) return null;
    const pool = activeHover.ring === "inner" ? declusteredInner : declusteredOuter;
    const point = pool.find((item) => item.id === activeHover.id);
    if (!point) return null;
    const related = aspectsList.filter((asp) =>
      activeHover.ring === "inner" ? asp.idA === activeHover.id : asp.idB === activeHover.id,
    );
    return { ring: activeHover.ring, point, related };
  }, [activeHover, declusteredInner, declusteredOuter, aspectsList]);

  const connectedInnerIds = useMemo(() => {
    const ids = new Set<string>();
    if (!activeHover) return ids;
    for (const asp of aspectsList) {
      if (activeHover.ring === "outer" && asp.idB === activeHover.id) ids.add(asp.idA);
    }
    return ids;
  }, [activeHover, aspectsList]);

  const connectedOuterIds = useMemo(() => {
    const ids = new Set<string>();
    if (!activeHover) return ids;
    for (const asp of aspectsList) {
      if (activeHover.ring === "inner" && asp.idA === activeHover.id) ids.add(asp.idB);
    }
    return ids;
  }, [activeHover, aspectsList]);

  return (
    <div
      className="pc-astro-wheel-container"
      data-wheel-visual={wheelVisualStyle}
      data-astrolabe-palette={mineralPalette.id}
      style={{
        width: "100%",
        maxWidth: 620,
        margin: "0 auto",
        background: isAstrolabeStyle ? mineralPalette.discEdge : backgroundGradient,
      }}
    >
      <div className="wheel-svg-viewport" style={{ width: "100%", aspectRatio: "1 / 1" }}>
        <svg
          viewBox="0 0 800 800"
          className="pc-astro-svg pc-astro-dual-svg"
          role="img"
          aria-label={ariaLabel}
          style={{
            width: "100%",
            height: "100%",
            aspectRatio: "1 / 1",
            borderRadius: "50%",
            display: "block",
          }}
        >
          <defs>
            <filter id={glowFilterId} x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="1.4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <DualWheelStructureLayer
            ascLon={ascLon}
            houses={houses}
            ascDeg={ascDeg}
            ascMin={ascMin}
            ascSignObj={ascSignObj}
            isAstrolabeStyle={isAstrolabeStyle}
            mineralPalette={mineralPalette}
            elementColors={elementColors}
            strokeColor={strokeColor}
            strokeSubtle={strokeSubtle}
            centerDiscFill={centerDiscFill}
            bezelRing={bezelRing}
            tickMajor={tickMajor}
            tickMedium={tickMedium}
            tickMinor={tickMinor}
            horizonAccent={horizonAccent}
            degTextColor={degTextColor}
            houseNumColor={houseNumColor}
            minuteTextColor={minuteTextColor}
          />
          <DualWheelAspectsAndPlanetsLayer
            ascLon={ascLon}
            aspectsList={aspectsList}
            declusteredInner={declusteredInner}
            declusteredOuter={declusteredOuter}
            innerLabel={innerLabel}
            outerLabel={outerLabel}
            highlightedPair={highlightedPair}
            activeHover={activeHover}
            connectedInnerIds={connectedInnerIds}
            connectedOuterIds={connectedOuterIds}
            isAstrolabeStyle={isAstrolabeStyle}
            glowFilterId={glowFilterId}
            centerDiscFill={centerDiscFill}
            degTextColor={degTextColor}
            minuteTextColor={minuteTextColor}
            onHover={setActiveHover}
            onSelectObject={onSelectObject}
          />
        </svg>
        {hoveredPlanet && (
          <div className="wheel-telemetry-hud" data-wheel-telemetry-hud="dual" aria-label="双盘星曜遥测读数">
            <div className="wheel-telemetry-head">
              <span className="wheel-telemetry-ring-tag">
                {hoveredPlanet.ring === "inner" ? "内盘" : "外盘"}
              </span>
              <span className="wheel-telemetry-name">{hoveredPlanet.point.zh}</span>
              <span className="wheel-telemetry-coord xy-telemetry-num">
                {hoveredPlanet.point.signZh}座 {String(hoveredPlanet.point.deg).padStart(2, "0")}°
                {String(hoveredPlanet.point.min).padStart(2, "0")}′
              </span>
            </div>
            {hoveredPlanet.related.length > 0 && (
              <div className="wheel-telemetry-aspects">
                {hoveredPlanet.related.slice(0, 4).map((asp, idx) => {
                  const otherId = hoveredPlanet.ring === "inner" ? asp.idB : asp.idA;
                  return (
                    <span
                      key={idx}
                      className="wheel-telemetry-asp-chip xy-telemetry-num"
                      style={{ borderColor: asp.color }}
                    >
                      <em style={{ color: asp.color }}>{asp.aspDeg}°</em>
                      <span>{PLANET_ZH[otherId] || otherId}</span>
                      {typeof asp.orb === "number" && <small>±{asp.orb.toFixed(1)}°</small>}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      <div
        className="wheel-toolbar"
        style={{
          order: -1,
          width: "100%",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 8,
          marginBottom: 4,
        }}
      >
        <span className="wheel-art-badge-btn inline-flex items-center gap-1" style={{ fontSize: 11, cursor: "default" }}>
          <svg viewBox="0 0 20 12" width={14} height={9} fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <circle cx="7" cy="6" r="4.2" />
            <circle cx="13" cy="6" r="4.2" />
          </svg>
          双盘对照 · 内圈: {innerLabel} / 外圈: {outerLabel}
        </span>
        <AstroWheelToolbar ariaLabel="合盘双轮样式控制" />
      </div>

      <div className="wheel-aspect-legend">
        {(
          [
            [120, "拱 120°"],
            [60, "六合 60°"],
            [90, "刑 90°"],
            [180, "冲 180°"],
            [0, "合 0°"],
          ] as const
        ).map(([deg, label]) => (
          <span key={deg} className="legend-item">
            <i className="legend-dot" style={{ background: aspectColor(deg) }} />
            <AspectIcon aspect={deg} size={13} /> {label}
          </span>
        ))}
      </div>
    </div>
  );
}
