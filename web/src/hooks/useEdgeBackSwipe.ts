import { useEffect, useRef, useState, type RefObject } from "react";
import { REDUCED_MOTION } from "../design/motion";

export interface EdgeBackSwipeOptions {
  enabled: boolean;
  onBack: () => void;
  /** Left-edge hit zone width in px (default 32px). */
  edgeWidth?: number;
  /** Drag displacement threshold in px to trigger back (default 84px). */
  triggerDistance?: number;
  /** Horizontal release velocity threshold in px/ms (default 0.35). */
  triggerVelocity?: number;
  /** Ignore swipes starting inside active horizontally scrollable / zoomed regions (default true). */
  ignoreHorizontalScroll?: boolean;
  /** Optional element receiving 1:1 translate3d feedback (defaults to targetRef). */
  transformTargetRef?: RefObject<HTMLElement | null>;
}

interface SwipeSample {
  x: number;
  t: number;
}

interface ActiveGesture {
  kind: "touch" | "pointer";
  startX: number;
  startY: number;
  startTime: number;
  lastX: number;
  lastTime: number;
  samples: SwipeSample[];
  dx: number;
  locked: boolean;
}

const INTENT_DISTANCE = 10;
const VELOCITY_WINDOW_MS = 120;
const COMMIT_SLIDE_MS = 140;

function isEdgeSwipeBlocked(
  target: EventTarget | null,
  boundary: HTMLElement | null,
  ignoreHorizontalScroll: boolean,
): boolean {
  let node = target instanceof HTMLElement ? target : target instanceof Node ? target.parentElement : null;
  while (node && node !== boundary) {
    if (
      node.hasAttribute("data-edge-swipe-ignore") ||
      node.getAttribute("data-zoomed") === "true"
    ) {
      return true;
    }
    if (ignoreHorizontalScroll && node.scrollWidth > node.clientWidth + 2) {
      if (node.scrollLeft > 0) return true;
      const view = node.ownerDocument.defaultView;
      const overflowX = view?.getComputedStyle(node).overflowX;
      if (overflowX === "auto" || overflowX === "scroll") return true;
    }
    node = node.parentElement;
  }
  return false;
}

function clearSlideTransform(element: HTMLElement | null) {
  if (!element) return;
  element.removeAttribute("data-edge-swiping");
  element.style.removeProperty("transform");
  element.style.removeProperty("transition");
  element.style.removeProperty("will-change");
}

function releaseVelocity(gesture: ActiveGesture, now: number): number {
  if (now - gesture.lastTime > VELOCITY_WINDOW_MS) return 0;
  const anchor = gesture.samples[0];
  if (anchor && gesture.lastTime - anchor.t >= 8) {
    return (gesture.lastX - anchor.x) / (gesture.lastTime - anchor.t);
  }
  const totalDt = Math.max(1, now - gesture.startTime);
  return gesture.dx / totalDt;
}

/**
 * 共享左侧边缘右滑返回手势：只在左侧 32px 边缘起手、经 10px 水平方向锁确认后跟踪，
 * 排除水平滚动区域与缩放态星盘，并在达距或高速滑动松手时完成平滑退场并触发真实返回。
 */
