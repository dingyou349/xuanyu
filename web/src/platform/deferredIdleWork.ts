/**
 * Defers non-visual post-paint work (AI snapshot serialization, localStorage
 * writes, secondary dictionary hydration) until after the first paint in real
 * browsers. Falls back to synchronous execution when `requestIdleCallback` is
 * absent (such as JSDOM unit tests) so deterministic tests remain unaffected.
 */
export function scheduleDeferredSideEffect(task: () => void, timeoutMs = 450): () => void {
  if (typeof window !== "undefined" && typeof window.requestIdleCallback === "function") {
    let cancelled = false;
    const id = window.requestIdleCallback(
      () => {
        if (!cancelled) task();
      },
      { timeout: timeoutMs },
    );
    return () => {
      cancelled = true;
      window.cancelIdleCallback?.(id);
    };
  }
  task();
  return () => {};
}
