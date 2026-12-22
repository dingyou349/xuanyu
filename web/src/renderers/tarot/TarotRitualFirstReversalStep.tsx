import React, { useEffect, useState } from "react";
import { ArrowRight, RotateCcw, Sparkles } from "lucide-react";
import type { NativeStarqueResult, SourceDeck } from "./starqueNativeContract";
import { resolveTarotArtSrc, sourceCardArtUrl } from "./starqueCardArt";
import { displayNameCn } from "./engine/cardSchema.js";
import { nativeCardName } from "./tarotCardFields";
import { TarotCardBack } from "./TarotCardBack";
import { TarotVectorCardFace } from "./TarotVectorCardFace";
import { playTarotCue } from "./tarotRitualAudio";

export interface TarotRitualFirstReversalStepProps {
  deck: SourceDeck;
  cardStyle?: "symbol" | "real";
  preparedResult: NativeStarqueResult | null;
  preparing: boolean;
  prepareError: string;
  soundEnabled: boolean;
  onFireFlipCue: () => void;
  onFireLandCue: () => void;
  onEnterAltar: () => void;
  onReshuffle: () => void;
}

/**
 * Act 4D · Mary Greer's authentic "First Reversal" top-of-deck card-turning ritual.
 * Uses the exact `firstReversal.count` and hit card from native Rust `readNativeStarque`:
 * turns stylized upright pass-by cards 1..(N-1) without fabricating non-hit faces, then
 * dramatically flips the authoritative N-th card 180° reversed with energy-depth seal.
 */
