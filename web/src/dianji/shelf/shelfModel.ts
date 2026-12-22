/**
 * Pure shelf computation helpers: cover title parenthetical splitting,
 * dynasty shortening, script-neutral title/author matching & highlight spans,
 * 6-column table sorting (pinyin + scans-last), cross-counted filter tallies,
 * reliability status mapping, smart URL segment breaks, and narrow column hiding.
 * Pure TypeScript, zero React.
 */
import { matchesUserQuery, scriptMatchIndex } from "../../locale/scriptMode.js";
import { DIANJI_SHELF_SORTS } from "../dianjiState";
import { COMPLETENESS_TONE, DIANJI_ERAS, eraOf, filterBooks } from "../dianjiText";
import type { DianjiBookSummary, DianjiShelfSort, DianjiShelfSortDir } from "../dianjiTypes";

export const PROVIDER_LABELS: Readonly<Record<string, string>> = {
  kanripo: "漢籍リポジトリ",
  wikisource: "中文维基文库",
  commons: "维基共享影印",
};

export interface ShelfOptionSpec {
  value: string;
  label: string;
}

export const COMPLETENESS_OPTIONS: readonly ShelfOptionSpec[] = [
  { value: "", label: "全部" },
  { value: "complete", label: "足本" },
  { value: "complete-as-source", label: "据底本足本" },
  { value: "complete-as-anthology-witness", label: "选本节录" },
  { value: "partial", label: "残本" },
  { value: "fragment", label: "残卷" },
  { value: "scan-only", label: "影印本" },
];

export const COMPLETENESS_LABELS: Readonly<Record<string, string>> = Object.fromEntries(
  COMPLETENESS_OPTIONS.filter((o) => o.value).map((o) => [o.value, o.label]),
);

export const SHELF_SORT_KEYS: readonly DianjiShelfSort[] = DIANJI_SHELF_SORTS;

export interface ShelfSortOptionSpec {
  key: DianjiShelfSort;
  dir: DianjiShelfSortDir;
  label: string;
}

export const SHELF_SORT_OPTIONS: readonly ShelfSortOptionSpec[] = [
  { key: "cat", dir: "asc", label: "默认门类" },
  { key: "recent", dir: "desc", label: "最近阅读" },
  { key: "chars", dir: "desc", label: "字数最多" },
  { key: "vol", dir: "desc", label: "卷数最多" },
  { key: "title", dir: "asc", label: "书名拼音" },
  { key: "author", dir: "asc", label: "作者拼音" },
  { key: "comp", dir: "asc", label: "完整程度" },
];

const COMP_ORDER: readonly string[] = [
  "complete",
  "complete-as-source",
  "complete-as-anthology-witness",
  "partial",
  "fragment",
  "scan-only",
];

export type CompletenessIconKind = "tick" | "stack" | "half" | "frag" | "scan";

export const COMPLETENESS_ICON: Readonly<Record<string, CompletenessIconKind>> = {
  complete: "tick",
  "complete-as-source": "tick",
  "complete-as-anthology-witness": "stack",
  partial: "half",
  fragment: "frag",
  "scan-only": "scan",
};

export function completenessTone(c: string | null | undefined): "good" | "info" | "warn" {
  return COMPLETENESS_TONE[`${c || ""}`] || "info";
}

export interface CoverTitleParts {
  main: string;
  note: string;
}

/** Splits parenthetical edition/alias notes out of a book title for thread-bound cover slips. */
export function coverTitle(title: string | null | undefined): CoverTitleParts {
  const full = `${title || ""}`.trim();
  const notes: string[] = [];
  const main =
    full
      .replace(/[(（]([^)）]*)[)）]/g, (_m, inner: string) => {
        if (inner.trim()) notes.push(inner.trim());
        return "";
      })
      .trim() || full;
  return { main, note: notes.join("；") };
}

/** Extracts the concise dynasty prefix before any semicolon editorial note. */
export function dynastyShort(d: string | null | undefined): string {
  return `${d || ""}`.split(/[;；]/)[0].trim();
}

export function byLine(
  book: Pick<DianjiBookSummary, "dynasty" | "author"> | null | undefined,
  full = false,
): string {
  const b = book || { dynasty: "", author: "" };
  return [full ? b.dynasty : dynastyShort(b.dynasty), b.author].filter(Boolean).join(" · ") || "佚名";
}

function containsNeutralSafe(hay: string, query: string): boolean {
  try {
    return matchesUserQuery(hay, query, { ci: true, anyScript: true });
  } catch {
    return hay.toLowerCase().includes(query.toLowerCase());
  }
}

function indexNeutralSafe(hay: string, query: string): number {
  try {
    return scriptMatchIndex(hay, query, { ci: true, anyScript: true });
  } catch {
    return hay.toLowerCase().indexOf(query.toLowerCase());
  }
}

/** Matches shelf query against title and author (separated by NUL so they never concatenate). */
export function matchesTitleQuery(
  book: Pick<DianjiBookSummary, "title" | "author"> | null | undefined,
  q: string | null | undefined,
): boolean {
  const w = `${q || ""}`.trim();
  if (!w) return true;
  return containsNeutralSafe(`${book?.title || ""}\u0000${book?.author || ""}`, w);
}

