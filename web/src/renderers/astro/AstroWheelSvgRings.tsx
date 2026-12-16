import React from "react";
import { ZODIAC_SIGNS } from "./astroConstants";
import { ZodiacSvgGlyph } from "./ZodiacGlyph";
import { hasPlanetGlyph, PlanetSvgIcon } from "../../components/shared/PlanetIcon";
import { CX, CY, referenceSingleWheelGeometry, toCoord } from "./astroWheelMath";
import { signMeaning, type useAstroMeaningTooltip } from "./AstroMeaningTooltip";
import { resolveTripletForSign } from "../../ai/original/astro/triplicityRulers";
import { ASTRO_WHEEL_GLYPH_FONT, horologicalWheelTokens } from "./astroWheelPresentation";
import {
  AstroMsg,
  DARK_REFERENCE_COLORS,
  SignsProp,
  type AstroTermsTable,
} from "./astroClassicalBridge";
import type { AstroHouseLike } from "./astroTypes";

export type AstroWheelMeaningController = ReturnType<typeof useAstroMeaningTooltip>;

export function AstroWheelSvgOuterRings({
  ascLon,
  outerRadius,
  cuspInner,
  cuspText,
  scale,
  referenceGeometry,
  referenceSectors,
  referencePalette,
  referenceAngleLines,
  referencePointStyle,
  useAstrolabeDecor,
  natalPresentation,
  outerDegreeTicks,
  showDefaultHorologicalBezel,
  zodiacBand,
  zodiacHighlightSign,
  zodiacBandRulers,
  zodiacBandTriplicity,
  zodiacBandTriplicitySystem,
  zodiacBandDiurnal,
  boundsTable,
  boundsColorWithSign,
  showCuspDegrees,
  houses,
  centerExtrasScale,
  strokeColor,
  strokeSubtle,
  degTextColor,
  meaning,
}: {
  ascLon: number;
  outerRadius: number;
  cuspInner: number;
  cuspText: number;
  scale: number;
  referenceGeometry?: ReturnType<typeof referenceSingleWheelGeometry>;
  referenceSectors: boolean;
  referencePalette: boolean;
  referenceAngleLines?: boolean;
  referencePointStyle?: { colorWithSign: boolean; textForward: boolean };
  useAstrolabeDecor: boolean;
  natalPresentation: boolean;
  outerDegreeTicks: boolean;
  showDefaultHorologicalBezel: boolean;
  zodiacBand: boolean;
  zodiacHighlightSign?: string | null;
  zodiacBandRulers: boolean;
  zodiacBandTriplicity: boolean;
  zodiacBandTriplicitySystem: string;
  zodiacBandDiurnal: boolean;
  boundsTable?: AstroTermsTable;
  boundsColorWithSign: boolean;
  showCuspDegrees: boolean;
  houses: readonly AstroHouseLike[];
  centerExtrasScale: number;
  strokeColor: string;
  strokeSubtle: string;
  degTextColor: string;
  meaning: AstroWheelMeaningController;
}) {
  const coord = (lon: number, radius: number) => toCoord(lon, radius, ascLon);
  const signPaint = (_id: string, fallback: string) =>
    natalPresentation
      ? useAstrolabeDecor
        ? `color-mix(in srgb, ${fallback} 74%, var(--xy-text))`
        : `color-mix(in srgb, ${fallback} 52%, var(--xy-text))`
      : fallback;
  const planetPaint = (_fallback: string) => degTextColor;
  const horo = horologicalWheelTokens();

  return (
    <>
      {natalPresentation && <circle cx={CX} cy={CY} r={outerRadius} className="natal-wheel-backplate" />}
      {!(referenceSectors && zodiacBand) && (
        <circle cx={CX} cy={CY} r={outerRadius} fill="none" stroke={strokeColor} strokeWidth={referenceSectors ? 1.35 * scale : 1.35} />
      )}
      {outerDegreeTicks &&
        Array.from({ length: 360 }, (_, i) => {
          const length = (i % 10 === 0 ? 9 : i % 5 === 0 ? 6 : 3) * scale;
          const a = coord(i, outerRadius);
          const b = coord(i, outerRadius + length);
          const tickOpacity = i % 10 === 0 ? 0.92 : i % 5 === 0 ? 0.64 : 0.34;
          return (
            <line
              key={`outer-${i}`}
              data-degree-tick="outer"
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke={strokeColor}
              strokeWidth={scale}
              opacity={tickOpacity}
            />
          );
        })}
      {showDefaultHorologicalBezel && (
        <g className="horological-bezel-ticks" data-horological-bezel="true" pointerEvents="none">
          <circle cx={CX} cy={CY} r={outerRadius + 9 * scale} fill="none" stroke={horo.bezelRing} strokeWidth={0.75 * scale} />
          {Array.from({ length: 360 }, (_, i) => {
            const isCardinalSign = i % 30 === 0;
            const isMajor = i % 10 === 0;
            const isMid = i % 5 === 0;
            const length = (isCardinalSign ? 8.5 : isMajor ? 7 : isMid ? 4.6 : 2.5) * scale;
            const a = coord(i, outerRadius);
            const b = coord(i, outerRadius + length);
            return (
              <line
                key={`bezel-${i}`}
                data-horological-tick={isMajor ? "major" : isMid ? "mid" : "minor"}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={isMajor ? horo.tickMajor : isMid ? horo.tickMedium : horo.tickMinor}
                strokeWidth={(isCardinalSign ? 1.15 : isMajor ? 0.9 : isMid ? 0.72 : 0.52) * scale}
              />
            );
          })}
        </g>
      )}

      {!(referenceSectors && zodiacBand) && (
        <circle
          cx={CX}
          cy={CY}
          r={cuspInner}
          fill="none"
          stroke={strokeColor}
          strokeWidth={referenceSectors ? 1.1 * scale : useAstrolabeDecor ? 1.15 : 0.95}
          opacity={referenceSectors ? 1 : 0.82}
        />
      )}
      {useAstrolabeDecor && !zodiacBand && (
        <g className="astrolabe-zodiac-element-ring" data-astrolabe-ring="true" pointerEvents="none">
          {ZODIAC_SIGNS.map((sign, index) => {
            const from = index * 30;
            const to = from + 30;
            const a = coord(from, outerRadius);
            const b = coord(to, outerRadius);
            const c = coord(to, cuspInner);
            const d = coord(from, cuspInner);
            const path = `M ${a.x} ${a.y} A ${outerRadius} ${outerRadius} 0 0 0 ${b.x} ${b.y} L ${c.x} ${c.y} A ${cuspInner} ${cuspInner} 0 0 1 ${d.x} ${d.y} Z`;
            return (
              <g key={`astrolabe-sign-${sign.id}`}>
                <path d={path} fill={sign.color} fillOpacity="0.11" stroke={strokeSubtle} strokeWidth="0.7" />
              </g>
            );
          })}
        </g>
      )}
      {!zodiacBand &&
        referenceAngleLines !== undefined &&
        !showCuspDegrees &&
        houses.map((house, idx) => {
          const a = coord(house.lon, outerRadius);
          const b = coord(house.lon, cuspInner);
          return (
            <line
              key={`cusp-sector-${house.id || idx}`}
              data-reference-cusp-sector={house.id || idx + 1}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke={strokeColor}
              strokeWidth={referenceGeometry ? scale : 1}
            />
          );
        })}

      {zodiacBand &&
        ZODIAC_SIGNS.map((sign, index) => {
          const from = index * 30;
          const to = from + 30;
          const a = coord(from, outerRadius);
          const b = coord(to, outerRadius);
          const c = coord(to, cuspInner);
          const d = coord(from, cuspInner);
          const selected = ZODIAC_SIGNS.findIndex((s) => s.id === zodiacHighlightSign);
          const offset = (index - selected + 12) % 12;
          const highlight = selected >= 0 ? (offset === 0 ? "primary" : [3, 6, 9].includes(offset) ? "angular" : null) : null;
          const info = SignsProp[sign.id];
          const labels: string[] =
            zodiacBandRulers && info ? [info.Ruler, sign.id, ...(info.Exalt ? [info.Exalt] : [])] : [sign.id];
          if (zodiacBandTriplicity) {
            labels.push("三");
            const trip =
              zodiacBandTriplicitySystem !== "Dorothean"
                ? (resolveTripletForSign(sign.id, zodiacBandTriplicitySystem, zodiacBandDiurnal) as string[])
                : null;
            const original = info?.Trip ?? [];
            labels.push(
              ...(trip || [original[zodiacBandDiurnal ? 0 : 1], original[zodiacBandDiurnal ? 1 : 0], original[2]]).filter(
                (v): v is string => Boolean(v),
              ),
            );
          }
          const signIndex = labels.indexOf(sign.id);
          const tripIndex = labels.indexOf("三");
          const glyphScale = referenceGeometry?.scale ?? centerExtrasScale;
          const path = `M ${a.x} ${a.y} A ${outerRadius} ${outerRadius} 0 0 0 ${b.x} ${b.y} L ${c.x} ${c.y} A ${cuspInner} ${cuspInner} 0 0 1 ${d.x} ${d.y} Z`;
          return (
            <g key={`zodiac-${sign.id}`} data-zodiac-band={sign.id}>
              <path d={path} fill={sign.color} fillOpacity="0.16" stroke={strokeColor} strokeWidth={glyphScale} />
              {highlight && (
                <path
                  data-zr-highlight={highlight}
                  data-zr-sign={sign.id}
                  d={path}
                  fill={highlight === "primary" ? "var(--xy-accent)" : "var(--horosa-direction-level-2)"}
                  fillOpacity={highlight === "primary" ? 0.26 : 0.13}
                  stroke={highlight === "primary" ? "var(--xy-accent)" : "var(--horosa-direction-level-2)"}
                  strokeWidth={(highlight === "primary" ? 2.4 : 1.6) * glyphScale}
                  pointerEvents="none"
                />
              )}
              <g {...meaning.trigger(signMeaning(sign.id), `${sign.zh}座`)}>
                {labels.map((id, idx) => {
                  let angle = from + 15 + (tripIndex > 0 ? 5 : 0);
                  if (idx !== signIndex) {
                    const delta = signIndex - idx;
                    angle += tripIndex > 0 && idx >= tripIndex ? -2 + delta * 3 : delta * 4;
                  }
                  const position = coord(angle, cuspText);
                  const rotation = referencePointStyle?.textForward ? 0 : ascLon - 90 - angle;
                  const color =
                    id === sign.id || referencePointStyle?.colorWithSign
                      ? signPaint(sign.id, sign.color)
                      : planetPaint(DARK_REFERENCE_COLORS[id] || sign.color);
                  const positionProps = {
                    x: position.x,
                    y: position.y,
                    transform: `rotate(${rotation} ${position.x} ${position.y})`,
                    textAnchor: "middle" as const,
                    dominantBaseline: "central" as const,
                    fill: color,
                  };
                  return id === sign.id ? (
                    <ZodiacSvgGlyph key={`${id}-${idx}`} data-zodiac-label={id} {...positionProps} fontSize={24 * glyphScale} sign={sign} />
                  ) : id !== "三" && hasPlanetGlyph(id) ? (
                    <PlanetSvgIcon key={`${id}-${idx}`} planet={id} data-zodiac-label={id} x={position.x} y={position.y} size={12 * glyphScale} color={color} rotation={rotation} pointerEvents="none" />
                  ) : (
                    <text key={`${id}-${idx}`} data-zodiac-label={id} {...positionProps} fontFamily={ASTRO_WHEEL_GLYPH_FONT} fontSize={12 * glyphScale}>
                      {id === "三" ? "" : AstroMsg[id] || id}
                    </text>
                  );
                })}
              </g>
            </g>
          );
        })}

      {boundsTable &&
        ZODIAC_SIGNS.flatMap((sign, i) =>
          (boundsTable[sign.id] || []).map(([owner, start, end]) => {
            const outer = cuspInner;
            const inner = outer - 20 * scale;
            const from = i * 30 + start;
            const to = i * 30 + end;
            const mid = (from + to) / 2;
            const a = coord(from, outer);
            const b = coord(to, outer);
            const c = coord(to, inner);
            const d = coord(from, inner);
            const label = coord(mid, (outer + inner) / 2);
            const color = boundsColorWithSign
              ? signPaint(sign.id, sign.color)
              : planetPaint(DARK_REFERENCE_COLORS[owner] || (referencePalette ? strokeColor : degTextColor));
            return (
              <g key={`${sign.id}:${start}`} data-single-term-sign={sign.id} data-term-owner={owner} data-term-start={start} data-term-end={end}>
                <path
                  d={`M ${a.x} ${a.y} A ${outer} ${outer} 0 0 0 ${b.x} ${b.y} L ${c.x} ${c.y} A ${inner} ${inner} 0 0 1 ${d.x} ${d.y} Z`}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={referenceGeometry ? scale : 1}
                />
                {hasPlanetGlyph(owner) ? (
                  <PlanetSvgIcon planet={owner} x={label.x} y={label.y} size={referenceGeometry ? 13 * scale : 13} color={color} rotation={ascLon - 90 - mid} pointerEvents="none" />
                ) : (
                  <text
                    x={label.x}
                    y={label.y}
                    transform={`rotate(${ascLon - 90 - mid} ${label.x} ${label.y})`}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontFamily="ywastrochart"
                    fontSize={referenceGeometry ? 13 * scale : 13}
                    fill={color}
                  >
                    {AstroMsg[owner]}
                  </text>
                )}
              </g>
            );
          }),
        )}
    </>
  );
}
