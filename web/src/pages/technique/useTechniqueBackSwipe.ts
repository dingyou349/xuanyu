import { useCallback, useRef, type MouseEvent, type PointerEvent } from "react";

export type BackSwipePreview = {
  readonly progress: number;
  seek: (progress: number) => void;
  release: (back: boolean, velocity: number) => void;
};

type Swipe = {
  pointerId: number;
  startX: number;
  startY: number;
  distance: number;
  lastX: number;
  lastAt: number;
  speed: number;
  startProgress: number;
  progress: number;
  preview?: BackSwipePreview | null;
};

const EDGE_WIDTH = 40;
const INTENT_DISTANCE = 10;

export function useTechniqueBackSwipe(startPreview: () => BackSwipePreview | null, returnWithoutPreview: () => void) {
  const gesture = useRef<Swipe | null>(null);
  const suppressClick = useRef(false);
  const reset = useCallback(() => {
    gesture.current = null;
    suppressClick.current = false;
  }, []);

  function onPointerDown(event: PointerEvent<HTMLElement>) {
    if (!event.isPrimary || gesture.current) return;
    suppressClick.current = false;
    if (event.pointerType !== "touch") return;
    const box = event.currentTarget.getBoundingClientRect();
    const edge = event.clientX - box.left;
    if (edge < 0 || edge > EDGE_WIDTH || !box.width) return;
    gesture.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY,
      distance: box.width * 0.72, lastX: event.clientX, lastAt: event.timeStamp, speed: 0, startProgress: 0, progress: 0 };
  }

  function onPointerMove(event: PointerEvent<HTMLElement>) {
    const swipe = gesture.current;
    if (!swipe || swipe.pointerId !== event.pointerId) return;
    const x = event.clientX - swipe.startX;
    if (swipe.preview === undefined) {
      const y = Math.abs(event.clientY - swipe.startY);
      if (Math.max(Math.abs(x), y) < INTENT_DISTANCE) return;
      if (x <= 0 || y >= x) { gesture.current = null; return; }
      swipe.preview = startPreview();
      swipe.startProgress = swipe.preview?.progress ?? 0;
      // Touch input implicitly captures on its original target. Prefer the panel when supported.
      try { event.currentTarget.setPointerCapture?.(event.pointerId); } catch { /* The original target still owns touch capture. */ }
    }
    if (event.clientX !== swipe.lastX) {
      swipe.speed = (event.clientX - swipe.lastX) / Math.max(8, event.timeStamp - swipe.lastAt);
      swipe.lastX = event.clientX;
      swipe.lastAt = event.timeStamp;
    }
    swipe.progress = Math.min(1, Math.max(0, swipe.startProgress + x / swipe.distance));
    swipe.preview?.seek(swipe.progress);
  }

  function finish(event: PointerEvent<HTMLElement>, cancelled: boolean) {
    const swipe = gesture.current;
    if (!swipe || swipe.pointerId !== event.pointerId) return;
    gesture.current = null;
    if (swipe.preview === undefined) return;
    suppressClick.current = true;
    const speed = !cancelled && event.timeStamp - swipe.lastAt <= 90 ? swipe.speed : 0;
    const back = !cancelled && (swipe.progress >= 0.55 || (event.clientX - swipe.startX >= 44 && speed >= 0.6));
    if (swipe.preview) {
      const velocity = Math.max(-4, Math.min(4, speed * 1000 / swipe.distance));
      swipe.preview.release(back, velocity);
    } else if (back) {
      returnWithoutPreview();
    }
  }

  function onClickCapture(event: MouseEvent<HTMLElement>) {
    if (!event.detail || !suppressClick.current) return;
    suppressClick.current = false;
    event.preventDefault();
    event.stopPropagation();
  }

  return { reset, handlers: { onPointerDown, onPointerMove, onClickCapture,
    onPointerUp: (event: PointerEvent<HTMLElement>) => finish(event, false),
    onPointerCancel: (event: PointerEvent<HTMLElement>) => finish(event, true),
    onLostPointerCapture: (event: PointerEvent<HTMLElement>) => {
      if (event.target === event.currentTarget) finish(event, true);
    },
  } };
}
