import { useEffect, type RefObject } from "react";
import { haptic } from "./mobileHaptics";

export interface EdgeDrawerSwipeOptions {
  enabled: boolean;
  onOpen: () => void;
  edgePx?: number;
  triggerPx?: number;
}

const MAX_DRAG_PX = 240;
const VELOCITY_COMMIT_PX_MS = 0.35;

/**
 * 1:1 finger-following right-swipe from the left screen edge on mobile root views:
 * drives `--xy-drawer-depth` live so the main canvas recedes smoothly under the finger,
 * snapping open past distance/velocity threshold or rubber-banding cleanly back if cancelled.
 */
export function useEdgeDrawerSwipe(
  hostRef: RefObject<HTMLElement | null>,
  { enabled, onOpen, edgePx = 48, triggerPx = 68 }: EdgeDrawerSwipeOptions,
): void {
  useEffect(() => {
    const el = hostRef.current;
    if (!enabled || !el) return;

    const root = document.documentElement;
    let tracking = false;
    let startX = 0;
    let startY = 0;
    let startT = 0;
    let lastX = 0;
    let lastT = 0;
    let dx = 0;
    let lockedHorizontal = false;
    let settleTimer: number | null = null;

    const clearLiveDepth = (immediate: boolean) => {
      if (settleTimer !== null) {
        window.clearTimeout(settleTimer);
        settleTimer = null;
      }
      root.removeAttribute("data-drawer-dragging");
      if (immediate) {
        root.style.removeProperty("--xy-drawer-depth");
        if (!document.querySelector("dialog.xy-mobile-drawer[open]")) {
          root.removeAttribute("data-drawer-open");
        }
        return;
      }
      root.style.setProperty("--xy-drawer-depth", "0");
      settleTimer = window.setTimeout(() => {
        settleTimer = null;
        root.style.removeProperty("--xy-drawer-depth");
        if (!document.querySelector("dialog.xy-mobile-drawer[open]")) {
          root.removeAttribute("data-drawer-open");
        }
      }, 260);
    };

    const reset = (immediate = true) => {
      const wasLocked = lockedHorizontal;
      tracking = false;
      lockedHorizontal = false;
      dx = 0;
      if (wasLocked) clearLiveDepth(immediate);
    };

    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) return;
      const touch = event.touches[0];
      if (!touch || touch.clientX > edgePx) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [data-prevent-edge-drawer='true']")) return;
      if (settleTimer !== null) {
        window.clearTimeout(settleTimer);
        settleTimer = null;
      }
      tracking = true;
      lockedHorizontal = false;
      dx = 0;
      startX = touch.clientX;
      startY = touch.clientY;
      startT = performance.now();
      lastX = startX;
      lastT = startT;
    };

    const onTouchMove = (event: TouchEvent) => {
      if (!tracking) return;
      const touch = event.touches[0];
      if (!touch) return;
      const nextDx = touch.clientX - startX;
      const dy = Math.abs(touch.clientY - startY);

      if (!lockedHorizontal) {
        if (dy > 14 && dy > Math.abs(nextDx)) {
          reset(true);
          return;
        }
        if (nextDx > 10 && nextDx > dy * 1.25) {
          lockedHorizontal = true;
          root.setAttribute("data-drawer-open", "true");
          root.setAttribute("data-drawer-dragging", "true");
        } else {
          return;
        }
      }

      dx = Math.max(0, nextDx);
      const now = performance.now();
      lastX = touch.clientX;
      lastT = now;
      const depth = Math.max(0, Math.min(1, dx / MAX_DRAG_PX));
      root.style.setProperty("--xy-drawer-depth", depth.toFixed(3));
    };

    const onTouchEnd = () => {
      if (!tracking) return;
      const wasLocked = lockedHorizontal;
      const finalDx = dx;
      const dt = Math.max(1, lastT - startT);
      const velocity = (lastX - startX) / dt;
      tracking = false;
      lockedHorizontal = false;
      dx = 0;
      if (!wasLocked) return;

      const shouldOpen = finalDx >= triggerPx || velocity >= VELOCITY_COMMIT_PX_MS;
      root.removeAttribute("data-drawer-dragging");
      if (shouldOpen) {
        root.style.setProperty("--xy-drawer-depth", "1");
        haptic("selection");
        onOpen();
      } else {
        clearLiveDepth(false);
      }
    };

    const onTouchCancel = () => reset(false);

    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: true });
    el.addEventListener("touchend", onTouchEnd, { passive: true });
    el.addEventListener("touchcancel", onTouchCancel, { passive: true });
    return () => {
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchCancel);
      clearLiveDepth(true);
    };
  }, [edgePx, enabled, hostRef, onOpen, triggerPx]);
}
