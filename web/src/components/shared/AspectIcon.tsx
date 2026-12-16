import { resolveAspectGlyph, resolveMotionGlyph, type AspectGlyphId, type MotionGlyphId } from "../../../../shared/design/aspectGlyphs";
import { HorologicalIconSvg, VectorSvgGlyph, buildIconClassName, drawVectorGlyphOnCanvas, type CommonCelestialIconProps, type CommonSvgGlyphProps, type VectorCanvasDrawOptions } from "./glyphIconCore";
import "./celestial-icon.css";

export { resolveAspectGlyph, type AspectGlyphId, type MotionGlyphId };
export type AspectIconVariant = "glyph" | "medallion" | "seal";
export type AspectIconTone = "inherit" | "semantic" | "accent" | "muted";
export interface AspectIconProps extends CommonCelestialIconProps { aspect: number | string | AspectGlyphId | null | undefined; variant?: AspectIconVariant; tone?: AspectIconTone; }

export function AspectIcon({ aspect, size, variant = "glyph", tone = "inherit", label, decorative, title, fallback = null, omitDataAttr = false, className, ...rest }: AspectIconProps) {
  const spec = resolveAspectGlyph(aspect);
  if (!spec) return fallback ? <>{fallback}</> : null;
  const resolvedSize = size ?? (variant === "medallion" ? 28 : variant === "seal" ? 22 : "1em");
  return (
    <HorologicalIconSvg paths={spec.paths} variant={variant} detailedFrame={false} glyphViewBox={spec.viewBox} size={resolvedSize} isDecorative={decorative ?? !label} ariaLabel={label || spec.zh} title={title}
      className={buildIconClassName(["xy-celestial-icon", "xy-aspect-icon", `xy-celestial-icon--${variant}`, tone !== "inherit" ? `xy-celestial-icon--${tone}` : ""], className)}
      dataAttrs={omitDataAttr ? undefined : { "data-aspect-id": spec.id, "data-aspect-category": spec.category, "data-aspect-variant": variant }}
      {...rest}
    />
  );
}

export interface AspectSvgIconProps extends CommonSvgGlyphProps { aspect: number | string | AspectGlyphId | null | undefined; }

export function AspectSvgIcon({ aspect, x, y, size = 14, ...rest }: AspectSvgIconProps) {
  const spec = resolveAspectGlyph(aspect);
  if (!spec) return null;
  return (
    <VectorSvgGlyph paths={spec.paths} x={x} y={y} size={size}
      dataAttrs={{ "data-aspect-id": spec.id, "data-vector-aspect": spec.degree !== null ? spec.degree : spec.id, "data-glyph-x": String(x), "data-glyph-y": String(y), "data-glyph-size": String(size) }}
      {...rest}
    />
  );
}

export interface MotionIconProps extends Omit<CommonCelestialIconProps, "fallback"> { motion: string | MotionGlyphId | null | undefined; variant?: "glyph" | "seal"; tone?: AspectIconTone; }

export function MotionIcon({ motion, size, variant = "glyph", tone = "inherit", label, decorative, title, omitDataAttr = false, className, ...rest }: MotionIconProps) {
  const spec = resolveMotionGlyph(motion);
  if (!spec) return null;
  const resolvedSize = size ?? (variant === "seal" ? 20 : "0.95em");
  return (
    <HorologicalIconSvg paths={spec.paths} variant={variant} detailedFrame={false} glyphViewBox={spec.viewBox} size={resolvedSize} isDecorative={decorative ?? !label} ariaLabel={label || spec.zh} title={title}
      className={buildIconClassName(["xy-celestial-icon", "xy-motion-icon", `xy-celestial-icon--${variant}`, tone !== "inherit" ? `xy-celestial-icon--${tone}` : ""], className)}
      dataAttrs={omitDataAttr ? undefined : { "data-motion-id": spec.id }}
      {...rest}
    />
  );
}

export interface MotionSvgIconProps extends Omit<CommonSvgGlyphProps, "onClick" | "onMouseEnter" | "onMouseLeave"> { motion: string | MotionGlyphId | null | undefined; }

export function MotionSvgIcon({ motion, x, y, size = 11, ...rest }: MotionSvgIconProps) {
  const spec = resolveMotionGlyph(motion);
  if (!spec) return null;
  return (
    <VectorSvgGlyph paths={spec.paths} x={x} y={y} size={size}
      dataAttrs={{ "data-motion-id": spec.id, "data-vector-retro": spec.id === "retrograde" ? "true" : undefined, "data-glyph-x": String(x), "data-glyph-y": String(y), "data-glyph-size": String(size) }}
      {...rest}
    />
  );
}

export type DrawAspectCanvasOptions = VectorCanvasDrawOptions;

export function drawAspectGlyphOnCanvas(ctx: CanvasRenderingContext2D, aspect: number | string | AspectGlyphId | null | undefined, options: DrawAspectCanvasOptions): boolean {
  const spec = resolveAspectGlyph(aspect);
  return spec ? drawVectorGlyphOnCanvas(ctx, `asp:${spec.id}`, spec.paths, options) : false;
}

export function drawMotionGlyphOnCanvas(ctx: CanvasRenderingContext2D, motion: string | MotionGlyphId | null | undefined, options: DrawAspectCanvasOptions): boolean {
  const spec = resolveMotionGlyph(motion);
  return spec ? drawVectorGlyphOnCanvas(ctx, `mot:${spec.id}`, spec.paths, options) : false;
}
