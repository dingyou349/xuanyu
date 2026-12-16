import type React from "react";
import * as AstroConst from "../astroClassical/astroConst.js";
import * as AstroText from "../astroClassical/astroText.js";
import { hasPlanetGlyph, PlanetSvgIcon } from "../../components/shared/PlanetIcon";
import { ZodiacSvgIcon } from "../../components/shared/ZodiacIcon";
import { fold, type NatalPoint } from "../../platform/germany/graphicEphemeris";
import {
  fmtDeg, LIFE_MAX_AGE, planetName, themeToneOf,
  type GephemGeometry, type GephemLabel, type LifeView, type TransitView,
} from "./uranianGraphicEphemerisModel";

const STROKE = "var(--xy-chart-stroke, currentColor)";
const SOFT = "var(--xy-text-secondary)";

function renderAxisGlyph(id: string, x: number, y: number, size: number, color: string, titleText: string, opacity = 1) {
  if (id === AstroConst.ARIES_POINT) {
    return <ZodiacSvgIcon sign="Aries" x={x + size * 0.45} y={y} size={size} color={color} opacity={opacity} title={titleText} />;
  }
  if (hasPlanetGlyph(id)) {
    return <PlanetSvgIcon planet={id} x={x + size * 0.45} y={y} size={size} color={color} opacity={opacity} title={titleText} />;
  }
  return (
    <text x={x} y={y} dy="0.32em" textAnchor="start" fontSize={size} fill={color} stroke="none" opacity={opacity} style={{ cursor: "default", paintOrder: "fill" }}>
      <title>{titleText}</title>
      {(AstroText.AstroMsgCN as Record<string, string>)[id] || id}
    </text>
  );
}

function NatalLineNodes({ nat, natLabels, base, geom, plotW, plotH, natX, showTip, hideTip }: {
  nat: NatalPoint[]; natLabels: GephemLabel[]; base: number; geom: GephemGeometry;
  plotW: number; plotH: number; natX: number;
  showTip: (e: React.MouseEvent, id: string, kind: string) => void;
  hideTip: () => void;
}) {
  const { mL, mT } = geom;
  return <>
    {nat.map((p, i) => {
      const y = mT + (fold(p.lon, base) / base) * plotH;
      const color = themeToneOf(p.id, SOFT);
      return (
        <g key={`n${i}`}>
          <line x1={mL} y1={y} x2={mL + plotW} y2={y} stroke="transparent" strokeWidth={7} style={{ cursor: "pointer" }}
            onMouseMove={(e) => showTip(e, p.id, "本命")} onMouseLeave={hideTip} />
          <line x1={mL} y1={y} x2={mL + plotW} y2={y} stroke={color} strokeWidth={0.9} strokeDasharray="3,3" opacity={0.45} style={{ pointerEvents: "none" }} />
        </g>
      );
    })}
    {natLabels.map((l, i) => {
      const c = themeToneOf(l.id, SOFT);
      return <g key={`nl${i}`}>
        {Math.abs(l.labelY - l.y) > 1 ? <line x1={mL + plotW} y1={l.y} x2={natX - 1} y2={l.labelY} stroke={c} strokeWidth={0.5} opacity={0.4} /> : null}
        {renderAxisGlyph(l.id, natX, l.labelY, 15, c, `${planetName(l.id)}（本命）`, 0.9)}
      </g>;
    })}
  </>;
}

