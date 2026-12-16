import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type TouchEvent,
} from "react";
import {
  DOUBLE_TAP_RESET_THRESHOLD,
  DOUBLE_TAP_SCALE,
  EDGE_PADDING,
  FIT,
  PAN_KEYS,
  computePinchView,
  computeZoomAtView,
  isDoubleTapMatch,
  isInteractiveControlTarget,
  measurePair,
  needsDragSnapBack,
  prefersReducedMotion,
  resolveBoundedView,
  revealOffset,
  viewportCenterAnchor,
  type Drag,
  type LastTap,
  type Offset,
  type PinchState,
  type TapCandidate,
  type View,
} from "./panZoomViewportMath";

export function usePanZoomViewport(enabled: boolean, layoutKey: string) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef(FIT);
  const drag = useRef<Drag | null>(null);
  const activePointers = useRef(new Map<number, Offset>());
  const pinchRef = useRef<PinchState | null>(null);
  const touchPinchActive = useRef(false);
  const tapCandidate = useRef<TapCandidate | null>(null);
  const lastTap = useRef<LastTap | null>(null);
  const lastDoubleTapAt = useRef(0);
  const animationTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressClick = useRef(false);
  const [zoomed, setZoomed] = useState(false);
  const [scale, setScale] = useState(1);
  const [dragging, setDragging] = useState(false);
  const [pinching, setPinching] = useState(false);

  const syncTouchAction = useCallback((nextZoomed: boolean, nextPinching: boolean) => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    if (!enabled) {
      viewport.style.touchAction = "";
      return;
    }
    viewport.style.touchAction = nextZoomed || nextPinching ? "none" : "pan-y";
  }, [enabled]);

  const setAnimating = useCallback((animate: boolean) => {
    const content = contentRef.current;
    if (!content) return;
    if (animationTimer.current) {
      clearTimeout(animationTimer.current);
      animationTimer.current = null;
    }
    if (!animate || prefersReducedMotion()) {
      content.removeAttribute("data-zoom-animating");
      return;
    }
    content.setAttribute("data-zoom-animating", "true");
    animationTimer.current = setTimeout(() => {
      contentRef.current?.removeAttribute("data-zoom-animating");
      animationTimer.current = null;
    }, 260);
  }, []);

  const updateView = useCallback((requested: View, options?: { animate?: boolean; elastic?: boolean }) => {
    const viewport = viewportRef.current;
    const content = contentRef.current;
    const wasZoomed = viewRef.current.scale > FIT.scale;
    const { next, hasTransform, isZoomed, elastic } = resolveBoundedView(
      requested,
      viewport,
      content,
      Boolean(options?.elastic),
    );

    setAnimating(Boolean(options?.animate && !elastic));
    viewRef.current = next;
    if (content) {
      if (hasTransform) {
        content.style.transform = `translate3d(${next.x}px, ${next.y}px, 0px) scale(${next.scale})`;
      } else {
        content.style.removeProperty("transform");
      }
    }
    if (wasZoomed !== isZoomed) {
      setZoomed(isZoomed);
      syncTouchAction(isZoomed, Boolean(pinchRef.current || touchPinchActive.current));
    }
    setScale(next.scale);
  }, [setAnimating, syncTouchAction]);

  const resetView = useCallback((animate?: unknown) => {
    const viewport = viewportRef.current;
    const content = contentRef.current;
    const pointer = drag.current;
    if (pointer) {
      drag.current = null;
      if (viewport?.hasPointerCapture?.(pointer.pointerId)) viewport.releasePointerCapture(pointer.pointerId);
      setDragging(false);
    }
    activePointers.current.clear();
    pinchRef.current = null;
    touchPinchActive.current = false;
    setPinching(false);
    viewRef.current = FIT;
    setZoomed(false);
    syncTouchAction(false, false);
    if (content) {
      content.style.removeProperty("transform");
    }
    updateView(FIT, { animate: animate === true });
  }, [syncTouchAction, updateView]);

  useLayoutEffect(() => {
    resetView(false);
    syncTouchAction(false, false);
  }, [enabled, layoutKey, resetView, syncTouchAction]);

  useLayoutEffect(() => {
    return () => {
      if (animationTimer.current) clearTimeout(animationTimer.current);
    };
  }, []);

  const zoomAt = useCallback((factor: number, anchor: Offset = FIT, options?: { animate?: boolean }) => {
    updateView(computeZoomAtView(viewRef.current, factor, anchor), options);
  }, [updateView]);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const content = contentRef.current;
    if (!viewport || !content || !enabled) return;
    const onWheel = (event: WheelEvent) => {
      const { deltaY, deltaX, deltaMode, ctrlKey, metaKey, clientX, clientY } = event;
      if (ctrlKey || metaKey || deltaY === 0 || Math.abs(deltaX) > Math.abs(deltaY) || drag.current ||
        (viewRef.current.scale === FIT.scale && deltaY > 0)) return;

      const bounds = viewport.getBoundingClientRect();
      const unit = deltaMode === 1 ? 16 : deltaMode === 2 ? Math.max(1, bounds.height) : 1;
      event.preventDefault();
      zoomAt(Math.exp(-deltaY * unit * 0.003), viewportCenterAnchor(clientX, clientY, bounds));
    };

    viewport.addEventListener("wheel", onWheel, { passive: false });
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(() => {
      if (viewRef.current.scale > FIT.scale) updateView(viewRef.current);
    }) : null;
    observer?.observe(viewport);
    observer?.observe(content);
    return () => {
      viewport.removeEventListener("wheel", onWheel);
      observer?.disconnect();
    };
  }, [enabled, updateView, zoomAt]);

  const toggleZoomAt = useCallback((anchor: Offset = FIT, animate = true) => {
    if (viewRef.current.scale >= DOUBLE_TAP_RESET_THRESHOLD) {
      resetView(animate);
      return;
    }
    zoomAt(DOUBLE_TAP_SCALE / viewRef.current.scale, anchor, { animate });
  }, [resetView, zoomAt]);

  const toggleZoom = useCallback(() => {
    if (viewRef.current.scale > FIT.scale) resetView(true);
    else zoomAt(DOUBLE_TAP_SCALE, FIT, { animate: true });
  }, [resetView, zoomAt]);

  function startPinch(p1: Offset, p2: Offset) {
    const viewport = viewportRef.current;
    if (!viewport) return;
    setAnimating(false);
    const { dist, mid } = measurePair(p1, p2, viewport.getBoundingClientRect());
    pinchRef.current = { startDist: dist, startMid: mid, startView: { ...viewRef.current } };
    drag.current = null;
    tapCandidate.current = null;
    lastTap.current = null;
    suppressClick.current = true;
    setDragging(false);
    setPinching(true);
    syncTouchAction(viewRef.current.scale > FIT.scale, true);
  }

  function applyPinch(p1: Offset, p2: Offset) {
    const viewport = viewportRef.current;
    const pinch = pinchRef.current;
    if (!viewport || !pinch) return;
    updateView(computePinchView(pinch, p1, p2, viewport.getBoundingClientRect()), { elastic: true });
  }

  function handleTapZoomAt(clientX: number, clientY: number) {
    const viewport = viewportRef.current;
    if (!viewport) return;
    toggleZoomAt(viewportCenterAnchor(clientX, clientY, viewport.getBoundingClientRect()), true);
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!enabled) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (event.pointerType !== "touch" && event.button !== 0) return;

    activePointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (activePointers.current.size === 2) {
      const [first, second] = Array.from(activePointers.current.values());
      if (first && second) startPinch(first, second);
      return;
    }
    if (activePointers.current.size > 2) return;

    suppressClick.current = false;
    tapCandidate.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      time: Date.now(),
      pointerType: event.pointerType,
    };

    if (viewRef.current.scale === FIT.scale) return;
    drag.current = {
      pointerId: event.pointerId,
      start: { x: event.clientX, y: event.clientY },
      origin: viewRef.current,
      active: false,
    };
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (activePointers.current.has(event.pointerId)) {
      activePointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    }
    if (pinchRef.current && activePointers.current.size >= 2) {
      const [first, second] = Array.from(activePointers.current.values());
      if (first && second) applyPinch(first, second);
      return;
    }

    const pointer = drag.current;
    if (!pointer || pointer.pointerId !== event.pointerId) return;
    const dx = event.clientX - pointer.start.x;
    const dy = event.clientY - pointer.start.y;
    if (!pointer.active) {
      if (Math.hypot(dx, dy) < 5) return;
      pointer.active = true;
      suppressClick.current = true;
      tapCandidate.current = null;
      setAnimating(false);
      setDragging(true);
      event.currentTarget.setPointerCapture?.(event.pointerId);
    }
    updateView(
      { scale: viewRef.current.scale, x: pointer.origin.x + dx, y: pointer.origin.y + dy },
      { elastic: true },
    );
  }

  function settlePointer(event: PointerEvent<HTMLDivElement>, allowDoubleTap: boolean) {
    activePointers.current.delete(event.pointerId);

    if (pinchRef.current && activePointers.current.size < 2) {
      pinchRef.current = null;
      setPinching(false);
      updateView(viewRef.current, { animate: true, elastic: false });
      syncTouchAction(viewRef.current.scale > FIT.scale, false);
      if (activePointers.current.size === 1 && viewRef.current.scale > FIT.scale) {
        const remaining = Array.from(activePointers.current.entries())[0];
        if (remaining) drag.current = { pointerId: remaining[0], start: remaining[1], origin: viewRef.current, active: false };
      }
    }

    if (drag.current?.pointerId === event.pointerId) {
      const wasActive = drag.current.active;
      drag.current = null;
      setDragging(false);
      if (wasActive) {
        const current = viewRef.current;
        updateView(current, {
          animate: needsDragSnapBack(current, viewportRef.current, contentRef.current),
          elastic: false,
        });
      }
    }

    const tap = tapCandidate.current;
    if (tap?.pointerId === event.pointerId) tapCandidate.current = null;

    if (
      allowDoubleTap &&
      enabled &&
      tap?.pointerId === event.pointerId &&
      tap.pointerType === "touch" &&
      !suppressClick.current &&
      Math.hypot(event.clientX - tap.x, event.clientY - tap.y) < 12 &&
      !isInteractiveControlTarget(event.target)
    ) {
      const now = Date.now();
      if (isDoubleTapMatch(lastTap.current, now, event.clientX, event.clientY)) {
        lastTap.current = null;
        lastDoubleTapAt.current = now;
        suppressClick.current = true;
        handleTapZoomAt(event.clientX, event.clientY);
      } else {
        lastTap.current = { time: now, x: event.clientX, y: event.clientY };
      }
    }
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) { settlePointer(event, true); }
  function onPointerCancel(event: PointerEvent<HTMLDivElement>) { settlePointer(event, false); }
  function onLostPointerCapture(event: PointerEvent<HTMLDivElement>) { settlePointer(event, false); }
  function onPointerLeave(event: PointerEvent<HTMLDivElement>) {
    if (!event.currentTarget.hasPointerCapture?.(event.pointerId)) settlePointer(event, false);
  }

  function onTouchStart(event: TouchEvent<HTMLDivElement>) {
    if (!enabled || activePointers.current.size > 0) return;
    if (event.touches.length === 2) {
      const [t0, t1] = [event.touches[0], event.touches[1]];
      if (!t0 || !t1) return;
      touchPinchActive.current = true;
      startPinch({ x: t0.clientX, y: t0.clientY }, { x: t1.clientX, y: t1.clientY });
    }
  }

  function onTouchMove(event: TouchEvent<HTMLDivElement>) {
    if (!enabled || !touchPinchActive.current || activePointers.current.size > 0) return;
    if (event.touches.length >= 2 && pinchRef.current) {
      const [t0, t1] = [event.touches[0], event.touches[1]];
      if (t0 && t1) applyPinch({ x: t0.clientX, y: t0.clientY }, { x: t1.clientX, y: t1.clientY });
    }
  }

  function onTouchEnd() {
    if (!touchPinchActive.current) return;
    touchPinchActive.current = false;
    pinchRef.current = null;
    setPinching(false);
    updateView(viewRef.current, { animate: true, elastic: false });
    syncTouchAction(viewRef.current.scale > FIT.scale, false);
  }

  function onDoubleClick(event: MouseEvent<HTMLDivElement>) {
    if (!enabled) return;
    if (Date.now() - lastDoubleTapAt.current <= 400) return;
    if (isInteractiveControlTarget(event.target)) return;
    handleTapZoomAt(event.clientX, event.clientY);
  }

  function onClickCapture(event: MouseEvent<HTMLDivElement>) {
    if (!suppressClick.current || event.detail === 0) return;
    suppressClick.current = false;
    event.preventDefault();
    event.stopPropagation();
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!enabled || event.target !== event.currentTarget || event.ctrlKey || event.metaKey || event.altKey) return;
    const direction = PAN_KEYS.get(event.key);
    const { x, y, scale: currentScale } = viewRef.current;
    if (direction && currentScale > FIT.scale) updateView({ x: x + direction.x, y: y + direction.y, scale: currentScale });
    else if (event.key === "+" || event.key === "=") zoomAt(1.25);
    else if (event.key === "-") zoomAt(1 / 1.25);
    else if (event.key === "0") resetView(true);
    else return;
    event.preventDefault();
  }

  function onFocusCapture(event: FocusEvent<HTMLDivElement>) {
    if (viewRef.current.scale === FIT.scale || event.target === event.currentTarget || !event.target.matches(":focus-visible")) return;
    const viewport = event.currentTarget.getBoundingClientRect();
    const focused = event.target.getBoundingClientRect();
    const { x, y, scale: currentScale } = viewRef.current;
    updateView({
      scale: currentScale,
      x: x + revealOffset(focused.left, focused.right, viewport.left + EDGE_PADDING, viewport.right - EDGE_PADDING),
      y: y + revealOffset(focused.top, focused.bottom, viewport.top + EDGE_PADDING, viewport.bottom - EDGE_PADDING),
    });
  }

  return {
    viewportRef,
    contentRef,
    zoomed,
    scale,
    pinching,
    resetView,
    toggleZoom,
    zoomAt,
    viewportEvents: {
      "data-zoomed": zoomed || undefined,
      "data-dragging": dragging || undefined,
      "data-pinching": pinching || undefined,
      style: enabled ? { touchAction: zoomed || pinching ? "none" : "pan-y" } : undefined,
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
      onLostPointerCapture,
      onPointerLeave,
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel: onTouchEnd,
      onDoubleClick,
      onClickCapture,
      onKeyDown,
      onFocusCapture,
    },
  };
}
