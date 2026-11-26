import type { UserProfile } from "../profile/profileManager";
import FALLBACK_PERSONS_GRAPH from "../assets/persons_graph.json";
// 兜底资产由 scripts/generate-xuanshi-fallback-assets.cjs 从随包真实库 public/data/xuanshi/*.json 派生
// （规则见 src/xuanshi/fallbackDerive.js，验收见 tests/xuanshi-fallback-honest.test.ts）：
// 每一条数值都逐字来自真实库，绝不手写。此前手写子集曾与真实库不符（histories_count 36 vs 177、
// 西安 580/108.93/34.27 vs 真实 610/108.95/34.34），后端不可用时用户看到的是编造数字。
import FALLBACK_CORE_ASSET from "../assets/xuanshi/fallback_core.json";
import FALLBACK_MAP_POINTS_ASSET from "../assets/xuanshi/fallback_map_points.json";
import FALLBACK_TIMELINE_ASSET from "../assets/xuanshi/fallback_timeline.json";
import FALLBACK_FACETS_ASSET from "../assets/xuanshi/fallback_facets.json";
import { resolveChartDate } from "./xuanshiDate";
import { resolveAssetUrl } from "../utils/assetPath";

export interface XuanShiSummary {
  counts: {
    xuanxue_events: number;
    celestial_events: number;
    map_points: number;
    figures_total: number;
    stories_count: number;
    techniques_count: number;
    dynasties_count: number;
    celestial_terms_count: number;
    histories_count: number;
  };
  events_by_tradition: Record<string, number>;
  histories: string[];
}

export interface TechniqueItem {
  id: number;
  slug: string;
  name: string;
  pinyin: string;
  alt_names?: string;
  category: string;
  one_liner: string;
  body_md: string;
  cover_icon: string;
  accent_color: string;
}

export interface CelestialTermItem {
  id: number;
  slug: string;
  name: string;
  alt_names?: string;
  one_liner: string;
  body_md: string;
  cover_icon: string;
  accent_color: string;
  catalog_omen_canonical: string;
}

export interface DynastyItem {
  id: number;
  slug: string;
  name: string;
  span_start: number;
  span_end: number;
  one_liner: string;
  body_md: string;
  cover_icon: string;
  accent_color: string;
  catalog_macro: string;
}

export interface StoryItem {
  id: number;
  slug: string;
  title: string;
  subtitle?: string;
  summary: string;
  body_md: string;
  cover_icon: string;
  accent_color: string;
  channel_id: number;
  primary_figure_slug?: string;
  primary_technique_slug?: string;
  dynasty?: string;
  period_label?: string;
  reading_minutes?: number;
}

export interface FigureItem {
  id: number;
  slug: string;
  name: string;
  pinyin?: string;
  alt_names?: string;
  dynasty?: string;
  birth_year?: number | null;
  death_year?: number | null;
  one_liner?: string;
  biography_md?: string;
  biography_html?: string;
  cover_icon?: string;
  accent_color?: string;
  catalog_tag_value?: string;
  status?: string;
  has_bio?: boolean;
  related_events?: XuanxueEventItem[];
  links?: any[];
  stories?: any[];
  _err?: string;
}

export interface XuanxueEventItem {
  event_id: string;
  tradition: string; // 正史 | 野载
  history?: string; // 史记 | 汉书...
  volume_no?: string;
  volume?: string;
  citation?: string;
  title: string;
  period?: string;
  region?: string;
  dynasty?: string;
  operators?: string;
  consultants?: string;
  targets?: string;
  techniques?: string;
  trigger?: string;
  procedure?: string;
  outcome?: string;
  evidence?: string; // 高 | 中 | 低
  original_text?: string;
  modern_text?: string;
  dianjing?: string;
  mifa?: string;
  reading?: string;
  version_risk?: string;
  reliability_note?: string;
  cross_ref?: string;
  corpus?: string;
  genre?: string;
  paragraph_no?: number | null;
  same_dyn?: any[];
  same_hist?: any[];
  related?: any[];
}

