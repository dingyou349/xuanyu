import { useEffect, useRef } from "react";

export interface UseEscapeKeyOptions {
  /** Call `event.preventDefault()` before invoking `onEscape`. */
  preventDefault?: boolean;
  /** Ignore events that were already default-prevented by a child control. */
  ignoreDefaultPrevented?: boolean;
  /** Event target to bind the listener to (defaults to `window`). */
  target?: "window" | "document";
}

/**
 * Registers a single Escape-key listener while `enabled` is true.
 * Keeps the latest callback in a ref so callers do not need to memoize `onEscape`.
 */
export function useEscapeKey(
  enabled: boolean,
  onEscape: (event: KeyboardEvent) => void,
  options: UseEscapeKeyOptions = {},
): void {
  const { preventDefault = false, ignoreDefaultPrevented = false, target = "window" } = options;
  const callbackRef = useRef(onEscape);
  callbackRef.current = onEscape;

  useEffect(() => {
    if (!enabled) return;
    const host: EventTarget | undefined =
      target === "document"
        ? typeof document !== "undefined"
          ? document
          : undefined
        : typeof window !== "undefined"
          ? window
          : undefined;
    if (!host) return;

    const handleKeyDown = (event: Event) => {
      const keyboardEvent = event as KeyboardEvent;
      if (keyboardEvent.key !== "Escape") return;
      if (ignoreDefaultPrevented && keyboardEvent.defaultPrevented) return;
      if (preventDefault) keyboardEvent.preventDefault();
      callbackRef.current(keyboardEvent);
    };

    host.addEventListener("keydown", handleKeyDown);
    return () => host.removeEventListener("keydown", handleKeyDown);
  }, [enabled, ignoreDefaultPrevented, preventDefault, target]);
}
