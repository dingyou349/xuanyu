import { sourceSignature } from "./sourceIdentity";

export interface DirectionSnapshotScope {
  signature: string | null;
}

type DirectionScopeHandler = (signature: string | null, previous: string | null | undefined) => void;

let directionScope: DirectionSnapshotScope | null = null;
let pendingInvalidateSignature: { signature: string | null; previous: string | null | undefined } | null = null;
let registeredHandler: DirectionScopeHandler | null = null;

export function getDirectionSnapshotScope(): DirectionSnapshotScope | null {
  return directionScope;
}

export function resetDirectionSnapshotScope(): void {
  directionScope = null;
  pendingInvalidateSignature = null;
}

export function registerDirectionSnapshotHandler(handler: DirectionScopeHandler): void {
  registeredHandler = handler;
  if (pendingInvalidateSignature) {
    const pending = pendingInvalidateSignature;
    pendingInvalidateSignature = null;
    handler(pending.signature, pending.previous);
  }
}

/** Begin or publish a direction calculation. Null blocks all direction writes. */
export function setDirectionSnapshotSourceBridge(chart: unknown | null): void {
  const candidate = chart as { calculationId?: unknown } | null;
  const hasId = typeof candidate?.calculationId === "string" && candidate.calculationId.trim().length > 0;
  const signature = hasId ? sourceSignature(chart) : null;
  const previous = directionScope?.signature;
  directionScope = { signature };
  if (!signature || previous !== signature) {
    if (registeredHandler) {
      registeredHandler(signature, previous);
    } else {
      pendingInvalidateSignature = { signature, previous };
    }
  }
}

/** Leave direction and restore the ordinary snapshot semantics for other routes. */
export function clearDirectionSnapshotSourceBridge(): void {
  directionScope = null;
  pendingInvalidateSignature = null;
}
