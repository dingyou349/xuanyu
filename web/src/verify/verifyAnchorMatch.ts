import type { VerifyClaimBridgePayload, VerifySourceAnchor } from "./verifyNav";

export const CLAIM_ANCHOR_DRIFT_MAX = 3;

export interface ClaimSourceQuery {
  book?: string;
  sourceBookId?: string;
  mine?: boolean;
  chapter?: number;
  sourceChapter?: number;
  anchor?: VerifySourceAnchor | null;
}

export interface AnchorMatchCandidate {
  source?: VerifyClaimBridgePayload | ClaimSourceQuery | null;
  quote?: string;
}

function ctxScore(text: string, at: number, len: number, prefix: string, suffix: string): number {
  let score = 0;
  for (let k = 1; k <= prefix.length && at - k >= 0 && text[at - k] === prefix[prefix.length - k]; k += 1) score += 1;
  for (let k = 0; k < suffix.length && at + len + k < text.length && text[at + len + k] === suffix[k]; k += 1) score += 1;
  return score;
}

export function resolveClaimAnchor(
  anchor: VerifySourceAnchor | null | undefined,
  texts: readonly string[] | undefined,
): { para: number; start: number; end: number; status: "exact" | "moved" } | null {
  if (!anchor?.exact || !Array.isArray(texts) || !texts.length) return null;
  const t0 = texts[anchor.para];
  if (typeof t0 === "string" && t0.slice(anchor.start, anchor.end) === anchor.exact) {
    return { para: anchor.para, start: anchor.start, end: anchor.end, status: "exact" };
  }
  const order: number[] = [anchor.para];
  for (let d = 1; d < texts.length; d += 1) {
    if (anchor.para - d >= 0) order.push(anchor.para - d);
    if (anchor.para + d < texts.length) order.push(anchor.para + d);
  }
  let best: { para: number; start: number; end: number; sc: number; ctx: number } | null = null;
  for (const p of order) {
    const t = texts[p];
    if (typeof t !== "string") continue;
    let at = t.indexOf(anchor.exact);
    while (at >= 0) {
      const ctx = ctxScore(t, at, anchor.exact.length, anchor.prefix || "", anchor.suffix || "");
      const sc =
        ctx * 100 - Math.abs(p - anchor.para) - (p === anchor.para ? Math.abs(at - anchor.start) / 1000 : 0);
      if (!best || sc > best.sc) best = { para: p, start: at, end: at + anchor.exact.length, sc, ctx };
      at = t.indexOf(anchor.exact, at + 1);
    }
    const maxCtx = (anchor.prefix?.length || 0) + (anchor.suffix?.length || 0);
    if (best && best.sc >= maxCtx * 100 - Math.abs(best.para - anchor.para)) break;
  }
  const len = Array.from(anchor.exact).length;
  const ctxAll = (anchor.prefix?.length || 0) + (anchor.suffix?.length || 0);
  let sure = false;
  if (best && best.para === anchor.para) {
    sure = len >= 4 || best.ctx >= Math.ceil(ctxAll / 2);
  } else if (best) {
    const need = ctxAll ? Math.min(ctxAll, Math.max(4, Math.ceil(ctxAll / 4))) : 0;
    sure = len >= 16 || (need > 0 ? best.ctx >= need : len >= 8);
  }
  return sure && best ? { para: best.para, start: best.start, end: best.end, status: "moved" } : null;
}

function sourceCoords(src: ClaimSourceQuery | VerifyClaimBridgePayload | null | undefined) {
  if (!src) return null;
  const book = ("book" in src ? src.book : undefined) || src.sourceBookId || "";
  if (!book) return null;
  const chRaw = ("chapter" in src ? src.chapter : undefined) ?? src.sourceChapter;
  const chapter = typeof chRaw === "number" && Number.isInteger(chRaw) ? chRaw : 0;
  return { book, mine: Boolean(src.mine), chapter, anchor: src.anchor || null };
}

/**
 * Matches an existing claim pointing to the same Dianji passage:
 * 1. Exact/re-anchored W3C TextQuoteSelector + TextPositionSelector match
 * 2. Context-confirmed paragraph drift within CLAIM_ANCHOR_DRIFT_MAX (<= 3 paragraphs)
 * 3. Legacy quote fallback when either side lacks an anchor
 */
export function matchClaimFromSource<T extends AnchorMatchCandidate>(
  list: readonly T[],
  source: ClaimSourceQuery | VerifyClaimBridgePayload | null | undefined,
  quote?: string,
  texts?: readonly string[],
): T | null {
  const target = sourceCoords(source);
  if (!target || !Array.isArray(list)) return null;
  const a = target.anchor;
  const q = `${quote || (source && "sourceQuote" in source ? source.sourceQuote : "") || ""}`.trim();
  let resolvedA: ReturnType<typeof resolveClaimAnchor> | undefined;

  return (
    list.find((entry) => {
      const s = sourceCoords(entry?.source);
      if (!s || s.book !== target.book || s.mine !== target.mine || s.chapter !== target.chapter) return false;
      const b = s.anchor;
      if (a?.exact && b?.exact) {
        if (b.exact !== a.exact) return false;
        if (resolvedA === undefined) resolvedA = resolveClaimAnchor(a, texts);
        const resolvedB = resolvedA ? resolveClaimAnchor(b, texts) : null;
        if (resolvedA && resolvedB) return resolvedA.para === resolvedB.para && resolvedA.start === resolvedB.start;
        if (
          b.para === a.para &&
          (!Number.isInteger(a.start) || !Number.isInteger(b.start) || a.start === b.start)
        ) {
          return true;
        }
        const near =
          Number.isInteger(a.para) &&
          Number.isInteger(b.para) &&
          Math.abs(a.para - b.para) <= CLAIM_ANCHOR_DRIFT_MAX;
        return (
          !resolvedA &&
          near &&
          Boolean(a.prefix) &&
          Boolean(a.suffix) &&
          a.prefix === b.prefix &&
          a.suffix === b.suffix
        );
      }
      const entryQuote = `${entry.quote || (entry.source && "sourceQuote" in entry.source ? entry.source.sourceQuote : "") || ""}`.trim();
      return Boolean(q) && entryQuote === q;
    }) || null
  );
}