export interface TitleHitChunk {
  text: string;
  hit: boolean;
}

/** Surrogate-pair-safe highlight splitter for book title and author lines. */
export function splitTitleHit(text: string | null | undefined, q: string | null | undefined): TitleHitChunk[] {
  const t = `${text || ""}`;
  const w = Array.from(`${q || ""}`.trim());
  if (!t || !w.length) return [{ text: t, hit: false }];
  const at = indexNeutralSafe(t, w.join(""));
  if (at < 0) return [{ text: t, hit: false }];
  const chars = Array.from(t);
  let units = 0;
  let ci = 0;
  while (ci < chars.length && units < at) {
    units += chars[ci].length;
    ci += 1;
  }
  const end = Math.min(chars.length, ci + w.length);
  return [
    { text: chars.slice(0, ci).join(""), hit: false },
    { text: chars.slice(ci, end).join(""), hit: true },
    { text: chars.slice(end).join(""), hit: false },
  ].filter((x) => x.text.length > 0);
}

const pinyinCompare = (a: string, b: string): number =>
  `${a}`.localeCompare(`${b}`, "zh-Hans-CN-u-co-pinyin");

const isScanBook = (b: Pick<DianjiBookSummary, "layout"> | null | undefined): number =>
  b && b.layout === "scan" ? 1 : 0;

/** 7-mode shelf sort: cat / recent / title (pinyin) / author (pinyin) / comp / chars (scans-last) / vol. */
export function sortShelfBooks<
  T extends Pick<DianjiBookSummary, "title" | "author" | "completeness" | "layout" | "scanPages" | "charCount" | "chapterCount"> & {
    id?: string;
  },
>(
  books: readonly T[] | null | undefined,
  key: DianjiShelfSort | string,
  dir: DianjiShelfSortDir = "asc",
  recentTsByBook?: ReadonlyMap<string, number>,
): T[] {
  const list = (books || []).map((b, i) => ({ b, i }));
  const validKey: DianjiShelfSort = (SHELF_SORT_KEYS as readonly string[]).includes(key)
    ? (key as DianjiShelfSort)
    : "cat";
  if (validKey === "recent") {
    const sorted = list.slice().sort((x, y) => {
      const tx = x.b.id ? recentTsByBook?.get(x.b.id) ?? 0 : 0;
      const ty = y.b.id ? recentTsByBook?.get(y.b.id) ?? 0 : 0;
      if (tx !== ty) return dir === "desc" ? ty - tx : tx - ty;
      return x.i - y.i;
    });
    return sorted.map((x) => x.b);
  }
  const comparators: Record<Exclude<DianjiShelfSort, "recent">, (x: { b: T; i: number }, y: { b: T; i: number }) => number> = {
    cat: (x, y) => x.i - y.i,
    title: (x, y) => pinyinCompare(coverTitle(x.b.title).main, coverTitle(y.b.title).main) || x.i - y.i,
    author: (x, y) => pinyinCompare(x.b.author || "佚名", y.b.author || "佚名") || x.i - y.i,
    comp: (x, y) =>
      ((COMP_ORDER.indexOf(x.b.completeness || "") + 1 || 99) -
        (COMP_ORDER.indexOf(y.b.completeness || "") + 1 || 99)) ||
      x.i - y.i,
    chars: (x, y) =>
      isScanBook(x.b) - isScanBook(y.b) ||
      (isScanBook(x.b)
        ? (x.b.scanPages || 0) - (y.b.scanPages || 0)
        : (x.b.charCount || 0) - (y.b.charCount || 0)) ||
      x.i - y.i,
    vol: (x, y) => ((x.b.chapterCount || 0) - (y.b.chapterCount || 0)) || x.i - y.i,
  };
  const asc = list.slice().sort(comparators[validKey]);
  if (dir !== "desc") return asc.map((x) => x.b);
  if (validKey === "chars") {
    const desc = asc.slice().reverse();
    return desc
      .filter((x) => !isScanBook(x.b))
      .concat(desc.filter((x) => isScanBook(x.b)))
      .map((x) => x.b);
  }
  return asc.reverse().map((x) => x.b);
}

export interface ReadingShortInfo {
  label: string;
  tone: "good" | "warn" | "info";
}

const READING_SHORT_MAP: Readonly<Record<string, ReadingShortInfo>> = {
  "machine-punctuated-initial": { label: "机器初步", tone: "warn" },
  "source-punctuation-reflowed": { label: "来源自带", tone: "good" },
  "source-unpunctuated": { label: "白文未加", tone: "warn" },
  "scan-only": { label: "无文字", tone: "info" },
};

export function readingShort(status: string | null | undefined): ReadingShortInfo {
  return READING_SHORT_MAP[`${status || ""}`] || { label: "未登记", tone: "warn" };
}

export interface UrlSegment {
  text: string;
  keep: boolean;
}

