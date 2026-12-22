import { useCallback, useEffect, useRef, useState } from "react";
import {
  clearProgrammaticShellScroll,
  getShellScrollTop,
  isProgrammaticShellScroll,
  subscribeActiveVerticalScroll,
} from "./shellScroll";

const MINIMIZE_SCROLL_MIN_Y = 96;
const EXPAND_TOP_Y = 24;
const DOWN_ACCUM_THRESHOLD = 28;
const UP_ACCUM_THRESHOLD = 22;
const BOTTOM_BOUNCE_UP_THRESHOLD = 56;
const BOTTOM_GUARD_MARGIN = 14;
const MOUNT_GRACE_MS = 420;
const MANUAL_EXPAND_COOLDOWN_MS = 280;

function nowMs(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

function getRemainingBottomScroll(target: EventTarget | null, currentY: number): number {
  if (typeof document === "undefined" || typeof window === "undefined") return Number.POSITIVE_INFINITY;
  if (target instanceof HTMLElement) {
    return target.scrollHeight - (currentY + target.clientHeight);
  }
  const docEl = document.scrollingElement ?? document.documentElement;
  if (!docEl) return Number.POSITIVE_INFINITY;
  const viewportH = window.innerHeight || docEl.clientHeight;
  if (docEl.scrollHeight <= viewportH) return Number.POSITIVE_INFINITY;
  return docEl.scrollHeight - (currentY + viewportH);
}

/**
 * 移动端悬浮液态底栏滚动收展状态机：
 * - 累积同向滑动行程达到温和阈值才触发收拢/展开，过滤轻微手抖与回弹误触；
 * - 触底橡皮筋回弹不误触发突然展开，用户继续主动上滑时立即反向打断；
 * - 路由返回恢复历史滚动位置期间保持展开态。
 */
export function useDockMinimizeScroll(page: string) {
  const [minimized, setMinimized] = useState(false);
  const minimizedRef = useRef(false);
  const lastYRef = useRef(0);
  const accumDeltaRef = useRef(0);
  const lastTargetRef = useRef<EventTarget | null>(null);
  const graceUntilRef = useRef(0);

  const commitMinimized = useCallback((next: boolean) => {
    if (minimizedRef.current === next) return;
    minimizedRef.current = next;
    setMinimized(next);
  }, []);

  const expandWithCooldown = useCallback(() => {
    accumDeltaRef.current = 0;
    graceUntilRef.current = nowMs() + MANUAL_EXPAND_COOLDOWN_MS;
    commitMinimized(false);
  }, [commitMinimized]);

  useEffect(() => {
    commitMinimized(false);
    accumDeltaRef.current = 0;
    lastTargetRef.current = null;
    lastYRef.current = getShellScrollTop();
    graceUntilRef.current = nowMs() + MOUNT_GRACE_MS;
  }, [page, commitMinimized]);

  useEffect(() => {
    const onUserScrollIntent = () => {
      if (graceUntilRef.current > 0) {
        graceUntilRef.current = 0;
      }
      clearProgrammaticShellScroll();
    };
    window.addEventListener("touchmove", onUserScrollIntent, { passive: true, capture: true });
    window.addEventListener("wheel", onUserScrollIntent, { passive: true, capture: true });

    const unsubScroll = subscribeActiveVerticalScroll((y, target) => {
      if (lastTargetRef.current === null || target !== lastTargetRef.current) {
        lastTargetRef.current = target;
        lastYRef.current = y;
        accumDeltaRef.current = 0;
        if (y <= EXPAND_TOP_Y) commitMinimized(false);
        return;
      }

      if (isProgrammaticShellScroll() || nowMs() < graceUntilRef.current) {
        lastYRef.current = y;
        accumDeltaRef.current = 0;
        if (y <= EXPAND_TOP_Y) commitMinimized(false);
        return;
      }

      const delta = y - lastYRef.current;
      lastYRef.current = y;
      if (Math.abs(delta) < 0.5) return;

      if (y <= EXPAND_TOP_Y) {
        accumDeltaRef.current = 0;
        commitMinimized(false);
        return;
      }

      // 方向翻转立即重置累积行程，确保反向上滑打断时手感灵敏跟手
      if ((delta > 0 && accumDeltaRef.current < 0) || (delta < 0 && accumDeltaRef.current > 0)) {
        accumDeltaRef.current = 0;
      }
      accumDeltaRef.current += delta;

      if (!minimizedRef.current && y > MINIMIZE_SCROLL_MIN_Y && accumDeltaRef.current >= DOWN_ACCUM_THRESHOLD) {
        accumDeltaRef.current = 0;
        commitMinimized(true);
        return;
      }

      if (minimizedRef.current && accumDeltaRef.current < 0) {
        const remainingBottom = getRemainingBottomScroll(target, y);
        const upThreshold =
          remainingBottom <= BOTTOM_GUARD_MARGIN ? BOTTOM_BOUNCE_UP_THRESHOLD : UP_ACCUM_THRESHOLD;
        if (accumDeltaRef.current <= -upThreshold) {
          accumDeltaRef.current = 0;
          commitMinimized(false);
        }
      }
    });

    return () => {
      window.removeEventListener("touchmove", onUserScrollIntent, { capture: true });
      window.removeEventListener("wheel", onUserScrollIntent, { capture: true });
      unsubScroll();
    };
  }, [commitMinimized]);

  return { minimized, expandWithCooldown };
}
