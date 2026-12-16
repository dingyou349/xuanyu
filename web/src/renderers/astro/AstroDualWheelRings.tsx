import React from "react";
import type { AstroElementKey, AstrolabePalette } from "./astroWheelPalettes";
import { AstrolabeSignGlyph } from "./astroGlyphVectors";
import { ZodiacSvgIcon } from "../../components/shared/ZodiacIcon";
import { hasPlanetGlyph, PlanetSvgIcon } from "../../components/shared/PlanetIcon";
import { AspectSvgIcon } from "../../components/shared/AspectIcon";
import {
  ASTRO_WHEEL_GLYPH_FONT,
  ASTRO_WHEEL_TEXT_FONT,
  astroWheelSign,
} from "./astroWheelPresentation";
import { ZODIAC_SIGNS } from "./astroConstants";
import { CX, CY, toCoord } from "./astroWheelMath";
import {
  DUAL_R_ASPECT,
  DUAL_R_CENTER,
  DUAL_R_CUSP_IN,
  DUAL_R_DIVIDER,
  DUAL_R_HOUSE_DIV,
  DUAL_R_INNER_DEG,
  DUAL_R_INNER_PLANETS,
  DUAL_R_OUTER,
  DUAL_R_OUTER_DEG,
  DUAL_R_OUTER_PLANETS,
  type DeclusteredDualPlanet,
  type DualWheelAspectChord,
  type DualWheelHouse,
} from "./astroDualWheelModel";

