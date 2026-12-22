let activeStackOverlayCount = 0;
let originalDocOverscroll = "";

/**
 * Coordinates the global root Z-depth recession state for full-screen mobile push overlays
 * so nested or sequential stack layers never fight over `document.documentElement`.
 * Preserves `window.scrollY` without toggling `body.style.overflow = "hidden"`.
 */
export function setMobileStackRootDepth(depth: number, dragging: boolean): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (activeStackOverlayCount > 0) {
    root.dataset.mobileStackOpen = "true";
    root.style.setProperty("--xy-mobile-stack-depth", String(Math.max(0, Math.min(1, depth))));
  } else {
    delete root.dataset.mobileStackOpen;
    root.style.removeProperty("--xy-mobile-stack-depth");
  }
  if (dragging && activeStackOverlayCount > 0) {
    root.dataset.mobileStackDragging = "true";
  } else {
    delete root.dataset.mobileStackDragging;
  }
}

export function acquireMobileStackOverlay(): void {
  if (typeof document !== "undefined" && activeStackOverlayCount === 0) {
    const root = document.documentElement;
    const shellMain = root.querySelector<HTMLElement>(".xy-shell-main");
    const y =
      shellMain && typeof shellMain.getBoundingClientRect === "function"
        ? Math.max(0, Math.round(-shellMain.getBoundingClientRect().top))
        : typeof window !== "undefined"
          ? Math.max(0, Math.round(window.scrollY || root.scrollTop || 0))
          : 0;
    root.style.setProperty("--xy-mobile-stack-origin-y", `${y}px`);
    originalDocOverscroll = root.style.overscrollBehavior;
    root.style.overscrollBehavior = "contain";
  }
  activeStackOverlayCount += 1;
  setMobileStackRootDepth(1, false);
}

export function releaseMobileStackOverlay(): void {
  activeStackOverlayCount = Math.max(0, activeStackOverlayCount - 1);
  if (typeof document !== "undefined" && activeStackOverlayCount === 0) {
    const root = document.documentElement;
    root.style.removeProperty("--xy-mobile-stack-origin-y");
    root.style.overscrollBehavior = originalDocOverscroll;
  }
  setMobileStackRootDepth(activeStackOverlayCount > 0 ? 1 : 0, false);
}

export function isMobileStackSwipeBlocked(target: EventTarget | null, boundary: HTMLElement | null): boolean {
  let node = target instanceof HTMLElement ? target : target instanceof Node ? target.parentElement : null;
  while (node && node !== boundary) {
    if (node.hasAttribute("data-edge-swipe-ignore") || node.getAttribute("data-zoomed") === "true") {
      return true;
    }
    if (node.scrollWidth > node.clientWidth + 2) {
      if (node.scrollLeft > 0) return true;
      const overflowX = node.ownerDocument.defaultView?.getComputedStyle(node).overflowX;
      if (overflowX === "auto" || overflowX === "scroll") return true;
    }
    node = node.parentElement;
  }
  return false;
}

export function clearMobileStackStyles(sheet: HTMLElement, scrim: HTMLElement | null): void {
  delete sheet.dataset.stackDragging;
  sheet.style.removeProperty("transform");
  sheet.style.removeProperty("opacity");
  sheet.style.removeProperty("transition");
  sheet.style.removeProperty("border-top-left-radius");
  sheet.style.removeProperty("border-bottom-left-radius");
  if (scrim) {
    scrim.style.removeProperty("opacity");
    scrim.style.removeProperty("transition");
  }
}

export function applyMobileStackFrame(
  sheet: HTMLElement,
  scrim: HTMLElement | null,
  x: number,
  width: number,
  coupledLive: boolean,
  reduced: boolean,
  syncTransform = true,
): void {
  const clamped = Math.max(0, Math.min(width, x));
  const progress = Math.max(0, Math.min(1, clamped / width));
  setMobileStackRootDepth(1 - progress, coupledLive);
  if (coupledLive) {
    sheet.dataset.stackDragging = "true";
  } else {
    delete sheet.dataset.stackDragging;
  }
  if (!reduced) {
    const radius = Math.round(24 * Math.min(1, progress * 2.2));
    sheet.style.transition = "none";
    if (syncTransform) {
      sheet.style.transform = clamped <= 0.1 ? "" : `translate3d(${clamped.toFixed(2)}px, 0, 0)`;
    }
    sheet.style.borderTopLeftRadius = radius > 0 ? `${radius}px` : "";
    sheet.style.borderBottomLeftRadius = radius > 0 ? `${radius}px` : "";
    if (scrim) {
      scrim.style.transition = "none";
      scrim.style.opacity = String(Math.max(0, 1 - progress).toFixed(3));
    }
  }
}
