import { useCallback, useEffect, useState } from "react";
import { DIRECTION_TECHNIQUES } from "./directionConstants";

export const DIRECTION_FAVORITES_STORAGE_KEY = "xuanyu.direction.favorites.v1";
const DIRECTION_FAVORITES_EVENT = "xuanyu:direction-favorites-changed";

export const DEFAULT_DIRECTION_FAVORITES: readonly string[] = [
  "givenyear",
  "solarreturn",
  "lunarreturn",
  "profection",
  "firdaria",
  "progressions",
  "primarydirect",
];

const VALID_TECHNIQUE_KEYS = new Set(DIRECTION_TECHNIQUES.map((item) => item.key));

export function readDirectionFavorites(): string[] {
  try {
    const raw = localStorage.getItem(DIRECTION_FAVORITES_STORAGE_KEY);
    if (!raw) return [...DEFAULT_DIRECTION_FAVORITES];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_DIRECTION_FAVORITES];
    const filtered = parsed.filter(
      (key): key is string => typeof key === "string" && VALID_TECHNIQUE_KEYS.has(key),
    );
    return filtered.length > 0 ? filtered : [...DEFAULT_DIRECTION_FAVORITES];
  } catch {
    return [...DEFAULT_DIRECTION_FAVORITES];
  }
}

export function writeDirectionFavorites(keys: readonly string[]): string[] {
  const unique = Array.from(new Set(keys.filter((key) => VALID_TECHNIQUE_KEYS.has(key))));
  try {
    localStorage.setItem(DIRECTION_FAVORITES_STORAGE_KEY, JSON.stringify(unique));
    window.dispatchEvent(new CustomEvent(DIRECTION_FAVORITES_EVENT, { detail: unique }));
  } catch {
    /* ignore storage quota failures */
  }
  return unique;
}

export function useDirectionFavorites() {
  const [favorites, setFavorites] = useState<string[]>(() => readDirectionFavorites());

  useEffect(() => {
    const sync = () => setFavorites(readDirectionFavorites());
    const onStorage = (event: StorageEvent) => {
      if (!event.key || event.key === DIRECTION_FAVORITES_STORAGE_KEY) sync();
    };
    window.addEventListener(DIRECTION_FAVORITES_EVENT, sync);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(DIRECTION_FAVORITES_EVENT, sync);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const toggleFavorite = useCallback((key: string) => {
    if (!VALID_TECHNIQUE_KEYS.has(key)) return;
    setFavorites((prev) => {
      const exists = prev.includes(key);
      const next = exists ? prev.filter((item) => item !== key) : [key, ...prev];
      return writeDirectionFavorites(next);
    });
  }, []);

  const isFavorite = useCallback((key: string) => favorites.includes(key), [favorites]);

  return { favorites, isFavorite, toggleFavorite };
}
