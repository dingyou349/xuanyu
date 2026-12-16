import { useEffect, type RefObject } from "react";
import { haptic } from "./mobileHaptics";

export interface EdgeDrawerSwipeOptions {
  enabled: boolean;
  onOpen: () => void;
  edgePx?: number;
  triggerPx?: number;
}

/**
 * Right-swipe gesture starting near the left screen edge on root mobile screens
 * to open the Claude/ChatGPT-style left navigation drawer without colliding with
 * horizontal scroll containers or push-stack edge-back gestures.
 */
export function useEdgeDrawerSwipe(
  hostRef: RefObject<HTMLElement | null>,
  { enabled, onOpen, edgePx = 28, triggerPx = 56 }: EdgeDrawerSwipeOptions,
): void {
  useEffect(() => {
    const el = hostRef.current;
    if (!enabled || !el) return;

    let tracking = false;
    let startX = 0;
    let startY = 0;
    let lockedHorizontal = false;
    let triggered = false;

    const reset = () => {
      tracking = false;
      lockedHorizontal = false;
      triggered = false;
    };

    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) return;
      const touch = event.touches[0];
      if (!touch || touch.clientX > edgePx) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [data-prevent-edge-drawer='true']")) return;
      tracking = true;
      lockedHorizontal = false;
      triggered = false;
      startX = touch.clientX;
      startY = touch.clientY;
    };

    const onTouchMove = (event: TouchEvent) => {
      if (!tracking || triggered) return;
      const touch = event.touches[0];
      if (!touch) return;
      const dx = touch.clientX - startX;
      const dy = Math.abs(touch.clientY - startY);

      if (!lockedHorizontal) {
        if (dy > 14 && dy > Math.abs(dx)) {
          reset();
          return;
        }
        if (dx > 12 && dx > dy * 1.3) {
          lockedHorizontal = true;
        } else {
          return;
        }
      }

      if (dx >= triggerPx) {
        triggered = true;
        haptic("selection");
        onOpen();
        reset();
      }
    };

    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: true });
    el.addEventListener("touchend", reset, { passive: true });
    el.addEventListener("touchcancel", reset, { passive: true });
    return () => {
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", reset);
      el.removeEventListener("touchcancel", reset);
    };
  }, [edgePx, enabled, hostRef, onOpen, triggerPx]);
}
