import { useEffect, useRef } from "react";
import { mountGlassLens } from "./mount-glass-lens";

/** A decorative layer; content and controls remain direct children of the host. */
export function GlassLens() {
  const holder = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!holder.current) return;
    return mountGlassLens(holder.current);
  }, []);
  return <span ref={holder} className="xy-glass-lens" data-liquid-glass-lens="" aria-hidden="true" />;
}
