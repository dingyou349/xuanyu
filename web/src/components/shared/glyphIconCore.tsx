import type { CSSProperties, ComponentPropsWithoutRef, MouseEventHandler, ReactNode, SVGAttributes } from "react";

export type VectorFillRule = "evenodd" | "nonzero" | "inherit";

export interface CommonCelestialIconProps extends Omit<ComponentPropsWithoutRef<"svg">, "children" | "width" | "height"> {
  size?: number | string;
  label?: string;
  decorative?: boolean;
  title?: string;
  fallback?: ReactNode;
  omitDataAttr?: boolean;
}

export interface CommonSvgGlyphProps extends Omit<SVGAttributes<SVGGElement>, "children" | "color" | "x" | "y" | "transform"> {
  x: number;
  y: number;
  size?: number;
  color?: string;
  rotation?: number;
  outerTransform?: string;
  label?: string;
  title?: string;
  onClick?: MouseEventHandler<SVGGElement>;
  onMouseEnter?: MouseEventHandler<SVGGElement>;
  onMouseLeave?: MouseEventHandler<SVGGElement>;
}

export function buildIconClassName(parts: readonly (string | false | null | undefined)[], className?: string): string {
  return [...parts, className].filter(Boolean).join(" ");
}

export function renderVectorPaths(paths: readonly string[], options?: { fill?: string; fillRule?: VectorFillRule; clipRule?: VectorFillRule }) {
  const { fill, fillRule = "evenodd", clipRule = fillRule } = options ?? {};
  return paths.map((d, idx) => <path key={idx} d={d} fill={fill} fillRule={fillRule} clipRule={clipRule} />);
}

export interface BaseIconSvgProps extends Omit<ComponentPropsWithoutRef<"svg">, "children" | "width" | "height"> {
  viewBox: string;
  width: number | string;
  height: number | string;
  dataAttrs?: Record<string, string | number | undefined>;
  isDecorative: boolean;
  ariaLabel?: string;
  ariaHiddenValue?: true | "true";
  title?: string;
  style?: CSSProperties;
  children: ReactNode;
}

export function BaseIconSvg({ viewBox, width, height, dataAttrs, isDecorative, ariaLabel, ariaHiddenValue = true, title, children, ...rest }: BaseIconSvgProps) {
  return (
    <svg viewBox={viewBox} width={width} height={height} {...dataAttrs} aria-hidden={isDecorative ? ariaHiddenValue : undefined} role={isDecorative ? undefined : "img"} aria-label={isDecorative ? undefined : ariaLabel} focusable="false" {...rest}>
      {title ? <title>{title}</title> : null}
      {children}
    </svg>
  );
}

export function SealDoubleRectFrame({ detailed = true }: { detailed?: boolean }) {
  return (
    <>
      <rect x="1.5" y="1.5" width="29" height="29" rx="5.5" fill="currentColor" fillOpacity="0.08" stroke="currentColor" strokeOpacity="0.38" strokeWidth="1.15" />
      {detailed ? <rect x="3.6" y="3.6" width="24.8" height="24.8" rx="3.6" fill="none" stroke="currentColor" strokeOpacity="0.14" strokeWidth="0.65" /> : null}
    </>
  );
}

export function PlateDoubleRectFrame({ outer, inner, outerStrokeOpacity }: { outer: { x: number; y: number; width: number; height: number; rx: number }; inner: { x: number; y: number; width: number; height: number; rx: number }; outerStrokeOpacity: number }) {
  return (
    <>
      <rect {...outer} fill="currentColor" fillOpacity="0.06" stroke="currentColor" strokeOpacity={outerStrokeOpacity} strokeWidth="1.05" />
      <rect {...inner} fill="none" stroke="currentColor" strokeOpacity="0.16" strokeWidth="0.65" />
    </>
  );
}

export interface HorologicalIconSvgProps extends Omit<ComponentPropsWithoutRef<"svg">, "children" | "width" | "height"> {
  paths: readonly string[];
  fillRule?: VectorFillRule;
  variant: "glyph" | "medallion" | "seal";
  detailedFrame?: boolean;
  glyphViewBox?: string;
  size: number | string;
  isDecorative: boolean;
  ariaLabel?: string;
  title?: string;
  dataAttrs?: Record<string, string | undefined>;
}

