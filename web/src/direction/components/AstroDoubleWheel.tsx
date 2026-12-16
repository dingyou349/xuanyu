import React, { useId, useMemo } from 'react';
import { ASP_COLORS, splitDeg } from '../../renderers/astro/astroConstants';
import {
  astroWheelPalette,
  astroWheelPlanetGlyph,
  astroWheelSign,
  ASTRO_WHEEL_TEXT_FONT,
} from '../../renderers/astro/astroWheelPresentation';
import { useAstroWheelAppearance } from '../../renderers/astro/useAstroWheelAppearance';
import { AstroWheelToolbar } from '../../renderers/astro/AstroWheelToolbar';
import type { AstroElementKey } from '../../renderers/astro/astroWheelPalettes';
import { ASTRO_FULL_HOUSE_SYSTEMS } from '../../renderers/astroSettings/astroOriginalSettingsOptions';
import { declusterPlanets, toCoord, CX, CY } from '../../renderers/astro/astroWheelMath';
import {
  asRecord,
  asString,
  extractChartParams,
  extractRawChart,
  type AstroHouseCusp,
  type AstroPointObject,
  type DirectionChartLike,
  type DirectionParamsLike,
} from '../directionTypes';
import {
  DoubleWheelPlanetTrack,
  DoubleWheelZodiacAndHouses,
  R_HOUSE_IN,
  R_NATAL_IN,
  R_PROG_IN,
  R_SIGN_IN,
  R_SIGN_OUT,
  type DoubleWheelPlanetItem,
} from './AstroDoubleWheelTrack';

export interface AstroDoubleWheelProps {
  natalChart: DirectionChartLike;
  dirChart: DirectionChartLike;
  mode: 'sidereal' | 'tropical';
  chartParams?: DirectionParamsLike;
  /** 无障碍与测试可定位标签（默认"双轮对比盘"） */
  ariaLabel?: string;
}

const MAJOR_IDS = new Set([
  'Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn',
  'Uranus', 'Neptune', 'Pluto', 'North Node', 'South Node', 'Chiron', 'Asc', 'MC',
]);

function convertLonToStr(degree: unknown): string {
  if (degree === undefined || degree === null || degree === '') return '';
  const v = parseFloat(String(degree));
  if (!Number.isFinite(v)) return String(degree);
  const dir = v < 0 ? 'w' : 'e';
  const abs = Math.abs(v);
  const d = Math.floor(abs);
  const m = Math.floor((abs - d) * 60);
  return `${d}${dir}${m >= 10 ? m : '0' + m}`;
}

function convertLatToStr(degree: unknown): string {
  if (degree === undefined || degree === null || degree === '') return '';
  const v = parseFloat(String(degree));
  if (!Number.isFinite(v)) return String(degree);
  const dir = v < 0 ? 's' : 'n';
  const abs = Math.abs(v);
  const d = Math.floor(abs);
  const m = Math.floor((abs - d) * 60);
  return `${d}${dir}${m >= 10 ? m : '0' + m}`;
}

function resolveHouseSystemName(hsys: unknown): string {
  const found = ASTRO_FULL_HOUSE_SYSTEMS.find((system) => String(system.value) === String(hsys ?? 1));
  if (found) return found.label.split(' (')[0];
  return typeof hsys === 'string' && hsys ? hsys : '未知宫制';
}

