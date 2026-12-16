import React from 'react';
import { SU28_MODE_LABEL } from './qizhengConstants';
import { asRecord, asString } from './qizhengRecordHelpers';
import type { QizhengChartData, QizhengParams, QizhengRecord, QizhengRootResult } from './qizhengTypes';

export function pickDeepValue(root: unknown, keys: string[]): unknown {
  const stack: unknown[] = [root];
  const visited = new Set<object>();
  while (stack.length) {
    const cur = stack.shift();
    if (!cur || typeof cur !== 'object' || visited.has(cur)) {
      continue;
    }
    visited.add(cur);
    const rec = cur as QizhengRecord;
    for (const key of Object.keys(rec)) {
      const val = rec[key];
      if (keys.includes(key) && val !== undefined && val !== null && val !== '') {
        return val;
      }
      if (val && typeof val === 'object') {
        stack.push(val);
      }
    }
  }
  return null;
}

export function cornerTextBlock({
  x,
  y,
  anchor = 'start',
  lines,
  size = 17,
  gap = 22,
  color = 'var(--moira-ink)',
  className,
}: {
  x: number;
  y: number;
  anchor?: 'start' | 'middle' | 'end';
  lines: (string | { text: string; color?: string })[];
  size?: number;
  gap?: number;
  color?: string;
  className?: string;
}) {
  const clean = (lines || [])
    .map((line) => (line && typeof line === 'object' && 'text' in line ? line : { text: String(line || '') }))
    .filter((line) => line.text !== undefined && line.text !== null && `${line.text}`.trim() !== '');
  if (!clean.length) {
    return null;
  }
  return (
    <text x={x} y={y} fill={color} fontSize={size} textAnchor={anchor} className={className} pointerEvents="none">
      {clean.map((line, idx) => (
        <tspan key={idx} x={x} dy={idx === 0 ? 0 : gap} fill={line.color || undefined}>
          {line.text}
        </tspan>
      ))}
    </text>
  );
}

export function apparentSolarText(
  rootValue: QizhengRootResult | QizhengRecord | null | undefined,
  chart: QizhengChartData | QizhengRecord | null | undefined,
): string {
  const deep = pickDeepValue(rootValue, ['apparentSolar', 'apparent_solar', 'apparentSolarTime', 'solarTime', 'trueSolarTime']);
  if (deep !== null && deep !== undefined && deep !== '') return asString(deep);
  const nongli = asRecord(asRecord(chart)?.nongli);
  return asString(nongli?.birth, '');
}

export function lunarText(
  rootValue: QizhengRootResult | QizhengRecord | null | undefined,
  chart: QizhengChartData | QizhengRecord | null | undefined,
): string {
  const nongli = asRecord(asRecord(chart)?.nongli) ?? asRecord(asRecord(rootValue)?.nongli) ?? {};
  return asString(nongli.text ?? nongli.nongli ?? nongli.lunar ?? nongli.lunarText, '');
}

export function riseSetLines(rootValue: unknown): string[] {
  const sunrise = pickDeepValue(rootValue, ['sunrise', 'sunRise', 'sunriseTime', 'sunRiseTime', 'sun_rise', 'guolaoSunRiseTime']);
  const sunset = pickDeepValue(rootValue, ['sunset', 'sunSet', 'sunsetTime', 'sunSetTime', 'sun_set']);
  const moonrise = pickDeepValue(rootValue, ['moonrise', 'moonRise', 'moonriseTime', 'moonRiseTime', 'moon_rise']);
  const moonset = pickDeepValue(rootValue, ['moonset', 'moonSet', 'moonsetTime', 'moonSetTime', 'moon_set']);
  const lines: string[] = [];
  if (sunrise || sunset) {
    lines.push(`日出:${asString(sunrise, '—')} 日落:${asString(sunset, '—')}`);
  }
  if (moonrise || moonset) {
    lines.push(`月出:${asString(moonrise, '—')} 月落:${asString(moonset, '—')}`);
  }
  return lines;
}

export function su28ModeCaption(
  params: QizhengParams | QizhengRecord | null | undefined,
  fields: QizhengRecord | null | undefined,
): string {
  const fDoubing = asRecord(asRecord(fields)?.doubingSu28);
  const raw =
    fDoubing && fDoubing.value !== undefined && fDoubing.value !== null
      ? fDoubing.value
      : asRecord(params)?.doubingSu28;
  const label = SU28_MODE_LABEL[Number(raw)];
  return label || '';
}

