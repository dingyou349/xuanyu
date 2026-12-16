import { useState, type ReactNode } from "react";
import { ZodiacSvgIcon } from "../../components/shared/ZodiacIcon";
import { PlanetIcon, PlanetSvgIcon } from "../../components/shared/PlanetIcon";
import { astroSymbol } from "./AstroExtraCommon";
import { THEMA_MUNDI, SIGN_EN, SIGN_CN, PLANET_CN, parseSignDegree } from "./hellenisticData.js";
import { themaPositions, THEMA_MUNDI_BULLETS } from "./astroClassicalDerived.js";
import {ZODIAC_SIGNS} from "../astro/astroConstants";
import {astroWheelPalette, astroWheelPlanetGlyph, astroWheelSign, ASTRO_WHEEL_GLYPH_FONT, ASTRO_WHEEL_TEXT_FONT} from "../astro/astroWheelPresentation";
import { BORDER, ClassicalBlock, GOLD, MUTED } from "./classicalCommon";

interface ThemaPosition {
  planetEn: string;
  lon: number;
  signIndex: number;
  deg: number;
}

/**
 * 世界范式盘 Thema Mundi（components/astro/AstroThemaMundi.js 的面板移植）。
 * 纯静态范式盘（不参与任何计算）：上升 15°巨蟹，七政各居本垣 15°。
 * 范式位派生 themaPositions 与三条含义文案住 vendored astroClassicalDerived 单源（与 AI 快照同引）。
 */

// 静态范式盘 SVG：上升(15°巨蟹)置于左(9 点钟)，黄经递增逆时针。
function ThemaWheel({ size = 300 }: { size?: number }) {
  const palette = astroWheelPalette();
  const cx = size / 2;
  const cy = size / 2;
  const rOuter = size / 2 - 6;
  const rSignRing = rOuter - 22;
  const rPlanet = rSignRing - 30;
  const ascLon = (parseSignDegree(THEMA_MUNDI.ascendant) || { lon: 105 }).lon;
  const pt = (lon: number, r: number) => {
    const a = ((180 + (lon - ascLon)) * Math.PI) / 180;
    return { x: cx + r * Math.cos(a), y: cy - r * Math.sin(a) };
  };
  const sectors: ReactNode[] = [];
  for (let i = 0; i < 12; i++) {
    const startLon = i * 30;
    const a0 = pt(startLon, rOuter);
    const a1 = pt(startLon, rSignRing - 4);
    sectors.push(<line key={`div-${i}`} x1={a0.x} y1={a0.y} x2={a1.x} y2={a1.y} stroke={palette.ringStrokeSubtle} strokeWidth="1" />);
    const mid = pt(i * 30 + 15, (rOuter + rSignRing) / 2 + 2);
    sectors.push(
      <ZodiacSvgIcon
        key={`sg-${i}`}
        data-wheel-sign={ZODIAC_SIGNS[i].id}
        sign={ZODIAC_SIGNS[i].id}
        x={mid.x}
        y={mid.y}
        size={i === 3 ? 16 : 14.5}
        color={ZODIAC_SIGNS[i].color}
        aria-label={`${ZODIAC_SIGNS[i].zh}座`}
      />,
    );
  }
  const planets = (themaPositions() as ThemaPosition[]).map((p) => {
    const q = pt(p.lon, rPlanet);
    return (
      <PlanetSvgIcon
        key={p.planetEn}
        planet={p.planetEn}
        data-wheel-point={p.planetEn}
        x={q.x}
        y={q.y}
        size={16}
        color={astroWheelSign(p.lon).color}
        pointerEvents="none"
      />
    );
  });
  const asc = pt(ascLon, rOuter);
  return (
    <svg role="img" aria-label="世界范式盘" viewBox={`0 0 ${size} ${size}`} width="100%" style={{ maxWidth: size, display: "block", margin: "0 auto", background:palette.wheelBg, borderRadius:"50%" }}>
      <circle cx={cx} cy={cy} r={rOuter} fill="none" stroke={palette.ringStroke} strokeWidth="1.2" />
      <circle cx={cx} cy={cy} r={rSignRing} fill="none" stroke={palette.ringStroke} strokeWidth="1" />
      <circle cx={cx} cy={cy} r={rPlanet + 14} fill="none" stroke={palette.ringStrokeSubtle} strokeWidth="0.8" strokeDasharray="2 3" />
      {sectors}
      {planets}
      <line x1={asc.x} y1={asc.y} x2={cx} y2={cy} stroke={palette.ringStroke} strokeWidth="1.4" />
      <text x={asc.x - 4} y={asc.y - 6} fontSize="11" fontFamily={ASTRO_WHEEL_TEXT_FONT} textAnchor="end" fill={palette.degText}>ASC</text>
    </svg>
  );
}

export function AstroThemaMundiPanel() {
  const [open, setOpen] = useState(false);
  const positions = themaPositions();
  return (
    <ClassicalBlock
      title={<span>世界范式盘 <span style={{ opacity: 0.6, fontWeight: 400 }}>Thema Mundi</span></span>}
      onToggle={() => setOpen(!open)}
      extra={<span style={{ color: MUTED, fontSize: 12 }}>{open ? "收起 ▲" : "展开 ▼"}</span>}
    >
      {open ? (
        <div style={{ marginTop: 2 }}>
          <div style={{ color: MUTED, fontSize: 12, marginBottom: 4 }}>
            希腊化占星范式盘：上升 15°巨蟹，七政各居本垣中点 15°。非天文实算，示尊贵/相位/宫位语义之第一性原理。
          </div>
          <ThemaWheel size={300} />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(120px,1fr))", gap: 4, fontSize: 12, margin: "6px 0" }}>
            {(positions as ThemaPosition[]).map((p) => (
              <div key={p.planetEn} style={{ border: `1px solid ${BORDER}`, borderRadius: 5, padding: "2px 6px" }}>
                <span style={{ marginRight: 4 }}><PlanetIcon planet={p.planetEn} size={14} fallback={astroSymbol(p.planetEn)} /></span>
                {PLANET_CN[p.planetEn] || p.planetEn}：{SIGN_CN[p.signIndex]} {p.deg}°
              </div>
            ))}
          </div>
          <ul style={{ margin: "4px 0 0", paddingLeft: 18, fontSize: 12, lineHeight: 1.7 }}>
            {THEMA_MUNDI_BULLETS.map((b: string, i: number) => (<li key={i}>{b}</li>))}
          </ul>
        </div>
      ) : null}
    </ClassicalBlock>
  );
}
