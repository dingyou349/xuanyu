import React, { useMemo } from 'react';
import {
  ZODIAC_SIGNS,
  ASP_COLORS,
  ASTRO_GLYPHS,
  splitDeg,
} from '../../renderers/astro/astroConstants';
import {astroWheelPalette, astroWheelPlanetGlyph, astroWheelSign, ASTRO_WHEEL_GLYPH_FONT, ASTRO_WHEEL_TEXT_FONT} from '../../renderers/astro/astroWheelPresentation';
import { ASTRO_FULL_HOUSE_SYSTEMS } from '../../renderers/astroSettings/astroOriginalSettingsOptions';
import {
  declusterPlanets,
  toCoord,
  CX,
  CY,
} from '../../renderers/astro/astroWheelMath';

export interface AstroDoubleWheelProps {
  natalChart: any;
  dirChart: any;
  mode: 'sidereal' | 'tropical';
  chartParams?: any;
  /** 无障碍与测试可定位标签（默认"双轮对比盘"） */
  ariaLabel?: string;
}

export function convertLonToStr(degree: number | string | undefined): string {
  if (degree === undefined || degree === null || degree === '') return '';
  const v = parseFloat(String(degree));
  if (!Number.isFinite(v)) return String(degree);
  const dir = v < 0 ? 'w' : 'e';
  const abs = Math.abs(v);
  const d = Math.floor(abs);
  const m = Math.floor((abs - d) * 60);
  return `${d}${dir}${m >= 10 ? m : '0' + m}`;
}

export function convertLatToStr(degree: number | string | undefined): string {
  if (degree === undefined || degree === null || degree === '') return '';
  const v = parseFloat(String(degree));
  if (!Number.isFinite(v)) return String(degree);
  const dir = v < 0 ? 's' : 'n';
  const abs = Math.abs(v);
  const d = Math.floor(abs);
  const m = Math.floor((abs - d) * 60);
  return `${d}${dir}${m >= 10 ? m : '0' + m}`;
}

