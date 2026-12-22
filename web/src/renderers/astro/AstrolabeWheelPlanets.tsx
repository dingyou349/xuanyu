import React from "react";
import { ASTRO_GLYPHS, HOUSE_ZH_NAMES, UNICODE_FALLBACK, ZODIAC_SIGNS } from "./astroConstants";
import { CX, CY, toCoord } from "./astroWheelMath";
import { ASTRO_WHEEL_TEXT_FONT } from "./astroWheelPresentation";
import { AstrolabePlanetGlyph, AstrolabeRetroGlyph, hasPlanetVectorGlyph } from "./astroGlyphVectors";
import type { AstroElementKey, AstrolabePalette } from "./astroWheelPalettes";
import type { AstroRawObjectLike } from "./astroTypes";
import {
  R_PLANET_DEG,
  R_PLANET_RING,
  type AstrolabePlacedPlanet,
  type SelectedAspectDetail,
} from "./astrolabeWheelGeometry";

export function AstrolabePlanetsLayer({
  palette,
  ascLon,
  rZodiacIn,
  rPlanetRing,
  rAspect,
  placedPlanets,
  pairFocus,
  focusPlanetId,
  connectedPlanetIds,
  hasAnyFocus,
  activeAspectFilter,
  colorWithSign,
  effectiveShowDegrees,
  compact,
  mobileClean,
  selectedId,
  onPlanetMouseEnter,
  onPlanetMouseMove,
  onPlanetMouseLeave,
  onPlanetClick,
  onSelectObject,
  onSelectAspect,
}: {
  palette: AstrolabePalette;
  ascLon: number;
  rZodiacIn: number;
  rPlanetRing: number;
  rAspect: number;
  placedPlanets: readonly AstrolabePlacedPlanet[];
  pairFocus: [string, string] | null;
  focusPlanetId: string | null;
  connectedPlanetIds: Set<string>;
  hasAnyFocus: boolean;
  activeAspectFilter: number | null;
  colorWithSign: boolean;
  effectiveShowDegrees: boolean;
  compact: boolean;
  mobileClean: boolean;
  selectedId: string | null;
  onPlanetMouseEnter?: (planetId: string, e: React.MouseEvent) => void;
  onPlanetMouseMove?: (e: React.MouseEvent) => void;
  onPlanetMouseLeave?: () => void;
  onPlanetClick?: (planetId: string, e: React.MouseEvent) => void;
  onSelectObject?: (obj: AstroRawObjectLike, trigger: SVGElement) => unknown;
  onSelectAspect?: (aspect: SelectedAspectDetail | null) => void;
}) {
  const coord = (lon: number, radius: number) => toCoord(lon, radius, ascLon, CX, CY);
  const signColorOf = (signId: string) => {
    const signObj = ZODIAC_SIGNS.find((s) => s.id === signId);
    const el = (signObj?.element || "fire") as AstroElementKey;
    return palette.elements[el];
  };

  return (
    <g className="astrolabe-planets-layer">
      {placedPlanets.map(({ point: p, displayLon }) => {
        const isPrimaryFocus = pairFocus
          ? p.id === pairFocus[0] || p.id === pairFocus[1]
          : focusPlanetId === p.id;
        const isPartner = Boolean(!pairFocus && focusPlanetId && !isPrimaryFocus && connectedPlanetIds.has(p.id));
        const isDimmed = Boolean(hasAnyFocus && activeAspectFilter === null && !isPrimaryFocus && !isPartner);

        const elColor = colorWithSign ? signColorOf(p.sign) : palette.textPrimary;
        const trueOuterTickA = coord(p.lon, rZodiacIn);
        const trueOuterTickB = coord(p.lon, rZodiacIn - 7);
        const pGlyph = coord(displayLon, mobileClean ? rPlanetRing : compact ? 280 : R_PLANET_RING);
        const pDeg = coord(displayLon, compact ? 240 : R_PLANET_DEG);
        const trueInnerDot = coord(p.lon, rAspect);

        const houseLabel = p.house == null ? "宫位未提供" : HOUSE_ZH_NAMES[p.house] || `第${p.house}宫`;
        const ariaDesc = `${p.zh}，${p.signZh || p.sign} ${p.deg}°${String(p.min).padStart(2, "0")}′，${houseLabel}${p.isRetrograde ? "，逆行" : ""}`;
        const useVector = hasPlanetVectorGlyph(p.id);
        const glyphSize = mobileClean ? 33 : compact ? 35 : 34;
        const isMidpointGlyph = p.id === "MoonSun" || p.id === "SaturnMars" || p.id === "JupiterVenus";

        return (
          <React.Fragment key={`astrolabe-planet-${p.id}`}>
            <g className={isDimmed ? "is-dimmed" : undefined} pointerEvents="none">
              {!mobileClean && (
                <line
                  x1={trueOuterTickA.x}
                  y1={trueOuterTickA.y}
                  x2={trueOuterTickB.x}
                  y2={trueOuterTickB.y}
                  stroke={elColor}
                  strokeWidth={isPrimaryFocus ? 2.5 : 1.85}
                />
              )}
              <line
                x1={mobileClean ? pGlyph.x : trueOuterTickB.x}
                y1={mobileClean ? pGlyph.y : trueOuterTickB.y}
                x2={mobileClean ? trueInnerDot.x : pGlyph.x}
                y2={mobileClean ? trueInnerDot.y : pGlyph.y}
                stroke={mobileClean ? palette.ringStroke : elColor}
                strokeWidth={mobileClean ? "1.1" : "1.0"}
                strokeDasharray={mobileClean ? undefined : "2.5 2.5"}
                opacity={isPrimaryFocus ? 0.92 : mobileClean ? 0.68 : 0.48}
              />
              {mobileClean && p.isRetrograde ? (
                <circle
                  data-retrograde-dot="true"
                  cx={trueInnerDot.x}
                  cy={trueInnerDot.y}
                  r={isPrimaryFocus ? 4.4 : 3.8}
                  fill={palette.innerSkyCenter}
                  stroke={elColor}
                  strokeWidth="2"
                  opacity="0.96"
                />
              ) : (
                <circle
                  cx={trueInnerDot.x}
                  cy={trueInnerDot.y}
                  r={mobileClean ? (isPrimaryFocus ? 4.2 : 3.5) : isPrimaryFocus ? 3.5 : 2.1}
                  fill={elColor}
                  opacity={isPrimaryFocus ? 1 : mobileClean ? 0.92 : 0.78}
                />
              )}
            </g>

            <g
              data-natal-point={p.id}
              data-mobile-point={compact ? p.id : undefined}
              data-aspect-partner={isPartner ? "true" : undefined}
              data-touch-tooltip-trigger="true"
              className={`planet-column-node${isPrimaryFocus ? " active" : ""}${isPartner ? " is-aspect-partner" : ""}${isDimmed ? " is-dimmed" : ""}`}
              role={onSelectObject ? "button" : undefined}
              tabIndex={onSelectObject ? 0 : undefined}
              aria-label={ariaDesc}
              aria-pressed={onSelectObject ? selectedId === p.id : undefined}
              style={{ cursor: "pointer" }}
              onMouseEnter={(e) => onPlanetMouseEnter?.(p.id, e)}
              onMouseMove={onPlanetMouseMove}
              onMouseLeave={onPlanetMouseLeave}
              onClick={(event) => {
                onSelectAspect?.(null);
                if (!onSelectObject?.(p, event.currentTarget)) {
                  onPlanetClick?.(p.id, event);
                }
              }}
              onKeyDown={(event) => {
                if ((event.key === "Enter" || event.key === " ") && onSelectObject) {
                  event.preventDefault();
                  event.stopPropagation();
                  onSelectAspect?.(null);
                  onSelectObject(p, event.currentTarget);
                }
              }}
            >
              <title>{ariaDesc}</title>
              <circle
                cx={pGlyph.x}
                cy={pGlyph.y}
                r={compact ? 26 : 21}
                fill={isPrimaryFocus ? palette.focusFill : "transparent"}
                stroke={isPrimaryFocus ? palette.focusRing : isPartner ? palette.ringStroke : "none"}
                strokeWidth={isPrimaryFocus ? 1.8 : isPartner ? 1.1 : 0}
                strokeDasharray={isPartner && !isPrimaryFocus ? "2.5 2.5" : undefined}
                pointerEvents="all"
              />
              {useVector ? (
                <g data-natal-glyph={p.id}>
                  <AstrolabePlanetGlyph
                    planetId={p.id}
                    x={pGlyph.x}
                    y={pGlyph.y}
                    size={glyphSize}
                    color={elColor}
                    strokeWidth={isPrimaryFocus ? 2.5 : 2.25}
                  />
                </g>
              ) : (
                <text
                  data-natal-glyph={p.id}
                  x={pGlyph.x}
                  y={pGlyph.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={elColor}
                  stroke={palette.discCenter}
                  strokeWidth="3.2"
                  paintOrder="stroke"
                  fontSize={isMidpointGlyph ? (compact ? 24 : 21) : compact ? 20 : 18}
                  fontWeight={isMidpointGlyph ? "400" : "700"}
                  fontFamily={isMidpointGlyph ? "ywastrochart" : ASTRO_WHEEL_TEXT_FONT}
                >
                  {isMidpointGlyph
                    ? ASTRO_GLYPHS.planets[p.id] || UNICODE_FALLBACK.planets[p.id]
                    : UNICODE_FALLBACK.planets[p.id] || p.id.slice(0, 3)}
                </text>
              )}

              {!mobileClean &&
                (p.stationState === "S" ? (
                  <text
                    x={pGlyph.x + (compact ? 17 : 16)}
                    y={pGlyph.y - (compact ? 14 : 13)}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={palette.retroColor}
                    stroke={palette.discCenter}
                    strokeWidth="2.8"
                    paintOrder="stroke"
                    fontSize={compact ? 11.5 : 11}
                    fontWeight="800"
                    fontFamily={ASTRO_WHEEL_TEXT_FONT}
                  >
                    S
                  </text>
                ) : p.isRetrograde ? (
                  <AstrolabeRetroGlyph
                    x={pGlyph.x + (compact ? 17 : 16)}
                    y={pGlyph.y - (compact ? 14 : 13)}
                    size={compact ? 13.5 : 13}
                    color={palette.retroColor}
                    strokeWidth={2.4}
                  />
                ) : null)}

              {!mobileClean && effectiveShowDegrees && (
                <text
                  data-natal-planet-degree={p.id}
                  className="wheel-tabular-num"
                  x={pDeg.x}
                  y={pDeg.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={palette.textPrimary}
                  stroke={palette.discCenter}
                  strokeWidth="3.6"
                  paintOrder="stroke"
                  fontSize={compact ? 14.5 : 14}
                  fontWeight={isPrimaryFocus ? 700 : 600}
                  fontFamily={ASTRO_WHEEL_TEXT_FONT}
                >
                  {compact ? `${p.deg}°` : `${p.deg}°${String(p.min).padStart(2, "0")}′`}
                </text>
              )}
            </g>
          </React.Fragment>
        );
      })}
    </g>
  );
}
