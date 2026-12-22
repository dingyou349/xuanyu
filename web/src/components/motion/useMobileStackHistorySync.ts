import { useEffect, useRef } from "react";

let stackHistorySeq = 0;

/**
 * Keeps an in-module mobile detail layer synchronized with the browser History API
 * (`pushState` / `popstate`) and Escape key without changing the URL or conflicting with router state.
 */
export function useMobileStackHistorySync({
  open,
  enabled,
  onClose,
}: {
  open: boolean;
  enabled: boolean;
  onClose?: () => void;
}): void {
  const onCloseRef = useRef(onClose);
  const pushedStackIdRef = useRef<string | null>(null);
  const suppressNextPopRef = useRef(false);
  const suppressTimerRef = useRef<number | null>(null);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    return () => {
      if (suppressTimerRef.current !== null) {
        window.clearTimeout(suppressTimerRef.current);
        suppressTimerRef.current = null;
      }
    };
  }, []);

  const hasCloseHandler = Boolean(onClose);

  useEffect(() => {
    if (!enabled || !hasCloseHandler || typeof window === "undefined" || typeof window.history === "undefined") {
      return;
    }

    if (open) {
      if (!pushedStackIdRef.current) {
        const stackId = `xy-stack-${++stackHistorySeq}`;
        pushedStackIdRef.current = stackId;
        try {
          const prev = window.history.state && typeof window.history.state === "object" ? window.history.state : {};
          window.history.pushState({ ...prev, xyMobileStackId: stackId }, "", window.location.href);
        } catch {
          pushedStackIdRef.current = null;
        }
      }

      const handlePopState = () => {
        if (suppressNextPopRef.current) {
          suppressNextPopRef.current = false;
          if (suppressTimerRef.current !== null) {
            window.clearTimeout(suppressTimerRef.current);
            suppressTimerRef.current = null;
          }
          return;
        }
        const activeId = pushedStackIdRef.current;
        if (!activeId) return;
        const currentId = (window.history.state as { xyMobileStackId?: string } | null)?.xyMobileStackId;
        if (currentId !== activeId) {
          pushedStackIdRef.current = null;
          onCloseRef.current?.();
        }
      };

      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          onCloseRef.current?.();
        }
      };

      window.addEventListener("popstate", handlePopState);
      window.addEventListener("keydown", handleKeyDown);
      return () => {
        window.removeEventListener("popstate", handlePopState);
        window.removeEventListener("keydown", handleKeyDown);
      };
    }

    const pendingId = pushedStackIdRef.current;
    if (pendingId) {
      pushedStackIdRef.current = null;
      const currentId = (window.history.state as { xyMobileStackId?: string } | null)?.xyMobileStackId;
      if (currentId === pendingId) {
        suppressNextPopRef.current = true;
        if (suppressTimerRef.current !== null) window.clearTimeout(suppressTimerRef.current);
        suppressTimerRef.current = window.setTimeout(() => {
          suppressNextPopRef.current = false;
          suppressTimerRef.current = null;
        }, 160);
        try {
          window.history.back();
        } catch {
          suppressNextPopRef.current = false;
        }
      }
    }
  }, [open, enabled, hasCloseHandler]);
}