export function DualWheelStructureLayer({
  ascLon,
  houses,
  ascDeg,
  ascMin,
  ascSignObj,
  isAstrolabeStyle,
  mineralPalette,
  elementColors,
  strokeColor,
  strokeSubtle,
  centerDiscFill,
  bezelRing,
  tickMajor,
  tickMedium,
  tickMinor,
  horizonAccent,
  degTextColor,
  houseNumColor,
  minuteTextColor,
}: {
  ascLon: number;
  houses: readonly DualWheelHouse[];
  ascDeg: number;
  ascMin: number;
  ascSignObj: (typeof ZODIAC_SIGNS)[number];
  isAstrolabeStyle: boolean;
  mineralPalette: AstrolabePalette;
  elementColors: Record<AstroElementKey, string>;
  strokeColor: string;
  strokeSubtle: string;
  centerDiscFill: string;
  bezelRing: string;
  tickMajor: string;
  tickMedium: string;
  tickMinor: string;
  horizonAccent: string;
  degTextColor: string;
  houseNumColor: string;
  minuteTextColor: string;
}) {
  const coord = (lon: number, radius: number) => toCoord(lon, radius, ascLon, CX, CY);

  return (
    <>
      <circle cx={CX} cy={CY} r={DUAL_R_OUTER} fill="none" stroke={strokeColor} strokeWidth="1.35" />
      <g className="horological-bezel-ticks" data-horological-bezel="true" pointerEvents="none">
        <circle cx={CX} cy={CY} r={DUAL_R_OUTER + 9} fill="none" stroke={bezelRing} strokeWidth="0.75" />
        {Array.from({ length: 360 }, (_, i) => {
          const isSign = i % 30 === 0;
          const isMajor = i % 10 === 0;
          const isMid = i % 5 === 0;
          const len = isSign ? 8.5 : isMajor ? 7 : isMid ? 4.5 : 2.5;
          const a = coord(i, DUAL_R_OUTER);
          const b = coord(i, DUAL_R_OUTER + len);
          return (
            <line
              key={`dual-bezel-${i}`}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke={isMajor ? tickMajor : isMid ? tickMedium : tickMinor}
              strokeWidth={isSign ? 1.1 : isMajor ? 0.85 : isMid ? 0.7 : 0.5}
            />
          );
        })}
      </g>
      <circle cx={CX} cy={CY} r={366} fill="none" stroke={strokeSubtle} strokeWidth="0.6" strokeDasharray="1 3" />
      <circle cx={CX} cy={CY} r={DUAL_R_CUSP_IN} fill="none" stroke={strokeColor} strokeWidth="1.05" opacity="0.85" />
      <circle cx={CX} cy={CY} r={DUAL_R_DIVIDER} fill="none" stroke={strokeSubtle} strokeWidth="0.9" strokeDasharray="3 3" />
      <circle cx={CX} cy={CY} r={DUAL_R_HOUSE_DIV} fill="none" stroke={strokeSubtle} strokeWidth="0.85" />
      <circle cx={CX} cy={CY} r={DUAL_R_ASPECT} fill="none" stroke={strokeColor} strokeWidth="1.2" />

      <circle cx={CX} cy={CY} r={DUAL_R_CENTER} fill={centerDiscFill} stroke={strokeColor} strokeWidth="1" opacity="0.95" />
      <g stroke={strokeColor} fill="none" strokeWidth="1.4" aria-hidden="true">
        <circle cx={CX - 4.5} cy={CY} r="5.5" />
        <circle cx={CX + 4.5} cy={CY} r="5.5" />
      </g>

      {ZODIAC_SIGNS.map((s, idx) => {
        const startAngle = idx * 30;
        const endAngle = startAngle + 30;
        const midAngle = startAngle + 15;
        const p1 = coord(startAngle, DUAL_R_CUSP_IN);
        const p2 = coord(startAngle, DUAL_R_OUTER);
        const pGlyph = coord(midAngle, 354);
        const aOut = coord(startAngle, DUAL_R_OUTER);
        const bOut = coord(endAngle, DUAL_R_OUTER);
        const cIn = coord(endAngle, DUAL_R_CUSP_IN);
        const dIn = coord(startAngle, DUAL_R_CUSP_IN);
        const bandPath = `M ${aOut.x} ${aOut.y} A ${DUAL_R_OUTER} ${DUAL_R_OUTER} 0 0 0 ${bOut.x} ${bOut.y} L ${cIn.x} ${cIn.y} A ${DUAL_R_CUSP_IN} ${DUAL_R_CUSP_IN} 0 0 1 ${dIn.x} ${dIn.y} Z`;
        const t1 = coord(startAngle + 10, DUAL_R_OUTER - 4);
        const t2 = coord(startAngle + 10, DUAL_R_OUTER);
        const t3 = coord(startAngle + 20, DUAL_R_OUTER - 4);
        const t4 = coord(startAngle + 20, DUAL_R_OUTER);

        return (
          <g key={`zodiac-${s.id}`}>
            {isAstrolabeStyle && (
              <path
                d={bandPath}
                fill={mineralPalette.elements[s.element as AstroElementKey]}
                fillOpacity={mineralPalette.elementBandOpacity}
                stroke="none"
                pointerEvents="none"
              />
            )}
            <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke={strokeSubtle} strokeWidth="0.8" />
            <line x1={t1.x} y1={t1.y} x2={t2.x} y2={t2.y} stroke={strokeSubtle} strokeWidth="0.6" />
            <line x1={t3.x} y1={t3.y} x2={t4.x} y2={t4.y} stroke={strokeSubtle} strokeWidth="0.6" />
            <AstrolabeSignGlyph
              signId={s.id}
              x={pGlyph.x}
              y={pGlyph.y}
              size={isAstrolabeStyle ? 21 : 18}
              color={elementColors[s.element as AstroElementKey]}
            />
          </g>
        );
      })}

      {houses.map((house, idx) => {
        const nextHouse = houses[(idx + 1) % houses.length];
        const pAsp = coord(house.lon, DUAL_R_ASPECT);
        const pDiv = coord(house.lon, DUAL_R_CUSP_IN);
        const isAngle = idx === 0 || idx === 3 || idx === 6 || idx === 9;
        const houseSpan = nextHouse ? (nextHouse.lon - house.lon + 360) % 360 : 30;
        const midHouseLon = (house.lon + houseSpan / 2) % 360;
        const pNum = coord(midHouseLon, 152);

        return (
          <g key={`house-${house.id || idx}`} className="house-radial-sector">
            <line
              x1={pAsp.x}
              y1={pAsp.y}
              x2={pDiv.x}
              y2={pDiv.y}
              stroke={isAngle ? strokeColor : strokeSubtle}
              strokeWidth={isAngle ? 1.4 : 0.7}
              strokeDasharray={isAngle ? undefined : "2 2"}
            />
            <text
              className="wheel-tabular-num"
              x={pNum.x}
              y={pNum.y}
              textAnchor="middle"
              dominantBaseline="central"
              fill={isAngle ? degTextColor : houseNumColor}
              fontSize="13"
              fontFamily={ASTRO_WHEEL_TEXT_FONT}
              fontWeight={isAngle ? "500" : "400"}
            >
              {idx + 1}
            </text>
          </g>
        );
      })}

      <g className="asc-dsc-horizon-axis">
        <line x1={CX - DUAL_R_OUTER} y1={CY} x2={CX - DUAL_R_ASPECT} y2={CY} stroke={strokeColor} strokeWidth="1.8" />
        <line x1={CX + DUAL_R_ASPECT} y1={CY} x2={CX + DUAL_R_OUTER} y2={CY} stroke={strokeColor} strokeWidth="1.8" />
        <g transform={`translate(${CX - 235}, ${CY - 7})`}>
          <text x="0" y="0" fill={horizonAccent} fontSize="12" fontWeight="700" fontFamily={ASTRO_WHEEL_TEXT_FONT}>
            Asc
          </text>
          <text className="wheel-tabular-num" x="26" y="0" fill={degTextColor} fontSize="11" fontFamily={ASTRO_WHEEL_TEXT_FONT}>
            {ascDeg}°
          </text>
          <ZodiacSvgIcon
            sign={ascSignObj.id}
            x={54}
            y={-4}
            size={13}
            color={elementColors[ascSignObj.element as AstroElementKey]}
            title={`${ascSignObj.zh}座`}
          />
          <text className="wheel-tabular-num" x="64" y="0" fill={minuteTextColor} fontSize="9" fontFamily={ASTRO_WHEEL_TEXT_FONT}>
            {ascMin}'
          </text>
        </g>
      </g>
    </>
  );
}

