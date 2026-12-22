import { DIANJI_STATE_CHANGED_EVENT } from "../settings/settingsEvents";
import type { DianjiInspectorTab, DianjiShelfSort } from "./dianjiTypes";
import {
  DEFAULT_DIANJI_TYPOGRAPHY,
  DIANJI_FONT_WEIGHTS,
  DIANJI_PAPER_TINTS,
  DIANJI_TYPOGRAPHY_PRESETS,
  type DianjiFontFamily,
  type DianjiFontWeight,
  type DianjiListMode,
  type DianjiPagedColumns,
  type DianjiPaperTint,
  type DianjiReadingFlow,
  type DianjiScriptDisplay,
  type DianjiTypographyPreset,
  type DianjiTypographyState,
  type DianjiUiState,
  type DianjiViewMode,
  type DianjiWritingMode,
  type NormalizedDianjiUiState,
} from "./dianjiTypographyPresets";

export {
  DEFAULT_DIANJI_TYPOGRAPHY,
  DIANJI_TYPOGRAPHY_PRESETS,
  type DianjiFontFamily,
  type DianjiFontWeight,
  type DianjiListMode,
  type DianjiPagedColumns,
  type DianjiPaperTint,
  type DianjiReadingFlow,
  type DianjiScriptDisplay,
  type DianjiTypographyPreset,
  type DianjiTypographyState,
  type DianjiUiState,
  type DianjiViewMode,
  type DianjiWritingMode,
  type NormalizedDianjiUiState,
};

export {
  DIANJI_MARKS_KEY,
  DIANJI_MARKS_MAX,
  DIANJI_NOTE_AI_EXCERPT_MAX,
  DIANJI_NOTE_COLOR_LABELS,
  DIANJI_NOTE_COLORS,
  DIANJI_NOTE_CONTEXT,
  DIANJI_NOTE_EXACT_MAX,
  DIANJI_NOTE_TAG_MAX,
  DIANJI_NOTE_TAGS_MAX,
  DIANJI_NOTE_TEXT_MAX,
  DIANJI_NOTES_EVENT,
  DIANJI_NOTES_KEY,
  DIANJI_NOTES_MAX,
  listDianjiMarks,
  listDianjiNotes,
  makeAnchor,
  normalizeNoteAiLink,
  normalizeNoteTags,
  notesCountParts,
  notesOf,
  notesToMarkdown,
  noteTagCounts,
  removeDianjiNote,
  resolveAnchor,
  restoreDianjiNoteAi,
  saveDianjiNote,
  subscribeDianjiNotes,
  toggleDianjiMark,
  updateDianjiNoteById,
  type DianjiMarkEntry,
  type DianjiNoteAnchor,
  type DianjiNoteColor,
  type DianjiNoteEntry,
  type ResolvedAnchor,
} from "./dianjiNotesStore";

export {
  DIANJI_FAVORITES_EVENT,
  DIANJI_FAVORITES_KEY,
  isDianjiFavorite,
  listDianjiFavorites,
  subscribeDianjiFavorites,
  toggleDianjiFavorite,
} from "./shelf/dianjiFavoritesStore";

const DIANJI_STATE_KEY = "xuanyu.dianji.state.v1";
const DIANJI_RECENT_KEY = "xuanyu.dianji.recent.v1";
const DIANJI_SEARCH_HISTORY_KEY = "xuanyu.dianji.search_history.v1";
const DIANJI_READING_POS_KEY = "xuanyu.dianji.scroll_pos.v1";

const DIANJI_RECENT_MAX = 12;
const DIANJI_READING_POS_MAX = 40;
const DIANJI_SEARCH_HISTORY_MAX = 10;

export const DIANJI_READER_REV = 4;
export const DIANJI_WIDE_DESKTOP_MIN_PX = 1280;
export const DIANJI_SHELF_SORTS: readonly DianjiShelfSort[] = [
  "cat",
  "recent",
  "title",
  "author",
  "comp",
  "chars",
  "vol",
];
export const DIANJI_INSPECTOR_TABS: readonly DianjiInspectorTab[] = ["entities", "connections", "notes", "cite", "find", "book"];

/**
 * Single-hero reading studio default: keep the right research rail collapsed on first open
 * across desktop and mobile viewports so the classical paper column stays wide (720–780px);
 * once a reader explicitly toggles it open, the choice persists cleanly.
 */
