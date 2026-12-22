// UTF-16 surrogate-pair safe text slicing so rare CJK Extension B-I characters
// never get split into lone surrogates during paged resource reads or tool truncation.

export const DEFAULT_SLICE_LIMIT = 24_000;

export function codePointCut(text: string, index: number): number {
  if (index > 0 && index < text.length) {
    const lo = text.charCodeAt(index);
    const hi = text.charCodeAt(index - 1);
    if (lo >= 0xdc00 && lo <= 0xdfff && hi >= 0xd800 && hi <= 0xdbff) {
      return index - 1;
    }
  }
  return index;
}

export function truncateCodePointSafe(
  text: string,
  limit = DEFAULT_SLICE_LIMIT,
): { text: string; truncated: boolean } {
  const value = String(text ?? "");
  const max = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : DEFAULT_SLICE_LIMIT;
  if (value.length <= max) return { text: value, truncated: false };
  const cut = codePointCut(value, max);
  return {
    text: `${value.slice(0, cut)}\n[truncated: ${value.length - cut} chars beyond offset ${cut}]`,
    truncated: true,
  };
}

export function sliceResourceTextSafe(
  text: string,
  offset = 0,
  limit = DEFAULT_SLICE_LIMIT,
  uri = "",
): { text: string; truncated: boolean; totalChars: number; offset: number; nextOffset: number | null } {
  const value = String(text ?? "");
  const max = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : DEFAULT_SLICE_LIMIT;
  const rawOffset = Number.isFinite(offset) ? Math.floor(offset) : 0;
  const off = codePointCut(value, Math.max(0, Math.min(value.length, rawOffset)));
  let end = codePointCut(value, Math.min(value.length, off + max));
  if (end <= off && off < value.length) {
    end = Math.min(value.length, off + 2);
  }
  const piece = value.slice(off, end);
  const next = off + piece.length < value.length ? off + piece.length : null;
  const suffix = uri ? `${uri}?offset=${next}` : `offset=${next}`;
  return {
    text: next === null ? piece : `${piece}\n[truncated: 全文 ${value.length} 字，本段 ${off}–${off + piece.length}；接着读：${suffix}]`,
    truncated: next !== null,
    totalChars: value.length,
    offset: off,
    nextOffset: next,
  };
}
