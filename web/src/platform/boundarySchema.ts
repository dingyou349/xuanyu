/**
 * Lightweight zero-dependency I/O boundary parsers & normalizers.
 *
 * All untrusted external payloads (localStorage, IndexedDB read caches,
 * Web Worker messages, HTTP JSON) should pass through typed boundary decoders
 * here rather than duplicating ad-hoc `Array.isArray` / `typeof` guards in UI views.
 */

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function parseJsonObject(raw: string | null | undefined): Record<string, unknown> | null {
  if (!raw || typeof raw !== "string") return null;
  try {
    return asRecord(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function pickEnum<const T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T,
): T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

/**
 * Normalizes a DianJi chapter `base` payload to `string[]`, matching Rust core
 * `base_texts()` across all three representations:
 * - already normalized `string[]`
 * - Kanripo `{ pages: Array<{ lines?: string[] }> }`
 * - Wikisource `{ paras: string[] }`
 */
export function normalizeDianjiBaseLines(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((item) => (typeof item === "string" ? item : ""));
  }
  const obj = asRecord(raw);
  if (!obj) return [];
  if (Array.isArray(obj.pages)) {
    return obj.pages.map((page) => {
      const pageObj = asRecord(page);
      if (!pageObj || !Array.isArray(pageObj.lines)) return "";
      return pageObj.lines
        .filter((line): line is string => typeof line === "string" && !line.startsWith("* "))
        .map((line) => line.replace(/^[\u3000 ]+|[\u3000 ]+$/g, ""))
        .join("");
    });
  }
  if (Array.isArray(obj.paras)) {
    return obj.paras.map((item) => (typeof item === "string" ? item : ""));
  }
  return [];
}

/** Normalizes a DianJi chapter `reading` payload to `string[]`. */
export function normalizeDianjiReadingLines(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((item) => (typeof item === "string" ? item : ""));
  }
  const obj = asRecord(raw);
  if (obj && Array.isArray(obj.paras)) {
    return obj.paras.map((item) => (typeof item === "string" ? item : ""));
  }
  return [];
}

/**
 * Normalizes a DianJi chapter response object at the client I/O boundary so
 * both live responses and legacy IndexedDB cache entries guarantee array fields.
 */
export function normalizeDianjiChapterPayload<T extends object>(payload: T): T {
  const obj = asRecord(payload);
  if (!obj) return payload;
  const next: Record<string, unknown> = { ...obj };
  if ("reading" in obj) {
    next.reading = normalizeDianjiReadingLines(obj.reading);
  }
  if ("base" in obj) {
    next.base = normalizeDianjiBaseLines(obj.base);
  }
  if ("blocks" in obj && !Array.isArray(obj.blocks)) {
    next.blocks = undefined;
  }
  return next as T;
}
