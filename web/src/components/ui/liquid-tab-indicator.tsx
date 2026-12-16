import { useLayoutEffect, useRef, useState } from "react";
import { animate } from "motion/react";
import { REDUCED_MOTION, TAB_SLIDE_SPRING, toMotionSpring } from "@/design/motion";

const SELECTED_ITEM_SELECTOR = [
  ':scope > :not(input)[aria-selected="true"]',
  ':scope > :not(input)[aria-checked="true"]',
  ":scope > :not(input)[data-checked]",
  ':scope > :not(input)[aria-pressed="true"]',
  ':scope > :not(input)[aria-current="location"]',
].join(", ");

const OBSERVED_ITEM_SELECTOR = [
  ":scope > button",
  ":scope > a",
  ':scope > [role="tab"]',
  ':scope > [role="radio"]',
  ':scope > [data-slot="radio-group-item"]',
].join(", ");

interface IndicatorBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface IndicatorState {
  box: IndicatorBox;
  selected: HTMLElement;
}

const TAB_SLIDE_TRANSITION = toMotionSpring(TAB_SLIDE_SPRING);

function commitIndicatorBox(el: HTMLElement, box: IndicatorBox) {
  el.style.transform = `translate3d(${box.left}px, ${box.top}px, 0)`;
  el.style.width = `${box.width}px`;
  el.style.height = `${box.height}px`;
}

function clearIndicatorAnimations(el: HTMLElement, animRef: { current: ReturnType<typeof animate> | null }) {
  animRef.current?.cancel?.();
  animRef.current?.stop();
  animRef.current = null;
  if (typeof el.getAnimations === "function") {
    for (const animation of el.getAnimations()) {
      animation.cancel();
    }
  }
}

/**
 * Measure the active segment in layout space (`offsetLeft`/`offsetTop`/`offsetWidth`/`offsetHeight`),
 * completely immune to `:active` scale transforms or page-push transforms.
 * Falls back to `getBoundingClientRect()` only when layout box metrics are unavailable (e.g. JSDOM).
 */
export function measureIndicatorBox(rail: HTMLElement, selected: HTMLElement): IndicatorBox | null {
  const layoutWidth = selected.offsetWidth;
  const layoutHeight = selected.offsetHeight;

  if (layoutWidth >= 4 && layoutHeight >= 4) {
    let left = 0;
    let top = 0;
    let node: HTMLElement | null = selected;
    let reachedRail = false;

    while (node && node !== rail) {
      left += node.offsetLeft;
      top += node.offsetTop;
      const parent = node.offsetParent as HTMLElement | null;
      if (!parent) break;
      if (parent === rail) {
        reachedRail = true;
        break;
      }
      left += parent.clientLeft;
      top += parent.clientTop;
      node = parent;
    }

    if (reachedRail) {
      return { left, top, width: layoutWidth, height: layoutHeight };
    }
    if (selected.offsetParent && selected.offsetParent === rail.offsetParent) {
      return {
        left: selected.offsetLeft - rail.offsetLeft - rail.clientLeft,
        top: selected.offsetTop - rail.offsetTop - rail.clientTop,
        width: layoutWidth,
        height: layoutHeight,
      };
    }
  }

  const railRect = rail.getBoundingClientRect();
  const rect = selected.getBoundingClientRect();
  if (rect.width < 4 || rect.height < 4 || railRect.width <= 0 || railRect.height <= 0) {
    return null;
  }
  const scaleX = rail.offsetWidth ? railRect.width / rail.offsetWidth : 1;
  const scaleY = rail.offsetHeight ? railRect.height / rail.offsetHeight : 1;
  return {
    left: (rect.left - railRect.left) / scaleX + rail.scrollLeft - rail.clientLeft,
    top: (rect.top - railRect.top) / scaleY + rail.scrollTop - rail.clientTop,
    width: rect.width / scaleX,
    height: rect.height / scaleY,
  };
}

/**
 * Physics-driven sliding pill indicator for segmented controls, tabs, and nav rails.
 * Driven purely by `motion/react` `TAB_SLIDE_SPRING` (ω=18, ζ=0.72) across both equal-width
 * and variable-width tabs so transitions glide cleanly with zero dual-border rim ghosting.
 */
