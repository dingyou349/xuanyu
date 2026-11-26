/** Older WebViews support cancellation without AbortSignal.throwIfAborted. */
export function throwIfAborted(signal?: AbortSignal): void {
  if (!signal?.aborted) return;
  if ("reason" in signal) throw signal.reason;
  throw new DOMException("操作已取消", "AbortError");
}
