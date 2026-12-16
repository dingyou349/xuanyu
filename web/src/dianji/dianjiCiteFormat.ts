/**
 * Live scholarly citation formatting (`short`, `gbt`, `note`) and
 * corpus-rebuild paragraph range re-anchoring helpers.
 * Pure TypeScript, zero React.
 */
import type { CiteFormatKey } from "./dianjiText";

export const DIANJI_CITE_FORMATS: readonly CiteFormatKey[] = ["short", "gbt", "note"];
export const DIANJI_CITE_FORMAT_LABELS: Record<CiteFormatKey, string> = {
  short: "简短",
  gbt: "GB/T 7714",
  note: "学术脚注",
};

export interface DianjiCiteSource {
  title?: string;
  author?: string | null;
  dynasty?: string | null;
  chapterTitle?: string;
  head?: string;
  edition?: string | null;
  page?: string;
  sourceName?: string;
  license?: string | null;
  url?: string | null;
  mine?: boolean;
}

export function leafText(page: string | null | undefined): string {
  const m = /^(\d+)-(\d+[ab])$/.exec(`${page || ""}`);
  if (m) return `叶${m[2].replace(/^0+/, "")}`;
  return page ? `${page}` : "";
}

export function editionText(edition: string | null | undefined): string {
  const seen: string[] = [];
  for (const part of `${edition || ""}`.split(/\s*·\s*/)) {
    const t = part.replace(/[【】]/g, "").trim();
    if (!t || /^[A-Za-z0-9_-]+$/.test(t) || /Repository|維基|维基|Wikisource/i.test(t)) continue;
    if (!seen.includes(t)) seen.push(t);
  }
  return seen.slice(0, 2).join(" · ");
}

export function formatDianjiCitation(src: DianjiCiteSource | null | undefined, format: CiteFormatKey = "short"): string {
  const s = src || {};
  const title = `${s.title || ""}`.trim();
  const juan = `${s.chapterTitle || ""}`.trim();
  const head = `${s.head || ""}`.trim();
  const leaf = leafText(s.page);
  const ed = s.mine ? "" : editionText(s.edition);
  const author = `${s.author || ""}`.replace(/（舊題）|\(舊題\)/, "").trim();
  const old = /舊題/.test(`${s.author || ""}`);
  if (format === "gbt") {
    const who = author ? `${old ? "舊題" : ""}${author}. ` : "";
    const tail = [ed, s.sourceName ? `数字文本: ${s.sourceName}${s.license ? `, ${s.license}` : ""}` : "", leaf]
      .filter(Boolean)
      .join(". ");
    return `${who}${title}${juan ? `: ${juan}` : ""}[M]${tail ? `. ${tail}` : ""}.`;
  }
  if (format === "note") {
    const dyn = s.dynasty ? `〔${`${s.dynasty}`.replace(/[傳传刊輯辑].*$/, "").slice(0, 4)}〕` : "";
    const who = author ? `${dyn}${old ? "舊題" : ""}${author}:` : "";
    const body = `《${title}》${juan}${head ? `〈${head}〉` : ""}`;
    return `${who}${body}${[ed, leaf].filter(Boolean).map((x) => `,${x}`).join("")}。`;
  }
  return `《${title}》${juan}${head ? `〈${head}〉` : ""}${leaf ? `,${leaf}` : ""}`;
}

export function quoteWithCitation(
  text: string,
  src: DianjiCiteSource | null | undefined,
  format: CiteFormatKey = "short",
): string {
  return `「${`${text || ""}`.trim()}」\n—— ${formatDianjiCitation(src, format)}`;
}

export function citationName(input: { title?: string; chapterTitle?: string }): string {
  return `${input.title ? `《${input.title}》` : ""}${input.chapterTitle ? ` ${input.chapterTitle}` : ""}`.trim() || "典籍引文";
}

