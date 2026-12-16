import React, { useRef, useState, useEffect } from 'react';
import { getCelestialName } from './directionConstants';
// @ts-expect-error reference font glyph map
import { AstroMsg } from '../renderers/astroClassical/astroText';

export interface DeclinationPoint {
  id: string;
  decl: number;
}

export interface DeclinationParallelHit {
  a: string;
  b: string;
  type: 'parallel' | 'contraparallel';
  orb: number;
}

export interface DeclinationLadderHighlight {
  point?: { side?: 'natal' | 'prog'; id: string } | null;
  pair?: { a: string; b: string } | null;
}

interface AstroDeclinationLadderProps {
  natalDeclinations: DeclinationPoint[];
  progressedDeclinations: DeclinationPoint[];
  parallels: DeclinationParallelHit[];
  height?: number | string;
  highlight?: DeclinationLadderHighlight | null;
  onPointHover?: (point: { side: 'natal' | 'prog'; id: string } | null) => void;
  onPointSelect?: (point: { side: 'natal' | 'prog'; id: string }) => void;
  onPairHover?: (pair: { a: string; b: string } | null) => void;
  onPairSelect?: (pair: { a: string; b: string }) => void;
}

export const DECLINATION_OBLIQUITY_DEG = 23.439;

function declMap(arr: DeclinationPoint[]): Record<string, number> {
  const m: Record<string, number> = {};
  (arr || []).forEach((d) => {
    m[d.id] = d.decl;
  });
  return m;
}

interface DodgedItem {
  id: string;
  decl: number;
  trueY: number;
  y: number;
}

/**
 * 1D 去碰撞算法：按真实 Y 坐标排序，若相邻距离小于 minGap 则顺次下推；
 * 超出底界整体向上回缩；保持单调，最大程度贴近真值。
 */
function dodgeColumn(
  items: Array<{ id: string; decl: number; trueY: number }>,
  minGap: number,
  top: number,
  bottom: number
): DodgedItem[] {
  const sorted: DodgedItem[] = items
    .map((it) => ({ ...it, y: it.trueY }))
    .sort((a, b) => a.trueY - b.trueY);

  if (sorted.length === 0) return sorted;

  const span = Math.max(0, bottom - top);
  const effectiveGap = sorted.length > 1 ? Math.min(minGap, span / (sorted.length - 1)) : minGap;

  let prev = top - effectiveGap;
  sorted.forEach((it) => {
    it.y = Math.max(top, it.trueY, prev + effectiveGap);
    prev = it.y;
  });

  if (sorted[sorted.length - 1].y > bottom) {
    sorted[sorted.length - 1].y = bottom;
    for (let i = sorted.length - 2; i >= 0; i -= 1) {
      sorted[i].y = Math.min(sorted[i].y, sorted[i + 1].y - effectiveGap);
    }
  }
  return sorted;
}

