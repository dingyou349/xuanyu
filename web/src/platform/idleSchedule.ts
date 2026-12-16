/**
 * 轻量浏览器空闲调度工具：用于延后首屏非关键后台任务（如 SW 注册、装扮目录同步、
 * 路由静默预热），避免与首帧渲染和关键资源争抢主线程与网络带宽。
 */
export function scheduleIdleTask(
  task: () => void,
  delayMs: number,
  idleTimeoutMs = 2500,
): () => void {
  let cancelled = false;
  let idleId: number | null = null;
  const run = () => {
    if (!cancelled) task();
  };
  const timer = window.setTimeout(() => {
    if (cancelled) return;
    if (typeof window.requestIdleCallback === "function") {
      idleId = window.requestIdleCallback(run, { timeout: idleTimeoutMs });
    } else {
      run();
    }
  }, delayMs);
  return () => {
    cancelled = true;
    window.clearTimeout(timer);
    if (idleId !== null && typeof window.cancelIdleCallback === "function") {
      window.cancelIdleCallback(idleId);
    }
  };
}

export function scheduleAfterLoadIdle(task: () => void, delayMs: number, idleTimeoutMs = 4000): () => void {
  let cancelIdle: (() => void) | null = null;
  const start = () => {
    cancelIdle = scheduleIdleTask(task, delayMs, idleTimeoutMs);
  };
  if (document.readyState === "complete") {
    start();
    return () => cancelIdle?.();
  }
  window.addEventListener("load", start, { once: true });
  return () => {
    window.removeEventListener("load", start);
    cancelIdle?.();
  };
}
