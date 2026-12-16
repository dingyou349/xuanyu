import type { ChatMessage, ChatMessageVariant } from "../aiModelService";

/**
 * Snapshot the visible top-level fields of an assistant ChatMessage as a ChatMessageVariant.
 */
function snapshotMessageVariant(message: ChatMessage): ChatMessageVariant {
  return {
    id: message.id,
    content: message.content,
    ...(message.reasoning ? { reasoning: message.reasoning } : {}),
    createdAt: message.createdAt,
    ...(message.modelInfo ? { modelInfo: message.modelInfo } : {}),
    ...(message.agentSteps ? { agentSteps: message.agentSteps } : {}),
    ...(message.partial ? { partial: true } : {}),
    ...(message.interruption ? { interruption: message.interruption } : {}),
    ...(message.errorDetail ? { errorDetail: message.errorDetail } : {}),
  };
}

/**
 * Appends a regenerated reply as a new variant on `existing`, preserving prior attempts for `< 1/2 >` switching.
 * When `existing` was an empty failed stub (`!existing.content.trim() && existing.partial`) and the new reply succeeded,
 * cleanly replaces the empty error stub instead of polluting version history with an empty failed turn.
 */
export function appendMessageVariant(
  existing: ChatMessage,
  incoming: ChatMessageVariant,
): ChatMessage {
  const isReplaceableEmptyFailure =
    Boolean(existing.partial) &&
    !existing.content.trim() &&
    !incoming.partial &&
    Boolean(incoming.content.trim()) &&
    (!existing.variants || existing.variants.length <= 1);

  if (isReplaceableEmptyFailure) {
    return {
      ...existing,
      content: incoming.content,
      reasoning: incoming.reasoning,
      createdAt: incoming.createdAt,
      modelInfo: incoming.modelInfo,
      agentSteps: incoming.agentSteps,
      partial: undefined,
      interruption: undefined,
      errorDetail: undefined,
      variants: undefined,
      activeVariantIndex: undefined,
    };
  }

  const baseVariants =
    existing.variants && existing.variants.length > 0
      ? [...existing.variants]
      : [snapshotMessageVariant(existing)];
  const nextVariants = [...baseVariants, incoming];
  const nextIndex = nextVariants.length - 1;

  return applyVariantSelection(
    {
      ...existing,
      variants: nextVariants,
    },
    nextIndex,
  );
}

/**
 * Switches the active variant index and mirrors that variant into top-level ChatMessage fields
 * so history context, export, poster, review, and cloud sync stay 100% consistent.
 */
export function applyVariantSelection(
  message: ChatMessage,
  targetIndex: number,
): ChatMessage {
  const variants = message.variants;
  if (!variants || variants.length === 0) return message;
  const clamped = Math.max(0, Math.min(variants.length - 1, targetIndex));
  const picked = variants[clamped]!;
  return {
    ...message,
    content: picked.content,
    reasoning: picked.reasoning,
    createdAt: picked.createdAt,
    modelInfo: picked.modelInfo,
    agentSteps: picked.agentSteps,
    partial: picked.partial,
    interruption: picked.interruption,
    errorDetail: picked.errorDetail,
    variants,
    activeVariantIndex: clamped,
  };
}

/**
 * Formats millisecond durations concisely for Horological telemetry (`0.8s`, `5.4s`, `1m 12s`).
 */
export function formatElapsedDuration(durationMs?: number): string | null {
  if (typeof durationMs !== "number" || !Number.isFinite(durationMs) || durationMs < 0) {
    return null;
  }
  const seconds = durationMs / 1000;
  if (seconds < 60) {
    return `${seconds.toFixed(1)}s`;
  }
  const mins = Math.floor(seconds / 60);
  const rem = Math.round(seconds % 60);
  return `${mins}m ${String(rem).padStart(2, "0")}s`;
}
