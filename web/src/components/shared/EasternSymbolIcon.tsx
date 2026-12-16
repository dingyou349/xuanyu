import type { CSSProperties } from "react";
import { resolveChineseZodiac, resolveFourSymbol, resolveLunarMansion, resolveSolarTermGlyph, resolveWuXingGlyph, type ChineseZodiacId, type FourSymbolId, type LunarMansionId, type SolarTermId, type WuXingId } from "../../../../shared/design/easternGlyphs";
import { resolveAspectPatternGlyph, type AspectPatternId } from "../../../../shared/design/aspectPatternGlyphs";
import { CompactFramedGlyphSvg, buildIconClassName } from "./glyphIconCore";
import "./celestial-icon.css";

export { type WuXingId, type FourSymbolId, type ChineseZodiacId, type LunarMansionId, type SolarTermId, type AspectPatternId };
export type EasternIconVariant = "glyph" | "medallion" | "seal";

function renderEasternIcon({ paths, size, variant = "glyph", classVariant = variant, tone, toneMap, className, style, label, defaultLabel, decorative, title, dataAttrs }: { paths: readonly string[]; size: number | string; variant?: EasternIconVariant; classVariant?: EasternIconVariant; tone: string; toneMap?: Record<string, string>; className?: string; style?: CSSProperties; label?: string; defaultLabel: string; decorative?: boolean; title?: string; dataAttrs: Record<string, string | undefined>; }) {
  const resolvedLabel = label ?? defaultLabel;
  const toneClass = toneMap?.[tone] ?? (tone !== "inherit" ? `xy-celestial-icon--${tone}` : null);
  return <CompactFramedGlyphSvg paths={paths} size={size} variant={variant} framePreset="eastern" className={buildIconClassName(["xy-celestial-icon", `xy-celestial-icon--${classVariant}`, toneClass], className)} style={style} ariaLabel={resolvedLabel} isDecorative={decorative ?? !resolvedLabel} title={title} dataAttrs={dataAttrs} />;
}

interface SharedEasternProps<Tone extends string = "inherit" | "wuxing" | "accent" | "muted"> { size?: number | string; variant?: EasternIconVariant; tone?: Tone; className?: string; style?: CSSProperties; label?: string; decorative?: boolean; title?: string; }

export interface WuXingIconProps extends SharedEasternProps { wuxing: WuXingId | string | null | undefined; }
export function WuXingIcon({ wuxing, size = "1em", variant = "glyph", tone = "inherit", ...rest }: WuXingIconProps) {
  const spec = resolveWuXingGlyph(wuxing);
  return spec ? renderEasternIcon({ paths: spec.paths, size, variant, tone, defaultLabel: `五行${spec.zh}`, dataAttrs: { "data-wuxing-id": spec.id, "data-eastern-variant": variant }, ...rest }) : null;
}

export interface FourSymbolsIconProps extends SharedEasternProps { symbol: FourSymbolId | string | null | undefined; }
export function FourSymbolsIcon({ symbol, size = "1.15em", variant = "glyph", tone = "inherit", ...rest }: FourSymbolsIconProps) {
  const spec = resolveFourSymbol(symbol);
  return spec ? renderEasternIcon({ paths: spec.paths, size, variant, tone, defaultLabel: spec.nameZh, dataAttrs: { "data-four-symbol": spec.id, "data-wuxing-id": spec.element }, ...rest }) : null;
}

export interface ChineseZodiacIconProps extends SharedEasternProps { animal: ChineseZodiacId | string | number | null | undefined; }
export function ChineseZodiacIcon({ animal, size = "1.05em", variant = "glyph", tone = "inherit", ...rest }: ChineseZodiacIconProps) {
  const spec = resolveChineseZodiac(animal);
  return spec ? renderEasternIcon({ paths: spec.paths, size, variant, tone, defaultLabel: `生肖${spec.animalZh}`, dataAttrs: { "data-chinese-zodiac": spec.id, "data-wuxing-id": spec.element }, ...rest }) : null;
}

export interface LunarMansionIconProps extends SharedEasternProps { mansion: LunarMansionId | string | number | null | undefined; }
const PALACE_ELEMENT = { east: "wood", west: "metal", south: "fire", north: "water" } as const;
export function LunarMansionIcon({ mansion, size = "1.1em", variant = "glyph", tone = "inherit", ...rest }: LunarMansionIconProps) {
  const spec = resolveLunarMansion(mansion);
  return spec ? renderEasternIcon({ paths: spec.paths, size, variant, tone, defaultLabel: `${spec.nameZh}宿（${spec.fullZh}）`, dataAttrs: { "data-lunar-mansion": spec.id, "data-mansion-palace": spec.palace, "data-wuxing-id": PALACE_ELEMENT[spec.palace] ?? "water" }, ...rest }) : null;
}

export interface SolarTermIconProps extends SharedEasternProps<"inherit" | "season" | "accent" | "muted"> { term: SolarTermId | string | number | null | undefined; }
export function SolarTermIcon({ term, size = "1.05em", variant = "glyph", tone = "inherit", ...rest }: SolarTermIconProps) {
  const spec = resolveSolarTermGlyph(term);
  return spec ? renderEasternIcon({ paths: spec.paths, size, variant, tone, defaultLabel: spec.nameZh, dataAttrs: { "data-solar-term": spec.id, "data-season-id": spec.season }, ...rest }) : null;
}

export interface AspectPatternIconProps extends Omit<SharedEasternProps<"inherit" | "semantic" | "accent" | "muted">, "variant"> { pattern: AspectPatternId | string | null | undefined; }
export function AspectPatternIcon({ pattern, size = "1.25em", tone = "semantic", ...rest }: AspectPatternIconProps) {
  const spec = resolveAspectPatternGlyph(pattern);
  return spec ? renderEasternIcon({ paths: spec.paths, size, variant: "glyph", classVariant: "medallion", tone, toneMap: { semantic: "xy-celestial-icon--pattern" }, defaultLabel: spec.nameZh, dataAttrs: { "data-aspect-pattern": spec.id, "data-pattern-tone": spec.toneGroup }, ...rest }) : null;
}
