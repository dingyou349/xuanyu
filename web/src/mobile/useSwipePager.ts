import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { REDUCED_MOTION } from "../design/motion";
import { haptic } from "./mobileHaptics";

export interface SwipePagerOptions {
  enabled: boolean;
  pageCount: number;
  activeIndex: number;
  onSelectIndex: (nextIndex: number) => void;
  /** Left-edge zone reserved for system / push-stack back swipe (default 28px). */
  leftEdgeGuard?: number;
  /** Fraction of viewport width required to commit swipe on slow drag (default 0.26). */
  commitFraction?: number;
  /** Horizontal release velocity threshold in px/ms (default 0.32). */
  velocityThreshold?: number;
}

interface VelocitySample {
  x: number;
  t: number;
}

interface GestureState {
  startX: number;
  startY: number;
  lastX: number;
  samples: VelocitySample[];
  dx: number;
  locked: "horizontal" | "vertical" | null;
}

const INTENT_LOCK_PX = 10;
const EDGE_RUBBER_DAMPING = 0.28;
const VELOCITY_WINDOW_MS = 100;
const STALE_RELEASE_MS = 100;

function computeReleaseVelocity(samples: readonly VelocitySample[], now: number): number {
  if (samples.length < 2) return 0;
  const latest = samples[samples.length - 1];
  if (!latest || now - latest.t > STALE_RELEASE_MS) return 0;
  let anchor = samples[0];
  for (let i = samples.length - 2; i >= 0; i--) {
    if (latest.t - samples[i].t <= VELOCITY_WINDOW_MS) {
      anchor = samples[i];
    } else {
      break;
    }
  }
  const dt = latest.t - anchor.t;
  if (dt < 8) return 0;
  return (latest.x - anchor.x) / dt;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    Boolean(window.matchMedia(REDUCED_MOTION).matches)
  );
}

function isSwipeIgnoredTarget(target: EventTarget | null, boundary: HTMLElement): boolean {
  let node =
    target instanceof HTMLElement
      ? target
      : target instanceof Node
        ? target.parentElement
        : null;
  while (node && node !== boundary) {
    if (
      node.hasAttribute("data-swipe-pager-ignore") ||
      node.getAttribute("data-zoomed") === "true" ||
      node.tagName === "INPUT" ||
      node.tagName === "TEXTAREA" ||
      node.tagName === "SELECT" ||
      node.getAttribute("role") === "slider"
    ) {
      return true;
    }
    if (node.scrollWidth > node.clientWidth + 4) {
      const view = node.ownerDocument.defaultView;
      const overflowX = view?.getComputedStyle(node).overflowX;
      if (overflowX === "auto" || overflowX === "scroll") {
        return true;
      }
    }
    node = node.parentElement;
  }
  return false;
}

/**
 * 1:1 finger-tracking horizontal swipe pager for mobile dual-core observatory.
 * Uses a rolling 100ms velocity window so slow drags don't falsely flick and
 * mid-drag reversals cancel/commit cleanly. Under `prefers-reduced-motion: reduce`,
 * horizontal swipe navigation stays enabled and snaps cleanly without drag offset.
 */
export function useSwipePager<T extends HTMLElement>(
  containerRef: RefObject<T | null>,
  {
    enabled,
    pageCount,
    activeIndex,
    onSelectIndex,
    leftEdgeGuard = 28,
    commitFraction = 0.26,
    velocityThreshold = 0.32,
  }: SwipePagerOptions,
): { dragging: boolean; dragOffsetPx: number } {
  const [dragging, setDragging] = useState(false);
  const [dragOffsetPx, setDragOffsetPx] = useState(0);

  const gestureRef = useRef<GestureState | null>(null);
  const activeIndexRef = useRef(activeIndex);
  activeIndexRef.current = activeIndex;
  const onSelectRef = useRef(onSelectIndex);
  onSelectRef.current = onSelectIndex;

  const reset = useCallback(() => {
    gestureRef.current = null;
    setDragging(false);
    setDragOffsetPx(0);
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !enabled || pageCount <= 1) {
      reset();
      return;
    }

    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) {
        reset();
        return;
      }
      const touch = event.touches[0];
      if (touch.clientX < leftEdgeGuard) return;
      if (isSwipeIgnoredTarget(event.target, el)) return;
      const now = performance.now();
      gestureRef.current = {
        startX: touch.clientX,
        startY: touch.clientY,
        lastX: touch.clientX,
        samples: [{ x: touch.clientX, t: now }],
        dx: 0,
        locked: null,
      };
    };

    const onTouchMove = (event: TouchEvent) => {
      const g = gestureRef.current;
      if (!g || event.touches.length !== 1) return;
      const touch = event.touches[0];
      const rawDx = touch.clientX - g.startX;
      const rawDy = touch.clientY - g.startY;
      const reduced = prefersReducedMotion();

      if (!g.locked) {
        if (Math.hypot(rawDx, rawDy) < INTENT_LOCK_PX) return;
        if (Math.abs(rawDx) > Math.abs(rawDy) * 1.15) {
          g.locked = "horizontal";
          if (!reduced) setDragging(true);
        } else {
          g.locked = "vertical";
          return;
        }
      }

      if (g.locked !== "horizontal") return;
      if (event.cancelable) event.preventDefault();

      const idx = activeIndexRef.current;
      const pushingBeyondStart = idx === 0 && rawDx > 0;
      const pushingBeyondEnd = idx === pageCount - 1 && rawDx < 0;
      const dampedDx =
        pushingBeyondStart || pushingBeyondEnd
          ? rawDx * EDGE_RUBBER_DAMPING
          : rawDx;

      const now = performance.now();
      g.dx = dampedDx;
      g.lastX = touch.clientX;
      g.samples.push({ x: touch.clientX, t: now });
      while (g.samples.length > 2 && now - g.samples[0].t > VELOCITY_WINDOW_MS) {
        g.samples.shift();
      }
      if (!reduced) {
        setDragOffsetPx(dampedDx);
      }
    };

    const finishGesture = () => {
      const g = gestureRef.current;
      if (!g) return;
      if (g.locked === "horizontal") {
        const width = Math.max(1, el.clientWidth || window.innerWidth || 390);
        const idx = activeIndexRef.current;
        const now = performance.now();
        const totalDx = g.lastX - g.startX;
        const vx = computeReleaseVelocity(g.samples, now);
        const threshold = width * commitFraction;
        const reverseGuard = velocityThreshold * 0.5;

        let next = idx;
        if (
          (totalDx <= -threshold && vx <= reverseGuard) ||
          (totalDx < -36 && vx <= -velocityThreshold)
        ) {
          next = Math.min(pageCount - 1, idx + 1);
        } else if (
          (totalDx >= threshold && vx >= -reverseGuard) ||
          (totalDx > 36 && vx >= velocityThreshold)
        ) {
          next = Math.max(0, idx - 1);
        }
        if (next !== idx) {
          haptic("selection");
          onSelectRef.current(next);
        }
      }
      reset();
    };

    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    el.addEventListener("touchend", finishGesture, { passive: true });
    el.addEventListener("touchcancel", reset, { passive: true });

    return () => {
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", finishGesture);
      el.removeEventListener("touchcancel", reset);
    };
  }, [
    containerRef,
    enabled,
    pageCount,
    leftEdgeGuard,
    commitFraction,
    velocityThreshold,
    reset,
  ]);

  return { dragging, dragOffsetPx };
}