export function buildCitationText(input: {
  title?: string;
  author?: string | null;
  dynasty?: string | null;
  chapterTitle?: string;
  paragraphs: readonly string[];
  from?: number;
  sourceName?: string;
  license?: string | null;
}): string {
  const who = [input.dynasty, input.author].filter(Boolean).join("·");
  const at = Number.isInteger(input.from) ? `第 ${(input.from as number) + 1} 段` : "";
  const loc = [input.chapterTitle, at].filter(Boolean).join(" · ");
  const src = input.sourceName ? `${input.sourceName}${input.license ? `（${input.license}）` : ""}` : "";
  const head = `【出处】《${input.title || ""}》${who ? `（${who}）` : ""}${loc ? ` · ${loc}` : ""}${src ? ` · ${src}` : ""}`;
  return `${head}\n\n${(input.paragraphs || []).join("\n\n")}`.trim();
}

// ── Re-anchoring across corpus rebuilds ──

const REANCHOR_MIN_LEN = 8;

export function anchorNorm(s: unknown): string {
  return `${s == null ? "" : s}`.replace(/\*\*/g, "").replace(/\s+/g, "");
}

function nearOrder(at: number, n: number): number[] {
  const out: number[] = [];
  if (at >= 0 && at < n) out.push(at);
  for (let d = 1; d < n; d += 1) {
    if (at - d >= 0 && at - d < n) out.push(at - d);
    if (at + d < n && at + d >= 0) out.push(at + d);
  }
  return out;
}

export function citeBodyOf(text: string | null | undefined): string {
  const s = `${text || ""}`;
  const i = s.indexOf("\n\n");
  let body = /^【出处】/.test(s) && i >= 0 ? s.slice(i + 2) : s;
  const tail = body.indexOf("\n\n【问到的是这几个字】");
  if (tail >= 0) body = body.slice(0, tail);
  return body;
}

export function citeHeadOf(text: string | null | undefined): string {
  return citeBodyOf(text).split("\n\n")[0].slice(0, 240);
}

export function citeTextDiffers(oldText: string | null | undefined, newText: string | null | undefined): boolean {
  const a = anchorNorm(citeBodyOf(oldText));
  const b = anchorNorm(citeBodyOf(newText));
  return Boolean(a) && Boolean(b) && a !== b;
}

export function reanchorByHead(
  texts: readonly string[],
  para: number,
  head: string,
): { para: number; status: "exact" | "moved" | "lost" | "unknown" } {
  const list = Array.isArray(texts) ? texts : [];
  const want = anchorNorm(head);
  if (!want) return { para, status: "unknown" };
  const fits = (i: number) => {
    const t = anchorNorm(list[i]);
    return Boolean(t) && (t.startsWith(want) || (t.length >= REANCHOR_MIN_LEN && want.startsWith(t)));
  };
  if (Number.isInteger(para) && fits(para)) return { para, status: "exact" };
  if (want.length < REANCHOR_MIN_LEN) return { para, status: "lost" };
  for (const idx of nearOrder(Number.isInteger(para) ? para : 0, list.length)) {
    if (idx !== para && fits(idx)) return { para: idx, status: "moved" };
  }
  return { para, status: "lost" };
}

export function reanchorRange(
  texts: readonly string[],
  from: number,
  to: number,
  body: string,
): { from: number; to: number; status: "exact" | "moved" | "lost" | "unknown" } {
  const list = Array.isArray(texts) ? texts : [];
  const b = anchorNorm(citeBodyOf(body));
  if (!b) return { from, to, status: "unknown" };
  const inBody = (i: number) => {
    const t = anchorNorm(list[i]);
    return Boolean(t) && b.includes(t);
  };
  const span = Math.max(0, to - from);
  let ok = Number.isInteger(from) && from >= 0 && to < list.length;
  for (let p = from; ok && p <= to; p += 1) {
    if (!inBody(p)) ok = false;
  }
  if (ok) return { from, to, status: "exact" };
  for (const s of nearOrder(Number.isInteger(from) ? from : 0, list.length)) {
    if (anchorNorm(list[s]).length < REANCHOR_MIN_LEN || !inBody(s)) continue;
    let e = s;
    while (e + 1 < list.length && inBody(e + 1) && e - s < span + 2) e += 1;
    let s0 = s;
    while (s0 - 1 >= 0 && inBody(s0 - 1) && e - s0 < span + 2) s0 -= 1;
    return { from: s0, to: e, status: "moved" };
  }
  return { from, to, status: "lost" };
}
