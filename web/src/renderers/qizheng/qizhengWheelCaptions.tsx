import React from 'react';
import { SU28_MODE_LABEL } from './qizhengConstants';

export function pickDeepValue(root: any, keys: string[]): any {
  const stack = [root];
  const visited = new Set();
  while (stack.length) {
    const cur = stack.shift();
    if (!cur || typeof cur !== 'object' || visited.has(cur)) {
      continue;
    }
    visited.add(cur);
    for (const key of Object.keys(cur)) {
      if (keys.includes(key) && cur[key] !== undefined && cur[key] !== null && cur[key] !== '') {
        return cur[key];
      }
      if (cur[key] && typeof cur[key] === 'object') {
        stack.push(cur[key]);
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

export function apparentSolarText(rootValue: any, chart: any): string {
  return (
    pickDeepValue(rootValue, ['apparentSolar', 'apparent_solar', 'apparentSolarTime', 'solarTime', 'trueSolarTime']) ||
    (chart && chart.nongli && chart.nongli.birth) ||
    ''
  );
}

export function lunarText(rootValue: any, chart: any): string {
  const nongli = (chart && chart.nongli) || (rootValue && rootValue.nongli) || {};
  return nongli.text || nongli.nongli || nongli.lunar || nongli.lunarText || '';
}

export function riseSetLines(rootValue: any): string[] {
  const sunrise = pickDeepValue(rootValue, ['sunrise', 'sunRise', 'sunriseTime', 'sunRiseTime', 'sun_rise', 'guolaoSunRiseTime']);
  const sunset = pickDeepValue(rootValue, ['sunset', 'sunSet', 'sunsetTime', 'sunSetTime', 'sun_set']);
  const moonrise = pickDeepValue(rootValue, ['moonrise', 'moonRise', 'moonriseTime', 'moonRiseTime', 'moon_rise']);
  const moonset = pickDeepValue(rootValue, ['moonset', 'moonSet', 'moonsetTime', 'moonSetTime', 'moon_set']);
  const lines: string[] = [];
  if (sunrise || sunset) {
    lines.push(`日出:${sunrise || '—'} 日落:${sunset || '—'}`);
  }
  if (moonrise || moonset) {
    lines.push(`月出:${moonrise || '—'} 月落:${moonset || '—'}`);
  }
  return lines;
}

export function su28ModeCaption(params: any, fields: any): string {
  const raw =
    fields && fields.doubingSu28 && fields.doubingSu28.value !== undefined && fields.doubingSu28.value !== null
      ? fields.doubingSu28.value
      : params
      ? params.doubingSu28
      : undefined;
  const label = SU28_MODE_LABEL[Number(raw)];
  return label || '';
}

export function computationMethodCaption(): string {
  return '地心计算法';
}

export function geoCaption(params: any): string {
  if (!params) {
    return '';
  }
  const lon = params.lon || params.gpsLon || params.longitude || '';
  const lat = params.lat || params.gpsLat || params.latitude || '';
  if (!lon && !lat) {
    return '';
  }
  return `经:${lon} 纬:${lat}`;
}
