import React, { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { useRitualMotion } from "./useRitualMotion";
import "./ritual-physics.css";

export interface RitualCard3DProps {
  /** True shows front face (0deg); false shows back face (180deg) with true backface-visibility. */
  revealed: boolean;
  front: ReactNode;
  back: ReactNode;
  className?: string;
  flipperClassName?: string;
  frontClassName?: string;
  backClassName?: string;
  /** Flip transition duration in milliseconds (ignored when reduced motion is active). */
  durationMs?: number;
  /** Trigger light tactile haptic cue when flipping between back and front. */
  hapticOnFlip?: boolean;
  style?: CSSProperties;
}

/**
 * True double-sided 3D card flip primitive.
 * Always mounts BOTH front and back faces inside a `transform-style: preserve-3d` flipper
 * with `backface-visibility: hidden` on both faces so cards turn back -> front cleanly
 * with zero mirrored flash, spring easing, haptic tap, and reduced-motion instant swap.
 */
export function RitualCard3D({
  revealed,
  front,
  back,
  className,
  flipperClassName,
  frontClassName,
  backClassName,
  durationMs = 560,
  hapticOnFlip = true,
  style,
}: RitualCard3DProps) {
  const { reducedMotion, fireFlipCue } = useRitualMotion();
  const prevRevealedRef = useRef(revealed);

  useEffect(() => {
    if (prevRevealedRef.current !== revealed) {
      prevRevealedRef.current = revealed;
      if (hapticOnFlip) {
        fireFlipCue();
      }
    }
  }, [revealed, hapticOnFlip, fireFlipCue]);

  const flipperStyle = !reducedMotion && durationMs !== 560
    ? ({ "--ritual-flip-duration": `${durationMs}ms` } as CSSProperties)
    : undefined;

  return (
    <span
      className={className ? `xy-ritual-card-scene ${className}` : "xy-ritual-card-scene"}
      data-ritual-card="true"
      data-revealed={revealed ? "true" : "false"}
      style={style}
    >
      <span
        className={flipperClassName ? `xy-ritual-card-flipper ${flipperClassName}` : "xy-ritual-card-flipper"}
        data-face={revealed ? "front" : "back"}
        data-reduced-motion={reducedMotion ? "true" : undefined}
        style={flipperStyle}
      >
        <span
          className={
            frontClassName
              ? `xy-ritual-card-face xy-ritual-card-face--front ${frontClassName}`
              : "xy-ritual-card-face xy-ritual-card-face--front"
          }
          data-ritual-face="front"
          aria-hidden={!revealed || undefined}
        >
          {front}
        </span>
        <span
          className={
            backClassName
              ? `xy-ritual-card-face xy-ritual-card-face--back ${backClassName}`
              : "xy-ritual-card-face xy-ritual-card-face--back"
          }
          data-ritual-face="back"
          aria-hidden={revealed || undefined}
        >
          {back}
        </span>
      </span>
    </span>
  );
}
