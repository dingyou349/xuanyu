import type { CSSProperties } from "react";
import type { PlanetaryChart } from "../../platform/geomancy/planetary";
import { getZodiacSign } from "../astro/astroConstants";
import { ZodiacSvgGlyph } from "../astro/ZodiacGlyph";
import { PlanetSvgIcon } from "../../components/shared/PlanetIcon";
import { useAstroWheelAppearance } from "../astro/useAstroWheelAppearance";
import type { AstroElementKey } from "../astro/astroWheelPalettes";
import { PLANETS } from "./GeomancyHouseData";

const GLYPHS: Record<string, string> = { Lilith: "⚸", Uranus: "♅", Neptune: "♆", Pluto: "♇" };
const polar = (r: number, angle: number) => {
  const radians = angle * Math.PI / 180;
  return [300 + r * Math.cos(radians), 300 - r * Math.sin(radians)] as const;
};

export function GeoMancyPlanetaryWheel({ chart, rtl }: { chart: PlanetaryChart | null; rtl: boolean }) {
  const { visualStyle, palette, isAstrolabe } = useAstroWheelAppearance();
  if (!chart) return <p role="status">行星地占盘数据缺失或不完整，无法显示。</p>;
  const angle = (house: number) => rtl ? 180 - (house - .5) * 30 : 180 + (house - .5) * 30;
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
    <h3>行星地占盘</h3>
    <p className="xy-geomancy-projection-hint">上升 {chart.asc_sign_zh} · 首图 {chart.first_figure} 定上升；此盘与护盾落星各自独立。</p>
    <svg viewBox="0 0 600 600" role="img" aria-label="行星地占盘" style={svgStyle}>
      <title>行星地占盘</title>
      {isAstrolabe && <circle cx="300" cy="300" r={288} fill={palette.discCenter} stroke="none" />}
      {isAstrolabe && <circle cx="300" cy="300" r={96} fill={palette.innerSkyCenter} stroke="none" />}
      {[288, 234, 96].map((r) => <circle key={r} cx="300" cy="300" r={r} className="xy-geomancy-wheel-ring" />)}
      {Array.from({ length: 12 }, (_, i) => {
        const [x1, y1] = polar(96, 180 + i * 30), [x2, y2] = polar(288, 180 + i * 30);
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} className="xy-geomancy-wheel-spoke" />;
      })}
      {chart.houses.map((house) => {
        const sign = getZodiacSign(house.sign);
        const signColor = isAstrolabe && sign ? palette.elements[sign.element as AstroElementKey] : undefined;
        const a = angle(house.house), [sx, sy] = polar(261, a), [nx, ny] = polar(214, a);
        const occupants = chart.placements.filter((item) => item.house === house.house);
        const step = occupants.length > 1 ? Math.min(22, 26 / occupants.length) : 0;
        return <g key={house.house} data-house={house.house}>
          <title>{`第 ${house.house} 宫 · ${house.sign_zh} · ${occupants.map((p) => p.planet_zh).join("、") || "无星"}`}</title>
          {sign && <ZodiacSvgGlyph sign={sign} x={sx} y={sy} size={30} className="xy-geomancy-wheel-sign" style={signColor ? { fill: signColor } : undefined} textAnchor="middle" dominantBaseline="central" />}
          <text x={nx} y={ny} className="xy-geomancy-wheel-number" textAnchor="middle" dominantBaseline="central">{house.house}</text>
          {occupants.map((p, i) => {
            const [x, y] = polar(156, a - step * (occupants.length - 1) / 2 + i * step);
            return <PlanetSvgIcon key={p.planet} planet={p.planet} x={x} y={y} size={22} className="xy-geomancy-wheel-planet" title={p.planet_zh} />;
          })}
        </g>;
      })}
      <text x="300" y="291" className="xy-geomancy-wheel-center" textAnchor="middle">行星地占</text>
      <text x="300" y="315" className="xy-geomancy-wheel-number" textAnchor="middle">{chart.asc_sign_zh}</text>
    </svg>
    <div className="xy-geomancy-visually-hidden">
      <table aria-label="行星地占盘数据">
        <thead><tr><th>宫位</th><th>星座</th><th>行星</th></tr></thead>
        <tbody>{chart.houses.map((h) => <tr key={h.house}><th scope="row">第 {h.house} 宫</th><td>{h.sign_zh}</td>
          <td>{chart.placements.filter((p) => p.house === h.house).map((p) => p.planet_zh).join("、") || "—"}</td></tr>)}</tbody>
      </table>
    </div>
  </div>;
}
