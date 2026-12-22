import { useRef, useState, type PointerEvent, type RefObject } from "react";
import { haptic } from "@/mobile/mobileHaptics";

export interface UseHorizontalScrubOptions {
  ref: RefObject<HTMLElement | null>;
  itemSelector: string;
  activeSelector: string;
  enabled?: boolean;
  thresholdPx?: number;
}

/**
 * Shared iOS 27 horizontal pointer-drag scrubbing for non-overflowing segmented
 * tabs and radio groups. Automatically yields to native scrolling when content overflows.
 */
export function useHorizontalScrub({
  ref,
  itemSelector,
  activeSelector,
  enabled = true,
  thresholdPx = 8,
}: UseHorizontalScrubOptions) {
  const [scrubbing, setScrubbing] = useState(false);
  const stateRef = useRef<{ pointerId: number; startX: number; moved: boolean } | null>(null);
  const lastTargetRef = useRef<HTMLElement | null>(null);

  const activateAtX = (clientX: number) => {
    const host = ref.current;
    if (!host) return;
    const items = Array.from(host.querySelectorAll<HTMLElement>(itemSelector));
    if (items.length < 2) return;
    let chosen: HTMLElement | null = null;
    for (const item of items) {
      const rect = item.getBoundingClientRect();
      if (rect.width <= 0) continue;
      if (clientX >= rect.left && clientX <= rect.right) {
        chosen = item;
        break;
      }
    }
    if (!chosen) {
      const first = items[0];
      const last = items[items.length - 1];
      if (first && clientX < first.getBoundingClientRect().left) chosen = first;
      else if (last && clientX > last.getBoundingClientRect().right) chosen = last;
    }
    if (!chosen || chosen === lastTargetRef.current) return;
    lastTargetRef.current = chosen;
    if (!chosen.matches(activeSelector)) {
      haptic("selection");
      chosen.click();
    }
  };

  const endScrub = (event: PointerEvent<HTMLElement>) => {
    const current = stateRef.current;
    if (!current || current.pointerId !== event.pointerId) return;
    stateRef.current = null;
    lastTargetRef.current = null;
    if (current.moved) {
      setScrubbing(false);
      const host = ref.current;
      if (host?.hasPointerCapture?.(event.pointerId)) {
        host.releasePointerCapture(event.pointerId);
      }
    }
  };

  return {
    scrubbing,
    scrubHandlers: {
      onPointerDown(event: PointerEvent<HTMLElement>) {
        if (!enabled || event.button > 0) return;
        const host = ref.current;
        if (!host || host.scrollWidth > host.clientWidth + 4) return;
        stateRef.current = { pointerId: event.pointerId, startX: event.clientX, moved: false };
        lastTargetRef.current = null;
      },
      onPointerMove(event: PointerEvent<HTMLElement>) {
        const current = stateRef.current;
        if (!enabled || !current || current.pointerId !== event.pointerId) return;
        if (!current.moved) {
          if (Math.abs(event.clientX - current.startX) < thresholdPx) return;
          current.moved = true;
          setScrubbing(true);
          ref.current?.setPointerCapture?.(event.pointerId);
        }
        activateAtX(event.clientX);
      },
      onPointerUp: endScrub,
      onPointerCancel: endScrub,
    },
  };
}
