import FALLBACK_CORE_ASSET from "../assets/xuanshi/fallback_core.json";
import { resolveAssetUrl } from "../utils/assetPath";
import type {
  BookmarkItem,
  CelestialEventItem,
  CoreBundle,
  FigureItem,
  SearchHistoryEntry,
  SearchHistorySelection,
  XuanxueEventItem,
} from "./xuanshiTypes";

// 缓存单例
let cachedCoreBundle: CoreBundle | null = null;
let cachedAllFigures: FigureItem[] | null = null;
let cachedAllEvents: XuanxueEventItem[] | null = null;
let cachedAllCelestial: CelestialEventItem[] | null = null;
let cachedFigureBioMap: Record<string, FigureItem> | null = null;

const LS_BOOKMARKS_KEY = "horosa.xuanshi.bookmarks.v1";
const LS_SEARCH_HISTORY_KEY = "horosa.xuanshi.history.v1";

/** 计数展示：只有有限数字才格式化，缺失/非法一律「—」（配合离线兜底提示条）。 */
export function formatCount(n: unknown): string {
  if (n === null || n === undefined || n === "") return "—";
  const v = typeof n === "number" ? n : Number(n);
  if (!Number.isFinite(v)) return "—";
  return v.toLocaleString();
}

let xuanshiFallbackActive = false;
function markXuanshiFallback(): void {
  xuanshiFallbackActive = true;
}
export function isXuanshiFallbackActive(): boolean {
  return xuanshiFallbackActive;
}
export function resetXuanshiFallbackCache(): void {
  xuanshiFallbackActive = false;
  cachedCoreBundle = null;
  cachedAllFigures = null;
  cachedAllEvents = null;
  cachedAllCelestial = null;
  allEventsPromise = null;
}

// 基础回退数据，保障完全断网或无服务时无缝渲染
export const FALLBACK_CORE: CoreBundle = FALLBACK_CORE_ASSET as unknown as CoreBundle;

// 读取核心数据
export async function getCoreBundle(): Promise<CoreBundle> {
  if (cachedCoreBundle) return cachedCoreBundle;
  try {
    const res = await fetch(resolveAssetUrl("data/xuanshi/xuanshi_core.json"));
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as CoreBundle;
    cachedCoreBundle = data;
    return data;
  } catch {
    markXuanshiFallback();
    cachedCoreBundle = FALLBACK_CORE;
    return FALLBACK_CORE;
  }
}

// 惰性加载全量宗师名录 (3,469位)
export async function getAllFigures(): Promise<FigureItem[]> {
  if (cachedAllFigures) return cachedAllFigures;
  try {
    const res = await fetch(resolveAssetUrl("data/xuanshi/all_figures.json"));
    if (res.ok) {
      cachedAllFigures = (await res.json()) as FigureItem[];
      return cachedAllFigures;
    }
  } catch {}
  markXuanshiFallback();
  const core = await getCoreBundle();
  return core.top_figures;
}

let allEventsPromise: Promise<XuanxueEventItem[]> | null = null;

// 惰性加载全量玄学事件 (7,921条)
export async function getAllEvents(): Promise<XuanxueEventItem[]> {
  if (cachedAllEvents) return cachedAllEvents;
  if (allEventsPromise) return allEventsPromise;
  allEventsPromise = (async () => {
    try {
      const res = await fetch(resolveAssetUrl("data/xuanshi/all_events.json"));
      if (res.ok) {
        cachedAllEvents = (await res.json()) as XuanxueEventItem[];
        return cachedAllEvents;
      }
    } catch {}
    markXuanshiFallback();
    const core = await getCoreBundle();
    cachedAllEvents = core.featured_events || [];
    return cachedAllEvents;
  })();
  return allEventsPromise;
}

// 惰性加载全量历代天象记录 (27,196条)
export async function getAllCelestial(): Promise<CelestialEventItem[]> {
  if (cachedAllCelestial) return cachedAllCelestial;
  try {
    const res = await fetch(resolveAssetUrl("data/xuanshi/all_celestial.json"));
    if (res.ok) {
      cachedAllCelestial = (await res.json()) as CelestialEventItem[];
      return cachedAllCelestial;
    }
  } catch {}
  markXuanshiFallback();
  const core = await getCoreBundle();
  return core.featured_celestial;
}

type FigureRelatedAsset = {
  events: Record<string, XuanxueEventItem>;
  related: Record<string, Array<string | [string, string]>>;
};
let cachedFigureRelated: FigureRelatedAsset | null = null;
let figureRelatedPromise: Promise<FigureRelatedAsset | null> | null = null;

function loadFigureRelated(): Promise<FigureRelatedAsset | null> {
  if (cachedFigureRelated) return Promise.resolve(cachedFigureRelated);
  if (figureRelatedPromise) return figureRelatedPromise;
  figureRelatedPromise = (async () => {
    try {
      const res = await fetch(resolveAssetUrl("data/xuanshi/figure_related_events.json"));
      if (res.ok) {
        const data = (await res.json()) as Partial<FigureRelatedAsset> | null;
        if (data && data.events && data.related) {
          cachedFigureRelated = { events: data.events, related: data.related };
          return cachedFigureRelated;
        }
      }
    } catch {}
    return null;
  })();
  return figureRelatedPromise;
}

