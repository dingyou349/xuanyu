import type { ComponentPropsWithoutRef } from "react";
import { getZodiacSign, ZODIAC_GLYPH_FONT, type ZODIAC_SIGNS } from "./astroConstants";

export function ZodiacGlyph({
  sign,
  className,
  label,
  ...props
}: Omit<ComponentPropsWithoutRef<"span">, "children"> & { sign: string | number; label?: string }) {
  const entry = getZodiacSign(sign);
  if (!entry) return null;
  return <span
    aria-hidden={label ? undefined : true}
    role={label ? "img" : undefined}
    aria-label={label}
    {...props}
    className={className ? `astro-zodiac-glyph ${className}` : "astro-zodiac-glyph"}
    data-zodiac-sign={entry.id}
  >{entry.glyph}</span>;
}

export function ZodiacSvgGlyph({
  sign,
  ...props
}: Omit<ComponentPropsWithoutRef<"text">, "children"> & { sign: typeof ZODIAC_SIGNS[number] }) {
  return <text role="img" aria-label={`${sign.zh}座`} {...props}
    data-zodiac-sign={sign.id} fontFamily={ZODIAC_GLYPH_FONT} fontWeight="normal">{sign.glyph}</text>;
}
