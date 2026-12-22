import React, { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { IOS_SHEET_SPRING, REDUCED_MOTION } from "../../design/motion";
import {
  createInterruptibleScalar,
  GestureVelocityTracker,
  type InterruptibleScalarController,
} from "../../design/interruptibleMotion";
import { useBodyScrollLock } from "../../hooks/useBodyScrollLock";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { useInterruptiblePresence } from "./useInterruptiblePresence";

export interface MotionSideDrawerProps {
  open: boolean;
  side: "left" | "right";
  width?: string;
  ariaLabel: string;
  testId?: string;
  className?: string;
  onClose: () => void;
  children: ReactNode;
}

export interface MotionSideDrawerSurfaceProps extends MotionSideDrawerProps {
  renderPortal: (node: ReactNode) => ReactNode;
}

const DISMISS_RATIO = 0.28;
const DISMISS_VELOCITY_PX_PER_MS = 0.42;
const DRAG_INTENT_PX = 10;

interface DragSession {
  pointerId: number;
  startX: number;
  startY: number;
  baseOffset: number;
  locked: boolean;
  moved: boolean;
}

/**
 * 苹果书房可打断全高侧滑抽屉（解析弹簧 + 原生 WAAPI 驱动）：
 * - 开合中途快速反切 `open` 零卸载闪烁，直接从半空位置与速度平滑折返；
 * - 拖拽期间 0 React 重渲染，松手注入真实甩动初速度；
 * - 完整双向半途抓回：回弹途中或滑出关闭途中一指按停即可接管拖拽、反手拉回取消关闭。
 */
export function MotionSideDrawerSurface({
  open,
  side,
  width = side === "left" ? "min(82vw, 340px)" : "min(88vw, 380px)",
  ariaLabel,
  testId,
  className = "",
  onClose,
  renderPortal,
  children,
}: MotionSideDrawerSurfaceProps) {
  const reduced = useMediaQuery(REDUCED_MOTION);
  const { mounted, active, onExitSettled } = useInterruptiblePresence(open, { reduced, fallbackMs: 520 });
  const panelRef = useRef<HTMLDivElement | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<InterruptibleScalarController | null>(null);
  const dragRef = useRef<DragSession | null>(null);
  const velocityRef = useRef<GestureVelocityTracker | null>(null);
  const initializedRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useBodyScrollLock(open);

  if (!controllerRef.current) {
    controllerRef.current = createInterruptibleScalar(0);
  }
  if (!velocityRef.current) {
    velocityRef.current = new GestureVelocityTracker(110);
  }

  const measurePanelWidth = () => {
    const w = panelRef.current?.offsetWidth || 0;
    if (w >= 120) return w;
    return side === "left" ? 340 : 380;
  };

  const closedOffset = () => (side === "left" ? -measurePanelWidth() : measurePanelWidth());

  const applyVisual = (x: number, syncTransform = true) => {
    const panel = panelRef.current;
    const backdrop = backdropRef.current;
    const span = Math.max(120, measurePanelWidth());
    const progress = Math.max(0, Math.min(1, 1 - Math.abs(x) / span));
    if (panel) {
      if (syncTransform) {
        panel.style.transform = reduced ? "" : `translate3d(${x.toFixed(2)}px, 0, 0)`;
      }
      panel.style.opacity = reduced ? String(progress.toFixed(3)) : String((0.96 + 0.04 * progress).toFixed(3));
    }
    if (backdrop) {
      backdrop.style.opacity = String(progress.toFixed(3));
    }
  };

  useLayoutEffect(() => {
    const controller = controllerRef.current;
    const panel = panelRef.current;
    if (!mounted || !controller || !panel) {
      initializedRef.current = false;
      return;
    }

    const offscreen = closedOffset();
    if (!initializedRef.current) {
      initializedRef.current = true;
      controller.snap(offscreen);
      applyVisual(offscreen, true);
    }

    const useWaapi = !reduced && typeof panel.animate === "function";
    if (active) {
      controller.animateTo(0, {
        spring: IOS_SHEET_SPRING,
        reduced,
        element: useWaapi ? panel : null,
        buildKeyframe: (x) => ({ transform: `translate3d(${x.toFixed(2)}px, 0, 0)` }),
        onUpdate: (x) => applyVisual(x, !useWaapi),
        onComplete: () => applyVisual(0, true),
      });
    } else {
      controller.animateTo(offscreen, {
        spring: IOS_SHEET_SPRING,
        reduced,
        element: useWaapi ? panel : null,
        buildKeyframe: (x) => ({ transform: `translate3d(${x.toFixed(2)}px, 0, 0)` }),
        onUpdate: (x) => applyVisual(x, !useWaapi),
        onComplete: onExitSettled,
      });
    }
  }, [mounted, active, reduced, side, onExitSettled]);

  useEffect(() => {
    const controller = controllerRef.current;
    return () => {
      controller?.dispose();
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    const timer = window.setTimeout(() => {
      panelRef.current?.focus({ preventScroll: true });
    }, 30);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.clearTimeout(timer);
      if (opener && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [open]);

  useEffect(() => {
    if (!mounted || reduced) return;
    const panel = panelRef.current;
    const controller = controllerRef.current;
    const tracker = velocityRef.current;
    if (!panel || !controller || !tracker) return;

    const clampDrag = (x: number) => {
      const span = measurePanelWidth();
      if (side === "left") {
        if (x > 0) return x * 0.08;
        return Math.max(-span, x);
      }
      if (x < 0) return x * 0.08;
      return Math.min(span, x);
    };

    let suppressClickUntil = 0;

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      if (!active && !controller.isAnimating()) return;
      const liveValue = controller.getValue();
      const catchingDismiss = !active && (controller.isAnimating() || Math.abs(liveValue) >= 16);
      const caught = catchingDismiss ? controller.grab() : { value: liveValue, velocity: 0 };
      if (catchingDismiss) {
        applyVisual(caught.value, true);
      }
      tracker.reset(event.clientX, performance.now());
      dragRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        baseOffset: caught.value,
        locked: catchingDismiss,
        moved: false,
      };
    };

    const onPointerMove = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      const rawDx = event.clientX - drag.startX;
      const rawDy = event.clientY - drag.startY;
      if (!drag.locked) {
        if (Math.abs(rawDx) < DRAG_INTENT_PX && Math.abs(rawDy) < DRAG_INTENT_PX) return;
        const movingTowardDismiss = side === "left" ? rawDx < 0 : rawDx > 0;
        if (!movingTowardDismiss || Math.abs(rawDy) >= Math.abs(rawDx)) {
          dragRef.current = null;
          return;
        }
        drag.locked = true;
        if (controller.isAnimating()) {
          drag.baseOffset = controller.grab().value;
          drag.startX = event.clientX;
        }
      }
      if (Math.abs(rawDx) >= 6) {
        drag.moved = true;
      }
      const nextX = clampDrag(drag.baseOffset + rawDx);
      const now = performance.now();
      if (drag.moved) suppressClickUntil = now + 280;
      tracker.push(event.clientX, now);
      controller.drive(nextX, tracker.velocityPxPerSec(now));
      applyVisual(nextX, true);
    };

    const finishDrag = (event: PointerEvent, cancelled: boolean) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      dragRef.current = null;
      const useWaapi = typeof panel.animate === "function";
      if (!drag.locked || !drag.moved) {
        if (!drag.locked && active && controller.isAnimating()) {
          return;
        }
        if (Math.abs(controller.getValue()) > 0.5 || !active) {
          controller.animateTo(active ? 0 : closedOffset(), {
            spring: IOS_SHEET_SPRING,
            element: useWaapi ? panel : null,
            buildKeyframe: (x) => ({ transform: `translate3d(${x.toFixed(2)}px, 0, 0)` }),
            onUpdate: (x) => applyVisual(x, !useWaapi),
            onComplete: active ? () => applyVisual(0, true) : onExitSettled,
          });
        }
        return;
      }

      const span = measurePanelWidth();
      const x = controller.getValue();
      const now = performance.now();
      suppressClickUntil = now + 280;
      const velMs = cancelled ? 0 : tracker.velocityPxPerMs(now);
      const dismissByDist = side === "left" ? x <= -span * DISMISS_RATIO : x >= span * DISMISS_RATIO;
      const dismissByVel = side === "left" ? velMs <= -DISMISS_VELOCITY_PX_PER_MS : velMs >= DISMISS_VELOCITY_PX_PER_MS;
      const shouldDismiss = !cancelled && (dismissByDist || dismissByVel);

      if (shouldDismiss) {
        controller.animateTo(closedOffset(), {
          velocity: velMs * 1000,
          spring: IOS_SHEET_SPRING,
          element: useWaapi ? panel : null,
          buildKeyframe: (v) => ({ transform: `translate3d(${v.toFixed(2)}px, 0, 0)` }),
          onUpdate: (v) => applyVisual(v, !useWaapi),
          onComplete: () => {
            onCloseRef.current();
            onExitSettled();
          },
        });
      } else {
        controller.animateTo(0, {
          velocity: velMs * 1000,
          spring: IOS_SHEET_SPRING,
          element: useWaapi ? panel : null,
          buildKeyframe: (v) => ({ transform: `translate3d(${v.toFixed(2)}px, 0, 0)` }),
          onUpdate: (v) => applyVisual(v, !useWaapi),
          onComplete: () => applyVisual(0, true),
        });
      }
    };

    const onPointerUp = (e: PointerEvent) => finishDrag(e, false);
    const onPointerCancel = (e: PointerEvent) => finishDrag(e, true);
    const onClickCapture = (e: MouseEvent) => {
      if (performance.now() < suppressClickUntil) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    panel.addEventListener("pointerdown", onPointerDown, { passive: true });
    panel.addEventListener("click", onClickCapture, { capture: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    window.addEventListener("pointercancel", onPointerCancel, { passive: true });
    return () => {
      panel.removeEventListener("pointerdown", onPointerDown);
      panel.removeEventListener("click", onClickCapture, { capture: true });
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
      dragRef.current = null;
    };
  }, [mounted, active, reduced, side, onExitSettled]);

  if (!mounted) return null;

  const node = (
    <div className="xy-motion-drawer-root" data-state={active ? "open" : "closing"}>
      <div
        ref={backdropRef}
        className="xy-motion-drawer-backdrop"
        aria-hidden="true"
        style={!active ? { pointerEvents: "none" } : undefined}
        onClick={() => {
          if (active) onCloseRef.current();
        }}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        data-testid={testId}
        tabIndex={-1}
        style={{ width }}
        className={`xy-motion-drawer-panel xy-motion-drawer-panel--${side}${className ? ` ${className}` : ""}`}
      >
        {children}
      </div>
    </div>
  );

  return renderPortal(node);
}
