import React from "react";
import * as AstroText from "../astroClassical/astroText.js";
import { ZODIAC_SIGNS as WHEEL_SIGNS } from "../astro/astroConstants";
import { ZodiacGlyph } from "../astro/ZodiacGlyph";
import { ZodiacSvgIcon } from "../../components/shared/ZodiacIcon";
import { hasPlanetGlyph, PlanetSvgIcon } from "../../components/shared/PlanetIcon";
import { astroWheelPalette, ASTRO_WHEEL_TEXT_FONT } from "../astro/astroWheelPresentation";
import { useAstroWheelAppearance } from "../astro/useAstroWheelAppearance";
import type { AstroElementKey } from "../astro/astroWheelPalettes";
import { ZODIAC_SIGNS, formatZodiac, spreadAngles, type SixHouseFrame, type SixHousePoint } from "../../platform/auxiliary/sixHouses";

export function SixHouseLongitude({ lon }: { lon: number }) {
  const { palette, isAstrolabe } = useAstroWheelAppearance();
  const formatted = formatZodiac(lon);
  const index = ZODIAC_SIGNS.findIndex(sign => formatted.startsWith(sign.glyph));
  if (index < 0) return <>{formatted}</>;
  const sign = ZODIAC_SIGNS[index];
  const coordinates = formatted.slice(sign.glyph.length);
  const signColor = isAstrolabe
    ? palette.elements[WHEEL_SIGNS[index].element as AstroElementKey]
    : WHEEL_SIGNS[index].color;
  return <span aria-label={`${sign.zh}座${coordinates}`}>
    <ZodiacGlyph sign={sign.name} className="aux-six-house-glyph" style={{ color: signColor }} />{coordinates}
  </span>;
}

/** 环面极坐标：0° 正上、度数向左增（原版 UranianFrameWheel / UranianDial 同口径）。 */
function polarPoint(cx: number, cy: number, radius: number, deg: number): [number, number] {
  const rad = (deg * Math.PI) / 180;
  return [cx - radius * Math.sin(rad), cy - radius * Math.cos(rad)];
}

/** 环形扇区 path（星座带用）。度数增大为逆时针，故外弧 sweep=0、内弧 sweep=1。 */
function ringSectorPath(
  cx: number,
  cy: number,
  innerRadius: number,
  outerRadius: number,
  startDeg: number,
  endDeg: number,
): string {
  const [ox0, oy0] = polarPoint(cx, cy, outerRadius, startDeg);
  const [ox1, oy1] = polarPoint(cx, cy, outerRadius, endDeg);
  const [ix1, iy1] = polarPoint(cx, cy, innerRadius, endDeg);
  const [ix0, iy0] = polarPoint(cx, cy, innerRadius, startDeg);
  const large = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
  return [
    `M ${ox0} ${oy0}`,
    `A ${outerRadius} ${outerRadius} 0 ${large} 0 ${ox1} ${oy1}`,
    `L ${ix1} ${iy1}`,
    `A ${innerRadius} ${innerRadius} 0 ${large} 1 ${ix0} ${iy0}`,
    "Z",
  ].join(" ");
}

export function sixHousePointLabel(point: SixHousePoint): string {
  return AstroText.AstroMsg[point.id === "AriesPoint" ? "Aries" : point.id] || point.id;
}

export function sixHousePointName(id: string): string {
  return AstroText.AstroMsgCN[id] || id;
}

/**
 * 六宫框单框轮盘 —— 原版 UranianFrameWheel 的 JSX 移植：
 * 真实黄经星座带 + 真实宫头径向线 + 宫号 + 各点按真实黄经落位（字形避让）。
 * 纯展示：cusps / points 由 computeSixHouseFrames 传入，不在此处生成任何近似值。
 */
