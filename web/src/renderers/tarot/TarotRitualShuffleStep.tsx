import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Shuffle } from "lucide-react";
import { TarotCardBack } from "./TarotCardBack";
import { playTarotCue } from "./tarotRitualAudio";
import type { RitualShuffleStyle } from "./tarotRitualLineages";

const RIFFLE_CARDS = [0, 1, 2, 3, 4] as const;
const BRASSAGE_CARDS = [0, 1, 2, 3, 4, 5, 6] as const;
const OVERHAND_CARDS = [0, 1, 2, 3, 4] as const;
const BURST_DURATION_MS = 860;
const HOLD_INTERVAL_MS = 640;

export interface TarotRitualShuffleStepProps {
  deckId: string;
  question: string;
  shuffleStyle?: RitualShuffleStyle;
  title?: string;
  activeTitle?: string;
  subtitle?: string;
  actionLabel?: string;
  poolBadge?: string;
  nextLabel?: string;
  reducedMotion: boolean;
  soundEnabled: boolean;
  busy: boolean;
  shuffleCount: number;
  onShuffleIncrement: () => void;
  onFireTossCue: () => void;
  onFireLandCue: () => void;
  onProceedToCut: () => void;
}

/**
 * Act 2 · Lineage-authentic interactive tactile shuffle:
 * - `riffle`: 5-card 3D split-and-interleave cascade (RWS / Thoth / GD / BOTA / Cartomancy)
 * - `brassage`: 7-card French / salon circular table wash (TdM / Wirth / Egyptian / Etteilla / Lenormand / Kipper / Sibilla)
 * - `overhand`: 5-card Renaissance gold-leaf overhand packet slide (Visconti / Minchiate 97)
 */
export function TarotRitualShuffleStep({
  deckId,
  question,
  shuffleStyle = "riffle",
  title = "牌堆已洗匀，可继续搓洗或前往切牌",
  activeTitle = "正在交错搓洗牌堆，请保持专注…",
  subtitle = "轻触或长按牌堆可按你的直觉叠加搓洗次数，待心念沉淀后切牌。",
  actionLabel = "再搓洗一次",
  poolBadge,
  nextLabel = "完成洗牌 · 去切牌",
  reducedMotion,
  soundEnabled,
  busy,
  shuffleCount,
  onShuffleIncrement,
  onFireTossCue,
  onFireLandCue,
  onProceedToCut,
}: TarotRitualShuffleStepProps) {
  const [burstKey, setBurstKey] = useState(1);
  const [animating, setAnimating] = useState(true);
  const holdTimerRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  const clearTimers = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  }, []);

  const triggerRiffle = useCallback(
    (increment: boolean) => {
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }
      if (increment) onShuffleIncrement();
      setBurstKey((k) => k + 1);
      setAnimating(true);
      onFireTossCue();
      playTarotCue("riffle", soundEnabled);
      settleTimerRef.current = window.setTimeout(
        () => {
          if (!mountedRef.current) return;
          setAnimating(false);
          onFireLandCue();
        },
        reducedMotion ? 80 : BURST_DURATION_MS,
      );
    },
    [onShuffleIncrement, onFireTossCue, onFireLandCue, soundEnabled, reducedMotion],
  );

  useEffect(() => {
    mountedRef.current = true;
    triggerRiffle(false);
    return () => {
      mountedRef.current = false;
      clearTimers();
    };
    // Run once on step mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stopHold = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  const startHold = () => {
    if (busy) return;
    triggerRiffle(true);
    stopHold();
    holdTimerRef.current = window.setInterval(() => {
      triggerRiffle(true);
    }, HOLD_INTERVAL_MS);
  };

  const cards =
    shuffleStyle === "brassage"
      ? BRASSAGE_CARDS
      : shuffleStyle === "overhand"
        ? OVERHAND_CARDS
        : RIFFLE_CARDS;

  return (
    <div
      className="tarot-ritual-step-body"
      data-testid="tarot-shuffle-step"
      data-shuffle-style={shuffleStyle}
    >
      <h2 className="tarot-ritual-headline">{animating ? activeTitle : title}</h2>
      <p className="tarot-ritual-subtitle">
        {question ? `所问：「${question}」 · ` : ""}
        {subtitle}
      </p>

      <div className="tarot-shuffle-interactive-wrap">
        <button
          type="button"
          className={`tarot-shuffle-deck-btn is-style-${shuffleStyle}${animating ? " is-riffling" : ""}`}
          aria-label="点按或长按牌堆继续洗牌"
          disabled={busy}
          onPointerDown={startHold}
          onPointerUp={stopHold}
          onPointerLeave={stopHold}
          onPointerCancel={stopHold}
          onKeyDown={(event) => {
            if (event.key === " " || event.key === "Enter") {
              event.preventDefault();
              triggerRiffle(true);
            }
          }}
        >
          <div
            key={burstKey}
            className={`tarot-shuffle-stage is-style-${shuffleStyle}${animating ? " is-active" : " is-settled"}`}
            data-testid="tarot-cascade-shuffle"
            aria-hidden="true"
          >
            {cards.map((cardIdx) => (
              <div
                key={cardIdx}
                className={`tarot-shuffle-card is-${shuffleStyle}-${cardIdx} is-cascade-${cardIdx}`}
              >
                <TarotCardBack deckId={deckId} compact />
              </div>
            ))}
          </div>
          <span className="tarot-shuffle-ring" aria-hidden="true" />
        </button>

        <div className="tarot-shuffle-meter" aria-live="polite">
          <span className="tarot-shuffle-count-badge">已洗牌 {shuffleCount} 次</span>
          {poolBadge ? <span className="tarot-shuffle-pool-badge">{poolBadge}</span> : null}
        </div>
      </div>

      <div className="tarot-altar-actions">
        <button
          type="button"
          className="tarot-altar-ghost-btn"
          disabled={busy}
          onClick={() => triggerRiffle(true)}
        >
          <Shuffle size={14} aria-hidden="true" />
          <span>{actionLabel}</span>
        </button>
        <button
          type="button"
          className="tarot-altar-ghost-btn is-primary"
          disabled={busy}
          onClick={() => {
            stopHold();
            onProceedToCut();
          }}
        >
          <span>{nextLabel}</span>
          <ArrowRight size={14} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
