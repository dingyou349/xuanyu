import React from 'react';
import { ZodiacSvgIcon } from '../components/shared/ZodiacIcon';
import { hasPlanetGlyph, PlanetSvgIcon } from '../components/shared/PlanetIcon';
import { MotionSvgIcon } from '../components/shared/AspectIcon';
import { meaningLabel, planetMeaning, signMeaning } from '../renderers/astro/AstroMeaningTooltip';
import { ZODIAC_SIGNS } from '../renderers/astro/astroConstants';
import {
  astroWheelPlanetGlyph,
  ASTRO_WHEEL_GLYPH_FONT,
  ASTRO_WHEEL_TEXT_FONT,
} from '../renderers/astro/astroWheelPresentation';
// @ts-expect-error source JS module
import { AstroMsg } from '../renderers/astroClassical/astroText';
// @ts-expect-error source JS module
import { LIST_SIGNS } from '../renderers/astroClassical/astroConst';
import {
  DERIVED_SYMBOLS,
  SIGNS,
  ZODIAC_SIGN_NAMES,
  spacedLabels,
  wrapDeg,
  type ComparisonPoint,
} from './returnComparisonWheelMath';
import type { WheelDrawContext } from './ReturnComparisonWheelLayers';

export function ComparisonObjectsLayer({
  ctx,
  objects,
  radius,
  label,
  isOuter,
}: {
  ctx: WheelDrawContext;
  objects: ComparisonPoint[];
  radius: number;
  label: string;
  isOuter: boolean;
}) {
  const {
    coords, orientation, referenceLayout, referenceGeometry, showReferenceTerms,
    referenceOuterIsWide, referenceInnerIsWide, referenceLabelGap, chartFlags,
    showPointDegrees, visibleObjects, elementColors, palette, meaning,
  } = ctx;
  const shown = visibleObjects ? objects.filter((obj) => visibleObjects.includes(obj.id)) : objects;
  const isWide = isOuter ? referenceOuterIsWide : referenceInnerIsWide;
  const positions = spacedLabels(shown, referenceLayout ? referenceLabelGap(isOuter) : 12, referenceLayout);

  return (
    <>
      {shown.map((obj, i) => {
        const mark = coords(obj.lon, radius);
        const tag = coords(positions[i], radius + (referenceLayout ? 5 : showPointDegrees ? 10 : radius < 145 ? -20 : 19));
        const degTag = coords(positions[i], radius - (referenceLayout ? 11 : 3));
        const suppliedSign = LIST_SIGNS.indexOf(obj.sign);
        const signIndex = suppliedSign >= 0 ? suppliedSign : Math.floor(wrapDeg(obj.lon) / 30);
        const signLon = typeof obj.signlon === 'number' && Number.isFinite(obj.signlon) ? obj.signlon : wrapDeg(obj.lon) % 30;
        const seconds = Math.round(signLon * 3600);
        const degrees = Math.floor(seconds / 3600);
        const minutes = Math.floor(seconds / 60) % 60;
        const motion = obj.stationState === 'S' || obj.stationState === 'D' ? obj.stationState : typeof obj.lonspeed === 'number' && obj.lonspeed < 0 ? '℞' : '';
        const pointColor = !referenceLayout || chartFlags.includes(16) ? elementColors[signIndex] : palette.degText;
        const pointTip = planetMeaning(obj.id, obj.lon);

        if (referenceLayout) {
          const rawRadius = isOuter
            ? referenceGeometry.signRadius - 38 - (showReferenceTerms ? 20 : 0)
            : referenceGeometry.innerRadius / referenceGeometry.scale;
          const glyphRadius = (rawRadius - 20) * referenceGeometry.scale;
          const at = (offset: number) => coords(positions[i], glyphRadius - offset * referenceGeometry.scale);
          const station = obj.stationState === 'S' || obj.stationState === 'D' ? obj.stationState : null;
          const g = at(0);
          const degree = at(25);
          const sign = at(44);
          const minute = at(60);
          const tangent = coords(positions[i] + 90, 18 * referenceGeometry.scale);
          const retro = { x: g.x + tangent.x - 240, y: g.y + tangent.y - 240 };
          const anchor = coords(obj.lon, rawRadius * referenceGeometry.scale);
          const leader = at(-16);
          const rotation = chartFlags.includes(256) ? 0 : (orientation ?? 90) - 90 - positions[i];
          const transform = (p: { x: number; y: number }) => `rotate(${rotation} ${p.x} ${p.y})`;
          const motionColor = station === 'S' ? '#c9973a' : station === 'D' ? '#4fae72' : palette.retroColor;
          return (
            <g
              key={label + obj.id + i} data-chart={label} data-body={obj.id} data-meaning-planet={obj.id}
              data-longitude={obj.lon.toFixed(6)} data-display-angle={positions[i].toFixed(6)}
              {...meaning.trigger(pointTip, `${label}${meaningLabel(obj.id)}`)}
            >
              {(!meaning.enabled || !pointTip) && <title>{label} {obj.id} · {wrapDeg(obj.lon).toFixed(6)}° {obj.house || ''}</title>}
              <line data-label-leader x1={anchor.x} y1={anchor.y} x2={leader.x} y2={leader.y} stroke={pointColor} strokeWidth={0.7 * referenceGeometry.scale} opacity={0.55} />
              <circle data-point-anchor cx={anchor.x} cy={anchor.y} r={1.7 * referenceGeometry.scale} fill={pointColor} />
              {hasPlanetGlyph(obj.id) ? (
                <PlanetSvgIcon planet={obj.id} data-point-glyph="" x={g.x} y={g.y} outerTransform={transform(g)} size={(showPointDegrees ? (isWide ? 26 : 22) : isWide ? 36 : 30) * referenceGeometry.scale} color={pointColor} pointerEvents="none" />
              ) : (
                <text data-point-glyph x={g.x} y={g.y} transform={transform(g)} fontSize={(showPointDegrees ? (isWide ? 30 : 25) : isWide ? 43 : 36) * referenceGeometry.scale} fontFamily={ASTRO_WHEEL_GLYPH_FONT} textAnchor="middle" dominantBaseline="central" fill={pointColor}>
                  {astroWheelPlanetGlyph(obj.id, AstroMsg[obj.id] || DERIVED_SYMBOLS[obj.id])}
                </text>
              )}
              {showPointDegrees && (
                <g data-point-position={`${degrees}° ${SIGNS[signIndex]} ${minutes}′`}>
                  <text x={degree.x} y={degree.y} transform={transform(degree)} fontSize={(isWide ? 14 : 12) * referenceGeometry.scale} fontFamily={ASTRO_WHEEL_TEXT_FONT} fontWeight={520} textAnchor="middle" dominantBaseline="central" fill={pointColor}>{degrees}º</text>
                  <ZodiacSvgIcon data-meaning-sign={LIST_SIGNS[signIndex]} {...meaning.trigger(signMeaning(LIST_SIGNS[signIndex]), `${ZODIAC_SIGN_NAMES[signIndex]}座`)} sign={ZODIAC_SIGNS[signIndex].id} x={sign.x} y={sign.y} outerTransform={transform(sign)} size={(isWide ? 18 : 15) * referenceGeometry.scale} color={pointColor} aria-label={`${ZODIAC_SIGN_NAMES[signIndex]}座`} />
                  <text x={minute.x} y={minute.y} transform={transform(minute)} fontSize={11 * referenceGeometry.scale} fontFamily={ASTRO_WHEEL_TEXT_FONT} fontWeight={400} textAnchor="middle" dominantBaseline="central" fill={palette.minText}>{minutes}'</text>
                </g>
              )}
              {motion && <MotionSvgIcon motion={station || 'retrograde'} data-point-motion="" x={retro.x} y={retro.y} outerTransform={transform(retro)} size={(isWide ? 14 : 12) * referenceGeometry.scale} color={motionColor} pointerEvents="none" />}
            </g>
          );
        }

        return (
          <g
            key={label + obj.id + i} data-chart={label} data-body={obj.id} data-meaning-planet={obj.id}
            data-longitude={obj.lon.toFixed(6)} data-display-angle={positions[i].toFixed(6)}
            {...meaning.trigger(pointTip, `${label}${meaningLabel(obj.id)}`)}
          >
            {(!meaning.enabled || !pointTip) && <title>{label} {obj.id} · {wrapDeg(obj.lon).toFixed(6)}° {obj.house || ''}</title>}
            <line x1={mark.x} y1={mark.y} x2={tag.x} y2={tag.y} stroke={pointColor} opacity={0.65} strokeWidth={0.8} />
            <circle cx={mark.x} cy={mark.y} r={2.4} fill={pointColor} />
            {hasPlanetGlyph(obj.id) ? (
              <PlanetSvgIcon planet={obj.id} data-point-glyph="" x={tag.x} y={tag.y} size={13.5} color={pointColor} pointerEvents="none" />
            ) : (
              <text data-point-glyph x={tag.x} y={tag.y} fontSize={13} fontWeight={600} fontFamily={ASTRO_WHEEL_GLYPH_FONT} textAnchor="middle" dominantBaseline="central" fill={pointColor}>
                {astroWheelPlanetGlyph(obj.id, AstroMsg[obj.id] || DERIVED_SYMBOLS[obj.id])}
              </text>
            )}
            {showPointDegrees && (
              <g data-point-position={`${degrees}° ${SIGNS[signIndex]} ${minutes}′`}>
                <text x={degTag.x - 4.5} y={degTag.y} fontSize={8} fontFamily="Arial, sans-serif" textAnchor="end" dominantBaseline="central" fill={pointColor}>{degrees}°</text>
                <ZodiacSvgIcon sign={ZODIAC_SIGNS[signIndex].id} x={degTag.x} y={degTag.y} size={8.5} color={pointColor} />
                <text x={degTag.x + 4.5} y={degTag.y} fontSize={8} fontFamily="Arial, sans-serif" textAnchor="start" dominantBaseline="central" fill={pointColor}>{minutes}′{motion}</text>
              </g>
            )}
          </g>
        );
      })}
    </>
  );
}
