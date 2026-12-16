import { useEffect, useState } from "react";

/**
 * Returns a debounced copy of `value` that updates after `delayMs` of inactivity.
 * When `delayMs <= 0`, updates synchronously on the next effect commit.
 */
export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    if (delayMs <= 0) {
      setDebounced(value);
      return;
    }
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}
