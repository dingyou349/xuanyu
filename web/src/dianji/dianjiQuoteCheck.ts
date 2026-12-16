/**
 * Verbatim classical quotation checker (`「原文」` & `〔典N〕` audit)
 * and Markdown-stripped answer paragraph splitter for Dianji in-place AI Q&A.
 * Pure TypeScript, zero React.
 */

const STRIP_PUNCT = /[\s\u3000，。、；：？！「」『』“”‘’（）()〔〕【】《》〈〉⦅⦆·,.;:?!'"—–-]/g;
const RULE_LINE = /^([-*_])(?:\s*\1){2,}$/;

export interface DianjiQuoteCheckResult {
  /** `true`: verbatim match; `false`: missing fragments; `null`: too short (<2 chars) to verify. */
  ok: boolean | null;
  missing: string[];
}

export interface DianjiCiteMark {
  n: number;
  quote: string | null;
}

export interface DianjiInPlaceQuoteCheck {
  text: string;
  ok: boolean | null;
  /** Block index in the chapter where the quote was found (`-1` if not found or too short). */
  para: number;
}

export function normQuote(s: string | null | undefined): string {
  return `${s || ""}`.replace(/&KR\d+;/g, "〓").replace(STRIP_PUNCT, "");
}

/**
 * Checks whether every non-ellipsis fragment in `quote` appears verbatim in order within `source`.
 * Pass an optional script-folding function `fold` (e.g. `scriptMatchKey`) to equate simp/trad forms.
 */
export function checkQuote(
  quote: string | null | undefined,
  source: string | null | undefined,
  fold?: ((s: string) => string) | null,
): DianjiQuoteCheckResult {
  const f = typeof fold === "function" ? fold : (x: string) => x;
  const frags = `${quote || ""}`
    .split(/…+|\.{3,}|⋯+/)
    .map(normQuote)
    .filter((x) => Array.from(x).length >= 2);
  if (!frags.length) return { ok: null, missing: [] };

  const srcFolded = f(normQuote(source));
  let pos = 0;
  const missing: string[] = [];
  for (const frag of frags) {
    const ff = f(frag);
    const idx = srcFolded.indexOf(ff, pos);
    if (idx >= 0) {
      pos = idx + ff.length;
    } else {
      missing.push(frag);
    }
  }
  return { ok: missing.length === 0, missing };
}

/** Extracts every `〔典N〕` marker in an AI answer along with any immediately preceding `「...」` quote. */
export function citeMarksIn(text: string | null | undefined): DianjiCiteMark[] {
  const out: DianjiCiteMark[] = [];
  const re = /〔典(\d{1,6})〕/g;
  const s = `${text || ""}`;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s)) !== null) {
    const before = s.slice(Math.max(0, m.index - 600), m.index).replace(/[\s\u3000*_]+$/, "");
    const q = /「([^「」]{1,500})」$/.exec(before);
    out.push({ n: Number(m[1]), quote: q ? q[1] : null });
  }
  return out;
}

/**
 * Audits every unique `「...」` quotation inside an in-place AI answer:
 * checks the target paragraph first, then scans the remaining blocks in the chapter.
 */
export function inPlaceQuoteChecks(
  answer: string | null | undefined,
  options: {
    paragraph?: string;
    para?: number;
    texts?: readonly string[];
    fold?: ((s: string) => string) | null;
  } = {},
): DianjiInPlaceQuoteCheck[] {
  const { paragraph = "", para = -1, texts, fold } = options;
  const out: DianjiInPlaceQuoteCheck[] = [];
  const seen = new Set<string>();
  const re = /「([^「」\n]{1,300})」/g;
  const s = `${answer || ""}`;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s)) !== null) {
    const text = m[1];
    if (seen.has(text)) continue;
    seen.add(text);
    const here = checkQuote(text, paragraph, fold);
    if (here.ok === null) {
      out.push({ text, ok: null, para: -1 });
      continue;
    }
    if (here.ok) {
      out.push({ text, ok: true, para });
      continue;
    }
    let at = -1;
    if (Array.isArray(texts)) {
      for (let i = 0; i < texts.length; i += 1) {
        if (i !== para && checkQuote(text, texts[i] || "", fold).ok) {
          at = i;
          break;
        }
      }
    }
    out.push({ text, ok: at >= 0, para: at });
  }
  return out;
}

/** Splits an in-place AI answer into clean readable paragraphs with Markdown syntax stripped. */
export function inPlaceAnswerParas(answer: string | null | undefined): string[] {
  return `${answer || ""}`
    .replace(/\r\n?/g, "\n")
    .split(/\n{2,}|\n(?=\s*\S)/)
    .map((p) => p.trim())
    .filter((p) => Boolean(p) && !RULE_LINE.test(p))
    .map((p) =>
      p
        .replace(/^#{1,6}\s+/, "")
        .replace(/^(?:[-*+]|\d{1,2}[.)])\s+/, (m) => (/\d/.test(m) ? m : "· "))
        .replace(/\*\*([^*\n]+)\*\*/g, "$1")
        .replace(/__([^_\n]+)__/g, "$1")
        .trim(),
    )
    .filter(Boolean);
}
