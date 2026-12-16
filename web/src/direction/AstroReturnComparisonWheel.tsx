/** Native-only return/natal overlay. Every ecliptic point and house cusp is sourced
 * from the independently calculated chart. Unlike relationship-scoring panels,
 * there are no synthetic bodies, house axes, scores or inferred birth positions. */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { PlanetIcon } from '../components/shared/PlanetIcon';
import { AspectIcon, AspectSvgIcon } from '../components/shared/AspectIcon';
import { AstroWheelZoom } from './components/AstroWheelZoom';
import { aspectMeaning, meaningLabel, useAstroMeaningTooltip } from '../renderers/astro/AstroMeaningTooltip';
import { ASP_COLORS, ZODIAC_SIGNS } from '../renderers/astro/astroConstants';
import { astroWheelPalette, ASTRO_WHEEL_TEXT_FONT } from '../renderers/astro/astroWheelPresentation';
import { useAstroWheelAppearance } from '../renderers/astro/useAstroWheelAppearance';
import { AstroWheelToolbar } from '../renderers/astro/AstroWheelToolbar';
import type { AstroElementKey } from '../renderers/astro/astroWheelPalettes';
import {
  SIGN_ELEMENT_COLORS,
  referenceChartInfo,
  referenceDoubleWheelGeometry,
  returnComparisonSource,
  wrapDeg,
  type ComparisonHouse,
  type ReferenceChartInfo,
  type ReturnComparisonChart,
} from './returnComparisonWheelMath';
import {
  ComparisonHousesLayer,
  ComparisonObjectsLayer,
  ComparisonTermsRing,
  ComparisonZodiacRing,
  type WheelDrawContext,
} from './ReturnComparisonWheelLayers';

export { referenceDoubleWheelGeometry, returnComparisonSource, type ReturnComparisonChart } from './returnComparisonWheelMath';

