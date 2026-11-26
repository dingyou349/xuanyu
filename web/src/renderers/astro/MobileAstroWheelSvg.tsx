import React, { useMemo } from "react";
import { HOUSE_ZH_NAMES, ZODIAC_SIGNS } from "./astroConstants";
import { ZodiacSvgGlyph } from "./ZodiacGlyph";
import { ASTRO_WHEEL_GLYPH_FONT, ASTRO_WHEEL_TEXT_FONT } from "./astroWheelPresentation";
import { CX, CY, toCoord, type AspectLineItem } from "./astroWheelMath";

type WheelPoint = {
  id: string; lon: number; zh: string; glyph: string; glyphIsLabel: boolean;
  signZh: string; signColor: string; deg: number; min: number;
  house: number | null; isRetrograde: boolean;
};

type Props = {
  background: string; surface: string; line: string; subtleLine: string;
  text: string; houseText: string; retroColor: string;
  ascLon: number; houses: any[]; points: WheelPoint[]; aspects: AspectLineItem[];
  showHouses: boolean; showPlanets: boolean; showAspects: boolean; showAngles: boolean;
  axes: Array<{ id: string; lon: number }>;
  selectedId?: string | null; onSelectObject?: (point: WheelPoint, trigger: SVGElement) => void;
  ariaLabel?: string;
  colorWithSign?: boolean;
};

const RADII = [292, 238] as const;
const ASPECT_RADIUS = 170;
const angle = (lon: number) => ((lon % 360) + 360) % 360;
const distance = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

