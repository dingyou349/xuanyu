import { useEffect, useRef } from "react";
import { m } from "motion/react";
import { PRESS_SPRING, toMotionSpring } from "../../design/motion";
import "./almanac-primitives.css";

export interface AlmanacHourItem {
  ganzhi: string;
  range: string;
  tianshen: string;
  luck: string;
  yi?: string[];
  ji?: string[];
  chong: string;
  sha: string;
}

export interface AlmanacHoursRibbonProps {
  hoursList: readonly AlmanacHourItem[];
  selectedShichenIdx: number;
  currentShichenIdx?: number;
  isViewingToday?: boolean;
  onSelectShichen: (idx: number) => void;
  heading?: string;
  showHeading?: boolean;
  className?: string;
}

const HOUR_TAP = { scale: 0.97 };
const HOUR_TRANSITION = toMotionSpring(PRESS_SPRING);

/**
 * Interactive 12-shichen Apple ribbon shared across Lidian Today's Almanac and Old Almanac.
 * Displays 2×6 Bento tiles on desktop and snap-scrollable pills on mobile, with live active-hour
 * 宜/忌/冲煞 preview directly underneath.
 */
export function AlmanacHoursRibbon({
  hoursList,
  selectedShichenIdx,
  currentShichenIdx = -1,
  isViewingToday = false,
  onSelectShichen,
  heading = "十二时辰吉凶",
  showHeading = true,
  className = "",
}: AlmanacHoursRibbonProps) {
  const ribbonRef = useRef<HTMLDivElement | null>(null);
  const clampedIdx =
    selectedShichenIdx >= 0 && selectedShichenIdx < hoursList.length ? selectedShichenIdx : 0;
  const activeHour = hoursList[clampedIdx] ?? null;

  useEffect(() => {
    const ribbon = ribbonRef.current;
    if (!ribbon || !isViewingToday || typeof window === "undefined") return;
    const isScrollable =
      ribbon.scrollWidth > ribbon.clientWidth ||
      Boolean(window.matchMedia?.("(max-width: 1023px)").matches);
    if (!isScrollable) return;
    const currentPill = ribbon.querySelector<HTMLElement>(".xy-almanac-hour-tile.is-now");
    if (!currentPill) return;
    const reduced = Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
    const left = Math.max(0, currentPill.offsetLeft - (ribbon.clientWidth - currentPill.offsetWidth) / 2);
    if (typeof ribbon.scrollTo === "function") {
      ribbon.scrollTo({ left, behavior: reduced ? "auto" : "smooth" });
    } else {
      ribbon.scrollLeft = left;
    }
  }, [isViewingToday, currentShichenIdx]);

  if (hoursList.length === 0) return null;

  return (
    <div
      className={`xy-almanac-hours-ribbon-wrap${className ? ` ${className}` : ""}`}
      aria-label="十二时辰吉凶速览"
    >
      {showHeading && (
        <div className="xy-almanac-hours-head">
          <span className="inline-flex items-center gap-2">
            <span>{heading}</span>
            {isViewingToday && currentShichenIdx >= 0 && (
              <span className="inline-flex items-center gap-1 font-sans text-[11px] font-normal text-xy-text-muted">
                <span className="xy-almanac-now-dot" aria-hidden="true" />
                <span>当令时</span>
              </span>
            )}
          </span>
          {activeHour && (
            <span className="xy-telemetry-num text-[11.5px] text-xy-text-secondary">
              当前查看：{activeHour.ganzhi}时（{activeHour.range}）· {activeHour.tianshen}（{activeHour.luck}）
            </span>
          )}
        </div>
      )}

      <div
        ref={ribbonRef}
        className="xy-almanac-hours-grid"
        role="group"
        aria-label="选择时辰查看宜忌"
      >
        {hoursList.map((item, idx) => {
          const isSelected = idx === clampedIdx;
          const isNow = isViewingToday && idx === currentShichenIdx;
          const isGood = item.luck === "吉";
          return (
            <m.button
              key={`${item.ganzhi}-${item.range}`}
              type="button"
              whileTap={HOUR_TAP}
              transition={HOUR_TRANSITION}
              aria-pressed={isSelected}
              className={`xy-almanac-hour-tile${isSelected ? " is-active" : ""}${isNow ? " is-now" : ""}${isGood ? " is-good" : " is-bad"}`}
              onClick={() => onSelectShichen(idx)}
            >
              <strong className="xy-almanac-hour-gz">
                {item.ganzhi}
                {isNow && <span className="xy-almanac-now-dot" aria-hidden="true" />}
              </strong>
              <span className="xy-almanac-hour-range xy-telemetry-num">
                {item.range.slice(0, 5)}
              </span>
              <span className="xy-almanac-hour-luck">
                {item.tianshen}·{item.luck}
              </span>
            </m.button>
          );
        })}
      </div>

      {activeHour && (
        <div className="xy-almanac-hour-detail">
          <span>
            <strong className="text-xy-success">时宜</strong>{" "}
            {(activeHour.yi || []).slice(0, 6).join("、") || "无"}
          </span>
          <span>
            <strong className="text-xy-danger">时忌</strong>{" "}
            {(activeHour.ji || []).slice(0, 6).join("、") || "无"}
          </span>
          <span className="xy-telemetry-num text-xy-text-muted">
            冲{activeHour.chong} 煞{activeHour.sha}
          </span>
        </div>
      )}
    </div>
  );
}
