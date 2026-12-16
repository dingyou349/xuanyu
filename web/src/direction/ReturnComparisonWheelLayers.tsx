import React from 'react';
import { ZodiacSvgIcon } from '../components/shared/ZodiacIcon';
import { hasPlanetGlyph, PlanetSvgIcon } from '../components/shared/PlanetIcon';
import {
  houseMeaning,
  signMeaning,
  type useAstroMeaningTooltip,
} from '../renderers/astro/AstroMeaningTooltip';
import { ZODIAC_SIGNS } from '../renderers/astro/astroConstants';
import { ASTRO_WHEEL_GLYPH_FONT } from '../renderers/astro/astroWheelPresentation';
// @ts-expect-error source JS module
import { AstroMsg } from '../renderers/astroClassical/astroText';
// @ts-expect-error source JS module
import { EGYPTIAN_TERMS, LIST_SIGNS, SignsProp } from '../renderers/astroClassical/astroConst';
import {
  SIGNS,
  ZODIAC_SIGN_NAMES,
  wrapDeg,
  type ComparisonHouse,
  type ComparisonPoint,
  type referenceDoubleWheelGeometry,
} from './returnComparisonWheelMath';

export { ComparisonObjectsLayer } from './ReturnComparisonObjectsLayer';

export interface WheelDrawContext {
  coords: (lon: number, r: number) => { x: number; y: number };
  sectorPath: (lon: number, span: number, outer: number, inner: number) => string;
  houseSpan: (house: ComparisonHouse, index: number, houses?: ComparisonHouse[]) => number;
  orientation: number | undefined;
  referenceLayout: boolean;
  referenceGeometry: ReturnType<typeof referenceDoubleWheelGeometry>;
  zodiacInnerRadius: number;
  showReferenceTerms: boolean;
  referenceOuterIsWide: boolean;
  referenceInnerIsWide: boolean;
  referenceLabelGap: (isOuter: boolean) => number;
  chartFlags: readonly number[];
  showPointDegrees: boolean;
  visibleObjects?: readonly string[];
  isAstrolabe: boolean;
  isCelestialDark: boolean;
  elementColors: string[];
  palette: {
    ringStroke: string;
    ringStrokeSubtle: string;
    centerDisc: string;
    houseNum: string;
    degText: string;
    minText: string;
    retroColor: string;
  };
  meaning: ReturnType<typeof useAstroMeaningTooltip>;
}