export function AstroReturnComparisonWheel({
  natal, returned, returnedOuter, returnInside = true, insideLabel = "返照", outsideLabel = "本命", title = "返照/原命双盘", termHighlight,
  showDerivedPoints = false, visibleObjects, showPointDegrees = false, showNatalAspects = false, includeLots = false,
  referenceGlyphs = false, showAspectLines = true, includeOuterAspects = false, referenceLayout = false, fillDesktopCanvas = false,
  chartFlags = [1, 2, 16, 32, 128, 8192, 256], chartInfo, frameChart, highlightedPair,
}: {
  natal: ReturnComparisonChart; returned: ReturnComparisonChart; returnedOuter?: ReturnComparisonChart; returnInside?: boolean;
  insideLabel?: string; outsideLabel?: string; title?: string; showDerivedPoints?: boolean;
  visibleObjects?: readonly string[]; showPointDegrees?: boolean; showNatalAspects?: boolean; includeLots?: boolean;
  referenceGlyphs?: boolean; showAspectLines?: boolean; includeOuterAspects?: boolean;
  referenceLayout?: boolean; fillDesktopCanvas?: boolean;
  chartFlags?: readonly number[]; chartInfo?: ReferenceChartInfo; frameChart?: ReturnComparisonChart;
  termHighlight?: { start: number; end: number; degree: number; owner: string; ownerId: string };
  highlightedPair?: [string, string] | null;
}) {
  const { visualStyle, palette: mineralPalette, isAstrolabe, isCelestialDark } = useAstroWheelAppearance();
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
  const elementColors = isAstrolabe
    ? ZODIAC_SIGNS.map((sign) => mineralPalette.elements[sign.element as AstroElementKey])
    : SIGN_ELEMENT_COLORS;

  const meaning = useAstroMeaningTooltip();
  useEffect(() => meaning.close(), [natal, returned, returnedOuter, returnInside, frameChart, meaning.close]);

  const natalData = useMemo(() => returnComparisonSource(natal, showDerivedPoints, includeLots), [natal, showDerivedPoints, includeLots]);
  const returnData = useMemo(() => returnComparisonSource(returned, showDerivedPoints, includeLots), [returned, showDerivedPoints, includeLots]);
  const returnOuterData = useMemo(() => (returnedOuter ? returnComparisonSource(returnedOuter, showDerivedPoints, includeLots) : returnData), [returnedOuter, returnData, showDerivedPoints, includeLots]);
  const frameData = useMemo(() => (frameChart ? returnComparisonSource(frameChart, showDerivedPoints, includeLots) : null), [frameChart, showDerivedPoints, includeLots]);

  const svgRef = useRef<SVGSVGElement>(null);
  const [canvas, setCanvas] = useState({ width: 856, height: 856 });
  useEffect(() => {
    const svg = svgRef.current;
    if (!referenceLayout || !svg) return;
    const measure = () => {
      const { width, height } = svg.getBoundingClientRect();
      if (width > 0 && height > 0) setCanvas((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
    };
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(svg);
    window.addEventListener('resize', measure);
    return () => { observer?.disconnect(); window.removeEventListener('resize', measure); };
  }, [referenceLayout, natalData.objects.length, returnData.objects.length]);

  const inside = returnInside ? returnData : natalData;
  const outside = returnInside ? natalData : returnOuterData;
  const frame = frameData || inside;
  const canvasSize = Math.min(canvas.width, canvas.height);
  const referenceGeometry = referenceDoubleWheelGeometry(canvasSize, chartFlags.includes(1), chartFlags.includes(1024));
  const measuredReference = referenceLayout && canvasSize >= 480;
  const viewportScale = measuredReference ? 224 / (canvasSize / 2 - 45) : referenceGeometry.scale;
  const referenceViewWidth = measuredReference ? canvas.width * viewportScale : 516;
  const referenceViewHeight = measuredReference ? canvas.height * viewportScale : 516;
  const referenceViewX = 240 - referenceViewWidth / 2;
  const referenceViewY = 240 - referenceViewHeight / 2 + (measuredReference ? 10 * viewportScale : 0);
  const info =
    referenceLayout && chartInfo
      ? referenceChartInfo(chartInfo, (frameChart?.result?.chart || frameChart?.chart || natal?.result?.chart || natal?.chart)?.isDiurnal, returnInside)
      : null;

  const { innerRadius: referenceInnerRadius, houseOuter: referenceHouseOuter, houseInner: referenceHouseInner } = referenceGeometry;
  const showReferenceTerms = referenceLayout && chartFlags.includes(1024);
  const referenceInnerIsWide = referenceInnerRadius / referenceGeometry.scale >= 100;
  const referenceOuterIsWide = referenceGeometry.signRadius - 38 - (showReferenceTerms ? 20 : 0) >= 100;
  const referenceLabelGap = (isOuter: boolean) => {
    const radius = isOuter ? referenceGeometry.signRadius - 38 - (showReferenceTerms ? 20 : 0) : referenceInnerRadius / referenceGeometry.scale;
    return Math.max(11, (Math.max(38 / (radius - 20), 22 / (radius - 80)) * 180) / Math.PI);
  };
  const zodiacInnerRadius = referenceLayout ? 224 - 38 * referenceGeometry.scale : 200;
  const innerLabel = returnInside ? insideLabel : outsideLabel;
  const outerLabel = returnInside ? outsideLabel : insideLabel;

  const house1 = inside.houses.find((h) => h.id === "House1")?.lon;
  const ascendant = inside.objects.find((p) => p.id === "Asc")?.lon;
  const orientation = referenceLayout ? house1 ?? ascendant : ascendant ?? house1;
  const coords = (lon: number, r: number) => {
    const angle = orientation === undefined ? -wrapDeg(lon) - 90 : 180 - wrapDeg(lon - orientation);
    const rad = (angle * Math.PI) / 180;
    return { x: 240 + Math.cos(rad) * r, y: 240 + Math.sin(rad) * r };
  };
  const houseSpan = (house: ComparisonHouse, index: number, houses = inside.houses) => {
    if (typeof house.size === 'number' && Number.isFinite(house.size) && house.size >= 0 && house.size < 360) return house.size;
    const next = houses[(index + 1) % houses.length];
    return next ? wrapDeg(next.lon - house.lon) : 0;
  };
  const sectorPath = (lon: number, span: number, outer: number, inner: number) => {
    const a = coords(lon, outer);
    const b = coords(lon + span, outer);
    const large = span > 180 ? 1 : 0;
    if (inner <= 0) return `M ${a.x} ${a.y} A ${outer} ${outer} 0 ${large} 0 ${b.x} ${b.y} L 240 240 Z`;
    const c = coords(lon + span, inner);
    const d = coords(lon, inner);
    return `M ${a.x} ${a.y} A ${outer} ${outer} 0 ${large} 0 ${b.x} ${b.y} L ${c.x} ${c.y} A ${inner} ${inner} 0 ${large} 1 ${d.x} ${d.y} Z`;
  };

  if (!natalData.objects.length || !returnData.objects.length) {
    return <p role="status">缺少真实本命或外圈星体，不能绘制对比双盘。</p>;
  }

  const drawCtx: WheelDrawContext = {
    coords, sectorPath, houseSpan, orientation, referenceLayout, referenceGeometry,
    zodiacInnerRadius, showReferenceTerms, referenceOuterIsWide, referenceInnerIsWide,
    referenceLabelGap, chartFlags, showPointDegrees, visibleObjects,
    isAstrolabe, isCelestialDark, elementColors, palette, meaning,
  };

  const natalAspects = () => {
    if (!showNatalAspects || !showAspectLines) return null;
    const innerChart = returnInside ? returned : natal;
    const normal = innerChart.result?.aspects?.normalAsp || innerChart.aspects?.normalAsp;
    if (!normal || typeof normal !== 'object') return null;
    let enabled = ['Asp0', 'Asp60', 'Asp90', 'Asp120', 'Asp180'];
    try {
      const raw = localStorage.getItem('aspects');
      if (raw !== null) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) enabled = parsed.filter((x): x is string => typeof x === 'string');
      }
    } catch {}
    const shown = visibleObjects ? inside.objects.filter((p) => visibleObjects.includes(p.id)) : inside.objects;
    const positions = new Map(shown.map((p) => [p.id, p.lon]));
    const seen = new Set<string>();
    const lines: ReactNode[] = [];
    const outerSet = new Set(['Uranus', 'Neptune', 'Pluto', 'Chiron']);
    for (const [id, groups] of Object.entries(normal)) {
      if (!groups || !positions.has(id)) continue;
      const entries = [
        ...(Array.isArray(groups.Exact) ? groups.Exact : []),
        ...(Array.isArray(groups.Separative) ? groups.Separative : []),
        ...(Array.isArray(groups.Applicative) ? groups.Applicative : []),
      ];
      for (const item of entries) {
        const other = item?.id;
        const degree = Number(item?.asp);
        const key = [id, other].sort().join('|') + '|' + degree;
        if (
          typeof other !== 'string' || !positions.has(other) || !enabled.includes('Asp' + degree) ||
          (!referenceLayout && seen.has(key)) || (!includeOuterAspects && outerSet.has(id) && outerSet.has(other))
        ) continue;
        seen.add(key);
        const aspectRadius = referenceLayout ? referenceHouseInner : 44;
        const a = coords(positions.get(id)!, aspectRadius);
        const b = coords(positions.get(other)!, aspectRadius);
        const color = (isAstrolabe ? mineralPalette.aspects[degree] : ASP_COLORS[degree]) || palette.ringStroke;
        lines.push(
          <g key={`${key}:${lines.length}`} data-natal-aspect={`${id}:${other}:${degree}`} data-inner-aspect={`${id}:${other}:${degree}`} {...meaning.trigger(aspectMeaning(degree, id, other), `${meaningLabel(id)}与${meaningLabel(other)}相位`)}>
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color} strokeWidth={referenceLayout ? referenceGeometry.scale : 0.8} />
            <AspectSvgIcon aspect={degree} x={(a.x + b.x) / 2} y={(a.y + b.y) / 2} size={referenceLayout ? 10 * referenceGeometry.scale : 7.5} color={color} rotation={referenceLayout ? (orientation ?? 90) - 90 : 0} pointerEvents="none" />
          </g>,
        );
      }
    }
    return lines;
  };

  return (
    <figure className="pc-astro-wheel-container" data-wheel-visual={visualStyle} data-astrolabe-palette={mineralPalette.id} style={{
      margin: "0 auto",
      maxWidth: fillDesktopCanvas ? '100%' : showPointDegrees || referenceGlyphs ? 800 : 560,
      background: palette.wheelBg,
      border: referenceLayout ? "none" : `1px solid ${isAstrolabe ? mineralPalette.ringStroke : "var(--xy-border-strong, rgba(212, 175, 55, 0.35))"}`,
      borderRadius: 12,
      padding: referenceLayout ? 0 : 16,
      boxShadow: referenceLayout ? "none" : "var(--xy-shadow-instrument)",
      display: "flex", flexDirection: "column", alignItems: "center",
    }}>
      <AstroWheelZoom title={`${title} · 内圈${innerLabel} / 外圈${outerLabel}`}>
        <svg ref={svgRef} className={fillDesktopCanvas ? 'reference-fill-desktop-canvas' : undefined}
          viewBox={`${referenceViewX} ${referenceViewY} ${referenceViewWidth} ${referenceViewHeight}`} width="100%" role="img"
          aria-label={`${title === '返照/原命双盘' ? '返照原命双盘' : title}：内圈${innerLabel}，外圈${outerLabel}`}
          style={{ display: "block", borderRadius: 12, overflow: "visible", width: "100%", maxWidth: fillDesktopCanvas ? '100%' : showPointDegrees || referenceGlyphs ? 760 : 480 }}>
          <circle cx={240} cy={240} r={224} fill={isAstrolabe ? mineralPalette.discCenter : "none"} stroke={isAstrolabe ? mineralPalette.outerRim : palette.ringStroke} strokeWidth={1.5} opacity={0.9} />
          {referenceLayout && chartFlags.includes(2048) && Array.from({ length: 360 }, (_, i) => {
            const length = (i % 10 === 0 ? 9 : i % 5 === 0 ? 6 : 3) * referenceGeometry.scale;
            const a = coords(i, 224), b = coords(i, 224 + length);
            return <line key={`outer-${i}`} data-degree-tick="outer" x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={palette.ringStroke} strokeWidth={referenceGeometry.scale} />;
          })}
          {!referenceLayout && <circle cx={240} cy={240} r={221} fill="none" stroke="var(--xy-border, rgba(212, 175, 55, 0.35))" strokeWidth={0.6} strokeDasharray="1 3" />}
          <circle cx={240} cy={240} r={zodiacInnerRadius} fill="none" stroke={palette.ringStroke} strokeWidth={1.2} opacity={0.75} />
          {!referenceLayout && termHighlight && (() => {
            const a = coords(termHighlight.start, 195), b = coords(termHighlight.end, 195);
            return <path aria-label={`当前上升界 ${termHighlight.owner}`} d={`M ${a.x} ${a.y} A 195 195 0 0 0 ${b.x} ${b.y}`} fill="none" stroke="var(--xy-accent)" strokeWidth={7} />;
          })()}
          {showReferenceTerms && <ComparisonTermsRing ctx={drawCtx} termHighlight={termHighlight} />}
          <circle cx={240} cy={240} r={referenceLayout ? referenceInnerRadius : 145} fill="none" stroke={palette.ringStrokeSubtle} strokeWidth={1} />
          <circle cx={240} cy={240} r={referenceLayout ? referenceHouseOuter : 86} fill="none" stroke={palette.ringStrokeSubtle} strokeWidth={0.8} />
          {referenceLayout && chartFlags.includes(1) && chartFlags.includes(4096) && Array.from({ length: 360 }, (_, i) => {
            const length = (i % 10 === 0 ? 9 : i % 5 === 0 ? 6 : 3) * referenceGeometry.scale;
            const a = coords(i, referenceHouseOuter), b = coords(i, referenceHouseOuter - length);
            return <line key={`inner-${i}`} data-degree-tick="inner" x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={palette.ringStroke} strokeWidth={referenceGeometry.scale} />;
          })}
          <circle cx={240} cy={240} r={referenceLayout ? referenceHouseInner : 45} fill={palette.centerDisc} stroke={palette.ringStroke} strokeWidth={1} opacity={0.9} />
          {natalAspects()}
          <ComparisonZodiacRing ctx={drawCtx} frameIsDiurnal={frame.isDiurnal} />
          <ComparisonHousesLayer ctx={drawCtx} frameHouses={frame.houses} insideHouses={inside.houses} insideObjects={inside.objects} innerLabel={innerLabel} />
          <ComparisonObjectsLayer ctx={drawCtx} objects={outside.objects} radius={171} label={outerLabel} isOuter />
          {(!referenceLayout || chartFlags.includes(1)) && (
            <ComparisonObjectsLayer ctx={drawCtx} objects={inside.objects} radius={121} label={innerLabel} isOuter={false} />
          )}
          {highlightedPair && (() => {
            const [outerId, innerId] = highlightedPair;
            const outerObj = outside.objects.find((p) => p.id === outerId);
            const innerObj = inside.objects.find((p) => p.id === innerId);
            if (!outerObj || !innerObj) return null;
            const outerAnchorR = referenceLayout ? (referenceGeometry.signRadius - 38 - (showReferenceTerms ? 20 : 0)) * referenceGeometry.scale : 171;
            const innerAnchorR = referenceLayout ? referenceInnerRadius : 121;
            const innerDiscR = referenceLayout ? referenceHouseInner : 45;
            const pOut = coords(outerObj.lon, outerAnchorR), pOutEdge = coords(outerObj.lon, innerDiscR);
            const pInEdge = coords(innerObj.lon, innerDiscR), pIn = coords(innerObj.lon, innerAnchorR);
            const strokeW = referenceLayout ? 2.2 * referenceGeometry.scale : 2.2;
            const haloR = referenceLayout ? 5.5 * referenceGeometry.scale : 5.5;
            return (
              <g data-highlighted-pair={`${outerId}:${innerId}`} pointerEvents="none">
                <line x1={pOut.x} y1={pOut.y} x2={pOutEdge.x} y2={pOutEdge.y} stroke="var(--xy-accent)" strokeWidth={strokeW * 0.75} strokeDasharray="3 2.5" opacity={0.78} />
                <line x1={pIn.x} y1={pIn.y} x2={pInEdge.x} y2={pInEdge.y} stroke="var(--xy-seal, var(--xy-gold))" strokeWidth={strokeW * 0.75} strokeDasharray="3 2.5" opacity={0.78} />
                <line x1={pOutEdge.x} y1={pOutEdge.y} x2={pInEdge.x} y2={pInEdge.y} stroke="var(--xy-accent)" strokeWidth={strokeW * 1.15} strokeLinecap="round" opacity={0.96} />
                <circle cx={pOut.x} cy={pOut.y} r={haloR} fill="none" stroke="var(--xy-accent)" strokeWidth={strokeW} />
                <circle cx={pIn.x} cy={pIn.y} r={haloR} fill="none" stroke="var(--xy-seal, var(--xy-gold))" strokeWidth={strokeW} />
              </g>
            );
          })()}
          {info && canvasSize >= 480 && ([['natal', info.birth, 20], ['return', info.target, canvas.width - 220]] as const).map(([side, rows, x]) => (
            <g key={side} data-reference-chart-info={side}>
              {rows.map((row, index) => (
                <text key={index} x={referenceViewX + x * viewportScale} y={referenceViewY + (20 + 20 * index) * viewportScale} fill={palette.degText} fontFamily={ASTRO_WHEEL_TEXT_FONT} fontWeight={100} fontSize={14 * referenceGeometry.scale}>{row}</text>
              ))}
            </g>
          ))}
          {!showNatalAspects && (
            <>
              <circle cx={240} cy={240} r={16} fill="rgba(212, 175, 55, 0.12)" stroke="var(--xy-accent)" strokeWidth="0.8" />
              <text x={240} y={235} textAnchor="middle" fontSize={11} fontWeight={600} fill="var(--xy-accent)">内圈 {innerLabel}</text>
              <text x={240} y={250} textAnchor="middle" fontSize={10} fill="var(--xy-text-secondary)">外圈 {outerLabel}</text>
            </>
          )}
        </svg>
      </AstroWheelZoom>
      <div className={referenceLayout ? "return-wheel-style-bar" : "wheel-toolbar"} style={{
        order: -1, width: "100%", display: "flex", justifyContent: referenceLayout ? "center" : "space-between",
        alignItems: "center", gap: 8, flexShrink: 0, marginBottom: referenceLayout ? 2 : 8, padding: referenceLayout ? "4px 6px 0" : 0,
      }}>
        {!referenceLayout && (
          <span className="wheel-art-badge-btn" style={{ fontSize: 11, cursor: "default" }}>
            <PlanetIcon planet="Sun" size={12} /> {title} · 内圈: {innerLabel} / 外圈: {outerLabel}
          </span>
        )}
        <AstroWheelToolbar ariaLabel="返照双轮样式控制" />
      </div>
      {info && canvasSize < 480 && (
        <details className="return-comparison-mobile-info" aria-label="双盘资料" style={{ alignSelf: 'stretch', fontSize: 14, color: palette.degText }}>
          <summary>查看双盘资料</summary>
          <div className="return-comparison-mobile-info-rows">
            {[info.birth, info.target].map((rows, i) => <div key={i}>{rows.map((row, j) => <div key={j}>{row}</div>)}</div>)}
          </div>
        </details>
      )}
      {meaning.tooltip}
      {!referenceLayout && (
        <div className="wheel-aspect-legend" style={{ marginTop: 10, width: "100%", justifyContent: "center" }}>
          {([[120, '拱 120°'], [60, '六合 60°'], [90, '刑 90°'], [180, '冲 180°'], [0, '合 0°']] as const).map(([deg, text]) => (
            <span key={deg} className="legend-item"><i className="legend-dot" style={{ background: ASP_COLORS[deg] }} /><AspectIcon aspect={deg} size={13} /> {text}</span>
          ))}
        </div>
      )}
      {!referenceLayout && (
        <figcaption style={{ textAlign: "center", fontSize: 12, color: "var(--xy-text-secondary)", marginTop: 8 }}>
          内圈：{innerLabel} · 外圈：{outerLabel}；星体定位点和宫头均来自真实排盘黄经，密集文字经引线避让。
          {inside.houses.length !== 12 ? " 内圈原盘未提供全部12宫宫头，不绘制缺失宫位。" : ""}
        </figcaption>
      )}
    </figure>
  );
}
