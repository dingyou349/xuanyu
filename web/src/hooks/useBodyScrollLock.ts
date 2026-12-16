import { useEffect, useLayoutEffect } from "react";

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

let activeLocks = 0;
let originalBodyOverflow = "";
let originalBodyPaddingRight = "";
let originalDocOverscroll = "";
let scrimLocks = 0;

function syncViewportScrimTop(active: boolean) {
  if (typeof document === "undefined") return;
  if (active) {
    if (scrimLocks === 0) {
      const y = typeof window !== "undefined"
        ? Math.max(0, Math.round(window.scrollY || document.documentElement.scrollTop || 0))
        : 0;
      document.documentElement.style.setProperty("--xy-scrim-top", `${y}px`);
    }
    scrimLocks += 1;
    return;
  }
  scrimLocks = Math.max(0, scrimLocks - 1);
  if (scrimLocks === 0) {
    document.documentElement.style.removeProperty("--xy-scrim-top");
  }
}

/**
 * Sync `--xy-scrim-top` synchronously before paint so page-coordinate overlay scrims
 * align cleanly on scrolled pages without a 1-frame top-of-page jump.
 */
export function useViewportScrimLock(active: boolean): void {
  useIsomorphicLayoutEffect(() => {
    if (!active) return;
    syncViewportScrimTop(true);
    return () => syncViewportScrimTop(false);
  }, [active]);
}

/**
 * Keep the background locked until the last shared overlay closes, compensating desktop
 * scrollbar width via `padding-right` and overscroll containment to avoid horizontal layout shift.
 */
export function useBodyScrollLock(active: boolean): void {
  useViewportScrimLock(active);
  useIsomorphicLayoutEffect(() => {
    if (!active || typeof document === "undefined") return;
    if (activeLocks === 0) {
      const docEl = document.documentElement;
      const body = document.body;
      originalBodyOverflow = body.style.overflow;
      originalBodyPaddingRight = body.style.paddingRight;
      originalDocOverscroll = docEl.style.overscrollBehavior;

      const rawScrollbarWidth =
        typeof window !== "undefined" && docEl.clientWidth > 0
          ? Math.max(0, window.innerWidth - docEl.clientWidth)
          : 0;
      const scrollbarWidth = rawScrollbarWidth <= 40 ? rawScrollbarWidth : 0;

      if (scrollbarWidth > 0) {
        const computedPadding =
          typeof window !== "undefined" && typeof window.getComputedStyle === "function"
            ? Number.parseFloat(window.getComputedStyle(body).paddingRight) || 0
            : 0;
        body.style.paddingRight = `${computedPadding + scrollbarWidth}px`;
        docEl.style.setProperty("--xy-scrollbar-compensation", `${scrollbarWidth}px`);
      }

      docEl.style.overscrollBehavior = "contain";
      body.style.overflow = "hidden";
    }
    activeLocks += 1;
    return () => {
      activeLocks = Math.max(0, activeLocks - 1);
      if (activeLocks === 0) {
        const docEl = document.documentElement;
        const body = document.body;
        body.style.overflow = originalBodyOverflow;
        body.style.paddingRight = originalBodyPaddingRight;
        docEl.style.overscrollBehavior = originalDocOverscroll;
        docEl.style.removeProperty("--xy-scrollbar-compensation");
      }
    };
  }, [active]);
}
