import React from 'react';
import { ZODIAC_SIGNS, splitDeg } from '../../renderers/astro/astroConstants';
import {
  astroWheelSign,
  ASTRO_WHEEL_GLYPH_FONT,
  ASTRO_WHEEL_TEXT_FONT,
} from '../../renderers/astro/astroWheelPresentation';
import { AstrolabeSignGlyph } from '../../renderers/astro/astroGlyphVectors';
import { ZodiacSvgIcon } from '../../components/shared/ZodiacIcon';
import { hasPlanetGlyph, PlanetSvgIcon } from '../../components/shared/PlanetIcon';
import { MotionSvgIcon } from '../../components/shared/AspectIcon';
import type { AstroElementKey } from '../../renderers/astro/astroWheelPalettes';
import { toCoord } from '../../renderers/astro/astroWheelMath';
import type { AstroHouseCusp } from '../directionTypes';

export interface DoubleWheelPlanetItem {
  id: string;
  lon: number;
  poslon: number;
  deg: number;
  min: number;
  symbol: string;
  color: string;
  retrograde?: boolean;
  speed?: number;
}

export interface DoubleWheelPalette {
  ringStroke: string;
  ringStrokeSubtle: string;
  houseNum: string;
  degText: string;
  minText: string;
  retroColor: string;
}

export const R_CUSP_NUM = 385;
export const R_SIGN_OUT = 370;
export const R_SIGN_IN = 338;
export const R_PROG_IN = 265;
export const R_NATAL_IN = 195;
export const R_HOUSE_IN = 150;

export function DoubleWheelZodiacAndHouses({
  houses,
  ascLon,
  isAstrolabe,
  mineralElements,
  elementBandOpacity,
  tickMid,
  palette,
  sectorPath,
}: {
  houses: AstroHouseCusp[];
  ascLon: number;
  isAstrolabe: boolean;
  mineralElements: Record<AstroElementKey, string>;
  elementBandOpacity: number;
  tickMid: string;
  palette: DoubleWheelPalette;
  sectorPath: (from: number, to: number, outer: number, inner: number) => string;
}) {
  return (
    <>
      {ZODIAC_SIGNS.map((s, idx) => {
        const startDeg = idx * 30;
        const midDeg = startDeg + 15;
        const p1 = toCoord(startDeg, R_SIGN_IN, ascLon);
        const p2 = toCoord(startDeg, R_SIGN_OUT, ascLon);
        const pMid = toCoord(midDeg, (R_SIGN_OUT + R_SIGN_IN) / 2, ascLon);
        const elCol = isAstrolabe ? mineralElements[s.element as AstroElementKey] : s.color;
        return (
          <g key={s.id}>
            {isAstrolabe && (
              <path
                d={sectorPath(startDeg, startDeg + 30, R_SIGN_OUT, R_SIGN_IN)}
                fill={elCol}
                fillOpacity={elementBandOpacity}
                stroke="none"
              />
            )}
            <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke={palette.ringStrokeSubtle} strokeWidth="0.85" />
            {[10, 20].map((sub) => {
              const subP1 = toCoord(startDeg + sub, R_SIGN_IN, ascLon);
              const subP2 = toCoord(startDeg + sub, R_SIGN_IN + 6, ascLon);
              return (
                <line
                  key={sub}
                  x1={subP1.x} y1={subP1.y} x2={subP2.x} y2={subP2.y}
                  stroke={isAstrolabe ? tickMid : palette.ringStrokeSubtle}
                  strokeWidth="0.6"
                />
              );
            })}
            <AstrolabeSignGlyph signId={s.id} x={pMid.x} y={pMid.y} size={17.5} color={elCol} />
          </g>
        );
      })}

      {houses.map((h, i) => {
        if (typeof h.lon !== 'number') return null;
        const pt = toCoord(h.lon, R_CUSP_NUM, ascLon);
        const [deg, min] = splitDeg(h.lon % 30);
        return (
          <text
            key={`cusp-deg-${i}`}
            x={pt.x} y={pt.y} fontSize="10" fontFamily={ASTRO_WHEEL_TEXT_FONT} fontWeight="500"
            fill={palette.degText} textAnchor="middle" dominantBaseline="central" opacity="0.9"
          >
            {deg}°{min < 10 ? `0${min}` : min}'
          </text>
        );
      })}

      {houses.map((h, i) => {
        if (typeof h.lon !== 'number') return null;
        const houseNum = typeof h.num === 'number' ? h.num : undefined;
        const isHouse1 = i === 0 || h.id === 'House1' || houseNum === 1;
        const isHouse10 = i === 9 || h.id === 'House10' || houseNum === 10;
        const isHouse7 = i === 6 || h.id === 'House7' || houseNum === 7;
        const isHouse4 = i === 3 || h.id === 'House4' || houseNum === 4;
        const isAxis = isHouse1 || isHouse10 || isHouse7 || isHouse4;
        const pInner = toCoord(h.lon, R_HOUSE_IN, ascLon);
        const pOuter = toCoord(h.lon, isAxis ? R_SIGN_OUT : R_SIGN_IN, ascLon);
        const nextH = houses[(i + 1) % houses.length];
        const nextLon = typeof nextH?.lon === 'number' ? nextH.lon : h.lon + 30;
        const midLon = h.lon + ((nextLon - h.lon + 360) % 360) / 2;
        const pNum = toCoord(midLon, 172, ascLon);
        return (
          <g key={`house-${h.id || i}`}>
            <line
              x1={pInner.x} y1={pInner.y} x2={pOuter.x} y2={pOuter.y}
              stroke={isAxis ? palette.ringStroke : palette.ringStrokeSubtle}
              strokeWidth={isHouse1 ? 2.0 : isAxis ? 1.5 : 0.8}
              strokeDasharray={isAxis ? undefined : '3 2'}
            />
            <text
              x={pNum.x} y={pNum.y} fontSize="12" fontWeight={isAxis ? 'bold' : 'normal'}
              fill={isAxis ? palette.degText : palette.houseNum} textAnchor="middle" dominantBaseline="central"
            >
              {i + 1}
            </text>
          </g>
        );
      })}
    </>
  );
}

