import { useCallback } from "react";
import { REDUCED_MOTION } from "@/design/motion";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { haptic, type MobileHapticKind } from "@/mobile/mobileHaptics";

export function prefersReducedRitualMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  try {
    return window.matchMedia(REDUCED_MOTION).matches;
  } catch {
    return false;
  }
}

export function triggerRitualHaptic(
  kind: MobileHapticKind = "selection",
  reducedMotion?: boolean,
): void {
  if (reducedMotion ?? prefersReducedRitualMotion()) return;
  haptic(kind);
}

export interface RitualMotionControls {
  reducedMotion: boolean;
  triggerHaptic: (kind?: MobileHapticKind) => void;
  fireFlipCue: () => void;
  fireTossCue: () => void;
  fireLandCue: () => void;
  fireDetentCue: () => void;
  fireScrubCue: () => void;
}

/**
 * Shared tactile motion & haptic cue hook for ritual surfaces
 * (Tarot flip/shuffle/fan-scrub, LiuYao coin toss, LingQi toss, AstroDice tumble, rotational dials).
 * Strictly honors `prefers-reduced-motion: reduce`.
 */
export function useRitualMotion(): RitualMotionControls {
  const reducedMotion = useMediaQuery(REDUCED_MOTION, false);

  const triggerHaptic = useCallback(
    (kind: MobileHapticKind = "selection") => {
      triggerRitualHaptic(kind, reducedMotion);
    },
    [reducedMotion],
  );

  const fireFlipCue = useCallback(() => {
    triggerRitualHaptic("light", reducedMotion);
  }, [reducedMotion]);

  const fireTossCue = useCallback(() => {
    triggerRitualHaptic("light", reducedMotion);
  }, [reducedMotion]);

  const fireLandCue = useCallback(() => {
    triggerRitualHaptic("medium", reducedMotion);
  }, [reducedMotion]);

  const fireDetentCue = useCallback(() => {
    triggerRitualHaptic("selection", reducedMotion);
  }, [reducedMotion]);

  const fireScrubCue = useCallback(() => {
    triggerRitualHaptic("selection", reducedMotion);
  }, [reducedMotion]);

  return {
    reducedMotion,
    triggerHaptic,
    fireFlipCue,
    fireTossCue,
    fireLandCue,
    fireDetentCue,
    fireScrubCue,
  };
}
