import React from 'react';
import {
  cleanWheelText as cleanText,
  polarPoint as point,
  radialLineSvg as radialLine,
} from './qizhengWheelCaptions';
import { MOIRA_WHEEL_PALETTE, moiraThetaFromDegree } from './qizhengMoiraWheelModel';

const { BLACK, RED } = MOIRA_WHEEL_PALETTE;

export function connectorLine(
  markTheta: number,
  labelTheta: number,
  inner: number,
  outer: number,
  dir: number,
  opt: { color?: string; width?: number; length?: number } = {},
) {
  const band = Math.max(1, outer - inner);
  const length = Math.max(7, Math.min(14, opt.length || band * 0.22));
  const startRadius = dir >= 0 ? outer : inner;
  const endRadius = dir >= 0 ? outer - length : inner + length;
  const a = point(startRadius, markTheta);
  const b = point(endRadius, labelTheta);
  return (
    <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={opt.color || BLACK} strokeWidth={opt.width || 1} />
  );
}

function splitColumns(text: string, maxPerCol: number): string[] {
  const raw = cleanText(text);
  if (!raw) return [];
  if (raw.indexOf('|') >= 0) return raw.split('|').filter(Boolean);
  const cols: string[] = [];
  for (let i = 0; i < raw.length; i += maxPerCol) {
    cols.push(raw.slice(i, i + maxPerCol));
  }
  return cols;
}

export function verticalText(
  text: string,
  x: number,
  y: number,
  opt: { size?: number; gap?: number; maxPerCol?: number; colGap?: number; color?: string; weight?: number | string; opacity?: number } = {},
) {
  const size = opt.size || 22;
  const gap = opt.gap || size * 1.02;
  const maxPerCol = opt.maxPerCol || 5;
  const cols = splitColumns(text, maxPerCol);
  const colGap = opt.colGap || size * 0.92;
  const fill = opt.color || BLACK;
  const weight = opt.weight || 400;
  const opacity = opt.opacity === undefined ? 1 : opt.opacity;
  const nodes: React.ReactNode[] = [];
  cols.forEach((col, colIdx) => {
    const chars = Array.from(col);
    const startY = y - ((chars.length - 1) * gap) / 2;
    const colX = x + ((cols.length - 1) * colGap) / 2 - colIdx * colGap;
    chars.forEach((ch, i) => {
      nodes.push(
        <text
          key={`${text}-${colIdx}-${i}-${x}-${y}`}
          x={colX}
          y={startY + i * gap}
          fontSize={size}
          fontWeight={weight}
          textAnchor="middle"
          dominantBaseline="central"
          opacity={opacity}
          fill={fill}
          pointerEvents="none"
        >
          {ch}
        </text>,
      );
    });
  });
  return nodes;
}

export function renderDegreeMarkBand(
  inner: number,
  outer: number,
  keyPrefix: string,
  opt: { mutedMajor?: boolean; anchor?: 'inner' | 'outer' } = {},
) {
  const nodes: React.ReactNode[] = [];
  const delta = (outer - inner) / 3;
  for (let degree = 0; degree < 360; degree++) {
    const theta = moiraThetaFromDegree(degree);
    const major = degree % 30 === 0;
    const mid = degree % 5 === 0;
    const anchorInner = opt.anchor === 'inner';
    const start = anchorInner ? inner : (major ? inner : (mid ? inner + delta : inner + 2 * delta));
    const end = anchorInner ? (major ? outer : (mid ? inner + 2 * delta : inner + delta)) : outer;
    const color = opt.mutedMajor ? BLACK : (major ? RED : BLACK);
    nodes.push(
      <g key={`${keyPrefix}-${degree}`} data-qizheng-tick={major ? 'major' : mid ? 'mid' : 'minor'}>
        {radialLine(theta, start, end, { color, width: color === RED ? 1.4 : 1.35, opacity: 1 })}
      </g>,
    );
  }
  return nodes;
}
