import { useId, type CSSProperties } from "react";
import { BABYLON_NORMAL_STARS, BABYLON_PLANETS, BABYLON_SIGNS, exaltationOf } from "../../platform/babylon";
import { useAstroWheelAppearance } from "../astro/useAstroWheelAppearance";
import { PlanetSvgIcon } from "../../components/shared/PlanetIcon";
import type { BabylonHoroscopeRow, BabylonNormalStar, BabylonPlanetItem, BabylonSignItem } from "./babylonTypes";

/** 参考端的黄道坐标轮；不绘制宫位、相位或上升点。 */
export function BabylonReferenceWheel({ rows, solstice }: { rows: BabylonHoroscopeRow[]; solstice: string }) {
  const glowId = `babylon-core-${useId().replace(/:/g, "")}`;
  const { visualStyle, palette, isAstrolabe, isCelestialDark } = useAstroWheelAppearance();
  const C = 300, R_OUTER = 288, R_NS = 276, R_SIGN_OUT = 262, R_SIGN_IN = 210;
  const R_TICK_IN = 200, R_PLANET = 158, R_CORE = 96;
  const point = (lon: number, radius: number) => {
    const angle = (180 - lon) * Math.PI / 180;
    return [C + radius * Math.cos(angle), C - radius * Math.sin(angle)];
  };
  const rotation = (lon: number) => {
    let angle = ((lon - 90) % 360 + 360) % 360;
    if (angle > 90 && angle < 270) angle -= 180;
    return angle;
  };
  const arc = (inner: number, outer: number, from: number, to: number) => {
    const [x1, y1] = point(from, outer), [x2, y2] = point(to, outer);
    const [x3, y3] = point(to, inner), [x4, y4] = point(from, inner);
    return `M${x1},${y1} A${outer},${outer} 0 0 1 ${x2},${y2} L${x3},${y3} A${inner},${inner} 0 0 0 ${x4},${y4} Z`;
  };
  const placed = rows.toSorted((a, b) => a.lon - b.lon).map((row) => ({ ...row, dispLon: row.lon }));
  for (let pass = 0; pass < 3; pass += 1) {
    for (let i = 1; i < placed.length; i += 1) {
      if (placed[i].dispLon - placed[i - 1].dispLon < 8) placed[i].dispLon = placed[i - 1].dispLon + 8;
    }
    if (placed.length > 1) {
      const wrap = placed[0].dispLon + 360 - placed[placed.length - 1].dispLon;
      if (wrap < 8) placed[0].dispLon += 8 - wrap;
    }
  }
  const exalt: Record<number, BabylonPlanetItem> = {};
  (BABYLON_PLANETS as BabylonPlanetItem[]).forEach((planet) => {
    const item = exaltationOf(planet.key) as { sign: number } | null;
    if (item) exalt[item.sign] = planet;
  });
  const solsticeDeg = solstice === "B8" ? 8 : 10;
  const wheelStyle: CSSProperties = {
    width: "min(100%, 700px, calc(100dvh - 220px))",
    height: "auto",
    ...(isAstrolabe
      ? ({
          "--babylon-ink": palette.textPrimary,
          "--babylon-soft": palette.ringStroke,
          "--babylon-faint": palette.ringSubtle,
          "--babylon-soft-ink": palette.textMuted,
          "--babylon-gold": palette.horizonAxis,
          "--babylon-glow": `color-mix(in srgb, ${palette.horizonAxis} ${isCelestialDark ? "14%" : "8%"}, transparent)`,
          "--babylon-band": `color-mix(in srgb, ${palette.horizonAxis} ${isCelestialDark ? "10%" : "6%"}, transparent)`,
          "--babylon-band-alt": `color-mix(in srgb, ${palette.horizonAxis} ${isCelestialDark ? "4%" : "2.5%"}, transparent)`,
          "--babylon-band-exalt": `color-mix(in srgb, ${palette.horizonAxis} ${isCelestialDark ? "22%" : "14%"}, transparent)`,
          ...(isCelestialDark
            ? {
                background: palette.discEdge,
                borderRadius: "50%",
                "--babylon-planet-moon": palette.elements.water,
                "--babylon-planet-sun": palette.horizonAxis,
                "--babylon-planet-jupiter": palette.elements.earth,
                "--babylon-planet-venus": palette.elements.air,
                "--babylon-planet-mercury": palette.meridianAxis,
                "--babylon-planet-saturn": palette.textMuted,
                "--babylon-planet-mars": palette.elements.fire,
              }
            : {}),
        } as CSSProperties)
      : {}),
  };

  return <svg
    viewBox="0 0 600 600"
    style={wheelStyle}
    data-wheel-visual={visualStyle}
    data-astrolabe-palette={palette.id}
    role="img"
    aria-label="恒星黄道星盘（12 宫楔文名环 + 七曜 + 距星）"
  >
    <defs><radialGradient id={glowId} cx="50%" cy="50%" r="50%">
      <stop offset="0%" stopColor="var(--babylon-glow)" /><stop offset="78%" stopColor="transparent" />
    </radialGradient></defs>
    {isAstrolabe && <circle cx={C} cy={C} r={R_OUTER} fill={palette.discCenter} stroke="none" />}
    <circle cx={C} cy={C} r={R_OUTER} fill={`url(#${glowId})`} stroke="var(--babylon-soft)" strokeWidth="1.2" />
    <circle cx={C} cy={C} r={R_NS} fill="none" stroke="var(--babylon-faint)" strokeWidth="0.7" />
    <circle cx={C} cy={C} r={R_SIGN_OUT} fill="none" stroke="var(--babylon-soft)" strokeWidth="1" />
    <circle cx={C} cy={C} r={R_SIGN_IN} fill="none" stroke="var(--babylon-soft)" strokeWidth="1" />
    <circle cx={C} cy={C} r={R_TICK_IN} fill="none" stroke="var(--babylon-faint)" strokeWidth="0.6" />

    {(BABYLON_SIGNS as BabylonSignItem[]).map((sign, i) => {
      const from = i * 30, to = from + 30, mid = from + 15, rot = rotation(mid);
      const [nx, ny] = point(mid, (R_SIGN_OUT + R_SIGN_IN) / 2 + 8);
      const [cx, cy] = point(mid, (R_SIGN_OUT + R_SIGN_IN) / 2 - 10);
      const [ex, ey] = point(mid, R_SIGN_IN - 9);
      return <g key={sign.n}>
        <path d={arc(R_SIGN_IN, R_SIGN_OUT, from, to)} fill={exalt[sign.n] ? "var(--babylon-band-exalt)" : (i % 2 ? "var(--babylon-band)" : "var(--babylon-band-alt)")} stroke="var(--babylon-soft)" strokeWidth="0.5" />
        <line x1={point(from, R_TICK_IN)[0]} y1={point(from, R_TICK_IN)[1]} x2={point(from, R_NS)[0]} y2={point(from, R_NS)[1]} stroke="var(--babylon-soft)" strokeWidth="0.9" />
        <g transform={`translate(${nx},${ny}) rotate(${rot})`}><text fontSize="15" fill="var(--babylon-ink)" textAnchor="middle" fontWeight="600" letterSpacing="2">{sign.cn}</text></g>
        <g transform={`translate(${cx},${cy}) rotate(${rot})`}><text fontSize="7.2" fill="var(--babylon-soft-ink)" textAnchor="middle" letterSpacing="0.5" fontStyle="italic">{String(sign.cune || "").split("/")[0].trim()}</text></g>
        {exalt[sign.n] && <g transform={`translate(${ex},${ey}) rotate(${rot})`}><text fontSize="8.4" fill="var(--babylon-gold)" textAnchor="middle" fontWeight="600">◆ {exalt[sign.n].cn}之屋</text></g>}
      </g>;
    })}
    {Array.from({ length: 72 }, (_, i) => i * 5).map((degree) => {
      const major = degree % 10 === 0, [x1, y1] = point(degree, R_SIGN_IN), [x2, y2] = point(degree, R_SIGN_IN - (major ? 7 : 4));
      return <line key={degree} x1={x1} y1={y1} x2={x2} y2={y2} stroke={major ? "var(--babylon-soft)" : "var(--babylon-faint)"} strokeWidth={major ? 0.9 : 0.55} />;
    })}
    {(BABYLON_NORMAL_STARS as BabylonNormalStar[]).map((star) => {
      const [x, y] = point(star.manualLon, R_NS + 6);
      return <g key={star.i}>
        {star.anchor ? <g>
          <line x1={x - 4.5} y1={y} x2={x + 4.5} y2={y} stroke="var(--babylon-gold)" strokeWidth="0.8" opacity="0.85" />
          <line x1={x} y1={y - 4.5} x2={x} y2={y + 4.5} stroke="var(--babylon-gold)" strokeWidth="0.8" opacity="0.85" />
          <circle cx={x} cy={y} r="2.1" fill="var(--babylon-gold)" />
        </g> : <circle cx={x} cy={y} r="1.5" fill="var(--babylon-soft)" />}
        <title>{`${star.cn} · ${star.star} · ${star.manual}${star.div ? "（记录与实算有系统差）" : ""}`}</title>
      </g>;
    })}
    {[{ L: solsticeDeg, t: "春分" }, { L: 90 + solsticeDeg, t: "夏至" }, { L: 180 + solsticeDeg, t: "秋分" }, { L: 270 + solsticeDeg, t: "冬至" }].map((mark) => {
      const [x1, y1] = point(mark.L, R_TICK_IN), [x2, y2] = point(mark.L, R_TICK_IN - 12);
      const [mx, my] = point(mark.L, R_TICK_IN - 17), [tx, ty] = point(mark.L, R_TICK_IN - 30);
      return <g key={mark.t}>
        <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--babylon-gold)" strokeWidth="1" strokeDasharray="3,2" opacity="0.85" />
        <rect x={mx - 3} y={my - 3} width="6" height="6" fill="none" stroke="var(--babylon-gold)" strokeWidth="0.9" transform={`rotate(45 ${mx} ${my})`} />
        <g transform={`translate(${tx},${ty}) rotate(${rotation(mark.L)})`}><text fontSize="8.6" fill="var(--babylon-gold)" textAnchor="middle" fontWeight="600" letterSpacing="1.5">{mark.t}</text></g>
      </g>;
    })}
    {placed.map((row) => {
      const [tickX1, tickY1] = point(row.lon, R_TICK_IN), [tickX2, tickY2] = point(row.lon, R_TICK_IN - 5);
      const [x, y] = point(row.dispLon, R_PLANET), [lx1, ly1] = point(row.lon, R_TICK_IN - 6);
      const [lx2, ly2] = point(row.dispLon, R_PLANET + 16), [dx, dy] = point(row.dispLon, R_PLANET - 24);
      const color = `var(--babylon-planet-${row.key})`;
      return <g key={row.key} data-planet={row.key} opacity={row.combust ? 0.72 : 1}>
        <line x1={tickX1} y1={tickY1} x2={tickX2} y2={tickY2} stroke={color} strokeWidth="1.6" />
        <line x1={lx1} y1={ly1} x2={lx2} y2={ly2} stroke={color} strokeWidth="0.55" opacity="0.4" />
        <PlanetSvgIcon planet={row.key} x={x} y={y} size={22} color={color} pointerEvents="none" />
        <g transform={`translate(${dx},${dy}) rotate(${rotation(row.dispLon)})`}><text fontSize="8.6" fill="var(--babylon-ink)" textAnchor="middle" opacity="0.9" style={{ fontVariantNumeric: "tabular-nums" }}>{Math.floor(row.deg)}°{row.combust ? " ŠÚ" : ""}</text></g>
        <title>{`${row.cn} · ${row.signInfo ? row.signInfo.cn : ""} ${row.deg.toFixed(2)}°${row.combust ? " · 已没（与日同）" : ""}`}</title>
      </g>;
    })}
    <circle cx={C} cy={C} r={R_CORE} fill="none" stroke="var(--babylon-soft)" strokeWidth="0.8" />
    <circle cx={C} cy={C} r={R_CORE - 5} fill="none" stroke="var(--babylon-faint)" strokeWidth="0.6" />
    {[45, 135, 225, 315].map((degree) => {
      const [x1, y1] = point(degree, R_CORE - 5), [x2, y2] = point(degree, R_CORE - 12);
      return <line key={degree} x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--babylon-faint)" strokeWidth="0.7" />;
    })}
    <text x={C} y={C - 14} fontSize="11.5" fill="var(--babylon-ink)" textAnchor="middle" fontWeight="600" letterSpacing="3">恒星黄道</text>
    <text x={C} y={C + 4} fontSize="8.5" fill="var(--babylon-soft-ink)" textAnchor="middle" letterSpacing="1.5">毕宿锚 · 塞琉古框架</text>
    <line x1={C - 34} y1={C + 13} x2={C + 34} y2={C + 13} stroke="var(--babylon-faint)" strokeWidth="0.6" />
    <text x={C} y={C + 27} fontSize="8" fill="var(--babylon-soft-ink)" textAnchor="middle" letterSpacing="1">无宫位 · 无相位 · 无上升</text>
  </svg>;
}