export function AstroDoubleWheel({
  natalChart,
  dirChart,
  mode,
  chartParams,
  ariaLabel = '双轮对比盘',
}: AstroDoubleWheelProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const { visualStyle, palette: mineralPalette, isAstrolabe } = useAstroWheelAppearance();
  const basePalette = astroWheelPalette();
  const palette = isAstrolabe
    ? {
        ...basePalette,
        wheelBg: mineralPalette.discEdge,
        centerDisc: mineralPalette.innerSkyCenter,
        ringStroke: mineralPalette.ringStroke,
        ringStrokeSubtle: mineralPalette.ringSubtle,
        houseNum: mineralPalette.houseNum,
        degText: mineralPalette.textPrimary,
        minText: mineralPalette.textMuted,
        retroColor: mineralPalette.retroColor,
        horizonAxis: mineralPalette.horizonAxis,
        meridianAxis: mineralPalette.meridianAxis,
      }
    : basePalette;

  const signElementColor = (lon: number, fallback: string) => {
    if (!isAstrolabe) return fallback;
    const sign = astroWheelSign(lon);
    return mineralPalette.elements[(sign.element || 'fire') as AstroElementKey];
  };

  const extracted = extractChartParams(natalChart);
  const p = Object.keys(extracted).length > 0 ? extracted : asRecord(chartParams);
  const natalRaw = extractRawChart(natalChart) || {};
  const dirRaw = extractRawChart(dirChart) || {};

  const name = asString(p.name);
  const pos = asString(p.pos || p.city);
  const lonStr = convertLonToStr(p.lon ?? p.longitude);
  const latStr = convertLatToStr(p.lat ?? p.latitude);
  const birthStr = String(p.birth || `${p.date || ''} ${p.time || ''}`).trim();
  const zoneStr = String(p.zone || '+08:00');
  const isDiurnal = Boolean(natalRaw.isDiurnal ?? p.isDiurnal ?? true);
  const hsysLabel = resolveHouseSystemName(p.hsys);

  const natalObjects: AstroPointObject[] = Array.isArray(natalRaw.objects) ? natalRaw.objects : [];
  const dirObjects: AstroPointObject[] = Array.isArray(dirRaw.objects) ? dirRaw.objects : [];
  const houses: AstroHouseCusp[] = Array.isArray(natalRaw.houses) ? natalRaw.houses : [];

  const ascObj = natalObjects.find(
    (o) => o && (o.id === 'Asc' || o.id === 'ASC' || o.id === 'Ascendant' || o.name === 'Asc'),
  );
  const house1 =
    houses.find((h) => h && (h.id === 'House1' || h.id === 'house1' || h.num === 1 || h.house === 1)) || houses[0];

  const ascLon: number =
    typeof ascObj?.lon === 'number'
      ? ascObj.lon
      : typeof house1?.lon === 'number'
        ? house1.lon
        : 0;

  const toTrackPlanets = (objects: AstroPointObject[]): DoubleWheelPlanetItem[] => {
    const list = objects
      .filter((o): o is AstroPointObject & { id: string; lon: number } => Boolean(o && typeof o.lon === 'number' && typeof o.id === 'string' && MAJOR_IDS.has(o.id)))
      .map((o) => {
        const signLon = typeof o.signlon === 'number' ? o.signlon : o.lon % 30;
        const [deg, min] = splitDeg(signLon);
        return {
          id: o.id,
          lon: o.lon,
          deg,
          min,
          retrograde: Boolean(o.retrograde),
          speed: typeof o.speed === 'number' ? o.speed : undefined,
          symbol: astroWheelPlanetGlyph(o.id),
          color: signElementColor(o.lon, astroWheelSign(o.lon).color),
        };
      });
    return declusterPlanets(list, 9) as DoubleWheelPlanetItem[];
  };

  const progressedPlanets = useMemo(() => toTrackPlanets(dirObjects), [dirObjects, isAstrolabe, mineralPalette]);
  const natalPlanets = useMemo(() => toTrackPlanets(natalObjects), [natalObjects, isAstrolabe, mineralPalette]);

  const aspectLines = useMemo(() => {
    const chords: Array<{ x1: number; y1: number; x2: number; y2: number; color: string; aspect: number }> = [];
    const corePlanets = natalPlanets.filter((item) =>
      ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto'].includes(item.id),
    );
    const aspectDefs = [
      { deg: 0, orb: 5, color: isAstrolabe ? mineralPalette.aspects[0] : ASP_COLORS[0] },
      { deg: 60, orb: 3.5, color: isAstrolabe ? mineralPalette.aspects[60] : ASP_COLORS[60] },
      { deg: 90, orb: 5, color: isAstrolabe ? mineralPalette.aspects[90] : ASP_COLORS[90] },
      { deg: 120, orb: 5, color: isAstrolabe ? mineralPalette.aspects[120] : ASP_COLORS[120] },
      { deg: 180, orb: 5, color: isAstrolabe ? mineralPalette.aspects[180] : ASP_COLORS[180] },
    ];
    for (let i = 0; i < corePlanets.length; i++) {
      for (let j = i + 1; j < corePlanets.length; j++) {
        const p1 = corePlanets[i];
        const p2 = corePlanets[j];
        const diff = Math.abs(p1.lon - p2.lon) % 360;
        const angle = diff > 180 ? 360 - diff : diff;
        for (const def of aspectDefs) {
          if (Math.abs(angle - def.deg) <= def.orb) {
            const pt1 = toCoord(p1.lon, R_HOUSE_IN - 4, ascLon);
            const pt2 = toCoord(p2.lon, R_HOUSE_IN - 4, ascLon);
            chords.push({ x1: pt1.x, y1: pt1.y, x2: pt2.x, y2: pt2.y, color: def.color, aspect: def.deg });
            break;
          }
        }
      }
    }
    return chords;
  }, [natalPlanets, ascLon, isAstrolabe, mineralPalette]);

  const sectorPath = (from: number, to: number, outer: number, inner: number) => {
    const a = toCoord(from, outer, ascLon);
    const b = toCoord(to, outer, ascLon);
    const c = toCoord(to, inner, ascLon);
    const d = toCoord(from, inner, ascLon);
    const large = (to - from + 360) % 360 > 180 ? 1 : 0;
    return `M ${a.x} ${a.y} A ${outer} ${outer} 0 ${large} 0 ${b.x} ${b.y} L ${c.x} ${c.y} A ${inner} ${inner} 0 ${large} 1 ${d.x} ${d.y} Z`;
  };

  return (
    <div
      className="pc-astro-wheel-container"
      data-wheel-visual={visualStyle}
      data-astrolabe-palette={mineralPalette.id}
      style={{
        position: 'relative', width: '100%', height: '100%', minHeight: '480px',
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        background: palette.wheelBg, borderRadius: 'var(--xy-radius-md)',
        border: `1px solid ${isAstrolabe ? mineralPalette.ringStroke : 'var(--xy-border)'}`,
        overflow: 'hidden', boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          position: 'absolute', top: 14, left: 16, zIndex: 10, pointerEvents: 'none',
          fontFamily: ASTRO_WHEEL_TEXT_FONT, fontSize: '12px', lineHeight: '1.6',
          color: isAstrolabe ? mineralPalette.textMuted : 'var(--xy-text-muted)',
          textAlign: 'left', userSelect: 'none',
        }}
      >
        {name && <div style={{ color: isAstrolabe ? mineralPalette.textPrimary : 'var(--xy-text)', fontWeight: 600, fontSize: '13px' }}>{name}</div>}
        {pos && <div>{pos}</div>}
        <div>经度: {lonStr || '—'}, 纬度: {latStr || '—'}</div>
        <div>{birthStr || '—'}</div>
        <div>时区: {zoneStr}, {isDiurnal ? '日生盘' : '夜生盘'}</div>
        <div style={{ color: isAstrolabe ? mineralPalette.focusRing : 'var(--xy-accent)' }}>
          {mode === 'sidereal' ? '恒星黄道' : '回归黄道'}, {hsysLabel}
        </div>
      </div>

      <svg
        role="img"
        aria-label={ariaLabel}
        viewBox="0 0 800 800"
        style={{ width: '100%', height: '100%', maxHeight: '100%', aspectRatio: '1 / 1', display: 'block', margin: '0 auto' }}
      >
        {isAstrolabe && (
          <defs>
            <radialGradient id={`dw-disc-${uid}`} cx="50%" cy="46%" r="54%">
              <stop offset="0%" stopColor={mineralPalette.discCenter} />
              <stop offset="100%" stopColor={mineralPalette.discEdge} />
            </radialGradient>
            <radialGradient id={`dw-sky-${uid}`} cx="50%" cy="46%" r="54%">
              <stop offset="0%" stopColor={mineralPalette.innerSkyCenter} />
              <stop offset="100%" stopColor={mineralPalette.innerSkyEdge} />
            </radialGradient>
          </defs>
        )}
        {isAstrolabe && <circle cx={CX} cy={CY} r={R_SIGN_OUT} fill={`url(#dw-disc-${uid})`} stroke="none" />}
        <circle cx={CX} cy={CY} r={R_SIGN_OUT} fill="none" stroke={isAstrolabe ? mineralPalette.outerRim : palette.ringStroke} strokeWidth="1.5" opacity="0.88" />
        <circle cx={CX} cy={CY} r={R_SIGN_IN} fill="none" stroke={palette.ringStroke} strokeWidth="1.2" opacity="0.78" />
        <circle cx={CX} cy={CY} r={R_PROG_IN} fill="none" stroke={palette.ringStrokeSubtle} strokeWidth="0.9" />
        <circle cx={CX} cy={CY} r={R_NATAL_IN} fill="none" stroke={palette.ringStrokeSubtle} strokeWidth="0.9" />
        <circle cx={CX} cy={CY} r={R_HOUSE_IN} fill={isAstrolabe ? `url(#dw-sky-${uid})` : palette.centerDisc} stroke={palette.ringStroke} strokeWidth="1.2" opacity="0.95" />

        <DoubleWheelZodiacAndHouses
          houses={houses}
          ascLon={ascLon}
          isAstrolabe={isAstrolabe}
          mineralElements={mineralPalette.elements}
          elementBandOpacity={mineralPalette.elementBandOpacity}
          tickMid={mineralPalette.tickMid}
          palette={palette}
          sectorPath={sectorPath}
        />

        {aspectLines.map((l, i) => (
          <line key={`aspect-${i}`} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke={l.color} strokeWidth={l.aspect === 180 || l.aspect === 90 ? 1.3 : 1.0} opacity="0.75" />
        ))}

        <DoubleWheelPlanetTrack
          planets={progressedPlanets} ascLon={ascLon} chartTag="progressed" keyPrefix="prog"
          eclipticRadius={R_SIGN_IN} leaderRadius={318} glyphRadius={302} degRadius={283}
          glyphSize={17} fallbackFontSize="16" degFontSize="9.5" degOffset={5.2} signSize={9.5}
          retroOffset={21} retroSize={8.5} palette={palette}
        />

        <DoubleWheelPlanetTrack
          planets={natalPlanets} ascLon={ascLon} chartTag="natal" keyPrefix="natal"
          eclipticRadius={R_PROG_IN} leaderRadius={248} glyphRadius={232} degRadius={214}
          glyphSize={16} fallbackFontSize="15" degFontSize="9" degOffset={5} signSize={9}
          retroOffset={20} retroSize={8} palette={palette}
        />
      </svg>
      <AstroWheelToolbar className="astro-double-wheel-tools" ariaLabel="推运双轮样式控制" />
    </div>
  );
}
