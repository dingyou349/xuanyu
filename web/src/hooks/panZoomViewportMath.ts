export type Offset = { x: number; y: number };
export type View = Offset & { scale: number };
export type Drag = { pointerId: number; start: Offset; origin: Offset; active: boolean };
export type PinchState = {
  startDist: number;
  startMid: Offset;
  startView: View;
};
export type TapCandidate = {
  pointerId: number;
  x: number;
  y: number;
  time: number;
  pointerType: string;
};
export type LastTap = {
  time: number;
  x: number;
  y: number;
};

export const FIT: View = { x: 0, y: 0, scale: 1 };
const MIN_ELASTIC_SCALE = 0.85;
export const MAX_SCALE = 4;
const MAX_ELASTIC_SCALE = 4.5;
export const DOUBLE_TAP_SCALE = 2;
export const DOUBLE_TAP_RESET_THRESHOLD = 1.75;
const DOUBLE_TAP_DELAY_MS = 300;
const DOUBLE_TAP_DISTANCE_PX = 28;
const KEY_STEP = 48;
export const EDGE_PADDING = 4;
export const PAN_KEYS = new Map<string, Offset>([
  ["ArrowLeft", { x: KEY_STEP, y: 0 }],
  ["ArrowRight", { x: -KEY_STEP, y: 0 }],
  ["ArrowUp", { x: 0, y: KEY_STEP }],
  ["ArrowDown", { x: 0, y: -KEY_STEP }],
]);

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function offsetLimit(contentSize: number, viewportSize: number, scale: number): number {
  return Math.max(0, (contentSize * scale - viewportSize) / 2 + EDGE_PADDING);
}

export function boundOffset(offset: number, contentSize: number, viewportSize: number, scale: number): number {
  const limit = offsetLimit(contentSize, viewportSize, scale);
  return clamp(offset, -limit, limit);
}

function rubberBandOffset(offset: number, contentSize: number, viewportSize: number, scale: number): number {
  const limit = offsetLimit(contentSize, viewportSize, scale);
  if (Math.abs(offset) <= limit) return offset;
  const excess = Math.abs(offset) - limit;
  const damped = limit + (excess * 0.35) / (1 + excess / 120);
  return Math.sign(offset) * damped;
}

export function rubberBandScale(requested: number): number {
  if (requested < FIT.scale) {
    const excess = FIT.scale - requested;
    return Math.max(MIN_ELASTIC_SCALE, FIT.scale - excess * 0.25);
  }
  if (requested > MAX_SCALE) {
    const excess = requested - MAX_SCALE;
    return Math.min(MAX_ELASTIC_SCALE, MAX_SCALE + excess * 0.25);
  }
  return requested;
}

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function revealOffset(start: number, end: number, visibleStart: number, visibleEnd: number): number {
  if (end - start > visibleEnd - visibleStart) return (visibleEnd + visibleStart - end - start) / 2;
  if (start < visibleStart) return visibleStart - start;
  return Math.min(visibleEnd - end, 0);
}

export function measurePair(a: Offset, b: Offset, bounds: DOMRect): { dist: number; mid: Offset } {
  const dist = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
  const mid = {
    x: (a.x + b.x) / 2 - bounds.left - bounds.width / 2,
    y: (a.y + b.y) / 2 - bounds.top - bounds.height / 2,
  };
  return { dist, mid };
}

export function viewportCenterAnchor(clientX: number, clientY: number, bounds: DOMRect): Offset {
  return {
    x: clientX - bounds.left - bounds.width / 2,
    y: clientY - bounds.top - bounds.height / 2,
  };
}

export function isInteractiveControlTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest("[data-canvas-float-controls], input, select, textarea, a[href], button"));
}

export function resolveBoundedView(
  requested: View,
  viewport: { clientWidth: number; clientHeight: number } | null,
  content: { offsetWidth: number; offsetHeight: number } | null,
  allowElastic: boolean,
): { next: View; hasTransform: boolean; isZoomed: boolean; elastic: boolean } {
  const elastic = Boolean(allowElastic && viewport && content);
  const nextScale = elastic
    ? rubberBandScale(requested.scale)
    : clamp(requested.scale, FIT.scale, MAX_SCALE);
  const hasTransform = Boolean(viewport && content) && (nextScale > FIT.scale || (elastic && Math.abs(nextScale - FIT.scale) > 0.001));
  const isZoomed = nextScale > FIT.scale && Boolean(viewport && content);
  const next = hasTransform && content && viewport ? {
    scale: nextScale,
    x: elastic
      ? rubberBandOffset(requested.x, content.offsetWidth, viewport.clientWidth, nextScale)
      : boundOffset(requested.x, content.offsetWidth, viewport.clientWidth, nextScale),
    y: elastic
      ? rubberBandOffset(requested.y, content.offsetHeight, viewport.clientHeight, nextScale)
      : boundOffset(requested.y, content.offsetHeight, viewport.clientHeight, nextScale),
  } : FIT;
  return { next, hasTransform, isZoomed, elastic };
}

export function computeZoomAtView(current: View, factor: number, anchor: Offset): View {
  const nextScale = clamp(current.scale * factor, FIT.scale, MAX_SCALE);
  const step = nextScale / current.scale;
  return {
    scale: nextScale,
    x: anchor.x - (anchor.x - current.x) * step,
    y: anchor.y - (anchor.y - current.y) * step,
  };
}

export function computePinchView(pinch: PinchState, p1: Offset, p2: Offset, bounds: DOMRect): View {
  const { dist, mid } = measurePair(p1, p2, bounds);
  const requestedScale = pinch.startView.scale * (dist / pinch.startDist);
  const nextScale = rubberBandScale(requestedScale);
  const step = nextScale / pinch.startView.scale;
  return {
    scale: nextScale,
    x: mid.x - (pinch.startMid.x - pinch.startView.x) * step,
    y: mid.y - (pinch.startMid.y - pinch.startView.y) * step,
  };
}

export function needsDragSnapBack(
  current: View,
  viewport: { clientWidth: number; clientHeight: number } | null,
  content: { offsetWidth: number; offsetHeight: number } | null,
): boolean {
  const clampedScale = clamp(current.scale, FIT.scale, MAX_SCALE);
  return !viewport || !content ||
    Math.abs(clampedScale - current.scale) > 0.001 ||
    Math.abs(boundOffset(current.x, content.offsetWidth, viewport.clientWidth, clampedScale) - current.x) > 0.5 ||
    Math.abs(boundOffset(current.y, content.offsetHeight, viewport.clientHeight, clampedScale) - current.y) > 0.5;
}

export function isDoubleTapMatch(prev: LastTap | null, now: number, x: number, y: number): boolean {
  return Boolean(
    prev &&
      now - prev.time <= DOUBLE_TAP_DELAY_MS &&
      Math.hypot(x - prev.x, y - prev.y) <= DOUBLE_TAP_DISTANCE_PX,
  );
}
