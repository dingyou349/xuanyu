import React, { useEffect, useState } from "react";
import { RitualCard3D, useRitualMotion } from "@/components/ritual";
import { sourceDeck } from "./starqueNativeContract";
import { resolveTarotArtSrc, sourceCardArtUrl } from "./starqueCardArt";
import { displayNameCn } from "./engine/cardSchema.js";
import { drawOrientation, nativeCardName } from "./tarotCardFields";
import { TarotCardBack } from "./TarotCardBack";
import { TarotVectorCardFace } from "./TarotVectorCardFace";
import { playTarotCue } from "./tarotRitualAudio";
import type { TarotCardHolder, TarotCardRecord } from "./tarotTypes";

export interface TarotSpecialCardsTrayProps {
  deckId: string;
  seedKey: string;
  cardStyle: "symbol" | "real";
  cutCard?: TarotCardHolder | null;
  bottomCard?: TarotCardHolder | null;
  allMainRevealed: boolean;
  isRitualDeal: boolean;
  soundEnabled: boolean;
  onOpenCardDetail?: (card: TarotCardRecord, opener?: HTMLButtonElement) => void;
}

interface SpecialSlotItem {
  key: "cut" | "bottom";
  roleLabel: string;
  hint: string;
  holder: TarotCardHolder & { card: TarotCardRecord };
}

/**
 * Dedicated interactive flip-card tray for engine-native Cut Card (切牌·问卜者心态)
 * and Bottom Card (牌底牌·隐性基调), synced with ritual face-down & reveal-all choreography.
 */
export function TarotSpecialCardsTray({
  deckId,
  seedKey,
  cardStyle,
  cutCard,
  bottomCard,
  allMainRevealed,
  isRitualDeal,
  soundEnabled,
  onOpenCardDetail,
}: TarotSpecialCardsTrayProps) {
  const { fireFlipCue } = useRitualMotion();
  const [revealed, setRevealed] = useState<Record<"cut" | "bottom", boolean>>({
    cut: !isRitualDeal,
    bottom: !isRitualDeal,
  });
  const [brokenArt, setBrokenArt] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setRevealed({ cut: !isRitualDeal, bottom: !isRitualDeal });
    setBrokenArt({});
  }, [seedKey, deckId, isRitualDeal]);

  useEffect(() => {
    if (allMainRevealed) {
      setRevealed({ cut: true, bottom: true });
    }
  }, [allMainRevealed]);

  const items: SpecialSlotItem[] = [];
  if (cutCard?.card) {
    items.push({ key: "cut", roleLabel: "切牌 · 问卜者心态", hint: "点击翻看切牌", holder: { ...cutCard, card: cutCard.card } });
  }
  if (bottomCard?.card) {
    items.push({ key: "bottom", roleLabel: "牌底牌 · 隐性基调", hint: "点击翻看牌底", holder: { ...bottomCard, card: bottomCard.card } });
  }
  if (!items.length) return null;

  const deck = sourceDeck(deckId);

  return (
    <aside
      className="tarot-special-cards-tray"
      aria-label="切牌与牌底牌专属位"
      data-testid="tarot-special-cards-tray"
    >
      {items.map((item) => {
        const isUp = revealed[item.key];
        const card = item.holder.card;
        const reversed = Boolean(item.holder.isReversed);
        const name = displayNameCn(card, deck) || nativeCardName(card);
        const orient = drawOrientation(item.holder);
        const rawArt = cardStyle === "real" ? resolveTarotArtSrc(sourceCardArtUrl(deckId, card)) : null;
        const art = rawArt && !brokenArt[item.key] ? rawArt : null;

        return (
          <button
            key={item.key}
            type="button"
            className={`tarot-special-slot-btn${isUp ? " is-revealed" : " is-sealed"}`}
            data-testid={`tarot-special-slot-${item.key}`}
            aria-label={isUp ? `${item.roleLabel}：${name}（${orient}）` : `翻开${item.roleLabel}`}
            onClick={(e) => {
              if (!isUp) {
                fireFlipCue();
                playTarotCue("flip", soundEnabled);
                setRevealed((prev) => ({ ...prev, [item.key]: true }));
                return;
              }
              onOpenCardDetail?.(card, e.currentTarget);
            }}
          >
            <span className="tarot-special-slot-card" aria-hidden="true">
              <RitualCard3D
                revealed={isUp}
                back={<TarotCardBack deckId={deckId} compact />}
                front={
                  <span className={`tarot-special-slot-face${reversed ? " is-reversed" : ""}`}>
                    {art ? (
                      <img
                        src={art}
                        alt=""
                        onError={() => setBrokenArt((prev) => ({ ...prev, [item.key]: true }))}
                      />
                    ) : (
                      <TarotVectorCardFace card={card} deckId={deckId} isReversed={reversed} compact />
                    )}
                  </span>
                }
              />
            </span>
            <span className="tarot-special-slot-copy">
              <span className="tarot-special-slot-role">{item.roleLabel}</span>
              <strong>{isUp ? name : "覆面静候"}</strong>
              <small>{isUp ? `${orient} · 点击看详情` : item.hint}</small>
            </span>
          </button>
        );
      })}
    </aside>
  );
}
