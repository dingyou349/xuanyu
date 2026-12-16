import { useLayoutEffect, useState, type CSSProperties } from "react";

/** Keep a phone sheet inside the visual viewport when a keyboard covers the layout viewport. */
export function usePhoneOverlayViewport(active: boolean) {
  const [style, setStyle] = useState<CSSProperties>();

  useLayoutEffect(() => {
    if (!active) return;
    const viewport = window.visualViewport;
    if (!viewport) return;
    const measure = () => {
      const inset = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      setStyle(viewport.scale === 1 && viewport.height < window.innerHeight ? {
        "--xy-overlay-visible-height": viewport.height + "px",
        "--xy-overlay-inset-bottom": inset + "px",
      } as CSSProperties : undefined);
    };
    measure();
    viewport.addEventListener("resize", measure);
    viewport.addEventListener("scroll", measure);
    return () => {
      viewport.removeEventListener("resize", measure);
      viewport.removeEventListener("scroll", measure);
    };
  }, [active]);

  return style;
}