export function HorologicalIconSvg({ paths, fillRule = "evenodd", variant, detailedFrame = true, glyphViewBox = "0 0 24 24", size, isDecorative, ariaLabel, title, dataAttrs, ...rest }: HorologicalIconSvgProps) {
  const renderedPaths = renderVectorPaths(paths, { fill: "currentColor", fillRule, clipRule: fillRule });
  if (variant === "medallion") {
    return (
      <BaseIconSvg viewBox="0 0 36 36" width={size} height={size} dataAttrs={dataAttrs} isDecorative={isDecorative} ariaLabel={ariaLabel} title={title} {...rest}>
        <circle cx="18" cy="18" r="16.5" fill="currentColor" fillOpacity="0.08" stroke="currentColor" strokeOpacity="0.36" strokeWidth="1.05" />
        {detailedFrame ? (
          <>
            <circle cx="18" cy="18" r="14.2" fill="none" stroke="currentColor" strokeOpacity="0.14" strokeWidth="0.65" />
            <path d="M18 1.5 V4.1 M34.5 18 H31.9 M18 34.5 V31.9 M1.5 18 H4.1" stroke="currentColor" strokeOpacity="0.52" strokeWidth="1.05" strokeLinecap="round" />
          </>
        ) : null}
        <g transform="translate(7.5 7.5) scale(0.875)">{renderedPaths}</g>
      </BaseIconSvg>
    );
  }
  if (variant === "seal") {
    return (
      <BaseIconSvg viewBox="0 0 32 32" width={size} height={size} dataAttrs={dataAttrs} isDecorative={isDecorative} ariaLabel={ariaLabel} title={title} {...rest}>
        <SealDoubleRectFrame detailed={detailedFrame} />
        <g transform="translate(6.4 6.4) scale(0.8)">{renderedPaths}</g>
      </BaseIconSvg>
    );
  }
  return <BaseIconSvg viewBox={glyphViewBox} width={size} height={size} dataAttrs={dataAttrs} isDecorative={isDecorative} ariaLabel={ariaLabel} title={title} {...rest}>{renderedPaths}</BaseIconSvg>;
}

const COMPACT_FRAME_PRESETS = {
  eastern: {
    medallionScale: 0.64, sealScale: 0.68,
    circleOuter: { r: 10.9, fillOpacity: 0.08, strokeOpacity: 0.42, strokeWidth: 0.95 },
    circleInner: { r: 9.05, strokeOpacity: 0.2, strokeWidth: 0.55 },
    rectOuter: { x: 1.9, y: 1.9, width: 20.2, height: 20.2, rx: 3.4, fillOpacity: 0.08, strokeOpacity: 0.44, strokeWidth: 1 },
    rectInner: { x: 3.8, y: 3.8, width: 16.4, height: 16.4, rx: 2.1, strokeOpacity: 0.2, strokeWidth: 0.55 },
  },
  element: {
    medallionScale: 0.62, sealScale: 0.68,
    circleOuter: { r: 10.8, fillOpacity: 0.09, strokeOpacity: 0.44, strokeWidth: 1 },
    circleInner: { r: 8.8, strokeOpacity: 0.22, strokeWidth: 0.6 },
    rectOuter: { x: 2.2, y: 2.2, width: 19.6, height: 19.6, rx: 3.4, fillOpacity: 0.08, strokeOpacity: 0.45, strokeWidth: 1.05 },
    rectInner: { x: 4.1, y: 4.1, width: 15.8, height: 15.8, rx: 2.1, strokeOpacity: 0.22, strokeWidth: 0.55 },
  },
} as const;

export function CompactFramedGlyphSvg({ paths, size = "1em", variant = "glyph", framePreset = "eastern", className, style, ariaLabel, isDecorative, title, dataAttrs }: { paths: readonly string[]; size?: number | string; variant?: "glyph" | "medallion" | "seal"; framePreset?: keyof typeof COMPACT_FRAME_PRESETS; className?: string; style?: CSSProperties; ariaLabel?: string; isDecorative: boolean; title?: string; dataAttrs: Record<string, string | undefined>; }) {
  const preset = COMPACT_FRAME_PRESETS[framePreset];
  const computedSize = typeof size === "number" ? `${size}px` : size;
  const innerTransform = variant === "medallion" ? `translate(12 12) scale(${preset.medallionScale}) translate(-12 -12)` : variant === "seal" ? `translate(12 12) scale(${preset.sealScale}) translate(-12 -12)` : undefined;
  const frameAttr = framePreset === "eastern" ? { "aria-hidden": "true" as const } : {};
  return (
    <BaseIconSvg viewBox="0 0 24 24" width={computedSize} height={computedSize} fill="none" className={className} style={style} dataAttrs={dataAttrs} isDecorative={isDecorative} ariaLabel={ariaLabel} ariaHiddenValue="true" title={title}>
      {variant === "medallion" ? <g {...frameAttr}><circle cx="12" cy="12" fill="currentColor" stroke="currentColor" {...preset.circleOuter} /><circle cx="12" cy="12" stroke="currentColor" {...preset.circleInner} /></g> : null}
      {variant === "seal" ? <g {...frameAttr}><rect fill="currentColor" stroke="currentColor" {...preset.rectOuter} /><rect stroke="currentColor" {...preset.rectInner} /></g> : null}
      <g transform={innerTransform}>{renderVectorPaths(paths, { fill: "currentColor", fillRule: "evenodd" })}</g>
    </BaseIconSvg>
  );
}

