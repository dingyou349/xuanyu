import type { ComponentPropsWithoutRef, SVGAttributes } from "react";
import {
  ZodiacIcon,
  ZodiacSvgIcon,
  type ZodiacIconTone,
  type ZodiacIconVariant,
} from "../../components/shared/ZodiacIcon";
import { getZodiacSign, type ZODIAC_SIGNS } from "./astroConstants";

export function ZodiacGlyph({
  sign,
  className,
  label,
  variant = "glyph",
  tone = "inherit",
  size,
  ...props
}: Omit<ComponentPropsWithoutRef<"span">, "children"> & {
  sign: string | number;
  label?: string;
  variant?: ZodiacIconVariant;
  tone?: ZodiacIconTone;
  size?: number | string;
}) {
  const entry = getZodiacSign(sign);
  if (!entry) return null;
  return (
    <span
      aria-hidden={label ? undefined : true}
      role={label ? "img" : undefined}
      aria-label={label}
      {...props}
      className={className ? `astro-zodiac-glyph ${className}` : "astro-zodiac-glyph"}
      data-zodiac-sign={entry.id}
    >
      <ZodiacIcon
        sign={entry.id}
        variant={variant}
        tone={tone}
        size={size ?? (variant === "glyph" ? "1em" : undefined)}
        decorative
        omitDataAttr
      />
    </span>
  );
}

function parseSvgNumber(value: number | string | undefined, fallback: number): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number.parseFloat(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

export function ZodiacSvgGlyph({
  sign,
  x,
  y,
  size,
  fontSize,
  fill,
  stroke: _stroke,
  textAnchor,
  dominantBaseline,
  transform,
  fontFamily: _fontFamily,
  fontWeight: _fontWeight,
  ...rest
}: Omit<SVGAttributes<SVGGElement>, "children" | "x" | "y" | "transform" | "color"> & {
  sign: typeof ZODIAC_SIGNS[number] | string | number;
  x?: number | string;
  y?: number | string;
  size?: number;
  fontSize?: number | string;
  textAnchor?: "start" | "middle" | "end" | "inherit";
  dominantBaseline?: string;
  transform?: string;
  fontFamily?: string;
  fontWeight?: number | string;
}) {
  const entry = typeof sign === "object" && sign !== null ? sign : getZodiacSign(sign);
  if (!entry) return null;

  const numSize = size ?? parseSvgNumber(fontSize, 20);
  const rawX = parseSvgNumber(x, 0);
  const rawY = parseSvgNumber(y, 0);
  // Preserve legacy SVG <text> alignment semantics when callers pass start/alphabetic coords (e.g. Asc/MC labels).
  const cx =
    textAnchor === "middle"
      ? rawX
      : textAnchor === "end"
        ? rawX - numSize * 0.5
        : textAnchor === "start" || textAnchor === undefined
          ? rawX + numSize * 0.5
          : rawX;
  const cy =
    dominantBaseline === "central" || dominantBaseline === "middle"
      ? rawY
      : rawY - numSize * 0.36;

  return (
    <ZodiacSvgIcon
      sign={entry.id}
      x={cx}
      y={cy}
      size={numSize}
      color={typeof fill === "string" ? fill : undefined}
      outerTransform={transform}
      aria-label={`${entry.zh}座`}
      {...rest}
    />
  );
}
