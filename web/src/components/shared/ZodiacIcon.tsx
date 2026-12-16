import { resolveZodiacSign, zodiacSignFromLongitude, type ZodiacGlyphSpec, type ZodiacSignId } from "../../../../shared/design/zodiacGlyphs";
import { HorologicalIconSvg, VectorSvgGlyph, buildIconClassName, drawVectorGlyphOnCanvas, type CommonCelestialIconProps, type CommonSvgGlyphProps, type VectorCanvasDrawOptions } from "./glyphIconCore";
import "./zodiac-icon.css";

export { resolveZodiacSign, zodiacSignFromLongitude, type ZodiacGlyphSpec, type ZodiacSignId };
export type ZodiacIconVariant = "glyph" | "medallion" | "seal";
export type ZodiacIconTone = "inherit" | "element" | "accent" | "muted";
export interface ZodiacIconProps extends Omit<CommonCelestialIconProps, "fallback"> { sign: string | number | ZodiacSignId | null | undefined; variant?: ZodiacIconVariant; tone?: ZodiacIconTone; }

export function ZodiacIcon({ sign, size, variant = "glyph", tone = "inherit", label, decorative, title, omitDataAttr = false, className, ...rest }: ZodiacIconProps) {
  const spec = resolveZodiacSign(sign);
  if (!spec) return null;
  const resolvedSize = size ?? (variant === "medallion" ? 32 : variant === "seal" ? 24 : "1em");
  return (
    <HorologicalIconSvg paths={spec.paths} fillRule={spec.fillRule} variant={variant} detailedFrame glyphViewBox={spec.viewBox} size={resolvedSize} isDecorative={decorative ?? !label} ariaLabel={label || spec.zhFull} title={title}
      className={buildIconClassName(["xy-zodiac-icon", `xy-zodiac-icon--${variant}`, tone !== "inherit" ? `xy-zodiac-icon--${tone}` : ""], className)}
      dataAttrs={omitDataAttr ? undefined : { "data-zodiac-sign": spec.id, "data-zodiac-element": spec.element, "data-zodiac-variant": variant, "data-zodiac-tone": tone }}
      {...rest}
    />
  );
}

export interface ZodiacSvgIconProps extends CommonSvgGlyphProps { sign: string | number | ZodiacSignId | null | undefined; }

export function ZodiacSvgIcon({ sign, x, y, size = 22, ...rest }: ZodiacSvgIconProps) {
  const spec = resolveZodiacSign(sign);
  if (!spec) return null;
  return (
    <VectorSvgGlyph paths={spec.paths} fillRule={spec.fillRule} x={x} y={y} size={size}
      dataAttrs={{ "data-zodiac-sign": spec.id, "data-vector-sign": spec.id, "data-zodiac-element": spec.element }}
      {...rest}
    />
  );
}

export type DrawZodiacCanvasOptions = VectorCanvasDrawOptions;

export function drawZodiacGlyphOnCanvas(ctx: CanvasRenderingContext2D, sign: string | number | ZodiacSignId | null | undefined, options: DrawZodiacCanvasOptions): boolean {
  const spec = resolveZodiacSign(sign);
  return spec ? drawVectorGlyphOnCanvas(ctx, `zod:${spec.id}`, spec.paths, options, spec.fillRule) : false;
}