export interface VectorSvgGlyphProps extends CommonSvgGlyphProps {
  paths: readonly string[];
  fillRule?: VectorFillRule;
  size: number;
  dataAttrs?: Record<string, string | number | undefined>;
}

export function VectorSvgGlyph({ paths, fillRule = "evenodd", x, y, size, color, rotation = 0, outerTransform, label, title, dataAttrs, pointerEvents, ...rest }: VectorSvgGlyphProps) {
  const scale = size / 24;
  const innerTransform = `translate(${x} ${y})${rotation ? ` rotate(${rotation})` : ""} scale(${scale}) translate(-12 -12)`;
  const combinedTransform = outerTransform ? `${outerTransform} ${innerTransform}` : innerTransform;
  return (
    <g role={label ? "img" : undefined} aria-label={label} {...dataAttrs} transform={combinedTransform} fill={color} pointerEvents={pointerEvents} {...rest}>
      {title ? <title>{title}</title> : null}
      {renderVectorPaths(paths, { fillRule, clipRule: fillRule })}
    </g>
  );
}

export interface VectorCanvasDrawOptions { x: number; y: number; size: number; color: string; shadowColor?: string; shadowBlur?: number; rotationRad?: number; alpha?: number; }
const SHARED_PATH2D_CACHE = new Map<string, Path2D[]>();

export function replayEngravedPolygonPath(ctx: CanvasRenderingContext2D, d: string, fillRule: VectorFillRule = "evenodd"): void {
  const tokens = d.match(/[MLZ]|-?\d+(?:\.\d+)?/g);
  if (!tokens) return;
  ctx.beginPath();
  let i = 0, cmd = "";
  while (i < tokens.length) {
    const tok = tokens[i];
    if (tok === "M" || tok === "L" || tok === "Z") { cmd = tok; i += 1; if (cmd === "Z") ctx.closePath(); continue; }
    const px = Number(tok), py = Number(tokens[i + 1]); i += 2;
    if (cmd === "M") { ctx.moveTo(px, py); cmd = "L"; } else if (cmd === "L") ctx.lineTo(px, py);
  }
  ctx.fill(fillRule === "inherit" ? "evenodd" : fillRule);
}

export function drawVectorGlyphOnCanvas(ctx: CanvasRenderingContext2D, cacheKey: string, paths: readonly string[], options: VectorCanvasDrawOptions, fillRule: VectorFillRule = "evenodd"): boolean {
  const { x, y, size, color, shadowColor, shadowBlur, rotationRad, alpha } = options;
  const scale = size / 24;
  const canvasRule: CanvasFillRule = fillRule === "inherit" ? "evenodd" : fillRule;
  ctx.save();
  if (alpha !== undefined) ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  if (rotationRad) ctx.rotate(rotationRad);
  ctx.scale(scale, scale);
  ctx.translate(-12, -12);
  ctx.fillStyle = color;
  if (shadowColor && shadowBlur) { ctx.shadowColor = shadowColor; ctx.shadowBlur = shadowBlur; }
  if (typeof Path2D !== "undefined") {
    let cached = SHARED_PATH2D_CACHE.get(cacheKey);
    if (!cached) { cached = paths.map((d) => new Path2D(d)); SHARED_PATH2D_CACHE.set(cacheKey, cached); }
    for (const p of cached) ctx.fill(p, canvasRule);
  } else {
    for (const d of paths) replayEngravedPolygonPath(ctx, d, canvasRule);
  }
  ctx.restore();
  return true;
}
