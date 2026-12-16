import { useCallback, useState, type Dispatch, type SetStateAction } from "react";

export interface UseLocalStorageStateOptions<T> {
  /** Custom parser for raw localStorage strings (defaults to `JSON.parse`). */
  parse?: (raw: string) => T;
  /** Custom serializer for persisted values (defaults to `JSON.stringify`). */
  serialize?: (value: T) => string;
}

function resolveInitial<T>(initialValue: T | (() => T)): T {
  return typeof initialValue === "function" ? (initialValue as () => T)() : initialValue;
}

/**
 * Persists React state in `window.localStorage` with safe fallback when storage
 * is unavailable, full, or contains malformed data.
 */
export function useLocalStorageState<T>(
  key: string,
  initialValue: T | (() => T),
  options?: UseLocalStorageStateOptions<T>,
): [T, Dispatch<SetStateAction<T>>] {
  const parse = options?.parse;
  const serialize = options?.serialize;

  const [state, setState] = useState<T>(() => {
    const fallback = resolveInitial(initialValue);
    if (typeof window === "undefined") return fallback;
    try {
      const raw = window.localStorage.getItem(key);
      if (raw === null) return fallback;
      return parse ? parse(raw) : (JSON.parse(raw) as T);
    } catch {
      return fallback;
    }
  });

  const setPersistedState = useCallback<Dispatch<SetStateAction<T>>>(
    (updater) => {
      setState((prev) => {
        const next = typeof updater === "function" ? (updater as (current: T) => T)(prev) : updater;
        if (typeof window !== "undefined") {
          try {
            window.localStorage.setItem(key, serialize ? serialize(next) : JSON.stringify(next));
          } catch {
            // Ignore private-mode or quota storage errors
          }
        }
        return next;
      });
    },
    [key, serialize],
  );

  return [state, setPersistedState];
}
