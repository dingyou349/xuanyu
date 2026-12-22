const SHELL_MAIN_SELECTOR = ".xy-shell-spatial > .xy-shell-main";
const INNER_SCROLL_CANDIDATES = [
  "[data-scroll-top-root]",
  ".xy-dianji-workspace",
  ".xuanshi-stage",
  ".xuanshi-root",
  ".xy-lidian-root",
  ".xy-studio-body",
].join(", ");

let programmaticScrollUntil = 0;

function nowMs(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

export function markProgrammaticShellScroll(durationMs = 360): void {
  programmaticScrollUntil = Math.max(programmaticScrollUntil, nowMs() + durationMs);
}

export function clearProgrammaticShellScroll(): void {
  programmaticScrollUntil = 0;
}

export function isProgrammaticShellScroll(): boolean {
  return nowMs() < programmaticScrollUntil;
}

function isScrollableOverflow(value: string): boolean {
  return value === "auto" || value === "scroll" || value === "overlay";
}

function isIgnoredOverlayTarget(el: HTMLElement): boolean {
  return Boolean(
    el.closest(
      '[role="dialog"], [data-slot="drawer-popup"], [data-slot="popover-content"], [data-slot="select-content"], .xy-study-rail, .xy-mobile-drawer',
    ),
  );
}

function findPrimaryInnerScroller(): HTMLElement | null {
  if (typeof document === "undefined" || typeof window === "undefined") return null;
  const main = document.getElementById("xy-main") ?? document;
  const candidates = main.querySelectorAll<HTMLElement>(INNER_SCROLL_CANDIDATES);
  let best: HTMLElement | null = null;
  for (const el of candidates) {
    if (isIgnoredOverlayTarget(el)) continue;
    const { overflowY } = window.getComputedStyle(el);
    if (!isScrollableOverflow(overflowY)) continue;
    if (el.scrollHeight <= el.clientHeight + 8) continue;
    if (el.scrollTop > 0) return el;
    if (!best) best = el;
  }
  return best;
}

/**
 * Desktop spatial shell locks the viewport to 100dvh and scrolls regular pages
 * inside `.xy-shell-spatial > .xy-shell-main`, keeping the top rail width
 * invariant across all routes. Mobile/tablet and non-scrolling workspaces fall
 * back to document or primary inner-pane scrolling.
 */
export function getShellScrollContainer(): HTMLElement | null {
  if (typeof document === "undefined" || typeof window === "undefined") return null;
  const shellMain = document.querySelector<HTMLElement>(SHELL_MAIN_SELECTOR);
  if (!shellMain) return null;
  const { overflowY } = window.getComputedStyle(shellMain);
  return isScrollableOverflow(overflowY) ? shellMain : null;
}

export function getShellScrollRoot(): Element | null {
  if (typeof document === "undefined") return null;
  return getShellScrollContainer() ?? findPrimaryInnerScroller() ?? document.scrollingElement ?? document.documentElement;
}

export function getShellScrollTop(): number {
  const container = getShellScrollContainer();
  if (container && container.scrollTop > 0) return container.scrollTop;
  const inner = findPrimaryInnerScroller();
  if (inner && inner.scrollTop > 0) return inner.scrollTop;
  if (container) return container.scrollTop;
  if (typeof document !== "undefined" && document.scrollingElement) {
    return document.scrollingElement.scrollTop;
  }
  return typeof window !== "undefined" ? window.scrollY : 0;
}

export function setShellScrollTop(top: number): void {
  if (typeof document === "undefined") return;
  markProgrammaticShellScroll(360);
  const container = getShellScrollContainer();
  const inner = findPrimaryInnerScroller();
  if (container && !(inner && container.scrollHeight <= container.clientHeight + 4)) {
    container.scrollTop = top;
    return;
  }
  if (inner) {
    inner.scrollTop = top;
    if (top > 0) return;
  }
  const shellMain = document.querySelector<HTMLElement>(SHELL_MAIN_SELECTOR);
  if (shellMain && shellMain.scrollTop !== top) {
    shellMain.scrollTop = top;
  }
  if (document.scrollingElement) {
    document.scrollingElement.scrollTop = top;
  }
}

export function scrollShellTo(options: ScrollToOptions): void {
  if (typeof window === "undefined") return;
  markProgrammaticShellScroll(options.behavior === "smooth" ? 650 : 360);
  const container = getShellScrollContainer();
  const inner = findPrimaryInnerScroller();
  if (container && !(inner && container.scrollHeight <= container.clientHeight + 4)) {
    if (typeof container.scrollTo === "function") {
      container.scrollTo(options);
    } else if (typeof options.top === "number") {
      container.scrollTop = options.top;
    }
    return;
  }
  if (inner) {
    if (typeof inner.scrollTo === "function") inner.scrollTo(options);
    else if (typeof options.top === "number") inner.scrollTop = options.top;
    return;
  }
  if (typeof window.scrollTo === "function") {
    window.scrollTo(options);
  }
}

export function subscribeShellScroll(
  listener: EventListener,
  options?: AddEventListenerOptions,
): () => void {
  if (typeof window === "undefined") return () => {};
  const shellMain =
    typeof document !== "undefined" ? document.querySelector<HTMLElement>(SHELL_MAIN_SELECTOR) : null;
  window.addEventListener("scroll", listener, options);
  shellMain?.addEventListener("scroll", listener, options);
  return () => {
    window.removeEventListener("scroll", listener, options);
    shellMain?.removeEventListener("scroll", listener, options);
  };
}

/**
 * Listens to vertical scrolling across BOTH the window/shell container AND any
 * active inner page scroll region (e.g. `.xy-dianji-workspace`, `.xuanshi-root`, `.xy-studio-body`),
 * ignoring modal/drawer overlays and purely horizontal scrollers.
 */
export function subscribeActiveVerticalScroll(
  onScroll: (scrollTop: number, target: EventTarget | null) => void,
): () => void {
  if (typeof window === "undefined" || typeof document === "undefined") return () => {};
  let lastViewportY = -1;

  const emitViewportScroll = () => {
    const y = window.scrollY || document.documentElement.scrollTop || 0;
    if (y === lastViewportY) return;
    lastViewportY = y;
    onScroll(y, window);
  };

  const handleCapture = (event: Event) => {
    const target = event.target;
    if (
      target === document ||
      target === window ||
      target === document.defaultView ||
      target === document.documentElement ||
      target === document.body
    ) {
      emitViewportScroll();
      return;
    }
    if (!(target instanceof HTMLElement)) return;
    if (isIgnoredOverlayTarget(target)) return;
    if (target.scrollHeight <= target.clientHeight + 12) return;
    onScroll(target.scrollTop, target);
  };

  window.addEventListener("scroll", emitViewportScroll, { passive: true });
  document.addEventListener("scroll", handleCapture, { capture: true, passive: true });
  return () => {
    window.removeEventListener("scroll", emitViewportScroll);
    document.removeEventListener("scroll", handleCapture, { capture: true });
  };
}
