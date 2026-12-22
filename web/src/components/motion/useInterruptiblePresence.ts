import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

export interface InterruptiblePresence {
  /** Whether the animated subtree should remain mounted in the DOM. */
  readonly mounted: boolean;
  /** Target state (`true` = open/entering, `false` = closing/exiting). */
  readonly active: boolean;
  /** Call when the exit animation settles to unmount the subtree (ignored if reopened mid-flight). */
  readonly onExitSettled: () => void;
}

/**
 * Retargetable presence lifecycle for interruptible panels, rails, collapses, and drawers.
 *
 * Unlike conditional unmounting inside `<AnimatePresence>`, this keeps the exact same DOM node
 * and Motion instance alive throughout an exit flight so toggling `open` back to `true` mid-exit
 * smoothly reverses from the live position & velocity without remounting or flashing.
 */
export function useInterruptiblePresence(
  open: boolean,
  { reduced = false, fallbackMs = 520 }: { reduced?: boolean; fallbackMs?: number } = {},
): InterruptiblePresence {
  const [mounted, setMounted] = useState(open);
  const openRef = useRef(open);
  const timerRef = useRef<number | null>(null);
  openRef.current = open;

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useLayoutEffect(() => {
    if (open) {
      clearTimer();
      setMounted(true);
    }
  }, [open, clearTimer]);

  useEffect(() => {
    if (open || !mounted) {
      clearTimer();
      return;
    }
    const waitMs = reduced ? Math.min(180, fallbackMs) : fallbackMs;
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      if (!openRef.current) setMounted(false);
    }, waitMs);
    return clearTimer;
  }, [open, mounted, reduced, fallbackMs, clearTimer]);

  const onExitSettled = useCallback(() => {
    if (openRef.current) return;
    clearTimer();
    setMounted(false);
  }, [clearTimer]);

  return { mounted: open || mounted, active: open, onExitSettled };
}