/** Splits long URLs at slash boundaries so short path segments stay intact while long ones wrap cleanly. */
export function urlSegments(u: string | null | undefined): UrlSegment[] {
  const parts = `${u || ""}`.split("/");
  return parts.map((seg, i) => ({
    text: seg + (i < parts.length - 1 ? "/" : ""),
    keep: Array.from(seg).length <= 22,
  }));
}

export type ShelfTableTightness = "" | "tight" | "tighter";

const TIGHT_HIDE: Readonly<Record<Exclude<ShelfTableTightness, "">, readonly DianjiShelfSort[]>> = {
  tight: ["cat", "vol"],
  tighter: ["cat", "vol", "comp", "chars"],
};

/** Computes columns hidden on narrow viewports while always keeping the actively sorted column visible. */
export function hiddenTableCols(tight: ShelfTableTightness, sortKey: DianjiShelfSort): DianjiShelfSort[] {
  if (!tight) return [];
  return TIGHT_HIDE[tight].filter((k) => k === "cat" || k !== sortKey);
}

export interface ShelfFilterState {
  completeness: string;
  era: string;
  provider: string;
}

export interface ShelfCrossCounts {
  completeness: Record<string, number>;
  completenessAll: number;
  era: Record<string, number>;
  eraAll: number;
  provider: Record<string, number>;
  providerAll: number;
  completenessOrder: ShelfOptionSpec[];
  eraOrder: string[];
  providerOrder: ShelfOptionSpec[];
}

/** Cross-counted shelf filter tallies: each facet counts after applying all OTHER active filters. */
export function computeShelfFilterCounts(
  pool: readonly DianjiBookSummary[],
  filt: ShelfFilterState,
): ShelfCrossCounts {
  const countBy = (fn: (b: DianjiBookSummary) => string, except: keyof ShelfFilterState) => {
    const subset = filterBooks(pool, { ...filt, [except]: "" });
    const counts: Record<string, number> = {};
    for (const b of subset) {
      const k = fn(b);
      if (k) counts[k] = (counts[k] || 0) + 1;
    }
    return { counts, total: subset.length };
  };

  const compRes = countBy((b) => b.completeness || "", "completeness");
  const eraRes = countBy((b) => b.era || eraOf(b.dynasty), "era");
  const provRes = countBy((b) => b.provider || "", "provider");

  const labelByComp = new Map<string, string>(
    COMPLETENESS_OPTIONS.filter((o) => o.value).map((o) => [o.value, o.label]),
  );
  for (const b of pool) {
    if (b.completeness && b.completenessLabel && !labelByComp.has(b.completeness)) {
      labelByComp.set(b.completeness, b.completenessLabel);
    }
  }

  const completenessOrder: ShelfOptionSpec[] = [{ value: "", label: "全部" }];
  for (const key of COMP_ORDER) {
    if (compRes.counts[key] || key === filt.completeness) {
      completenessOrder.push({ value: key, label: labelByComp.get(key) || key });
    }
  }
  for (const [key, label] of labelByComp.entries()) {
    if (!COMP_ORDER.includes(key) && (compRes.counts[key] || key === filt.completeness)) {
      completenessOrder.push({ value: key, label });
    }
  }

  const eraOrder = DIANJI_ERAS.filter((e) => eraRes.counts[e] || e === filt.era);

  const provKeys = new Set<string>(Object.keys(PROVIDER_LABELS));
  for (const b of pool) {
    if (b.provider) provKeys.add(b.provider);
  }
  const providerOrder: ShelfOptionSpec[] = [];
  for (const key of provKeys) {
    if (provRes.counts[key] || key === filt.provider) {
      providerOrder.push({ value: key, label: PROVIDER_LABELS[key] || key });
    }
  }

  return {
    completeness: compRes.counts,
    completenessAll: compRes.total,
    era: eraRes.counts,
    eraAll: eraRes.total,
    provider: provRes.counts,
    providerAll: provRes.total,
    completenessOrder,
    eraOrder,
    providerOrder,
  };
}

/** Group visible shelf books by catalog category order for table mode. */
export function buildShelfTableGroups(
  visibleBooks: readonly DianjiBookSummary[],
  categories: ReadonlyArray<{ name: string }>,
  sortDir: DianjiShelfSortDir,
): Array<{ name: string; books: DianjiBookSummary[] }> {
  const baseCats = sortDir === "desc" ? categories.slice().reverse() : categories;
  const byCat = new Map<string, DianjiBookSummary[]>();
  for (const b of visibleBooks) {
    const list = byCat.get(b.category);
    if (list) list.push(b);
    else byCat.set(b.category, [b]);
  }
  const ordered: Array<{ name: string; books: DianjiBookSummary[] }> = [];
  const seen = new Set<string>();
  for (const c of baseCats) {
    const items = byCat.get(c.name);
    if (items?.length) {
      ordered.push({ name: c.name, books: items });
      seen.add(c.name);
    }
  }
  for (const [name, items] of byCat.entries()) {
    if (!seen.has(name) && items.length) ordered.push({ name, books: items });
  }
  return ordered;
}