export function ComparisonTermsRing({
  ctx,
  termHighlight,
}: {
  ctx: WheelDrawContext;
  termHighlight?: { start: number; end: number; degree: number; owner: string; ownerId: string };
}) {
  const { coords, referenceGeometry, zodiacInnerRadius, chartFlags, elementColors, palette, orientation } = ctx;
  return (
    <>
      {(LIST_SIGNS as string[]).flatMap((sign, i) =>
        (EGYPTIAN_TERMS[sign] as Array<[string, number, number]>).map(([owner, start, end]) => {
          const outer = zodiacInnerRadius;
          const inner = outer - 20 * referenceGeometry.scale;
          const from = i * 30 + start;
          const to = i * 30 + end;
          const mid = (from + to) / 2;
          const a = coords(from, outer);
          const b = coords(to, outer);
          const c = coords(to, inner);
          const d = coords(from, inner);
          const label = coords(mid, (outer + inner) / 2);
          const color = chartFlags.includes(16) ? elementColors[i] : palette.degText;
          const highlighted =
            Boolean(termHighlight) &&
            ((Math.abs(termHighlight!.start - from) < 1e-9 && Math.abs(termHighlight!.end - to) < 1e-9) ||
              (termHighlight!.degree >= from && termHighlight!.degree < to));
          const accent = highlighted ? elementColors[i] : color;
          const markerStart = highlighted ? coords(termHighlight!.degree, inner + 1.5 * referenceGeometry.scale) : null;
          const markerEnd = highlighted ? coords(termHighlight!.degree, outer - 1.5 * referenceGeometry.scale) : null;
          const markerDot = highlighted ? coords(termHighlight!.degree, outer - 4.5 * referenceGeometry.scale) : null;
          const ia = coords(from, outer - 1.5 * referenceGeometry.scale);
          const ib = coords(to, outer - 1.5 * referenceGeometry.scale);
          const ic = coords(to, inner + 1.5 * referenceGeometry.scale);
          const id = coords(from, inner + 1.5 * referenceGeometry.scale);
          return (
            <g
              key={`${sign}:${start}`}
              data-term-sign={sign}
              data-term-owner={owner}
              data-term-start={start}
              data-term-end={end}
              data-highlight-marker={highlighted ? 'Asc' : undefined}
              data-highlight-owner={highlighted ? termHighlight!.ownerId : undefined}
            >
              <path
                d={`M ${a.x} ${a.y} A ${outer} ${outer} 0 0 0 ${b.x} ${b.y} L ${c.x} ${c.y} A ${inner} ${inner} 0 0 1 ${d.x} ${d.y} Z`}
                fill={highlighted ? accent : 'transparent'}
                fillOpacity={highlighted ? 0.26 : undefined}
                stroke={highlighted ? accent : palette.ringStroke}
                strokeWidth={(highlighted ? 2.25 : 1) * referenceGeometry.scale}
              />
              {highlighted && (
                <>
                  <path
                    d={`M ${ia.x} ${ia.y} A ${outer - 1.5 * referenceGeometry.scale} ${outer - 1.5 * referenceGeometry.scale} 0 0 0 ${ib.x} ${ib.y} L ${ic.x} ${ic.y} A ${inner + 1.5 * referenceGeometry.scale} ${inner + 1.5 * referenceGeometry.scale} 0 0 1 ${id.x} ${id.y} Z`}
                    fill={accent}
                    fillOpacity={0.12}
                    stroke={accent}
                    strokeWidth={3.5 * referenceGeometry.scale}
                    strokeLinejoin="round"
                  />
                  <line
                    data-term-marker={String(termHighlight!.degree)}
                    x1={markerStart!.x} y1={markerStart!.y} x2={markerEnd!.x} y2={markerEnd!.y}
                    stroke={accent} strokeWidth={2.5 * referenceGeometry.scale} strokeLinecap="round" opacity={0.96}
                  />
                  <circle
                    cx={markerDot!.x} cy={markerDot!.y} r={4.5 * referenceGeometry.scale}
                    fill={accent} fillOpacity={0.92} stroke="var(--xy-surface)" strokeWidth={1.4 * referenceGeometry.scale}
                  />
                </>
              )}
              {hasPlanetGlyph(owner) ? (
                <PlanetSvgIcon
                  planet={owner} x={label.x} y={label.y}
                  size={(highlighted ? 15 : 13) * referenceGeometry.scale}
                  color={accent} rotation={(orientation ?? 90) - 90 - mid} pointerEvents="none"
                />
              ) : (
                <text
                  x={label.x} y={label.y}
                  transform={`rotate(${(orientation ?? 90) - 90 - mid} ${label.x} ${label.y})`}
                  textAnchor="middle" dominantBaseline="central" fontFamily="ywastrochart"
                  fontSize={(highlighted ? 15 : 13) * referenceGeometry.scale}
                  fontWeight={highlighted ? 700 : 400} fill={accent}
                >
                  {AstroMsg[owner]}
                </text>
              )}
            </g>
          );
        }),
      )}
    </>
  );
}

