import type { CSSProperties } from "react";
import { object } from "../../utils/resultValue";

import { getZodiacSign } from "../astro/astroConstants";
import { ZodiacSvgGlyph } from "../astro/ZodiacGlyph";
import { PlanetSvgIcon } from "../../components/shared/PlanetIcon";
import { useAstroWheelAppearance } from "../astro/useAstroWheelAppearance";
import type { AstroElementKey } from "../astro/astroWheelPalettes";
import { GeoMancyHouseDataTable, PLANETS, planetLabel, readGeoMancyHouseData, textValue as str } from "./GeomancyHouseData";

const polar = (radius: number, degrees: number) => {
  const radians = degrees * Math.PI / 180;
  return [300 + radius * Math.cos(radians), 300 - radius * Math.sin(radians)] as const;
};

/** Uses returned house assignments, never the separate static figure catalog. */
export function GeoMancyHouseWheel({ reading }: { reading: Record<string, unknown> }) {
  const { visualStyle, palette, isAstrolabe } = useAstroWheelAppearance();
  const data = readGeoMancyHouseData(reading);
  if (!data) return <p role="status">十二宫数据缺失或不完整，无法显示宫盘。</p>;
  const { houses, rtl, planets, points } = data;
  const center = (house: number) => rtl ? 180 - (house - 0.5) * 30 : 180 + (house - 0.5) * 30;
  const svgStyle: CSSProperties | undefined = isAstrolabe
    ? ({
        "--xy-gold": palette.horizonAxis,
        "--xy-border-strong": palette.ringSubtle,
        "--xy-text": palette.textPrimary,
        "--xy-text-secondary": palette.textMuted,
        "--xy-accent": palette.meridianAxis,
        borderRadius: "50%",
      } as CSSProperties)
    : undefined;

  return <div className="xy-geomancy-wheel" data-wheel-visual={visualStyle} data-astrolabe-palette={palette.id}>
    <svg viewBox="0 0 600 600" role="img" aria-label="地占十二宫盘" style={svgStyle}>
      <title>地占十二宫盘</title>
      {isAstrolabe && <circle cx="300" cy="300" r={288} fill={palette.discCenter} stroke="none" />}
      {isAstrolabe && <circle cx="300" cy="300" r={96} fill={palette.innerSkyCenter} stroke="none" />}
      {[288, 234, 96].map((radius) => <circle key={radius} cx="300" cy="300" r={radius} className="xy-geomancy-wheel-ring" />)}
      {Array.from({ length: 12 }, (_, index) => {
        const deg = 180 + index * 30;
        const [x1, y1] = polar(96, deg), [x2, y2] = polar(288, deg);
        return <line key={index} x1={x1} y1={y1} x2={x2} y2={y2} className="xy-geomancy-wheel-spoke" />;
      })}
      {houses.map((h) => {
        const n = Number(h.house), angle = center(n), fig = object(h.figure);
        const [sx, sy] = polar(261, angle), [nx, ny] = polar(214, angle), [fx, fy] = polar(120, angle);
        const roles = Array.isArray(h.roles) ? h.roles : [];
        const occupants = planets.get(n) || [], step = occupants.length > 1 ? Math.min(22, 26 / occupants.length) : 0;
        const start = angle - step * (occupants.length - 1) / 2;
        const sign = getZodiacSign(str(h.sign));
        const signColor = isAstrolabe && sign ? palette.elements[sign.element as AstroElementKey] : undefined;
        const name = str(fig.nameZh) || str(fig.nameEn) || "—";
        return <g key={n} data-house={n}>
          <title>{`第 ${n} 宫 · ${str(h.signZh) || str(h.sign) || "—"} · ${name}`}</title>
          {sign
            ? <ZodiacSvgGlyph sign={sign} x={sx} y={sy} size={30} className="xy-geomancy-wheel-sign" style={signColor ? { fill: signColor } : undefined} textAnchor="middle" dominantBaseline="central" />
            : <text x={sx} y={sy} className="xy-geomancy-wheel-sign" textAnchor="middle" dominantBaseline="central">—</text>}
          <text x={nx} y={ny} data-label="house-number" className="xy-geomancy-wheel-number" textAnchor="middle" dominantBaseline="central">{n}</text>
          {points(n).length > 0 && <text x={nx} y={ny + 17} className="xy-geomancy-wheel-points" textAnchor="middle">{points(n).map((p) => p[0]).join("")}</text>}
          <text x={fx} y={fy} className={`xy-geomancy-wheel-figure${roles.length ? " is-significator" : ""}`} textAnchor="middle" dominantBaseline="central">{name.slice(0, 2)}</text>
          {occupants.map((planet, index) => {
            const [x, y] = polar(156, start + index * step);
            return <PlanetSvgIcon key={planet} planet={planet} x={x} y={y} size={22} className="xy-geomancy-wheel-planet" title={planetLabel(planet)} />;
          })}
        </g>;
      })}
      <text x="300" y="291" className="xy-geomancy-wheel-center" textAnchor="middle">地占占星</text>
      <text x="300" y="315" className="xy-geomancy-wheel-number" textAnchor="middle">{str(reading.ascendantSignZh) || "—"}</text>
    </svg>
    <GeoMancyHouseDataTable data={data} label="地占十二宫盘数据" />
  </div>;
}