export function defaultToolsOpenForViewport(): boolean {
  return false;
}

const DEFAULT_STATE: NormalizedDianjiUiState = {
  view: "shelf",
  category: "",
  listMode: "spines",
  bookId: "",
  chapter: 0,
  layer: "reading",
  query: "",
  filterCompleteness: "",
  filterEra: "",
  filterProvider: "",
  shelfSort: "cat",
  shelfSortDir: "asc",
  showParaNo: true,
  showPages: true,
  zhupi: false,
  meipi: true,
  entities: true,
  citeFormat: "short",
  tocOpen: true,
  toolsOpen: false,
  inspectorTab: "entities",
  readerRev: DIANJI_READER_REV,
  ...DEFAULT_DIANJI_TYPOGRAPHY,
};

function readStorageJson<T>(key: string, fallback: T): T {
  try {
    if (typeof window === "undefined" || !window.localStorage) return fallback;
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorageJson(key: string, value: unknown): boolean {
  try {
    if (typeof window === "undefined" || !window.localStorage) return false;
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

export function normalizeDianjiState(raw: unknown): NormalizedDianjiUiState {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const pick = <T extends string>(v: unknown, list: readonly T[], def: T): T =>
    typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T) : def;
  const int = (v: unknown, min: number, max: number, def: number) =>
    typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : def;
  const storedRev = Number.isFinite(Number(r.readerRev)) ? Math.min(999, Math.floor(Number(r.readerRev))) : 0;
  const wideDefault = defaultToolsOpenForViewport();
  const toolsOpen = storedRev >= DIANJI_READER_REV
    ? (typeof r.toolsOpen === "boolean" ? r.toolsOpen : wideDefault)
    : wideDefault;
  const inspectorTab = storedRev >= 3 || (typeof r.inspectorTab === "string" && r.inspectorTab !== "book")
    ? pick(r.inspectorTab, DIANJI_INSPECTOR_TABS, DEFAULT_STATE.inspectorTab)
    : DEFAULT_STATE.inspectorTab;
  const scriptDisplay = storedRev >= 3
    ? pick(r.scriptDisplay, ["hans", "hant", "original"], DEFAULT_STATE.scriptDisplay)
    : (r.scriptDisplay === "hant" ? "hant" : DEFAULT_STATE.scriptDisplay);

  return {
    view: pick(r.view, ["shelf", "cloud", "reader", "search", "notebook"], DEFAULT_STATE.view),
    category: typeof r.category === "string" ? r.category.slice(0, 24) : "",
    listMode: pick(r.listMode, ["spines", "table"], DEFAULT_STATE.listMode),
    bookId: typeof r.bookId === "string" ? r.bookId.slice(0, 120) : "",
    chapter: int(r.chapter, 0, 99999, 0),
    layer: pick(r.layer, ["reading", "base", "both"], DEFAULT_STATE.layer),
    query: typeof r.query === "string" ? r.query.slice(0, 60) : "",
    filterCompleteness: typeof r.filterCompleteness === "string" ? r.filterCompleteness.slice(0, 40) : "",
    filterEra: typeof r.filterEra === "string" ? r.filterEra.slice(0, 20) : "",
    filterProvider: typeof r.filterProvider === "string" ? r.filterProvider.slice(0, 40) : "",
    shelfSort: pick(r.shelfSort, DIANJI_SHELF_SORTS, DEFAULT_STATE.shelfSort),
    shelfSortDir: r.shelfSortDir === "desc" ? "desc" : "asc",
    showParaNo: r.showParaNo !== false,
    showPages: r.showPages !== false,
    zhupi: r.zhupi === true,
    meipi: r.meipi !== false,
    entities: r.entities !== false,
    citeFormat: pick(r.citeFormat, ["short", "gbt", "note"], DEFAULT_STATE.citeFormat),
    tocOpen: r.tocOpen !== false,
    toolsOpen,
    inspectorTab,
    readerRev: Math.max(DIANJI_READER_REV, storedRev),
    fontFamily: pick(r.fontFamily, ["serif", "fangsong", "kai", "sans"], DEFAULT_STATE.fontFamily),
    fontWeight: (DIANJI_FONT_WEIGHTS as readonly number[]).includes(Number(r.fontWeight))
      ? (Number(r.fontWeight) as DianjiFontWeight)
      : DEFAULT_STATE.fontWeight,
    paperTint: pick(r.paperTint, DIANJI_PAPER_TINTS, DEFAULT_STATE.paperTint),
    fontSize: clampNum(r.fontSize, 14, 26, DEFAULT_STATE.fontSize),
    lineHeight: clampNum(r.lineHeight, 1.5, 2.5, DEFAULT_STATE.lineHeight),
    letterSpacing: clampNum(r.letterSpacing, 0, 0.16, DEFAULT_STATE.letterSpacing),
    paragraphGap: clampNum(r.paragraphGap, 6, 28, DEFAULT_STATE.paragraphGap),
    columnWidth: clampNum(r.columnWidth, 560, 920, DEFAULT_STATE.columnWidth),
    writingMode: pick(r.writingMode, ["horizontal", "vertical"], DEFAULT_STATE.writingMode),
    readingFlow: pick(r.readingFlow, ["scroll", "paged"], DEFAULT_STATE.readingFlow),
    pagedColumns: r.pagedColumns === 1 ? 1 : 2,
    firstLineIndent: r.firstLineIndent === true,
    focusParagraph: r.focusParagraph === true,
    foldNotes: r.foldNotes === true,
    justify: r.justify === true,
    noteContrast: r.noteContrast === true,
    scriptDisplay,
  };
}

export function loadDianjiState(): NormalizedDianjiUiState {
  return normalizeDianjiState(readStorageJson(DIANJI_STATE_KEY, null));
}

export function saveDianjiState(patch: Partial<DianjiUiState>): NormalizedDianjiUiState {
  const next = normalizeDianjiState({ ...loadDianjiState(), ...patch, readerRev: DIANJI_READER_REV });
  writeStorageJson(DIANJI_STATE_KEY, next);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(DIANJI_STATE_CHANGED_EVENT, { detail: next }));
  }
  return next;
}

// ── Recent reading positions ──

export interface DianjiRecentEntry {
  book: string;
  title: string;
  chapter: number;
  chapterTitle: string;
  totalChapters?: number;
  category?: string;
  snippet?: string;
  paragraph?: number;
  scanPage?: number;
  ts: number;
}

export function listDianjiRecent(): DianjiRecentEntry[] {
  const raw = readStorageJson<unknown[]>(DIANJI_RECENT_KEY, []);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((x): x is DianjiRecentEntry => Boolean(x && typeof x === "object" && typeof (x as DianjiRecentEntry).book === "string"))
    .sort((a, b) => (b.ts || 0) - (a.ts || 0))
    .slice(0, DIANJI_RECENT_MAX);
}

export function touchDianjiRecent(entry: Omit<DianjiRecentEntry, "ts">): DianjiRecentEntry[] {
  const clean: DianjiRecentEntry = {
    book: entry.book.slice(0, 120),
    title: `${entry.title || ""}`.slice(0, 80),
    chapter: Number.isInteger(entry.chapter) && entry.chapter >= 0 ? entry.chapter : 0,
    chapterTitle: `${entry.chapterTitle || ""}`.slice(0, 80),
    ...(Number.isInteger(entry.totalChapters) && (entry.totalChapters as number) > 0 ? { totalChapters: entry.totalChapters } : {}),
    ...(entry.category ? { category: `${entry.category}`.slice(0, 24) } : {}),
    ...(entry.snippet ? { snippet: `${entry.snippet}`.replace(/\s+/g, " ").trim().slice(0, 90) } : {}),
    ...(Number.isInteger(entry.paragraph) && (entry.paragraph as number) >= 0 ? { paragraph: entry.paragraph } : {}),
    ...(Number.isInteger(entry.scanPage) && (entry.scanPage as number) >= 1 ? { scanPage: entry.scanPage } : {}),
    ts: Date.now(),
  };
  const list = listDianjiRecent();
  const prev = list.find((x) => x.book === clean.book);
  if (prev && prev.chapter === clean.chapter) {
    if (clean.paragraph === undefined && prev.paragraph !== undefined) clean.paragraph = prev.paragraph;
    if (clean.scanPage === undefined && prev.scanPage !== undefined) clean.scanPage = prev.scanPage;
    if (clean.snippet === undefined && prev.snippet !== undefined) clean.snippet = prev.snippet;
  }
  if (prev) {
    if (clean.totalChapters === undefined && prev.totalChapters !== undefined) clean.totalChapters = prev.totalChapters;
    if (clean.category === undefined && prev.category !== undefined) clean.category = prev.category;
  }
  const next = [clean, ...list.filter((x) => x.book !== clean.book)].slice(0, DIANJI_RECENT_MAX);
  writeStorageJson(DIANJI_RECENT_KEY, next);
  return next;
}

// ── Per-Chapter Exact Reading Position (断点续读) ──

export interface DianjiReadingPosition {
  para: number;
  ratio: number;
  pagedIndex?: number;
  updatedAt: number;
}

type ReadingPosMap = Record<string, DianjiReadingPosition>;

function readingPosKey(bookId: string, chapter: number): string {
  return `${bookId.slice(0, 120)}:${Math.max(0, Math.floor(chapter))}`;
}

export function loadDianjiReadingPosition(bookId: string, chapter: number): DianjiReadingPosition | null {
  if (!bookId) return null;
  const map = readStorageJson<ReadingPosMap>(DIANJI_READING_POS_KEY, {});
  if (!map || typeof map !== "object") return null;
  const raw = map[readingPosKey(bookId, chapter)];
  if (!raw || typeof raw !== "object") return null;
  const para = Number.isInteger(raw.para) && raw.para >= 0 ? raw.para : 0;
  const ratio = Number.isFinite(raw.ratio) ? Math.min(1, Math.max(0, raw.ratio)) : 0;
  const pagedIndex = Number.isInteger(raw.pagedIndex) && (raw.pagedIndex as number) >= 0 ? raw.pagedIndex : undefined;
  const updatedAt = Number.isFinite(raw.updatedAt) ? raw.updatedAt : 0;
  return { para, ratio, ...(pagedIndex !== undefined ? { pagedIndex } : {}), updatedAt };
}

export function saveDianjiReadingPosition(
  bookId: string,
  chapter: number,
  pos: Omit<DianjiReadingPosition, "updatedAt">,
): void {
  if (!bookId) return;
  const prev = readStorageJson<ReadingPosMap>(DIANJI_READING_POS_KEY, {});
  const map: ReadingPosMap = prev && typeof prev === "object" ? { ...prev } : {};
  const key = readingPosKey(bookId, chapter);
  map[key] = {
    para: Number.isInteger(pos.para) && pos.para >= 0 ? pos.para : 0,
    ratio: Number.isFinite(pos.ratio) ? Math.min(1, Math.max(0, Number(pos.ratio.toFixed(4)))) : 0,
    ...(Number.isInteger(pos.pagedIndex) && (pos.pagedIndex as number) >= 0 ? { pagedIndex: pos.pagedIndex } : {}),
    updatedAt: Date.now(),
  };
  const keys = Object.keys(map);
  if (keys.length > DIANJI_READING_POS_MAX) {
    keys
      .sort((a, b) => (map[a]?.updatedAt || 0) - (map[b]?.updatedAt || 0))
      .slice(0, keys.length - DIANJI_READING_POS_MAX)
      .forEach((oldKey) => {
        delete map[oldKey];
      });
  }
  writeStorageJson(DIANJI_READING_POS_KEY, map);
}

export function clearDianjiReadingPosition(bookId: string, chapter: number): void {
  if (!bookId) return;
  const prev = readStorageJson<ReadingPosMap>(DIANJI_READING_POS_KEY, {});
  if (!prev || typeof prev !== "object") return;
  const key = readingPosKey(bookId, chapter);
  if (!(key in prev)) return;
  const next = { ...prev };
  delete next[key];
  writeStorageJson(DIANJI_READING_POS_KEY, next);
}

// ── Search History ──

export function listDianjiSearchHistory(): string[] {
  const raw = readStorageJson<unknown[]>(DIANJI_SEARCH_HISTORY_KEY, []);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((x): x is string => typeof x === "string" && x.trim().length > 0)
    .slice(0, DIANJI_SEARCH_HISTORY_MAX);
}

export function pushDianjiSearchHistory(query: string): string[] {
  const clean = `${query || ""}`.trim().slice(0, 60);
  if (!clean) return listDianjiSearchHistory();
  const next = [clean, ...listDianjiSearchHistory().filter((q) => q !== clean)].slice(0, DIANJI_SEARCH_HISTORY_MAX);
  writeStorageJson(DIANJI_SEARCH_HISTORY_KEY, next);
  return next;
}

export function clearDianjiSearchHistory(): void {
  writeStorageJson(DIANJI_SEARCH_HISTORY_KEY, []);
}