export function ComparisonZodiacRing({ ctx, frameIsDiurnal }: { ctx: WheelDrawContext; frameIsDiurnal: boolean }) {
  const {
    coords, sectorPath, orientation, referenceLayout, referenceGeometry, zodiacInnerRadius,
    chartFlags, isAstrolabe, isCelestialDark, elementColors, palette, meaning,
  } = ctx;

  if (referenceLayout) {
    return (
      <>
        {(LIST_SIGNS as string[]).map((sign, i) => {
          const a = coords(i * 30, 224);
          const b = coords((i + 1) * 30, 224);
          const c = coords((i + 1) * 30, zodiacInnerRadius);
          const d = coords(i * 30, zodiacInnerRadius);
          const prop = SignsProp[sign];
          const showRuler = chartFlags.includes(512);
          const showTrip = chartFlags.includes(8);
          const labels: string[] = showRuler ? [prop.Ruler, sign, ...(prop.Exalt ? [prop.Exalt] : [])] : [sign];
          if (showTrip) {
            const [day, night, participating] = prop.Trip;
            labels.push('三', ...(frameIsDiurnal ? [day, night, participating] : [night, day, participating]));
          }
          const signIndex = labels.indexOf(sign);
          const tripIndex = labels.indexOf('三');
          const labelRadius = 224 - 19 * referenceGeometry.scale;
          return (
            <g key={sign} data-reference-zodiac={sign} {...meaning.trigger(signMeaning(sign), `${ZODIAC_SIGN_NAMES[i]}座`)}>
              <path
                d={`M ${a.x} ${a.y} A 224 224 0 0 0 ${b.x} ${b.y} L ${c.x} ${c.y} A ${zodiacInnerRadius} ${zodiacInnerRadius} 0 0 1 ${d.x} ${d.y} Z`}
                fill={elementColors[i]} fillOpacity={isCelestialDark ? 0.22 : 0.16}
                stroke={palette.ringStroke} strokeWidth={referenceGeometry.scale}
              />
              {labels.map((id, index) => {
                const delta = signIndex - index;
                let angle = i * 30 + 15 + (tripIndex > 0 ? 5 : 0);
                if (index !== signIndex) angle += tripIndex > 0 && index >= tripIndex ? -2 + delta * 3 : delta * 4;
                const position = coords(angle, labelRadius);
                const color = id === sign || chartFlags.includes(16) ? elementColors[i] : palette.degText;
                return id === sign ? (
                  <ZodiacSvgIcon
                    key={`${id}:${index}`} sign={sign} x={position.x} y={position.y}
                    outerTransform={`rotate(${(orientation ?? 90) - 90 - angle} ${position.x} ${position.y})`}
                    size={24 * referenceGeometry.scale} color={color} aria-label={`${ZODIAC_SIGN_NAMES[i]}座`}
                  />
                ) : id !== '三' && hasPlanetGlyph(id) ? (
                  <PlanetSvgIcon
                    key={`${id}:${index}`} planet={id} x={position.x} y={position.y}
                    outerTransform={`rotate(${(orientation ?? 90) - 90 - angle} ${position.x} ${position.y})`}
                    size={12 * referenceGeometry.scale} color={color} pointerEvents="none"
                  />
                ) : (
                  <text
                    key={`${id}:${index}`} x={position.x} y={position.y}
                    transform={`rotate(${(orientation ?? 90) - 90 - angle} ${position.x} ${position.y})`}
                    fontSize={12 * referenceGeometry.scale} fill={color} fontFamily={ASTRO_WHEEL_GLYPH_FONT}
                    textAnchor="middle" dominantBaseline="central"
                  >
                    {AstroMsg[id] || ''}
                  </text>
                );
              })}
            </g>
          );
        })}
      </>
    );
  }

  return (
    <>
      {SIGNS.map((s, i) => {
        const a = coords(i * 30, zodiacInnerRadius);
        const b = coords(i * 30, 224);
        const t = coords(i * 30 + 15, (zodiacInnerRadius + 224) / 2);
        const col = elementColors[i];
        return (
          <g key={s} data-meaning-sign={LIST_SIGNS[i]} {...meaning.trigger(signMeaning(LIST_SIGNS[i]), `${ZODIAC_SIGN_NAMES[i]}座`)}>
            {isAstrolabe && (
              <path d={sectorPath(i * 30, 30, 224, zodiacInnerRadius)} fill={col} fillOpacity={isCelestialDark ? 0.14 : 0.08} stroke="none" />
            )}
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={palette.ringStrokeSubtle} strokeWidth={0.8} />
            {[10, 20].map((sub) => {
              const subA = coords(i * 30 + sub, zodiacInnerRadius);
              const subB = coords(i * 30 + sub, zodiacInnerRadius + 5);
              return <line key={sub} x1={subA.x} y1={subA.y} x2={subB.x} y2={subB.y} stroke={palette.ringStrokeSubtle} strokeWidth={0.5} />;
            })}
            <ZodiacSvgIcon sign={ZODIAC_SIGNS[i].id} x={t.x} y={t.y} size={18} color={col} aria-label={`${ZODIAC_SIGN_NAMES[i]}座`} />
          </g>
        );
      })}
    </>
  );
}

