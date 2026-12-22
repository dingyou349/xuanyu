import { useEffect, useState } from "react";

const DRAFT_STORAGE_KEY = "xuanyu.composer.draft.v1";

function readStoredDraft(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(DRAFT_STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

export function clearStoredComposerDraft(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

/**
 * Automatically persists unsent composer drafts to localStorage so mobile/desktop users
 * never lose half-typed questions when switching spaces or reloading the page.
 */
export function useComposerDraft(initialOverride?: string) {
  const [question, setQuestion] = useState<string>(() => {
    if (initialOverride && initialOverride.trim()) return initialOverride;
    return readStoredDraft();
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const timer = window.setTimeout(() => {
      try {
        if (question.trim()) {
          window.localStorage.setItem(DRAFT_STORAGE_KEY, question);
        } else {
          window.localStorage.removeItem(DRAFT_STORAGE_KEY);
        }
      } catch {
        /* ignore storage quota failures */
      }
    }, 180);
    return () => window.clearTimeout(timer);
  }, [question]);

  return [question, setQuestion] as const;
}
