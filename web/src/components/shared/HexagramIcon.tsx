import { buildSongYaoBarPath, resolveHexagram, resolveTrigram, type TrigramId, type YaoBit } from "../../../../shared/design/hexagramGlyphs";
import { BaseIconSvg, PlateDoubleRectFrame, SealDoubleRectFrame, buildIconClassName, type CommonCelestialIconProps } from "./glyphIconCore";
import "./celestial-icon.css";

export { type TrigramId, type YaoBit };
export type HexagramIconVariant = "glyph" | "seal" | "plate";
export type HexagramIconTone = "inherit" | "accent" | "muted";

function renderYaoBars(bitsBottomToTop: readonly YaoBit[], options: { x: number; y: number; width: number; height: number; movingSet?: ReadonlySet<number>; showMovingMarker?: boolean; }) {
  const { x, y, width, height, movingSet, showMovingMarker = false } = options;
  const count = bitsBottomToTop.length, isHex = count === 6;
  const trigramSplitGap = isHex ? height * 0.085 : 0;
  const barThickness = isHex ? height * 0.105 : height * 0.21;
  const stepGap = count > 1 ? (height - count * barThickness - trigramSplitGap) / (count - 1) : 0;
  const markerReserve = showMovingMarker && movingSet && movingSet.size > 0 ? width * 0.2 : 0;
  const barWidth = width - markerReserve, yinGap = barWidth * 0.19, halfWidth = (barWidth - yinGap) / 2;
  const nodes = [];
  for (let row = 0; row < count; row += 1) {
    const yaoPos = count - row, bit = bitsBottomToTop[yaoPos - 1];
    const barY = y + row * (barThickness + stepGap) + (isHex && row >= 3 ? trigramSplitGap : 0);
    const isMoving = Boolean(movingSet?.has(yaoPos)), fill = isMoving ? "var(--xy-hex-moving)" : "currentColor";
    if (bit === 1) {
      nodes.push(<path key={`yao-${yaoPos}`} d={buildSongYaoBarPath(x, barY, barWidth, barThickness)} fill={fill} data-yao-pos={yaoPos} data-yao-bit="1" data-yao-moving={isMoving ? "true" : undefined} />);
    } else {
      nodes.push(
        <g key={`yao-${yaoPos}`} fill={fill} data-yao-pos={yaoPos} data-yao-bit="0" data-yao-moving={isMoving ? "true" : undefined}>
          <path d={buildSongYaoBarPath(x, barY, halfWidth, barThickness)} />
          <path d={buildSongYaoBarPath(x + halfWidth + yinGap, barY, halfWidth, barThickness)} />
        </g>,
      );
    }
    if (isMoving && showMovingMarker && markerReserve > 0) {
      const mx = x + barWidth + markerReserve * 0.56, my = barY + barThickness / 2, mr = Math.min(barThickness * 0.62, markerReserve * 0.34);
      nodes.push(bit === 1
        ? <circle key={`move-${yaoPos}`} cx={mx} cy={my} r={mr} fill="none" stroke="var(--xy-hex-moving)" strokeWidth={Math.max(0.75, barThickness * 0.35)} data-moving-marker="yang" />
        : <path key={`move-${yaoPos}`} d={`M${(mx - mr).toFixed(2)} ${(my - mr).toFixed(2)} L${(mx + mr).toFixed(2)} ${(my + mr).toFixed(2)} M${(mx + mr).toFixed(2)} ${(my - mr).toFixed(2)} L${(mx - mr).toFixed(2)} ${(my + mr).toFixed(2)}`} fill="none" stroke="var(--xy-hex-moving)" strokeWidth={Math.max(0.75, barThickness * 0.36)} strokeLinecap="round" data-moving-marker="yin" />);
    }
  }
  return nodes;
}

export interface TrigramIconProps extends Omit<CommonCelestialIconProps, "fallback" | "omitDataAttr"> { trigram: string | TrigramId | readonly (0 | 1 | boolean)[] | null | undefined; variant?: HexagramIconVariant; tone?: HexagramIconTone; }

