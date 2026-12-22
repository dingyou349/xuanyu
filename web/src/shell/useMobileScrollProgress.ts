import { useEffect } from "react";
import { getShellScrollTop, subscribeActiveVerticalScroll } from "./shellScroll";

/** Syncs `--xy-mobile-scroll-p` (`0..1` over the first `rangePx`) across window and inner scroll panes. */
export function useMobileScrollProgress(dep: unknown, enabled = true, rangePx = 44): void {
  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;
    const root = document.documentElement;
    const apply = (y: number) => {
      const p = Math.max(0, Math.min(1, y / rangePx));
      root.style.setProperty("--xy-mobile-scroll-p", p.toFixed(3));
    };
    apply(getShellScrollTop());
    const unsub = subscribeActiveVerticalScroll((y) => apply(y));
    return () => {
      unsub();
      root.style.removeProperty("--xy-mobile-scroll-p");
    };
  }, [dep, enabled, rangePx]);
}
