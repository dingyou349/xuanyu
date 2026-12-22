/**
 * Dedicated serial search Worker controller (for long-running election/rectify scans).
 * Keeps scan workloads isolated from interactive chart Workers and retires on idle.
 */
import type { BrowserCalculationRequest } from "./browserCalculation";

const SEARCH_WORKER_IDLE_MS = 10_000;

export interface SearchPendingEntry {
  request: BrowserCalculationRequest;
  onUnavailable: () => void;
}

export interface SearchWorkerControllerOptions<TEntry extends SearchPendingEntry> {
  createWorker: () => Worker;
  getCompiledModule: (sha256: string) => WebAssembly.Module | undefined;
  onWorkerMessage: (worker: Worker, data: unknown, activeId: number | undefined) => void;
  getPending: (id: number) => TEntry | undefined;
  nextPending: () => TEntry | undefined;
}

export function createSearchWorkerController<TEntry extends SearchPendingEntry>(
  options: SearchWorkerControllerOptions<TEntry>,
) {
  let worker: Worker | undefined;
  let activeId: number | undefined;
  let idleTimer: ReturnType<typeof setTimeout> | undefined;

  const clearIdleTimer = () => {
    if (idleTimer !== undefined) clearTimeout(idleTimer);
    idleTimer = undefined;
  };

  const stop = () => {
    clearIdleTimer();
    worker?.terminate();
    worker = undefined;
  };

  const getWorker = (): Worker => {
    if (worker) return worker;
    const instance = options.createWorker();
    instance.onmessage = (event: MessageEvent) => {
      if (worker !== instance) return;
      options.onWorkerMessage(instance, event.data, activeId);
    };
    const failed = (event: Event) => {
      event.preventDefault();
      if (worker !== instance) return;
      stop();
      if (activeId !== undefined) options.getPending(activeId)?.onUnavailable();
    };
    instance.onerror = failed;
    instance.onmessageerror = failed;
    worker = instance;
    return instance;
  };

  const runNext = () => {
    if (activeId !== undefined) return;
    const next = options.nextPending();
    if (!next) {
      if (worker && idleTimer === undefined) {
        idleTimer = setTimeout(stop, SEARCH_WORKER_IDLE_MS);
      }
      return;
    }
    clearIdleTimer();
    activeId = next.request.id;
    try {
      const module = options.getCompiledModule(next.request.assets.wasm.sha256);
      const payload = module && !next.request.compiledWasm
        ? { ...next.request, compiledWasm: module }
        : next.request;
      getWorker().postMessage(payload);
    } catch {
      stop();
      next.onUnavailable();
    }
  };

  return {
    getActiveId: () => activeId,
    clearActiveIf: (id: number) => {
      if (activeId === id) activeId = undefined;
    },
    abortIfActive: (id: number) => {
      if (activeId === id) stop();
    },
    runNext,
  };
}
