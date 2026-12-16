import { animate } from "motion/mini";
export * from "../../../shared/design/motion";

export const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

export function preferredScrollBehavior(): ScrollBehavior {
  return typeof window !== "undefined" && window.matchMedia?.(REDUCED_MOTION).matches ? "instant" : "smooth";
}

export type UiBox = Pick<DOMRectReadOnly, "left" | "top" | "width" | "height">;

/** Coordinates inside the motion layer, accounting for transforms on its ancestors. */
export function uiBox(element: HTMLElement | null, layer: HTMLElement | null): UiBox | null {
  if (!element || !layer || !layer.offsetWidth || !layer.offsetHeight) return null;
  const box = element.getBoundingClientRect();
  const origin = layer.getBoundingClientRect();
  if (!box.width || !box.height || !origin.width || !origin.height) return null;
  const x = layer.offsetWidth / origin.width;
  const y = layer.offsetHeight / origin.height;
  return { left: (box.left - origin.left) * x - layer.clientLeft, top: (box.top - origin.top) * y - layer.clientTop,
    width: box.width * x, height: box.height * y };
}

export function uiBoxTransform(from: UiBox, to: UiBox): string {
  return `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`;
}

export function placeUiVisual(element: HTMLElement, layer: HTMLElement, box: UiBox) {
  const { left, top, width, height } = box;
  Object.assign(element.style, {
    position: "absolute", margin: "0", left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px`,
    boxSizing: "border-box", transformOrigin: "top left",
  });
  layer.appendChild(element);
}

/** A departing view can paint while its real controls are already gone. */
export function copyUiVisual(source: HTMLElement): HTMLElement {
  const copy = source.cloneNode(true) as HTMLElement;
  copy.setAttribute("inert", "");
  copy.setAttribute("aria-hidden", "true");
  for (const node of [copy, ...copy.querySelectorAll<HTMLElement>("[id], [tabindex], [autofocus], button, input, select, textarea, a[href]")]) {
    node.removeAttribute("id");
    node.removeAttribute("autofocus");
    node.tabIndex = -1;
  }
  return copy;
}

export function uiMotionTiming(element: HTMLElement, duration: string, ease = "--xy-ease") {
  const view = element.ownerDocument.defaultView;
  if (!view || typeof element.animate !== "function") return null;
  const style = view.getComputedStyle(element);
  const reduced = view.matchMedia?.(REDUCED_MOTION).matches ?? false;
  const milliseconds = Number.parseFloat(style.getPropertyValue(reduced ? "--xy-reduced-fade" : duration));
  if (milliseconds <= 0 || !Number.isFinite(milliseconds)) return null;
  const easing = ease.startsWith("--") ? style.getPropertyValue(ease).trim() : ease;
  return { duration: milliseconds, easing, reduced };
}

export function playUiFrames(element: HTMLElement, frames: Keyframe[], timing: KeyframeAnimationOptions) {
  if (typeof element.animate !== "function") return null;
  return element.animate(frames, { fill: "backwards", ...timing });
}

/** The same timings drive CSS transitions and Motion's native animations. */
export function animateUi(
  element: HTMLElement,
  keyframes: Parameters<typeof animate>[1],
  { duration = "--xy-fast", ease = "--xy-ease", onComplete }: {
    duration?: "--xy-fast" | "--xy-base" | "--xy-tab-motion" | "--xy-primary-nav-motion";
    ease?: "--xy-ease" | "--xy-tab-ease";
    onComplete?: () => void;
  } = {},
) {
  const view = element.ownerDocument.defaultView;
  if (!view || typeof element.animate !== "function" || view.matchMedia?.(REDUCED_MOTION).matches) return;
  const style = view.getComputedStyle(element);
  const milliseconds = Number.parseFloat(style.getPropertyValue(duration));
  const curve = /^cubic-bezier\(([^)]+)\)$/.exec(style.getPropertyValue(ease).trim());
  const points = curve?.[1]?.split(",").map(Number);
  if (!(milliseconds > 0) || points?.length !== 4 || !points.every(Number.isFinite)) return;
  const [x1, y1, x2, y2] = points as [number, number, number, number];
  return animate(element, keyframes, { duration: milliseconds / 1000, ease: [x1, y1, x2, y2], onComplete });
}