export function TrigramIcon({ trigram, size, variant = "glyph", tone = "inherit", label, decorative, title, className, ...rest }: TrigramIconProps) {
  const spec = resolveTrigram(trigram);
  if (!spec) return null;
  const resolvedSize = size ?? (variant === "plate" ? 28 : variant === "seal" ? 24 : "1em");
  const box = variant === "seal" ? { x: 7.2, y: 8.6, width: 17.6, height: 14.8 } : variant === "plate" ? { x: 7, y: 9.2, width: 18, height: 13.6 } : { x: 2.8, y: 5.2, width: 18.4, height: 13.6 };
  return (
    <BaseIconSvg viewBox={variant === "glyph" ? "0 0 24 24" : "0 0 32 32"} width={resolvedSize} height={resolvedSize}
      className={buildIconClassName(["xy-celestial-icon", "xy-trigram-icon", `xy-celestial-icon--${variant}`, tone !== "inherit" ? `xy-celestial-icon--${tone}` : ""], className)}
      dataAttrs={{ "data-trigram-id": spec.id, "data-trigram-bits": spec.bits.join(""), "data-trigram-variant": variant }}
      isDecorative={decorative ?? !label} ariaLabel={label || `${spec.zh}卦`} title={title} {...rest}
    >
      {variant === "seal" ? <SealDoubleRectFrame detailed /> : null}
      {variant === "plate" ? <PlateDoubleRectFrame outer={{ x: 1.5, y: 3.5, width: 29, height: 25, rx: 3 }} inner={{ x: 3.6, y: 5.6, width: 24.8, height: 20.8, rx: 1.6 }} outerStrokeOpacity={0.4} /> : null}
      {renderYaoBars(spec.bits, box)}
    </BaseIconSvg>
  );
}

export interface HexagramIconProps extends Omit<CommonCelestialIconProps, "fallback" | "omitDataAttr"> { hexagram?: number | string | null; bits?: readonly (0 | 1 | boolean)[]; movingLines?: readonly number[]; variant?: HexagramIconVariant; tone?: HexagramIconTone; }

export function HexagramIcon({ hexagram, bits, movingLines, size, variant = "glyph", tone = "inherit", label, decorative, title, className, ...rest }: HexagramIconProps) {
  const normalizedBits: readonly YaoBit[] | null = bits && bits.length === 6 ? (bits.map((b) => (b ? 1 : 0)) as readonly YaoBit[]) : null;
  const spec = normalizedBits ? resolveHexagram(normalizedBits) : resolveHexagram(hexagram);
  const resolvedBits = normalizedBits ?? spec?.bits ?? null;
  if (!resolvedBits) return null;
  const movingSet = movingLines && movingLines.length > 0 ? new Set(movingLines) : undefined;
  const resolvedSize = size ?? (variant === "plate" ? 32 : variant === "seal" ? 26 : "1.15em");
  const box = variant === "seal" ? { x: 6.4, y: 6.2, width: 19.2, height: 19.6 } : variant === "plate" ? { x: 5.8, y: 6.2, width: 18.4, height: 23.6 } : { x: 2.6, y: 2.6, width: 18.8, height: 18.8 };
  return (
    <BaseIconSvg viewBox={variant === "seal" ? "0 0 32 32" : variant === "plate" ? "0 0 30 36" : "0 0 24 24"} width={resolvedSize} height={resolvedSize}
      className={buildIconClassName(["xy-celestial-icon", "xy-hexagram-icon", `xy-celestial-icon--${variant}`, tone !== "inherit" ? `xy-celestial-icon--${tone}` : ""], className)}
      dataAttrs={{ "data-hexagram-kw": spec ? String(spec.kingWen) : undefined, "data-hexagram-bits": resolvedBits.join(""), "data-hexagram-variant": variant }}
      isDecorative={decorative ?? !label} ariaLabel={label || (spec ? `${spec.fullName}卦` : "六爻卦画")} title={title} {...rest}
    >
      {variant === "seal" ? <SealDoubleRectFrame detailed /> : null}
      {variant === "plate" ? <PlateDoubleRectFrame outer={{ x: 1.4, y: 1.4, width: 27.2, height: 33.2, rx: 3.2 }} inner={{ x: 3.4, y: 3.4, width: 23.2, height: 29.2, rx: 1.8 }} outerStrokeOpacity={0.42} /> : null}
      {renderYaoBars(resolvedBits, { ...box, movingSet, showMovingMarker: true })}
    </BaseIconSvg>
  );
}
