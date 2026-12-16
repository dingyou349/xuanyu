import React, { useMemo } from "react";
import { HOUSE_ZH_NAMES, ZODIAC_SIGNS } from "./astroConstants";
import { ZodiacSvgGlyph } from "./ZodiacGlyph";
import { hasPlanetGlyph, PlanetSvgIcon } from "../../components/shared/PlanetIcon";
import { MotionSvgIcon } from "../../components/shared/AspectIcon";
import { ASTRO_WHEEL_GLYPH_FONT, ASTRO_WHEEL_TEXT_FONT } from "./astroWheelPresentation";
import { CX, CY, toCoord, type AspectLineItem } from "./astroWheelMath";
import type { AstroHouseLike } from "./astroTypes";

type WheelPoint = {
  id: string; lon: number; zh: string; glyph: string; glyphIsLabel: boolean;
  signZh: string; signColor: string; deg: number; min: number;
  house: number | null; isRetrograde: boolean;
};

type Props = {
  background: string; surface: string; line: string; subtleLine: string;
  text: string; houseText: string; retroColor: string;
  /** Asc-Desc horizon and MC-IC meridian emphasis colors (theme tokens). */
  horizonColor?: string; meridianColor?: string;
  ascLon: number; houses: AstroHouseLike[]; points: WheelPoint[]; aspects: AspectLineItem[];
  showHouses: boolean; showPlanets: boolean; showAspects: boolean; showAngles: boolean;
  axes: Array<{ id: string; lon: number }>;
  selectedId?: string | null;
  highlightedAspectPair?: [string, string] | null;
  astrolabeStyle?: boolean;
  onSelectObject?: (point: WheelPoint, trigger: SVGElement) => unknown;
  ariaLabel?: string;
  colorWithSign?: boolean;
  /** Runtime-theme wheels (no explicit theme prop) use fully saturated element colors on the dark disc. */
  darkWheel?: boolean;
};

/**
 * Phone wheel geometry (viewBox 800). Proportions follow the consumer reference
 * wheel: a narrow zodiac band with degree ticks, decluttered colored glyphs on a
 * single inner ring, hairline aspect chords and emphasized angular axes.
 */
const R_OUTER = 397;          // Outermost circle
const R_BAND_IN = 330;        // Zodiac band inner edge
const R_SIGN = 363;           // Zodiac glyph center radius
const R_TICK_MAJOR = 376;     // 5° tick inner end
const R_TICK_MINOR = 383;     // 3° tick inner end
const R_GLYPH_RING = 272;     // Single declutter ring for planet glyphs (reference uses one ring)
const R_ASPECT = 248;         // Aspect chord endpoint ring (true-longitude dots)
const R_CENTER = 62;          // Small open center disc ring
const RADII = [R_GLYPH_RING, R_GLYPH_RING] as const;
const AXIS_NAMES: Record<string, string> = { Asc: "上升", Desc: "下降", MC: "天顶", IC: "天底" };

const angle = (lon: number) => ((lon % 360) + 360) % 360;
const distance = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

/** Keep close points in two rings; displaced labels still lead to their real longitude. */
function placePoints(points: WheelPoint[]) {
  const lanes: WheelPoint[][] = [[], []];
  for (const point of points.toSorted((a, b) => angle(a.lon) - angle(b.lon))) {
    const clearances = lanes.map((lane) => lane.length ? Math.min(...lane.map((item) => distance(angle(item.lon), angle(point.lon)))) : 360);
    const lane = 0; // Single ring: the gap pass below resolves crowding angularly.
    lanes[lane].push(point);
  }
  return lanes.flatMap((lane, laneIndex) => {
    if (!lane.length) return [];
    const radius = RADII[laneIndex];
    const ordered = lane.toSorted((a, b) => angle(a.lon) - angle(b.lon));
    let gapIndex = 0;
    let largestGap = -1;
    for (let i = 0; i < ordered.length; i++) {
      const gap = (angle(ordered[(i + 1) % ordered.length].lon) - angle(ordered[i].lon) + 360) % 360;
      if (gap > largestGap) { largestGap = gap; gapIndex = (i + 1) % ordered.length; }
    }
    const rotated = [...ordered.slice(gapIndex), ...ordered.slice(0, gapIndex)];
    const positions = rotated.map((point, i) => {
      let value = angle(point.lon);
      if (i && value < angle(rotated[0].lon)) value += 360;
      return value;
    });
    if (positions.length > 1) {
      const minGap = Math.min(2 * Math.asin(34 / (2 * radius)) * 180 / Math.PI, 358 / positions.length);
      for (let pass = 0; pass < 500; pass++) {
        let maxDeficit = 0;
        for (let i = 0; i < positions.length; i++) {
          const next = (i + 1) % positions.length;
          const right = positions[next] + (next === 0 ? 360 : 0);
          const deficit = minGap - (right - positions[i]);
          if (deficit > 0) {
            positions[i] -= deficit / 2;
            positions[next] += deficit / 2;
            maxDeficit = Math.max(maxDeficit, deficit);
          }
        }
        if (maxDeficit < 0.001) break;
      }
    }
    return rotated.map((point, i) => ({ point, radius, displayLon: angle(positions[i]) }));
  });
}

