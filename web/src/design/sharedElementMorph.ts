/**
 * On-demand Shared-Element Morph & FLIP Zoom coordinator for CSS View Transitions and overlays.
 *
 * - For route View Transitions: mounts `view-transition-name` strictly during active transition.
 * - For overlays, command palettes, split-view details, and drawers: captures source rect on click
 *   and plays a smooth interruptible WAAPI FLIP zoom from the tapped card/orb into the destination.
 */

interface PendingMorph {
  source: HTMLElement;
  sourceRect: { left: number; top: number; width: number; height: number };
  targetSelector: string;
  expiresAt: number;
}

const MORPH_VT_NAME = "xy-morph-card";
const MORPH_TTL_MS = 1200;
const FLIP_EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

let pendingMorph: PendingMorph | null = null;
let skipNextPopVtUntil = 0;
let pendingPopDirectionUntil = 0;

function isElementVisiblyConnected(el: HTMLElement | null): el is HTMLElement {
  if (!el || !el.isConnected) return false;
  const rect = el.getBoundingClientRect();
  return rect.width >= 20 && rect.height >= 20 && rect.bottom > 0 && rect.top < window.innerHeight;
}

/**
 * Arms a clicked card, cover, or orb as the matched-geometry origin for the next View Transition
 * or overlay FLIP zoom (`consumeSharedElementZoom`).
 */
export function armSharedMorphOrigin(
  source: HTMLElement | null,
  targetSelector: string,
  ttlMs = MORPH_TTL_MS,
): void {
  if (typeof window === "undefined" || !isElementVisiblyConnected(source)) {
    pendingMorph = null;
    return;
  }
  const rect = source.getBoundingClientRect();
  pendingMorph = {
    source,
    sourceRect: {
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
    },
    targetSelector,
    expiresAt: Date.now() + ttlMs,
  };
}

/**
 * Consumes an armed shared-element origin when opening an overlay, split detail, or palette
 * that does not run a full document View Transition, playing an interruptible WAAPI FLIP zoom.
 */
export function consumeSharedElementZoom(
  target: HTMLElement | null,
  matcher?: string,
  durationMs = 290,
): Animation | null {
  if (typeof window === "undefined" || !target || !pendingMorph) return null;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
    pendingMorph = null;
    return null;
  }
  const candidate = pendingMorph;
  if (Date.now() > candidate.expiresAt) {
    pendingMorph = null;
    return null;
  }
  if (matcher && !candidate.targetSelector.includes(matcher)) {
    return null;
  }
  pendingMorph = null;
  if (typeof target.animate !== "function") return null;

  const dest = target.getBoundingClientRect();
  if (dest.width < 24 || dest.height < 24) return null;

  const src = candidate.sourceRect;
  const dx = src.left + src.width / 2 - (dest.left + dest.width / 2);
  const dy = src.top + src.height / 2 - (dest.top + dest.height / 2);
  const scaleX = Math.max(0.55, Math.min(1.08, src.width / dest.width));
  const scaleY = Math.max(0.55, Math.min(1.08, src.height / dest.height));
  const uniformScale = Math.max(0.72, Math.min(0.96, (scaleX + scaleY) * 0.5));
  const clampedDx = Math.max(-220, Math.min(220, dx * 0.42));
  const clampedDy = Math.max(-180, Math.min(180, dy * 0.42));

  try {
    return target.animate(
      [
        {
          opacity: 0.72,
          transform: `translate3d(${clampedDx.toFixed(1)}px, ${clampedDy.toFixed(1)}px, 0) scale(${uniformScale.toFixed(3)})`,
        },
        {
          opacity: 1,
          transform: "translate3d(0, 0, 0) scale(1)",
        },
      ],
      { duration: durationMs, easing: FLIP_EASE },
    );
  } catch {
    return null;
  }
}

export interface ActiveMorphHandle {
  activateDestination: () => void;
  cleanup: () => void;
}

/**
 * Consumes any armed shared-element morph right before `document.startViewTransition`
 * captures the old snapshot, returning lifecycle hooks to bind the destination and clean up.
 */
export function prepareMorphBeforeTransition(): ActiveMorphHandle | null {
  if (typeof document === "undefined" || !pendingMorph) return null;
  const candidate = pendingMorph;
  pendingMorph = null;
  if (Date.now() > candidate.expiresAt || !isElementVisiblyConnected(candidate.source)) {
    return null;
  }

  const { source, targetSelector } = candidate;
  let destination: HTMLElement | null = null;
  source.style.viewTransitionName = MORPH_VT_NAME;
  document.documentElement.dataset.vtMorph = "true";

  return {
    activateDestination() {
      source.style.removeProperty("view-transition-name");
      const next = document.querySelector<HTMLElement>(targetSelector);
      if (next && next !== source && next.isConnected) {
        destination = next;
        destination.style.viewTransitionName = MORPH_VT_NAME;
      }
    },
    cleanup() {
      source.style.removeProperty("view-transition-name");
      if (destination) {
        destination.style.removeProperty("view-transition-name");
        destination = null;
      }
      delete document.documentElement.dataset.vtMorph;
    },
  };
}

/** Signals that an interactive edge-back swipe already slid the outgoing view offscreen. */
export function markSkipNextPopViewTransition(ttlMs = 700): void {
  skipNextPopVtUntil = Date.now() + ttlMs;
}

export function consumeSkipNextPopViewTransition(): boolean {
  if (skipNextPopVtUntil === 0) return false;
  const active = Date.now() <= skipNextPopVtUntil;
  skipNextPopVtUntil = 0;
  return active;
}

/** Signals that the next history POP event was initiated by an explicit back navigation. */
export function markPendingPopDirection(ttlMs = 800): void {
  pendingPopDirectionUntil = Date.now() + ttlMs;
}

export function consumePendingPopDirection(): boolean {
  if (pendingPopDirectionUntil === 0) return false;
  const active = Date.now() <= pendingPopDirectionUntil;
  pendingPopDirectionUntil = 0;
  return active;
}