export interface CelestialEventItem {
  event_id: string;
  history?: string;
  volume_no?: string;
  citation?: string;
  date_phrase?: string;
  era?: string;
  year?: number | string;
  dynasty?: string;
  omen?: string;
  subject?: string;
  action?: string;
  target?: string;
  original?: string;
  modern?: string;
  modern_date?: string;
  modern_date_disp?: string;
  modern_precision?: string;
  interpretation?: string;
  has_crosswalk?: boolean | number | string;
  julian_date?: string;
}

export interface DailyPickItem {
  date_key: string;
  pick_kind: string;
  pick_ref: string;
  title: string;
  blurb?: string;
  note?: string;
}

export interface CoreBundle {
  summary: XuanShiSummary;
  techniques: TechniqueItem[];
  celestial_terms: CelestialTermItem[];
  dynasty_terms: DynastyItem[];
  stories: StoryItem[];
  daily_picks: DailyPickItem[];
  daily_pick?: DailyPickItem;
  top_figures: FigureItem[];
  featured_events: XuanxueEventItem[];
  featured_celestial: CelestialEventItem[];
}

export interface BookmarkItem {
  kind: "figure" | "event" | "celestial" | "story" | "technique" | "dynasty";
  ref: string;
  title: string;
  subtitle?: string;
  ts: number;
}

export interface SearchHistoryEntry {
  q: string;
  tradition?: string;
  dynasty?: string;
  ts: number;
  sel?: {
    tradition?: string;
    q?: string;
    dynasty?: string[];
    technique?: string[];
    history?: string[];
    evidence?: string;
  };
}

// 朝代都城坐标表（联动排盘使用）
export const DYNASTY_CAPITALS: Record<string, [number, number, string]> = {
  西周: [108.9, 34.27, "镐京"],
  春秋: [112.45, 34.62, "洛邑"],
  战国: [112.45, 34.62, "洛邑"],
  秦: [108.9, 34.27, "咸阳"],
  西汉: [108.9, 34.27, "长安"],
  新莽: [108.9, 34.27, "长安"],
  东汉: [112.45, 34.62, "洛阳"],
  三国: [112.45, 34.62, "洛阳"],
  西晋: [112.45, 34.62, "洛阳"],
  东晋: [118.8, 32.06, "建康"],
  十六国: [112.45, 34.62, "中原"],
  南朝: [118.8, 32.06, "建康"],
  北朝: [112.45, 34.62, "洛阳"],
  隋: [108.9, 34.27, "大兴"],
  唐: [108.9, 34.27, "长安"],
  五代: [114.3, 34.8, "开封"],
  北宋: [114.3, 34.8, "开封"],
  南宋: [120.15, 30.27, "临安"],
  辽: [116.4, 39.9, "燕京"],
  金: [116.4, 39.9, "中都"],
  元: [116.4, 39.9, "大都"],
  明: [116.4, 39.9, "北京"],
  清: [116.4, 39.9, "北京"],
};

export function getCapitalForYear(y: number): [number, number, string] {
  if (y < -256) return [112.45, 34.62, "洛邑"];
  if (y < 25) return [108.9, 34.27, "长安"];
  if (y < 589) return [112.45, 34.62, "洛阳"];
  if (y < 907) return [108.9, 34.27, "长安"];
  if (y < 1127) return [114.3, 34.8, "开封"];
  if (y < 1279) return [120.15, 30.27, "临安"];
  return [116.4, 39.9, "北京"];
}

// 缓存单例
let cachedCoreBundle: CoreBundle | null = null;
let cachedAllFigures: FigureItem[] | null = null;
let cachedAllEvents: XuanxueEventItem[] | null = null;
let cachedAllCelestial: CelestialEventItem[] | null = null;
let cachedFigureBioMap: Record<string, FigureItem> | null = null;

const LS_BOOKMARKS_KEY = "horosa.xuanshi.bookmarks.v1";
const LS_SEARCH_HISTORY_KEY = "horosa.xuanshi.history.v1";

// 离线兜底（核心数据集加载失败时启用）：内容为随包真实数据的子集，
// 但列表不完整、计数可能滞后——函数 isXuanshiFallbackActive() 用于让界面显式提示，
// 绝不静默把兜底数据当作完整数据集展示。
/** 计数展示：只有有限数字才格式化，缺失/非法一律「—」（配合离线兜底提示条）。 */
export function formatCount(n: unknown): string {
  if (n === null || n === undefined || n === "") return "—";
  const v = typeof n === "number" ? n : Number(n);
  if (!Number.isFinite(v)) return "—";
  return v.toLocaleString();
}

