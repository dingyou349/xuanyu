import React, { useState, useMemo } from "react";
import { ThemeId } from "../theme";
import {astroWheelPalette, astroWheelPlanetGlyph, astroWheelSign, ASTRO_WHEEL_GLYPH_FONT, ASTRO_WHEEL_TEXT_FONT} from './astro/astroWheelPresentation';
import {
  ASTRO_GLYPHS,
  ZODIAC_SIGNS,
  PLANET_ZH,
  ASP_COLORS,
  splitDeg,
} from "./astro/astroConstants";
import {
  CX,
  CY,
  toCoord,
  declusterPlanets,
  synthesizeHouses,
} from "./astro/astroWheelMath";

export interface DualWheelPlanet {
  id: string;
  name?: string;
  lon: number;
  sign?: string;
  signlon?: number;
  house?: number | string;
  movedir?: string;
}

export interface DualWheelHouse {
  id: string;
  lon: number;
}

export interface DualWheelCrossAspect {
  pA: string;
  pB: string;
  degA: number;
  degB: number;
  orb: number;
  aspect: string;
  symbol: string;
  nature: "harmonic" | "tense" | "neutral";
}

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
  onSelectObject?: (obj: any) => void;
}

const R_OUTER = 370;
const R_CUSP_IN = 338;
const R_OUTER_PLANETS = 296;
const R_OUTER_DEG = 270;
const R_DIVIDER = 246;
const R_INNER_PLANETS = 212;
const R_INNER_DEG = 186;
const R_HOUSE_DIV = 166;
const R_ASPECT = 138;
const R_CENTER = 42;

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
  onSelectObject,
}: AstroDualWheelProps) {
  const [activeHover, setActiveHover] = useState<string | null>(null);

  const chartTokens = astroWheelPalette(theme);
  const strokeColor = chartTokens.ringStroke || "var(--gold-primary)";
  const strokeSubtle = chartTokens.ringStrokeSubtle || "rgba(212, 175, 55, 0.35)";
  const backgroundGradient = chartTokens.wheelBg;
  const houseNumColor = chartTokens.houseNum || "var(--text-secondary)";
  const minuteTextColor = chartTokens.minText || "var(--text-muted)";
  const degTextColor = chartTokens.degText || "var(--text-primary)";
  const centerDiscFill = chartTokens.centerDisc || "var(--bg-surface-elevated)";

  // Determine reference Ascendant for alignment (Inner Asc lands at 9 o'clock)
  const innerAsc =
    propAscLon ??
    innerPoints.find((p) => p.id === "Asc" || p.name === "Asc" || p.id === "ASC")?.lon ??
    innerHouses.find((h) => h.id === "House1" || h.id === "house1")?.lon ??
    0;

  const ascLon = ((innerAsc % 360) + 360) % 360;
  const coord = (lon: number, radius: number) => toCoord(lon, radius, ascLon, CX, CY);

  // Synthesize houses if not fully provided
  const houses = useMemo(() => {
    return synthesizeHouses(innerHouses, ascLon);
  }, [innerHouses, ascLon]);

  // Declustered Inner Planets
  const declusteredInner = useMemo(() => {
    const formatted = innerPoints.map((p) => {
      const id = p.id || p.name || "";
      const signIdx = Math.floor(((p.lon % 360) + 360) % 360 / 30);
      const signObj = ZODIAC_SIGNS[signIdx] || ZODIAC_SIGNS[0];
      const [deg, min] = splitDeg(typeof p.signlon === "number" ? p.signlon : p.lon % 30);
      const glyph = astroWheelPlanetGlyph(id);
      const zh = PLANET_ZH[id] || id;
      return {
        ...p,
        id,
        zh,
        glyph,
        deg,
        min,
        signZh: signObj.zh,
        signColor: signObj.color,
      };
    });
    return declusterPlanets(formatted, 8.5);
  }, [innerPoints]);

  // Declustered Outer Planets
  const declusteredOuter = useMemo(() => {
    const formatted = outerPoints.map((p) => {
      const id = p.id || p.name || "";
      const signIdx = Math.floor(((p.lon % 360) + 360) % 360 / 30);
      const signObj = ZODIAC_SIGNS[signIdx] || ZODIAC_SIGNS[0];
      const [deg, min] = splitDeg(typeof p.signlon === "number" ? p.signlon : p.lon % 30);
      const glyph = astroWheelPlanetGlyph(id);
      const zh = PLANET_ZH[id] || id;
      return {
        ...p,
        id,
        zh,
        glyph,
        deg,
        min,
        signZh: signObj.zh,
        signColor: signObj.color,
      };
    });
    return declusterPlanets(formatted, 8.5);
  }, [outerPoints]);

  // Cross-Aspects calculation if not explicitly provided
  const aspectsList = useMemo(() => {
    if (propCrossAspects) {
      return propCrossAspects.map((asp) => {
        let aspDeg = 0;
        if (asp.aspect.includes("合") && !asp.aspect.includes("六")) aspDeg = 0;
        else if (asp.aspect.includes("六合")) aspDeg = 60;
        else if (asp.aspect.includes("刑")) aspDeg = 90;
        else if (asp.aspect.includes("拱")) aspDeg = 120;
        else if (asp.aspect.includes("冲")) aspDeg = 180;

        const color = ASP_COLORS[aspDeg];
        const glyph = ASTRO_GLYPHS.aspects[aspDeg];

        const pAObj = declusteredInner.find((p) => p.id === asp.pA);
        const pBObj = declusteredOuter.find((p) => p.id === asp.pB);
        const lonA = pAObj ? pAObj.lon : asp.degA;
        const lonB = pBObj ? pBObj.lon : asp.degB;

        const c1 = coord(lonA, R_ASPECT);
        const c2 = coord(lonB, R_ASPECT);
        const mid = { x: (c1.x + c2.x) / 2, y: (c1.y + c2.y) / 2 };

        return {
          idA: asp.pA,
          idB: asp.pB,
          c1,
          c2,
          mid,
          color,
          glyph,
          aspDeg,
          orb: asp.orb,
        };
      });
    }

    // Auto-calculate cross aspects
    const defs = [
      { deg: 0, color: ASP_COLORS[0], glyph: ASTRO_GLYPHS.aspects[0], maxOrb: 7 },
      { deg: 60, color: ASP_COLORS[60], glyph: ASTRO_GLYPHS.aspects[60], maxOrb: 5 },
      { deg: 90, color: ASP_COLORS[90], glyph: ASTRO_GLYPHS.aspects[90], maxOrb: 6 },
      { deg: 120, color: ASP_COLORS[120], glyph: ASTRO_GLYPHS.aspects[120], maxOrb: 7 },
      { deg: 180, color: ASP_COLORS[180], glyph: ASTRO_GLYPHS.aspects[180], maxOrb: 7 },
    ];

    const res: any[] = [];
    declusteredInner.forEach((pA) => {
      declusteredOuter.forEach((pB) => {
        let delta = Math.abs(pA.lon - pB.lon) % 360;
        if (delta > 180) delta = 360 - delta;
        for (const def of defs) {
          const orb = Math.abs(delta - def.deg);
          if (orb <= def.maxOrb) {
            const c1 = coord(pA.lon, R_ASPECT);
            const c2 = coord(pB.lon, R_ASPECT);
            res.push({
              idA: pA.id,
              idB: pB.id,
              c1,
              c2,
              mid: { x: (c1.x + c2.x) / 2, y: (c1.y + c2.y) / 2 },
              color: def.color,
              glyph: def.glyph,
              aspDeg: def.deg,
              orb: Math.round(orb * 10) / 10,
            });
            break;
          }
        }
      });
    });
    return res.slice(0, 20);
  }, [propCrossAspects, declusteredInner, declusteredOuter, ascLon]);

  // Ascendant details
  const ascSignIdx = Math.floor(ascLon / 30);
  const ascSignObj = ZODIAC_SIGNS[ascSignIdx] || ZODIAC_SIGNS[0];
  const [ascDeg, ascMin] = splitDeg(ascLon % 30);

  return (
    <div
      className="pc-astro-wheel-container"
      style={{
        width: "100%",
        maxWidth: 620,
        margin: "0 auto",
        background: backgroundGradient,
      }}
    >
      {/* Top Dual Wheel Toolbar & Legend Badge */}
      <div className="wheel-toolbar" style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
        <span className="wheel-art-badge-btn" style={{ fontSize: 11, cursor: "default" }}>
          ⚭ 双盘对照 · 内圈: {innerLabel} / 外圈: {outerLabel}
        </span>
        <span style={{ fontSize: 11, color: "var(--text-tertiary)" }}>
          合轴相位映射
        </span>
      </div>

      {/* SVG Viewport */}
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
          {/* ================================================================
              CONCENTRIC BOUNDARY RINGS
              ================================================================ */}
          {/* Outermost Boundary Ring */}
          <circle cx={CX} cy={CY} r={R_OUTER} fill="none" stroke={strokeColor} strokeWidth="1.3" />
          <circle cx={CX} cy={CY} r={366} fill="none" stroke={strokeSubtle} strokeWidth="0.6" strokeDasharray="1 3" />

          {/* Inner boundary of 12 Zodiac signs ring */}
          <circle cx={CX} cy={CY} r={R_CUSP_IN} fill="none" stroke={strokeColor} strokeWidth="1.1" opacity="0.85" />

          {/* Divider between Outer and Inner planets */}
          <circle cx={CX} cy={CY} r={R_DIVIDER} fill="none" stroke={strokeSubtle} strokeWidth="1" strokeDasharray="3 3" />

          {/* House numbers outer boundary ring */}
          <circle cx={CX} cy={CY} r={R_HOUSE_DIV} fill="none" stroke={strokeSubtle} strokeWidth="0.85" />

          {/* Central Aspect Circle */}
          <circle cx={CX} cy={CY} r={R_ASPECT} fill="none" stroke={strokeColor} strokeWidth="1.2" />

          {/* Central Core Emblem Disc */}
          <circle cx={CX} cy={CY} r={R_CENTER} fill={centerDiscFill} stroke={strokeColor} strokeWidth="1" opacity="0.95" />
          <text x={CX} y={CY + 5} textAnchor="middle" fontSize="16" fill={strokeColor} fontWeight="bold">
            ⚭
          </text>

          {/* ================================================================
              12 ZODIAC SIGNS: BANDS, TICKS & ELEMENTAL COLORS
              ================================================================ */}
          {ZODIAC_SIGNS.map((s, idx) => {
            const startAngle = idx * 30;
            const midAngle = startAngle + 15;
            const p1 = coord(startAngle, R_CUSP_IN);
            const p2 = coord(startAngle, R_OUTER);
            const pGlyph = coord(midAngle, 354);

            return (
              <g key={`zodiac-${s.id}`}>
                {/* Radial Divider Line */}
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke={strokeSubtle}
                  strokeWidth="0.8"
                />

                {/* 10° Degree Ticks */}
                {(() => {
                  const t1 = coord(startAngle + 10, R_OUTER - 4);
                  const t2 = coord(startAngle + 10, R_OUTER);
                  const t3 = coord(startAngle + 20, R_OUTER - 4);
                  const t4 = coord(startAngle + 20, R_OUTER);
                  return (
                    <>
                      <line x1={t1.x} y1={t1.y} x2={t2.x} y2={t2.y} stroke={strokeSubtle} strokeWidth="0.6" />
                      <line x1={t3.x} y1={t3.y} x2={t4.x} y2={t4.y} stroke={strokeSubtle} strokeWidth="0.6" />
                    </>
                  );
                })()}

                {/* Sign Glyph (ywastrochart / Fallback) */}
                <text
                  x={pGlyph.x}
                  y={pGlyph.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={s.color}
                  fontSize="17"
                  fontFamily="ywastrochart, Morinus, serif"
                  fontWeight="normal"
                >
                  {s.glyph}
                </text>
              </g>
            );
          })}

          {/* ================================================================
              INNER 12 HOUSES: RADIAL BOUNDARY LINES & HOUSE NUMBERS
              ================================================================ */}
          {houses.map((house, idx) => {
            const nextHouse = houses[(idx + 1) % houses.length];
            const pAsp = coord(house.lon, R_ASPECT);
            const pDiv = coord(house.lon, R_CUSP_IN);
            const isAngle = idx === 0 || idx === 3 || idx === 6 || idx === 9;

            let houseSpan = nextHouse ? (nextHouse.lon - house.lon + 360) % 360 : 30;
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
                  x={pNum.x}
                  y={pNum.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={isAngle ? degTextColor : houseNumColor}
                  fontSize="13"
                  fontFamily="'Helvetica Light', -apple-system, sans-serif"
                  fontWeight="300"
                >
                  {idx + 1}
                </text>
              </g>
            );
          })}

          {/* ================================================================
              PROMINENT HORIZON AXIS (ASC - DESC)
              ================================================================ */}
          <g className="asc-dsc-horizon-axis">
            <line
              x1={CX - R_OUTER}
              y1={CY}
              x2={CX - R_ASPECT}
              y2={CY}
              stroke={strokeColor}
              strokeWidth="1.8"
            />
            <line
              x1={CX + R_ASPECT}
              y1={CY}
              x2={CX + R_OUTER}
              y2={CY}
              stroke={strokeColor}
              strokeWidth="1.8"
            />

            {/* ASC Label inside House 1 along Horizon */}
            <g transform={`translate(${CX - 235}, ${CY - 7})`}>
              <text x="0" y="0" fill="#d5b052" fontSize="12" fontWeight="700">
                Asc
              </text>
              <text x="26" y="0" fill={degTextColor} fontSize="11" fontFamily="'Helvetica Light', -apple-system, sans-serif">
                {ascDeg}°
              </text>
              <text x="48" y="1" fill={ascSignObj.color} fontSize="13" fontFamily="ywastrochart, Morinus, serif">
                {ascSignObj.glyph}
              </text>
              <text x="64" y="0" fill={minuteTextColor} fontSize="9">
                {ascMin}'
              </text>
            </g>
          </g>

          {/* ================================================================
              CENTRAL CROSS-ASPECT CHORDS
              ================================================================ */}
          {aspectsList.map((asp, i) => {
            const isHovered = activeHover && (asp.idA === activeHover || asp.idB === activeHover);
            const opacity = activeHover ? (isHovered ? 1 : 0.15) : 0.8;

            return (
              <g key={`aspect-${i}`} className="aspect-chord-group" opacity={opacity}>
                <line
                  x1={asp.c1.x}
                  y1={asp.c1.y}
                  x2={asp.c2.x}
                  y2={asp.c2.y}
                  stroke={asp.color}
                  strokeWidth={isHovered ? 1.6 : 0.9}
                  strokeDasharray={asp.aspDeg === 90 || asp.aspDeg === 180 ? "3 2" : undefined}
                />
                <g transform={`translate(${asp.mid.x}, ${asp.mid.y})`}>
                  <circle cx="0" cy="0" r="5.5" fill={centerDiscFill} opacity="0.9" />
                  <text
                    x="0"
                    y="0.5"
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={asp.color}
                    fontSize="10"
                    fontFamily={ASTRO_WHEEL_GLYPH_FONT}
                    fontWeight="bold"
                  >
                    {asp.glyph}
                  </text>
                </g>
              </g>
            );
          })}

          {/* ================================================================
              OUTER PLANETS (Partner B / 外盘)
              ================================================================ */}
          {declusteredOuter.map((p) => {
            const isHovered = activeHover === p.id;
            const drawLon = p.poslon !== undefined ? p.poslon : p.lon;
            const pAnchor = coord(p.lon, R_CUSP_IN);
            const pNode = coord(drawLon, R_OUTER_PLANETS);
            const pDegNode = coord(drawLon, R_OUTER_DEG);

            return (
              <g
                key={`outer-${p.id}`}
                className={`planet-node-outer ${isHovered ? "active" : ""}`}
                onMouseEnter={() => setActiveHover(p.id)}
                onMouseLeave={() => setActiveHover(null)}
                onClick={() => onSelectObject?.(p)}
                style={{ cursor: "pointer" }}
              >
                <title>{`外盘 [${outerLabel}] ${p.zh} (${p.id}): ${p.deg}°${p.min}' ${p.signZh || ""}`}</title>
                {/* Lead line */}
                <line
                  x1={pAnchor.x}
                  y1={pAnchor.y}
                  x2={pNode.x}
                  y2={pNode.y}
                  stroke={p.signColor}
                  strokeWidth={0.8}
                  opacity={0.65}
                />
                {/* Anchor dot on cusp line */}
                <circle cx={pAnchor.x} cy={pAnchor.y} r="2.2" fill={p.signColor} />

                {/* Outer Planet Glyph */}
                <text
                  x={pNode.x}
                  y={pNode.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={p.signColor}
                  fontSize="20"
                  fontFamily={ASTRO_WHEEL_GLYPH_FONT}
                >
                  {p.glyph}
                </text>

                {/* Outer Degree & Minute */}
                <text
                  x={pDegNode.x}
                  y={pDegNode.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={degTextColor}
                  fontSize="10.5"
                  fontFamily={ASTRO_WHEEL_TEXT_FONT}
                >
                  {p.deg}°<tspan fill={p.signColor} fontFamily={ASTRO_WHEEL_GLYPH_FONT}>{astroWheelSign(p.lon).glyph}</tspan><tspan fill={minuteTextColor}>{p.min}'</tspan>
                </text>
              </g>
            );
          })}

          {/* ================================================================
              INNER PLANETS (Partner A / 内盘)
              ================================================================ */}
          {declusteredInner.map((p) => {
            const isHovered = activeHover === p.id;
            const drawLon = p.poslon !== undefined ? p.poslon : p.lon;
            const pAnchor = coord(p.lon, R_DIVIDER);
            const pNode = coord(drawLon, R_INNER_PLANETS);
            const pDegNode = coord(drawLon, R_INNER_DEG);

            return (
              <g
                key={`inner-${p.id}`}
                className={`planet-node-inner ${isHovered ? "active" : ""}`}
                onMouseEnter={() => setActiveHover(p.id)}
                onMouseLeave={() => setActiveHover(null)}
                onClick={() => onSelectObject?.(p)}
                style={{ cursor: "pointer" }}
              >
                <title>{`内盘 [${innerLabel}] ${p.zh} (${p.id}): ${p.deg}°${p.min}' ${p.signZh || ""}`}</title>
                {/* Lead line */}
                <line
                  x1={pAnchor.x}
                  y1={pAnchor.y}
                  x2={pNode.x}
                  y2={pNode.y}
                  stroke={p.signColor}
                  strokeWidth={0.8}
                  opacity={0.65}
                />
                {/* Anchor dot on divider */}
                <circle cx={pAnchor.x} cy={pAnchor.y} r="2.2" fill={p.signColor} />

                {/* Inner Planet Glyph */}
                <text
                  x={pNode.x}
                  y={pNode.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={p.signColor}
                  fontSize="19"
                  fontFamily={ASTRO_WHEEL_GLYPH_FONT}
                >
                  {p.glyph}
                </text>

                {/* Inner Degree & Minute */}
                <text
                  x={pDegNode.x}
                  y={pDegNode.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={degTextColor}
                  fontSize="10"
                  fontFamily="'Helvetica Light', -apple-system, sans-serif"
                >
                  {p.deg}°<tspan fill={p.signColor} fontFamily={ASTRO_WHEEL_GLYPH_FONT}>{astroWheelSign(p.lon).glyph}</tspan><tspan fill={minuteTextColor}>{p.min}'</tspan>
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Classical Aspect Legend aligned with PC Edition */}
      <div className="wheel-aspect-legend">
        <span className="legend-item">
          <i className="legend-dot" style={{ background: ASP_COLORS[120] || "var(--starlight-cyan)" }} />
          <span style={{ marginRight: 2 }}>△</span> 拱 120°
        </span>
        <span className="legend-item">
          <i className="legend-dot" style={{ background: ASP_COLORS[60] || "var(--aurora-teal)" }} />
          <span style={{ marginRight: 2 }}>⚹</span> 六合 60°
        </span>
        <span className="legend-item">
          <i className="legend-dot" style={{ background: ASP_COLORS[90] || "#fb923c" }} />
          <span style={{ marginRight: 2 }}>□</span> 刑 90°
        </span>
        <span className="legend-item">
          <i className="legend-dot" style={{ background: ASP_COLORS[180] || "#f87171" }} />
          <span style={{ marginRight: 2 }}>☍</span> 冲 180°
        </span>
        <span className="legend-item">
          <i className="legend-dot" style={{ background: ASP_COLORS[0] || "var(--gold-primary)" }} />
          <span style={{ marginRight: 2 }}>☌</span> 合 0°
        </span>
      </div>
    </div>
  );
}