export function LiquidTabIndicator() {
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const prevStateRef = useRef<IndicatorState | null>(null);
  const animRef = useRef<ReturnType<typeof animate> | null>(null);
  const [state, setState] = useState<IndicatorState | null>(null);

  useLayoutEffect(() => {
    const rail = indicatorRef.current?.parentElement;
    if (!rail) return;

    let frame = 0;
    let settleFollowupFrame = 0;
    const measure = () => {
      frame = 0;
      const selected = rail.querySelector<HTMLElement>(SELECTED_ITEM_SELECTOR);
      if (!selected) {
        setState(null);
        return;
      }
      const next = measureIndicatorBox(rail, selected);
      if (!next) {
        setState(null);
        return;
      }
      setState((old) =>
        old &&
        old.selected === selected &&
        old.box.left === next.left &&
        old.box.top === next.top &&
        old.box.width === next.width &&
        old.box.height === next.height
          ? old
          : { box: next, selected },
      );
    };

    const schedule = () => {
      if (!frame) {
        frame = requestAnimationFrame(() => {
          measure();
          if (settleFollowupFrame) cancelAnimationFrame(settleFollowupFrame);
          settleFollowupFrame = requestAnimationFrame(() => {
            settleFollowupFrame = 0;
            if (!disposed) measure();
          });
        });
      }
    };

    const containerAncestor = rail.closest<HTMLElement>(".xy-precision-rail");
    const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
    const observeItems = () => {
      resize?.disconnect();
      resize?.observe(rail);
      if (containerAncestor && containerAncestor !== rail) resize?.observe(containerAncestor);
      rail.querySelectorAll<HTMLElement>(OBSERVED_ITEM_SELECTOR).forEach((item) => resize?.observe(item));
    };

    const mutations = new MutationObserver((records) => {
      if (records.some((record) => record.type === "childList")) observeItems();
      // Measure synchronously on attribute selection flips to avoid any 1-frame dual-pill flash.
      measure();
    });

    observeItems();
    mutations.observe(rail, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["aria-selected", "aria-checked", "data-checked", "aria-pressed", "aria-current", "hidden"],
    });
    rail.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    let disposed = false;
    void document.fonts?.ready?.then(() => {
      if (!disposed) schedule();
    });
    measure();
    const settleFrame = requestAnimationFrame(() => {
      if (!disposed) measure();
    });

    return () => {
      disposed = true;
      cancelAnimationFrame(settleFrame);
      if (frame) cancelAnimationFrame(frame);
      if (settleFollowupFrame) cancelAnimationFrame(settleFollowupFrame);
      resize?.disconnect();
      mutations.disconnect();
      rail.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);

  useLayoutEffect(() => {
    const el = indicatorRef.current;
    const prev = prevStateRef.current;
    prevStateRef.current = state;
    if (!el) return;
    if (!state) {
      clearIndicatorAnimations(el, animRef);
      return;
    }

    const { box, selected } = state;
    if (!prev || prev.selected === selected) {
      // Initial mount or pure layout/container resize of the same active tab: snap cleanly.
      clearIndicatorAnimations(el, animRef);
      commitIndicatorBox(el, box);
      return;
    }
    if (
      prev.box.left === box.left &&
      prev.box.top === box.top &&
      prev.box.width === box.width &&
      prev.box.height === box.height
    ) {
      return;
    }
    const reduced = typeof window !== "undefined" && window.matchMedia?.(REDUCED_MOTION).matches;
    if (reduced || typeof el.animate !== "function") {
      clearIndicatorAnimations(el, animRef);
      commitIndicatorBox(el, box);
      return;
    }
    clearIndicatorAnimations(el, animRef);
    const controls = animate(
      el,
      {
        transform: [
          `translate3d(${prev.box.left}px, ${prev.box.top}px, 0)`,
          `translate3d(${box.left}px, ${box.top}px, 0)`,
        ],
        width: [`${prev.box.width}px`, `${box.width}px`],
        height: [`${prev.box.height}px`, `${box.height}px`],
      },
      TAB_SLIDE_TRANSITION,
    );
    animRef.current = controls;
    void controls.then(() => {
      if (animRef.current !== controls) return;
      clearIndicatorAnimations(el, animRef);
      commitIndicatorBox(el, box);
    });
  }, [state]);

  useLayoutEffect(() => {
    const el = indicatorRef.current;
    return () => {
      if (el) clearIndicatorAnimations(el, animRef);
      else animRef.current?.stop();
    };
  }, []);

  const box = state?.box ?? null;

  return (
    <span
      ref={indicatorRef}
      data-slot="tab-indicator"
      data-motion-spring="tab-slide"
      aria-hidden="true"
      className="xy-tab-indicator"
      hidden={!box}
      style={
        box
          ? {
              transform: `translate3d(${box.left}px, ${box.top}px, 0)`,
              width: `${box.width}px`,
              height: `${box.height}px`,
            }
          : undefined
      }
    >
      {box ? <span className="xy-tab-indicator-surface" /> : null}
    </span>
  );
}