export function useEdgeBackSwipe<T extends HTMLElement>(
  targetRef: RefObject<T | null>,
  {
    enabled,
    onBack,
    edgeWidth = 32,
    triggerDistance = 84,
    triggerVelocity = 0.35,
    ignoreHorizontalScroll = true,
    transformTargetRef,
  }: EdgeBackSwipeOptions,
): { swiping: boolean; progress: number } {
  const [swiping, setSwiping] = useState(false);
  const [progress, setProgress] = useState(0);
  const gestureRef = useRef<ActiveGesture | null>(null);
  const commitAnimRef = useRef<Animation | null>(null);
  const commitTimerRef = useRef<number | null>(null);
  const committingRef = useRef(false);
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    const target = targetRef.current;
    const cancelPendingCommit = () => {
      if (commitTimerRef.current !== null) {
        window.clearTimeout(commitTimerRef.current);
        commitTimerRef.current = null;
      }
      commitAnimRef.current?.cancel();
      commitAnimRef.current = null;
      committingRef.current = false;
    };

    if (!target || !enabled) {
      cancelPendingCommit();
      gestureRef.current = null;
      setSwiping(false);
      setProgress(0);
      clearSlideTransform(transformTargetRef?.current ?? target);
      return;
    }

    const slideEl = () => transformTargetRef?.current ?? targetRef.current;
    const isReducedMotion = () =>
      target.ownerDocument.defaultView?.matchMedia?.(REDUCED_MOTION).matches ?? false;

    const resetVisual = (immediate: boolean) => {
      const el = slideEl();
      setSwiping(false);
      setProgress(0);
      if (!el) return;
      if (immediate || isReducedMotion()) {
        clearSlideTransform(el);
        return;
      }
      el.style.transition = "transform var(--xy-fast, 160ms) var(--xy-ease, cubic-bezier(0.22, 1, 0.36, 1))";
      el.style.transform = "translate3d(0, 0, 0)";
      const cleanup = () => clearSlideTransform(el);
      el.addEventListener("transitionend", cleanup, { once: true });
      window.setTimeout(cleanup, 200);
    };

    let touchMoveAttached = false;
    const attachTouchMoveLock = () => {
      if (touchMoveAttached) return;
      touchMoveAttached = true;
      target.addEventListener("touchmove", onTouchMove, { passive: false });
    };
    const detachTouchMoveLock = () => {
      if (!touchMoveAttached) return;
      touchMoveAttached = false;
      target.removeEventListener("touchmove", onTouchMove);
    };

    const startGesture = (kind: "touch" | "pointer", clientX: number, clientY: number, eventTarget: EventTarget | null) => {
      if (gestureRef.current || committingRef.current) return;
      const rect = target.getBoundingClientRect();
      const localX = clientX - rect.left;
      if (localX < 0 || localX > edgeWidth) return;
      if (isEdgeSwipeBlocked(eventTarget, target, ignoreHorizontalScroll)) return;
      const now = performance.now();
      gestureRef.current = {
        kind,
        startX: clientX,
        startY: clientY,
        startTime: now,
        lastX: clientX,
        lastTime: now,
        samples: [{ x: clientX, t: now }],
        dx: 0,
        locked: false,
      };
      attachTouchMoveLock();
    };

    const moveGesture = (kind: "touch" | "pointer", clientX: number, clientY: number) => {
      const g = gestureRef.current;
      if (!g || g.kind !== kind) return;
      const rawDx = clientX - g.startX;
      const rawDy = clientY - g.startY;
      if (!g.locked) {
        if (Math.abs(rawDx) < INTENT_DISTANCE && Math.abs(rawDy) < INTENT_DISTANCE) return;
        if (rawDx <= 0 || Math.abs(rawDy) >= Math.abs(rawDx)) {
          gestureRef.current = null;
          detachTouchMoveLock();
          resetVisual(true);
          return;
        }
        g.locked = true;
        setSwiping(true);
      }
      const dx = Math.max(0, rawDx);
      g.dx = dx;
      const now = performance.now();
      g.samples.push({ x: clientX, t: now });
      while (g.samples.length > 2 && g.samples[0] && now - g.samples[0].t > VELOCITY_WINDOW_MS) {
        g.samples.shift();
      }
      if (now >= g.lastTime) {
        g.lastX = clientX;
        g.lastTime = now;
      }
      const ratio = Math.min(1, dx / Math.max(1, triggerDistance));
      setProgress(ratio);
      const el = slideEl();
      if (el) {
        el.setAttribute("data-edge-swiping", "true");
        if (!isReducedMotion()) {
          el.style.willChange = "transform";
          el.style.transition = "none";
          el.style.transform = `translate3d(${Math.round(dx)}px, 0, 0)`;
        }
      }
    };

    const endGesture = (kind: "touch" | "pointer", cancelled: boolean) => {
      const g = gestureRef.current;
      if (!g || g.kind !== kind) return;
      gestureRef.current = null;
      detachTouchMoveLock();
      if (cancelled || !g.locked) {
        resetVisual(true);
        return;
      }
      const now = performance.now();
      const velocity = releaseVelocity(g, now);
      const shouldCommit = g.dx >= triggerDistance || velocity >= triggerVelocity;
      const el = slideEl();
      if (shouldCommit) {
        setSwiping(false);
        setProgress(0);
        if (isReducedMotion() || !el || typeof el.animate !== "function") {
          clearSlideTransform(el);
          onBackRef.current();
          return;
        }
        committingRef.current = true;
        let finished = false;
        const finishCommit = () => {
          if (finished) return;
          finished = true;
          cancelPendingCommit();
          clearSlideTransform(el);
          onBackRef.current();
        };
        const targetOffset = Math.max(el.clientWidth || 360, 320);
        commitAnimRef.current = el.animate(
          [
            { transform: `translate3d(${Math.round(g.dx)}px, 0, 0)`, opacity: 1 },
            { transform: `translate3d(${targetOffset}px, 0, 0)`, opacity: 0.94 },
          ],
          {
            duration: COMMIT_SLIDE_MS,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            fill: "forwards",
          },
        );
        commitAnimRef.current.onfinish = finishCommit;
        commitTimerRef.current = window.setTimeout(finishCommit, COMMIT_SLIDE_MS + 40);
        return;
      }
      resetVisual(false);
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      if (!t) return;
      startGesture("touch", t.clientX, t.clientY, e.target);
    };
    const onTouchMove = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!t) return;
      const g = gestureRef.current;
      if (!g) return;
      if (g.kind === "touch") {
        moveGesture("touch", t.clientX, t.clientY);
      }
      if (gestureRef.current?.locked && e.cancelable) {
        e.preventDefault();
      }
    };
    const onTouchEnd = () => endGesture("touch", false);
    const onTouchCancel = () => endGesture("touch", true);

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === "mouse") return;
      startGesture("pointer", e.clientX, e.clientY, e.target);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === "mouse") return;
      moveGesture("pointer", e.clientX, e.clientY);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType === "mouse") return;
      endGesture("pointer", false);
    };
    const onPointerCancel = (e: PointerEvent) => {
      if (e.pointerType === "mouse") return;
      endGesture("pointer", true);
    };

    target.addEventListener("touchstart", onTouchStart, { passive: true });
    target.addEventListener("touchend", onTouchEnd, { passive: true });
    target.addEventListener("touchcancel", onTouchCancel, { passive: true });
    target.addEventListener("pointerdown", onPointerDown, { passive: true });
    target.addEventListener("pointermove", onPointerMove, { passive: true });
    target.addEventListener("pointerup", onPointerUp, { passive: true });
    target.addEventListener("pointercancel", onPointerCancel, { passive: true });

    return () => {
      detachTouchMoveLock();
      target.removeEventListener("touchstart", onTouchStart);
      target.removeEventListener("touchend", onTouchEnd);
      target.removeEventListener("touchcancel", onTouchCancel);
      target.removeEventListener("pointerdown", onPointerDown);
      target.removeEventListener("pointermove", onPointerMove);
      target.removeEventListener("pointerup", onPointerUp);
      target.removeEventListener("pointercancel", onPointerCancel);
      cancelPendingCommit();
      clearSlideTransform(slideEl());
      gestureRef.current = null;
    };
  }, [targetRef, transformTargetRef, enabled, edgeWidth, triggerDistance, triggerVelocity, ignoreHorizontalScroll]);

  return { swiping, progress };
}
