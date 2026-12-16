import { useRef } from "react";
import { triggerHaptic } from "../platform/tauriBridge";

/**
 * 下拉手势：仅在对话流已滚到顶 / 空对话时生效，向下拖过阈值即展开会话历史。
 */
export function useAskMobilePullDown(enabled: boolean, onPull: () => void) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const readyRef = useRef(false);
  const hostRef = useRef<HTMLElement | null>(null);

  const clearVisual = (el?: HTMLElement | null) => {
    const node = el ?? hostRef.current;
    if (!node) return;
    node.style.removeProperty("--wm-pull-offset");
    node.style.removeProperty("--wm-pull-progress");
    delete node.dataset.pullState;
  };

  const reset = (event?: React.TouchEvent<HTMLElement>, commit = false) => {
    const shouldTrigger = commit && readyRef.current;
    clearVisual(event?.currentTarget);
    start.current = null;
    readyRef.current = false;
    hostRef.current = null;
    if (shouldTrigger) onPull();
  };

  return {
    onTouchStart: (event: React.TouchEvent<HTMLElement>) => {
      if (!enabled) return;
      const touch = event.touches[0];
      if (!touch) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("textarea, input, [contenteditable='true']")) return;
      const area = event.currentTarget.querySelector(".ai-messages-scroll-area");
      if (area instanceof HTMLElement && area.scrollTop > 0) return;
      start.current = { x: touch.clientX, y: touch.clientY };
      readyRef.current = false;
      hostRef.current = event.currentTarget;
    },
    onTouchMove: (event: React.TouchEvent<HTMLElement>) => {
      if (!enabled || !start.current) return;
      const touch = event.touches[0];
      if (!touch) return;
      const dy = touch.clientY - start.current.y;
      const dx = Math.abs(touch.clientX - start.current.x);
      if (dy <= 6 || dx > dy) {
        clearVisual(event.currentTarget);
        readyRef.current = false;
        return;
      }
      const area = event.currentTarget.querySelector(".ai-messages-scroll-area");
      if (area instanceof HTMLElement && area.scrollTop > 0) return;
      const damped = Math.min(44, (dy * 0.48) / (1 + dy / 140));
      const progress = Math.min(1, dy / 64);
      const isReady = dy >= 64;
      event.currentTarget.style.setProperty("--wm-pull-offset", `${damped.toFixed(1)}px`);
      event.currentTarget.style.setProperty("--wm-pull-progress", progress.toFixed(3));
      event.currentTarget.dataset.pullState = isReady ? "ready" : "pulling";
      if (isReady && !readyRef.current) {
        readyRef.current = true;
        triggerHaptic("selection");
      } else if (!isReady && readyRef.current) {
        readyRef.current = false;
      }
    },
    onTouchEnd: (event: React.TouchEvent<HTMLElement>) => reset(event, true),
    onTouchCancel: (event: React.TouchEvent<HTMLElement>) => reset(event, false),
  };
}