export function computationMethodCaption(): string {
  return '地心计算法';
}

function formatCoordNum(raw: unknown, pos: string, neg: string): string {
  if (raw === undefined || raw === null || raw === '') return '';
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return `${Math.abs(raw).toFixed(2)}°${raw < 0 ? neg : pos}`;
  }
  const s = String(raw).trim();
  const n = Number(s);
  if (s !== '' && Number.isFinite(n)) {
    return `${Math.abs(n).toFixed(2)}°${n < 0 ? neg : pos}`;
  }
  return s;
}

export function geoCaption(params: QizhengParams | QizhengRecord | null | undefined): string {
  const p = asRecord(params);
  if (!p) {
    return '';
  }
  const lonRaw = p.lon ?? p.gpsLon ?? p.longitude ?? '';
  const latRaw = p.lat ?? p.gpsLat ?? p.latitude ?? '';
  const lon = formatCoordNum(lonRaw, 'E', 'W');
  const lat = formatCoordNum(latRaw, 'N', 'S');
  if (!lon && !lat) {
    return '';
  }
  return `经:${lon} 纬:${lat}`;
}

export function normDeg(deg: number): number {
  let val = Number(deg);
  if (!Number.isFinite(val)) return 0;
  val %= 360;
  return val < 0 ? val + 360 : val;
}

export function polarPoint(radius: number, thetaDeg: number, cx = 0, cy = 0): { x: number; y: number } {
  const rad = (thetaDeg * Math.PI) / 180;
  return { x: cx + radius * Math.cos(rad), y: cy + radius * Math.sin(rad) };
}

export function annularSectorPath(
  inner: number, outer: number, startTheta: number, endTheta: number, cx = 0, cy = 0,
): string {
  const startOuter = polarPoint(outer, startTheta, cx, cy);
  const endOuter = polarPoint(outer, endTheta, cx, cy);
  const endInner = polarPoint(inner, endTheta, cx, cy);
  const startInner = polarPoint(inner, startTheta, cx, cy);
  const largeArc = Math.abs(endTheta - startTheta) > 180 ? 1 : 0;
  const sweep = endTheta > startTheta ? 1 : 0;
  return [
    `M ${startOuter.x.toFixed(1)} ${startOuter.y.toFixed(1)}`,
    `A ${outer} ${outer} 0 ${largeArc} ${sweep} ${endOuter.x.toFixed(1)} ${endOuter.y.toFixed(1)}`,
    `L ${endInner.x.toFixed(1)} ${endInner.y.toFixed(1)}`,
    `A ${inner} ${inner} 0 ${largeArc} ${sweep ? 0 : 1} ${startInner.x.toFixed(1)} ${startInner.y.toFixed(1)}`,
    'Z',
  ].join(' ');
}

export const MOIRA_COLORS = {
  bg: 'var(--moira-bg)',
  ink: 'var(--moira-ink)',
  green: 'var(--moira-green)',
  red: 'var(--moira-red)',
  blue: 'var(--moira-blue)',
  nowMark: 'var(--moira-now-mark)',
} as const;

export function cleanWheelText(text: unknown): string {
  return `${text || ''}`.replace(/\s+/g, '');
}

export function tangentRotate(theta: number): number {
  let rotate = theta + 90;
  if (rotate > 90 || rotate < -90) rotate += 180;
  return rotate;
}

export function uprightTangentRotate(theta: number): number {
  let r = (((theta + 90) % 360) + 360) % 360;
  if (r > 180) r -= 360;
  if (r > 90) r -= 180;
  else if (r <= -90) r += 180;
  return r;
}

export function inwardRingText(text: string, radius: number, theta: number, opt: { size?: number; color?: string; weight?: number | string } = {}) {
  const p = polarPoint(radius, theta);
  return (
    <text x={p.x} y={p.y} fill={opt.color || MOIRA_COLORS.ink} fontSize={opt.size || 18} fontWeight={opt.weight || 600}
      textAnchor="middle" dominantBaseline="central" transform={`rotate(${theta + 90} ${p.x} ${p.y})`} pointerEvents="none">
      {text}
    </text>
  );
}

