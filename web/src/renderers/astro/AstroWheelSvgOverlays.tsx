import React from "react";
import { ZODIAC_SIGNS } from "./astroConstants";
import { hasPlanetGlyph, PlanetSvgIcon } from "../../components/shared/PlanetIcon";
import { AspectSvgIcon } from "../../components/shared/AspectIcon";
import { CX, CY, toCoord, type AspectLineItem } from "./astroWheelMath";
import type { CenterExtra } from "./referenceCenterExtras";
import type { AngularTriad } from "./referenceAngularTriads";
import { aspectMeaning, meaningLabel } from "./AstroMeaningTooltip";
import { ASTRO_WHEEL_TEXT_FONT } from "./astroWheelPresentation";
import { DARK_REFERENCE_COLORS, type AstroTermsTable } from "./astroClassicalBridge";
import type { AstroHouseLike, AstroRawObjectLike } from "./astroTypes";
import type { AstroWheelMeaningController } from "./AstroWheelSvgRings";

export interface HoraryOverlayLine {
  from: string;
  to: string;
  via?: string;
  kind: string;
}

export interface HoraryOverlayMark {
  id: string;
}

export interface HoraryOverlayAntiscion {
  id: string;
  alon: number;
  onCusp?: boolean;
}

export interface HoraryOverlayStar {
  name: string;
  lon: number;
  royal?: boolean;
  caution?: boolean;
}

export interface HoraryOverlayConfig {
  terms?: boolean;
  perfection?: {
    lines?: HoraryOverlayLine[];
    marks?: HoraryOverlayMark[];
  };
  antiscia?: HoraryOverlayAntiscion[];
  stars?: HoraryOverlayStar[];
}

