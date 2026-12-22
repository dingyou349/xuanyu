import { useLayoutEffect, useRef, type RefObject } from "react";
import { STUDY_DRAWER_SPRING } from "../../design/motion";
import {
  createInterruptibleScalar,
  GestureVelocityTracker,
  type InterruptibleScalarController,
} from "../../design/interruptibleMotion";
import { haptic } from "../../mobile/mobileHaptics";
import {
  applyMobileStackFrame,
  clearMobileStackStyles,
  isMobileStackSwipeBlocked,
  setMobileStackRootDepth,
} from "./mobileStackRootState";
export { useMobileStackHistorySync } from "./useMobileStackHistorySync";

const EDGE_HIT_WIDTH = 36;
const INTENT_DISTANCE = 10;
const COMMIT_VELOCITY = 0.35;
const CANCEL_BACK_VELOCITY = -0.24;
const MAX_TRIGGER_DISTANCE = 112;

type FlightMode = "idle" | "enter" | "settle-open" | "swipe-dismiss" | "prop-exit";

interface SwipeGesture {
  kind: "touch" | "pointer";
  startX: number;
  startY: number;
  baseOffset: number;
  locked: boolean;
  fromEnter: boolean;
}

/**
 * iOS 27 单物理内核全屏推进/退场/边缘跟手引擎：
 * - 推进、按钮退场、边缘 1:1 拖拽与双向半途抓停全部共享同一 `InterruptibleScalarController`；
 * - 推入途中轻点内部控件零吞 click，滑出或回弹途中任意位置触碰均可一指抓回；
 * - 退场半途若重新打开（`active: false -> true`），直接从实时半空坐标与速度反向折返。
 */
