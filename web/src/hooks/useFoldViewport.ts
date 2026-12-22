import { useEffect, useRef, useSyncExternalStore, type RefObject } from "react";
import {
  applyFoldViewportToDocument,
  readLiveFoldViewportState,
  type FoldViewportState,
} from "../design/foldableLayout";

const SERVER_SNAPSHOT = readLiveFoldViewportState();

let cachedState: FoldViewportState | null = null;
const listeners = new Set<() => void>();
let teardownGlobal: (() => void) | null = null;
let morphTimer: number | null = null;

function statesEqual(a: FoldViewportState, b: FoldViewportState): boolean {
  return (
    a.widthBp === b.widthBp &&
    a.aspectBp === b.aspectBp &&
    a.sizeClass === b.sizeClass &&
    a.formFactor === b.formFactor &&
    a.navMode === b.navMode &&
    a.posture === b.posture &&
    a.shortViewport === b.shortViewport &&
    (a.width >= 1600) === (b.width >= 1600) &&
    (a.width <= 360) === (b.width <= 360) &&
    a.segments?.orientation === b.segments?.orientation &&
    a.segments?.firstSize === b.segments?.firstSize &&
    a.segments?.secondSize === b.segments?.secondSize &&
    a.segments?.hingeSize === b.segments?.hingeSize
  );
}

function triggerFoldMorphHint(prev: FoldViewportState | null, next: FoldViewportState): void {
  if (typeof document === "undefined" || typeof window === "undefined" || !prev) return;
  if (
    prev.formFactor === next.formFactor &&
    prev.posture === next.posture &&
    prev.navMode === next.navMode
  ) {
    return;
  }
  const root = document.documentElement;
  root.dataset.foldMorph = "true";
  if (morphTimer !== null) window.clearTimeout(morphTimer);
  morphTimer = window.setTimeout(() => {
    morphTimer = null;
    delete root.dataset.foldMorph;
  }, 280);
}

function refreshGlobalState() {
  const prev = cachedState;
  const next = readLiveFoldViewportState();
  applyFoldViewportToDocument(next);
  if (prev && statesEqual(prev, next)) return;
  triggerFoldMorphHint(prev, next);
  cachedState = next;
  listeners.forEach((listener) => listener());
}

function ensureGlobalListeners() {
  if (teardownGlobal || typeof window === "undefined") return;
  let rafId = 0;
  const schedule = () => {
    if (rafId) return;
    rafId = window.requestAnimationFrame(() => {
      rafId = 0;
      refreshGlobalState();
    });
  };
  const immediate = () => refreshGlobalState();

  window.addEventListener("resize", schedule, { passive: true });
  window.addEventListener("orientationchange", immediate, { passive: true });
  window.addEventListener("popstate", immediate, { passive: true });
  window.visualViewport?.addEventListener("resize", schedule, { passive: true });

  const navPosture = (navigator as Navigator & {
    devicePosture?: {
      addEventListener?: (t: string, cb: () => void) => void;
      removeEventListener?: (t: string, cb: () => void) => void;
    };
  }).devicePosture;
  navPosture?.addEventListener?.("change", immediate);

  const postureMediaQueries = [
    "(horizontal-viewport-segments: 2)",
    "(vertical-viewport-segments: 2)",
    "(device-posture: folded)",
  ];
  const mqls: MediaQueryList[] = [];
  if (typeof window.matchMedia === "function") {
    for (const q of postureMediaQueries) {
      try {
        const mql = window.matchMedia(q);
        mql.addEventListener?.("change", immediate);
        mqls.push(mql);
      } catch {
        // Ignore browsers that do not parse viewport-segments / device-posture yet.
      }
    }
  }

  refreshGlobalState();

  teardownGlobal = () => {
    if (rafId) window.cancelAnimationFrame(rafId);
    if (morphTimer !== null) {
      window.clearTimeout(morphTimer);
      morphTimer = null;
    }
    window.removeEventListener("resize", schedule);
    window.removeEventListener("orientationchange", immediate);
    window.removeEventListener("popstate", immediate);
    window.visualViewport?.removeEventListener("resize", schedule);
    navPosture?.removeEventListener?.("change", immediate);
    for (const mql of mqls) {
      mql.removeEventListener?.("change", immediate);
    }
    teardownGlobal = null;
  };
}

function subscribe(listener: () => void): () => void {
  ensureGlobalListeners();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      teardownGlobal?.();
    }
  };
}

function getSnapshot(): FoldViewportState {
  if (!cachedState) {
    cachedState = readLiveFoldViewportState();
    applyFoldViewportToDocument(cachedState);
  }
  return cachedState;
}

/**
 * Subscribe to HarmonyOS dual-axis breakpoints, Apple Size Class, and W3C
 * foldable posture / viewport-segment updates, syncing attributes onto `<html>`.
 */
export function useFoldViewport(): FoldViewportState {
  return useSyncExternalStore(subscribe, getSnapshot, () => SERVER_SNAPSHOT);
}

/**
 * Fold/Unfold Continuity Hook:
 * Preserves normalized scroll progress across foldable layout/posture transitions
 * so unfolding or rotating never dumps the user back to the top of a chart or text.
 */
export function useFoldContinuity(
  scrollContainerRef: RefObject<HTMLElement | null>,
  transitionSignature: string,
): void {
  const ratioRef = useRef<number>(0);
  const lastSigRef = useRef<string>(transitionSignature);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const recordScroll = () => {
      const scrollable = el.scrollHeight - el.clientHeight;
      if (scrollable > 20) {
        ratioRef.current = Math.max(0, Math.min(1, el.scrollTop / scrollable));
      } else {
        ratioRef.current = 0;
      }
    };
    el.addEventListener("scroll", recordScroll, { passive: true });
    return () => el.removeEventListener("scroll", recordScroll);
  }, [scrollContainerRef]);

  useEffect(() => {
    if (lastSigRef.current === transitionSignature) return;
    lastSigRef.current = transitionSignature;
    const el = scrollContainerRef.current;
    const savedRatio = ratioRef.current;
    if (!el || savedRatio <= 0.01) return;

    let innerRaf = 0;
    const outerRaf = window.requestAnimationFrame(() => {
      innerRaf = window.requestAnimationFrame(() => {
        const scrollable = el.scrollHeight - el.clientHeight;
        if (scrollable > 20) {
          el.scrollTop = Math.round(savedRatio * scrollable);
        }
      });
    });
    return () => {
      window.cancelAnimationFrame(outerRaf);
      if (innerRaf) window.cancelAnimationFrame(innerRaf);
    };
  }, [scrollContainerRef, transitionSignature]);
}