export function UranianLifeEphemerisSvg({ geom, base, nat, lifeView, showTip, hideTip }: {
  geom: GephemGeometry; base: number; nat: NatalPoint[]; lifeView: LifeView;
  showTip: (e: React.MouseEvent, id: string, kind: string) => void;
  hideTip: () => void;
}) {
  const { W, H, mL, mR, mT, mB } = geom;
  const plotW = W - mL - mR, plotH = H - mT - mB;
  const natX = mL + plotW + 8, traX = mL + plotW + 32;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} style={{ display: "block", color: STROKE }}
      className="xq-chart-renderer xq-chart-renderer-astro">
      <rect x={mL} y={mT} width={plotW} height={plotH} fill="none" stroke={STROKE} strokeWidth="1" opacity="0.5" />
      {lifeView.yTicks.map((t, i) => (
        <g key={`y${i}`}>
          <line x1={mL} y1={t.y} x2={mL + plotW} y2={t.y} stroke={STROKE} strokeWidth="0.6" opacity="0.18" />
          <text x={mL - 6} y={t.y} dy="0.32em" textAnchor="end" fontSize="10" fill={SOFT}>{fmtDeg(t.v)}</text>
        </g>
      ))}
      {lifeView.ageTicks.map((a) => {
        const ax = mL + (a / LIFE_MAX_AGE) * plotW;
        return (
          <g key={`a${a}`}>
            <line x1={ax} y1={mT} x2={ax} y2={mT + plotH} stroke={STROKE} strokeWidth="0.5" opacity="0.12" />
            <text x={ax} y={mT + plotH + 16} textAnchor="middle" fontSize="9" fill={SOFT}>{a}岁</text>
          </g>
        );
      })}
      <NatalLineNodes nat={nat} natLabels={lifeView.natLabels} base={base} geom={geom} plotW={plotW} plotH={plotH} natX={natX} showTip={showTip} hideTip={hideTip} />
      {lifeView.series.map((s, i) => (
        <g key={`s${i}`} className="xuanyu-gephem-line" data-gephem-life-planet={s.pid}>
          {s.d ? <path className="xuanyu-gephem-line-hit" d={s.d} fill="none" stroke="transparent" strokeWidth={9} strokeLinejoin="round" style={{ cursor: "pointer" }}
            onMouseMove={(e) => showTip(e, s.pid, "太阳弧推进")} onMouseLeave={hideTip} /> : null}
          <path className="xuanyu-gephem-line-vis" d={s.d} fill="none" stroke={themeToneOf(s.pid, SOFT)}
            strokeWidth={s.pid === lifeView.focus.id ? 2.4 : 1.1}
            opacity={s.pid === lifeView.focus.id ? 0.95 : 0.5} style={{ pointerEvents: "none" }} />
        </g>
      ))}
      {lifeView.hits.map((h, i) => (
        <circle key={`h${i}`} className="xuanyu-gephem-hit" cx={h.x.toFixed(1)} cy={h.y.toFixed(1)} r="3.4"
          fill="var(--xy-accent)" stroke="var(--xy-surface)" strokeWidth="1" style={{ cursor: "pointer" }}
          onMouseMove={(e) => showTip(e, h.to, `${planetName(h.from)}推进→ · ${h.age.toFixed(1)}岁`)}
          onMouseLeave={hideTip} />
      ))}
      {lifeView.traLabels.map((l, i) => {
        const c = themeToneOf(l.id, SOFT);
        return <g key={`tl${i}`}>
          {Math.abs(l.labelY - l.y) > 1 ? <line x1={mL + plotW} y1={l.y} x2={traX - 1} y2={l.labelY} stroke={c} strokeWidth={0.5} opacity={0.5} /> : null}
          {renderAxisGlyph(l.id, traX, l.labelY, 17, c, `${planetName(l.id)}（推进 90 岁位）`, 1)}
        </g>;
      })}
    </svg>
  );
}

export function UranianTransitEphemerisSvg({ geom, base, nat, transitView, showTip, hideTip }: {
  geom: GephemGeometry; base: number; nat: NatalPoint[]; transitView: TransitView;
  showTip: (e: React.MouseEvent, id: string, kind: string) => void;
  hideTip: () => void;
}) {
  const { W, H, mL, mR, mT, mB } = geom;
  const plotW = W - mL - mR, plotH = H - mT - mB;
  const natX = mL + plotW + 8, traX = mL + plotW + 32;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} style={{ display: "block", color: STROKE }}
      className="xq-chart-renderer xq-chart-renderer-astro">
      <rect x={mL} y={mT} width={plotW} height={plotH} fill="none" stroke={STROKE} strokeWidth="1" opacity="0.5" />
      {transitView.yTicks.map((t, i) => (
        <g key={`y${i}`}>
          <line x1={mL} y1={t.y} x2={mL + plotW} y2={t.y} stroke={STROKE} strokeWidth="0.6" opacity="0.18" />
          <text x={mL - 6} y={t.y} dy="0.32em" textAnchor="end" fontSize="10" fill={SOFT}>{fmtDeg(t.v)}</text>
        </g>
      ))}
      {transitView.monthMarks.map((mm, i) => (
        <g key={`m${i}`}>
          <line x1={mm.x} y1={mT} x2={mm.x} y2={mT + plotH} stroke={STROKE} strokeWidth="0.5" opacity="0.12" />
          {i % 2 === 0 ? <text x={mm.x} y={mT + plotH + 16} textAnchor="middle" fontSize="9" fill={SOFT}>{mm.label}</text> : null}
        </g>
      ))}
      <NatalLineNodes nat={nat} natLabels={transitView.natLabels} base={base} geom={geom} plotW={plotW} plotH={plotH} natX={natX} showTip={showTip} hideTip={hideTip} />
      {transitView.series.map((s, i) => (
        <g key={`s${i}`} className="xuanyu-gephem-line" data-gephem-planet={s.pid}>
          {s.d ? <path className="xuanyu-gephem-line-hit" d={s.d} fill="none" stroke="transparent" strokeWidth={9} strokeLinejoin="round" style={{ cursor: "pointer" }}
            onMouseMove={(e) => showTip(e, s.pid, "行运")} onMouseLeave={hideTip} /> : null}
          <path className="xuanyu-gephem-line-vis" d={s.d} fill="none" stroke={themeToneOf(s.pid)} strokeWidth={1.6} opacity={0.92} style={{ pointerEvents: "none" }} />
        </g>
      ))}
      {transitView.traLabels.map((l, i) => {
        const c = themeToneOf(l.id);
        return <g key={`tl${i}`}>
          {Math.abs(l.labelY - l.y) > 1 ? <line x1={mL + plotW} y1={l.y} x2={traX - 1} y2={l.labelY} stroke={c} strokeWidth={0.5} opacity={0.5} /> : null}
          {renderAxisGlyph(l.id, traX, l.labelY, 17, c, `${planetName(l.id)}（行运）`, 1)}
        </g>;
      })}
    </svg>
  );
}