let xuanshiFallbackActive = false;
export function markXuanshiFallback(): void {
  xuanshiFallbackActive = true;
}
export function isXuanshiFallbackActive(): boolean {
  return xuanshiFallbackActive;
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
      cachedAllFigures = await res.json();
      return cachedAllFigures!;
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
        cachedAllEvents = await res.json();
        return cachedAllEvents!;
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
      cachedAllCelestial = await res.json();
      return cachedAllCelestial!;
    }
  } catch {}
  markXuanshiFallback();
  const core = await getCoreBundle();
  return core.featured_celestial;
}

// 「人物列传 → 相关玄学事件」资产（editorial.figure_related_events 同构，抽取见
// scripts/extract-xuanshi-figure-related.cjs）。events 按 event_id 去重，related 为 slug → 引用列表：
// 有 meta.title 的存 "REF" 字符串，86 个 meta 无标题的存 ["REF", note]（标题随 figure_link 的 note，
// 原版回退链 meta.title → note → 「未命名事件」）。
type FigureRelatedAsset = {
  events: Record<string, any>;
  related: Record<string, (string | [string, string])[]>;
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
        const data = await res.json();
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
function buildRelatedEvents(asset: FigureRelatedAsset | null, slug: string): any[] {
  if (!asset) return [];
  const list = asset.related[slug];
  if (!Array.isArray(list)) return [];
  return list.map((entry) => {
    const ref = Array.isArray(entry) ? entry[0] : entry;
    const base = asset.events[ref];
    if (!base) return { event_id: ref };
    if (Array.isArray(entry)) {
      return { ...base, title: entry[1] || base.title };
    }
    return { ...base };
  });
}

// 按 slug 提取某位人物的详尽列传
export async function getFigureDetail(slug: string): Promise<FigureItem | null> {
  if (!slug) return null;
  const relatedPromise = loadFigureRelated(); // 与名录并行取，齐后合并
  if (!cachedFigureBioMap) {
    try {
      const res = await fetch(resolveAssetUrl("data/xuanshi/figures_full.json"));
      if (res.ok) {
        cachedFigureBioMap = await res.json();
      }
    } catch {}
  }
  const relatedAsset = await relatedPromise;
  const attach = (entry: FigureItem | undefined | null): FigureItem | null => {
    if (!entry) return null;
    const relSlug = (entry as any).slug || slug;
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
    // 按姓名在缓存中查找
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
    return raw ? JSON.parse(raw) : [];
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
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function pushSearchHistory(qOrEntry: string | SearchHistoryEntry, sel?: any): void {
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

export function searchHistoryFacetHint(h: any): string {
  const sel = h && h.sel;
  if (!sel) return "";
  const parts: string[] = [];
  if (sel.tradition && sel.tradition !== "正史") parts.push(sel.tradition);
  const dims =
    ["dynasty", "technique", "history"].reduce((n, k) => n + ((sel[k] || []).length), 0) +
    (sel.evidence ? 1 : 0);
  if (dims) parts.push(`${dims} 维`);
  return parts.join(" · ");
}

/**
 * 经度 → 地方平时时区串 '±HH:MM'（原版 XuanShiMain.lmtZoneOfLon 同口径）。
 * 史料时代无标准时区：排盘时区取都城地方平时，不用现代 +08:00 冒充。
 */
export function lmtZoneOfLon(lon: number): string {
  if (!Number.isFinite(lon)) return "+00:00";
  const totalMin = Math.round(lon * 4);
  const sign = totalMin < 0 ? "-" : "+";
  const abs = Math.abs(totalMin);
  return `${sign}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
}

function datePartsOf(md: string): { y: number; date: string } | null {
  const m = /^(-?\d{1,5})-(\d{1,2})-(\d{1,2})/.exec(`${md || ""}`);
  if (!m) return null;
  const y = parseInt(m[1], 10);
  if (!Number.isFinite(y)) return null;
  return { y, date: `${m[1].startsWith("-") ? "-" : ""}${String(Math.abs(y)).padStart(4, "0")}-${String(m[2]).padStart(2, "0")}-${String(m[3]).padStart(2, "0")}` };
}

/**
 * 玄学事件 → 排盘档案。只认真实日期依据（modern_date / year，经 resolveChartDate 归一）；
 * 本地 all_events 无日期字段 → 返回 null，调用方隐藏「排此时」并显式未取数，绝不按朝代猜。
 */
export function convertEventToProfile(ev: XuanxueEventItem): UserProfile | null {
  const rd = resolveChartDate(ev);
  if (!rd) return null;
  const parts = datePartsOf(rd.md);
  if (!parts) return null;
  const cap = DYNASTY_CAPITALS[ev.dynasty || ""] || getCapitalForYear(parts.y);

  return {
    id: `xuanshi-ev-${ev.event_id}`,
    name: `玄学史·${String(ev.title || ev.event_id).slice(0, 12)}`,
    gender: "male",
    category: "重大玄学事件",
    date: parts.date,
    time: "12:00:00",
    zone: lmtZoneOfLon(cap[0]),
    longitude: cap[0],
    latitude: cap[1],
    cityName: `${cap[2]} (${ev.dynasty || "历史都城"})`,
    notes: `《${ev.history || ""}》· ${ev.trigger || ev.title} · 日期依据：${rd.disp}${rd.note ? `（${rd.note}）` : ""} [中国玄学史·玄学万象]`,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

/**
 * 历代天象 → 排盘档案。只认真实 modern_date/year（经 resolveChartDate 归一）；
 * 无日期返回 null，调用方隐藏排盘并显式未取数（不再默认 1054-07-04）。
 */
export function convertCelestialToProfile(ce: CelestialEventItem): UserProfile | null {
  const rd = resolveChartDate(ce);
  if (!rd) return null;
  const parts = datePartsOf(rd.md);
  if (!parts) return null;
  const cap = DYNASTY_CAPITALS[ce.dynasty || ""] || getCapitalForYear(parts.y);

  return {
    id: `xuanshi-cel-${ce.event_id}`,
    name: `天象·${ce.date_phrase || ce.omen || "古天文"}`,
    gender: "male",
    category: "历代天象记录",
    date: parts.date,
    time: "12:00:00",
    zone: lmtZoneOfLon(cap[0]),
    longitude: cap[0],
    latitude: cap[1],
    cityName: `${cap[2]} (${ce.dynasty || "古代都城"})`,
    notes: `${ce.citation || ""} · ${ce.original || ""} · 日期依据：${rd.disp}${rd.note ? `（${rd.note}）` : ""} [中国玄学史·星象大典]`,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

// -------------------------------------------------------------
// 地理地图、人物关系图谱、时间轴、十年时序与多维检索扩展接口
// -------------------------------------------------------------

export interface MapPointItem {
  modern: string;
  lng: number;
  lat: number;
  lon?: number;
  count: number;
  events_count?: number;
  count_all?: number;
  ancient_names: string[];
  dynasties?: string[];
  by_period: Record<string, number>;
  by_history: Record<string, number>;
}

export interface MapData {
  points: MapPointItem[];
  total: number;
  /** Offline metadata. Null means only a bundled excerpt was available. */
  all_total?: number | null;
}

export interface PersonNodeItem {
  id: string;
  weight: number;
  name?: string;
  dynasty?: string;
  count?: number;
}

export interface PersonEdgeItem {
  source: string;
  target: string;
  weight: number;
}

export interface PersonsGraphData {
  nodes: PersonNodeItem[];
  edges: PersonEdgeItem[];
  count: number;
  edgeCount: number;
  partial?: true;
}

export interface TimelineSeriesItem {
  macro: string;
  sort_order?: number;
  span_start: number;
  span_end: number;
  total: number;
}

export interface TimelineData {
  total: number;
  classified: number;
  unclassified: number;
  series: TimelineSeriesItem[];
  matrix: Record<string, any>[];
  top_techs: string[];
  drilldown?: XuanxueEventItem[];
}

export interface DecadeOmensData {
  decades: number[];
  series: { omen: string; name: string; data: number[] }[];
  top_omens: string[];
  omens?: string[];
}

export interface FacetOptionItem {
  value: string;
  name?: string;
  count: number;
}

export interface FacetsData {
  traditions: { key: string; label: string; count: number }[];
  options: {
    dynasty: FacetOptionItem[];
    technique: FacetOptionItem[];
    history: FacetOptionItem[];
    evidence: FacetOptionItem[];
  };
  totals: { xuanxue_events: number; corpus_paragraphs: number };
}

let cachedMapPoints: MapPointItem[] | null = null;
let mapPointsRequest: Promise<MapPointItem[] | null> | null = null;
let personsPairsRequest: Promise<PersonEdgeItem[] | null> | null = null;
let cachedTimelineData: TimelineData | null = null;
let cachedDecadeOmens: DecadeOmensData | null = null;
let cachedFacetsData: FacetsData | null = null;

export const FALLBACK_MAP_POINTS: MapPointItem[] = FALLBACK_MAP_POINTS_ASSET as unknown as MapPointItem[];

export const FALLBACK_TIMELINE: TimelineData = FALLBACK_TIMELINE_ASSET as unknown as TimelineData;

// 原版 queries._MAP_PERIOD_BUCKET：chip/桶名 → 可命中的 by_period 键集合（细朝代含其粗桶；桶名原样）
const MAP_PERIOD_BUCKET: Record<string, string> = {
  西周: "先秦两汉", 春秋: "先秦两汉", 战国: "先秦两汉", 秦: "先秦两汉", 西汉: "先秦两汉", 新莽: "先秦两汉",
  东汉: "东汉", 三国: "三国", 西晋: "两晋", 东晋: "两晋", 十六国: "南北朝", 南朝: "南北朝", 北朝: "南北朝",
  隋: "隋", 唐: "唐", 五代: "五代", 北宋: "宋", 南宋: "宋", 辽: "辽金", 金: "辽金", 西夏: "辽金",
  元: "元", 明: "明",
};

/** 原版 queries.map_period_keys：细朝代带其粗桶；坐标口径与 PC 端一致。 */
export function mapPeriodKeys(period?: unknown): string[] {
  const p = typeof period === "string" ? period.trim() : period == null ? "" : JSON.stringify(period);
  if (!p) return [];
  // 原版是 set（桶名与细名相同时去重，如「唐」→ {"唐"}）
  const keys = new Set<string>([p]);
  if (Object.hasOwn(MAP_PERIOD_BUCKET, p)) keys.add(MAP_PERIOD_BUCKET[p]);
  return Array.from(keys);
}

function toMapPoint({ modern, lng, lat, count, ancient_names, by_period, by_history }: MapPointItem): MapPointItem {
  return { modern, lng, lat, count, count_all: count, ancient_names, by_period, by_history };
}

async function loadMapPoints() {
  if (cachedMapPoints) return cachedMapPoints;
  mapPointsRequest ??= (async () => {
    const response = await fetch(resolveAssetUrl("data/xuanshi/map_points.json"));
    if (!response.ok) return null;
    const { points, total } = await response.json();
    if (!Array.isArray(points) || !points.length || points.length !== total) return null;
    cachedMapPoints = points.map(toMapPoint);
    return cachedMapPoints;
  })().catch(() => null).finally(() => { mapPointsRequest = null; });
  return await mapPointsRequest;
}

export async function getMapData(period?: unknown): Promise<MapData & { all_total: number | null }> {
  const full = await loadMapPoints();
  const all = full ?? FALLBACK_MAP_POINTS.map(toMapPoint);
  const allTotal = full?.length ?? null;
  const want = mapPeriodKeys(period);
  if (!want.length) {
    return { points: all, total: all.length, all_total: allTotal };
  }
  // 原版 queries.map_points 口径（Q-483/T-445）：
  // ① 细朝代含其粗桶（北宋→{北宋,宋}）；② count = 该期计数（多命中键取最大值——
  // 桶与细名是同一批事件的两种计数，相加会重复）；③ count_all 保留全时期总数供对照。
  // 此前只做 by_period[period] 精确匹配 → 北宋/南宋/十六国等细朝代整盘为空。
  const filtered = all
    .filter((p) => p.by_period && want.some((k) => Number(p.by_period[k] || 0) > 0))
    .map((p) => {
      const cntAll = p.count;
      const cnt = Math.max(...want.map((k) => Number(p.by_period[k] || 0)));
      return { ...p, count: cnt, count_all: cntAll };
    })
    .sort((a, b) => b.count - a.count);

  return { points: filtered, total: filtered.length, all_total: allTotal };
}

// 人物共现图 —— 1:1 复刻原版后端 editorial.figure_cooccurrence_graph(limit_nodes, min_weight)
// （webxuanshisrv.py 的 persons_graph 端点实际调用它，见 astrostudy/xuanshi/editorial.py:30）：
//   · deg[名] = 「通过 min_weight 门槛的边」权重之和（先按门槛滤边，再算度）
//   · top = 按 deg 降序取前 top_n（并列时保持共现对表内先出现者在前 —— SQLite ORDER BY w DESC 行序）
//   · edges = 两端都在 top 的边（保持 w DESC 顺序）
//   · nodes = **仅出现在边里的节点**，按 (-deg, 名) 排序；无共现边的节点不进图
// 此前端上读的是「w>=2、截断 120」的一次性切图再整体切片：默认 (3,100) 时多出 38 个孤立节点、
// 少 26 条边（70 vs 96），度数还与门槛口径不符（deg 按 w>=2 计）。改为消费全量共现对
// （scripts/extract-xuanshi-persons-pairs.cjs 从原版 editorial.sqlite 抽取），端上逐级实算。
// 金标见 tests/xuanshi-persons-graph-parity.test.ts。
function loadPersonsPairs(): Promise<PersonEdgeItem[] | null> {
  personsPairsRequest ??= (async () => {
    try {
      const res = await fetch(resolveAssetUrl("data/xuanshi/persons_pairs.json"));
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.pairs) && data.pairs.length > 0) return data.pairs as PersonEdgeItem[];
      }
    } catch {}
    return null;
  })().then(pairs => {
    if (!pairs) personsPairsRequest = null;
    return pairs;
  });
  return personsPairsRequest;
}

export async function getPersonsGraph(minWeight: number = 2, topN: number = 80): Promise<PersonsGraphData> {
  const pairs = await loadPersonsPairs();
  // 内置样本仅收录默认图谱中的边，按可用的边重算，并显式标注数据范围。
  const rows = (pairs ?? FALLBACK_PERSONS_GRAPH.edges).filter(edge => edge.weight >= minWeight);
  const degree = new Map<string, number>();
  for (const { source, target, weight } of rows) {
    degree.set(source, (degree.get(source) ?? 0) + weight);
    degree.set(target, (degree.get(target) ?? 0) + weight);
  }
  const top = new Set([...degree]
    .sort(([, left], [, right]) => right - left)
    .slice(0, topN).map(([name]) => name));
  const edges = rows.filter(edge => top.has(edge.source) && top.has(edge.target)).map(edge => ({ ...edge }));
  const used = new Set(edges.flatMap(edge => [edge.source, edge.target]));
  const nodes = [...used].map(id => ({ id, weight: degree.get(id)! }))
    .sort((left, right) => right.weight - left.weight || (left.id < right.id ? -1 : left.id > right.id ? 1 : 0));
  return { nodes, edges, count: nodes.length, edgeCount: edges.length, ...(!pairs && { partial: true }) };
}

// 60+ 条子字符串 → macro 的人工映射；命中第一个即停（1:1 对齐 period.py _MICRO_TO_MACRO）
export const MICRO_TO_MACRO: [string, string][] = [
  // 唐
  ["武德", "唐"], ["贞观", "唐"], ["永徽", "唐"], ["总章", "唐"],
  ["仪凤", "唐"], ["永淳", "唐"], ["文明", "唐"], ["垂拱", "唐"],
  ["永昌", "唐"], ["载初", "唐"], ["天授", "唐"], ["如意", "唐"],
  ["长寿", "唐"], ["延载", "唐"], ["证圣", "唐"], ["天册", "唐"],
  ["万岁", "唐"], ["神功", "唐"], ["圣历", "唐"], ["久视", "唐"],
  ["大足", "唐"], ["长安", "唐"], ["神龙", "唐"], ["景龙", "唐"],
  ["唐隆", "唐"], ["景云", "唐"], ["太极", "唐"], ["延和", "唐"],
  ["先天", "唐"], ["开元", "唐"], ["天宝", "唐"], ["至德", "唐"],
  ["乾元", "唐"], ["上元", "唐"], ["宝应", "唐"], ["广德", "唐"],
  ["永泰", "唐"], ["大历", "唐"], ["建中", "唐"], ["兴元", "唐"],
  ["贞元", "唐"], ["永贞", "唐"], ["元和", "唐"], ["长庆", "唐"],
  ["宝历", "唐"], ["大和", "唐"], ["开成", "唐"], ["会昌", "唐"],
  ["大中", "唐"], ["咸通", "唐"], ["乾符", "唐"], ["广明", "唐"],
  ["中和", "唐"], ["光启", "唐"], ["文德", "唐"], ["龙纪", "唐"],
  ["大顺", "唐"], ["景福", "唐"], ["乾宁", "唐"], ["光化", "唐"],
  ["天复", "唐"], ["天祐", "唐"], ["天宝末", "唐"],
  ["唐", "唐"], ["唐代", "唐"], ["唐初", "唐"], ["唐末", "唐"],
  // 五代
  ["后梁", "五代"], ["后唐", "五代"], ["后晋", "五代"], ["后汉", "五代"],
  ["后周", "五代"], ["五代", "五代"],
  // 宋
  ["徽宗", "北宋"], ["钦宗", "北宋"], ["神宗", "北宋"], ["哲宗", "北宋"],
  ["宋初", "北宋"], ["北宋", "北宋"], ["徽宗朝", "北宋"],
  ["高宗", "南宋"], ["孝宗", "南宋"], ["宁宗", "南宋"], ["理宗", "南宋"],
  ["度宗", "南宋"], ["南宋", "南宋"],
  ["宋", "北宋"], ["宋代", "北宋"],
  // 辽金元
  ["辽", "辽"], ["金", "金"], ["元", "元"], ["元代", "元"], ["元廷", "元"],
  // 明
  ["洪武", "明"], ["建文", "明"], ["永乐", "明"], ["洪熙", "明"],
  ["宣德", "明"], ["正统", "明"], ["景泰", "明"], ["天顺", "明"],
  ["成化", "明"], ["弘治", "明"], ["正德", "明"], ["嘉靖", "明"],
  ["隆庆", "明"], ["万历", "明"], ["泰昌", "明"], ["天启", "明"],
  ["崇祯", "明"], ["明初", "明"], ["明末", "明"], ["明代", "明"], ["明", "明"],
  // 隋
  ["隋文帝", "隋"], ["隋炀帝", "隋"], ["开皇", "隋"], ["大业", "隋"],
  ["隋", "隋"],
  // 南北朝
  ["北魏", "北朝"], ["东魏", "北朝"], ["西魏", "北朝"], ["北齐", "北朝"],
  ["北周", "北朝"],
  ["刘宋", "南朝"], ["萧齐", "南朝"], ["南齐", "南朝"], ["萧梁", "南朝"],
  ["陈朝", "南朝"], ["南朝", "南朝"],
  // 晋
  ["西晋", "西晋"], ["东晋", "东晋"], ["晋", "西晋"],
  // 三国
  ["曹魏", "三国"], ["孙吴", "三国"], ["东吴", "三国"], ["蜀汉", "三国"],
  ["三国", "三国"],
  // 十六国
  ["前秦", "十六国"], ["后赵", "十六国"], ["前赵", "十六国"],
  ["十六国", "十六国"],
  // 汉
  ["西汉武帝", "西汉"], ["武帝", "西汉"], ["汉武帝", "西汉"],
  ["西汉", "西汉"], ["前汉", "西汉"],
  ["新莽", "新莽"], ["王莽", "新莽"],
  ["东汉", "东汉"], ["后汉", "东汉"],
  ["汉", "西汉"],
  // 秦
  ["秦末", "秦"], ["秦", "秦"],
  // 战国
  ["战国", "战国"],
  // 春秋
  ["春秋", "春秋"],
  // 西周
  ["西周", "西周"], ["周", "西周"],
];

export function classifyPeriodToMacro(period?: string | null, dynasty?: string | null): string | null {
  const probe = (s?: string | null) => {
    if (!s) return null;
    const str = s.trim();
    for (const [needle, macro] of MICRO_TO_MACRO) {
      if (str.includes(needle)) return macro;
    }
    return null;
  };
  return probe(period) || probe(dynasty);
}

export async function getTimelineDrilldown(macro: string, limit: number = 80): Promise<XuanxueEventItem[]> {
  if (!macro) return [];
  const allEvents = await getAllEvents();
  // 1:1 对齐 upstream queries.timeline_drilldown：
  //   `SELECT {_XX_COLS} FROM xuanxue_event ORDER BY event_id` → 逐行 _period_spec 归类取前 limit。
  // SQLite 文本排序 = 二进制（字典）序；库内 event_id 全为 ASCII，JS 字符串比较等价。
  const ordered = [...allEvents].sort((a, b) =>
    a.event_id < b.event_id ? -1 : a.event_id > b.event_id ? 1 : 0,
  );
  const out: XuanxueEventItem[] = [];
  for (const e of ordered) {
    const m = classifyPeriodToMacro(e.period, e.dynasty);
    if (m === macro) {
      // 后端 period 回退链 `period or dynasty or macro`（drill 行 chip 显示用）
      out.push({ ...e, period: e.period || e.dynasty || macro });
      if (out.length >= limit) break;
    }
  }
  return out;
}

export async function getTimelineData(macro?: string, limit: number = 80): Promise<TimelineData> {
  if (!cachedTimelineData) {
    try {
      const res = await fetch(resolveAssetUrl("data/xuanshi/timeline_data.json"));
      if (res.ok) {
        cachedTimelineData = await res.json();
      }
    } catch {}
  }
  const base = cachedTimelineData || FALLBACK_TIMELINE;

  if (!macro) return base;

  const drilldown = await getTimelineDrilldown(macro, limit);
  return { ...base, drilldown };
}

export async function getDecadeOmensData(): Promise<DecadeOmensData> {
  if (!cachedDecadeOmens) {
    try {
      const res = await fetch(resolveAssetUrl("data/xuanshi/decade_omens.json"));
      if (res.ok) {
        cachedDecadeOmens = await res.json();
      }
    } catch {}
  }
  return cachedDecadeOmens || { decades: [], series: [], top_omens: [] };
}

let cachedCelestialSummary: any = null;

export async function getCelestialSummaryData(): Promise<any> {
  if (!cachedCelestialSummary) {
    try {
      const res = await fetch(resolveAssetUrl("data/xuanshi/celestial_summary.json"));
      if (res.ok) {
        cachedCelestialSummary = await res.json();
      }
    } catch {}
  }
  return cachedCelestialSummary;
}

export function getCachedCelestialSummary(): any | null {
  return cachedCelestialSummary;
}

export const FALLBACK_FACETS: FacetsData = FALLBACK_FACETS_ASSET as unknown as FacetsData;

export async function getFacetsData(): Promise<FacetsData> {
  if (!cachedFacetsData) {
    try {
      const res = await fetch(resolveAssetUrl("data/xuanshi/facets_data.json"));
      if (res.ok) {
        cachedFacetsData = await res.json();
      }
    } catch {}
  }
  return cachedFacetsData || FALLBACK_FACETS;
}

// 统一导出后端 WASM 与多驱动引擎 API（与 upstream services/xuanshi.js 1:1 对齐）
export {
  postXuanShi,
  postXuanShiCached,
  clearXuanShiCache,
  getBackendDriver,
  setBackendDriver,
  probePythonDaemon,
  getBackendEngineStatus,
  fetchSummary,
  fetchEvents,
  fetchEvent,
  fetchCelestial,
  fetchCelestialEvent,
  fetchDecadeOmens,
  fetchMicrochronology,
  fetchFigures,
  fetchFigure,
  fetchTechniques,
  fetchTechnique,
  fetchCelestialTerms,
  fetchCelestialTerm,
  fetchDynasties,
  fetchDynasty,
  fetchStories,
  fetchStory,
  fetchChannels,
  fetchMap,
  fetchPersonsGraph,
  fetchTimeline,
  fetchSearch,
  fetchFacets,
  fetchEventsMeta,
  fetchDaily,
  type BackendDriverMode,
  type BackendEngineStatus,
} from "./xuanshiBackendEngine";


