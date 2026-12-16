import { triggerHaptic } from "../platform/tauriBridge";

export type MobileHapticKind = "selection" | "light" | "medium" | "warning";

const WEB_VIBRATE_PATTERNS: Record<MobileHapticKind, number | number[]> = {
  selection: 8,
  light: 12,
  medium: 18,
  warning: [14, 40, 14],
};

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/**
 * Unified tactile micro-haptics for mobile interactions.
 * Uses native Tauri haptics when available and gracefully falls back to
 * lightweight Web Vibration API on touch devices, while honoring reduced-motion.
 */
export function haptic(kind: MobileHapticKind = "selection"): void {
  if (typeof window === "undefined" || prefersReducedMotion()) return;
  try {
    const tauriKind = kind === "warning" ? "medium" : kind === "selection" ? "light" : kind;
    void triggerHaptic(tauriKind);
  } catch {
    // Ignore native bridge unavailability in plain browser sessions.
  }
  try {
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.vibrate === "function" &&
      ("ontouchstart" in window || navigator.maxTouchPoints > 0)
    ) {
      navigator.vibrate(WEB_VIBRATE_PATTERNS[kind]);
    }
  } catch {
    // Vibration is optional and may be blocked before user activation.
  }
}