export function AstroWheelSvgAspectChords({
  aspectsList,
  pairSet,
  highlightedAspectPair,
  focusId,
  hasAnyFocus,
  useAstrolabeDecor,
  natalPresentation,
  referenceAspectStyle,
  scale,
  ascLon,
  centerDiscFill,
  meaning,
}: {
  aspectsList: readonly AspectLineItem[];
  pairSet: Set<string> | null;
  highlightedAspectPair: [string, string] | null;
  focusId: string | null;
  hasAnyFocus: boolean;
  useAstrolabeDecor: boolean;
  natalPresentation: boolean;
  referenceAspectStyle: boolean;
  scale: number;
  ascLon: number;
  centerDiscFill: string;
  meaning: AstroWheelMeaningController;
}) {
  return (
    <>
      {aspectsList.map((asp, i) => {
        const isPairMatch = Boolean(
          pairSet &&
            highlightedAspectPair &&
            ((asp.p1.id === highlightedAspectPair[0] && asp.p2.id === highlightedAspectPair[1]) ||
              (asp.p1.id === highlightedAspectPair[1] && asp.p2.id === highlightedAspectPair[0])),
        );
        const isHovered = pairSet
          ? isPairMatch
          : Boolean(focusId && (asp.p1.id === focusId || asp.p2.id === focusId));
        const orbVal = typeof asp.orb === "number" ? Math.abs(asp.orb) : null;
        const isExactOrb = orbVal !== null && orbVal <= 1.5;
        const isWideOrb = orbVal !== null && orbVal > 4.0;
        const idleOpacity = useAstrolabeDecor
          ? isExactOrb
            ? 0.94
            : isWideOrb
              ? 0.44
              : 0.72
          : natalPresentation
            ? 0.78
            : referenceAspectStyle
              ? 1
              : 0.85;
        const opacity = hasAnyFocus ? (isHovered ? 1 : 0.11) : idleOpacity;
        const aspectColor = natalPresentation ? `var(--xy-natal-aspect-${asp.aspDeg}, ${asp.color})` : asp.color;
        const aspectState = hasAnyFocus ? (isHovered ? "active" : "dimmed") : "idle";
        const chordWidth = isPairMatch
          ? 2.65
          : isHovered
            ? 2.2
            : referenceAspectStyle
              ? scale
              : useAstrolabeDecor
                ? isExactOrb
                  ? 1.95
                  : isWideOrb
                    ? 0.95
                    : 1.35
                : natalPresentation
                  ? 1.4
                  : 0.95;

        return (
          <g
            key={`aspect-chord-${i}`}
            className={`aspect-chord-group${isHovered ? " is-active" : hasAnyFocus ? " is-dimmed" : ""}`}
            data-single-aspect={`${asp.p1.id}:${asp.p2.id}:${asp.aspDeg}`}
            data-aspect-state={aspectState}
            opacity={opacity}
            {...meaning.trigger(
              aspectMeaning(asp.aspDeg, asp.p1.id, asp.p2.id),
              `${meaningLabel(asp.p1.id)}与${meaningLabel(asp.p2.id)}相位`,
            )}
          >
            <line
              className="aspect-chord-line"
              x1={asp.c1.x}
              y1={asp.c1.y}
              x2={asp.c2.x}
              y2={asp.c2.y}
              stroke={aspectColor}
              strokeWidth={chordWidth}
              strokeLinecap={natalPresentation || isHovered ? "round" : undefined}
              strokeDasharray={
                natalPresentation && [45, 90, 180].includes(asp.aspDeg)
                  ? isExactOrb
                    ? undefined
                    : "4 2.5"
                  : useAstrolabeDecor && isWideOrb
                    ? "2.5 2.5"
                    : undefined
              }
              filter={isHovered ? "url(#aspect-focus-glow)" : undefined}
            />
            {isHovered && (
              <>
                <circle cx={asp.c1.x} cy={asp.c1.y} r={isPairMatch ? 3.2 : 2.6} fill={aspectColor} pointerEvents="none" />
                <circle cx={asp.c2.x} cy={asp.c2.y} r={isPairMatch ? 3.2 : 2.6} fill={aspectColor} pointerEvents="none" />
              </>
            )}
            <g transform={`translate(${asp.mid.x}, ${asp.mid.y})`}>
              {(!referenceAspectStyle || isHovered) && (
                <circle
                  cx="0"
                  cy="0"
                  r={isPairMatch ? 8.2 : isHovered ? 7.2 : 6}
                  fill={centerDiscFill}
                  stroke={isHovered ? aspectColor : "none"}
                  strokeWidth={isHovered ? 1.2 : 0}
                  opacity={isHovered ? 0.98 : 0.9}
                />
              )}
              <AspectSvgIcon
                aspect={asp.aspDeg}
                x={0}
                y={0}
                size={referenceAspectStyle ? 10.5 * scale : isHovered ? 12.5 : 11.5}
                color={aspectColor}
                rotation={referenceAspectStyle ? ascLon - 90 : 0}
                pointerEvents="none"
              />
            </g>
          </g>
        );
      })}
    </>
  );
}

