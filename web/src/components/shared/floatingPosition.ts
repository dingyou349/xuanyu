import { useLayoutEffect, useState, type RefObject } from "react";

type Bounds = { left: number; right: number; top: number; bottom: number };
type Size = { width: number; height: number };
type Viewport = Size & { left?: number; top?: number };
type Placement = { margin?: number; gapX?: number; gapY?: number; flipX?: boolean; flipY?: boolean; side?: "bottom" | "right" };
export type FloatingAnchor = Element | { x: number; y: number };

export interface VisualViewportBounds {
  left: number;
  top: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
}

/** 读取当前真实可见视口（自动兼容软键盘弹出、缩放与折叠屏动态窗口）。 */
export function readVisualViewportBounds(): VisualViewportBounds {
  if (typeof window === "undefined") {
    return { left: 0, top: 0, width: 1280, height: 800, right: 1280, bottom: 800 };
  }
  const vv = window.visualViewport;
  const left = vv?.offsetLeft ?? 0;
  const top = vv?.offsetTop ?? 0;
  const width = Math.max(0, vv?.width ?? window.innerWidth);
  const height = Math.max(0, vv?.height ?? window.innerHeight);
  return { left, top, width, height, right: left + width, bottom: top + height };
}

/** 订阅窗口、滚动与 visualViewport 变化及元素尺寸变更，用于悬浮面板动态防溢出定位。 */
export function subscribeVisualViewport(
  onUpdate: () => void,
  observed?: readonly (Element | null | undefined)[],
): () => void {
  if (typeof window === "undefined") return () => {};
  const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(onUpdate);
  if (observer && observed) {
    for (const el of observed) {
      if (el) observer.observe(el);
    }
  }
  window.addEventListener("resize", onUpdate);
  window.addEventListener("scroll", onUpdate, true);
  window.visualViewport?.addEventListener("resize", onUpdate);
  window.visualViewport?.addEventListener("scroll", onUpdate);
  return () => {
    observer?.disconnect();
    window.removeEventListener("resize", onUpdate);
    window.removeEventListener("scroll", onUpdate, true);
    window.visualViewport?.removeEventListener("resize", onUpdate);
    window.visualViewport?.removeEventListener("scroll", onUpdate);
  };
}

export function boundedFloatingPosition(anchor: Bounds, size: Size, viewport: Viewport, { margin = 14, gapX = 0, gapY = 0, flipX = false, flipY = false, side = "bottom" }: Placement = {}) {
  const x0 = viewport.left ?? 0, y0 = viewport.top ?? 0;
  const right = x0 + viewport.width - margin, bottom = y0 + viewport.height - margin;
  let left = (side === "right" ? anchor.right : anchor.left) + gapX;
  let top = (side === "right" ? anchor.top : anchor.bottom) + gapY;
  if (flipX && left + size.width > right) left = anchor.left - size.width - gapX;
  if (flipY && top + size.height > bottom) top = anchor.top - size.height - gapY;
  return { left: Math.max(x0 + margin, Math.min(left, right - size.width)), top: Math.max(y0 + margin, Math.min(top, bottom - size.height)) };
}

/** HTML, SVG and pointer anchors share collision, scroll/resize and keyboard bounds. */
export function useBoundedFloating(ref: RefObject<HTMLElement | null>, anchor: FloatingAnchor | null, placement: Placement = {}, contentKey?: unknown, coordinateSpace?: RefObject<HTMLElement | null>) {
  const [position, setPosition] = useState({ left: 14, top: 14 });
  const { margin = 14, gapX = 0, gapY = 0, flipX = false, flipY = false, side = "bottom" } = placement;
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node || !anchor || typeof window === "undefined") return;
    const place = () => {
      const host = coordinateSpace?.current;
      const hostRect = host?.getBoundingClientRect();
      const originX = (hostRect?.left ?? 0) + (host?.clientLeft ?? 0);
      const originY = (hostRect?.top ?? 0) + (host?.clientTop ?? 0);
      const rect = "getBoundingClientRect" in anchor ? anchor.getBoundingClientRect() : {
        left: anchor.x + originX - (host?.scrollLeft ?? 0), right: anchor.x + originX - (host?.scrollLeft ?? 0),
        top: anchor.y + originY - (host?.scrollTop ?? 0), bottom: anchor.y + originY - (host?.scrollTop ?? 0),
      };
      const viewport = window.visualViewport;
      let left = viewport?.offsetLeft ?? 0, top = viewport?.offsetTop ?? 0;
      let right = left + (viewport?.width ?? window.innerWidth), bottom = top + (viewport?.height ?? window.innerHeight);
      if (host && hostRect) {
        left = Math.max(left, originX); top = Math.max(top, originY);
        right = Math.min(right, originX + (host.clientWidth || hostRect.width));
        bottom = Math.min(bottom, originY + (host.clientHeight || hostRect.height));
      }
      const absolute = boundedFloatingPosition(rect, node.getBoundingClientRect(), {
        width: Math.max(0, right-left), height: Math.max(0, bottom-top), left, top,
      }, { margin, gapX, gapY, flipX, flipY, side });
      const next = {left:absolute.left-originX+(host?.scrollLeft??0), top:absolute.top-originY+(host?.scrollTop??0)};
      setPosition(old => old.left === next.left && old.top === next.top ? old : next);
    };
    place();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(place);
    observer?.observe(node);
    if (anchor instanceof Element) observer?.observe(anchor);
    if (coordinateSpace?.current) observer?.observe(coordinateSpace.current);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    window.visualViewport?.addEventListener("resize", place);
    window.visualViewport?.addEventListener("scroll", place);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      window.visualViewport?.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("scroll", place);
    };
  }, [ref, anchor, margin, gapX, gapY, flipX, flipY, side, contentKey, coordinateSpace]);
  return position;
}

export function floatingPortalContainer(anchor?: Element | null): Element {
  return anchor?.closest('[data-floating-container], dialog[open], [role="dialog"]') ?? document.body;
}
