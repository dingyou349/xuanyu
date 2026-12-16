const FAVORITE_MODELS_STORAGE_KEY = 'xuanyu.ai.favorite_models.v1';
const MAX_FAVORITE_MODELS = 24;

export function favoriteModelKeyForServer(modelId?: string): string {
  return modelId ? `server:${modelId}` : 'server';
}

export function favoriteModelKeyForCustom(providerId: string, modelId: string): string {
  return `custom:${JSON.stringify([providerId, modelId])}`;
}

export function loadFavoriteModelKeys(): string[] {
  try {
    const raw = localStorage.getItem(FAVORITE_MODELS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0))]
      .slice(0, MAX_FAVORITE_MODELS);
  } catch {
    return [];
  }
}

function saveFavoriteModelKeys(keys: readonly string[]): void {
  try {
    const unique = [...new Set(keys.filter(key => typeof key === 'string' && key.trim().length > 0))]
      .slice(0, MAX_FAVORITE_MODELS);
    localStorage.setItem(FAVORITE_MODELS_STORAGE_KEY, JSON.stringify(unique));
  } catch {
    /* Non-critical UX preference; keep in-memory state if storage is full/disabled. */
  }
}

export function toggleFavoriteModelKey(current: readonly string[], key: string): string[] {
  const exists = current.includes(key);
  const next = exists
    ? current.filter(item => item !== key)
    : [key, ...current].slice(0, MAX_FAVORITE_MODELS);
  saveFavoriteModelKeys(next);
  return next;
}
