export const DIANJI_FAVORITES_KEY = "xuanyu.dianji.favorites.v1";
export const DIANJI_FAVORITES_EVENT = "xuanyu:dianji-favorites-changed";
const DIANJI_FAVORITES_MAX = 240;

function readFavoriteIds(): string[] {
  try {
    if (typeof window === "undefined" || !window.localStorage) return [];
    const raw = window.localStorage.getItem(DIANJI_FAVORITES_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of parsed) {
      if (typeof item !== "string") continue;
      const clean = item.trim().slice(0, 120);
      if (!clean || seen.has(clean)) continue;
      seen.add(clean);
      out.push(clean);
      if (out.length >= DIANJI_FAVORITES_MAX) break;
    }
    return out;
  } catch {
    return [];
  }
}

function writeFavoriteIds(ids: string[]): boolean {
  try {
    if (typeof window === "undefined" || !window.localStorage) return false;
    window.localStorage.setItem(DIANJI_FAVORITES_KEY, JSON.stringify(ids));
    return true;
  } catch {
    return false;
  }
}

export function listDianjiFavorites(): string[] {
  return readFavoriteIds();
}

export function isDianjiFavorite(bookId: string): boolean {
  if (!bookId) return false;
  return readFavoriteIds().includes(bookId);
}

export function toggleDianjiFavorite(bookId: string): string[] {
  const clean = `${bookId || ""}`.trim().slice(0, 120);
  if (!clean) return readFavoriteIds();
  const prev = readFavoriteIds();
  const exists = prev.includes(clean);
  const next = exists
    ? prev.filter((id) => id !== clean)
    : [clean, ...prev].slice(0, DIANJI_FAVORITES_MAX);
  writeFavoriteIds(next);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(DIANJI_FAVORITES_EVENT, { detail: next }));
  }
  return next;
}

export function subscribeDianjiFavorites(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onLocal = () => listener();
  const onStorage = (e: StorageEvent) => {
    if (!e.key || e.key === DIANJI_FAVORITES_KEY) listener();
  };
  window.addEventListener(DIANJI_FAVORITES_EVENT, onLocal);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(DIANJI_FAVORITES_EVENT, onLocal);
    window.removeEventListener("storage", onStorage);
  };
}
