const SHELL_MAIN_SELECTOR = ".xy-shell-spatial > .xy-shell-main";

function isScrollableOverflow(value: string): boolean {
  return value === "auto" || value === "scroll" || value === "overlay";
}

/**
 * Desktop spatial shell locks the viewport to 100dvh and scrolls regular pages
 * inside `.xy-shell-spatial > .xy-shell-main`, keeping the top rail width
 * invariant across all routes. Mobile/tablet and non-scrolling workspaces fall
 * back to document scrolling.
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
  return getShellScrollContainer() ?? document.scrollingElement ?? document.documentElement;
}

export function getShellScrollTop(): number {
  const container = getShellScrollContainer();
  if (container) return container.scrollTop;
  if (typeof document !== "undefined" && document.scrollingElement) {
    return document.scrollingElement.scrollTop;
  }
  return typeof window !== "undefined" ? window.scrollY : 0;
}

export function setShellScrollTop(top: number): void {
  if (typeof document === "undefined") return;
  const container = getShellScrollContainer();
  if (container) {
    container.scrollTop = top;
    return;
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
  const container = getShellScrollContainer();
  if (container) {
    if (typeof container.scrollTo === "function") {
      container.scrollTo(options);
    } else if (typeof options.top === "number") {
      container.scrollTop = options.top;
    }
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