/** Keep close points in two rings; displaced labels still lead to their real longitude. */
function placePoints(points: WheelPoint[]) {
  const lanes: WheelPoint[][] = [[], []];
  for (const point of [...points].sort((a, b) => angle(a.lon) - angle(b.lon))) {
    const clearances = lanes.map((lane) => lane.length ? Math.min(...lane.map((item) => distance(angle(item.lon), angle(point.lon)))) : 360);
    const lane = clearances[0] >= 11 || clearances[0] >= clearances[1] ? 0 : 1;
    lanes[lane].push(point);
  }
  return lanes.flatMap((lane, laneIndex) => {
    if (!lane.length) return [];
    const radius = RADII[laneIndex];
    const ordered = [...lane].sort((a, b) => angle(a.lon) - angle(b.lon));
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
      const minGap = Math.min(2 * Math.asin(52 / (2 * radius)) * 180 / Math.PI, 358 / positions.length);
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

const semanticColor = (color: string) => `color-mix(in srgb, ${color} 50%, var(--xy-text) 50%)`;
const AXIS_NAMES: Record<string, string> = { Asc: "上升", Desc: "下降", MC: "天顶", IC: "天底" };

/** Phone-first presentation of the same real chart data used by the detailed wheel. */
export function MobileAstroWheelSvg({ background, surface, line, subtleLine, text, houseText, retroColor,
  ascLon, houses, points, aspects, showHouses, showPlanets, showAspects, showAngles, axes, selectedId, onSelectObject, colorWithSign = true,
  ariaLabel = "本命星盘，点击星曜查看位置" }: Props) {
  const positions = useMemo(() => placePoints(points), [points]);
  const coord = (lon: number, radius: number) => toCoord(lon, radius, ascLon);
  return <svg data-mobile-wheel viewBox="0 0 800 800" className="pc-astro-svg astro-mobile-readable-wheel"
    role="group" aria-label={ariaLabel} style={{ width: "100%", height: "100%", aspectRatio: "1 / 1", background, borderRadius: "50%" }}>
    <circle cx={CX} cy={CY} r="380" fill="none" stroke={line} strokeWidth="2" />
    <circle cx={CX} cy={CY} r="330" fill="none" stroke={line} strokeWidth="1.4" />
    <circle cx={CX} cy={CY} r="200" fill="none" stroke={subtleLine} strokeWidth="1.4" />
    <circle cx={CX} cy={CY} r={ASPECT_RADIUS} fill={surface} fillOpacity="0.5" stroke={subtleLine} strokeWidth="1.2" />

    {ZODIAC_SIGNS.map((sign, index) => {
      const boundaryOuter = coord(index * 30, 380);
      const boundaryInner = coord(index * 30, 330);
      const label = coord(index * 30 + 15, 355);
      return <g key={sign.id} data-mobile-sign={sign.id}>
        <line x1={boundaryOuter.x} y1={boundaryOuter.y} x2={boundaryInner.x} y2={boundaryInner.y} stroke={subtleLine} strokeWidth="1.5" />
        <ZodiacSvgGlyph x={label.x} y={label.y} textAnchor="middle" dominantBaseline="central"
          fontSize="46" fill={semanticColor(sign.color)} sign={sign} />
      </g>;
    })}

    {showHouses && houses.map((house, i) => {
      const next = houses[(i + 1) % houses.length];
      const start = coord(house.lon, ASPECT_RADIUS), end = coord(house.lon, 330);
      const middle = coord(house.lon + ((next.lon - house.lon + 360) % 360) / 2, 185);
      return <g key={house.id || i} data-mobile-house={house.id || i + 1}>
        <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} stroke={i % 3 === 0 ? line : subtleLine} strokeWidth={i % 3 === 0 ? 1.8 : 1.2} />
        <text x={middle.x} y={middle.y} textAnchor="middle" dominantBaseline="central" fontFamily={ASTRO_WHEEL_TEXT_FONT}
          fontSize="32" fontWeight="600" fill={houseText}>{i + 1}</text>
      </g>;
    })}

    {showAspects && aspects.map((aspect, i) => {
      const from = coord(aspect.p1.lon, ASPECT_RADIUS), to = coord(aspect.p2.lon, ASPECT_RADIUS);
      const emphasized = !selectedId || selectedId === aspect.p1.id || selectedId === aspect.p2.id;
      return <g key={`${aspect.p1.id}:${aspect.p2.id}:${aspect.aspDeg}:${i}`} data-mobile-aspect={`${aspect.p1.id}:${aspect.p2.id}:${aspect.aspDeg}`} opacity={emphasized ? 0.75 : 0.13}>
        <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke={`var(--xy-natal-aspect-${aspect.aspDeg}, ${semanticColor(aspect.color)})`}
          strokeDasharray={[45, 90, 180].includes(aspect.aspDeg) ? "6 4" : undefined} strokeWidth="2" />
      </g>;
    })}

    {showAngles && axes.map((axis) => {
      const position = coord(axis.lon, 130);
      const totalMinutes = Math.round(angle(axis.lon) * 60) % (360 * 60);
      const sign = ZODIAC_SIGNS[Math.floor(totalMinutes / (30 * 60))];
      const withinSign = totalMinutes % (30 * 60);
      const name = AXIS_NAMES[axis.id] || axis.id;
      const glyph = axis.id === "Desc" ? "DSC" : axis.id.toUpperCase();
      const deg = Math.floor(withinSign / 60), min = withinSign % 60;
      const point: WheelPoint = { id: axis.id, lon: axis.lon, zh: name, glyph, glyphIsLabel: true,
        signZh: `${sign.zh}座`, signColor: sign.color, deg, min, house: null, isRetrograde: false };
      const description = `${name}，${sign.zh}座 ${deg}°${String(min).padStart(2, "0")}′`;
      return <g key={axis.id} data-mobile-axis={axis.id} data-longitude={axis.lon} className="astro-mobile-wheel-axis"
        role={onSelectObject ? "button" : undefined} tabIndex={onSelectObject ? 0 : undefined}
        aria-label={description} aria-pressed={onSelectObject ? selectedId === axis.id : undefined}
        onClick={(event) => onSelectObject?.(point, event.currentTarget)}
        onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onSelectObject?.(point, event.currentTarget); } }}>
        <title>{description}</title>
        <rect x={position.x - 32} y={position.y - 20} width="64" height="40" rx="4" fill={surface}
          stroke={selectedId === axis.id ? line : "none"} strokeWidth="2.5" />
        <text x={position.x} y={position.y} textAnchor="middle" dominantBaseline="central" fill={text}
          fontFamily={ASTRO_WHEEL_TEXT_FONT} fontSize="31" fontWeight="700">{glyph}</text>
      </g>;
    })}

    {showPlanets && positions.map(({ point, radius, displayLon }) => {
      const actual = coord(point.lon, 329), label = coord(displayLon, radius);
      const selected = selectedId === point.id;
      const pointColor = colorWithSign ? semanticColor(point.signColor) : text;
      const house = point.house == null ? "宫位未提供" : (HOUSE_ZH_NAMES[point.house] || `第${point.house}宫`);
      const totalMinutes = Math.round(angle(point.lon) * 60) % (360 * 60);
      const sign = ZODIAC_SIGNS[Math.floor(totalMinutes / (30 * 60))];
      const withinSign = totalMinutes % (30 * 60);
      const description = `${point.zh}，${sign.zh}座 ${Math.floor(withinSign / 60)}°${String(withinSign % 60).padStart(2, "0")}′，${house}${point.isRetrograde ? "，逆行" : ""}`;
      return <g key={point.id}>
        <line pointerEvents="none" x1={actual.x} y1={actual.y} x2={label.x} y2={label.y} stroke={pointColor} strokeWidth="1.25" opacity="0.65" />
        <circle pointerEvents="none" cx={actual.x} cy={actual.y} r="3.5" fill={pointColor} />
        <g data-mobile-point={point.id} data-longitude={point.lon} role={onSelectObject ? "button" : undefined}
          tabIndex={onSelectObject ? 0 : undefined} aria-label={description} aria-pressed={onSelectObject ? selected : undefined}
          onClick={(event) => onSelectObject?.(point, event.currentTarget)}
          onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onSelectObject?.(point, event.currentTarget); } }}
          className="astro-mobile-wheel-point">
          <title>{description}</title>
          <circle cx={label.x} cy={label.y} r="25" fill={surface} stroke={selected ? line : "none"} strokeWidth="2.5" />
          <text data-natal-glyph={point.id} x={label.x} y={label.y} textAnchor="middle" dominantBaseline="central"
            fontFamily={point.glyphIsLabel ? ASTRO_WHEEL_TEXT_FONT : ASTRO_WHEEL_GLYPH_FONT}
            fontSize={point.glyphIsLabel ? 40 : 46} textLength={point.glyphIsLabel && point.glyph.length > 3 ? 43 : undefined}
            lengthAdjust={point.glyphIsLabel && point.glyph.length > 3 ? "spacingAndGlyphs" : undefined}
            fill={pointColor}>{point.glyph}</text>
          {point.isRetrograde && <text x={label.x + 19} y={label.y + 22} textAnchor="middle" fontFamily={ASTRO_WHEEL_TEXT_FONT}
            fontSize="20" fontWeight="700" fill={retroColor}>℞</text>}
        </g>
      </g>;
    })}
    {!showPlanets && <text x={CX} y={CY} textAnchor="middle" fill={text} fontFamily={ASTRO_WHEEL_TEXT_FONT} fontSize="26">星曜已隐藏</text>}
  </svg>;
}
