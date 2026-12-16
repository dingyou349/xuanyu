import type { DianjiBlock, DianjiBookSummary } from "./dianjiTypes";

export const NOTE_OPEN = "\u2985";
export const NOTE_CLOSE = "\u2986";

export type CiteFormatKey = "short" | "gbt" | "note";

export const DIANJI_CITE_FORMAT_OPTIONS: ReadonlyArray<{ key: CiteFormatKey; label: string }> = [
  { key: "short", label: "简引" },
  { key: "gbt", label: "国标 GB/T 7714" },
  { key: "note", label: "学术脚注" },
];

export type ClassifiedParagraph =
  | { kind: "heading"; level: number; text: string }
  | { kind: "figure"; text: string }
  | { kind: "table"; text: string }
  | { kind: "verse"; text: string }
  | { kind: "text"; text: string };

export function classifyParagraph(p: string | null | undefined): ClassifiedParagraph {
  const s = `${p || ""}`;
  const h = /^(#{3,6})\s+(.*)$/.exec(s);
  if (h && !s.includes("\n")) {
    return { kind: "heading", level: Math.min(6, h[1].length), text: h[2].trim() };
  }
  const f = /^〔图:(.*)〕$/.exec(s.trim());
  if (f) {
    return { kind: "figure", text: f[1].trim() || "原书图" };
  }
  if (/^\s*\|/.test(s) && s.split("\n").every((line) => /^\s*\|/.test(line))) {
    return { kind: "table", text: s };
  }
  const clean = s.replace(/\*\*/g, "");
  return { kind: clean.includes("\n") ? "verse" : "text", text: clean };
}

export function replaceGaiji(text: string): string {
  return `${text || ""}`.replace(/&KR\d+;/g, "〓");
}

export interface InlineSegment {
  text: string;
  isNote: boolean;
}

/** Splits text containing ⦅…⦆ interlinear note markers into main text and inline note spans. */
export function parseInterlinearNotes(raw: string): InlineSegment[] {
  const s = replaceGaiji(raw);
  const out: InlineSegment[] = [];
  let depth = 0;
  let buf = "";
  const flush = (isNote: boolean) => {
    if (buf) {
      out.push({ text: buf, isNote });
      buf = "";
    }
  };
  for (const ch of s) {
    if (ch === NOTE_OPEN) {
      if (depth === 0) flush(false);
      depth += 1;
    } else if (ch === NOTE_CLOSE) {
      if (depth > 0) {
        depth -= 1;
        if (depth === 0) flush(true);
      }
    } else {
      buf += ch;
    }
  }
  flush(depth > 0);
  return out;
}

/** Returns clean text for anchor calculation & copying (without ⦅⦆ markers). */
export function blockSourceText(blk: DianjiBlock | undefined, fallbackReading = ""): string {
  if (!blk) return replaceGaiji(fallbackReading);
  const clean = (s: string) => replaceGaiji(s).replace(/\u2985/g, "（").replace(/\u2986/g, "）");
  if (blk.k === "p" || blk.k === "h") return clean(blk.t || "");
  if (blk.k === "n") return `（${replaceGaiji(blk.t || "")}）`;
  if (blk.k === "v") return clean((blk.lines || []).join("\n"));
  if (blk.k === "fig") return `〔图:${blk.t || "原书图"}〕`;
  if (blk.k === "tbl") return (blk.rows || []).map((row) => `| ${row.join(" | ")} |`).join("\n");
  return clean(blk.t || fallbackReading);
}

/** Computes the original page label for each paragraph index in a chapter. */
export function computeParagraphPages(
  blocks: DianjiBlock[] | undefined,
  firstPage: string | undefined,
  count: number,
): string[] {
  const pages: string[] = [];
  let pg = firstPage || "";
  if (Array.isArray(blocks) && blocks.length) {
    for (const blk of blocks) {
      const pb = Array.isArray(blk.pb) ? blk.pb : [];
      if (pb.length && pb[0][0] === 0) pg = pb[0][1];
      pages.push(pg);
      if (pb.length) pg = pb[pb.length - 1][1];
    }
    return pages;
  }
  for (let i = 0; i < count; i += 1) pages.push(pg);
  return pages;
}

function matchLen(s: string, i: number, q: string): number {
  let j = i;
  for (let k = 0; k < q.length; k += 1) {
    if (k > 0 && s[j] === "\u3000" && s[j + 1] === q[k] && q[k] !== "\u3000") j += 1;
    if (s[j] !== q[k]) return 0;
    j += 1;
  }
  return j - i;
}

export interface HighlightChunk {
  text: string;
  hit: boolean;
}

/** Splits text into hit/non-hit chunks matching any of `queries` (longest-first, allowing optional full-width space). */
export function splitByQueries(text: string, queries: string[] | undefined): HighlightChunk[] {
  const s = `${text || ""}`;
  const qs = (Array.isArray(queries) ? queries : [])
    .map((x) => `${x || ""}`)
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  if (!qs.length || !s) return [{ text: s, hit: false }];
  const out: HighlightChunk[] = [];
  let i = 0;
  let buf = "";
  while (i < s.length) {
    let n = 0;
    for (let k = 0; k < qs.length && !n; k += 1) n = matchLen(s, i, qs[k]);
    if (n) {
      if (buf) {
        out.push({ text: buf, hit: false });
        buf = "";
      }
      out.push({ text: s.slice(i, i + n), hit: true });
      i += n;
    } else {
      buf += s[i];
      i += 1;
    }
  }
  if (buf) out.push({ text: buf, hit: false });
  return out;
}

export function charCountText(n: number | null | undefined): string {
  const v = Number(n) || 0;
  if (v >= 100000) return `${Math.round(v / 10000)} 万字`;
  if (v >= 10000) return `${(Math.round(v / 1000) / 10).toFixed(1).replace(/\.0$/, "")} 万字`;
  return `${v} 字`;
}

export function bookCharText(b: Pick<DianjiBookSummary, "layout" | "scanPages" | "charCount"> | null | undefined): string {
  if (!b) return "0 字";
  return b.layout === "scan" ? `影印 ${b.scanPages || 0} 页` : charCountText(b.charCount);
}

export function bookSizeText(
  b: Pick<DianjiBookSummary, "layout" | "scanPages" | "charCount" | "chapterCount"> | null | undefined,
): string {
  if (!b) return "0 字 · 0 卷";
  return b.layout === "scan"
    ? `影印 ${b.chapterCount || 0} 册 · ${b.scanPages || 0} 页`
    : `${charCountText(b.charCount)} · ${b.chapterCount || 0} 卷`;
}

export const COMPLETENESS_TONE: Record<string, "good" | "info" | "warn"> = {
  complete: "good",
  "complete-as-source": "good",
  "complete-as-anthology-witness": "info",
  partial: "warn",
  fragment: "warn",
  "scan-only": "info",
};

export const DIANJI_ERAS = [
  "先秦两汉",
  "魏晋南北朝",
  "隋唐五代",
  "宋辽金元",
  "明",
  "清",
  "年代待考",
] as const;

const ERA_RULES: ReadonlyArray<[string, RegExp]> = [
  ["魏晋南北朝", /北周|北齊|北齐|北魏|南北朝|[晉晋魏]/],
  ["隋唐五代", /後周|后周|南唐|五代|[隋唐]/],
  ["宋辽金元", /[宋遼辽金元]/],
  ["明", /明/],
  ["清", /清/],
  ["先秦两汉", /[周秦漢汉]|先秦|戰國|战国|春秋/],
];

export function eraOf(dynasty: string | null | undefined): string {
  const t = `${dynasty || ""}`;
  let best: { era: string; at: number } | null = null;
  for (const [era, re] of ERA_RULES) {
    const m = re.exec(t);
    if (m && (best === null || m.index < best.at)) best = { era, at: m.index };
  }
  return best ? best.era : "年代待考";
}

export interface BookFilterCriteria {
  completeness?: string;
  era?: string;
  provider?: string;
  category?: string;
  query?: string;
}

export function filterBooks(
  books: readonly DianjiBookSummary[],
  criteria: BookFilterCriteria,
  matcher?: (haystack: string, query: string) => boolean,
): DianjiBookSummary[] {
  const c = criteria.completeness || "";
  const e = criteria.era || "";
  const p = criteria.provider || "";
  const cat = criteria.category || "";
  const q = (criteria.query || "").trim();
  const match = matcher || ((hay, needle) => hay.toLowerCase().includes(needle.toLowerCase()));
  return (books || []).filter((b) => {
    if (cat && b.category !== cat) return false;
    if (c && b.completeness !== c) return false;
    if (e && (b.era || eraOf(b.dynasty)) !== e) return false;
    if (p && b.provider !== p) return false;
    if (q && !match(`${b.title} ${b.author || ""} ${b.dynasty || ""} ${b.category}`, q)) return false;
    return true;
  });
}

export function readableUrl(u: string | null | undefined): string {
  const s = `${u || ""}`;
  try {
    return decodeURI(s);
  } catch {
    return s;
  }
}

const READING_STATUS: Record<string, { ui: string; ai: string }> = {
  "machine-punctuated-initial": {
    ui: "来源没有标点：句读由机器初步添加，没有逐字人工校对。引用时请对照底本层。",
    ai: "阅读层的句读由机器初步添加，未经逐字人工校对；引用时对照底本层（layer=base）",
  },
  "source-punctuation-reflowed": {
    ui: "来源自带标点：照原样保留，只重排了分段。",
    ai: "来源自带标点，阅读层只重排了分段",
  },
  "source-unpunctuated": {
    ui: "来源没有标点，本库也还没加：阅读层与底本层一样是不加句读的白文。",
    ai: "来源没有标点，本库也还没加句读：正文是白文，引用时自行断句",
  },
  "scan-only": {
    ui: "只有影印本：正文还没录入，没有句读可言，请看影印页。",
    ai: "只有影印本，正文尚未录入（没有可引的文字）",
  },
};

export function dianjiReadingStatusText(status: string | null | undefined, forAi = false): string {
  const hit = READING_STATUS[`${status || ""}`];
  if (hit) return forAi ? hit.ai : hit.ui;
  return forAi
    ? "句读情况未登记；引用时对照底本层（layer=base）"
    : "这本书的句读情况没有登记，引用时请对照底本层。";
}

export interface CitationPayload {
  title: string;
  author?: string | null;
  dynasty?: string | null;
  chapterTitle?: string;
  section?: string;
  paragraph?: number;
  page?: string;
  edition?: string | null;
  sourceName?: string;
  sourceLicense?: string | null;
  sourceUrl?: string | null;
  quote?: string;
}

/** Formats scholarly citations in 3 standard styles: short (简引), gbt (GB/T 7714-2015), note (学术脚注). */
export function formatCitation(payload: CitationPayload, format: CiteFormatKey = "short"): string {
  const who = [payload.dynasty, payload.author].filter(Boolean).join("·");
  const leaf = payload.page ? `叶${payload.page.replace(/^\d+-/, "")}` : "";
  const para = Number.isInteger(payload.paragraph) ? `第 ${(payload.paragraph as number) + 1} 段` : "";
  const loc = [payload.chapterTitle, payload.section, leaf || para].filter(Boolean).join(" · ");
  const quoteBody = payload.quote ? `\n「${payload.quote.trim()}」` : "";

  if (format === "gbt") {
    const creator = payload.author
      ? `${payload.dynasty ? `[${payload.dynasty}]` : ""}${payload.author}`
      : "佚名";
    const ed = payload.edition ? `${payload.edition}` : "电子古籍底本";
    const src = payload.sourceName
      ? `${payload.sourceName}${payload.sourceLicense ? ` (${payload.sourceLicense})` : ""}`
      : "玄语典籍库";
    const ref = `${creator}. ${payload.title}[M/OL]. ${loc ? `${loc}. ` : ""}${ed}. ${src}${payload.sourceUrl ? `, ${payload.sourceUrl}` : ""}.`;
    return `${ref}${quoteBody}`;
  }

  if (format === "note") {
    const creator = payload.author
      ? `${payload.dynasty ? `（${payload.dynasty}）` : ""}${payload.author}撰：`
      : "";
    const parts = [
      `${creator}《${payload.title}》`,
      payload.chapterTitle || "",
      payload.section ? `〈${payload.section}〉` : "",
      leaf ? `原书${leaf}` : para,
      payload.edition ? `（${payload.edition}）` : "",
      payload.sourceName ? `，数字文本据${payload.sourceName}${payload.sourceLicense ? `（${payload.sourceLicense}）` : ""}` : "",
    ].filter(Boolean);
    return `${parts.join("")}。${quoteBody}`;
  }

  const head = `【出处】《${payload.title}》${who ? `（${who}）` : ""}${loc ? ` · ${loc}` : ""}${payload.sourceName ? ` · 数字文本：${payload.sourceName}` : ""}`;
  return `${head}${quoteBody}`;
}

export interface DianjiCuratedSpec {
  id: string;
  seal: string;
  blurb: string;
}

export interface DianjiCuratedClassic {
  book: DianjiBookSummary;
  seal: string;
  blurb: string;
}

/** Curated showcase classics matched dynamically against the live catalog by stable XingQue book IDs. */
const DIANJI_CURATED_SPECS: readonly DianjiCuratedSpec[] = [
  { id: "kr3g0042", seal: "命理大成", blurb: "明·万民英纂集，子平格局神煞之渊海" },
  { id: "yuanhai-ziping", seal: "子平正宗", blurb: "宋·徐升编次，四柱干支论命开山之典" },
  { id: "ditian-sui-chanwei", seal: "理气精微", blurb: "清·任铁樵疏解，体用真机与实例并举" },
  { id: "ziweidoushu-quanshu", seal: "斗数根源", blurb: "托名陈抟、罗洪先辑，星曜宫位赋文全录" },
  { id: "kr3g0041", seal: "七政果老", blurb: "明·万民英辑，七政四余五星推步总汇" },
  { id: "qimen-dunjia-tongzong", seal: "三式奇门", blurb: "奇门排局、八门九星克应与古例统纂" },
  { id: "kr3g0031", seal: "三式大六壬", blurb: "明·郭载騋校刊，十二天将课体毕法总集" },
  { id: "zengshan-buyi", seal: "六爻实鉴", blurb: "清·野鹤老人著，纳甲筮法去芜存菁实录" },
  { id: "kr3g0020", seal: "堪舆祖经", blurb: "晋·郭璞撰，乘生气、论山水形势之圭臬" },
  { id: "kr3g0051", seal: "官修择吉", blurb: "清官修，干支神煞建除宜忌之权威总纲" },
];

export function pickCuratedClassics(books: readonly DianjiBookSummary[]): DianjiCuratedClassic[] {
  if (!Array.isArray(books) || books.length === 0) return [];
  const byId = new Map<string, DianjiBookSummary>();
  for (const b of books) byId.set(b.id, b);
  const picked: DianjiCuratedClassic[] = [];
  for (const spec of DIANJI_CURATED_SPECS) {
    const book = byId.get(spec.id);
    if (book) picked.push({ book, seal: spec.seal, blurb: spec.blurb });
  }
  return picked;
}
