import { useEffect, useRef, useState, type RefObject } from "react";
import { REDUCED_MOTION, STUDY_DRAWER_SPRING } from "../design/motion";
import {
  createInterruptibleScalar,
  GestureVelocityTracker,
  type InterruptibleScalarController,
} from "../design/interruptibleMotion";
import { markSkipNextPopViewTransition } from "../design/sharedElementMorph";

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

interface ActiveGesture {
  kind: "touch" | "pointer";
  startX: number;
  startY: number;
  baseOffset: number;
  locked: boolean;
}

const INTENT_DISTANCE = 10;
const CANCEL_BACK_VELOCITY = -0.24;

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
  element.style.removeProperty("border-top-left-radius");
  element.style.removeProperty("border-bottom-left-radius");
}

/**
 * 共享可打断左侧边缘右滑返回手势：
 * - 静止态仅在左侧 edgeWidth 边缘起手、经 10px 水平方向锁确认后跟踪，排除水平滚动与缩放态星盘；
 * - 松手按真实初速度由解析临界阻尼弹簧 + WAAPI 驱动回弹或退场；
 * - 完整双向半途抓回：回弹途中或退场飞行途中再次触碰屏幕立即按停接管，向左拉回即可取消返回。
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
  const controllerRef = useRef<InterruptibleScalarController | null>(null);
  const velocityRef = useRef<GestureVelocityTracker | null>(null);
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    const target = targetRef.current;
    if (!target || !enabled) {
      controllerRef.current?.dispose();
      controllerRef.current = null;
      velocityRef.current = null;
      gestureRef.current = null;
      setSwiping(false);
      setProgress(0);
      clearSlideTransform(transformTargetRef?.current ?? target);
      return;
    }

    const controller = createInterruptibleScalar(0);
    const tracker = new GestureVelocityTracker(120);
    controllerRef.current = controller;
    velocityRef.current = tracker;

    const slideEl = () => transformTargetRef?.current ?? targetRef.current;
    const isReducedMotion = () =>
      target.ownerDocument.defaultView?.matchMedia?.(REDUCED_MOTION).matches ?? false;

    const applyVisual = (dx: number) => {
      const el = slideEl();
      if (!el) return;
      const clamped = Math.max(0, dx);
      el.setAttribute("data-edge-swiping", "true");
      if (!isReducedMotion()) {
        const ratio = Math.min(1, clamped / Math.max(1, triggerDistance));
        const radius = Math.round(22 * Math.min(1, ratio * 1.4));
        el.style.willChange = "transform";
        el.style.transition = "none";
        el.style.transform = `translate3d(${clamped.toFixed(2)}px, 0, 0)`;
        el.style.borderTopLeftRadius = `${radius}px`;
        el.style.borderBottomLeftRadius = `${radius}px`;
      }
    };

    const resetVisual = (velocityPxPerSec: number, immediate: boolean) => {
      const el = slideEl();
      setSwiping(false);
      setProgress(0);
      if (!el) {
        controller.snap(0);
        return;
      }
      if (immediate || isReducedMotion() || Math.abs(controller.getValue()) < 0.5) {
        controller.snap(0);
        clearSlideTransform(el);
        return;
      }
      controller.animateTo(0, {
        velocity: velocityPxPerSec,
        spring: STUDY_DRAWER_SPRING,
        reduced: false,
        element: el,
        buildKeyframe: (v) => ({ transform: `translate3d(${Math.max(0, v).toFixed(2)}px, 0, 0)` }),
        onUpdate: (v) => applyVisual(v),
        onComplete: () => clearSlideTransform(el),
      });
    };

    let touchMoveAttached = false;
    let suppressClickUntil = 0;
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
      if (gestureRef.current) return;
      const inFlight = controller.isAnimating() || controller.getValue() > 1;
      if (inFlight) {
        const caught = controller.grab();
        const baseOffset = Math.max(0, caught.value);
        const now = performance.now();
        tracker.reset(clientX, now);
        gestureRef.current = {
          kind,
          startX: clientX,
          startY: clientY,
          baseOffset,
          locked: true,
        };
        setSwiping(true);
        setProgress(Math.min(1, baseOffset / Math.max(1, triggerDistance)));
        applyVisual(baseOffset);
        attachTouchMoveLock();
        return;
      }

      const rect = target.getBoundingClientRect();
      const localX = clientX - rect.left;
      if (localX < 0 || localX > edgeWidth) return;
      if (isEdgeSwipeBlocked(eventTarget, target, ignoreHorizontalScroll)) return;
      const now = performance.now();
      tracker.reset(clientX, now);
      gestureRef.current = {
        kind,
        startX: clientX,
        startY: clientY,
        baseOffset: 0,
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
          resetVisual(0, true);
          return;
        }
        g.locked = true;
        setSwiping(true);
      }
      const dx = Math.max(0, g.baseOffset + rawDx);
      const now = performance.now();
      suppressClickUntil = now + 280;
      tracker.push(clientX, now);
      controller.drive(dx, tracker.velocityPxPerSec(now));
      const ratio = Math.min(1, dx / Math.max(1, triggerDistance));
      setProgress(ratio);
      applyVisual(dx);
    };

    const endGesture = (kind: "touch" | "pointer", cancelled: boolean) => {
      const g = gestureRef.current;
      if (!g || g.kind !== kind) return;
      gestureRef.current = null;
      detachTouchMoveLock();
      if (cancelled || !g.locked) {
        resetVisual(0, cancelled && controller.getValue() < 2);
        return;
      }
      const now = performance.now();
      suppressClickUntil = now + 280;
      const velocityMs = tracker.velocityPxPerMs(now);
      const velocitySec = velocityMs * 1000;
      const currentX = controller.getValue();
      const pulledBack = velocityMs <= CANCEL_BACK_VELOCITY;
      const shouldCommit = !pulledBack && (currentX >= triggerDistance || velocityMs >= triggerVelocity);
      const el = slideEl();

      if (shouldCommit) {
        setSwiping(false);
        setProgress(0);
        if (isReducedMotion() || !el || typeof el.animate !== "function") {
          controller.snap(0);
          clearSlideTransform(el);
          onBackRef.current();
          return;
        }
        const targetOffset = Math.max(el.clientWidth || 360, 320);
        controller.animateTo(targetOffset, {
          velocity: Math.max(velocitySec, 260),
          spring: STUDY_DRAWER_SPRING,
          reduced: false,
          element: el,
          buildKeyframe: (v) => ({
            transform: `translate3d(${Math.max(0, v).toFixed(2)}px, 0, 0)`,
            opacity: String((1 - 0.06 * Math.min(1, Math.max(0, v) / targetOffset)).toFixed(3)),
          }),
          onUpdate: (v) => applyVisual(v),
          onComplete: () => {
            controller.snap(0);
            clearSlideTransform(el);
            markSkipNextPopViewTransition();
            onBackRef.current();
          },
        });
        return;
      }
      resetVisual(velocitySec, false);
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

    const onClickCapture = (e: MouseEvent) => {
      if (performance.now() < suppressClickUntil) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    target.addEventListener("touchstart", onTouchStart, { passive: true });
    target.addEventListener("touchend", onTouchEnd, { passive: true });
    target.addEventListener("touchcancel", onTouchCancel, { passive: true });
    target.addEventListener("pointerdown", onPointerDown, { passive: true });
    target.addEventListener("pointermove", onPointerMove, { passive: true });
    target.addEventListener("pointerup", onPointerUp, { passive: true });
    target.addEventListener("pointercancel", onPointerCancel, { passive: true });
    target.addEventListener("click", onClickCapture, { capture: true });

    return () => {
      detachTouchMoveLock();
      target.removeEventListener("touchstart", onTouchStart);
      target.removeEventListener("touchend", onTouchEnd);
      target.removeEventListener("touchcancel", onTouchCancel);
      target.removeEventListener("pointerdown", onPointerDown);
      target.removeEventListener("pointermove", onPointerMove);
      target.removeEventListener("pointerup", onPointerUp);
      target.removeEventListener("pointercancel", onPointerCancel);
      target.removeEventListener("click", onClickCapture, { capture: true });
      controller.dispose();
      controllerRef.current = null;
      velocityRef.current = null;
      clearSlideTransform(slideEl());
      gestureRef.current = null;
    };
  }, [targetRef, transformTargetRef, enabled, edgeWidth, triggerDistance, triggerVelocity, ignoreHorizontalScroll]);

  return { swiping, progress };
}
