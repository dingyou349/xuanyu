import { useLayoutEffect, useRef, type RefObject } from "react";
import { RESPONSIVE_QUERIES } from "../design/breakpoints";
import { animateUi, REDUCED_MOTION } from "../design/motion";
import { useMediaQuery } from "./useMediaQuery";

export type PageMotionMode = "push" | "pop" | "tab" | "panel";

/**
 * 统一页面与视图切换微动效：
 * - `panel`（默认 2 参调用）保持温和渐显；
 * - 触控窄屏下区分 `push`（右入左推）、`pop`（左退归位）与 `tab`（一级页轻切换），耗时 240–260ms；
 * - 严格尊重 `prefers-reduced-motion: reduce`。
 */
export function usePageMotion(
  ref: RefObject<HTMLElement | null>,
  viewKey: string,
  mode: PageMotionMode = "panel",
) {
  const previous = useRef(viewKey);
  const reduced = useMediaQuery(REDUCED_MOTION);
  const compact = useMediaQuery(RESPONSIVE_QUERIES.shellCompact);

  useLayoutEffect(() => {
    const changed = previous.current !== viewKey;
    previous.current = viewKey;
    const element = ref.current;
    if (!element || !changed || reduced) return;

    element.dataset.pageMotion = mode;
    const reset = () => {
      element.style.removeProperty("opacity");
      element.style.removeProperty("transform");
      delete element.dataset.pageMotion;
    };

    const playback =
      compact && mode === "push"
        ? animateUi(
            element,
            { opacity: [0.88, 1], transform: ["translate3d(28px, 0, 0)", "translate3d(0, 0, 0)"] },
            { duration: "--xy-primary-nav-motion", onComplete: reset },
          )
        : compact && mode === "pop"
          ? animateUi(
              element,
              { opacity: [0.9, 1], transform: ["translate3d(-24px, 0, 0)", "translate3d(0, 0, 0)"] },
              { duration: "--xy-base", onComplete: reset },
            )
          : compact && mode === "tab"
            ? animateUi(
                element,
                { opacity: [0.84, 1] },
                { duration: "--xy-base", onComplete: reset },
              )
            : animateUi(element, { opacity: [0.82, 1] }, { onComplete: reset });

    if (!playback) {
      reset();
      return;
    }
    return () => {
      playback.cancel();
      reset();
    };
  }, [ref, viewKey, mode, compact, reduced]);
}