/** 按 related 顺序展开 events 去重表；数组项 [ref, note] 覆盖标题（meta 无 title 的那 86 个 ref）。 */
function buildRelatedEvents(asset: FigureRelatedAsset | null, slug: string): XuanxueEventItem[] {
  if (!asset) return [];
  const list = asset.related[slug];
  if (!Array.isArray(list)) return [];
  return list.map((entry) => {
    const ref = Array.isArray(entry) ? entry[0] : entry;
    const base = asset.events[ref];
    if (!base) return { event_id: ref, tradition: "正史", title: "" };
    if (Array.isArray(entry)) {
      return { ...base, title: entry[1] || base.title };
    }
    return { ...base };
  });
}

// 按 slug 提取某位人物的详尽列传
export async function getFigureDetail(slug: string): Promise<FigureItem | null> {
  if (!slug) return null;
  const relatedPromise = loadFigureRelated();
  if (!cachedFigureBioMap) {
    try {
      const res = await fetch(resolveAssetUrl("data/xuanshi/figures_full.json"));
      if (res.ok) {
        cachedFigureBioMap = (await res.json()) as Record<string, FigureItem>;
      }
    } catch {}
  }
  const relatedAsset = await relatedPromise;
  const attach = (entry: FigureItem | undefined | null): FigureItem | null => {
    if (!entry) return null;
    const relSlug = entry.slug || slug;
    return { ...entry, related_events: buildRelatedEvents(relatedAsset, relSlug) };
  };
  if (cachedFigureBioMap) {
    if (cachedFigureBioMap[slug]) {
      return attach(cachedFigureBioMap[slug]);
    }
    const withPrefix = slug.startsWith("fig-") ? slug : `fig-${slug}`;
    if (cachedFigureBioMap[withPrefix]) {
      return attach(cachedFigureBioMap[withPrefix]);
    }
    const withoutPrefix = slug.startsWith("fig-") ? slug.replace(/^fig-/, "") : slug;
    if (cachedFigureBioMap[withoutPrefix]) {
      return attach(cachedFigureBioMap[withoutPrefix]);
    }
    for (const key of Object.keys(cachedFigureBioMap)) {
      if (cachedFigureBioMap[key].name === slug) {
        return attach(cachedFigureBioMap[key]);
      }
    }
  }
  const core = await getCoreBundle();
  const foundInCore = core.top_figures.find((f) => f.slug === slug || f.slug === `fig-${slug}` || f.name === slug);
  return attach(foundInCore || null);
}

// 收藏夹管理 (私藏)
export function getBookmarks(): BookmarkItem[] {
  try {
    const raw = localStorage.getItem(LS_BOOKMARKS_KEY);
    return raw ? (JSON.parse(raw) as BookmarkItem[]) : [];
  } catch {
    return [];
  }
}

export function saveBookmark(bm: BookmarkItem): void {
  try {
    const list = getBookmarks().filter((b) => !(b.kind === bm.kind && b.ref === bm.ref));
    list.unshift({ ...bm, ts: Date.now() });
    localStorage.setItem(LS_BOOKMARKS_KEY, JSON.stringify(list.slice(0, 100)));
  } catch {}
}

export function removeBookmark(kind: string, ref: string): void {
  try {
    const list = getBookmarks().filter((b) => !(b.kind === kind && b.ref === ref));
    localStorage.setItem(LS_BOOKMARKS_KEY, JSON.stringify(list));
  } catch {}
}

export function isBookmarked(kind: string, ref: string): boolean {
  return getBookmarks().some((b) => b.kind === kind && b.ref === ref);
}

// 近探搜索历史
export function getSearchHistory(): SearchHistoryEntry[] {
  try {
    const raw = localStorage.getItem(LS_SEARCH_HISTORY_KEY);
    return raw ? (JSON.parse(raw) as SearchHistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export function pushSearchHistory(
  qOrEntry: string | SearchHistoryEntry,
  sel?: SearchHistorySelection | null,
): void {
  const targetQ = (typeof qOrEntry === "string" ? qOrEntry : qOrEntry.q || "").trim();
  if (!targetQ && (!sel || !sel.q)) return;
  const qStr = targetQ || (sel?.q || "").trim();
  if (!qStr) return;
  try {
    const list = getSearchHistory().filter((h) => h.q !== qStr);
    const entry: SearchHistoryEntry =
      typeof qOrEntry === "object"
        ? { ...qOrEntry, q: qStr, ts: Date.now() }
        : { q: qStr, ts: Date.now() };
    if (sel && typeof sel === "object") {
      entry.sel = {
        tradition: sel.tradition || "",
        q: qStr,
        dynasty: Array.isArray(sel.dynasty) ? sel.dynasty : [],
        technique: Array.isArray(sel.technique) ? sel.technique : [],
        history: Array.isArray(sel.history) ? sel.history : [],
        evidence: sel.evidence || "",
      };
    }
    list.unshift(entry);
    localStorage.setItem(LS_SEARCH_HISTORY_KEY, JSON.stringify(list.slice(0, 20)));
  } catch {}
}

export function clearSearchHistory(): void {
  try {
    localStorage.removeItem(LS_SEARCH_HISTORY_KEY);
  } catch {}
}

export function searchHistoryFacetHint(h?: Partial<SearchHistoryEntry> | null): string {
  const sel = h && h.sel;
  if (!sel) return "";
  const parts: string[] = [];
  if (sel.tradition && sel.tradition !== "正史") parts.push(sel.tradition);
  const dims =
    (["dynasty", "technique", "history"] as const).reduce((n, k) => n + ((sel[k] || []).length), 0) +
    (sel.evidence ? 1 : 0);
  if (dims) parts.push(`${dims} 维`);
  return parts.join(" · ");
}
