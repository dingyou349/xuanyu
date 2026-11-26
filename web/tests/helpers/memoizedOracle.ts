/** Share a real calculation across assertion projections in ONE isolated file.
 * Inputs must come from JSON fixtures. Nothing persists between test runs.
 */
export function memoizeOracle<P, R>(calculate: (params: P) => R): (params: P) => Readonly<R> {
  const values = new Map<string, Readonly<R>>();
  return params => {
    const key = JSON.stringify(params);
    if (values.has(key)) return values.get(key)!;
    // Clone before freezing: engines can return references to their own lookup
    // tables. Tests must never freeze those tables or alter another calculation.
    const result = structuredClone(calculate(params));
    const seen = new WeakSet<object>();
    const freeze = (value: unknown) => {
      if (value === null || typeof value !== 'object' || seen.has(value)) return;
      seen.add(value);
      for (const child of Object.values(value)) freeze(child);
      Object.freeze(value);
    };
    freeze(result);
    values.set(key, result);
    return result;
  };
}