export function useMobileStackMotion({
  mounted,
  active,
  reduced,
  sheetRef,
  scrimRef,
  onClose,
  onExitSettled,
}: {
  mounted: boolean;
  active: boolean;
  reduced: boolean;
  sheetRef: RefObject<HTMLDivElement | null>;
  scrimRef: RefObject<HTMLDivElement | null>;
  onClose?: () => void;
  onExitSettled: () => void;
}): void {
  const onCloseRef = useRef(onClose);
  const onExitSettledRef = useRef(onExitSettled);
  const activeRef = useRef(active);
  const gestureRef = useRef<SwipeGesture | null>(null);
  const controllerRef = useRef<InterruptibleScalarController | null>(null);
  const velocityRef = useRef<GestureVelocityTracker | null>(null);
  const flightModeRef = useRef<FlightMode>("idle");
  const swipedOutRef = useRef(false);
  const initializedRef = useRef(false);

  onCloseRef.current = onClose;
  onExitSettledRef.current = onExitSettled;
  activeRef.current = active;

  const hasCloseHandler = Boolean(onClose);

  useLayoutEffect(() => {
    const sheet = sheetRef.current;
    if (!mounted || !sheet) {
      initializedRef.current = false;
      flightModeRef.current = "idle";
      swipedOutRef.current = false;
      return;
    }

    const controller = createInterruptibleScalar(0);
    const tracker = new GestureVelocityTracker(120);
    controllerRef.current = controller;
    velocityRef.current = tracker;
    initializedRef.current = false;
    swipedOutRef.current = false;
    flightModeRef.current = "idle";

    if (!hasCloseHandler) {
      return () => {
        controller.dispose();
        controllerRef.current = null;
        velocityRef.current = null;
        gestureRef.current = null;
        initializedRef.current = false;
      };
    }

    const measureWidth = () => Math.max(sheet.clientWidth || window.innerWidth || 375, 280);

    const settleBackToOpen = (velocityPxPerSec: number, immediate: boolean) => {
      const width = measureWidth();
      if (immediate || reduced || Math.abs(controller.getValue()) < 0.5 || typeof sheet.animate !== "function") {
        flightModeRef.current = "idle";
        controller.snap(0);
        setMobileStackRootDepth(1, false);
        clearMobileStackStyles(sheet, scrimRef.current);
        return;
      }
      flightModeRef.current = "settle-open";
      controller.animateTo(0, {
        velocity: velocityPxPerSec,
        spring: STUDY_DRAWER_SPRING,
        reduced: false,
        element: sheet,
        buildKeyframe: (v) => ({ transform: `translate3d(${Math.max(0, v).toFixed(2)}px, 0, 0)` }),
        onUpdate: (v) => applyMobileStackFrame(sheet, scrimRef.current, v, width, true, reduced, false),
        onComplete: () => {
          flightModeRef.current = "idle";
          setMobileStackRootDepth(1, false);
          clearMobileStackStyles(sheet, scrimRef.current);
        },
      });
    };

    let touchMoveAttached = false;
    let suppressClickUntil = 0;

    const onTouchMove = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!t || !gestureRef.current) return;
      if (gestureRef.current.kind === "touch") moveGesture("touch", t.clientX, t.clientY);
      if (gestureRef.current?.locked && e.cancelable) e.preventDefault();
    };
    const attachTouchMove = () => {
      if (touchMoveAttached) return;
      touchMoveAttached = true;
      sheet.ownerDocument.addEventListener("touchmove", onTouchMove, { passive: false });
    };
    const detachTouchMove = () => {
      if (!touchMoveAttached) return;
      touchMoveAttached = false;
      sheet.ownerDocument.removeEventListener("touchmove", onTouchMove);
    };

    const startGesture = (kind: "touch" | "pointer", clientX: number, clientY: number, target: EventTarget | null) => {
      if (gestureRef.current || !activeRef.current) return;
      const mode = flightModeRef.current;

      if (mode === "swipe-dismiss" || mode === "settle-open") {
        const caught = controller.grab();
        flightModeRef.current = "idle";
        const width = measureWidth();
        const baseOffset = Math.max(0, Math.min(width, caught.value));
        const now = performance.now();
        tracker.reset(clientX, now);
        suppressClickUntil = now + 280;
        gestureRef.current = { kind, startX: clientX, startY: clientY, baseOffset, locked: true, fromEnter: false };
        applyMobileStackFrame(sheet, scrimRef.current, baseOffset, width, true, reduced, true);
        attachTouchMove();
        return;
      }

      const rect = sheet.getBoundingClientRect();
      const localX = clientX - rect.left;
      if (localX < 0 || localX > EDGE_HIT_WIDTH) return;
      if (isMobileStackSwipeBlocked(target, sheet)) return;
      const now = performance.now();
      tracker.reset(clientX, now);
      gestureRef.current = {
        kind,
        startX: clientX,
        startY: clientY,
        baseOffset: 0,
        locked: false,
        fromEnter: mode === "enter",
      };
      attachTouchMove();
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
          detachTouchMove();
          return;
        }
        if (g.fromEnter && controller.isAnimating()) {
          const caught = controller.grab();
          flightModeRef.current = "idle";
          g.baseOffset = Math.max(0, caught.value);
          g.startX = clientX;
          g.fromEnter = false;
        }
        g.locked = true;
      }
      const width = measureWidth();
      const dx = Math.max(0, Math.min(width, g.baseOffset + (clientX - g.startX)));
      const now = performance.now();
      suppressClickUntil = now + 280;
      tracker.push(clientX, now);
      controller.drive(dx, tracker.velocityPxPerSec(now));
      applyMobileStackFrame(sheet, scrimRef.current, dx, width, true, reduced, true);
    };

    const endGesture = (kind: "touch" | "pointer", cancelled: boolean) => {
      const g = gestureRef.current;
      if (!g || g.kind !== kind) return;
      gestureRef.current = null;
      detachTouchMove();
      if (cancelled || !g.locked) {
        if (flightModeRef.current !== "enter") {
          settleBackToOpen(0, cancelled && controller.getValue() < 2);
        }
        return;
      }
      const width = measureWidth();
      const threshold = Math.min(width * 0.3, MAX_TRIGGER_DISTANCE);
      const now = performance.now();
      suppressClickUntil = now + 280;
      const velMs = tracker.velocityPxPerMs(now);
      const velSec = velMs * 1000;
      const currentX = controller.getValue();
      const pulledBack = velMs <= CANCEL_BACK_VELOCITY;
      const shouldCommit = !pulledBack && (currentX >= threshold || velMs >= COMMIT_VELOCITY);

      if (!shouldCommit) {
        settleBackToOpen(velSec, false);
        return;
      }

      haptic("selection");

      if (reduced || typeof sheet.animate !== "function") {
        flightModeRef.current = "idle";
        swipedOutRef.current = true;
        controller.snap(width);
        setMobileStackRootDepth(0, false);
        clearMobileStackStyles(sheet, scrimRef.current);
        onCloseRef.current?.();
        return;
      }

      flightModeRef.current = "swipe-dismiss";
      controller.animateTo(width, {
        velocity: Math.max(velSec, 220),
        spring: STUDY_DRAWER_SPRING,
        reduced: false,
        element: sheet,
        buildKeyframe: (v) => ({ transform: `translate3d(${Math.max(0, v).toFixed(2)}px, 0, 0)` }),
        onUpdate: (v) => applyMobileStackFrame(sheet, scrimRef.current, v, width, true, reduced, false),
        onComplete: () => {
          flightModeRef.current = "idle";
          swipedOutRef.current = true;
          sheet.style.transition = "none";
          sheet.style.transform = `translate3d(${width}px, 0, 0)`;
          sheet.style.opacity = "0";
          if (scrimRef.current) {
            scrimRef.current.style.transition = "none";
            scrimRef.current.style.opacity = "0";
          }
          setMobileStackRootDepth(0, false);
          onCloseRef.current?.();
        },
      });
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 1 && e.touches[0]) {
        startGesture("touch", e.touches[0].clientX, e.touches[0].clientY, e.target);
      }
    };
    const onTouchEnd = () => endGesture("touch", false);
    const onTouchCancel = () => endGesture("touch", true);
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === "touch" || e.button !== 0) return;
      startGesture("pointer", e.clientX, e.clientY, e.target);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "touch") moveGesture("pointer", e.clientX, e.clientY);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType !== "touch") endGesture("pointer", false);
    };
    const onPointerCancel = (e: PointerEvent) => {
      if (e.pointerType !== "touch") endGesture("pointer", true);
    };
    const onClickCapture = (e: MouseEvent) => {
      if (performance.now() < suppressClickUntil) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    const doc = sheet.ownerDocument;
    const hitHost = sheet.parentElement ?? sheet;
    hitHost.addEventListener("touchstart", onTouchStart, { passive: true });
    doc.addEventListener("touchend", onTouchEnd, { passive: true });
    doc.addEventListener("touchcancel", onTouchCancel, { passive: true });
    hitHost.addEventListener("pointerdown", onPointerDown, { passive: true });
    doc.addEventListener("pointermove", onPointerMove, { passive: true });
    doc.addEventListener("pointerup", onPointerUp, { passive: true });
    doc.addEventListener("pointercancel", onPointerCancel, { passive: true });
    hitHost.addEventListener("click", onClickCapture, { capture: true });

    return () => {
      detachTouchMove();
      hitHost.removeEventListener("touchstart", onTouchStart);
      doc.removeEventListener("touchend", onTouchEnd);
      doc.removeEventListener("touchcancel", onTouchCancel);
      hitHost.removeEventListener("pointerdown", onPointerDown);
      doc.removeEventListener("pointermove", onPointerMove);
      doc.removeEventListener("pointerup", onPointerUp);
      doc.removeEventListener("pointercancel", onPointerCancel);
      hitHost.removeEventListener("click", onClickCapture, { capture: true });
      controller.dispose();
      controllerRef.current = null;
      velocityRef.current = null;
      gestureRef.current = null;
      initializedRef.current = false;
    };
  }, [mounted, hasCloseHandler, reduced, sheetRef, scrimRef]);

  useLayoutEffect(() => {
    const sheet = sheetRef.current;
    const controller = controllerRef.current;
    if (!mounted || !sheet || !controller) return;

    const width = Math.max(sheet.clientWidth || window.innerWidth || 375, 280);
    const canAnimate = !reduced && typeof sheet.animate === "function";

    if (active) {
      swipedOutRef.current = false;
      sheet.style.removeProperty("opacity");

      if (!initializedRef.current) {
        initializedRef.current = true;
        if (!canAnimate) {
          flightModeRef.current = "idle";
          controller.snap(0);
          setMobileStackRootDepth(1, false);
          clearMobileStackStyles(sheet, scrimRef.current);
          return;
        }
        controller.snap(width);
        applyMobileStackFrame(sheet, scrimRef.current, width, width, true, reduced, true);
      } else if (!canAnimate) {
        flightModeRef.current = "idle";
        controller.snap(0);
        setMobileStackRootDepth(1, false);
        clearMobileStackStyles(sheet, scrimRef.current);
        return;
      }

      flightModeRef.current = "enter";
      controller.animateTo(0, {
        spring: STUDY_DRAWER_SPRING,
        reduced: false,
        element: sheet,
        buildKeyframe: (v) => ({ transform: `translate3d(${Math.max(0, v).toFixed(2)}px, 0, 0)` }),
        onUpdate: (v) => applyMobileStackFrame(sheet, scrimRef.current, v, width, true, reduced, false),
        onComplete: () => {
          flightModeRef.current = "idle";
          setMobileStackRootDepth(1, false);
          clearMobileStackStyles(sheet, scrimRef.current);
        },
      });
      return;
    }

    if (swipedOutRef.current || !canAnimate || controller.getValue() >= width - 1) {
      flightModeRef.current = "idle";
      swipedOutRef.current = false;
      controller.snap(width);
      setMobileStackRootDepth(0, false);
      onExitSettledRef.current();
      return;
    }

    flightModeRef.current = "prop-exit";
    controller.animateTo(width, {
      spring: STUDY_DRAWER_SPRING,
      reduced: false,
      element: sheet,
      buildKeyframe: (v) => ({ transform: `translate3d(${Math.max(0, v).toFixed(2)}px, 0, 0)` }),
      onUpdate: (v) => applyMobileStackFrame(sheet, scrimRef.current, v, width, true, reduced, false),
      onComplete: () => {
        flightModeRef.current = "idle";
        setMobileStackRootDepth(0, false);
        onExitSettledRef.current();
      },
    });
  }, [mounted, active, reduced, sheetRef, scrimRef]);
}
