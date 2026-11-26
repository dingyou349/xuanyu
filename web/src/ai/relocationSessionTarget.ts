import type { RelocationTarget } from './RelocationTargetInput';

type Source = Record<string, any>;
const overrideKey = '__aiRelocationTarget';

/** Return a temporary view of the source without altering the saved chart. */
export function withRelocationSessionTarget<T extends object>(source: T, target: RelocationTarget | null): T {
  return { ...source, [overrideKey]: target };
}

export function relocationSessionOverride(source: Source): { active: boolean; target: RelocationTarget | null } {
  return Object.hasOwn(source, overrideKey)
    ? { active: true, target: source[overrideKey] ?? null }
    : { active: false, target: null };
}

/** Mirror the source and scoped precedence used by the automatic calculation. */
export function savedRelocationTarget(source: Source | null | undefined): RelocationTarget | null {
  if (!source) return null;
  const scoped = source.settings?.relocation ?? {};
  const base = { ...source.params?.options, ...source.params, ...source.settings, ...source.settings?.astrology };
  const saved = { ...source.result?.params?.options, ...source.result?.params };
  const get = (key: string) => Object.hasOwn(scoped, key) ? scoped[key]
    : Object.hasOwn(base, key) ? base[key] : saved[key];
  const relocLat = get('relocLat'), relocLon = get('relocLon');
  return relocLat == null || relocLon == null ? null : { relocLat, relocLon };
}
