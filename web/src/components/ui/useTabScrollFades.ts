import { useCallback, useLayoutEffect, useState, type RefObject } from "react";

export interface TabScrollFadeState {
  overflow: boolean;
  fadeStart: boolean;
  fadeEnd: boolean;
}

export interface UseTabScrollFadesOptions {
  /** Container wrapping the tablist (optional, used to locate `[role="tablist"]` and observe width changes). */
  rootRef?: RefObject<HTMLElement | null>;
  /** Direct ref to the horizontally scrollable `[role="tablist"]` element. */
  listRef?: RefObject<HTMLElement | null>;
  /** Active tab key; triggers revealing the active tab inside its own horizontal scroller. */
  activeKey?: string;
  /** Stable signature representing current tab keys so dynamic tab lists re-measure cleanly. */
  itemSignature?: string;
  /** Disable measurement for vertical or hidden tab lists. */
  enabled?: boolean;
  /** Automatically reveal the active tab horizontally without moving the outer page. */
  revealActive?: boolean;
}

const INITIAL_STATE: TabScrollFadeState = { overflow: false, fadeStart: false, fadeEnd: false };

function revealHorizontalTab(item: HTMLElement, scroller: HTMLElement) {
  const bounds = scroller.getBoundingClientRect();
  const target = item.getBoundingClientRect();
  if (bounds.width <= 0 || target.width <= 0) return;
  if (target.right > bounds.right) scroller.scrollLeft += target.right - bounds.right;
  else if (target.left < bounds.left) scroller.scrollLeft -= bounds.left - target.left;
}

/**
 * Unified horizontal tab overflow & bidirectional soft-edge fade controller.
 * Shared across `TabNavigation`, `InspectorTabStrip`, `DeckTabBar`, and `TechniqueTabList`.
 */
export function useTabScrollFades({
  rootRef,
  listRef,
  activeKey,
  itemSignature,
  enabled = true,
  revealActive = true,
}: UseTabScrollFadesOptions): TabScrollFadeState & { measure: () => void } {
  const [state, setState] = useState<TabScrollFadeState>(INITIAL_STATE);

  const resolveList = useCallback((): HTMLElement | null => {
    if (listRef?.current) return listRef.current;
    return rootRef?.current?.querySelector<HTMLElement>('[role="tablist"]') ?? null;
  }, [listRef, rootRef]);

  const measure = useCallback(() => {
    if (!enabled) {
      setState((prev) => (prev.overflow || prev.fadeStart || prev.fadeEnd ? INITIAL_STATE : prev));
      return;
    }
    const list = resolveList();
    if (!list || list.clientWidth <= 0) {
      setState((prev) => (prev.overflow || prev.fadeStart || prev.fadeEnd ? INITIAL_STATE : prev));
      return;
    }
    const maxScroll = list.scrollWidth - list.clientWidth;
    const overflow = maxScroll > 1;
    const fadeStart = overflow && list.scrollLeft > 1;
    const fadeEnd = overflow && list.scrollLeft < maxScroll - 1;
    setState((prev) =>
      prev.overflow === overflow && prev.fadeStart === fadeStart && prev.fadeEnd === fadeEnd
        ? prev
        : { overflow, fadeStart, fadeEnd },
    );
  }, [enabled, resolveList]);

  useLayoutEffect(() => {
    if (!enabled) {
      setState((prev) => (prev.overflow || prev.fadeStart || prev.fadeEnd ? INITIAL_STATE : prev));
      return;
    }
    const list = resolveList();
    const root = rootRef?.current ?? null;
    if (!list) return;

    measure();
    const onScroll = () => measure();
    list.addEventListener("scroll", onScroll, { passive: true });

    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => {
        list.removeEventListener("scroll", onScroll);
        window.removeEventListener("resize", measure);
      };
    }

    const observer = new ResizeObserver(measure);
    if (root && root !== list) observer.observe(root);
    observer.observe(list);
    return () => {
      list.removeEventListener("scroll", onScroll);
      observer.disconnect();
    };
  }, [enabled, itemSignature, measure, resolveList, rootRef]);

  useLayoutEffect(() => {
    if (!enabled || !revealActive) return;
    const list = resolveList();
    if (!list) return;
    const selected = list.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    if (selected) revealHorizontalTab(selected, list);
    measure();
  }, [activeKey, enabled, measure, resolveList, revealActive, state.overflow]);

  return { ...state, measure };
}
