import React, { useRef, useState } from "react";
import type { SourceDeck, SourceSpread } from "./starqueNativeContract";
import { TarotCardBack } from "./TarotCardBack";
import { TarotRitualMiniSpread } from "./TarotRitualMiniSpread";
import { playTarotCue } from "./tarotRitualAudio";

export const FAN_DECK_SIZE = 24;

export interface TarotRitualFanStepProps {
  deckId: string;
  deck?: SourceDeck;
  spread?: SourceSpread;
  spreadId: string;
  fanCardCount?: number;
  poolBadge?: string;
  ritualNoun?: string;
  targetCount: number;
  pickedSlots: number[];
  busy: boolean;
  settlingDeal: boolean;
  enableTouchScrub: boolean;
  soundEnabled: boolean;
  onFireScrubCue: () => void;
  onPickCard: (fanIndex: number) => void;
}

/**
 * Act 4 · Unclipped arched card fan sized accurately to the deck/subset pool
 * (exact 22 cards for Wirth/Egyptian/causal7, ergonomic 24-card fan with pool
 * badge for 36/52/78/97-card decks), paired with live geometric mini-spread preview.
 */
export function TarotRitualFanStep({
  deckId,
  deck,
  spread,
  spreadId,
  fanCardCount = FAN_DECK_SIZE,
  poolBadge,
  ritualNoun = "塔罗",
  targetCount,
  pickedSlots,
  busy,
  settlingDeal,
  enableTouchScrub,
  soundEnabled,
  onFireScrubCue,
  onPickCard,
}: TarotRitualFanStepProps) {
  const [scrubIdx, setScrubIdx] = useState<number | null>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const scrubbedDuringGestureRef = useRef(false);
  const cardCount = Math.max(12, Math.min(FAN_DECK_SIZE, fanCardCount));

  const currentPosition = spread?.positions?.[pickedSlots.length];
  const currentPosLabel = currentPosition?.label || `牌位 ${pickedSlots.length + 1}`;
  const currentPosMeaning = currentPosition?.meaning || "";

  const updateScrubFromPoint = (clientX: number, clientY: number) => {
    if (typeof document === "undefined" || typeof document.elementFromPoint !== "function") return;
    const target = document.elementFromPoint(clientX, clientY);
    const btn = target instanceof Element ? target.closest<HTMLElement>("[data-fan-index]") : null;
    if (!btn) return;
    const idx = Number(btn.getAttribute("data-fan-index"));
    if (!Number.isInteger(idx) || idx < 0 || idx >= cardCount || pickedSlots.includes(idx)) return;
    setScrubIdx((prev) => {
      if (prev !== idx) {
        onFireScrubCue();
        playTarotCue("scrub", soundEnabled);
      }
      return idx;
    });
  };

  const activeFocusIdx = hoveredIdx ?? scrubIdx;
  const fanRegionLabel = ritualNoun.includes("塔罗") ? "弧形塔罗摸牌扇面" : `弧形${ritualNoun}摸牌扇面`;

  return (
    <div className="tarot-ritual-step-body" data-testid="tarot-fan-step" data-fan-size={cardCount}>
      <h2 className="tarot-ritual-headline">
        {settlingDeal
          ? "牌阵已落定，正在移步占卜牌桌…"
          : `请凭直觉抽取第 ${Math.min(pickedSlots.length + 1, targetCount)} / ${targetCount} 张 · 「${currentPosLabel}」`}
      </h2>
      {currentPosMeaning && !settlingDeal ? (
        <p className="tarot-ritual-subtitle">{currentPosMeaning}</p>
      ) : settlingDeal ? (
        <p className="tarot-ritual-subtitle">所有牌面已面朝下静候揭晓，即将为你展开牌桌。</p>
      ) : null}

      {poolBadge ? (
        <span className="tarot-ritual-pool-pill" data-testid="tarot-fan-pool-badge">
          {poolBadge}
        </span>
      ) : null}

      <TarotRitualMiniSpread
        deckId={deckId}
        deck={deck}
        spreadId={spreadId}
        spread={spread}
        targetCount={targetCount}
        pickedCount={pickedSlots.length}
      />

      <div className="tarot-ritual-fan-viewport" role="region" aria-label={fanRegionLabel}>
        <div
          className="tarot-ritual-fan-arc"
          onPointerDown={(event) => {
            scrubbedDuringGestureRef.current = false;
            if (event.pointerType === "touch") {
              updateScrubFromPoint(event.clientX, event.clientY);
            }
          }}
          onPointerMove={(event) => {
            if (event.pointerType === "touch" || (event.buttons & 1) === 1) {
              scrubbedDuringGestureRef.current = true;
              updateScrubFromPoint(event.clientX, event.clientY);
            }
          }}
          onMouseLeave={() => setHoveredIdx(null)}
        >
          {Array.from({ length: cardCount }, (_, idx) => {
            const norm = (idx - (cardCount - 1) / 2) / ((cardCount - 1) / 2);
            const angle = norm * 22;
            const drop = Math.round(norm * norm * 24);
            const isPicked = pickedSlots.includes(idx);
            const isScrubActive = scrubIdx === idx && !isPicked;
            const nudge =
              activeFocusIdx !== null && !isPicked && activeFocusIdx !== idx
                ? idx === activeFocusIdx - 1
                  ? -10
                  : idx === activeFocusIdx + 1
                    ? 10
                    : idx === activeFocusIdx - 2
                      ? -4
                      : idx === activeFocusIdx + 2
                        ? 4
                        : 0
                : 0;
            return (
              <button
                key={idx}
                type="button"
                data-fan-index={idx}
                data-scrub-active={isScrubActive ? "true" : undefined}
                className={`tarot-fan-card-btn${isPicked ? " is-picked" : ""}${
                  isScrubActive ? " is-scrub-active" : ""
                }`}
                style={
                  {
                    "--fan-angle": `${angle.toFixed(1)}deg`,
                    "--fan-drop": `${drop}px`,
                    "--fan-nudge": `${nudge}px`,
                  } as React.CSSProperties
                }
                disabled={isPicked || busy || settlingDeal}
                aria-label={`抽取扇面第 ${idx + 1} 张牌`}
                onMouseEnter={() => {
                  if (!isPicked && !settlingDeal) {
                    setHoveredIdx(idx);
                    playTarotCue("scrub", soundEnabled);
                  }
                }}
                onFocus={() => {
                  if (!isPicked) setScrubIdx(idx);
                }}
                onClick={() => {
                  if (scrubbedDuringGestureRef.current) {
                    scrubbedDuringGestureRef.current = false;
                    setScrubIdx(idx);
                    return;
                  }
                  setScrubIdx((curr) => (curr === idx ? null : curr));
                  setHoveredIdx((curr) => (curr === idx ? null : curr));
                  onPickCard(idx);
                }}
              >
                <TarotCardBack deckId={deckId} compact />
              </button>
            );
          })}
        </div>
      </div>

      {enableTouchScrub ? (
        <p className="tarot-fan-scroll-cue" aria-hidden="true">
          左右轻滑浏览整副扇面，轻点或确认即可抽牌
        </p>
      ) : null}

      {(enableTouchScrub || scrubIdx !== null) &&
      scrubIdx !== null &&
      !pickedSlots.includes(scrubIdx) &&
      !settlingDeal ? (
        <div
          className="tarot-fan-touch-preview"
          data-testid="tarot-fan-touch-preview"
          aria-live="polite"
        >
          <div className="tarot-fan-touch-preview-card" aria-hidden="true">
            <TarotCardBack deckId={deckId} compact />
          </div>
          <div className="tarot-fan-touch-preview-copy">
            <strong>扇面第 {scrubIdx + 1} 张牌</strong>
            <span>将落入「{currentPosLabel}」 · 左右轻滑切换或点击抽牌</span>
          </div>
          <button
            type="button"
            className="tarot-fan-touch-confirm-btn"
            disabled={busy}
            onClick={() => {
              const target = scrubIdx;
              setScrubIdx(null);
              onPickCard(target);
            }}
          >
            抽取此牌
          </button>
        </div>
      ) : null}
    </div>
  );
}
