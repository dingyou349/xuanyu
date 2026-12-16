/**
 * Native StarQue card field readers.
 *
 * The Rust reading envelope carries the original deck-card fields
 * (`keywords_upright`, `keywords_reversed`, `meaningsManual`, `astro`).
 * The frontend only selects the field that matches the draw orientation;
 * it never derives, translates or fabricates a meaning.
 */

import type { TarotCardHolder, TarotCardRecord } from "./tarotTypes";

export function nativeCardKeywords(card: TarotCardRecord | null | undefined, isReversed: boolean): string[] {
  if (!card) return [];
  const oriented = isReversed ? card.keywords_reversed : card.keywords_upright;
  const fallback = card.keywords;
  const value = Array.isArray(oriented) ? oriented : Array.isArray(fallback) ? fallback : [];
  return value.map((item: unknown) => String(item)).filter((item: string) => item.length > 0);
}

function nativeCardKeywordText(
  card: TarotCardRecord | null | undefined,
  isReversed: boolean,
  separator = "、",
): string {
  return nativeCardKeywords(card, isReversed).join(separator);
}

export function nativeCardManualMeaning(card: TarotCardRecord | null | undefined, isReversed: boolean): string | null {
  const manual = card?.meaningsManual;
  const value = isReversed ? manual?.rev : manual?.up;
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export function nativeCardAstro(card: TarotCardRecord | null | undefined): string | null {
  const value = card?.astro ?? card?.astrology;
  if (value === null || value === undefined || value === "") return null;
  return typeof value === "string" ? value : JSON.stringify(value);
}

export function nativeCardName(card: TarotCardRecord | null | undefined, fallback = "牌"): string {
  return String(card?.name_cn || card?.name_en || card?.sid || fallback);
}

export type DrawOrientation = "横置" | "逆位" | "正位";

export function drawOrientation(draw: TarotCardHolder | null | undefined): DrawOrientation {
  if (draw?.crossed) return "横置";
  return draw?.isReversed ? "逆位" : "正位";
}