const semanticColor = (color: string, purity = 82) => purity >= 100 ? color : `color-mix(in srgb, ${color} ${purity}%, var(--xy-text) ${100 - purity}%)`;
const tintColor = (color: string, amount: number) => `color-mix(in srgb, ${color} ${amount}%, transparent)`;

/** Phone-first presentation of the same real chart data used by the detailed wheel. */
export function MobileAstroWheelSvg({ background, surface, line, subtleLine, text, houseText, retroColor,
  horizonColor = line, meridianColor = line,
  ascLon, houses, points, aspects, showHouses, showPlanets, showAspects, showAngles, axes, selectedId,
  highlightedAspectPair = null, astrolabeStyle = true,
  onSelectObject, colorWithSign = true,
  darkWheel = false,
  ariaLabel = "本命星盘，点击星曜查看位置" }: Props) {
  const elementColor = (color: string) => astrolabeStyle ? semanticColor(color, darkWheel ? 96 : 88) : text;
  const tintAmount = astrolabeStyle ? (darkWheel ? 14 : 10) : 0;
  const pairSet = useMemo(() => (highlightedAspectPair ? new Set(highlightedAspectPair) : null), [highlightedAspectPair]);
  const axisPoints = useMemo<WheelPoint[]>(() => (showAngles ? axes : []).map((axis) => {
    const totalMinutes = Math.round(angle(axis.lon) * 60) % (360 * 60);
    const sign = ZODIAC_SIGNS[Math.floor(totalMinutes / (30 * 60))];
    const withinSign = totalMinutes % (30 * 60);
    const name = AXIS_NAMES[axis.id] || axis.id;
    return {
      id: axis.id, lon: axis.lon, zh: name,
      glyph: axis.id === "Desc" ? "DSC" : axis.id.toUpperCase(),
      glyphIsLabel: true,
      signZh: `${sign.zh}座`, signColor: sign.color,
      deg: Math.floor(withinSign / 60), min: withinSign % 60,
      house: null, isRetrograde: false,
    };
  }), [axes, showAngles]);
  const positions = useMemo(() => placePoints([...points, ...axisPoints]), [points, axisPoints]);
  const coord = (lon: number, radius: number) => toCoord(lon, radius, ascLon);
  const axisColor = (id: string) => (id === "Asc" || id === "Desc" ? horizonColor : meridianColor);
  const isAngularCusp = (house: AstroHouseLike, index: number) => {
    const num = Number(String(house?.id ?? "").replace(/[^0-9]/g, "")) || index + 1;
    return num === 1 || num === 4 || num === 7 || num === 10;
  };
  const ticks = useMemo(() => ZODIAC_SIGNS.flatMap((sign, signIndex) => {
    const list: Array<{ lon: number; major: boolean }> = [];
    for (let step = 1; step < 10; step++) {
      const deg = step * 3;
      if (deg === 30) continue;
      list.push({ lon: signIndex * 30 + deg, major: deg % 5 === 0 });
    }
    return list;
  }), []);
  const describe = (point: WheelPoint) => {
    const house = point.house == null ? (AXIS_NAMES[point.id] ? "" : "，宫位未提供") : `，${HOUSE_ZH_NAMES[point.house] || `第${point.house}宫`}`;
    return `${point.zh}，${point.signZh} ${point.deg}°${String(point.min).padStart(2, "0")}′${house}${point.isRetrograde ? "，逆行" : ""}`;
  };
  return <svg data-mobile-wheel viewBox="0 0 800 800" className="pc-astro-svg astro-mobile-readable-wheel"
    role="group" aria-label={ariaLabel} style={{ width: "100%", height: "100%", aspectRatio: "1 / 1", background, borderRadius: "50%" }}>
    {/* Concentric ring structure */}
    <circle cx={CX} cy={CY} r={R_OUTER} fill="none" stroke={line} strokeWidth="2.4" />
    <circle cx={CX} cy={CY} r={R_BAND_IN} fill="none" stroke={line} strokeWidth="1.7" />
    <circle cx={CX} cy={CY} r={R_CENTER} fill={surface} fillOpacity="0.4" stroke={subtleLine} strokeWidth="1" />

    {/* Zodiac band: faint sign panels, dividers, degree ticks, colored glyphs */}
    {ZODIAC_SIGNS.map((sign, index) => {
      const boundaryOuter = coord(index * 30, R_OUTER);
      const boundaryInner = coord(index * 30, R_BAND_IN);
      const label = coord(index * 30 + 15, R_SIGN);
      const arcStart = coord(index * 30, R_OUTER);
      const arcEnd = coord((index + 1) * 30, R_OUTER);
      const arcInnerStart = coord((index + 1) * 30, R_BAND_IN);
      const arcInnerEnd = coord(index * 30, R_BAND_IN);
      return <g key={sign.id} data-mobile-sign={sign.id}>
        <path d={`M ${arcStart.x} ${arcStart.y}
          A ${R_OUTER} ${R_OUTER} 0 0 1 ${arcEnd.x} ${arcEnd.y}
          L ${arcInnerStart.x} ${arcInnerStart.y}
          A ${R_BAND_IN} ${R_BAND_IN} 0 0 0 ${arcInnerEnd.x} ${arcInnerEnd.y} Z`}
          fill={tintColor(sign.color, tintAmount)} stroke="none" pointerEvents="none" />
        <line x1={boundaryOuter.x} y1={boundaryOuter.y} x2={boundaryInner.x} y2={boundaryInner.y} stroke={line} strokeWidth="1.6" />
        <ZodiacSvgGlyph x={label.x} y={label.y} textAnchor="middle" dominantBaseline="central"
          fontSize="40" fill={elementColor(sign.color)} sign={sign} />
        <title>{`${sign.zh}座`}</title>
      </g>;
    })}
    {ticks.map((tick) => {
      const outer = coord(tick.lon, R_OUTER - 2);
      const inner = coord(tick.lon, tick.major ? R_TICK_MAJOR : R_TICK_MINOR);
      return <line key={tick.lon} x1={outer.x} y1={outer.y} x2={inner.x} y2={inner.y}
        stroke={text} strokeOpacity={tick.major ? 0.5 : 0.3} strokeWidth={tick.major ? 1.3 : 0.9} pointerEvents="none" />;
    })}

    {/* Continuous angular axes: Asc-Desc horizon and MC-IC meridian cross the whole disc */}
    {showAngles && axes.filter((axis) => axis.id === "Asc" || axis.id === "MC").map((axis) => {
      const a = coord(axis.lon, R_BAND_IN);
      const b = coord(axis.lon + 180, R_BAND_IN);
      return <line key={`axis-${axis.id}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y}
        stroke={axisColor(axis.id)} strokeWidth="2.8" opacity="0.88" pointerEvents="none" />;
    })}

    {/* House cusps: hairlines across the inner disc, angular axes emphasized */}
    {showHouses && houses.map((house, i) => {
      const next = houses[(i + 1) % houses.length];
      const angular = isAngularCusp(house, i) && !showAngles;
      const start = coord(house.lon, R_CENTER);
      const end = coord(house.lon, R_BAND_IN);
      const middle = coord(house.lon + ((next.lon - house.lon + 360) % 360) / 2, 303);
      const totalMinutes = Math.round(angle(house.lon) * 60) % (360 * 60);
      const cuspSign = ZODIAC_SIGNS[Math.floor(totalMinutes / (30 * 60))];
      const num = Number(String(house?.id ?? "").replace(/[^0-9]/g, "")) || i + 1;
      return <g key={house.id || i} data-mobile-house={house.id || i + 1}>
        <line x1={start.x} y1={start.y} x2={end.x} y2={end.y}
          stroke={angular ? (num === 1 || num === 7 ? horizonColor : meridianColor) : subtleLine}
          strokeWidth={angular ? 2.6 : 1.5} opacity={angular ? 0.92 : 1} />
        <text x={middle.x} y={middle.y} textAnchor="middle" dominantBaseline="central" fontFamily={ASTRO_WHEEL_TEXT_FONT}
          fontSize="20" fontWeight="600" fill={angular ? axisColor(num === 1 || num === 7 ? "Asc" : "MC") : elementColor(cuspSign.color)}
          opacity={angular ? 1 : 0.85}>{num}</text>
      </g>;
    })}

    {/* Aspect chords: orb-weighted solid/dashed lines with bidirectional focus */}
    {showAspects && aspects.map((aspect, i) => {
      const from = coord(aspect.p1.lon, R_ASPECT), to = coord(aspect.p2.lon, R_ASPECT);
      const isPair = Boolean(
        pairSet &&
        ((aspect.p1.id === highlightedAspectPair![0] && aspect.p2.id === highlightedAspectPair![1]) ||
          (aspect.p1.id === highlightedAspectPair![1] && aspect.p2.id === highlightedAspectPair![0])),
      );
      const emphasized = pairSet
        ? isPair
        : !selectedId || selectedId === aspect.p1.id || selectedId === aspect.p2.id;
      const orbVal = typeof aspect.orb === "number" ? Math.abs(aspect.orb) : null;
      const isExact = orbVal !== null && orbVal <= 1.5;
      const width = isPair ? 3.4 : (selectedId && emphasized) ? 2.8 : isExact ? 2.5 : 1.7;
      return <g key={`${aspect.p1.id}:${aspect.p2.id}:${aspect.aspDeg}:${i}`} data-mobile-aspect={`${aspect.p1.id}:${aspect.p2.id}:${aspect.aspDeg}`} opacity={emphasized ? 0.96 : 0.12}>
        <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke={`var(--xy-natal-aspect-${aspect.aspDeg}, ${aspect.color})`}
          strokeWidth={width} strokeLinecap="round" />
      </g>;
    })}

    {/* Planets and angular axes on the declutter ring */}
    {showPlanets && positions.map(({ point, radius, displayLon }) => {
      const isAxis = axisPoints.some((axis) => axis.id === point.id);
      const actual = coord(point.lon, R_ASPECT), label = coord(displayLon, radius);
      const selected = pairSet ? pairSet.has(point.id) : selectedId === point.id;
      const pointColor = isAxis ? axisColor(point.id) : colorWithSign ? elementColor(point.signColor) : text;
      const description = describe(point);
      return <g key={point.id}>
        <line pointerEvents="none" x1={actual.x} y1={actual.y} x2={label.x} y2={label.y}
          stroke={subtleLine} strokeWidth="1.2" opacity="0.8" />
        <circle pointerEvents="none" cx={actual.x} cy={actual.y} r="3" fill={pointColor} opacity="0.9" />
        <g data-mobile-point={point.id} data-mobile-axis={isAxis ? point.id : undefined} data-longitude={point.lon} role={onSelectObject ? "button" : undefined}
          tabIndex={onSelectObject ? 0 : undefined} aria-label={description} aria-pressed={onSelectObject ? selected : undefined}
          onClick={(event) => onSelectObject?.(point, event.currentTarget)}
          onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onSelectObject?.(point, event.currentTarget); } }}
          className={isAxis ? "astro-mobile-wheel-axis" : "astro-mobile-wheel-point"}>
          <title>{description}</title>
          {selected && <circle cx={label.x} cy={label.y} r="20" fill="none" stroke={pointColor} strokeWidth="2.4" opacity="0.9" />}
          <circle cx={label.x} cy={label.y} r="36" fill="transparent" />
          {isAxis && <rect x={label.x - 19} y={label.y - 12.5} width="38" height="25" rx="6"
            fill={surface} fillOpacity="0.94" stroke={pointColor} strokeWidth={selected ? 2.4 : 1.6} />}
          {!point.glyphIsLabel && hasPlanetGlyph(point.id) ? (
            <PlanetSvgIcon
              planet={point.id}
              data-natal-glyph={point.id}
              x={label.x}
              y={label.y}
              size={30}
              color={pointColor}
              pointerEvents="none"
            />
          ) : (
            <text data-natal-glyph={point.id} x={label.x} y={label.y} textAnchor="middle" dominantBaseline="central"
              fontFamily={point.glyphIsLabel ? ASTRO_WHEEL_TEXT_FONT : ASTRO_WHEEL_GLYPH_FONT}
              fontSize={point.glyphIsLabel ? 19 : 32} fontWeight={point.glyphIsLabel ? 700 : 400}
              letterSpacing={point.glyphIsLabel ? 0.5 : undefined}
              fill={pointColor}>{point.glyph}</text>
          )}
          {point.isRetrograde && (
            <MotionSvgIcon
              motion="retrograde"
              x={label.x + 15}
              y={label.y - 12}
              size={12}
              color={retroColor}
              opacity={0.85}
              pointerEvents="none"
            />
          )}
        </g>
      </g>;
    })}
    {!showPlanets && <text x={CX} y={CY} textAnchor="middle" fill={text} fontFamily={ASTRO_WHEEL_TEXT_FONT} fontSize="26">星曜已隐藏</text>}
  </svg>;
}