export function ComparisonHousesLayer({
  ctx,
  frameHouses,
  insideHouses,
  insideObjects,
  innerLabel,
}: {
  ctx: WheelDrawContext;
  frameHouses: ComparisonHouse[];
  insideHouses: ComparisonHouse[];
  insideObjects: ComparisonPoint[];
  innerLabel: string;
}) {
  const {
    coords, sectorPath, houseSpan, orientation, referenceLayout, referenceGeometry,
    zodiacInnerRadius, showReferenceTerms, chartFlags, elementColors, palette, meaning,
  } = ctx;
  const { innerRadius: referenceInnerRadius, houseOuter: referenceHouseOuter, houseInner: referenceHouseInner } = referenceGeometry;

  return (
    <>
      {referenceLayout &&
        frameHouses.map((h, index) => {
          const span = houseSpan(h, index, frameHouses);
          const outer = zodiacInnerRadius - (showReferenceTerms ? 20 * referenceGeometry.scale : 0);
          return (
            <path
              key={`outer-sector-${h.id}`} data-planet-sector="outer" data-house-sector={h.id}
              d={sectorPath(h.lon, span, outer, referenceInnerRadius)}
              fill="transparent" stroke={palette.ringStroke} strokeWidth={referenceGeometry.scale}
            />
          );
        })}
      {referenceLayout &&
        chartFlags.includes(1) &&
        insideHouses.map((h, index) => {
          const rawInner = referenceInnerRadius / referenceGeometry.scale;
          const step = Math.max(50, rawInner - referenceHouseOuter / referenceGeometry.scale);
          return (
            <path
              key={`inner-sector-${h.id}`} data-planet-sector="inner" data-house-sector={h.id}
              d={sectorPath(h.lon, houseSpan(h, index), referenceInnerRadius, Math.max(0, referenceInnerRadius - step * referenceGeometry.scale))}
              fill="transparent" stroke={palette.ringStroke} strokeWidth={referenceGeometry.scale}
            />
          );
        })}
      {insideHouses.map((h, index) => {
        const next = insideHouses[(index + 1) % insideHouses.length];
        const midpoint = h.lon + (referenceLayout ? houseSpan(h, index) : wrapDeg((next?.lon ?? h.lon + 30) - h.lon)) / 2;
        const a = coords(h.lon, referenceLayout ? referenceHouseInner : 45);
        const b = coords(h.lon, referenceLayout ? referenceHouseOuter : 85);
        const t = coords(referenceLayout ? midpoint : h.lon + 4, referenceLayout ? (referenceHouseInner + referenceHouseOuter) / 2 : 71);
        const isAxis = h.id === 'House1' || h.id === 'House10';
        return (
          <g key={h.id} data-house={h.id} data-cusp-longitude={h.lon.toFixed(6)}>
            <title>{innerLabel}{h.id} 宫头 {wrapDeg(h.lon).toFixed(6)}°</title>
            {referenceLayout && (
              <path
                d={sectorPath(h.lon, houseSpan(h, index), referenceHouseOuter, referenceHouseInner)}
                fill={palette.centerDisc} fillOpacity={0.36} stroke={palette.ringStroke} strokeWidth={referenceGeometry.scale}
              />
            )}
            <line
              x1={a.x} y1={a.y} x2={b.x} y2={b.y}
              stroke={isAxis ? palette.ringStroke : palette.ringStrokeSubtle}
              strokeWidth={referenceLayout ? referenceGeometry.scale : isAxis ? 1.5 : 0.9}
              strokeDasharray={referenceLayout || isAxis ? undefined : '3 2'}
            />
            <text
              data-meaning-house={h.id} {...meaning.trigger(houseMeaning(h.id), `第${h.id.slice(5)}宫`)}
              x={t.x} y={t.y} fontSize={referenceLayout ? 17 * referenceGeometry.scale : 9}
              fontWeight={referenceLayout ? 'normal' : isAxis ? 'bold' : 'normal'}
              textAnchor="middle" dominantBaseline={referenceLayout ? 'central' : undefined}
              fill={isAxis ? palette.degText : palette.houseNum}
            >
              {h.id.slice(5)}
            </text>
          </g>
        );
      })}
      {referenceLayout &&
        chartFlags.includes(1) &&
        chartFlags.includes(128) &&
        insideObjects
          .filter((p) => ['Asc', 'Desc', 'MC', 'IC'].includes(p.id))
          .map((p) => {
            const a = coords(p.lon, referenceHouseInner);
            const b = coords(p.lon, referenceInnerRadius);
            return <line key={p.id} data-angle-line={p.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={palette.ringStroke} strokeWidth={2 * referenceGeometry.scale} />;
          })}
      {referenceLayout &&
        chartFlags.includes(32) &&
        frameHouses.map((h) => {
          const suppliedSign = LIST_SIGNS.indexOf(h.sign);
          const signIndex = suppliedSign >= 0 ? suppliedSign : Math.floor(wrapDeg(h.lon) / 30);
          const signLon = typeof h.signlon === 'number' && Number.isFinite(h.signlon) ? h.signlon : wrapDeg(h.lon) % 30;
          const seconds = Math.round(signLon * 3600);
          const degrees = Math.floor(seconds / 3600);
          const minutes = Math.floor(seconds / 60) % 60;
          const radius = 224 + 20 * referenceGeometry.scale;
          const a = coords(h.lon, radius);
          const b = coords(h.lon, 224 - 50 * referenceGeometry.scale);
          return (
            <g key={h.id} data-cusp-label={h.id}>
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={palette.ringStroke} strokeWidth={referenceGeometry.scale} strokeDasharray={`${3 * referenceGeometry.scale} ${3 * referenceGeometry.scale}`} />
              {[`${degrees}º`, AstroMsg[LIST_SIGNS[signIndex]], `${minutes}'`].map((label, index) => {
                const angle = h.lon + (1 - index) * 3;
                const position = coords(angle, radius);
                if (index === 1) {
                  return (
                    <ZodiacSvgIcon
                      key={index} data-meaning-sign={LIST_SIGNS[signIndex]}
                      {...meaning.trigger(signMeaning(LIST_SIGNS[signIndex]), `${ZODIAC_SIGN_NAMES[signIndex]}座`)}
                      sign={ZODIAC_SIGNS[signIndex].id} x={position.x} y={position.y}
                      outerTransform={`rotate(${(orientation ?? 90) - 90 - angle} ${position.x} ${position.y})`}
                      size={13 * referenceGeometry.scale} color={elementColors[signIndex]} aria-label={`${ZODIAC_SIGN_NAMES[signIndex]}座`}
                    />
                  );
                }
                return (
                  <text
                    key={index} x={position.x} y={position.y}
                    transform={`rotate(${(orientation ?? 90) - 90 - angle} ${position.x} ${position.y})`}
                    textAnchor="middle" dominantBaseline="central" fontSize={12 * referenceGeometry.scale}
                    fontFamily="Helvetica Light, sans-serif" fontWeight={600} fill={elementColors[signIndex]}
                  >
                    {label}
                  </text>
                );
              })}
            </g>
          );
        })}
    </>
  );
}
