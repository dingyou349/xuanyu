import type { ReactNode } from "react";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { READING_ONLY_TEXT, sourceDeck } from "./starqueNativeContract";
import { nativeCardName } from "./tarotCardFields";
import { getCard } from "./decks/core78.js";
import { displayNameCn } from "./engine/cardSchema.js";
import type { TarotCardRecord } from "./tarotTypes";

/** Display original Rust/source reading fields; never recalculate divination in React. */
export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <SharedCard as="section" size="sm" className={`${INFO_CARD} starque-insight gap-1.5`}>
      <SectionHeader title={title} titleAs="h5" />
      {children}
    </SharedCard>
  );
}

export function Empty({ message }: { message: string }) {
  return <p className="starque-insight-empty">{message}</p>;
}

export function Missing() {
  return <span className="starque-field-missing">暂无数据</span>;
}

/** Missing / explicitly-null native fields are always shown as 暂无数据. */
export function field(value: unknown): ReactNode {
  if (value === undefined || value === null) return <Missing />;
  if (value === "") return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export function fieldText(value: unknown): string {
  if (value === undefined || value === null) return "暂无数据";
  if (value === "") return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export function errorText(value: unknown): string {
  return value instanceof Error ? value.message : String(value);
}

/** CORE78 id → 原版牌名（仅用于 Rust 返回的 cardId 展示，不参与判定）。 */
export function coreCardLabel(cardId: unknown): string {
  if (typeof cardId !== "number" || !Number.isInteger(cardId)) return "暂无数据";
  const card = getCard(cardId) as TarotCardRecord | null | undefined;
  const name = card?.name_cn || card?.name_en || card?.sid;
  return name ? `${name}（#${cardId}）` : `#${cardId}`;
}

export function StarqueReadingOnlyNotice({
  what = "综合",
  deckTitle,
}: {
  what?: string;
  deckTitle?: string;
}) {
  return (
    <p className="starque-reading-only" role="status">
      <b>{READING_ONLY_TEXT}</b>
      {deckTitle ? `（${deckTitle}）` : ""}；当前仅展示逐牌解析，不附带{what}、定局、精华牌与计时汇总。
    </p>
  );
}

export function respectingMissing(total: unknown, majors: unknown): ReactNode {
  return total === undefined || majors === undefined ? <Missing /> : "—";
}

export function nativeDeck(deckId: unknown): ReturnType<typeof sourceDeck> | null {
  try {
    return typeof deckId === "string" ? sourceDeck(deckId) : null;
  } catch {
    return null;
  }
}

export function nameForDeck(
  card: TarotCardRecord | Record<string, unknown> | null | undefined,
  deck: ReturnType<typeof sourceDeck> | null,
): string {
  if (!card) return "";
  const typed = card as TarotCardRecord;
  return deck?.caps.readingMethod === "tarot"
    ? (displayNameCn(typed, deck) as string) || nativeCardName(typed)
    : nativeCardName(typed);
}