export function AstroWheelSvgOverlays({
  ascLon,
  outerRadius,
  cuspInner,
  planetOuter,
  houseInner,
  aspectRadius,
  scale,
  strokeColor,
  houses,
  keyHouseIds,
  boundsTable,
  horaryOverlay,
  horaryObjects,
  centerExtras,
  centerExtrasScale,
  angularTriads,
  angularTriadScale,
}: {
  ascLon: number;
  outerRadius: number;
  cuspInner: number;
  planetOuter: number;
  houseInner: number;
  aspectRadius: number;
  scale: number;
  strokeColor: string;
  houses: readonly AstroHouseLike[];
  keyHouseIds: readonly string[];
  boundsTable?: AstroTermsTable;
  horaryOverlay?: HoraryOverlayConfig | null;
  horaryObjects: readonly AstroRawObjectLike[];
  centerExtras: readonly CenterExtra[];
  centerExtrasScale: number;
  angularTriads: readonly AngularTriad[];
  angularTriadScale: number;
}) {
  const coord = (lon: number, radius: number) => toCoord(lon, radius, ascLon);
  const sectorPath = (from: number, to: number, outer: number, inner: number) => {
    const a = coord(from, outer);
    const b = coord(to, outer);
    const c = coord(to, inner);
    const d = coord(from, inner);
    const large = (to - from + 360) % 360 > 180 ? 1 : 0;
    return `M ${a.x} ${a.y} A ${outer} ${outer} 0 ${large} 0 ${b.x} ${b.y} L ${c.x} ${c.y} A ${inner} ${inner} 0 ${large} 1 ${d.x} ${d.y} Z`;
  };

  return (
    <>
      {keyHouseIds.length > 0 &&
        houses.map((house, index) => {
          const next = houses[(index + 1) % houses.length];
          if (typeof house?.lon !== "number" || typeof next?.lon !== "number") return null;
          const isKey = Boolean(house.id && keyHouseIds.includes(house.id));
          const size =
            typeof house.size === "number" && Number.isFinite(house.size)
              ? house.size
              : (next.lon - house.lon + 360) % 360;
          return (
            <path
              key={`dice-mask-${house.id}`}
              data-dice-house-mask={isKey ? "key" : "other"}
              data-house-id={house.id}
              d={sectorPath(house.lon, house.lon + size, planetOuter, houseInner)}
              fill={isKey ? "var(--ref-wheel-key-house)" : "var(--ref-wheel-house-mask)"}
              fillOpacity={isKey ? 0.18 : 0.08}
              stroke={strokeColor}
              strokeWidth={scale}
              pointerEvents="none"
            />
          );
        })}

      {horaryOverlay && (
        <g data-horary-overlay="true" pointerEvents="none" fill="none">
          {horaryOverlay.terms &&
            boundsTable &&
            ZODIAC_SIGNS.flatMap((sign, i) =>
              (boundsTable[sign.id] || []).map(([owner, start, end]) => (
                <path
                  key={`${sign.id}:${start}`}
                  data-horary-term={owner}
                  d={sectorPath(i * 30 + start, i * 30 + end, cuspInner - 14 * scale, cuspInner - 20 * scale)}
                  fill={DARK_REFERENCE_COLORS[owner] || strokeColor}
                  fillOpacity="0.55"
                />
              )),
            )}
          {(horaryOverlay.perfection?.lines || []).map((line, index) => {
            const point = (id: string) => {
              const obj = horaryObjects.find((o) => o.id === id);
              return typeof obj?.lon === "number" ? coord(obj.lon, aspectRadius - 2 * scale) : null;
            };
            const a = point(line.from);
            const b = point(line.to);
            const via = line.via ? point(line.via) : null;
            if (!a || !b) return null;
            const color = line.kind === "broken" ? "#c0392b" : line.kind === "relay" ? "#d9a441" : "#3f9d4f";
            const dash = ({ relay: "6,4", antiscion: "2,4", broken: "4,3", parallel: "3,5" } as Record<string, string>)[line.kind];
            return (
              <g key={index} data-horary-line={line.kind}>
                <path d={`M ${a.x},${a.y} ${via ? `L ${via.x},${via.y}` : ""} L ${b.x},${b.y}`} stroke={color} strokeWidth={2 * scale} strokeDasharray={dash} />
                {via && <circle cx={via.x} cy={via.y} r={5 * scale} stroke={color} />}
                {line.kind === "broken" && (
                  <path
                    d={`M ${(a.x + b.x) / 2 - 5 * scale},${(a.y + b.y) / 2 - 5 * scale} l ${10 * scale},${10 * scale} m ${-10 * scale},0 l ${10 * scale},${-10 * scale}`}
                    stroke={color}
                    strokeWidth={2 * scale}
                  />
                )}
              </g>
            );
          })}
          {(horaryOverlay.perfection?.marks || []).map((mark, index) => {
            const obj = horaryObjects.find((o) => o.id === mark.id);
            if (typeof obj?.lon !== "number") return null;
            const p = coord(obj.lon, aspectRadius - 2 * scale);
            return <circle key={index} data-horary-mark={mark.id} cx={p.x} cy={p.y} r={6.5 * scale} stroke="#c0392b" strokeWidth={1.8 * scale} />;
          })}
          {(horaryOverlay.antiscia || []).map((item) => {
            const p = coord(item.alon, aspectRadius);
            const w = (item.onCusp ? 5.5 : 3.5) * scale;
            const h = (item.onCusp ? 9 : 6) * scale;
            return (
              <path
                key={item.id}
                data-horary-antiscion={item.id}
                d={`M 0,${-h} L ${w},${h / 2} L ${-w},${h / 2} Z`}
                transform={`translate(${p.x},${p.y}) rotate(${ascLon - 90 - item.alon})`}
                fill={DARK_REFERENCE_COLORS[item.id] || strokeColor}
                stroke={item.onCusp ? strokeColor : "none"}
              />
            );
          })}
          {(horaryOverlay.stars || []).map((star, index) => {
            const p = coord(star.lon, outerRadius + 4 * scale);
            const label = coord(star.lon, outerRadius + 9 * scale);
            const color = star.royal ? "#d9a441" : star.caution ? "#c0392b" : strokeColor;
            return (
              <g key={index} data-horary-star={star.name}>
                <circle cx={p.x} cy={p.y} r={(star.royal ? 3 : 2.4) * scale} fill={color} />
                <text x={label.x} y={label.y} textAnchor={label.x >= CX ? "start" : "end"} dominantBaseline="central" fontSize={10 * scale} fill={color}>
                  {star.name}
                </text>
              </g>
            );
          })}
        </g>
      )}

      {centerExtras.map((item, index) => (
        <text
          key={item.key}
          data-center-extra={item.key}
          x={CX}
          y={CY + (-7 + 15 * index) * centerExtrasScale}
          textAnchor="middle"
          dominantBaseline="central"
          fontFamily={ASTRO_WHEEL_TEXT_FONT}
          fontSize={11 * centerExtrasScale}
          fill={strokeColor}
          stroke="none"
          opacity={0.85}
        >
          {item.text}
        </text>
      ))}

      {angularTriads.map((item) => {
        const point = coord(item.lon, outerRadius + 27 * angularTriadScale);
        const radius = 400 / angularTriadScale - 18;
        const lon = (item.lon * Math.PI) / 180;
        const localRotation = (Math.atan2(-radius * Math.cos(lon), -radius * Math.sin(lon)) * 180) / Math.PI + 90;
        let rotation = localRotation + (ascLon - 90);
        const screenAngle = ((rotation % 360) + 360) % 360;
        if (screenAngle > 90 && screenAngle < 270) rotation += 180;
        const width = (item.glyphs.length * 13 + 10) * angularTriadScale;
        const color = strokeColor;
        return (
          <g
            key={item.house}
            data-angular-triad={item.house}
            data-rulers={item.rulers.join(",")}
            transform={`translate(${point.x} ${point.y}) rotate(${rotation})`}
          >
            <rect
              x={-width / 2}
              y={-9 * angularTriadScale}
              width={width}
              height={18 * angularTriadScale}
              rx={9 * angularTriadScale}
              ry={9 * angularTriadScale}
              fill="rgba(199,163,98,.10)"
              stroke={color}
              strokeWidth={0.6 * angularTriadScale}
              opacity={0.9}
            />
            {item.glyphs.map((glyph, index) => {
              const rulerKey = item.rulers[index] || glyph;
              const gx = (index - (item.glyphs.length - 1) / 2) * 13 * angularTriadScale;
              return hasPlanetGlyph(rulerKey) ? (
                <PlanetSvgIcon key={index} planet={rulerKey} x={gx} y={0} size={11 * angularTriadScale} color={color} opacity={0.95} pointerEvents="none" />
              ) : (
                <text
                  key={index}
                  x={gx}
                  y={0}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontFamily="ywastrochart"
                  fontSize={11 * angularTriadScale}
                  fill={color}
                  stroke="none"
                  opacity={0.95}
                >
                  {glyph}
                </text>
              );
            })}
          </g>
        );
      })}
    </>
  );
}
