import { useCallback, useEffect, useRef, useState } from "react";
import { useRitualMotion } from "@/components/ritual";
import { isTrumpArcana } from "./engine/cardSchema.js";
import { playTarotCue } from "./tarotRitualAudio";
import type { TarotDraw } from "./tarotTypes";

const WAVE_STEP_MS = 175;
const AURA_CLEAR_MS = 1200;

export interface TarotRevealChoreography {
  revealedIndices: Set<number> | null;
  justRevealedIdx: number | null;
  isRitualDeal: boolean;
  resetRevealState: (faceDown: boolean, ritualDeal?: boolean) => void;
  revealCard: (idx: number, draws: readonly TarotDraw[]) => void;
  revealAllWave: (draws: readonly TarotDraw[]) => void;
}

/**
 * Coordinates face-down ritual dealing, single-card 3D flips with Major Arcana
 * golden aura + harmonic chimes, and staggered wave reveal for "一键全翻".
 */
export function useTarotRevealChoreography(soundEnabled: boolean): TarotRevealChoreography {
  const { reducedMotion, fireFlipCue, fireLandCue } = useRitualMotion();
  const [revealedIndices, setRevealedIndices] = useState<Set<number> | null>(null);
  const [justRevealedIdx, setJustRevealedIdx] = useState<number | null>(null);
  const [isRitualDeal, setIsRitualDeal] = useState(false);

  const waveTimersRef = useRef<number[]>([]);
  const auraTimerRef = useRef<number | null>(null);
  const soundRef = useRef(soundEnabled);
  soundRef.current = soundEnabled;

  const clearWaveTimers = useCallback(() => {
    for (const id of waveTimersRef.current) {
      window.clearTimeout(id);
    }
    waveTimersRef.current = [];
  }, []);

  const clearAuraTimer = useCallback(() => {
    if (auraTimerRef.current !== null) {
      window.clearTimeout(auraTimerRef.current);
      auraTimerRef.current = null;
    }
  }, []);

  useEffect(
    () => () => {
      clearWaveTimers();
      clearAuraTimer();
    },
    [clearWaveTimers, clearAuraTimer],
  );

  const pulseJustRevealed = useCallback(
    (idx: number) => {
      clearAuraTimer();
      setJustRevealedIdx(idx);
      auraTimerRef.current = window.setTimeout(() => {
        setJustRevealedIdx(null);
      }, AURA_CLEAR_MS);
    },
    [clearAuraTimer],
  );

  const resetRevealState = useCallback(
    (faceDown: boolean, ritualDeal = false) => {
      clearWaveTimers();
      clearAuraTimer();
      setJustRevealedIdx(null);
      setIsRitualDeal(ritualDeal);
      setRevealedIndices(faceDown ? new Set<number>() : null);
    },
    [clearWaveTimers, clearAuraTimer],
  );

  const revealCard = useCallback(
    (idx: number, draws: readonly TarotDraw[]) => {
      const card = draws[idx]?.card;
      const major = isTrumpArcana(card?.arcana);
      playTarotCue("flip", soundRef.current);
      if (major) {
        window.setTimeout(() => playTarotCue("major", soundRef.current), 220);
      }
      pulseJustRevealed(idx);

      setRevealedIndices((prev) => {
        if (prev === null) return null;
        const next = new Set(prev);
        next.add(idx);
        if (draws.length > 0 && next.size >= draws.length) {
          window.setTimeout(() => playTarotCue("complete", soundRef.current), 340);
          return null;
        }
        return next;
      });
    },
    [pulseJustRevealed],
  );

  const revealAllWave = useCallback(
    (draws: readonly TarotDraw[]) => {
      clearWaveTimers();
      if (reducedMotion || draws.length <= 1) {
        setRevealedIndices(null);
        playTarotCue("complete", soundRef.current);
        return;
      }

      setRevealedIndices((current) => {
        if (current === null) return null;
        const remaining: number[] = [];
        for (let i = 0; i < draws.length; i += 1) {
          if (!current.has(i)) remaining.push(i);
        }
        if (remaining.length <= 1) {
          playTarotCue("flip", soundRef.current);
          window.setTimeout(() => playTarotCue("complete", soundRef.current), 260);
          return null;
        }

        const stepMs =
          remaining.length <= 6
            ? WAVE_STEP_MS
            : Math.max(22, Math.floor(1050 / remaining.length));

        remaining.forEach((cardIdx, step) => {
          const timerId = window.setTimeout(() => {
            const isLast = step === remaining.length - 1;
            const isMajor = isTrumpArcana(draws[cardIdx]?.card?.arcana);
            if (remaining.length <= 12 || step % 3 === 0 || isLast) {
              fireFlipCue();
              playTarotCue("flip", soundRef.current);
            }
            if (isMajor && remaining.length <= 12) {
              window.setTimeout(() => playTarotCue("major", soundRef.current), 180);
            }
            pulseJustRevealed(cardIdx);
            setRevealedIndices((prev) => {
              if (prev === null) return null;
              const next = new Set(prev);
              next.add(cardIdx);
              if (isLast || next.size >= draws.length) {
                fireLandCue();
                window.setTimeout(() => playTarotCue("complete", soundRef.current), 320);
                return null;
              }
              return next;
            });
          }, step * stepMs);
          waveTimersRef.current.push(timerId);
        });
        return current;
      });
    },
    [clearWaveTimers, reducedMotion, fireFlipCue, fireLandCue, pulseJustRevealed],
  );

  return {
    revealedIndices,
    justRevealedIdx,
    isRitualDeal,
    resetRevealState,
    revealCard,
    revealAllWave,
  };
}
