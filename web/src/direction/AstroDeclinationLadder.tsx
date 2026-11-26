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

interface AstroDeclinationLadderProps {
  natalDeclinations: DeclinationPoint[];
  progressedDeclinations: DeclinationPoint[];
  parallels: DeclinationParallelHit[];
  height?: number | string;
}

const OBLIQUITY = 23.4366;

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

  let prev = -Infinity;
  sorted.forEach((it) => {
    it.y = Math.max(it.trueY, prev + minGap);
    prev = it.y;
  });

  if (sorted.length > 0) {
    const overflow = sorted[sorted.length - 1].y - bottom;
    if (overflow > 0) {
      sorted.forEach((it) => {
        it.y -= overflow;
      });
    }
    const minY = sorted[0].y;
    if (minY < top) {
      const sh = top - minY;
      sorted.forEach((it) => {
        it.y += sh;
      });
    }
  }
  return sorted;
}

export function AstroDeclinationLadder({
  natalDeclinations = [],
  progressedDeclinations = [],
  parallels = [],
  height = 560,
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

  // Leave the two column captions clear of the highest point labels on phones.
  const padTop = W < 400 ? 72 : 58;
  const padBottom = 30;
  const plotH = Math.max(140, H - padTop - padBottom);

  const y = (dec: number) => padTop + ((maxAbs - dec) / (2 * maxAbs)) * plotH;

  const natalSpineX = Math.round(W * 0.4);
  const progSpineX = Math.round(W * 0.6);
  const leftEdge = 34;
  const rightEdge = W - 14;

  const LEADER = 12;
  const axisColor = 'var(--decl-border)';
  const eqColor = 'var(--decl-soft)';
  const parColor = 'var(--decl-parallel)';
  const contraColor = 'var(--decl-contra)';
  const oobColor = 'var(--decl-oob)';
  const dotColor = 'var(--decl-text)';
  const ticks: number[] = [];
  for (let t = Math.ceil(-maxAbs / 10) * 10; t <= maxAbs; t += 10) ticks.push(t);
  const natalDodge = dodgeColumn(natalDeclinations.map(d => ({id:d.id,decl:d.decl,trueY:y(d.decl)})),27,padTop,padTop+plotH);
  const progDodge = dodgeColumn(progressedDeclinations.map(d => ({id:d.id,decl:d.decl,trueY:y(d.decl)})),27,padTop,padTop+plotH);
  const glyph = (it: DodgedItem, natal: boolean) => {
    const oob = Math.abs(it.decl) > OBLIQUITY;
    const degree = `${it.decl >= 0 ? '+' : ''}${it.decl.toFixed(1)}°`;
    const planet = <span key="g" style={{fontSize:22,lineHeight:1,color:oob?oobColor:'inherit',fontWeight:oob?700:400}}>
      <span className="declination-symbol" title={getCelestialName(it.id)}>{AstroMsg[it.id] || getCelestialName(it.id)}</span>
    </span>;
    const value = <span key="d" style={{fontSize:11,color:'var(--decl-secondary)'}}>{degree}</span>;
    return <div key={`${natal?'n':'p'}-${it.id}`} className="declination-graph-label"
      title={`${getCelestialName(it.id)} ${natal?'本命':'推运'}赤纬: ${it.decl.toFixed(4)}°${oob?' (越界 OOB)':''}`}
      style={{top:it.y,left:natal?natalSpineX-LEADER:progSpineX+LEADER,transform:natal?'translate(-100%, -50%)':'translate(0, -50%)'}}>
      {natal ? [value,planet] : [planet,value]}
    </div>;
  };
  return <div ref={containerRef} className="declination-ladder declination-card" data-testid="declination-ladder"
    style={{height:typeof height === 'number'?`${height}px`:height}}>
    <div className="declination-graph-title">赤纬图</div>
    <div className="declination-graph-legend">平行<span style={{color:parColor}}>━</span>　反平行<span style={{color:contraColor}}>━</span>　<span style={{color:oobColor}}>玫色＝出界 ±23°26′</span></div>
    <div className="declination-graph-column" style={{left:natalSpineX}}>本命</div>
    <div className="declination-graph-column" style={{left:progSpineX}}>推运</div>
    <svg width={W} height={H} style={{position:'absolute',left:0,top:0}}>
      {ticks.map(t => <g key={t}><line x1={leftEdge} x2={rightEdge} y1={y(t)} y2={y(t)} stroke={axisColor} strokeWidth="0.5" opacity="0.18" />
        {t!==0&&<text x={6} y={y(t)+3.5} fontSize="11" fill={eqColor}>{`${t>0?'+':''}${t}°`}</text>}</g>)}
      <line x1={leftEdge} x2={rightEdge} y1={y(OBLIQUITY)} y2={y(OBLIQUITY)} stroke={axisColor} strokeDasharray="5 4" strokeWidth="1" opacity="0.7" />
      <line x1={leftEdge} x2={rightEdge} y1={y(-OBLIQUITY)} y2={y(-OBLIQUITY)} stroke={axisColor} strokeDasharray="5 4" strokeWidth="1" opacity="0.7" />
      <text className="declination-boundary-label" x={rightEdge} y={y(OBLIQUITY)-4} fontSize="10" fill={eqColor} textAnchor="end">出界 +23°26′</text>
      <text className="declination-boundary-label" x={rightEdge} y={y(-OBLIQUITY)+12} fontSize="10" fill={eqColor} textAnchor="end">出界 −23°26′</text>
      <line x1={leftEdge} x2={rightEdge} y1={y(0)} y2={y(0)} stroke={eqColor} strokeWidth="1.5" />
      <text x={6} y={y(0)-4} fontSize="10" fill={eqColor}>赤道 0°</text>
      {[natalSpineX,progSpineX].map(x => <line key={x} x1={x} x2={x} y1={padTop} y2={padTop+plotH} stroke={axisColor} strokeWidth="1" opacity="0.35" />)}
      {parallels.map((p,i) => nMap[p.b] === undefined || pMap[p.a] === undefined ? null : <line key={`p${i}`} x1={natalSpineX} y1={y(nMap[p.b])} x2={progSpineX} y2={y(pMap[p.a])} stroke={p.type === 'contraparallel'?contraColor:parColor} strokeWidth="1.3" opacity="0.85" />)}
      {natalDodge.map(it => <g key={`n${it.id}`}><circle cx={natalSpineX} cy={it.trueY} r="2.6" fill={dotColor} opacity="0.9" /><line x1={natalSpineX} y1={it.trueY} x2={natalSpineX-LEADER} y2={it.y} stroke={dotColor} strokeWidth="0.7" opacity="0.45" /></g>)}
      {progDodge.map(it => <g key={`p${it.id}`}><circle cx={progSpineX} cy={it.trueY} r="2.6" fill={dotColor} opacity="0.9" /><line x1={progSpineX} y1={it.trueY} x2={progSpineX+LEADER} y2={it.y} stroke={dotColor} strokeWidth="0.7" opacity="0.45" /></g>)}
    </svg>
    {natalDodge.map(it => glyph(it,true))}{progDodge.map(it => glyph(it,false))}
  </div>;
}