export function AstroDeclinationLadder({
  natalDeclinations = [],
  progressedDeclinations = [],
  parallels = [],
  height = 560,
  highlight = null,
  onPointHover,
  onPointSelect,
  onPairHover,
  onPairSelect,
}: AstroDeclinationLadderProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState<{ width: number; height: number }>({
    width: 560,
    height: typeof height === 'number' ? height : 560,
  });

  const measure = () => {
    if (containerRef.current) {
      const w = containerRef.current.clientWidth;
      const h = containerRef.current.clientHeight;
      setDimensions((prev) => {
        const nextW = w > 0 ? w : prev.width;
        const nextH = typeof height === 'number' ? height : (h > 0 ? h : prev.height);
        if (Math.abs(nextW - prev.width) > 2 || Math.abs(nextH - prev.height) > 2) {
          return { width: nextW, height: nextH };
        }
        return prev;
      });
    }
  };

  useEffect(() => {
    measure();
    window.addEventListener('resize', measure);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
      ro = new ResizeObserver(measure);
      ro.observe(containerRef.current);
    }
    return () => {
      window.removeEventListener('resize', measure);
      if (ro) ro.disconnect();
    };
  }, [height]);

  const W = dimensions.width || 560;
  const H = dimensions.height || 560;

  const nMap = declMap(natalDeclinations);
  const pMap = declMap(progressedDeclinations);

  const allAbs = [...natalDeclinations, ...progressedDeclinations].map((d) =>
    Math.abs(d.decl || 0)
  );
  const maxAbs = Math.max(
    24,
    Math.ceil((allAbs.length ? Math.max(...allAbs) : 0) + 1)
  );

  const padTop = W < 400 ? 84 : 78;
  const padBottom = W < 420 ? 36 : 28;
  const plotH = Math.max(140, H - padTop - padBottom);

  const y = (dec: number) => padTop + ((maxAbs - dec) / (2 * maxAbs)) * plotH;

  const leftEdge = 54;
  const rightEdge = Math.max(leftEdge + 180, W - 16);
  const centerX = Math.round((leftEdge + rightEdge) / 2);
  const spineGap = Math.max(96, Math.min(260, Math.round(W * 0.28)));
  const natalSpineX = Math.round(centerX - spineGap / 2);
  const progSpineX = Math.round(centerX + spineGap / 2);

  const LEADER = 12;
  const axisColor = 'var(--decl-border)';
  const eqColor = 'var(--decl-soft)';
  const parColor = 'var(--decl-parallel)';
  const contraColor = 'var(--decl-contra)';
  const oobColor = 'var(--decl-oob)';
  const dotColor = 'var(--decl-text)';
  const ticks: number[] = [];
  for (let t = Math.ceil(-maxAbs / 10) * 10; t <= maxAbs; t += 10) ticks.push(t);

  const maxPointsInCol = Math.max(natalDeclinations.length, progressedDeclinations.length, 10);
  const minGap = Math.max(20, Math.min(27, Math.floor(plotH / maxPointsInCol)));
  const natalDodge = dodgeColumn(
    natalDeclinations.map((d) => ({ id: d.id, decl: d.decl, trueY: y(d.decl) })),
    minGap,
    padTop,
    padTop + plotH
  );
  const progDodge = dodgeColumn(
    progressedDeclinations.map((d) => ({ id: d.id, decl: d.decl, trueY: y(d.decl) })),
    minGap,
    padTop,
    padTop + plotH
  );

  const hasHighlight = Boolean(highlight?.point || highlight?.pair);
  const isParallelMatch = (p: DeclinationParallelHit) => {
    if (highlight?.pair) {
      return p.a === highlight.pair.a && p.b === highlight.pair.b;
    }
    if (highlight?.point) {
      const { side, id } = highlight.point;
      return (side !== 'natal' && p.a === id) || (side !== 'prog' && p.b === id);
    }
    return false;
  };
  const isPointMatch = (side: 'natal' | 'prog', id: string) => {
    if (highlight?.pair) {
      return (side === 'prog' && highlight.pair.a === id) || (side === 'natal' && highlight.pair.b === id);
    }
    if (highlight?.point) {
      const pt = highlight.point;
      if (pt.id === id && (!pt.side || pt.side === side)) return true;
      return parallels.some(
        (p) =>
          (side === 'natal' && p.b === id && p.a === pt.id && pt.side !== 'natal') ||
          (side === 'prog' && p.a === id && p.b === pt.id && pt.side !== 'prog')
      );
    }
    return false;
  };

  const glyph = (it: DodgedItem, natal: boolean) => {
    const side: 'natal' | 'prog' = natal ? 'natal' : 'prog';
    const oob = Math.abs(it.decl) > DECLINATION_OBLIQUITY_DEG;
    const degree = `${it.decl >= 0 ? '+' : ''}${it.decl.toFixed(1)}°`;
    const matched = isPointMatch(side, it.id);
    const dimmed = hasHighlight && !matched;
    const planet = (
      <span
        key="g"
        className={`declination-planet-glyph${oob ? ' is-oob' : ''}`}
      >
        <span className="declination-symbol" title={getCelestialName(it.id)}>
          {AstroMsg[it.id] || getCelestialName(it.id)}
        </span>
      </span>
    );
    const value = (
      <span key="d" className="declination-degree xy-telemetry-num">
        {degree}
      </span>
    );
    return (
      <button
        key={`${natal ? 'n' : 'p'}-${it.id}`}
        type="button"
        className={`declination-graph-label${matched ? ' is-highlighted' : ''}${dimmed ? ' is-dimmed' : ''}`}
        title={`${getCelestialName(it.id)} ${natal ? '本命' : '推运'}赤纬: ${it.decl.toFixed(4)}°${oob ? ' (越界 OOB)' : ''}`}
        aria-pressed={matched || undefined}
        style={{
          top: it.y,
          left: natal ? natalSpineX - LEADER : progSpineX + LEADER,
          transform: natal ? 'translate(-100%, -50%)' : 'translate(0, -50%)',
        }}
        onMouseEnter={() => onPointHover?.({ side, id: it.id })}
        onMouseLeave={() => onPointHover?.(null)}
        onClick={() => onPointSelect?.({ side, id: it.id })}
      >
        {natal ? [value, planet] : [planet, value]}
      </button>
    );
  };

  return (
    <div
      ref={containerRef}
      className="declination-ladder declination-card"
      data-testid="declination-ladder"
      style={{ height: typeof height === 'number' ? `${height}px` : height }}
    >
      <div className="declination-graph-title">赤纬图</div>
      <div className="declination-graph-legend">
        <span>平行 <span style={{ color: parColor }}>━</span></span>
        <span>反平行 <span style={{ color: contraColor }}>━</span></span>
        <span style={{ color: oobColor }}>朱砂＝出界 ±23°26′</span>
      </div>
      <div className="declination-graph-column" style={{ left: natalSpineX }}>本命</div>
      <div className="declination-graph-column" style={{ left: progSpineX }}>推运</div>
      <svg width={W} height={H} style={{ position: 'absolute', left: 0, top: 0 }}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={leftEdge} x2={rightEdge} y1={y(t)} y2={y(t)} stroke={axisColor} strokeWidth="0.6" opacity="0.28" />
            {t !== 0 && (
              <text x={8} y={y(t) + 3.5} fontSize="11" fill={eqColor} className="xy-telemetry-num">
                {`${t > 0 ? '+' : ''}${t}°`}
              </text>
            )}
          </g>
        ))}
        <line x1={leftEdge} x2={rightEdge} y1={y(DECLINATION_OBLIQUITY_DEG)} y2={y(DECLINATION_OBLIQUITY_DEG)} stroke={oobColor} strokeDasharray="5 4" strokeWidth="1" opacity="0.5" />
        <line x1={leftEdge} x2={rightEdge} y1={y(-DECLINATION_OBLIQUITY_DEG)} y2={y(-DECLINATION_OBLIQUITY_DEG)} stroke={oobColor} strokeDasharray="5 4" strokeWidth="1" opacity="0.5" />
        <text className="declination-boundary-label xy-telemetry-num" x={rightEdge} y={y(DECLINATION_OBLIQUITY_DEG) - 5} fontSize="10" fill={eqColor} textAnchor="end">出界 +23°26′</text>
        <text className="declination-boundary-label xy-telemetry-num" x={rightEdge} y={y(-DECLINATION_OBLIQUITY_DEG) + 12} fontSize="10" fill={eqColor} textAnchor="end">出界 −23°26′</text>
        <line x1={leftEdge} x2={rightEdge} y1={y(0)} y2={y(0)} stroke={eqColor} strokeWidth="1.4" opacity="0.7" />
        <text x={8} y={y(0) - 5} fontSize="10" fill={eqColor}>赤道 0°</text>
        {[natalSpineX, progSpineX].map((x) => (
          <line key={x} x1={x} x2={x} y1={padTop} y2={padTop + plotH} stroke={axisColor} strokeWidth="1" opacity="0.45" />
        ))}
        {parallels.map((p, i) => {
          if (nMap[p.b] === undefined || pMap[p.a] === undefined) return null;
          const match = isParallelMatch(p);
          const strokeOpacity = hasHighlight ? (match ? 1 : 0.16) : 0.82;
          const strokeWidth = hasHighlight && match ? 2.4 : 1.3;
          return (
            <g key={`p${i}`}>
              <line
                x1={natalSpineX}
                y1={y(nMap[p.b])}
                x2={progSpineX}
                y2={y(pMap[p.a])}
                stroke={p.type === 'contraparallel' ? contraColor : parColor}
                strokeWidth={strokeWidth}
                opacity={strokeOpacity}
              />
              {(onPairHover || onPairSelect) && (
                <line
                  x1={natalSpineX}
                  y1={y(nMap[p.b])}
                  x2={progSpineX}
                  y2={y(pMap[p.a])}
                  stroke="transparent"
                  strokeWidth={10}
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() => onPairHover?.({ a: p.a, b: p.b })}
                  onMouseLeave={() => onPairHover?.(null)}
                  onClick={() => onPairSelect?.({ a: p.a, b: p.b })}
                />
              )}
            </g>
          );
        })}
        {natalDodge.map((it) => {
          const match = isPointMatch('natal', it.id);
          const dimmed = hasHighlight && !match;
          return (
            <g key={`n${it.id}`} opacity={dimmed ? 0.25 : 1}>
              <circle cx={natalSpineX} cy={it.trueY} r={match ? 3.5 : 2.6} fill={match ? 'var(--decl-accent)' : dotColor} opacity="0.92" />
              <line x1={natalSpineX} y1={it.trueY} x2={natalSpineX - LEADER} y2={it.y} stroke={match ? 'var(--decl-accent)' : dotColor} strokeWidth={match ? 1.2 : 0.7} opacity={match ? 0.85 : 0.45} />
            </g>
          );
        })}
        {progDodge.map((it) => {
          const match = isPointMatch('prog', it.id);
          const dimmed = hasHighlight && !match;
          return (
            <g key={`p${it.id}`} opacity={dimmed ? 0.25 : 1}>
              <circle cx={progSpineX} cy={it.trueY} r={match ? 3.5 : 2.6} fill={match ? 'var(--decl-accent)' : dotColor} opacity="0.92" />
              <line x1={progSpineX} y1={it.trueY} x2={progSpineX + LEADER} y2={it.y} stroke={match ? 'var(--decl-accent)' : dotColor} strokeWidth={match ? 1.2 : 0.7} opacity={match ? 0.85 : 0.45} />
            </g>
          );
        })}
      </svg>
      {natalDodge.map((it) => glyph(it, true))}
      {progDodge.map((it) => glyph(it, false))}
    </div>
  );
}