export function SixHouseWheel({
  frame,
  points,
  size = 340,
  showLabel = true,
}: {
  frame: SixHouseFrame;
  points: SixHousePoint[];
  size?: number;
  showLabel?: boolean;
}) {
  const cx = size / 2;
  const cy = size / 2;
  const outer = size / 2 - 4;
  const signInner = outer - Math.max(16, size * 0.07);
  const houseOuter = signInner;
  const hole = Math.max(28, signInner * 0.34);
  const numberRadius = (houseOuter + hole) / 2;
  const pointRadius = houseOuter - Math.max(12, size * 0.05);
  const baseFont = Math.max(9, Math.min(15, size * 0.04));
  const minGap = Math.min(
    16,
    ((baseFont * 1.2) / Math.max(30, pointRadius)) * (180 / Math.PI),
  );
  const placed = spreadAngles(points, minGap);
  const { visualStyle, palette: astrolabePalette, isAstrolabe, isCelestialDark } = useAstroWheelAppearance();
  const basePalette = astroWheelPalette();
  const palette = isAstrolabe
    ? {
        ...basePalette,
        wheelBg: astrolabePalette.discCenter,
        centerDisc: astrolabePalette.innerSkyCenter,
        ringStroke: astrolabePalette.ringStroke,
        ringStrokeSubtle: astrolabePalette.ringSubtle,
        degText: astrolabePalette.textPrimary,
        houseNum: astrolabePalette.houseNum,
      }
    : basePalette;
  const stroke = palette.ringStroke;

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={`${frame.label}六宫框轮盘`}
      data-wheel-visual={visualStyle}
      data-astrolabe-palette={astrolabePalette.id}
      style={{
        width: "100%",
        maxWidth: size,
        height: "auto",
        background: palette.wheelBg,
        borderRadius: "50%",
        color: isAstrolabe ? astrolabePalette.textPrimary : "var(--xy-chart-stroke, var(--xy-text))",
        display: "block",
      }}
    >
      <circle cx={cx} cy={cy} r={outer} fill={isAstrolabe ? astrolabePalette.discCenter : "none"} stroke={isAstrolabe ? astrolabePalette.outerRim : stroke} strokeWidth={1.1} opacity={0.88} />
      <circle cx={cx} cy={cy} r={signInner} fill="none" stroke={stroke} strokeWidth={0.9} opacity={0.55} />

      {/* 真实黄道星座带（每 30° 一格） */}
      {ZODIAC_SIGNS.map((sign, index) => {
        const start = index * 30;
        const end = start + 30;
        const [gx, gy] = polarPoint(cx, cy, (outer + signInner) / 2, start + 15);
        const signColor = isAstrolabe
          ? astrolabePalette.elements[WHEEL_SIGNS[index].element as AstroElementKey]
          : WHEEL_SIGNS[index].color;
        return (
          <g key={sign.name}>
            <path
              d={ringSectorPath(cx, cy, signInner, outer, start, end)}
              fill={signColor}
              fillOpacity={isCelestialDark ? 0.14 : 0.08}
              stroke={stroke}
              strokeWidth={0.5}
              opacity={0.62}
            />
            <ZodiacSvgIcon
              sign={WHEEL_SIGNS[index].id}
              data-wheel-sign={WHEEL_SIGNS[index].id}
              x={gx}
              y={gy}
              size={Math.max(10, size * 0.036)}
              color={signColor}
              pointerEvents="none"
            />
          </g>
        );
      })}

      {/* 真实宫头径向线 + 宫号（子午局不等距同样照画） */}
      <circle cx={cx} cy={cy} r={hole} fill={isAstrolabe ? astrolabePalette.innerSkyCenter : "none"} stroke={stroke} strokeWidth={0.7} opacity={0.55} />
      {frame.cusps.map((cusp, index) => {
        const c = ((cusp % 360) + 360) % 360;
        const isAngle = index % 3 === 0;
        const [x1, y1] = polarPoint(cx, cy, hole, c);
        const [x2, y2] = polarPoint(cx, cy, houseOuter, c);
        const next = ((frame.cusps[(index + 1) % 12] % 360) + 360) % 360;
        const span = ((next - c) % 360 + 360) % 360;
        const [nx, ny] = polarPoint(cx, cy, numberRadius, c + span / 2);
        return (
          <g key={`cusp-${index}`}>
            <line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={isAngle ? palette.ringStroke : palette.ringStrokeSubtle}
              strokeWidth={isAngle ? 1.3 : 0.7}
              opacity={isAngle ? 0.7 : 0.4}
            />
            <text
              x={nx}
              y={ny}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={Math.max(8, size * 0.03)}
              fill={isAngle ? palette.degText : palette.houseNum}
              fontFamily={ASTRO_WHEEL_TEXT_FONT}
              opacity={0.45}
            >
              {index + 1}
            </text>
          </g>
        );
      })}

      {/* 各点按真实黄经落位；标签沿环避让，连线指回真位 */}
      {placed.map((item) => {
        const [px, py] = polarPoint(cx, cy, houseOuter - 1, item.displayLon);
        const [lx, ly] = polarPoint(cx, cy, pointRadius, item.glyphLon);
        const color = "currentColor";
        const glyphSize = baseFont * 0.98;
        return (
          <g key={`point-${item.id}`} data-wheel-point={item.id}>
            <line x1={px} y1={py} x2={lx} y2={ly} stroke={color} strokeWidth={0.6} opacity={0.35} />
            <circle cx={px} cy={py} r={1.6} fill={color} opacity={0.8} />
            {hasPlanetGlyph(item.id) ? (
              <PlanetSvgIcon planet={item.id} x={lx} y={ly} size={glyphSize} color={color} pointerEvents="none" />
            ) : (
              <text
                x={lx}
                y={ly}
                textAnchor="middle"
                dominantBaseline="central"
                fontFamily="ywastrochart"
                fontSize={baseFont}
                fill={color}
                fontWeight={400}
                style={{ pointerEvents: "none" }}
              >
                {sixHousePointLabel(item)}
              </text>
            )}
            <title>{`${sixHousePointName(item.id)} · ${formatZodiac(item.displayLon)}`}</title>
          </g>
        );
      })}

      {showLabel && <text
        x={cx}
        y={cy}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={Math.max(10, size * 0.04)}
        fill={palette.degText}
        fontFamily={ASTRO_WHEEL_TEXT_FONT}
        opacity={0.5}
      >
        {frame.label}
      </text>}
    </svg>
  );
}
