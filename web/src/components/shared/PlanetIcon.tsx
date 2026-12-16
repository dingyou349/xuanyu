import { hasPlanetGlyph, resolvePlanetGlyph, type PlanetGlyphId, type PlanetGlyphSpec } from "../../../../shared/design/planetGlyphs";
import { HorologicalIconSvg, VectorSvgGlyph, buildIconClassName, drawVectorGlyphOnCanvas, replayEngravedPolygonPath, type CommonCelestialIconProps, type CommonSvgGlyphProps, type VectorCanvasDrawOptions } from "./glyphIconCore";
import "./celestial-icon.css";

export { hasPlanetGlyph, resolvePlanetGlyph, replayEngravedPolygonPath, type PlanetGlyphId, type PlanetGlyphSpec };
export type PlanetIconVariant = "glyph" | "medallion" | "seal";
export type PlanetIconTone = "inherit" | "accent" | "muted";
export interface PlanetIconProps extends CommonCelestialIconProps { planet: string | PlanetGlyphId | null | undefined; variant?: PlanetIconVariant; tone?: PlanetIconTone; }

export function PlanetIcon({ planet, size, variant = "glyph", tone = "inherit", label, decorative, title, fallback = null, omitDataAttr = false, className, ...rest }: PlanetIconProps) {
  const spec = resolvePlanetGlyph(planet);
  if (!spec) return fallback ? <>{fallback}</> : null;
  const resolvedSize = size ?? (variant === "medallion" ? 32 : variant === "seal" ? 24 : "1em");
  return (
    <HorologicalIconSvg paths={spec.paths} fillRule={spec.fillRule} variant={variant} detailedFrame glyphViewBox={spec.viewBox} size={resolvedSize} isDecorative={decorative ?? !label} ariaLabel={label || spec.zh} title={title}
      className={buildIconClassName(["xy-celestial-icon", "xy-planet-icon", `xy-celestial-icon--${variant}`, tone !== "inherit" ? `xy-celestial-icon--${tone}` : ""], className)}
      dataAttrs={omitDataAttr ? undefined : { "data-planet-id": spec.id, "data-planet-category": spec.category, "data-planet-variant": variant, "data-planet-tone": tone }}
      {...rest}
    />
  );
}

export interface PlanetSvgIconProps extends CommonSvgGlyphProps { planet: string | PlanetGlyphId | null | undefined; }

export function PlanetSvgIcon({ planet, x, y, size = 22, ...rest }: PlanetSvgIconProps) {
  const spec = resolvePlanetGlyph(planet);
  if (!spec) return null;
  return (
    <VectorSvgGlyph paths={spec.paths} fillRule={spec.fillRule} x={x} y={y} size={size}
      dataAttrs={{ "data-planet-id": spec.id, "data-vector-planet": spec.id, "data-planet-category": spec.category, "data-glyph-x": String(x), "data-glyph-y": String(y), "data-glyph-size": String(size) }}
      {...rest}
    />
  );
}

export type DrawPlanetCanvasOptions = VectorCanvasDrawOptions;

export function drawPlanetGlyphOnCanvas(ctx: CanvasRenderingContext2D, planet: string | PlanetGlyphId | null | undefined, options: DrawPlanetCanvasOptions): boolean {
  const spec = resolvePlanetGlyph(planet);
  return spec ? drawVectorGlyphOnCanvas(ctx, `pl:${spec.id}`, spec.paths, options, spec.fillRule) : false;
}
