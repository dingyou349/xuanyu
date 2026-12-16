/**
 * Yield control back to the browser's main thread to keep Interaction to Next Paint (INP)
 * responsive during heavy iterative work (e.g. calendar/election/bazi scans).
 *
 * Uses `scheduler.yield()` when available (Chromium 129+, Firefox 142+) to keep
 * continuation priority ahead of unrelated macrotasks, and falls back to
 * `setTimeout(..., 0)` in other environments.
 */
export async function yieldToMain(): Promise<void> {
  const sched = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
  if (sched && typeof sched.yield === "function") {
    await sched.yield();
    return;
  }
  await new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });
}

/**
 * Returns true when `budgetMs` (default 40ms, safely under the 50ms Long Task threshold)
 * has elapsed since `lastYieldAt`.
 */
export function shouldYieldToMain(lastYieldAt: number, budgetMs = 40): boolean {
  const now = typeof performance !== "undefined" ? performance.now() : Date.now();
  return now - lastYieldAt >= budgetMs;
}
