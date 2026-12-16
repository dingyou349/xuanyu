export const QUICK_ASK_EVENT = "xuanyu:quick-ask";
const AI_OPEN_CUSTOM_CONFIG_EVENT = "xuanyu:ai-open-custom-config";

export interface QuickAskRequestOptions {
  prompt?: string;
  origin?: "tabbar" | "workbench";
}

let pendingDraft: string | null = null;
let pendingOpenCustomConfig = false;

/**
 * Trigger the shell-owned QuickAskSheet from any workbench or page without
 * coupling feature modules to App.tsx or importing AIPanel eagerly.
 */
export function requestQuickAsk(options?: QuickAskRequestOptions): void {
  if (typeof options?.prompt === "string" && options.prompt.trim()) {
    pendingDraft = options.prompt.trim();
  } else if (options?.prompt === "") {
    pendingDraft = null;
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent<QuickAskRequestOptions>(QUICK_ASK_EVENT, {
      detail: options ?? {},
    }));
  }
}

/** Consume and clear any prefilled quick-ask prompt queued before opening. */
export function consumePendingQuickAskDraft(): string | null {
  const next = pendingDraft;
  pendingDraft = null;
  return next;
}

/** Request opening the custom model configuration modal once AIPanel is active. */
export function requestOpenAiCustomConfig(): void {
  pendingOpenCustomConfig = true;
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(AI_OPEN_CUSTOM_CONFIG_EVENT));
  }
}
