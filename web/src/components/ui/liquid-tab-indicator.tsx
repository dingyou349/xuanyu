import { useLayoutEffect, useRef, useState } from "react";
import { animateLiquidTab } from "./liquid-tab-motion.js";

const selectedItem = ':scope > [aria-checked="true"], :scope > [aria-pressed="true"], :scope > [aria-current="location"]';

/** The decorative pane for tab-like radio groups and legacy navigation rails. */
export function LiquidTabIndicator() {
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const [geometry, setGeometry] = useState<{ transform: string; borderRadius: string } | null>(null);

  useLayoutEffect(() => {
    const rail = indicatorRef.current?.parentElement;
    if (!rail) return;

    let frame = 0;
    const measure = () => {
      frame = 0;
      const selected = rail.querySelector<HTMLElement>(selectedItem);
      const railRect = rail.getBoundingClientRect();
      const rect = selected?.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0 || railRect.width <= 0 || railRect.height <= 0) {
        setGeometry(null);
        return;
      }
      // Account for a scaled host and for scrolling inside the rail.
      const scaleX = rail.offsetWidth ? railRect.width / rail.offsetWidth : 1;
      const scaleY = rail.offsetHeight ? railRect.height / rail.offsetHeight : 1;
      const width = rect.width / scaleX;
      const height = rect.height / scaleY;
      const left = (rect.left - railRect.left) / scaleX + rail.scrollLeft - rail.clientLeft;
      const top = (rect.top - railRect.top) / scaleY + rail.scrollTop - rail.clientTop;
      const next = {
        transform: `translate3d(${left}px, ${top}px, 0) scale(${width / 100}, ${height / 100})`,
        borderRadius: `${Math.min(50, 50 * height / width)}px / 50px`,
      };
      setGeometry((old) => old?.transform === next.transform && old.borderRadius === next.borderRadius ? old : next);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
    const observeItems = () => {
      resize?.disconnect();
      resize?.observe(rail);
      rail.querySelectorAll<HTMLElement>(":scope > button, :scope > [data-slot=radio-group-item]")
        .forEach((item) => resize?.observe(item));
    };
    const mutations = new MutationObserver((records) => {
      if (records.some((record) => record.type === "childList")) observeItems();
      schedule();
    });
    observeItems();
    mutations.observe(rail, { subtree: true, childList: true, attributes: true,
      attributeFilter: ["aria-checked", "aria-pressed", "aria-current", "hidden"] });
    rail.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    measure();
    return () => {
      if (frame) cancelAnimationFrame(frame);
      resize?.disconnect();
      mutations.disconnect();
      rail.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);

  return <span ref={indicatorRef} data-slot="tab-indicator" aria-hidden="true"
    className="xy-tab-indicator" hidden={!geometry} style={geometry ?? undefined} onTransitionRun={animateLiquidTab}>
    <span className="xy-tab-indicator-surface" />
  </span>;
}
