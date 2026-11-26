import { useCallback, useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";

type Offset = { x: number; y: number };
type View = Offset & { scale: number };
type Drag = { pointerId: number; start: Offset; origin: Offset; active: boolean };

const FIT: View = { x: 0, y: 0, scale: 1 };
const MAX_SCALE = 4;
const KEY_STEP = 48;
const EDGE_PADDING = 4;
const PAN_KEYS = new Map<string, Offset>([
  ["ArrowLeft", { x: KEY_STEP, y: 0 }],
  ["ArrowRight", { x: -KEY_STEP, y: 0 }],
  ["ArrowUp", { x: 0, y: KEY_STEP }],
  ["ArrowDown", { x: 0, y: -KEY_STEP }],
]);

function boundOffset(offset: number, contentSize: number, viewportSize: number, scale: number) {
  const limit = Math.max(0, (contentSize * scale - viewportSize) / 2 + EDGE_PADDING);
  return Math.max(-limit, Math.min(limit, offset));
}

function revealOffset(start: number, end: number, visibleStart: number, visibleEnd: number) {
  if (end - start > visibleEnd - visibleStart) return (visibleEnd + visibleStart - end - start) / 2;
  if (start < visibleStart) return visibleStart - start;
  return Math.min(visibleEnd - end, 0);
}

export function usePanZoomViewport(enabled: boolean, layoutKey: string) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef(FIT);
  const drag = useRef<Drag | null>(null);
  const suppressClick = useRef(false);
  const [zoomed, setZoomed] = useState(false);
  const [dragging, setDragging] = useState(false);

  const updateView = useCallback((requested: View) => {
    const viewport = viewportRef.current;
    const content = contentRef.current;
    const wasZoomed = viewRef.current.scale > 1;
    const scale = Math.min(MAX_SCALE, Math.max(FIT.scale, requested.scale));
    const isZoomed = scale > 1 && Boolean(viewport && content);
    const next = isZoomed && content && viewport ? {
      scale,
      x: boundOffset(requested.x, content.offsetWidth, viewport.clientWidth, scale),
      y: boundOffset(requested.y, content.offsetHeight, viewport.clientHeight, scale),
    } : FIT;

    // Move the rendered canvas without recalculating its layout on pointer moves.
    viewRef.current = next;
    if (content) content.style.transform = isZoomed
      ? `translate3d(${next.x}px, ${next.y}px, 0) scale(${next.scale})`
      : "";
    if (wasZoomed !== isZoomed) setZoomed(isZoomed);
  }, []);

  const resetView = useCallback(() => {
    const viewport = viewportRef.current;
    const pointer = drag.current;
    if (pointer) {
      drag.current = null;
      if (viewport?.hasPointerCapture?.(pointer.pointerId)) viewport.releasePointerCapture(pointer.pointerId);
      setDragging(false);
    }
    updateView(FIT);
  }, [updateView]);

  useLayoutEffect(() => {
    resetView();
  }, [enabled, layoutKey, resetView]);

  const zoomAt = useCallback((factor: number, anchor: Offset = FIT) => {
    const current = viewRef.current;
    const scale = Math.min(MAX_SCALE, Math.max(FIT.scale, current.scale * factor));
    const step = scale / current.scale;
    updateView({
      scale,
      x: anchor.x - (anchor.x - current.x) * step,
      y: anchor.y - (anchor.y - current.y) * step,
    });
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
      zoomAt(Math.exp(-deltaY * unit * 0.003), {
        x: clientX - bounds.left - bounds.width / 2,
        y: clientY - bounds.top - bounds.height / 2,
      });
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

  function toggleZoom() {
    if (viewRef.current.scale > FIT.scale) resetView();
    else zoomAt(2);
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || event.isPrimary === false) return;
    suppressClick.current = false;
    if (!enabled || viewRef.current.scale === FIT.scale) return;
    drag.current = {
      pointerId: event.pointerId, start: { x: event.clientX, y: event.clientY },
      origin: viewRef.current, active: false,
    };
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const pointer = drag.current;
    if (!pointer || pointer.pointerId !== event.pointerId) return;
    const dx = event.clientX - pointer.start.x;
    const dy = event.clientY - pointer.start.y;
    if (!pointer.active) {
      if (Math.hypot(dx, dy) < 5) return;
      pointer.active = true;
      suppressClick.current = true;
      setDragging(true);
      event.currentTarget.setPointerCapture?.(event.pointerId);
    }
    updateView({ scale: viewRef.current.scale, x: pointer.origin.x + dx, y: pointer.origin.y + dy });
  }

  function finishDrag(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.pointerId !== event.pointerId) return;
    drag.current = null;
    setDragging(false);
  }

  function onPointerLeave(event: PointerEvent<HTMLDivElement>) {
    if (!event.currentTarget.hasPointerCapture?.(event.pointerId)) finishDrag(event);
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
    const { x, y, scale } = viewRef.current;
    if (direction && scale > FIT.scale) updateView({ x: x + direction.x, y: y + direction.y, scale });
    else if (event.key === "+" || event.key === "=") zoomAt(1.25);
    else if (event.key === "-") zoomAt(1 / 1.25);
    else if (event.key === "0") resetView();
    else return;
    event.preventDefault();
  }

  function onFocusCapture(event: FocusEvent<HTMLDivElement>) {
    if (viewRef.current.scale === FIT.scale || event.target === event.currentTarget || !event.target.matches(":focus-visible")) return;
    const viewport = event.currentTarget.getBoundingClientRect();
    const focused = event.target.getBoundingClientRect();
    const { x, y, scale } = viewRef.current;
    updateView({
      scale,
      x: x + revealOffset(focused.left, focused.right, viewport.left + EDGE_PADDING, viewport.right - EDGE_PADDING),
      y: y + revealOffset(focused.top, focused.bottom, viewport.top + EDGE_PADDING, viewport.bottom - EDGE_PADDING),
    });
  }

  return {
    viewportRef, contentRef, zoomed, resetView, toggleZoom,
    viewportEvents: {
      "data-zoomed": zoomed || undefined, "data-dragging": dragging || undefined,
      onPointerDown, onPointerMove, onPointerUp: finishDrag, onPointerCancel: finishDrag,
      onLostPointerCapture: finishDrag, onPointerLeave, onClickCapture, onKeyDown, onFocusCapture,
    },
  };
}