export function TarotRitualFirstReversalStep({
  deck,
  cardStyle = "real",
  preparedResult,
  preparing,
  prepareError,
  soundEnabled,
  onFireFlipCue,
  onFireLandCue,
  onEnterAltar,
  onReshuffle,
}: TarotRitualFirstReversalStepProps) {
  const [turnedCount, setTurnedCount] = useState(0);
  const [artBroken, setArtBroken] = useState(false);

  const firstRev = preparedResult?.reading?.firstReversal;
  const hitDraw = preparedResult?.reading?.draws?.[0];
  const targetN = typeof firstRev?.count === "number" && firstRev.count >= 1 ? firstRev.count : 1;
  const hitRevealed = Boolean(hitDraw && turnedCount >= targetN);

  useEffect(() => {
    setTurnedCount(0);
    setArtBroken(false);
  }, [preparedResult?.reading?.seed]);

  const handleTurnNext = () => {
    if (preparing || !hitDraw || hitRevealed) return;
    const next = turnedCount + 1;
    setTurnedCount(next);
    onFireFlipCue();
    if (next >= targetN) {
      playTarotCue("major", soundEnabled);
      onFireLandCue();
    } else {
      playTarotCue("flip", soundEnabled);
    }
  };

  const handleJumpToHit = () => {
    if (preparing || !hitDraw || hitRevealed) return;
    setTurnedCount(targetN);
    onFireFlipCue();
    playTarotCue("major", soundEnabled);
    onFireLandCue();
  };

  if (prepareError || firstRev?.error) {
    return (
      <div className="tarot-ritual-step-body" data-testid="tarot-first-reversal-step">
        <h2 className="tarot-ritual-headline">本次翻牌未遇逆位阻滞</h2>
        <p className="tarot-ritual-subtitle" role="status">
          {prepareError || firstRev?.error}
        </p>
        <div className="tarot-altar-actions">
          <button type="button" className="tarot-altar-ghost-btn is-primary" onClick={onReshuffle}>
            <RotateCcw size={14} aria-hidden="true" />
            <span>重新洗牌再占</span>
          </button>
        </div>
      </div>
    );
  }

  const hitCard = hitDraw?.card;
  const hitName = hitCard ? displayNameCn(hitCard, deck) || nativeCardName(hitCard) : "";
  const rawArt = hitCard && cardStyle === "real" ? resolveTarotArtSrc(sourceCardArtUrl(deck.id, hitCard)) : null;
  const hitArt = rawArt && !artBroken ? rawArt : null;
  const passedUprights = hitRevealed ? Math.max(0, targetN - 1) : turnedCount;

  return (
    <div className="tarot-ritual-step-body" data-testid="tarot-first-reversal-step">
      <h2 className="tarot-ritual-headline">
        {preparing
          ? "正在整理已切牌堆，静候逐张翻牌…"
          : hitRevealed
            ? `第 ${targetN} 张现逆位命中 · 「${hitName}」`
            : turnedCount === 0
              ? "单张首逆占卜 · 点击牌堆顶开始逐张翻牌"
              : `已掠过 ${turnedCount} 张正位牌 · 继续轻点牌堆顶`}
      </h2>
      <p className="tarot-ritual-subtitle">
        {hitRevealed
          ? `${firstRev?.level || ""}：${firstRev?.note || ""}`
          : "依原典古法自牌堆顶逐张翻看，正位牌滑落一旁，直至遇上第一张逆位牌即止，翻牌张数本身即是能量深浅诊象。"}
      </p>

      <div className="tarot-firstrev-arena">
        <div className="tarot-firstrev-pile-col">
          <button
            type="button"
            className={`tarot-firstrev-deck-btn${hitRevealed ? " is-done" : ""}`}
            disabled={preparing || !hitDraw || hitRevealed}
            aria-label="从牌堆顶翻开下一张牌"
            onClick={handleTurnNext}
          >
            <span className="tarot-cut-pile-stack" aria-hidden="true">
              <span className="tarot-cut-pile-layer is-bottom">
                <TarotCardBack deckId={deck.id} compact />
              </span>
              <span className="tarot-cut-pile-layer is-mid">
                <TarotCardBack deckId={deck.id} compact />
              </span>
              <span className="tarot-cut-pile-layer is-top">
                <TarotCardBack deckId={deck.id} compact />
              </span>
            </span>
          </button>
          <span className="tarot-firstrev-col-label">
            {hitRevealed ? "已止于首逆" : "点击牌堆顶翻牌"}
          </span>
        </div>

        <div className="tarot-firstrev-reveal-col" aria-live="polite">
          {hitRevealed && hitCard ? (
            <div className="tarot-firstrev-hit-card" data-testid="tarot-first-rev-hit">
              <div className="tarot-firstrev-hit-art is-reversed">
                {hitArt ? (
                  <img
                    src={hitArt}
                    alt={`${hitName}（逆位）`}
                    onError={() => setArtBroken(true)}
                  />
                ) : (
                  <TarotVectorCardFace card={hitCard} deckId={deck.id} isReversed />
                )}
              </div>
              <div className="tarot-firstrev-hit-meta">
                <span className="tarot-firstrev-depth-badge">
                  第 {targetN} 张命中 · {firstRev?.level || "首逆显象"}
                </span>
                <strong>{hitName}（逆位）</strong>
              </div>
            </div>
          ) : (
            <div className="tarot-firstrev-pass-stack">
              <div className="tarot-firstrev-pass-card">
                <span className="tarot-firstrev-pass-num">
                  {passedUprights > 0 ? `第 ${passedUprights} 张` : "静候首翻"}
                </span>
                <span className="tarot-firstrev-pass-state">
                  {passedUprights > 0 ? "正位掠过 · 继续探寻" : "尚未翻牌"}
                </span>
              </div>
              <span className="tarot-firstrev-col-label">已掠过正位叠：{passedUprights} 张</span>
            </div>
          )}
        </div>
      </div>

      <div className="tarot-altar-actions">
        {!hitRevealed ? (
          <>
            <button
              type="button"
              className="tarot-altar-ghost-btn is-primary"
              disabled={preparing || !hitDraw}
              onClick={handleTurnNext}
            >
              <Sparkles size={14} aria-hidden="true" />
              <span>翻开第 {turnedCount + 1} 张</span>
            </button>
            <button
              type="button"
              className="tarot-altar-ghost-btn"
              disabled={preparing || !hitDraw}
              onClick={handleJumpToHit}
            >
              <span>直翻至首张逆位</span>
            </button>
          </>
        ) : (
          <button
            type="button"
            className="tarot-altar-ghost-btn is-primary"
            onClick={onEnterAltar}
          >
            <span>进入暗夜牌桌详读</span>
            <ArrowRight size={14} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