export function DoubleWheelPlanetTrack({
  planets,
  ascLon,
  chartTag,
  keyPrefix,
  eclipticRadius,
  leaderRadius,
  glyphRadius,
  degRadius,
  glyphSize,
  fallbackFontSize,
  degFontSize,
  degOffset,
  signSize,
  retroOffset,
  retroSize,
  palette,
}: {
  planets: DoubleWheelPlanetItem[];
  ascLon: number;
  chartTag: 'progressed' | 'natal';
  keyPrefix: string;
  eclipticRadius: number;
  leaderRadius: number;
  glyphRadius: number;
  degRadius: number;
  glyphSize: number;
  fallbackFontSize: string;
  degFontSize: string;
  degOffset: number;
  signSize: number;
  retroOffset: number;
  retroSize: number;
  palette: DoubleWheelPalette;
}) {
  return (
    <>
      {planets.map((p, i) => {
        const ptEcliptic = toCoord(p.lon, eclipticRadius, ascLon);
        const ptLeader = toCoord(p.poslon, leaderRadius, ascLon);
        const ptGlyph = toCoord(p.poslon, glyphRadius, ascLon);
        const ptDeg = toCoord(p.poslon, degRadius, ascLon);
        return (
          <g key={`${keyPrefix}-${p.id}-${i}`} data-chart={chartTag} data-body={p.id}>
            <circle cx={ptEcliptic.x} cy={ptEcliptic.y} r="2" fill={p.color} />
            <line x1={ptEcliptic.x} y1={ptEcliptic.y} x2={ptLeader.x} y2={ptLeader.y} stroke={p.color} strokeWidth="0.7" />
            {hasPlanetGlyph(p.id) ? (
              <PlanetSvgIcon planet={p.id} x={ptGlyph.x} y={ptGlyph.y} size={glyphSize} color={p.color} pointerEvents="none" />
            ) : (
              <text
                x={ptGlyph.x} y={ptGlyph.y} fill={p.color} fontSize={fallbackFontSize}
                fontWeight="bold" fontFamily={ASTRO_WHEEL_GLYPH_FONT} textAnchor="middle" dominantBaseline="central"
              >
                {p.symbol}
              </text>
            )}
            <g pointerEvents="none">
              <text x={ptDeg.x - degOffset} y={ptDeg.y} fill={palette.degText} fontSize={degFontSize} fontFamily={ASTRO_WHEEL_TEXT_FONT} textAnchor="end" dominantBaseline="central">
                {p.deg}°
              </text>
              <ZodiacSvgIcon sign={astroWheelSign(p.lon).id} x={ptDeg.x} y={ptDeg.y} size={signSize} color={p.color} />
              <text x={ptDeg.x + degOffset} y={ptDeg.y} fill={palette.minText} fontSize={degFontSize} fontFamily={ASTRO_WHEEL_TEXT_FONT} textAnchor="start" dominantBaseline="central">
                {p.min < 10 ? `0${p.min}` : p.min}'
              </text>
              {(p.retrograde || (typeof p.speed === 'number' && p.speed < 0)) && (
                <MotionSvgIcon motion="retrograde" x={ptDeg.x + retroOffset} y={ptDeg.y} size={retroSize} color={palette.retroColor} pointerEvents="none" />
              )}
            </g>
          </g>
        );
      })}
    </>
  );
}
