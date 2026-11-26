import { useEffect, useState } from "react";

function read(query: string, fallback: boolean, widthFallback: boolean): boolean {
  if (typeof window === "undefined") return fallback;
  if (typeof window.matchMedia === "function") {
    try { return window.matchMedia(query).matches; } catch { /* Optional width fallback below. */ }
  }
  if (widthFallback) {
    const match = /^\((min|max)-width:\s*(\d+(?:\.\d+)?)px\)$/.exec(query.trim());
    if (match && Number.isFinite(window.innerWidth)) {
      const boundary = Number(match[2]);
      return match[1] === "min" ? window.innerWidth >= boundary : window.innerWidth <= boundary;
    }
  }
  return fallback;
}

/** Shared subscriptions; callers opt in only when their old protocol read width without matchMedia. */
export function useMediaQuery(query: string, fallback = false, { widthFallback = false }: { widthFallback?: boolean } = {}): boolean {
  const [matches, setMatches] = useState(() => read(query, fallback, widthFallback));
  useEffect(() => {
    if (typeof window === "undefined") return;
    let media: MediaQueryList | undefined;
    try { if (typeof window.matchMedia === "function") media = window.matchMedia(query); } catch { /* Preserve the selected fallback. */ }
    const update = (event?: MediaQueryListEvent) => setMatches(typeof event?.matches === "boolean" ? event.matches : media ? media.matches : read(query, fallback, widthFallback));
    const resize = () => update();
    update();
    if (!media && !widthFallback) return;
    if (typeof media?.addEventListener === "function") media.addEventListener("change", update);
    else media?.addListener?.(update);
    window.addEventListener("resize", resize);
    window.addEventListener("orientationchange", resize);
    return () => {
      if (typeof media?.removeEventListener === "function") media.removeEventListener("change", update);
      else media?.removeListener?.(update);
      window.removeEventListener("resize", resize);
      window.removeEventListener("orientationchange", resize);
    };
  }, [query, fallback, widthFallback]);
  return matches;
}
