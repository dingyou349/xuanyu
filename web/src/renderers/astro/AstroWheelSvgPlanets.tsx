import React from "react";
import { HOUSE_ZH_NAMES } from "./astroConstants";
import { ZodiacSvgGlyph } from "./ZodiacGlyph";
import { hasPlanetGlyph, PlanetSvgIcon } from "../../components/shared/PlanetIcon";
import { MotionSvgIcon } from "../../components/shared/AspectIcon";
import { referenceSingleWheelGeometry, toCoord, type AspectLineItem } from "./astroWheelMath";
import { referenceSu28Text } from "./referenceSu28";
import { meaningLabel, planetMeaning, signMeaning } from "./AstroMeaningTooltip";
import { ASTRO_WHEEL_GLYPH_FONT, ASTRO_WHEEL_TEXT_FONT } from "./astroWheelPresentation";
import { DARK_REFERENCE_COLORS } from "./astroClassicalBridge";
import type { AstroFixedStarEntry, AstroWheelPlanet } from "./astroTypes";
import type { AstroWheelMeaningController } from "./AstroWheelSvgRings";

export function AstroWheelSvgPlanets({
  sortedPlanets,
  aspectsList,
  pairSet,
  focusId,
  hasAnyFocus,
  connectedPlanetIds,
  effectiveShowAspects,
  effectiveShowDegrees,
  referenceGeometry,
  referencePointStyle,
  referencePalette,
  useAstrolabeDecor,
  natalPresentation,
  scale,
  ascLon,
  strokeColor,
  degTextColor,
  minuteTextColor,
  retroColor,
  showSu28Text,
  fixedStarSu28,
  selectedId,
  meaning,
  onPlanetMouseEnter,
  onPlanetMouseMove,
  onPlanetMouseLeave,
  onPlanetClick,
  onSelectObject,
}: {
  sortedPlanets: readonly AstroWheelPlanet[];
  aspectsList: readonly AspectLineItem[];
  pairSet: Set<string> | null;
  focusId: string | null;
  hasAnyFocus: boolean;
  connectedPlanetIds: Set<string>;
  effectiveShowAspects: boolean;
  effectiveShowDegrees: boolean;
  referenceGeometry?: ReturnType<typeof referenceSingleWheelGeometry>;
  referencePointStyle?: { colorWithSign: boolean; textForward: boolean };
  referencePalette: boolean;
  useAstrolabeDecor: boolean;
  natalPresentation: boolean;
  scale: number;
  ascLon: number;
  strokeColor: string;
  degTextColor: string;
  minuteTextColor: string;
  retroColor: string;
  showSu28Text: boolean;
  fixedStarSu28?: AstroFixedStarEntry[];
  selectedId?: string | null;
  meaning: AstroWheelMeaningController;
  onPlanetMouseEnter: (planetId: string, e: React.MouseEvent) => void;
  onPlanetMouseMove: (e: React.MouseEvent) => void;
  onPlanetMouseLeave: () => void;
  onPlanetClick?: (planetId: string, e: React.MouseEvent) => void;
  onSelectObject?: (obj: AstroWheelPlanet, trigger: SVGElement) => unknown;
}) {
  const coord = (lon: number, radius: number) => toCoord(lon, radius, ascLon);
  const signPaint = (_id: string, fallback: string) =>
    natalPresentation
      ? useAstrolabeDecor
        ? `color-mix(in srgb, ${fallback} 74%, var(--xy-text))`
        : `color-mix(in srgb, ${fallback} 52%, var(--xy-text))`
      : fallback;
  const planetPaint = (_fallback: string) => degTextColor;

  return (
    <>
      {sortedPlanets.map((p) => {
        const isHovered = pairSet ? pairSet.has(p.id) : focusId === p.id;
        const isAspectPartner = Boolean(
          !pairSet && focusId && !isHovered && effectiveShowAspects && connectedPlanetIds.has(p.id),
        );
        const isDimmed = Boolean(
          hasAnyFocus && !isHovered && !isAspectPartner && effectiveShowAspects && aspectsList.length > 0,
        );
        const drawLon = p.poslon !== undefined ? p.poslon : p.lon;
        const houseLabel = p.house == null ? "宫位未提供" : HOUSE_ZH_NAMES[p.house] || `第${p.house}宫`;

        const pGlyphCoord = coord(drawLon, referenceGeometry?.planetText ?? 308);
        const pDegCoord = coord(drawLon, referenceGeometry ? referenceGeometry.planetText - 35 * scale : 282);
        const pSignCoord = coord(drawLon, referenceGeometry ? referenceGeometry.planetText - 58 * scale : 260);
        const pMinCoord = coord(drawLon, referenceGeometry ? referenceGeometry.planetText - 80 * scale : 240);
        const pRetroCoord = referencePointStyle
          ? coord(
              drawLon,
              referenceGeometry
                ? referenceGeometry.planetText - (effectiveShowDegrees ? 96 : 67) * scale
                : effectiveShowDegrees
                  ? 222
                  : 241,
            )
          : coord(drawLon + 2.5, 296);
        const pointColor =
          referencePointStyle && !referencePointStyle.colorWithSign
            ? planetPaint(DARK_REFERENCE_COLORS[p.id] || (referencePalette ? strokeColor : degTextColor))
            : signPaint(p.sign, p.signColor);
        const rotation = (point: { x: number; y: number }) =>
          referencePointStyle && !referencePointStyle.textForward
            ? `rotate(${ascLon - 90 - drawLon} ${point.x} ${point.y})`
            : undefined;
        const station = p.stationState === "S" || p.stationState === "D" ? p.stationState : null;
        const su28 = showSu28Text ? referenceSu28Text(p, fixedStarSu28) : null;
        const speedRetro = typeof p.lonspeed === "number" && p.lonspeed < 0;
        const referenceStation = station !== null;
        const hasRetro = speedRetro && !referenceStation;
        const suStart = (effectiveShowDegrees ? 7 : 2) + (referenceStation || hasRetro ? 1 : 0);
        const suItems = su28
          ? [su28.degree, su28.name, su28.minute].map((text, i) => ({
              text,
              index: suStart + i + (speedRetro ? 0 : 1),
            }))
          : [];
        const planetTip = planetMeaning(p.id, p.lon);
        const planetTrigger = meaning.trigger(planetTip, meaningLabel(p.id));

        return (
          <g
            key={`planet-col-${p.id}`}
            data-natal-point={p.id}
            data-aspect-partner={isAspectPartner ? "true" : undefined}
            data-touch-tooltip-trigger="true"
            className={`planet-column-node${isHovered ? " active" : ""}${isAspectPartner ? " is-aspect-partner" : ""}${isDimmed ? " is-dimmed" : ""}`}
            {...planetTrigger}
            role={onSelectObject ? "button" : planetTrigger.role}
            tabIndex={onSelectObject ? 0 : planetTrigger.tabIndex}
            aria-label={
              onSelectObject
                ? `${p.zh}，${p.signZh || p.sign} ${p.deg}°${p.min}′，${houseLabel}`
                : planetTrigger["aria-label"]
            }
            aria-pressed={onSelectObject ? selectedId === p.id : undefined}
            onMouseEnter={(e) => onPlanetMouseEnter(p.id, e)}
            onMouseMove={onPlanetMouseMove}
            onMouseLeave={onPlanetMouseLeave}
            onClick={(event) => {
              if (onSelectObject?.(p, event.currentTarget)) meaning.close();
              else {
                onPlanetClick?.(p.id, event);
                planetTrigger.onClick?.(event);
              }
            }}
            onKeyDown={(event) => {
              if ((event.key === "Enter" || event.key === " ") && onSelectObject?.(p, event.currentTarget)) {
                event.preventDefault();
                event.stopPropagation();
                meaning.close();
              } else planetTrigger.onKeyDown?.(event);
            }}
            style={{ cursor: "pointer" }}
            filter={isHovered && !natalPresentation ? "url(#planet-hover-glow)" : undefined}
          >
            {(!meaning.enabled || !planetTip) && (
              <title>{`${p.zh} (${p.id}): ${p.signZh || p.sign} ${p.deg}°${p.min}', ${houseLabel}, 黄经 ${p.lon.toFixed(2)}°${p.isRetrograde ? " (逆行)" : ""}`}</title>
            )}
            {natalPresentation && <circle className="natal-wheel-point-focus" cx={pGlyphCoord.x} cy={pGlyphCoord.y} r={19} />}
            {isAspectPartner && (
              <circle className="wheel-point-partner-ring" cx={pGlyphCoord.x} cy={pGlyphCoord.y} r={natalPresentation ? 18 : 15} pointerEvents="none" />
            )}
            {!p.glyphIsLabel && hasPlanetGlyph(p.id) ? (
              <PlanetSvgIcon
                planet={p.id}
                data-natal-glyph={p.id}
                x={pGlyphCoord.x}
                y={pGlyphCoord.y}
                size={referenceGeometry ? (effectiveShowDegrees ? 26 : 36) * scale : natalPresentation ? 29 : 23}
                color={pointColor}
                rotation={referencePointStyle && !referencePointStyle.textForward ? ascLon - 90 - drawLon : 0}
                pointerEvents="none"
              />
            ) : (
              <text
                data-natal-glyph={p.id}
                x={pGlyphCoord.x}
                y={pGlyphCoord.y}
                transform={rotation(pGlyphCoord)}
                textAnchor="middle"
                dominantBaseline="central"
                fill={pointColor}
                fontSize={
                  p.glyphIsLabel
                    ? referenceGeometry
                      ? 14 * scale
                      : natalPresentation
                        ? 15
                        : 12
                    : referenceGeometry
                      ? (effectiveShowDegrees ? 30 : 43) * scale
                      : natalPresentation
                        ? 34
                        : 24
                }
                fontFamily={p.glyphIsLabel ? ASTRO_WHEEL_TEXT_FONT : ASTRO_WHEEL_GLYPH_FONT}
                fontWeight="normal"
              >
                {p.glyph}
              </text>
            )}

            {effectiveShowDegrees && (
              <g data-natal-planet-degree={p.id}>
                <text
                  className="wheel-tabular-num"
                  x={pDegCoord.x}
                  y={pDegCoord.y}
                  transform={rotation(pDegCoord)}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={pointColor}
                  fontSize={referenceGeometry ? 14 * scale : natalPresentation ? 18 : 13}
                  fontFamily={ASTRO_WHEEL_TEXT_FONT}
                  fontWeight={natalPresentation ? 600 : referencePointStyle ? 520 : 500}
                >
                  {p.deg}
                  {referencePointStyle ? "º" : "°"}
                </text>
                <ZodiacSvgGlyph
                  data-meaning-sign={p.sign}
                  {...meaning.trigger(signMeaning(p.sign), p.signZh)}
                  x={pSignCoord.x}
                  y={pSignCoord.y}
                  transform={rotation(pSignCoord)}
                  fill={pointColor}
                  fontSize={referenceGeometry ? 18 * scale : 16}
                  sign={p.sign}
                />
                <text
                  className="wheel-tabular-num"
                  x={pMinCoord.x}
                  y={pMinCoord.y}
                  transform={rotation(pMinCoord)}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={minuteTextColor}
                  fontSize={referenceGeometry ? 9 * scale : natalPresentation ? 14 : 10}
                  fontFamily={ASTRO_WHEEL_TEXT_FONT}
                  fontWeight={referencePointStyle ? 340 : 400}
                >
                  {p.min}'
                </text>
              </g>
            )}
            {(station || p.isRetrograde) && (effectiveShowDegrees || !!referencePointStyle) && (
              <MotionSvgIcon
                motion={station || "retrograde"}
                data-natal-motion={p.id}
                x={pRetroCoord.x}
                y={pRetroCoord.y}
                size={referenceGeometry ? 14 * scale : 12}
                color={station === "S" ? "#c9973a" : station === "D" ? "#3f9a5f" : retroColor}
                rotation={referencePointStyle && !referencePointStyle.textForward ? ascLon - 90 - drawLon : 0}
                pointerEvents="none"
              />
            )}
            {suItems.map(({ text, index }) => {
              const offset = effectiveShowDegrees ? 112 + Math.max(0, index - (hasRetro ? 8 : 7)) * 16 : 35 + index * 16;
              const point = coord(drawLon, (referenceGeometry?.planetText ?? 308) - offset * scale);
              const fontSize = index === 1 || index === 3 || index === 5 ? 1 : 12;
              return (
                <text
                  key={index}
                  data-su28={p.id}
                  x={point.x}
                  y={point.y}
                  transform={rotation(point)}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={pointColor}
                  fontSize={fontSize * scale}
                  fontFamily={index === 4 ? "ywastrochart" : ASTRO_WHEEL_TEXT_FONT}
                  fontWeight="400"
                >
                  {text}
                </text>
              );
            })}
          </g>
        );
      })}
    </>
  );
}
