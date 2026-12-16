import React, { useCallback, useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { useRitualMotion } from "./useRitualMotion";
import "./ritual-physics.css";

export interface RitualTossPieceConfig {
  durationMs: number;
  delayMs: number;
  liftPx?: number;
  tiltYDeg?: number;
  tiltZDeg?: number;
  spinXDeg?: number;
}

export interface RitualTossPieceProps {
  tossing?: boolean;
  rolling?: boolean;
  config: RitualTossPieceConfig;
  className?: string;
  children: ReactNode;
}

export function RitualTossPiece({
  tossing = false,
  rolling = false,
  config,
  className,
  children,
}: RitualTossPieceProps) {
  const style = {
    "--ritual-toss-duration": `${config.durationMs}ms`,
    "--ritual-toss-delay": `${config.delayMs}ms`,
    ...(config.liftPx !== undefined ? { "--ritual-toss-lift": `${config.liftPx}px` } : {}),
    ...(config.tiltYDeg !== undefined ? { "--ritual-toss-tilt-y": `${config.tiltYDeg}deg` } : {}),
    ...(config.tiltZDeg !== undefined ? { "--ritual-toss-tilt-z": `${config.tiltZDeg}deg` } : {}),
    ...(config.spinXDeg !== undefined ? { "--ritual-toss-spin-x": `${config.spinXDeg}deg` } : {}),
  } as CSSProperties;

  return (
    <div
      className={className ? `xy-ritual-toss-piece ${className}` : "xy-ritual-toss-piece"}
      data-tossing={tossing ? "true" : undefined}
      data-rolling={rolling ? "true" : undefined}
      style={style}
    >
      {children}
    </div>
  );
}

export interface StaggeredApexScheduleOptions {
  count: number;
  durationMs: number;
  staggerMs: number;
  /** Fraction of each piece's duration at which face swap occurs (default 0.5 = flip apex). */
  apexRatio?: number;
  onPieceApex: (index: number) => void;
  onAllLanded: () => void;
}

/**
 * Coordinates staggered per-piece apex face-swaps + haptic launch/land cues.
 * Under `prefers-reduced-motion: reduce`, commits every piece synchronously without delay.
 */
export function useStaggeredApexToss() {
  const { reducedMotion, fireTossCue, fireLandCue } = useRitualMotion();
  const timersRef = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const runToss = useCallback(
    ({
      count,
      durationMs,
      staggerMs,
      apexRatio = 0.5,
      onPieceApex,
      onAllLanded,
    }: StaggeredApexScheduleOptions) => {
      clearTimers();

      if (reducedMotion) {
        for (let i = 0; i < count; i += 1) {
          onPieceApex(i);
        }
        onAllLanded();
        return;
      }

      fireTossCue();
      for (let i = 0; i < count; i += 1) {
        const apexDelay = Math.round(i * staggerMs + durationMs * apexRatio);
        const timerId = window.setTimeout(() => onPieceApex(i), apexDelay);
        timersRef.current.push(timerId);
      }

      const totalMs = Math.max(0, (count - 1) * staggerMs) + durationMs;
      const doneId = window.setTimeout(() => {
        timersRef.current = [];
        fireLandCue();
        onAllLanded();
      }, totalMs);
      timersRef.current.push(doneId);
    },
    [clearTimers, reducedMotion, fireTossCue, fireLandCue],
  );

  return { reducedMotion, runToss, clearTimers };
}
