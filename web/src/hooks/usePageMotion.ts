import { useLayoutEffect, useRef, type RefObject } from "react";
import { animateUi, REDUCED_MOTION } from "@/design/motion";
import { useMediaQuery } from "./useMediaQuery";

/** Animate the new view in place so focus, scroll, and kept-alive pages stay intact. */
export function usePageMotion(ref: RefObject<HTMLElement | null>, viewKey: string) {
  const previous = useRef(viewKey);
  const reduced = useMediaQuery(REDUCED_MOTION);

  useLayoutEffect(() => {
    const changed = previous.current !== viewKey;
    previous.current = viewKey;
    const element = ref.current;
    if (!element || !changed || reduced) return;
    const reset = () => element.style.removeProperty("opacity");
    const playback = animateUi(element, { opacity: [0.82, 1] }, { onComplete: reset });
    if (!playback) return;
    return () => {
      playback.cancel();
      reset();
    };
  }, [ref, viewKey, reduced]);
}
