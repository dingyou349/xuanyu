import type { CSSProperties } from "react";
import { resolveElementGlyph, type AlchemicalElementId } from "../../../../shared/design/celestialGlyphs";
import { CompactFramedGlyphSvg, buildIconClassName, renderVectorPaths } from "./glyphIconCore";
import "./celestial-icon.css";

export { resolveElementGlyph, type AlchemicalElementId };
export type ElementIconVariant = "glyph" | "medallion" | "seal";
export type ElementIconTone = "inherit" | "element" | "accent" | "muted";
export interface ElementIconProps { element: AlchemicalElementId | string | null | undefined; size?: number | string; variant?: ElementIconVariant; tone?: ElementIconTone; className?: string; style?: CSSProperties; label?: string; decorative?: boolean; title?: string; }

/** 全站统一铜版微斜角炼金元素矢量组件（火 / 水 / 风 / 土 / 以太）。 */
export function ElementIcon({ element, size = "1em", variant = "glyph", tone = "inherit", className, style, label, decorative, title }: ElementIconProps) {
  const spec = resolveElementGlyph(element);
  if (!spec) return null;
  return (
    <CompactFramedGlyphSvg paths={spec.paths} size={size} variant={variant} framePreset="element"
      className={buildIconClassName(["xy-celestial-icon", `xy-celestial-icon--${variant}`, tone !== "inherit" ? `xy-celestial-icon--${tone}` : null], className)}
      style={style} ariaLabel={label ?? `${spec.nameZh}元素`} isDecorative={decorative ?? !label} title={title}
      dataAttrs={{ "data-element-id": spec.id, "data-element-variant": variant }}
    />
  );
}

export interface ElementSvgIconProps { element: AlchemicalElementId | string | null | undefined; x?: number; y?: number; size?: number; fill?: string; opacity?: number; className?: string; }

/** 2D SVG 画布内直接嵌入的纯 `<g>` 炼金元素矢量节点。 */
export function ElementSvgIcon({ element, x = 0, y = 0, size = 16, fill = "currentColor", opacity, className }: ElementSvgIconProps) {
  const spec = resolveElementGlyph(element);
  if (!spec) return null;
  return (
    <g transform={`translate(${x - size / 2}, ${y - size / 2}) scale(${size / 24})`} opacity={opacity} className={className} data-element-id={spec.id}>
      {renderVectorPaths(spec.paths, { fill })}
    </g>
  );
}
