import React from "react";
import { ZODIAC_SIGNS, splitDeg } from "./astroConstants";
import { CX, CY, toCoord } from "./astroWheelMath";
import { ASTRO_WHEEL_TEXT_FONT } from "./astroWheelPresentation";
import {
  AstrolabePlanetGlyph,
  AstrolabeSignGlyph,
} from "./astroGlyphVectors";
import type { AstroElementKey, AstrolabePalette } from "./astroWheelPalettes";
import { SIGN_RULERS_MAP } from "./astroMobileAspectModel";
import type { AstroHouseLike, AstroRawObjectLike, AstroWheelAngleInfo } from "./astroTypes";
import {
  R_CENTER_RING,
  R_CUSP_LABEL,
  R_HOUSE_OUT,
  type AstrolabeBezelTick,
  type AstrolabeCardinalAxis,
} from "./astrolabeWheelGeometry";

export function AstrolabeBackdropAndHousesLayer({
  palette,
  ascLon,
  discGradId,
  skyGradId,
  rBezelOut,
  rZodiacOut,
  rZodiacMid,
  rZodiacIn,
  rHouseNum,
  rAspect,
  bezelTicks,
  houses,
  keyHouseIds,
  cardinalAxes,
  ascObj,
  mcObj,
  effectiveShowHouses,
  effectiveShowAngles,
  showCuspDegrees,
  compact,
  mobileClean,
  selectedId,
  onSelectObject,
}: {
  palette: AstrolabePalette;
  ascLon: number;
  discGradId: string;
  skyGradId: string;
  rBezelOut: number;
  rZodiacOut: number;
  rZodiacMid: number;
  rZodiacIn: number;
  rHouseNum: number;
  rAspect: number;
  bezelTicks: readonly AstrolabeBezelTick[];
  houses: readonly AstroHouseLike[];
  keyHouseIds: readonly string[];
  cardinalAxes: readonly AstrolabeCardinalAxis[];
  ascObj?: AstroWheelAngleInfo | null;
  mcObj?: AstroWheelAngleInfo | null;
  effectiveShowHouses: boolean;
  effectiveShowAngles: boolean;
  showCuspDegrees: boolean;
  compact: boolean;
  mobileClean: boolean;
  selectedId: string | null;
  onSelectObject?: (obj: AstroRawObjectLike, trigger: SVGElement) => unknown;
}) {
  const coord = (lon: number, radius: number) => toCoord(lon, radius, ascLon, CX, CY);
  const sectorPath = (from: number, to: number, outer: number, inner: number) => {
    const a = coord(from, outer);
    const b = coord(to, outer);
    const c = coord(to, inner);
    const d = coord(from, inner);
    const large = (to - from + 360) % 360 > 180 ? 1 : 0;
    return `M ${a.x} ${a.y} A ${outer} ${outer} 0 ${large} 0 ${b.x} ${b.y} L ${c.x} ${c.y} A ${inner} ${inner} 0 ${large} 1 ${d.x} ${d.y} Z`;
  };
  const signColorOf = (signId: string) => {
    const signObj = ZODIAC_SIGNS.find((s) => s.id === signId);
    const el = (signObj?.element || "fire") as AstroElementKey;
    return palette.elements[el];
  };

  return (
    <>
      <circle cx={CX} cy={CY} r={rBezelOut} fill={`url(#${discGradId})`} stroke={palette.outerRim} strokeWidth="1.35" />
      {!mobileClean && <circle cx={CX} cy={CY} r={rZodiacOut} fill="none" stroke={palette.ringStroke} strokeWidth="1.2" />}

      {!mobileClean && (
        <g className="astrolabe-bezel-ticks" pointerEvents="none">
          {bezelTicks.map((t) => (
            <line
              key={t.deg}
              x1={t.x1}
              y1={t.y1}
              x2={t.x2}
              y2={t.y2}
              stroke={t.kind === "sign" || t.kind === "major" ? palette.tickMajor : t.kind === "mid" ? palette.tickMid : palette.tickMinor}
              strokeWidth={t.kind === "sign" ? 1.45 : t.kind === "major" ? 1.05 : t.kind === "mid" ? 0.8 : 0.55}
            />
          ))}
        </g>
      )}

      <g className="astrolabe-zodiac-band">
        {ZODIAC_SIGNS.map((sign, index) => {
          const from = index * 30;
          const to = from + 30;
          const elColor = palette.elements[sign.element as AstroElementKey];
          const dividerA = coord(from, rZodiacIn);
          const dividerB = coord(from, rZodiacOut);
          const center = coord(from + (mobileClean ? 12 : 15), rZodiacMid);
          const rulers = mobileClean ? SIGN_RULERS_MAP[sign.id] || [] : [];
          return (
            <g key={sign.id} data-astrolabe-sign={sign.id}>
              <path d={sectorPath(from, to, rZodiacOut, rZodiacIn)} fill={elColor} fillOpacity={palette.elementBandOpacity} stroke="none" />
              <line x1={dividerA.x} y1={dividerA.y} x2={dividerB.x} y2={dividerB.y} stroke={palette.ringStroke} strokeWidth="1.05" />
              <AstrolabeSignGlyph
                signId={sign.id}
                x={center.x}
                y={center.y}
                size={mobileClean ? 29 : compact ? 34 : 33}
                color={elColor}
                strokeWidth={compact ? 2.3 : 2.2}
              />
              {rulers.map((rulerId, rIdx) => {
                const offsetLon = rulers.length > 1 ? (rIdx === 0 ? 19.5 : 25) : 21.5;
                const rPos = coord(from + offsetLon, rZodiacMid);
                return (
                  <g key={`${sign.id}-ruler-${rulerId}`} data-sign-ruler={rulerId} opacity="0.78" pointerEvents="none">
                    <AstrolabePlanetGlyph planetId={rulerId} x={rPos.x} y={rPos.y} size={rulers.length > 1 ? 11.5 : 13} color={elColor} />
                  </g>
                );
              })}
              <title>{`${sign.zh}座`}</title>
            </g>
          );
        })}
        <circle cx={CX} cy={CY} r={rZodiacIn} fill="none" stroke={palette.ringStroke} strokeWidth="1.25" />
      </g>

      {effectiveShowHouses && (
        <g className="astrolabe-houses-layer">
          {houses.map((house, idx) => {
            const nextHouse = houses[(idx + 1) % houses.length];
            if (typeof house?.lon !== "number") return null;
            const nextLon = typeof nextHouse?.lon === "number" ? nextHouse.lon : house.lon + 30;
            const span = (nextLon - house.lon + 360) % 360;
            const midLon = (house.lon + span / 2) % 360;
            const isAngular = idx === 0 || idx === 3 || idx === 6 || idx === 9;
            const pInner = coord(house.lon, rAspect);
            const pOuter = coord(house.lon, rZodiacIn);
            const pNum = coord(midLon, rHouseNum);
            const [cDeg, cMin] = splitDeg(house.signlon ?? house.lon % 30);
            const pCuspLabel = coord(house.lon + 3.2, R_CUSP_LABEL);
            const cuspSignIdx = Math.floor((((house.lon % 360) + 360) % 360) / 30) % 12;
            const cuspColor = mobileClean ? signColorOf(ZODIAC_SIGNS[cuspSignIdx]?.id || "Aries") : null;

            return (
              <g key={`house-${house.id || idx}`} data-astrolabe-house={idx + 1}>
                {idx % 2 === 0 && (
                  <path d={sectorPath(house.lon, house.lon + span, rZodiacIn, rAspect)} fill={palette.houseOddFill} stroke="none" pointerEvents="none" />
                )}
                <line
                  x1={pInner.x}
                  y1={pInner.y}
                  x2={pOuter.x}
                  y2={pOuter.y}
                  stroke={isAngular ? (idx === 0 || idx === 6 ? palette.horizonAxis : palette.meridianAxis) : palette.houseLine}
                  strokeWidth={isAngular ? 2.1 : 1.05}
                  strokeOpacity={isAngular ? 0.92 : 1}
                />
                <text
                  className="wheel-tabular-num"
                  x={pNum.x}
                  y={pNum.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={cuspColor || (isAngular ? palette.houseNumAngular : palette.houseNum)}
                  stroke={palette.discCenter}
                  strokeWidth="3.2"
                  paintOrder="stroke"
                  fontSize={mobileClean ? 15 : compact ? 17 : 16}
                  fontFamily={ASTRO_WHEEL_TEXT_FONT}
                  fontWeight={mobileClean || isAngular ? 700 : 600}
                  opacity={mobileClean ? 0.92 : 1}
                  pointerEvents="none"
                >
                  {idx + 1}
                </text>
                {!compact && !mobileClean && showCuspDegrees && !isAngular && (
                  <text
                    className="wheel-tabular-num"
                    x={pCuspLabel.x}
                    y={pCuspLabel.y}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={palette.textMuted}
                    stroke={palette.discCenter}
                    strokeWidth="3"
                    paintOrder="stroke"
                    fontSize="11.5"
                    fontWeight="600"
                    fontFamily={ASTRO_WHEEL_TEXT_FONT}
                    opacity="0.92"
                    pointerEvents="none"
                  >
                    {cDeg}°{String(cMin).padStart(2, "0")}′
                  </text>
                )}
              </g>
            );
          })}
        </g>
      )}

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
              d={sectorPath(house.lon, house.lon + size, rZodiacIn, rAspect)}
              fill={isKey ? "var(--ref-wheel-key-house, var(--xy-accent))" : "var(--ref-wheel-house-mask, var(--xy-text))"}
              fillOpacity={isKey ? 0.18 : 0.08}
              stroke={palette.ringSubtle}
              strokeWidth="0.9"
              pointerEvents="none"
            />
          );
        })}

      {!mobileClean && <circle cx={CX} cy={CY} r={R_HOUSE_OUT} fill="none" stroke={palette.ringSubtle} strokeWidth="0.95" />}
      <circle cx={CX} cy={CY} r={rAspect} fill={`url(#${skyGradId})`} stroke={palette.ringStroke} strokeWidth="1.3" />

      <g className="astrolabe-center-reticle" pointerEvents="none" opacity={mobileClean ? "0.24" : "0.38"}>
        <circle cx={CX} cy={CY} r={mobileClean ? 28 : R_CENTER_RING} fill="none" stroke={palette.ringSubtle} strokeWidth="0.85" strokeDasharray="2 3" />
        <line x1={CX - 9} y1={CY} x2={CX + 9} y2={CY} stroke={palette.ringStroke} strokeWidth="0.85" />
        <line x1={CX} y1={CY - 9} x2={CX} y2={CY + 9} stroke={palette.ringStroke} strokeWidth="0.85" />
        <circle cx={CX} cy={CY} r="2.2" fill={palette.ringStroke} />
      </g>

      {effectiveShowAngles && cardinalAxes.length > 0 && (
        <g className="astrolabe-cardinal-axes">
          {ascObj && (
            <line
              x1={mobileClean ? CX - rZodiacOut : CX - rAspect}
              y1={CY}
              x2={mobileClean ? CX + rZodiacOut : CX + rAspect}
              y2={CY}
              stroke={palette.horizonAxis}
              strokeWidth={mobileClean ? "1.65" : "0.85"}
              strokeDasharray={mobileClean ? undefined : "3 4"}
              opacity={mobileClean ? "0.82" : "0.28"}
              pointerEvents="none"
            />
          )}
          {mcObj &&
            (() => {
              const axisR = mobileClean ? rZodiacOut : rAspect;
              const m1 = coord(mcObj.lon, axisR);
              const m2 = coord((mcObj.lon + 180) % 360, axisR);
              return (
                <line
                  x1={m1.x}
                  y1={m1.y}
                  x2={m2.x}
                  y2={m2.y}
                  stroke={palette.meridianAxis}
                  strokeWidth={mobileClean ? "1.65" : "0.85"}
                  strokeDasharray={mobileClean ? undefined : "3 4"}
                  opacity={mobileClean ? "0.82" : "0.28"}
                  pointerEvents="none"
                />
              );
            })()}
          {cardinalAxes.map((axis) => {
            const pillW = compact ? 38 : 44;
            const pillH = compact ? 22 : 28;
            const unitPos = coord(axis.lon, 1);
            const ux = Math.abs(unitPos.x - CX);
            const uy = Math.abs(unitPos.y - CY);
            const halfExtent = ux * (pillW / 2) + uy * (pillH / 2);
            const badgeRadius = rBezelOut + halfExtent + 4;
            const pBadge = coord(axis.lon, badgeRadius);
            const pRim = coord(axis.lon, rBezelOut);
            const pTip = coord(axis.lon, rZodiacIn);
            const isSelected = selectedId === axis.id;
            const axisTitle = `${axis.label} ${axis.sign.zh}座 ${axis.deg}°${String(axis.min).padStart(2, "0")}′`;
            const axisPayload: AstroRawObjectLike = {
              id: axis.id,
              name: axis.id,
              lon: axis.lon,
              zh: axis.label,
              sign: axis.sign.id,
            };
            return (
              <g
                key={axis.id}
                data-natal-point={axis.id}
                data-mobile-point={compact ? axis.id : undefined}
                data-mobile-axis={compact ? axis.id : undefined}
                role={onSelectObject ? "button" : undefined}
                tabIndex={onSelectObject ? 0 : undefined}
                aria-label={axisTitle}
                aria-pressed={onSelectObject ? isSelected : undefined}
                style={{ cursor: onSelectObject ? "pointer" : "default" }}
                onClick={(event) => onSelectObject?.(axisPayload, event.currentTarget)}
                onKeyDown={(event) => {
                  if ((event.key === "Enter" || event.key === " ") && onSelectObject) {
                    event.preventDefault();
                    onSelectObject(axisPayload, event.currentTarget);
                  }
                }}
              >
                <title>{axisTitle}</title>
                <line
                  x1={pRim.x}
                  y1={pRim.y}
                  x2={pBadge.x}
                  y2={pBadge.y}
                  stroke={axis.color}
                  strokeWidth="1.6"
                  pointerEvents="none"
                />
                <circle cx={pTip.x} cy={pTip.y} r="3.2" fill={axis.color} pointerEvents="none" />
                <rect
                  x={pBadge.x - pillW / 2}
                  y={pBadge.y - pillH / 2}
                  width={pillW}
                  height={pillH}
                  rx={compact ? pillH / 2 : 9}
                  fill={palette.axisBadgeBg}
                  stroke={axis.color}
                  strokeWidth={isSelected ? 2.4 : 1.65}
                />
                {compact ? (
                  <text
                    className="wheel-tabular-num"
                    x={pBadge.x}
                    y={pBadge.y + 0.5}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={axis.color}
                    fontSize={11.5}
                    fontWeight="800"
                    fontFamily={ASTRO_WHEEL_TEXT_FONT}
                  >
                    {axis.label}
                  </text>
                ) : (
                  <>
                    <text
                      x={pBadge.x}
                      y={pBadge.y - 5.5}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill={axis.color}
                      fontSize={11}
                      fontWeight="800"
                      fontFamily={ASTRO_WHEEL_TEXT_FONT}
                    >
                      {axis.label}
                    </text>
                    <text
                      className="wheel-tabular-num"
                      x={pBadge.x}
                      y={pBadge.y + 7}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill={palette.textPrimary}
                      fontSize={10.5}
                      fontWeight="700"
                      fontFamily={ASTRO_WHEEL_TEXT_FONT}
                    >
                      {axis.deg}°
                    </text>
                  </>
                )}
              </g>
            );
          })}
        </g>
      )}
    </>
  );
}