export function horizontalRingText(text: string, radius: number, theta: number, opt: { color?: string; size?: number; weight?: number | string; upright?: boolean } = {}) {
  const p = polarPoint(radius, theta);
  return (
    <text x={p.x} y={p.y} fill={opt.color || MOIRA_COLORS.ink} fontSize={opt.size || 22} fontWeight={opt.weight || 400}
      textAnchor="middle" dominantBaseline="central" transform={opt.upright ? undefined : `rotate(${tangentRotate(theta)} ${p.x} ${p.y})`} pointerEvents="none">
      {text}
    </text>
  );
}

export function pairedRadialText(
  text: string, theta: number, inner: number, outer: number,
  opt: { size?: number; primaryColor?: string; secondaryColor?: string; color?: string; weight?: number | string; outerFirst?: boolean } = {},
) {
  const chars = Array.from(cleanWheelText(text));
  if (!chars.length) return null;
  const band = Math.max(1, outer - inner);
  const first = chars[0] || '';
  const second = chars.slice(1).join('');
  const outerFirst = opt.outerFirst !== false;
  const items = outerFirst
    ? [
        { key: 'outer', value: first, radius: inner + band * 0.68, fill: opt.primaryColor || opt.color || MOIRA_COLORS.ink },
        { key: 'inner', value: second, radius: inner + band * 0.34, fill: opt.secondaryColor || opt.color || MOIRA_COLORS.ink },
      ]
    : [
        { key: 'inner', value: first, radius: inner + band * 0.35, fill: opt.color || MOIRA_COLORS.ink },
        { key: 'outer', value: second, radius: inner + band * 0.72, fill: opt.color || MOIRA_COLORS.ink },
      ];
  return (
    <g className={outerFirst ? 'moira-paired-radial-text' : undefined} pointerEvents="none">
      {items.filter((item) => item.value).map((item) => {
        const p = polarPoint(item.radius, theta);
        return (
          <text key={`${text}-${item.key}-${theta}`} x={p.x} y={p.y} fill={item.fill}
            fontSize={opt.size || 22} fontWeight={opt.weight || 600} textAnchor="middle" dominantBaseline="central" pointerEvents="none">
            {item.value}
          </text>
        );
      })}
    </g>
  );
}

export function radialStackText(
  text: string, theta: number, inner: number, outer: number,
  opt: { size?: number; step?: number; color?: string; weight?: number | string; opacity?: number; fromInner?: boolean } = {},
) {
  const chars = Array.from(cleanWheelText(text));
  if (!chars.length) return null;
  const size = opt.size || 24;
  const fill = opt.color || MOIRA_COLORS.green;
  const weight = opt.weight || 600;
  const opacity = opt.opacity === undefined ? 1 : opt.opacity;
  if (opt.fromInner) {
    const step = (outer - inner) / Math.max(1, chars.length);
    return chars.map((ch, idx) => {
      const p = polarPoint(inner + (idx + 0.5) * step, theta);
      return (
        <text key={`${text}-${theta}-${idx}`} x={p.x} y={p.y} fill={fill} fontSize={size} fontWeight={weight}
          textAnchor="middle" dominantBaseline="central" opacity={opacity} pointerEvents="none">
          {ch}
        </text>
      );
    });
  }
  const step = opt.step || size * 1.04;
  const usableOuter = outer - size * 0.5;
  const usableInner = inner + size * 0.5;
  const start = Math.min(usableOuter, (usableInner + usableOuter + (chars.length - 1) * step) / 2);
  return chars.map((ch, idx) => {
    const p = polarPoint(start - idx * step, theta);
    return (
      <text key={`${text}-${theta}-${idx}`} x={p.x} y={p.y} fill={fill} fontSize={size} fontWeight={weight}
        textAnchor="middle" dominantBaseline="central" opacity={opacity} pointerEvents="none">
        {ch}
      </text>
    );
  });
}

export function radialLineSvg(
  theta: number, inner: number, outer: number,
  opt: { color?: string; stroke?: string; width?: number; opacity?: number; dash?: string } = {},
  cx = 0, cy = 0,
) {
  const a = polarPoint(inner, theta, cx, cy);
  const b = polarPoint(outer, theta, cx, cy);
  return (
    <line
      x1={a.x} y1={a.y} x2={b.x} y2={b.y}
      stroke={opt.stroke || opt.color || 'var(--moira-ink)'}
      strokeWidth={opt.width || 1}
      opacity={opt.opacity === undefined ? 1 : opt.opacity}
      strokeDasharray={opt.dash || undefined}
    />
  );
}