function resolveHouseSystemName(hsys: any): string {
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
  const palette = astroWheelPalette();
  // Extract parameters for top-left metadata overlay
  const p = natalChart?.params || natalChart?.result?.params || chartParams || {};
  const natalRaw = natalChart?.result?.chart || natalChart?.chart || {};
  const dirRaw = dirChart?.result?.chart || dirChart?.chart || {};

  const name = p.name || '';
  const pos = p.pos || p.city || '';
  const lonStr = convertLonToStr(p.lon ?? p.longitude);
  const latStr = convertLatToStr(p.lat ?? p.latitude);
  const birthStr = String(p.birth || `${p.date || ''} ${p.time || ''}`).trim();
  const zoneStr = String(p.zone || '+08:00');
  const isDiurnal = Boolean(natalRaw.isDiurnal ?? p.isDiurnal ?? true);
  const hsysLabel = resolveHouseSystemName(p.hsys);

  // Ascendant anchor (inner natal Ascendant on 180° / 9 o'clock)
  const natalObjects: any[] = Array.isArray(natalRaw.objects) ? natalRaw.objects : [];
  const dirObjects: any[] = Array.isArray(dirRaw.objects) ? dirRaw.objects : [];
  const houses: any[] = Array.isArray(natalRaw.houses) ? natalRaw.houses : [];

  const ascObj = natalObjects.find(
    (o) => o && (o.id === 'Asc' || o.id === 'ASC' || o.id === 'Ascendant' || o.name === 'Asc')
  );
  const house1 = houses.find(
    (h) => h && (h.id === 'House1' || h.id === 'house1' || h.num === 1 || h.house === 1)
  ) || houses[0];

  const ascLon: number =
    typeof ascObj?.lon === 'number'
      ? ascObj.lon
      : typeof house1?.lon === 'number'
      ? house1.lon
      : 0;

  // Wheel dimensions
  const R_CUSP_NUM = 385;
  const R_SIGN_OUT = 370;
  const R_SIGN_IN = 338;
  const R_PROG_IN = 265;
  const R_NATAL_IN = 195;
  const R_HOUSE_IN = 150;

  // Filter and decluster progressed planets
  const majorIds = new Set([
    'Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn',
    'Uranus', 'Neptune', 'Pluto', 'North Node', 'South Node', 'Chiron',
    'Asc', 'MC'
  ]);

  const progressedPlanets = useMemo(() => {
    const list = dirObjects
      .filter((o) => o && typeof o.lon === 'number' && majorIds.has(o.id))
      .map((o) => {
        const [deg, min] = splitDeg(o.signlon ?? (o.lon % 30));
        return {
          ...o,
          deg,
          min,
          symbol: astroWheelPlanetGlyph(o.id),
          color: astroWheelSign(o.lon).color,
        };
      });
    return declusterPlanets(list, 9);
  }, [dirObjects]);

  // Filter and decluster natal planets
  const natalPlanets = useMemo(() => {
    const list = natalObjects
      .filter((o) => o && typeof o.lon === 'number' && majorIds.has(o.id))
      .map((o) => {
        const [deg, min] = splitDeg(o.signlon ?? (o.lon % 30));
        return {
          ...o,
          deg,
          min,
          symbol: astroWheelPlanetGlyph(o.id),
          color: astroWheelSign(o.lon).color,
        };
      });
    return declusterPlanets(list, 9);
  }, [natalObjects]);

  // Natal aspect lines in the center circle
  const aspectLines = useMemo(() => {
    const chords: Array<{ x1: number; y1: number; x2: number; y2: number; color: string; aspect: number }> = [];
    const corePlanets = natalPlanets.filter(
      (p) => ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto'].includes(p.id)
    );

    const aspectDefs = [
      { deg: 0, orb: 5, color: ASP_COLORS[0] },
      { deg: 60, orb: 3.5, color: ASP_COLORS[60] },
      { deg: 90, orb: 5, color: ASP_COLORS[90] },
      { deg: 120, orb: 5, color: ASP_COLORS[120] },
      { deg: 180, orb: 5, color: ASP_COLORS[180] },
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
            chords.push({
              x1: pt1.x,
              y1: pt1.y,
              x2: pt2.x,
              y2: pt2.y,
              color: def.color,
              aspect: def.deg,
            });
            break;
          }
        }
      }
    }
    return chords;
  }, [natalPlanets, ascLon]);

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        minHeight: '480px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: palette.wheelBg,
        borderRadius: '8px',
        border: '1px solid rgba(255, 255, 255, 0.08)',
        overflow: 'hidden',
        boxSizing: 'border-box',
      }}
    >
      {/* Top-Left Metadata Text (星阙端一致元数据回显) */}
      <div
        style={{
          position: 'absolute',
          top: 14,
          left: 16,
          zIndex: 10,
          pointerEvents: 'none',
          fontFamily: '"PingFang SC", "Microsoft YaHei", -apple-system, sans-serif',
          fontSize: '12px',
          lineHeight: '1.6',
          color: '#94a3b8',
          textAlign: 'left',
          userSelect: 'none',
        }}
      >
        {name && <div style={{ color: '#f8fafc', fontWeight: 600, fontSize: '13px' }}>{name}</div>}
        {pos && <div>{pos}</div>}
        <div>经度: {lonStr || '—'}, 纬度: {latStr || '—'}</div>
        <div>{birthStr || '—'}</div>
        <div>时区: {zoneStr}, {isDiurnal ? '日生盘' : '夜生盘'}</div>
        <div style={{ color: 'var(--gold-primary)' }}>
          {mode === 'sidereal' ? '恒星黄道' : '回归黄道'}, {hsysLabel}
        </div>
      </div>

      {/* SVG Dual Wheel */}
      <svg
        role="img"
        aria-label={ariaLabel}
        viewBox="0 0 800 800"
        style={{
          width: '100%',
          height: '100%',
          maxHeight: '100%',
          aspectRatio: '1 / 1',
          display: 'block',
          margin: '0 auto',
        }}
      >
        {/* 1. Outermost rim circles */}
        <circle cx={CX} cy={CY} r={R_SIGN_OUT} fill="none" stroke={palette.ringStroke} strokeWidth="1.5" opacity="0.85" />
        <circle cx={CX} cy={CY} r={R_SIGN_IN} fill="none" stroke={palette.ringStroke} strokeWidth="1.2" opacity="0.75" />
        <circle cx={CX} cy={CY} r={R_PROG_IN} fill="none" stroke={palette.ringStrokeSubtle} strokeWidth="0.8" />
        <circle cx={CX} cy={CY} r={R_NATAL_IN} fill="none" stroke={palette.ringStrokeSubtle} strokeWidth="0.8" />
        <circle cx={CX} cy={CY} r={R_HOUSE_IN} fill={palette.centerDisc} stroke={palette.ringStroke} strokeWidth="1.2" opacity="0.9" />

        {/* 2. Zodiac Sign Band & Outer Degrees */}
        {ZODIAC_SIGNS.map((s, idx) => {
          const startDeg = idx * 30;
          const midDeg = startDeg + 15;
          const p1 = toCoord(startDeg, R_SIGN_IN, ascLon);
          const p2 = toCoord(startDeg, R_SIGN_OUT, ascLon);
          const pMid = toCoord(midDeg, (R_SIGN_OUT + R_SIGN_IN) / 2, ascLon);

          return (
            <g key={s.id}>
              {/* Divider line between signs */}
              <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke={palette.ringStrokeSubtle} strokeWidth="0.8" />

              {/* 10° & 20° sub ticks */}
              {[10, 20].map((sub) => {
                const subP1 = toCoord(startDeg + sub, R_SIGN_IN, ascLon);
                const subP2 = toCoord(startDeg + sub, R_SIGN_IN + 6, ascLon);
                return (
                  <line
                    key={sub}
                    x1={subP1.x}
                    y1={subP1.y}
                    x2={subP2.x}
                    y2={subP2.y}
                    stroke={palette.ringStrokeSubtle}
                    strokeWidth="0.5"
                  />
                );
              })}

              {/* Sign glyph */}
              <text
                x={pMid.x}
                y={pMid.y}
                fill={s.color}
                fontSize="17"
                fontWeight="bold"
                fontFamily={ASTRO_WHEEL_GLYPH_FONT}
                textAnchor="middle"
                dominantBaseline="central"
              >
                {s.glyph}
              </text>
            </g>
          );
        })}

        {/* 3. House Cusp Degrees on outer rim (24° 34', 19° 12' ...) */}
        {houses.map((h, i) => {
          if (typeof h.lon !== 'number') return null;
          const pt = toCoord(h.lon, R_CUSP_NUM, ascLon);
          const [deg, min] = splitDeg(h.lon % 30);
          return (
            <text
              key={`cusp-deg-${i}`}
              x={pt.x}
              y={pt.y}
              fontSize="10"
              fontFamily={ASTRO_WHEEL_TEXT_FONT}
              fontWeight="500"
              fill={palette.degText}
              textAnchor="middle"
              dominantBaseline="central"
              opacity="0.9"
            >
              {deg}°{min < 10 ? `0${min}` : min}'
            </text>
          );
        })}

        {/* 4. 12 House Lines & House Numbers */}
        {houses.map((h, i) => {
          if (typeof h.lon !== 'number') return null;
          const isHouse1 = i === 0 || h.id === 'House1' || h.num === 1;
          const isHouse10 = i === 9 || h.id === 'House10' || h.num === 10;
          const isHouse7 = i === 6 || h.id === 'House7' || h.num === 7;
          const isHouse4 = i === 3 || h.id === 'House4' || h.num === 4;
          const isAxis = isHouse1 || isHouse10 || isHouse7 || isHouse4;

          const pInner = toCoord(h.lon, R_HOUSE_IN, ascLon);
          const pOuter = toCoord(h.lon, isAxis ? R_SIGN_OUT : R_SIGN_IN, ascLon);

          // House number position (midpoint between this cusp and next cusp)
          const nextH = houses[(i + 1) % houses.length];
          let midLon = h.lon + (((nextH?.lon ?? (h.lon + 30)) - h.lon + 360) % 360) / 2;
          const pNum = toCoord(midLon, 172, ascLon);

          return (
            <g key={`house-${h.id || i}`}>
              <line
                x1={pInner.x}
                y1={pInner.y}
                x2={pOuter.x}
                y2={pOuter.y}
                stroke={isAxis ? palette.ringStroke : palette.ringStrokeSubtle}
                strokeWidth={isHouse1 ? 2.0 : isAxis ? 1.5 : 0.8}
                strokeDasharray={isAxis ? undefined : '3 2'}
              />
              <text
                x={pNum.x}
                y={pNum.y}
                fontSize="12"
                fontWeight={isAxis ? 'bold' : 'normal'}
                fill={isAxis ? palette.degText : palette.houseNum}
                textAnchor="middle"
                dominantBaseline="central"
              >
                {i + 1}
              </text>
            </g>
          );
        })}

        {/* 5. Center Aspect Lines */}
        {aspectLines.map((l, i) => (
          <line
            key={`aspect-${i}`}
            x1={l.x1}
            y1={l.y1}
            x2={l.x2}
            y2={l.y2}
            stroke={l.color}
            strokeWidth={l.aspect === 180 || l.aspect === 90 ? 1.3 : 1.0}
            opacity="0.75"
          />
        ))}

        {/* 6. Progressed Planets (Outer Track, R ~ 300) */}
        {progressedPlanets.map((p, i) => {
          const ptEcliptic = toCoord(p.lon, R_SIGN_IN, ascLon);
          const ptLeader = toCoord(p.poslon, 318, ascLon);
          const ptGlyph = toCoord(p.poslon, 302, ascLon);
          const ptDeg = toCoord(p.poslon, 283, ascLon);

          return (
            <g key={`prog-${p.id}-${i}`} data-chart="progressed" data-body={p.id}>
              {/* Ecliptic tick */}
              <circle cx={ptEcliptic.x} cy={ptEcliptic.y} r="2" fill={p.color} />
              {/* Leader line */}
              <line
                x1={ptEcliptic.x}
                y1={ptEcliptic.y}
                x2={ptLeader.x}
                y2={ptLeader.y}
                stroke={p.color}
                strokeWidth="0.7"
              />
              {/* Planet Glyph */}
              <text
                x={ptGlyph.x}
                y={ptGlyph.y}
                fill={p.color}
                fontSize="16"
                fontWeight="bold"
                fontFamily={ASTRO_WHEEL_GLYPH_FONT}
                textAnchor="middle"
                dominantBaseline="central"
              >
                {p.symbol}
              </text>
              {/* Degrees and Retrograde */}
              <text
                x={ptDeg.x}
                y={ptDeg.y}
                fill={palette.degText}
                fontSize="9.5"
                fontFamily={ASTRO_WHEEL_TEXT_FONT}
                textAnchor="middle"
                dominantBaseline="central"
              >
                {p.deg}°<tspan fill={p.color} fontFamily={ASTRO_WHEEL_GLYPH_FONT}>{astroWheelSign(p.lon).glyph}</tspan><tspan fill={palette.minText}>{p.min < 10 ? `0${p.min}` : p.min}'</tspan>
                {p.retrograde || (typeof p.speed === 'number' && p.speed < 0) ? (
                  <tspan fill={palette.retroColor} fontFamily={ASTRO_WHEEL_GLYPH_FONT} fontWeight="bold"> {ASTRO_GLYPHS.retrograde}</tspan>
                ) : null}
              </text>
            </g>
          );
        })}

        {/* 7. Natal Planets (Inner Track, R ~ 230) */}
        {natalPlanets.map((p, i) => {
          const ptEcliptic = toCoord(p.lon, R_PROG_IN, ascLon);
          const ptLeader = toCoord(p.poslon, 248, ascLon);
          const ptGlyph = toCoord(p.poslon, 232, ascLon);
          const ptDeg = toCoord(p.poslon, 214, ascLon);

          return (
            <g key={`natal-${p.id}-${i}`} data-chart="natal" data-body={p.id}>
              {/* Ecliptic tick */}
              <circle cx={ptEcliptic.x} cy={ptEcliptic.y} r="2" fill={p.color} />
              {/* Leader line */}
              <line
                x1={ptEcliptic.x}
                y1={ptEcliptic.y}
                x2={ptLeader.x}
                y2={ptLeader.y}
                stroke={p.color}
                strokeWidth="0.7"
              />
              {/* Planet Glyph */}
              <text
                x={ptGlyph.x}
                y={ptGlyph.y}
                fill={p.color}
                fontSize="15"
                fontWeight="bold"
                fontFamily={ASTRO_WHEEL_GLYPH_FONT}
                textAnchor="middle"
                dominantBaseline="central"
              >
                {p.symbol}
              </text>
              {/* Degrees */}
              <text
                x={ptDeg.x}
                y={ptDeg.y}
                fill={palette.degText}
                fontSize="9"
                fontFamily={ASTRO_WHEEL_TEXT_FONT}
                textAnchor="middle"
                dominantBaseline="central"
              >
                {p.deg}°<tspan fill={p.color} fontFamily={ASTRO_WHEEL_GLYPH_FONT}>{astroWheelSign(p.lon).glyph}</tspan><tspan fill={palette.minText}>{p.min < 10 ? `0${p.min}` : p.min}'</tspan>
                {p.retrograde || (typeof p.speed === 'number' && p.speed < 0) ? (
                  <tspan fill={palette.retroColor} fontFamily={ASTRO_WHEEL_GLYPH_FONT} fontWeight="bold"> {ASTRO_GLYPHS.retrograde}</tspan>
                ) : null}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
