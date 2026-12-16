import type { RelocationTarget } from './RelocationTargetInput';

type Source = Record<string, unknown>;
const overrideKey = '__aiRelocationTarget';

/** Return a temporary view of the source without altering the saved chart. */
export function withRelocationSessionTarget<T extends object>(source: T, target: RelocationTarget | null): T {
  return { ...source, [overrideKey]: target };
}

export function relocationSessionOverride(source: Source): { active: boolean; target: RelocationTarget | null } {
  return Object.hasOwn(source, overrideKey)
    ? { active: true, target: (source[overrideKey] as RelocationTarget | null | undefined) ?? null }
    : { active: false, target: null };
}