export function DualWheelAspectsAndPlanetsLayer({
  ascLon,
  aspectsList,
  declusteredInner,
  declusteredOuter,
  innerLabel,
  outerLabel,
  highlightedPair,
  activeHover,
  connectedInnerIds,
  connectedOuterIds,
  isAstrolabeStyle,
  glowFilterId,
  centerDiscFill,
  degTextColor,
  minuteTextColor,
  onHover,
  onSelectObject,
}: {
  ascLon: number;
  aspectsList: readonly DualWheelAspectChord[];
  declusteredInner: readonly DeclusteredDualPlanet[];
  declusteredOuter: readonly DeclusteredDualPlanet[];
  innerLabel: string;
  outerLabel: string;
  highlightedPair: [string, string] | null;
  activeHover: { ring: "inner" | "outer"; id: string } | null;
  connectedInnerIds: Set<string>;
  connectedOuterIds: Set<string>;
  isAstrolabeStyle: boolean;
  glowFilterId: string;
  centerDiscFill: string;
  degTextColor: string;
  minuteTextColor: string;
  onHover: (next: { ring: "inner" | "outer"; id: string } | null) => void;
  onSelectObject?: (obj: DeclusteredDualPlanet) => void;
}) {
  const coord = (lon: number, radius: number) => toCoord(lon, radius, ascLon, CX, CY);

  return (
    <>
      {aspectsList.map((asp, i) => {
        const isPairMatch = Boolean(
          highlightedPair && asp.idA === highlightedPair[0] && asp.idB === highlightedPair[1],
        );
        const hasFocus = Boolean(highlightedPair || activeHover);
        const isHovered = highlightedPair
          ? isPairMatch
          : Boolean(
              activeHover &&
                ((activeHover.ring === "inner" && asp.idA === activeHover.id) ||
                  (activeHover.ring === "outer" && asp.idB === activeHover.id)),
            );
        const orbVal = typeof asp.orb === "number" ? Math.abs(asp.orb) : null;
        const isTightOrb = orbVal !== null && orbVal <= 1.5;
        const isWideOrb = orbVal !== null && orbVal > 4.0;
        const opacity = hasFocus
          ? isHovered
            ? 1
            : 0.12
          : isAstrolabeStyle
            ? isTightOrb
              ? 0.96
              : isWideOrb
                ? 0.42
                : 0.72
            : 0.8;

        return (
          <g
            key={`aspect-${i}`}
            className={`aspect-chord-group${isHovered ? " is-active" : hasFocus ? " is-dimmed" : ""}`}
            opacity={opacity}
          >
            <line
              className="aspect-chord-line"
              x1={asp.c1.x}
              y1={asp.c1.y}
              x2={asp.c2.x}
              y2={asp.c2.y}
              stroke={asp.color}
              strokeWidth={isPairMatch ? 2.6 : isHovered ? 2.1 : isTightOrb ? 1.85 : isWideOrb ? 0.9 : 1.3}
              strokeLinecap={isHovered || isTightOrb ? "round" : undefined}
              strokeDasharray={asp.aspDeg === 90 || asp.aspDeg === 180 ? "3 2" : undefined}
              filter={isHovered ? `url(#${glowFilterId})` : undefined}
            />
            {isHovered && (
              <>
                <circle cx={asp.c1.x} cy={asp.c1.y} r="2.5" fill={asp.color} pointerEvents="none" />
                <circle cx={asp.c2.x} cy={asp.c2.y} r="2.5" fill={asp.color} pointerEvents="none" />
              </>
            )}
            <g transform={`translate(${asp.mid.x}, ${asp.mid.y})`}>
              <circle
                cx="0"
                cy="0"
                r={isHovered ? 6.5 : 5.5}
                fill={centerDiscFill}
                stroke={isHovered ? asp.color : "none"}
                strokeWidth={isHovered ? 1 : 0}
                opacity="0.94"
              />
              <AspectSvgIcon
                aspect={asp.aspDeg}
                x={0}
                y={0}
                size={isHovered ? 11.5 : 10}
                color={asp.color}
                pointerEvents="none"
              />
            </g>
          </g>
        );
      })}

      {[
        {
          ring: "outer" as const,
          ringTitle: "外盘",
          label: outerLabel,
          points: declusteredOuter,
          anchorR: DUAL_R_CUSP_IN,
          planetR: DUAL_R_OUTER_PLANETS,
          degR: DUAL_R_OUTER_DEG,
          connectedIds: connectedOuterIds,
          focusR: 14,
          glyphSize: 20,
          degFontSize: "10.5",
          degOffset: 5.5,
          zodiacSize: 10,
        },
        {
          ring: "inner" as const,
          ringTitle: "内盘",
          label: innerLabel,
          points: declusteredInner,
          anchorR: DUAL_R_DIVIDER,
          planetR: DUAL_R_INNER_PLANETS,
          degR: DUAL_R_INNER_DEG,
          connectedIds: connectedInnerIds,
          focusR: 13,
          glyphSize: 19,
          degFontSize: "10",
          degOffset: 5,
          zodiacSize: 9.5,
        },
      ].map(({ ring, ringTitle, label, points, anchorR, planetR, degR, connectedIds, focusR, glyphSize, degFontSize, degOffset, zodiacSize }) =>
        points.map((p) => {
          const isHovered = activeHover?.ring === ring && activeHover.id === p.id;
          const isPartner = Boolean(activeHover && !isHovered && connectedIds.has(p.id));
          const isDimmed = Boolean(activeHover && !isHovered && !isPartner && aspectsList.length > 0);
          const drawLon = p.poslon !== undefined ? p.poslon : p.lon;
          const pAnchor = coord(p.lon, anchorR);
          const pNode = coord(drawLon, planetR);
          const pDegNode = coord(drawLon, degR);
          return (
            <g
              key={`${ring}-${p.id}`}
              className={`planet-node-${ring}${isHovered ? " active" : ""}${isPartner ? " is-aspect-partner" : ""}${isDimmed ? " is-dimmed" : ""}`}
              onMouseEnter={() => onHover({ ring, id: p.id })}
              onMouseLeave={() => onHover(null)}
              onClick={() => onSelectObject?.(p)}
              style={{ cursor: "pointer" }}
            >
              <title>{`${ringTitle} [${label}] ${p.zh} (${p.id}): ${p.deg}°${p.min}' ${p.signZh || ""}`}</title>
              <line
                x1={pAnchor.x}
                y1={pAnchor.y}
                x2={pNode.x}
                y2={pNode.y}
                stroke={p.signColor}
                strokeWidth={isHovered ? 1.25 : 0.8}
                opacity={isHovered ? 0.95 : 0.65}
              />
              <circle cx={pAnchor.x} cy={pAnchor.y} r={isHovered ? 2.8 : 2.2} fill={p.signColor} />
              {(isHovered || isPartner) && (
                <circle className="wheel-point-partner-ring" cx={pNode.x} cy={pNode.y} r={focusR} pointerEvents="none" />
              )}
              {hasPlanetGlyph(p.id) ? (
                <PlanetSvgIcon planet={p.id} x={pNode.x} y={pNode.y} size={glyphSize} color={p.signColor} pointerEvents="none" />
              ) : (
                <text
                  x={pNode.x}
                  y={pNode.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={p.signColor}
                  fontSize={glyphSize}
                  fontFamily={ASTRO_WHEEL_GLYPH_FONT}
                >
                  {p.glyph}
                </text>
              )}
              <g className="wheel-tabular-num" pointerEvents="none">
                <text
                  x={pDegNode.x - degOffset}
                  y={pDegNode.y}
                  textAnchor="end"
                  dominantBaseline="central"
                  fill={degTextColor}
                  fontSize={degFontSize}
                  fontFamily={ASTRO_WHEEL_TEXT_FONT}
                >
                  {p.deg}°
                </text>
                <ZodiacSvgIcon sign={astroWheelSign(p.lon).id} x={pDegNode.x} y={pDegNode.y} size={zodiacSize} color={p.signColor} />
                <text
                  x={pDegNode.x + degOffset}
                  y={pDegNode.y}
                  textAnchor="start"
                  dominantBaseline="central"
                  fill={minuteTextColor}
                  fontSize={degFontSize}
                  fontFamily={ASTRO_WHEEL_TEXT_FONT}
                >
                  {p.min}'
                </text>
              </g>
            </g>
          );
        }),
      )}
    </>
  );
}
