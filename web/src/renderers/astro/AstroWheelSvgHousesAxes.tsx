import React from "react";
import { ZODIAC_SIGNS, splitDeg, splitReferenceDegree } from "./astroConstants";
import { ZodiacSvgGlyph } from "./ZodiacGlyph";
import { CX, CY, R_ASPECT, R_HOUSE_DIV, R_OUTER, referenceSingleWheelGeometry, toCoord } from "./astroWheelMath";
import { isStarSelected } from "./AstroSettingsSidebar";
import { ReferenceSu27Rings, type Su27Data } from "./referenceSu27";
import { houseMeaning, signMeaning } from "./AstroMeaningTooltip";
import { ASTRO_WHEEL_TEXT_FONT, horologicalWheelTokens } from "./astroWheelPresentation";
import type { AstroHouseLike, AstroWheelAngleInfo } from "./astroTypes";
import type { AstroWheelMeaningController } from "./AstroWheelSvgRings";

export function AstroWheelSvgHousesAxes({
  ascLon,
  cuspText,
  scale,
  planetOuter,
  houseOuter,
  houseInner,
  houseNumberRadius,
  referenceGeometry,
  referenceSectors,
  referenceAngleLines,
  referenceAxisPoints,
  useAstrolabeDecor,
  natalPresentation,
  outerDegreeTicks,
  innerDegreeTicks,
  zodiacBand,
  effectiveShowHouses,
  effectiveShowPlanets,
  effectiveShowAngles,
  showCuspDegrees,
  houses,
  ascObj,
  mcObj,
  effectiveVisibleStars,
  su27Data,
  strokeColor,
  strokeSubtle,
  centerDiscFill,
  degTextColor,
  houseNumColor,
  minuteTextColor,
  meaning,
}: {
  ascLon: number;
  cuspText: number;
  scale: number;
  planetOuter: number;
  houseOuter: number;
  houseInner: number;
  houseNumberRadius: number;
  referenceGeometry?: ReturnType<typeof referenceSingleWheelGeometry>;
  referenceSectors: boolean;
  referenceAngleLines?: boolean;
  referenceAxisPoints: Array<{ id: string; lon: number }>;
  useAstrolabeDecor: boolean;
  natalPresentation: boolean;
  outerDegreeTicks: boolean;
  innerDegreeTicks: boolean;
  zodiacBand: boolean;
  effectiveShowHouses: boolean;
  effectiveShowPlanets: boolean;
  effectiveShowAngles: boolean;
  showCuspDegrees: boolean;
  houses: readonly AstroHouseLike[];
  ascObj?: AstroWheelAngleInfo | null;
  mcObj?: AstroWheelAngleInfo | null;
  effectiveVisibleStars?: string[];
  su27Data?: Su27Data | null;
  strokeColor: string;
  strokeSubtle: string;
  centerDiscFill: string;
  degTextColor: string;
  houseNumColor: string;
  minuteTextColor: string;
  meaning: AstroWheelMeaningController;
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
  const signPaint = (_id: string, fallback: string) =>
    natalPresentation
      ? useAstrolabeDecor
        ? `color-mix(in srgb, ${fallback} 74%, var(--xy-text))`
        : `color-mix(in srgb, ${fallback} 52%, var(--xy-text))`
      : fallback;
  const horo = horologicalWheelTokens();

  return (
    <>
      {!referenceSectors && <circle cx={CX} cy={CY} r={houseOuter} fill="none" stroke={strokeColor} strokeWidth="0.9" opacity="0.82" />}
      {innerDegreeTicks &&
        Array.from({ length: 360 }, (_, i) => {
          const length = (i % 10 === 0 ? 9 : i % 5 === 0 ? 6 : 3) * scale;
          const a = coord(i, houseOuter);
          const b = coord(i, houseOuter - length);
          const tickOpacity = i % 10 === 0 ? 0.92 : i % 5 === 0 ? 0.64 : 0.34;
          return <line key={`inner-${i}`} data-degree-tick="inner" x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={strokeColor} strokeWidth={scale} opacity={tickOpacity} />;
        })}

      {!referenceSectors && <circle cx={CX} cy={CY} r={houseInner} fill="none" stroke={strokeColor} strokeWidth="1.2" />}

      {referenceSectors &&
        effectiveShowPlanets &&
        effectiveShowHouses &&
        houses.map((house, idx) => {
          const next = houses[(idx + 1) % houses.length];
          return (
            <path
              key={`planet-sector-${house.id || idx}`}
              data-reference-planet-sector={house.id || idx + 1}
              data-reference-planet-outer={planetOuter}
              d={sectorPath(house.lon, next.lon, planetOuter, houseOuter)}
              fill="none"
              stroke={strokeColor}
              strokeWidth={scale}
            />
          );
        })}

      {effectiveShowHouses &&
        houses.map((house, idx) => {
          const nextHouse = houses[(idx + 1) % houses.length];
          const pAsp = coord(house.lon, houseInner);
          const pOuter = coord(house.lon, referenceAngleLines === undefined ? R_OUTER : houseOuter);
          const isAngle = idx === 0 || idx === 3 || idx === 6 || idx === 9;
          const houseSpan = nextHouse ? (nextHouse.lon - house.lon + 360) % 360 : 30;
          const midHouseLon = (house.lon + houseSpan / 2) % 360;
          const pNum = coord(midHouseLon, houseNumberRadius);

          return (
            <g key={`house-${house.id || idx}`} className="house-radial-sector">
              {referenceSectors ? (
                <path
                  data-reference-house-sector={house.id || idx + 1}
                  d={sectorPath(house.lon, nextHouse.lon, houseOuter, houseInner)}
                  fill={centerDiscFill}
                  fillOpacity="0.36"
                  stroke={strokeColor}
                  strokeWidth={scale}
                />
              ) : (
                <line x1={pAsp.x} y1={pAsp.y} x2={pOuter.x} y2={pOuter.y} stroke={isAngle ? strokeColor : strokeSubtle} strokeWidth={isAngle ? 1.5 : 0.8} />
              )}
              <text
                className="wheel-tabular-num"
                data-meaning-house={house.id || `House${idx + 1}`}
                {...meaning.trigger(houseMeaning(house.id || `House${idx + 1}`), `第${idx + 1}宫`)}
                x={pNum.x}
                y={pNum.y}
                textAnchor="middle"
                dominantBaseline="central"
                fill={referenceGeometry ? strokeColor : isAngle ? degTextColor : houseNumColor}
                stroke={referenceGeometry ? "none" : undefined}
                fontSize={referenceGeometry ? 17 * scale : 14.5}
                fontFamily={ASTRO_WHEEL_TEXT_FONT}
                fontWeight={referenceGeometry ? 400 : isAngle ? 500 : 400}
              >
                {idx + 1}
              </text>
            </g>
          );
        })}

      {!zodiacBand &&
        showCuspDegrees &&
        houses.map((house, idx) => {
          const [cDeg, cMin] = (referenceAngleLines !== undefined ? splitReferenceDegree : splitDeg)(house.signlon ?? house.lon % 30);
          const signIdx = Math.floor((((house.lon % 360) + 360) % 360) / 30);
          const signObj = ZODIAC_SIGNS[signIdx] || ZODIAC_SIGNS[0];
          const pSign = coord(house.lon, cuspText);
          const offset = referenceGeometry ? 3.6 : 2.8;
          const pDeg = coord(house.lon + offset, cuspText);
          const pMin = coord(house.lon - offset, cuspText);
          return (
            <g key={`cusp-label-${idx}`} className="cusp-outer-label" data-cusp-degree={house.id || idx + 1}>
              <text
                className="wheel-tabular-num"
                x={pDeg.x}
                y={pDeg.y}
                textAnchor="middle"
                dominantBaseline="central"
                fill={referenceGeometry ? strokeColor : degTextColor}
                stroke={referenceGeometry ? "none" : undefined}
                fontSize={referenceGeometry ? 15 * scale : 12.5}
                fontFamily={ASTRO_WHEEL_TEXT_FONT}
                fontWeight={referenceGeometry ? 600 : 500}
              >
                {cDeg}
                {referenceAngleLines !== undefined ? "º" : "°"}
              </text>
              <ZodiacSvgGlyph
                data-meaning-sign={signObj.id}
                {...meaning.trigger(signMeaning(signObj.id), `${signObj.zh}座`)}
                x={pSign.x}
                y={pSign.y}
                textAnchor="middle"
                dominantBaseline="central"
                fill={signPaint(signObj.id, signObj.color)}
                stroke={referenceGeometry ? "none" : undefined}
                fontSize={referenceGeometry ? 24 * scale : natalPresentation ? 22 : 16}
                sign={signObj}
              />
              <text
                className="wheel-tabular-num"
                x={pMin.x}
                y={pMin.y}
                textAnchor="middle"
                dominantBaseline="central"
                fill={minuteTextColor}
                stroke={referenceGeometry ? "none" : undefined}
                fontSize={referenceGeometry ? 11 * scale : 9.5}
                fontFamily={ASTRO_WHEEL_TEXT_FONT}
                fontWeight={referenceGeometry ? 340 : 400}
              >
                {cMin}'
              </text>
            </g>
          );
        })}

      {referenceAngleLines &&
        referenceAxisPoints.map((p) => {
          const a = coord(p.lon, houseInner);
          const b = coord(p.lon, planetOuter);
          return <line key={p.id} data-reference-angle-line={p.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={strokeColor} strokeWidth={referenceGeometry ? 2 * scale : 1.2} />;
        })}
      {!referenceSectors &&
        referenceAngleLines !== undefined &&
        effectiveShowPlanets &&
        effectiveShowHouses &&
        houses.map((house, idx) => {
          const a = coord(house.lon, houseOuter);
          const b = coord(house.lon, planetOuter);
          return <line key={`planet-sector-${house.id || idx}`} data-reference-planet-sector={house.id || idx + 1} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={strokeColor} strokeWidth="1" />;
        })}

      {effectiveShowAngles && referenceAngleLines === undefined && ascObj && (
        <g className="asc-dsc-horizon-axis">
          <line x1={CX - R_OUTER} y1={CY} x2={CX - R_ASPECT} y2={CY} stroke={strokeColor} strokeWidth="1.8" />
          <line x1={CX + R_ASPECT} y1={CY} x2={CX + R_OUTER} y2={CY} stroke={strokeColor} strokeWidth="1.8" />
          {(!effectiveVisibleStars || isStarSelected("Asc", effectiveVisibleStars)) && (
            <g className="asc-horizon-label" transform={`translate(${CX - (referenceGeometry?.planetText ?? 235)}, ${CY - 7})`}>
              <text x="0" y="0" fill={horo.horizonAccent} fontSize="13" fontWeight="600" fontFamily={ASTRO_WHEEL_TEXT_FONT}>Asc</text>
              <text className="wheel-tabular-num" x="28" y="0" fill={degTextColor} fontSize="12.5" fontFamily={ASTRO_WHEEL_TEXT_FONT} fontWeight="500">{ascObj.deg}°</text>
              <ZodiacSvgGlyph x="52" y="1" fill={ascObj.sign.color} fontSize="15" sign={ascObj.sign} />
              <text className="wheel-tabular-num" x="70" y="0" fill={minuteTextColor} fontSize="10" fontFamily={ASTRO_WHEEL_TEXT_FONT} fontWeight="400">{ascObj.min}'</text>
            </g>
          )}
        </g>
      )}

      {effectiveShowAngles &&
        referenceAngleLines === undefined &&
        mcObj &&
        (!effectiveVisibleStars || isStarSelected("MC", effectiveVisibleStars)) && (
          <g className="mc-axis">
            {(() => {
              const pMcIn = coord(mcObj.lon, referenceGeometry?.planetText ?? R_HOUSE_DIV + 12);
              return (
                <g transform={`translate(${pMcIn.x - 10}, ${pMcIn.y - 14})`}>
                  <text x="0" y="0" fill={horo.meridianAccent} fontSize="12.5" fontWeight="600" fontFamily={ASTRO_WHEEL_TEXT_FONT}>MC</text>
                  <text className="wheel-tabular-num" x="0" y="14" fill={degTextColor} fontSize="11" fontFamily={ASTRO_WHEEL_TEXT_FONT} fontWeight="500">{mcObj.deg}°</text>
                  <ZodiacSvgGlyph x="0" y="28" fill={mcObj.sign.color} fontSize="13" sign={mcObj.sign} />
                  <text className="wheel-tabular-num" x="0" y="40" fill={minuteTextColor} fontSize="9" fontFamily={ASTRO_WHEEL_TEXT_FONT}>{mcObj.min}'</text>
                </g>
              );
            })()}
          </g>
        )}

      {su27Data && (
        <ReferenceSu27Rings
          data={su27Data}
          houseInner={houseInner}
          scale={scale}
          ascLon={ascLon}
          strokeColor={strokeColor}
          highlightColor="var(--xy-accent)"
          outerDegreeTicks={outerDegreeTicks}
        />
      )}
    </>
  );
}
