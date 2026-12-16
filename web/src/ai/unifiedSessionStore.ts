/**
 * Unified cross-surface AI session & draft bridge shared by Home embedded oracle,
 * Chart side/quick ask sheet, and full-screen `#ai` page so expanding or switching
 * surfaces never drops the user's draft or active conversation reference.
 */
export interface UnifiedAiState {
  draft: string;
  activeChatId: string | null;
  updatedAt: number;
}

const STORAGE_KEY = "xuanyu.ai.unified.state.v1";
const listeners = new Set<(state: UnifiedAiState) => void>();

let currentState: UnifiedAiState = (() => {
  if (typeof sessionStorage === "undefined") return { draft: "", activeChatId: null, updatedAt: 0 };
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UnifiedAiState>;
      return {
        draft: typeof parsed.draft === "string" ? parsed.draft : "",
        activeChatId: typeof parsed.activeChatId === "string" ? parsed.activeChatId : null,
        updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : 0,
      };
    }
  } catch {
    /* ignore storage errors */
  }
  return { draft: "", activeChatId: null, updatedAt: 0 };
})();

export function readUnifiedAiState(): UnifiedAiState {
  return currentState;
}

export function patchUnifiedAiState(patch: Partial<Pick<UnifiedAiState, "draft" | "activeChatId">>): UnifiedAiState {
  const next: UnifiedAiState = {
    draft: patch.draft !== undefined ? patch.draft : currentState.draft,
    activeChatId: patch.activeChatId !== undefined ? patch.activeChatId : currentState.activeChatId,
    updatedAt: Date.now(),
  };
  if (next.draft === currentState.draft && next.activeChatId === currentState.activeChatId) return currentState;
  currentState = next;
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  for (const listener of listeners) listener(next);
  return next;
}
