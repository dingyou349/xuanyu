/** Safe runtime narrowing helpers for untyped JS engine and archived JSON records. */
export function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

export function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

export function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function asArray<T = unknown>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

export function lookupRecord<T>(map: unknown, key: string | undefined | null): T | undefined {
  if (!key) return undefined;
  const record = asRecord(map);
  if (!record || !(key in record)) return undefined;
  return record[key] as T;
}
