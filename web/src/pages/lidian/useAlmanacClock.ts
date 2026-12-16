import { useEffect, useRef, useState } from "react";
import { formatCivilYmd, hourToShichenIndex } from "./lidianData";

const CHECK_INTERVAL_MS = 60_000;

export interface AlmanacClockState {
  now: Date;
  todayYmd: string;
  currentShichenIdx: number;
}

/**
 * 轻量级日课时钟：跨午夜或跨时辰（及标签页切回前台）时自动刷新，
 * 避免挂载时冻结的 `new Date()` 导致通书与当令时辰陈旧。
 */
export function useAlmanacClock(
  onBoundaryAdvance?: (prev: AlmanacClockState, next: AlmanacClockState) => void,
): AlmanacClockState {
  const [now, setNow] = useState<Date>(() => new Date());
  const onAdvanceRef = useRef(onBoundaryAdvance);
  onAdvanceRef.current = onBoundaryAdvance;

  const todayYmd = formatCivilYmd(now);
  const currentShichenIdx = hourToShichenIndex(now.getHours());
  const latestRef = useRef<AlmanacClockState>({ now, todayYmd, currentShichenIdx });
  latestRef.current = { now, todayYmd, currentShichenIdx };

  useEffect(() => {
    if (typeof window === "undefined") return;

    const syncClock = () => {
      const candidate = new Date();
      const nextYmd = formatCivilYmd(candidate);
      const nextShichen = hourToShichenIndex(candidate.getHours());
      const prev = latestRef.current;
      if (prev.todayYmd === nextYmd && prev.currentShichenIdx === nextShichen) {
        return;
      }
      const nextState: AlmanacClockState = {
        now: candidate,
        todayYmd: nextYmd,
        currentShichenIdx: nextShichen,
      };
      latestRef.current = nextState;
      setNow(candidate);
      onAdvanceRef.current?.(prev, nextState);
    };

    const handleVisibility = () => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        syncClock();
      }
    };

    const intervalId = window.setInterval(syncClock, CHECK_INTERVAL_MS);
    window.addEventListener("focus", syncClock);
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibility);
    }

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", syncClock);
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", handleVisibility);
      }
    };
  }, []);

  return { now, todayYmd, currentShichenIdx };
}
