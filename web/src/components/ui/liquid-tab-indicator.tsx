import { useLayoutEffect, useRef, useState } from "react";
import { animate, motionValue, type AnimationPlaybackControls } from "motion/react";
import { IOS_LIQUID_PILL_SPRING, REDUCED_MOTION, toMotionSpring } from "@/design/motion";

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

const TAB_SLIDE_TRANSITION = toMotionSpring(IOS_LIQUID_PILL_SPRING);

function commitIndicatorBox(el: HTMLElement, box: IndicatorBox) {
  el.style.transform = `translate3d(${box.left}px, ${box.top}px, 0)`;
  el.style.width = `${box.width}px`;
  el.style.height = `${box.height}px`;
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
 * Physics-driven, fully interruptible sliding pill indicator for segmented controls, tabs, and nav rails.
 *
 * Driven by persistent `motionValue` tracks (`left`, `top`, `width`, `height`) so rapid A -> B -> C
 * taps seamlessly retarget in mid-flight while preserving instantaneous spring velocity (zero snapping
 * back to B's resting position and zero velocity reset).
 */
export function LiquidTabIndicator() {
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const prevStateRef = useRef<IndicatorState | null>(null);
  const tracksRef = useRef<{
    left: ReturnType<typeof motionValue<number>>;
    top: ReturnType<typeof motionValue<number>>;
    width: ReturnType<typeof motionValue<number>>;
    height: ReturnType<typeof motionValue<number>>;
    anims: AnimationPlaybackControls[];
  } | null>(null);
  if (!tracksRef.current) {
    tracksRef.current = {
      left: motionValue(0),
      top: motionValue(0),
      width: motionValue(0),
      height: motionValue(0),
      anims: [],
    };
  }
  const [state, setState] = useState<IndicatorState | null>(null);

  useLayoutEffect(() => {
    const el = indicatorRef.current;
    const tracks = tracksRef.current;
    if (!el || !tracks) return;

    const flushStyles = () => {
      commitIndicatorBox(el, {
        left: tracks.left.get(),
        top: tracks.top.get(),
        width: tracks.width.get(),
        height: tracks.height.get(),
      });
    };

    const unsubs = [
      tracks.left.on("change", flushStyles),
      tracks.top.on("change", flushStyles),
      tracks.width.on("change", flushStyles),
      tracks.height.on("change", flushStyles),
    ];

    return () => {
      for (const unsub of unsubs) unsub();
      for (const anim of tracks.anims) anim.stop();
      tracks.anims = [];
    };
  }, []);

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
    const tracks = tracksRef.current;
    const prev = prevStateRef.current;
    prevStateRef.current = state;
    if (!el || !tracks) return;

    const snapTo = (box: IndicatorBox) => {
      for (const anim of tracks.anims) anim.stop();
      tracks.anims = [];
      tracks.left.jump(box.left);
      tracks.top.jump(box.top);
      tracks.width.jump(box.width);
      tracks.height.jump(box.height);
      commitIndicatorBox(el, box);
    };

    if (!state) {
      for (const anim of tracks.anims) anim.stop();
      tracks.anims = [];
      return;
    }

    const { box, selected } = state;
    if (!prev || prev.selected === selected) {
      // Initial mount or container resize on the same active tab: snap cleanly without artificial flight.
      snapTo(box);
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
      snapTo(box);
      return;
    }

    // Retarget the live MotionValues directly without stopping or snapping them first:
    // Motion preserves instantaneous position & spring velocity across rapid A -> B -> C taps.
    tracks.anims = [
      animate(tracks.left, box.left, TAB_SLIDE_TRANSITION),
      animate(tracks.top, box.top, TAB_SLIDE_TRANSITION),
      animate(tracks.width, box.width, TAB_SLIDE_TRANSITION),
      animate(tracks.height, box.height, TAB_SLIDE_TRANSITION),
    ];
  }, [state]);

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
