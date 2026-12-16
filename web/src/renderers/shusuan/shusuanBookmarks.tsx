import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export interface ShuSuanBookmarkItem {
  id: string;
  schoolLabel: string;
  title: string;
  code?: string;
  verse: string;
  comment?: string;
  savedAt: number;
}

export interface ShuSuanBookmarkInput {
  schoolLabel: string;
  title: string;
  code?: string | number | null;
  verse: string;
  comment?: string;
}

interface ShuSuanBookmarksContextValue {
  items: ShuSuanBookmarkItem[];
  isBookmarked: (id: string) => boolean;
  toggleBookmark: (input: ShuSuanBookmarkInput) => boolean;
  removeBookmark: (id: string) => void;
  clearBookmarks: () => void;
}

const STORAGE_KEY = "xuanyu.shusuan.bookmarks.v1";
const MAX_SCOPES = 24;

export function makeShuSuanBookmarkId(input: Pick<ShuSuanBookmarkInput, "schoolLabel" | "title" | "code" | "verse">): string {
  const codePart = input.code !== null && input.code !== undefined ? String(input.code).trim() : "";
  const verseHead = input.verse.trim().slice(0, 24);
  return `${input.schoolLabel}::${input.title}::${codePart}::${verseHead}`;
}

export function formatShuSuanBookmarksText(items: readonly ShuSuanBookmarkItem[]): string {
  return items
    .map((item, idx) => {
      const code = item.code ? `【${item.code}】` : "";
      const comment = item.comment ? `\n   注：${item.comment}` : "";
      return `${idx + 1}. ${item.schoolLabel} · ${item.title}${code}\n   ${item.verse}${comment}`;
    })
    .join("\n\n");
}

function readAllScopes(): Record<string, ShuSuanBookmarkItem[]> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, ShuSuanBookmarkItem[]>) : {};
  } catch {
    return {};
  }
}

function writeScopeItems(scopeKey: string, items: ShuSuanBookmarkItem[]): void {
  if (typeof window === "undefined") return;
  try {
    const all = readAllScopes();
    if (items.length === 0) {
      delete all[scopeKey];
    } else {
      all[scopeKey] = items;
      const keys = Object.keys(all);
      if (keys.length > MAX_SCOPES) {
        for (const staleKey of keys.slice(0, keys.length - MAX_SCOPES)) {
          delete all[staleKey];
        }
      }
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage quota or restricted environments.
  }
}

const ShuSuanBookmarksContext = createContext<ShuSuanBookmarksContextValue | null>(null);

export function ShuSuanBookmarksProvider({
  scopeKey,
  children,
}: {
  scopeKey: string;
  children: ReactNode;
}) {
  const [items, setItems] = useState<ShuSuanBookmarkItem[]>(() => readAllScopes()[scopeKey] ?? []);

  useEffect(() => {
    setItems(readAllScopes()[scopeKey] ?? []);
  }, [scopeKey]);

  const idSet = useMemo(() => new Set(items.map((item) => item.id)), [items]);

  const isBookmarked = useCallback((id: string) => idSet.has(id), [idSet]);

  const toggleBookmark = useCallback(
    (input: ShuSuanBookmarkInput) => {
      const id = makeShuSuanBookmarkId(input);
      let added = false;
      setItems((prev) => {
        const exists = prev.some((item) => item.id === id);
        const next = exists
          ? prev.filter((item) => item.id !== id)
          : [
              {
                id,
                schoolLabel: input.schoolLabel,
                title: input.title,
                code: input.code !== null && input.code !== undefined ? String(input.code).trim() : undefined,
                verse: input.verse.trim(),
                comment: input.comment?.trim() || undefined,
                savedAt: Date.now(),
              },
              ...prev,
            ];
        added = !exists;
        writeScopeItems(scopeKey, next);
        return next;
      });
      return added;
    },
    [scopeKey],
  );

  const removeBookmark = useCallback(
    (id: string) => {
      setItems((prev) => {
        const next = prev.filter((item) => item.id !== id);
        writeScopeItems(scopeKey, next);
        return next;
      });
    },
    [scopeKey],
  );

  const clearBookmarks = useCallback(() => {
    setItems([]);
    writeScopeItems(scopeKey, []);
  }, [scopeKey]);

  const value = useMemo<ShuSuanBookmarksContextValue>(
    () => ({ items, isBookmarked, toggleBookmark, removeBookmark, clearBookmarks }),
    [items, isBookmarked, toggleBookmark, removeBookmark, clearBookmarks],
  );

  return <ShuSuanBookmarksContext.Provider value={value}>{children}</ShuSuanBookmarksContext.Provider>;
}

const FALLBACK_CONTEXT: ShuSuanBookmarksContextValue = {
  items: [],
  isBookmarked: () => false,
  toggleBookmark: () => false,
  removeBookmark: () => {},
  clearBookmarks: () => {},
};

export function useShuSuanBookmarks(): ShuSuanBookmarksContextValue {
  return useContext(ShuSuanBookmarksContext) ?? FALLBACK_CONTEXT;
}

export async function copyPlainText(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback.
  }
  if (typeof document === "undefined") return false;
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "true");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}
