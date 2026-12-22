import { useEffect, useRef, type ReactNode } from "react";
import { m, useReducedMotion } from "motion/react";
import { IOS_SMOOTH_SPRING, preferredScrollBehavior, toMotionSpring } from "../../design/motion";

export interface ShuSuanMotionStageProps {
  /** Unique key identifying the currently displayed school (or Zhengchuan sub-school). */
  stageKey: string;
  /** Spatial slide direction derived from horizontal tab order (+1 right, -1 left). */
  direction: 1 | -1;
  /** True while switching to an uncached school (keeps previous stage softly dimmed at full height). */
  isSwitchingSchool: boolean;
  /** True during any live recalculation (school switch or Ke dial recalc) to show top hairline shimmer. */
  isRecalculating: boolean;
  /** Accessible progress label shown to assistive tech while switching. */
  switchingLabel?: string;
  /** Whether the active desktop view includes a side inspector pane (Pro mode). */
  showInspectorColumn: boolean;
  children: ReactNode;
}

const SMOOTH_SPRING = toMotionSpring(IOS_SMOOTH_SPRING);
const OPACITY_EASE = [0.22, 1, 0.36, 1] as const;

/**
 * iOS 27 spatial stage transition wrapper for ShuSuan's 9 schools and 5 Zhengchuan sub-schools:
 * - Zero-collapse handoff: keeps the previous populated stage softly dimmed while fetching an uncached school.
 * - Direction-aware critically-damped spring slide + gentle depth settle (`scale 0.988 -> 1`) on arrival.
 * - Ultra-thin luminous top shimmer progress bar during in-flight recalculation without shifting height.
 * - Smooth scroll-to-top reset when landing on a newly switched school.
 */
export function ShuSuanMotionStage({
  stageKey,
  direction,
  isSwitchingSchool,
  isRecalculating,
  switchingLabel,
  showInspectorColumn,
  children,
}: ShuSuanMotionStageProps) {
  const prefersReduced = useReducedMotion();
  const shellRef = useRef<HTMLDivElement | null>(null);
  const mountedKeyRef = useRef<string>(stageKey);
  const hasSwitched = mountedKeyRef.current !== stageKey;

  useEffect(() => {
    if (mountedKeyRef.current === stageKey) return;
    mountedKeyRef.current = stageKey;
    const shell = shellRef.current;
    if (!shell) return;
    const behavior = preferredScrollBehavior();
    const board = shell.querySelector<HTMLElement>(".xuanyu-kinastro-board");
    if (board && board.scrollTop > 0 && typeof board.scrollTo === "function") {
      board.scrollTo({ top: 0, behavior });
    }
    const inspector = shell.querySelector<HTMLElement>(".shusuan-inspector-container");
    if (inspector && inspector.scrollTop > 0 && typeof inspector.scrollTo === "function") {
      inspector.scrollTo({ top: 0, behavior });
    }
  }, [stageKey]);

  const initialMotion = !hasSwitched
    ? false
    : prefersReduced
      ? { opacity: 0 }
      : { opacity: 0, x: direction * 26, scale: 0.988 };

  const animateMotion = prefersReduced
    ? { opacity: 1 }
    : { opacity: 1, x: 0, scale: 1 };

  const transitionSpec = prefersReduced
    ? { duration: 0.12 }
    : {
        x: SMOOTH_SPRING,
        scale: SMOOTH_SPRING,
        opacity: { duration: 0.18, ease: OPACITY_EASE },
      };

  return (
    <div
      ref={shellRef}
      className="shusuan-stage-motion-shell"
      data-shusuan-switching={isSwitchingSchool ? "true" : undefined}
      data-shusuan-recalc={isRecalculating ? "true" : undefined}
      data-shusuan-dir={direction > 0 ? "forward" : "backward"}
    >
      {isRecalculating ? (
        <div
          className="shusuan-stage-shimmer"
          role="progressbar"
          aria-label={switchingLabel || "正在更新数算盘面"}
        />
      ) : null}

      <m.div
        key={stageKey}
        className="shusuan-stage-motion-grid"
        data-has-inspector={showInspectorColumn ? "true" : "false"}
        initial={initialMotion}
        animate={animateMotion}
        transition={transitionSpec}
      >
        {children}
      </m.div>
    </div>
  );
}
