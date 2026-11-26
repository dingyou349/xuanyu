export function validScheduledSourceKey(key: unknown): key is string {
  return typeof key === 'string' && /^(local|cloud):[^\x00-\x1f:]{1,200}$/.test(key);
}

export function validScheduledSourceSelection(sourceKey: unknown, keys: unknown): boolean {
  if (sourceKey === undefined || sourceKey === '') return keys === undefined || (Array.isArray(keys) && keys.length === 0);
  return validScheduledSourceKey(sourceKey) && (keys === undefined || (Array.isArray(keys) && keys.length <= 6
    && keys.every(key => typeof key === 'string' && key.length > 0 && key.length <= 80)
    && new Set(keys).size === keys.length));
}
