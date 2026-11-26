import { useCallback, type RefObject } from "react";

/** Use layout offsets so an in-progress transform never changes the measured destination. */
export function useTarotPopupOrigin(opener?: RefObject<HTMLElement | null>) {
  return useCallback((popup: HTMLDivElement | null) => {
    const source = opener?.current;
    const parent = popup?.offsetParent;
    if (!popup || !source?.isConnected || !(parent instanceof HTMLElement)) return;

    const measure = () => {
      const rect = source.getBoundingClientRect();
      const origin = parent.getBoundingClientRect();
      if (!rect.width || !rect.height || !popup.offsetWidth || !popup.offsetHeight) return;
      const x = rect.left - origin.left - parent.clientLeft + parent.scrollLeft - popup.offsetLeft;
      const y = rect.top - origin.top - parent.clientTop + parent.scrollTop - popup.offsetTop;
      popup.style.setProperty("--tarot-origin-x", `${x}px`);
      popup.style.setProperty("--tarot-origin-y", `${y}px`);
      popup.style.setProperty("--tarot-origin-sx", String(rect.width / popup.offsetWidth));
      popup.style.setProperty("--tarot-origin-sy", String(rect.height / popup.offsetHeight));
    };
    measure();
    window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("resize", measure);
    };
  }, [opener]);
}
