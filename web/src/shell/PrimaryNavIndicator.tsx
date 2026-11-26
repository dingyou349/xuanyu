import { useLayoutEffect, useRef, type RefObject } from "react";
import { playUiFrames, REDUCED_MOTION, uiBox, uiMotionTiming, type UiBox } from "../design/motion";
import { useMediaQuery } from "../hooks/useMediaQuery";

function translate(left: number, top: number) {
  return `translate(${left}px, ${top}px)`;
}

export function PrimaryNavIndicator({ active, axis, collapsed = false, keyboard }: {
  active: string;
  axis: "x" | "y";
  collapsed?: boolean;
  keyboard: RefObject<boolean>;
}) {
  const marker = useRef<HTMLSpanElement>(null);
  const playback = useRef<Animation | null>(null);
  const previous = useRef<{ active: string; collapsed: boolean; reduced: boolean } | null>(null);
  const reduced = useMediaQuery(REDUCED_MOTION);

  useLayoutEffect(() => () => { playback.current?.cancel(); }, []);

  useLayoutEffect(() => {
    const dot = marker.current;
    const rail = dot?.parentElement;
    if (!dot || !rail) return;
    const anchor = rail.querySelector<HTMLElement>('[aria-current="page"] > [data-primary-nav-anchor]');
    const animate = !!previous.current && previous.current.active !== active
      && previous.current.collapsed === collapsed && previous.current.reduced === reduced;
    const from = animate && !dot.hidden ? uiBox(dot, rail) : null;
    const fromOpacity = from ? Number(getComputedStyle(dot).opacity) : 0;
    const duration = keyboard.current ? "--xy-fast" : axis === "x" ? "--xy-primary-nav-compact-motion" : "--xy-primary-nav-motion";
    keyboard.current = false;
    previous.current = { active, collapsed, reduced };

    let target: UiBox | null = null;
    const opacity = axis === "x" && active === "ai" ? 0 : 1;
    function place(next: UiBox | null) {
      playback.current?.cancel();
      playback.current = null;
      target = next;
      dot!.hidden = !next;
      rail!.toggleAttribute("data-primary-nav-ready", !!next);
      if (next) {
        dot!.style.transform = translate(next.left, next.top);
        dot!.style.opacity = String(opacity);
      }
    }

    const to = uiBox(anchor, rail);
    place(to);
    const timing = from && to && uiMotionTiming(dot, duration, "--xy-tab-ease");
    if (from && to && timing) {
      const frames: Keyframe[] = timing.reduced ? [{ opacity: opacity ? 0.35 : fromOpacity }, { opacity }] : [
        { transform: `${translate(from.left, from.top)} scale(${from.width / to.width}, ${from.height / to.height})`, opacity: fromOpacity },
        { offset: 0.55, transform: `${translate((from.left + to.left) / 2, (from.top + to.top) / 2)} ${axis === "x" ? "scale(1.14, 0.93)" : "scale(0.93, 1.14)"}` },
        { transform: translate(to.left, to.top), opacity },
      ];
      playback.current = playUiFrames(dot, frames, timing);
    }

    const update = () => {
      const next = uiBox(anchor, rail);
      if (next?.left !== target?.left || next?.top !== target?.top) place(next);
    };
    const resize = () => place(uiBox(anchor, rail));
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    observer?.observe(rail);
    if (anchor) observer?.observe(anchor);
    window.addEventListener("resize", resize);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", resize);
      rail.removeAttribute("data-primary-nav-ready");
    };
  }, [active, axis, collapsed, keyboard, reduced]);

  return <span ref={marker} hidden aria-hidden="true" data-primary-nav-indicator={axis} />;
}
