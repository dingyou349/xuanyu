import { useEffect, useRef, useState } from "react";

const TUCK_SCROLL_TOP_MIN = 48;
const DOWN_DELTA_TRIGGER = 20;
const UP_DELTA_TRIGGER = 14;
const IGNORED_SCROLL_ANCESTOR =
  '[role="dialog"], [role="alertdialog"], [data-slot="drawer-popup"], [data-slot="dialog-popup"], [data-slot="dialog-content"]';

function isIgnoredScrollTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.tagName === "TEXTAREA") return true;
  return Boolean(target.closest(IGNORED_SCROLL_ANCESTOR));
}

/**
 * Observes vertical scroll intent across window and inner mobile scroll regions
 * so FloatingInstrumentDock and the floating workbench island gracefully tuck
 * downward during reading and spring right back on upward scroll or at top.
 *
 * Initializes each scroller's `prevTop` lazily on its first observed scroll event
 * (preventing an upward scroll from an already-scrolled position from tucking),
 * and ignores scrolls originating inside dialogs, drawers, or textareas.
 */
export function useScrollDockTuck(enabled: boolean, resetKey: string): boolean {
  const [tucked, setTucked] = useState(false);
  const stateRef = useRef({
    lastByTarget: new WeakMap<EventTarget, number>(),
    downAcc: 0,
    upAcc: 0,
  });

  useEffect(() => {
    setTucked(false);
    stateRef.current = {
      lastByTarget: new WeakMap<EventTarget, number>(),
      downAcc: 0,
      upAcc: 0,
    };
  }, [resetKey, enabled]);

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;

    const handleScroll = (event: Event) => {
      const rawTarget = event.target;
      if (isIgnoredScrollTarget(rawTarget)) return;

      const keyTarget: EventTarget =
        rawTarget instanceof HTMLElement &&
        rawTarget !== document.documentElement &&
        rawTarget !== document.body
          ? rawTarget
          : window;

      let scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
      if (keyTarget instanceof HTMLElement) {
        if (keyTarget.scrollHeight <= keyTarget.clientHeight + 24) return;
        scrollTop = keyTarget.scrollTop;
      }

      if (scrollTop <= 16) {
        stateRef.current.lastByTarget.set(keyTarget, scrollTop);
        stateRef.current.downAcc = 0;
        stateRef.current.upAcc = 0;
        setTucked(false);
        return;
      }

      const prevTop = stateRef.current.lastByTarget.get(keyTarget);
      if (prevTop === undefined) {
        stateRef.current.lastByTarget.set(keyTarget, scrollTop);
        return;
      }

      const delta = scrollTop - prevTop;
      stateRef.current.lastByTarget.set(keyTarget, scrollTop);
      if (delta === 0) return;

      if (delta > 0) {
        stateRef.current.downAcc += delta;
        stateRef.current.upAcc = 0;
        if (scrollTop > TUCK_SCROLL_TOP_MIN && stateRef.current.downAcc >= DOWN_DELTA_TRIGGER) {
          setTucked(true);
        }
      } else {
        stateRef.current.upAcc += -delta;
        stateRef.current.downAcc = 0;
        if (stateRef.current.upAcc >= UP_DELTA_TRIGGER) {
          setTucked(false);
        }
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true, capture: true });
    return () => {
      window.removeEventListener("scroll", handleScroll, { capture: true });
    };
  }, [enabled]);

  return enabled && tucked;
}
