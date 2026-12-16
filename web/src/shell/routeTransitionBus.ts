/**
 * Lightweight ref-counted pending-chunk registry shared between `WorkspaceChunk`
 * and `RouteTransitionVeil`. Allows the primary-section transition veil to hold
 * seamlessly until any newly mounted lazy route chunk resolves, while remaining
 * completely decoupled from React tree structure.
 */
type PendingListener = (pendingCount: number) => void;

let pendingChunkCount = 0;
const listeners = new Set<PendingListener>();

function emit(): void {
  for (const listener of listeners) {
    listener(pendingChunkCount);
  }
}

export function getPendingRouteChunkCount(): number {
  return pendingChunkCount;
}

export function registerPendingRouteChunk(): () => void {
  pendingChunkCount += 1;
  emit();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    pendingChunkCount = Math.max(0, pendingChunkCount - 1);
    emit();
  };
}

export function subscribePendingRouteChunks(listener: PendingListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Test-only reset helper. */
export function resetPendingRouteChunksForTest(): void {
  pendingChunkCount = 0;
  emit();
}
