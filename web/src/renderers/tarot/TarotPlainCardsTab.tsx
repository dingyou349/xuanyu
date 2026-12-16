import React from "react";
import { BookOpen } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { TarotCardBack } from "./TarotCardBack";
import { TarotVectorCardFace } from "./TarotVectorCardFace";
import { sourceCardArtUrl } from "./starqueCardArt";
import {
  drawOrientation,
  nativeCardKeywords,
  nativeCardManualMeaning,
  nativeCardName,
} from "./tarotCardFields";
import { displayNameCn } from "./engine/cardSchema.js";
import { questionsOf } from "./decks/questions22.js";
import type { NativeStarqueResult, SourceDeck } from "./starqueNativeContract";
import type { TarotCardRecord, TarotDraw } from "./tarotTypes";

export interface TarotPlainCardsTabProps {
  deck: SourceDeck;
  draws: TarotDraw[];
  viewResult: NativeStarqueResult | null;
  cardStyle: "symbol" | "real";
  selectedIdx: number;
  revealedIndices: ReadonlySet<number> | null;
  onSelectCard: (idx: number) => void;
  onOpenCardDetail?: (card: TarotCardRecord, opener?: HTMLButtonElement) => void;
}

export function TarotPlainCardsTab({
  deck,
  draws,
  viewResult,
  cardStyle,
  selectedIdx,
  revealedIndices,
  onSelectCard,
  onOpenCardDetail,
}: TarotPlainCardsTabProps) {
  return (
    <div className="tarot-plain-stack">
      {draws.map((d, idx) => {
        const isRev = revealedIndices === null || revealedIndices.has(idx);
        const card: TarotCardRecord = d.card || {};
        const row = viewResult?.displayRows?.[idx];
        const name = (row?.cardId === d.cardId && row?.nameCn) || displayNameCn(card, deck) || nativeCardName(card);
        const meaning =
          (row?.cardId === d.cardId && row?.meaning) ||
          nativeCardManualMeaning(card, Boolean(d.isReversed)) ||
          nativeCardKeywords(card, Boolean(d.isReversed)).join("、");
        const artUrl = cardStyle === "real" ? sourceCardArtUrl(deck.id, card) : null;
        const qs = questionsOf(card) as string[] | null;
        return (
          <article key={`${idx}-${d.cardId ?? idx}`} className={`tarot-plain-card-item${idx === selectedIdx ? " is-selected" : ""}`}>
            <div className="tarot-inspector-thumb" aria-hidden="true">
              {!isRev ? (
                <TarotCardBack deckId={deck.id} compact />
              ) : artUrl ? (
                <img src={artUrl} alt="" className={d.isReversed ? "is-reversed" : undefined} loading="lazy" decoding="async" />
              ) : (
                <TarotVectorCardFace card={card} deckId={deck.id} isReversed={Boolean(d.isReversed)} compact />
              )}
            </div>
            <div className="tarot-plain-card-body">
              <div className="tarot-plain-card-head">
                <span className="tarot-plain-card-pos">{idx + 1}. {d.position?.label || `牌位 ${idx + 1}`}</span>
                <span className="tarot-picker-trigger-badge">{isRev ? drawOrientation(d) : "牌背"}</span>
              </div>
              <h5 className="tarot-plain-card-title">{isRev ? name : "待揭晓"}</h5>
              {d.position?.meaning ? <p className="tarot-inspector-pos-note">{d.position.meaning}</p> : null}
              {!isRev ? (
                <p className="tarot-inspector-pos-note">请点击牌桌上对应牌背翻开此牌。</p>
              ) : (
                <>
                  {meaning ? <p className="tarot-inspector-meaning">{meaning}</p> : null}
                  {Array.isArray(qs) && qs.length > 0 ? (
                    <ul className="tarot-plain-question-list">
                      {qs.slice(0, 2).map((q, qIdx) => <li key={qIdx}>{q}</li>)}
                    </ul>
                  ) : null}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <ShadcnButton type="button" variant="ghost" size="xs" onClick={() => onSelectCard(idx)}>
                      牌桌定位
                    </ShadcnButton>
                    {onOpenCardDetail ? (
                      <ShadcnButton
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={(event) => {
                          onSelectCard(idx);
                          onOpenCardDetail(card, event.currentTarget);
                        }}
                      >
                        <BookOpen size={12} aria-hidden="true" />
                        <span>单卡全典</span>
                      </ShadcnButton>
                    ) : null}
                  </div>
                </>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
