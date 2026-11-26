/**
 * 中国玄学史 (XuanShi) Python 后端 WASM / 本地多驱动复刻引擎
 *
 * 1:1 对齐星阙 upstream 后端服务规范：
 * - 协议对齐：astropy/websrv/webxuanshisrv.py (CherryPy / FastAPI JSON-RPC)
 * - 前端对齐：astrostudyui/src/services/xuanshi.js (postXuanShi / postXuanShiCached)
 *
 * 驱动架构 (BackendDriverMode):
 * 1. 'local-fast'   : 高性能纯本地化 TypeScript 引擎（毫秒级、0延迟、离线脱机，首选）
 * 2. 'wasm-sqlite'  : WebAssembly SQLite (SQL.js WASM) 数据库驱动内核，复刻 Python db.py 行为
 * 3. 'python-remote': 兼容模式，当前使用本地引擎
 * 4. 'tauri-rust'  : Tauri 原生 RPC，不可用时直接报错
 * 5. 'rust-service': 本机 Rust HTTP 服务，不可用时直接报错
 */

import {
  getCoreBundle,
  getAllFigures,
  getAllEvents,
  getAllCelestial,
  getFigureDetail,
  getMapData,
  getPersonsGraph,
  getTimelineData,
  getTimelineDrilldown,
  getDecadeOmensData,
  getCelestialSummaryData,
  getFacetsData,
  FALLBACK_CORE,
  FALLBACK_FACETS,
  type CoreBundle,
  type FigureItem,
  type XuanxueEventItem,
  type CelestialEventItem,
  type StoryItem,
  type TechniqueItem,
  type DynastyItem,
  type CelestialTermItem,
  type MapData,
  type PersonsGraphData,
  type TimelineData,
  type DecadeOmensData,
} from "./dataService";
import { resolveAssetUrl } from "../utils/assetPath";
import { apiOrigin } from "../platform/apiTransport";
import { ensureScriptConverter, scriptQueryVariants } from "../locale/scriptMode";
import {
  initSqliteWasm,
  executeSql,
  getWasmSqliteState,
  type SqlQueryResult,
  type WasmSqliteEngineState,
} from "./xuanshiSqliteWasm";

export type BackendDriverMode = "local-fast" | "wasm-sqlite" | "python-remote" | "tauri-rust" | "rust-service";

export interface BackendEngineStatus {
  driver: BackendDriverMode;
  pythonDaemonAvailable: boolean;
  wasmAvailable: boolean;
  rustNativeAvailable?: boolean;
  cacheSize: number;
  totalRecordsLoaded: {
    events: number;
    celestial: number;
    figures: number;
    stories: number;
    mapPoints: number;
  };
}

// 默认驱动模式：优先 local-fast 保障 0ms 启动；支持用户随时切换
let currentDriver: BackendDriverMode = "local-fast";
let pythonDaemonAlive: boolean = false;

// 幂等只读缓存（LRU 96条，与 upstream 保持一致）
const XUANSHI_CACHE_MAX = 96;
const _requestCache = new Map<string, any>();

function _cacheGet(key: string): any | undefined {
  if (!_requestCache.has(key)) return undefined;
  const val = _requestCache.get(key);
  _requestCache.delete(key);
  _requestCache.set(key, val);
  return val;
}

function _cacheSet(key: string, val: any): void {
  if (!key || val === undefined || val === null) return;
  if (_requestCache.has(key)) _requestCache.delete(key);
  _requestCache.set(key, val);
  if (_requestCache.size > XUANSHI_CACHE_MAX) {
    const firstKey = _requestCache.keys().next().value;
    if (firstKey !== undefined) _requestCache.delete(firstKey);
  }
}

// Match the reference service's q + q_any contract while keeping the original
// field set and pagination for each endpoint.  A failed dictionary load leaves
// the literal query usable; a later successful load gets a different cache key.
async function prepareQuery(payload: any): Promise<any> {
  const p = payload && typeof payload === "object" ? payload : {};
  const key = ["q", "keyword", "search_text", "query"].find(
    (name) => typeof p[name] === "string" && p[name].trim()
  );
  if (!key && !Array.isArray(p.q_any)) return p;
  await ensureScriptConverter();
  if (key !== "q" || p.q_any !== undefined) return p;
  const alts = scriptQueryVariants(p.q, { anyScript: true });
  return alts.length ? { ...p, q_any: alts } : p;
}

function queryAlternatives(payload: any, ...keys: string[]): string[] {
  const base = keys.map((key) => payload[key])
    .find((value) => typeof value === "string" && value.trim());
  const extra: string[] = Array.isArray(payload.q_any)
    ? payload.q_any.map((value: unknown) => String(value ?? "").trim())
        .filter((value: string) => value && value.length <= 200)
    : [];
  const head = typeof base === "string" ? base.trim() : (extra[0] || "");
  const generated = head && head.length <= 200
    ? scriptQueryVariants(head, { anyScript: true }) : [];
  const alternatives: string[] = [head, ...extra, ...generated]
    .filter(Boolean).map((value) => value.toLowerCase());
  return Array.from(new Set(alternatives)).slice(0, 6);
}

const matchesAnyQuery = (text: string, alternatives: string[]) =>
  alternatives.some((query) => text.toLowerCase().includes(query));

export function clearXuanShiCache(): void {
  _requestCache.clear();
  cachedEditorialStats = null;
  cachedEventFacets = null;
}

export function getBackendDriver(): BackendDriverMode {
  return currentDriver;
}

export function setBackendDriver(driver: BackendDriverMode): void {
  currentDriver = driver;
}

/**
 * 探测本地 Python 守护进程 (127.0.0.1:8899) 是否在线
 * 全端客户端已统一只使用本地引擎，禁用外部网络轮询探活，直接返回 false
 */
export async function probePythonDaemon(_timeoutMs = 1500): Promise<boolean> {
  pythonDaemonAlive = false;
  return false;
}

/**
 * 获取当前后端引擎全景运行指标
 */
export async function getBackendEngineStatus(): Promise<BackendEngineStatus> {
  const core = await getCoreBundle();
  let rustAvailable = false;
  try {
    const { isTauri } = await import("../platform/tauriBridge");
    rustAvailable = isTauri();
  } catch {}

  return {
    driver: currentDriver,
    pythonDaemonAvailable: pythonDaemonAlive,
    wasmAvailable: typeof WebAssembly !== "undefined",
    rustNativeAvailable: rustAvailable,
    cacheSize: _requestCache.size,
    totalRecordsLoaded: {
      events: core.summary.counts.xuanxue_events,
      celestial: core.summary.counts.celestial_events,
      figures: core.summary.counts.figures_total,
      stories: core.summary.counts.stories_count,
      mapPoints: core.summary.counts.map_points,
    },
  };
}

// --------------------------------------------------------------------------
// 核心处理器：1:1 复刻 webxuanshisrv.py 各端点业务逻辑
// --------------------------------------------------------------------------

// 编辑层资产（原版 editorial.sqlite 抽取；见 scripts/extract-xuanshi-editorial.cjs）
let cachedEditorialStats: Record<string, number | null> | null = null;
const EDITORIAL_STATS_KEYS = [
  "channels", "stories_published", "figures_published", "figures_total",
  "techniques_published", "celestial_terms", "dynasty_terms",
  "translations_published", "daily_picks",
] as const;

async function fetchEditorialAsset(name: string): Promise<any> {
  const res = await fetch(resolveAssetUrl(`data/xuanshi/${name}`));
  if (!res.ok) throw new Error(`xuanshi editorial asset unavailable: ${name}`);
  return res.json();
}

/** 九项编辑统计：取不到即逐项 null（未取数），不以公开层计数冒充编辑层。 */
async function getEditorialStats(): Promise<Record<string, number | null>> {
  if (!cachedEditorialStats) {
    try {
      const asset = await fetchEditorialAsset("editorial_stats.json");
      const stats = asset?.stats || {};
      cachedEditorialStats = Object.fromEntries(
        EDITORIAL_STATS_KEYS.map((k) => [k, typeof stats[k] === "number" ? stats[k] : null]),
      );
    } catch {
      cachedEditorialStats = Object.fromEntries(EDITORIAL_STATS_KEYS.map((k) => [k, null]));
    }
  }
  return cachedEditorialStats;
}

// event_facets 资产（scripts/extract-xuanshi-event-facets.cjs 按 queries.event_facets() 同口径
// 从 all_events.json 生成；histories 全量 = 177）。取不到就如实空表（首页兜底链落到
// counts.histories_count 或「—」，不再拿 facets_data.json 的截断前 30 混轴选项顶替）。
let cachedEventFacets: Record<string, any[]> | null = null;

async function getEventFacets(): Promise<Record<string, any[]>> {
  if (cachedEventFacets) return cachedEventFacets;
  try {
    const asset = await fetchEditorialAsset("event_facets.json");
    if (asset && asset.facets) {
      cachedEventFacets = asset.facets;
      return cachedEventFacets!;
    }
  } catch {}
  cachedEventFacets = { dynasties: [], histories: [], techniques: [], traditions: [] };
  return cachedEventFacets;
}

async function handleSummary(): Promise<any> {
  const core = await getCoreBundle();
  const eventFacets = await getEventFacets();
  const editorialStats = await getEditorialStats();
  const counts = core.summary?.counts || {}; // 核心包缺失即空对象（UI 显「—」），不再写死统计
  const histories = core.summary?.histories || [];
  return {
    ...core.summary,
    counts,
    events_by_tradition: core.summary?.events_by_tradition || { 正史: 1666, 野载: 6255 },
    // 编辑层九项＝原版 editorial.editorial_stats() 的九条 COUNT(*) 实测（不同库于公开层 counts）：
    // 由 scripts/extract-xuanshi-editorial.cjs 抽取为随包资产（含源库 sha256 与 SQL 出处），
    // 取不到时逐项 null（未取数），不再以公开层计数冒充编辑层。
    editorial: editorialStats,
    // event_facets —— 1:1 复刻 upstream queries.event_facets()（全传统口径；histories 全量 177，
    // 前端首页馆藏「索引古籍」= histories.length；traditions 为 [名, 次数] 对，jsonpickle 同形）。
    // 此前接 facets_data.json（正史+野载混轴、各取前 30 的历史遗留选项表）→ 首页错显 30。
    event_facets: eventFacets,
    histories,
    health: {
      public_data_exists: true,
      editorial_exists: true,
    },
  };
}

/**
 * 1:1 对齐 upstream queries.py load_events() SQLite 排序规则：
 * ORDER BY CASE tradition WHEN '正史' THEN 0 ELSE 1 END, history, volume_no, event_id
 */
export function compareXuanxueEvents(a: XuanxueEventItem, b: XuanxueEventItem): number {
  const tradA = a.tradition === "正史" ? 0 : 1;
  const tradB = b.tradition === "正史" ? 0 : 1;
  if (tradA !== tradB) return tradA - tradB;

  const histA = a.history || "";
  const histB = b.history || "";
  if (histA !== histB) return histA < histB ? -1 : 1;

  const volA = String(a.volume_no ?? "");
  const volB = String(b.volume_no ?? "");
  if (volA !== volB) return volA < volB ? -1 : 1;

  const idA = a.event_id || "";
  const idB = b.event_id || "";
  if (idA !== idB) return idA < idB ? -1 : 1;

  return 0;
}

async function handleEvents(payload: any = {}): Promise<any> {
  const all = await getAllEvents();
  const q = queryAlternatives(payload, "q");
  const tradition: string = (payload.tradition || "").trim();
  const dynasty: string = (payload.dynasty || "").trim();
  const technique: string = (payload.technique || "").trim();
  const history: string = (payload.history || "").trim();
  const evidence: string = (payload.evidence || "").trim();
  const dynasties: string[] = Array.isArray(payload.dynasties)
    ? payload.dynasties
    : dynasty && dynasty !== "全部"
    ? [dynasty]
    : [];
  const histories: string[] = Array.isArray(payload.histories)
    ? payload.histories
    : history && history !== "全部"
    ? [history]
    : [];
  const techniques: string[] = Array.isArray(payload.techniques)
    ? payload.techniques
    : technique && technique !== "全部"
    ? [technique]
    : [];

  const page: number = Math.max(1, parseInt(payload.page, 10) || 1);
  const pageSize: number = Math.max(1, parseInt(payload.page_size || payload.pageSize, 10) || 30);

  let filtered = all;

  if (tradition && tradition !== "全部") {
    filtered = filtered.filter((e) => (e.tradition || "正史") === tradition);
  }
  if (dynasties.length > 0) {
    const dynSet = new Set(dynasties);
    filtered = filtered.filter((e) => dynSet.has((e.dynasty || "").trim()));
  }
  if (techniques.length > 0) {
    const techSet = new Set(techniques);
    filtered = filtered.filter((e) => {
      const evTechs = (e.techniques || "").split(";").map((t) => t.trim()).filter(Boolean);
      return evTechs.some((t) => techSet.has(t));
    });
  }
  if (histories.length > 0) {
    const histSet = new Set(histories);
    filtered = filtered.filter((e) => histSet.has(e.history || ""));
  }
  if (evidence && evidence !== "全部") {
    filtered = filtered.filter((e) => (e.evidence || "") === evidence);
  }
  if (q.length) {
    filtered = filtered.filter((e) => {
      const hay = [
        e.title || "",
        e.original_text || "",
        e.modern_text || "",
        e.reading || "",
        e.operators || "",
        e.targets || "",
        e.techniques || "",
        e.history || "",
      ]
        .join(" ")
        .toLowerCase();
      return matchesAnyQuery(hay, q);
    });
  }

  // 1:1 对齐 upstream queries.py: ORDER BY CASE tradition WHEN '正史' THEN 0 ELSE 1 END, history, volume_no, event_id
  filtered = [...filtered].sort(compareXuanxueEvents);

  const total = filtered.length;
  const totalPages = Math.ceil(total / pageSize);
  const offset = (page - 1) * pageSize;
  const items = filtered.slice(offset, offset + pageSize);

  return {
    items,
    total,
    page,
    page_size: pageSize,
    pages: totalPages,
    total_pages: totalPages,
  };
}

async function handleEvent(payload: any = {}): Promise<any> {
  const eventId: string = payload.event_id || payload.id || "";
  if (!eventId) throw new Error("Missing event_id");
  const all = await getAllEvents();
  const found = all.find((e) => e.event_id === eventId);
  if (!found) throw new Error(`Event not found: ${eventId}`);

  // 1:1 对齐 upstream queries.py get_event:
  // 计算 cross_ref / 同卷关联 (related)、同朝代 (same_dyn)、同史书 (same_hist)
  const byId = new Map<string, any>(all.map((e) => [e.event_id, e]));
  const related: any[] = [];
  const seen = new Set<string>([eventId]);

  const crossRefs = (found.cross_ref || "")
    .replace(/[；、，,]/g, ";")
    .split(";")
    .map((s: string) => s.trim())
    .filter(Boolean);

  for (const ref of crossRefs) {
    const r = byId.get(ref);
    if (r && !seen.has(r.event_id)) {
      related.push(r);
      seen.add(r.event_id);
    }
  }

  if (related.length < 8) {
    for (const r of all) {
      if (related.length >= 8) break;
      if (seen.has(r.event_id)) continue;
      if (
        r.history &&
        r.history === found.history &&
        r.volume_no &&
        r.volume_no === found.volume_no
      ) {
        related.push(r);
        seen.add(r.event_id);
      }
    }
  }

  const same_dyn: any[] = [];
  const same_hist: any[] = [];
  const evDyn = found.dynasty;
  const evTrad = found.tradition || "正史";
  const evHist = found.history;

  for (const r of all) {
    if (r.event_id === eventId) continue;
    if (
      same_dyn.length < 6 &&
      evDyn &&
      r.dynasty === evDyn &&
      (r.tradition || "正史") === evTrad
    ) {
      same_dyn.push(r);
    }
    if (same_hist.length < 6 && evHist && r.history === evHist) {
      same_hist.push(r);
    }
    if (same_dyn.length >= 6 && same_hist.length >= 6) {
      break;
    }
  }

  return {
    ...found,
    related,
    same_dyn,
    same_hist,
  };
}

export const CELESTIAL_MACROS = [
  "西周", "春秋", "战国", "秦", "西汉", "新莽", "东汉", "三国", "西晋", "东晋",
  "十六国", "南朝", "北朝", "隋", "唐", "五代", "北宋", "南宋", "辽", "金",
  "西夏", "元", "明"
];

export const CELESTIAL_CANONICAL_OMENS = [
  "日食", "月食", "月犯", "流星", "彗孛", "客星", "五星",
  "太白昼见", "老人星", "北斗", "合聚", "星变", "云气", "其他"
];

export interface CelestialSummaryResult {
  total: number;
  with_year: number;
  has_crosswalk: number;
  in_chapter: number;
  by_source: [string, number][];
  by_history: [string, number][];
  by_dynasty: [string, number][];
  by_omen: [string, number][];
  by_decade: [number, number][];
  matrix_rows: Array<{
    macro: string;
    total: number;
    cells: Array<{ omen: string; n: number }>;
  }>;
  matrix_omens: string[];
  max_decade_n: number;
  max_cell: number;
}

export function summarizeCelestialEvents(events: CelestialEventItem[]): CelestialSummaryResult {
  const total = events.length;
  let with_year = 0;
  let has_crosswalk = 0;
  let in_chapter = 0;

  const bySource: Record<string, number> = {};
  const byHist: Record<string, number> = {};
  const byDyn: Record<string, number> = {};
  const byOmen: Record<string, number> = {};
  const byDecade: Record<number, number> = {};
  const matrix: Record<string, number> = {};

  for (const e of events) {
    const src = (e as any).source_label || (e as any).source;
    if (src) bySource[src] = (bySource[src] || 0) + 1;
    if (e.history) byHist[e.history] = (byHist[e.history] || 0) + 1;
    if (e.dynasty) byDyn[e.dynasty] = (byDyn[e.dynasty] || 0) + 1;
    if (e.omen) byOmen[e.omen] = (byOmen[e.omen] || 0) + 1;

    const yr = typeof e.year === "number" ? e.year : (e.year ? parseInt(String(e.year), 10) : null);
    if (yr !== null && !isNaN(yr)) {
      with_year++;
      const dec = Math.floor(yr / 10) * 10;
      byDecade[dec] = (byDecade[dec] || 0) + 1;
    }

    if (e.has_crosswalk) has_crosswalk++;
    if ((e as any).in_chapter) in_chapter++;

    if (e.dynasty && e.omen && e.omen !== "未分类") {
      const k = `${e.dynasty}|${e.omen}`;
      matrix[k] = (matrix[k] || 0) + 1;
    }
  }

  const macroOrder = CELESTIAL_MACROS.filter((m) => byDyn[m] !== undefined);
  const omenOrder = CELESTIAL_CANONICAL_OMENS.filter(
    (o) => byOmen[o] !== undefined && o !== "未分类" && o !== "其他"
  );

  const matrix_rows = macroOrder.map((m) => {
    return {
      macro: m,
      total: byDyn[m] || 0,
      cells: omenOrder.map((o) => ({
        omen: o,
        n: matrix[`${m}|${o}`] || 0,
      })),
    };
  });

  const by_source = Object.entries(bySource).sort((a, b) => b[1] - a[1]) as [string, number][];
  const by_history = Object.entries(byHist).sort((a, b) => b[1] - a[1]) as [string, number][];
  const by_dynasty: [string, number][] = macroOrder.map((m) => [m, byDyn[m] || 0]);
  const by_omen = Object.entries(byOmen).sort((a, b) => b[1] - a[1]) as [string, number][];
  const by_decade: [number, number][] = Object.entries(byDecade)
    .map(([d, n]) => [parseInt(d, 10), n] as [number, number])
    .sort((a, b) => a[0] - b[0]);

  const max_decade_n = by_decade.length ? Math.max(...by_decade.map((d) => d[1])) : 1;
  const cellValues = Object.values(matrix);
  const max_cell = cellValues.length ? Math.max(...cellValues) : 1;

  return {
    total,
    with_year,
    has_crosswalk,
    in_chapter,
    by_source,
    by_history,
    by_dynasty,
    by_omen,
    by_decade,
    matrix_rows,
    matrix_omens: omenOrder,
    max_decade_n,
    max_cell,
  };
}

let _cachedGlobalSummary: CelestialSummaryResult | null = null;

async function handleCelestial(payload: any = {}): Promise<any> {
  if (!_cachedGlobalSummary) {
    const precomputed = await getCelestialSummaryData();
    if (precomputed) {
      _cachedGlobalSummary = precomputed;
    }
  }
  const all = await getAllCelestial();
  if (!_cachedGlobalSummary) {
    _cachedGlobalSummary = summarizeCelestialEvents(all);
  }

  const dynasty = (payload.dynasty || "").trim();
  const omen = (payload.omen || "").trim();
  const history = (payload.history || "").trim();
  const source = (payload.source || "").trim();

  const yearFromRaw = payload.year_from !== undefined && payload.year_from !== null ? payload.year_from : payload.yearFrom;
  const yearFrom = yearFromRaw !== undefined && yearFromRaw !== null && yearFromRaw !== ""
    ? parseInt(String(yearFromRaw), 10)
    : undefined;

  const yearToRaw = payload.year_to !== undefined && payload.year_to !== null ? payload.year_to : payload.yearTo;
  const yearTo = yearToRaw !== undefined && yearToRaw !== null && yearToRaw !== ""
    ? parseInt(String(yearToRaw), 10)
    : undefined;

  const hasCrosswalkRaw = payload.has_crosswalk !== undefined && payload.has_crosswalk !== null ? payload.has_crosswalk : payload.crosswalk;
  const hasCrosswalk = hasCrosswalkRaw !== undefined && hasCrosswalkRaw !== null && hasCrosswalkRaw !== ""
    ? (hasCrosswalkRaw === "1" || hasCrosswalkRaw === true || hasCrosswalkRaw === 1)
    : undefined;

  const inChapterRaw = payload.in_chapter !== undefined && payload.in_chapter !== null ? payload.in_chapter : payload.inChapter;
  const inChapter = inChapterRaw !== undefined && inChapterRaw !== null && inChapterRaw !== ""
    ? (inChapterRaw === "1" || inChapterRaw === true || inChapterRaw === 1)
    : undefined;

  const keyword = queryAlternatives(payload, "keyword", "q");
  const page = Math.max(1, parseInt(payload.page, 10) || 1);
  const pageSize = Math.max(1, Math.min(parseInt(payload.page_size || payload.pageSize, 10) || 20, 200));

  let filtered = all;

  if (dynasty && dynasty !== "全部") {
    filtered = filtered.filter((c) => c.dynasty === dynasty);
  }
  if (omen && omen !== "全部") {
    filtered = filtered.filter((c) => c.omen === omen);
  }
  if (history && history !== "全部") {
    filtered = filtered.filter((c) => c.history === history);
  }
  if (source && source !== "全部") {
    filtered = filtered.filter((c) => (c as any).source_label === source || (c as any).source === source);
  }
  if (yearFrom !== undefined && !isNaN(yearFrom)) {
    filtered = filtered.filter((c) => {
      const yr = typeof c.year === "number" ? c.year : (c.year ? parseInt(String(c.year), 10) : null);
      return yr !== null && !isNaN(yr) && yr >= yearFrom;
    });
  }
  if (yearTo !== undefined && !isNaN(yearTo)) {
    filtered = filtered.filter((c) => {
      const yr = typeof c.year === "number" ? c.year : (c.year ? parseInt(String(c.year), 10) : null);
      return yr !== null && !isNaN(yr) && yr <= yearTo;
    });
  }
  if (hasCrosswalk !== undefined) {
    filtered = filtered.filter((c) => !!c.has_crosswalk === hasCrosswalk);
  }
  if (inChapter !== undefined) {
    filtered = filtered.filter((c) => !!(c as any).in_chapter === inChapter);
  }
  if (keyword.length) {
    // 1:1 对齐 upstream celestial.py filter_events（L237-243）的 haystack：
    //   original / interpretation / date_phrase / subject / action / target / omen_raw。
    // 此前把 modern（白话）与 history（史书）也并进来 → 命中面过宽（q=「漢書」端上 608 vs 后端 8）。
    filtered = filtered.filter((c) => {
      const hay = [
        c.original,
        c.interpretation,
        c.date_phrase,
        c.subject,
        c.action,
        c.target,
        (c as any).omen_raw,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return matchesAnyQuery(hay, keyword);
    });
  }

  const anyFilter = Boolean(
    (dynasty && dynasty !== "全部") ||
    (omen && omen !== "全部") ||
    (history && history !== "全部") ||
    (source && source !== "全部") ||
    (yearFrom !== undefined && !isNaN(yearFrom)) ||
    (yearTo !== undefined && !isNaN(yearTo)) ||
    hasCrosswalk !== undefined ||
    inChapter !== undefined ||
    keyword.length
  );

  const total = filtered.length;
  const totalPages = Math.ceil(total / pageSize);
  const offset = (page - 1) * pageSize;
  const pageEvents = filtered.slice(offset, offset + pageSize);

  return {
    events: pageEvents,
    items: pageEvents,
    total,
    page,
    page_size: pageSize,
    pages: totalPages,
    total_pages: totalPages,
    global_summary: _cachedGlobalSummary,
    filtered_summary: anyFilter ? summarizeCelestialEvents(filtered) : null,
    omen_labels: CELESTIAL_CANONICAL_OMENS,
  };
}

async function handleCelestialEvent(payload: any = {}): Promise<any> {
  const eventId: string = payload.event_id || payload.id || "";
  if (!eventId) throw new Error("Missing celestial event_id");
  const all = await getAllCelestial();
  const found = all.find((c) => c.event_id === eventId);
  if (!found) throw new Error(`Celestial event not found: ${eventId}`);
  return found;
}

/**
 * 提取 modern_date 中的公历年份（'0760-07-11' / '-0014-01-30' / '1011-03-08' -> number）
 */
export function extractModernYear(md?: string | number | null): number | null {
  if (!md) return null;
  const m = String(md).match(/^(-?\d{1,5})-/);
  if (!m) return null;
  const y = parseInt(m[1], 10);
  return isNaN(y) ? null : y;
}

/**
 * 计算天象事件的有效公历年（对齐 upstream celestial.py effective_year）
 */
export function getEffectiveYear(c: any): number | null {
  if (!c) return null;
  if (c.year !== undefined && c.year !== null && c.year !== "") {
    const parsed = typeof c.year === "number" ? c.year : parseInt(String(c.year), 10);
    if (!isNaN(parsed)) return parsed;
  }
  return extractModernYear(c.modern_date);
}

async function handleMicrochronology(payload: any = {}): Promise<any> {
  const all = await getAllCelestial();
  const history: string = (payload.history || "").trim();
  const omenType: string = (payload.omen_type || payload.omenType || payload.omen || "").trim();
  const decade: number | undefined =
    payload.decade !== undefined && payload.decade !== null && payload.decade !== ""
      ? parseInt(payload.decade, 10)
      : undefined;
  const limit: number | undefined =
    payload.limit !== undefined && payload.limit !== null
      ? Math.max(0, parseInt(payload.limit, 10))
      : undefined;

  // 14 种标准天象征兆归一分类（与 upstream celestial.py _CANONICAL_LABEL_SET 对齐）
  const CANONICAL_OMENS = new Set([
    "日食", "月食", "月犯", "五星", "客星", "彗孛", "流星", "星变", "云气", "风霾", "地震", "水旱", "物怪", "其它"
  ]);
  const isCanonicalOmen = omenType && CANONICAL_OMENS.has(omenType);

  // 遍历全部天象记录进行多维过滤与统计聚合
  const hits: Array<{ item: any; yr: number | null }> = [];
  const byHistCount: Record<string, number> = {};
  const byOmenCount: Record<string, number> = {};
  const byDecadeCount: Record<number, number> = {};
  const decadeOmensMap: Record<number, Record<string, number>> = {};
  let withYearCount = 0;

  for (const c of all) {
    // 史书过滤
    if (history && history !== "全部" && c.history !== history) {
      continue;
    }

    // 征兆过滤：若为 14 类标准名则精确匹配类别，否则按子串检索
    if (omenType && omenType !== "全部") {
      if (isCanonicalOmen) {
        if (c.omen !== omenType) continue;
      } else {
        const omenLow = omenType.toLowerCase();
        const matched =
          (c.omen && c.omen.toLowerCase().includes(omenLow)) ||
          (c.original && c.original.toLowerCase().includes(omenLow)) ||
          (c.subject && c.subject.toLowerCase().includes(omenLow)) ||
          (c.date_phrase && c.date_phrase.toLowerCase().includes(omenLow));
        if (!matched) continue;
      }
    }

    // 年份解析：对齐 upstream effective_year
    const yr = getEffectiveYear(c);

    // 十年期过滤: [decade, decade + 10)
    if (decade !== undefined && !isNaN(decade)) {
      if (yr === null || yr < decade || yr >= decade + 10) {
        continue;
      }
    }

    hits.push({ item: c, yr });

    // 史书频次
    if (c.history) {
      byHistCount[c.history] = (byHistCount[c.history] || 0) + 1;
    }

    // 征兆频次
    if (c.omen) {
      byOmenCount[c.omen] = (byOmenCount[c.omen] || 0) + 1;
    }

    // 年份与十年期分布
    if (yr !== null) {
      withYearCount++;
      const dec = Math.floor(yr / 10) * 10;
      byDecadeCount[dec] = (byDecadeCount[dec] || 0) + 1;
      if (!decadeOmensMap[dec]) decadeOmensMap[dec] = {};
      const om = c.omen || "其它";
      decadeOmensMap[dec][om] = (decadeOmensMap[dec][om] || 0) + 1;
    }
  }

  // 排序：1:1 对齐 upstream celestial.py
  // ORDER BY year IS NULL, year, modern_date, history, row_index
  hits.sort((a, b) => {
    const aNull = a.yr === null;
    const bNull = b.yr === null;
    if (aNull !== bNull) return aNull ? 1 : -1;
    if (!aNull && !bNull && a.yr !== b.yr) {
      return (a.yr as number) - (b.yr as number);
    }
    const mdA = a.item.modern_date || "";
    const mdB = b.item.modern_date || "";
    if (mdA !== mdB) return mdA.localeCompare(mdB);
    const histA = a.item.history || "";
    const histB = b.item.history || "";
    if (histA !== histB) return histA.localeCompare(histB);
    const rA = a.item.row_index !== undefined ? a.item.row_index : 0;
    const rB = b.item.row_index !== undefined ? b.item.row_index : 0;
    if (rA !== rB) return rA - rB;
    return (a.item.event_id || "").localeCompare(b.item.event_id || "");
  });

  const total = hits.length;
  const kept = limit !== undefined && limit >= 0 ? hits.slice(0, limit) : hits;

  const events = kept.map((h) => {
    const r = h.item;
    return {
      event_id: r.event_id,
      history: r.history || "",
      volume_no: r.volume_no || "",
      paragraph_no: r.paragraph_no || "",
      period: r.dynasty || "",
      title: r.date_phrase || r.modern_date_disp || r.event_id,
      original: r.original || "",
      year: h.yr,
      date_phrase: r.date_phrase || "",
      era: r.era || r.modern_date_disp || "",
      omen: r.omen || "",
      omen_raw: r.omen || "",
      interpretation: r.interpretation || r.modern || "",
      routing_theme: "",
      subject: r.subject || "",
      target: r.target || "",
      modern_date_disp: r.modern_date_disp || "",
      julian_date: r.julian_date || "",
      modern_precision: r.modern_precision || "",
    };
  });

  const by_history = Object.entries(byHistCount).sort((a, b) => b[1] - a[1]);
  const by_omen = Object.entries(byOmenCount).sort((a, b) => b[1] - a[1]).slice(0, 30);
  const by_decade = Object.entries(byDecadeCount)
    .map(([dec, count]) => [parseInt(dec, 10), count] as [number, number])
    .sort((a, b) => a[0] - b[0]);

  const summary = {
    by_history,
    by_omen,
    by_decade,
    decade_omens: decadeOmensMap,
    total,
    with_year: withYearCount,
  };

  return {
    events,
    summary,
  };
}

async function handleDecadeOmens(payload: any = {}): Promise<any> {
  return await getDecadeOmensData();
}

async function handleCelestialTermProfile(payload: any = {}): Promise<any> {
  const omen: string = payload.omen || payload.label || "";
  const all = await getAllCelestial();
  const matches = all.filter((c) => c.omen === omen);
  const dynastyDist: Record<string, number> = {};
  matches.forEach((m) => {
    const dyn = m.dynasty || "未知";
    dynastyDist[dyn] = (dynastyDist[dyn] || 0) + 1;
  });
  return {
    omen,
    count: matches.length,
    dynasty_distribution: dynastyDist,
    samples: matches.slice(0, 10),
  };
}

async function handleFigures(payload: any = {}): Promise<any> {
  const all = await getAllFigures();
  const dynasty: string = (payload.dynasty || "").trim();
  const q = queryAlternatives(payload, "q");
  const limit: number = Math.max(1, parseInt(payload.limit, 10) || 100);
  const offset: number = Math.max(0, parseInt(payload.offset, 10) || 0);
  const statusParam = payload.status !== undefined ? String(payload.status).trim() : "";
  const status = statusParam === "all" || statusParam === "全部" || !statusParam ? null : statusParam;

  let filtered = all;
  if (status) {
    filtered = filtered.filter((f) => f.status === status);
  }
  if (dynasty && dynasty !== "全部") {
    filtered = filtered.filter((f) => f.dynasty === dynasty);
  }
  if (q.length) {
    // 1:1 对齐 upstream editorial.list_figures（L86-88）：`name LIKE ? OR alt_names LIKE ? OR pinyin LIKE ?`
    //（占位文案「搜索人物姓名 / 别名 / 拼音…」同口径）。此前把 one_liner 也并进来 → 命中面过宽
    //（q=「相术」端上 9 vs 后端 0，见 tests/xuanshi-figures-search-parity.test.ts 金标）。
    filtered = filtered.filter(
      (f) =>
        matchesAnyQuery(f.name || "", q) ||
        matchesAnyQuery(f.alt_names || "", q) ||
        matchesAnyQuery(f.pinyin || "", q)
    );
  }

  // 1:1 对齐 upstream editorial.py: ORDER BY (birth_year IS NULL), birth_year, name
  filtered = [...filtered].sort((a, b) => {
    const aNull = a.birth_year === null || a.birth_year === undefined;
    const bNull = b.birth_year === null || b.birth_year === undefined;
    if (aNull !== bNull) return aNull ? 1 : -1;
    if (!aNull && !bNull && a.birth_year !== b.birth_year) {
      return (a.birth_year as number) - (b.birth_year as number);
    }
    return (a.name || "").localeCompare(b.name || "", "zh-CN");
  });

  // 朝代聚合：全库口径（若指定了非 'all' 的 status，则按 status 过滤）
  let dynastyBase = all;
  if (status) {
    dynastyBase = dynastyBase.filter((f) => f.status === status);
  }
  const dynCountMap: Record<string, number> = {};
  dynastyBase.forEach((f) => {
    if (f.dynasty && f.dynasty.trim()) {
      dynCountMap[f.dynasty] = (dynCountMap[f.dynasty] || 0) + 1;
    }
  });

  // 1:1 对齐 upstream period.py all_macros() 历史时间轴宏朝代排序
  const MACRO_DYNASTIES = [
    "西周", "春秋", "战国", "秦", "西汉", "新莽", "东汉", "三国", "西晋", "东晋",
    "十六国", "南朝", "北朝", "隋", "唐", "五代", "北宋", "南宋", "辽", "金",
    "西夏", "元", "明", "清", "近代", "当代",
  ];
  const macroOrder = new Map(MACRO_DYNASTIES.map((m, i) => [m, i]));
  const dynasties = Object.entries(dynCountMap).sort((a, b) => {
    const oA = macroOrder.has(a[0]) ? macroOrder.get(a[0])! : 999;
    const oB = macroOrder.has(b[0]) ? macroOrder.get(b[0])! : 999;
    if (oA !== oB) return oA - oB;
    return a[0].localeCompare(b[0], "zh-CN");
  });

  return {
    items: filtered.slice(offset, offset + limit),
    total: filtered.length,
    limit,
    offset,
    dynasties,
  };
}

async function handleFigure(payload: any = {}): Promise<any> {
  const slug: string = payload.slug || "";
  if (!slug) throw new Error("Missing figure slug");
  const detail = await getFigureDetail(slug);
  if (!detail) throw new Error(`Figure not found: ${slug}`);
  return {
    figure: detail,
    links: detail.links || [],
    related_events: detail.related_events || [],
    stories: detail.stories || [],
    ...detail,
  };
}

async function handleTechniques(payload: any = {}): Promise<any> {
  const core = await getCoreBundle();
  let list = core.techniques;
  const category: string = payload.category || "";
  if (category && category !== "全部") {
    list = list.filter((t) => t.category === category);
  }
  return list;
}

async function handleTechnique(payload: any = {}): Promise<any> {
  const slug: string = payload.slug || "";
  const core = await getCoreBundle();
  const found = core.techniques.find((t) => t.slug === slug);
  if (!found) throw new Error(`Technique not found: ${slug}`);
  return found;
}

async function handleCelestialTerms(): Promise<any> {
  const core = await getCoreBundle();
  return core.celestial_terms;
}

async function handleCelestialTerm(payload: any = {}): Promise<any> {
  const slug: string = payload.slug || "";
  const core = await getCoreBundle();
  const found = core.celestial_terms.find((t) => t.slug === slug);
  if (!found) throw new Error(`Celestial term not found: ${slug}`);
  return found;
}

async function handleDynasties(): Promise<any> {
  const core = await getCoreBundle();
  return core.dynasty_terms;
}

async function handleDynasty(payload: any = {}): Promise<any> {
  const slug: string = payload.slug || "";
  const core = await getCoreBundle();
  const found = core.dynasty_terms.find((d) => d.slug === slug);
  if (!found) throw new Error(`Dynasty not found: ${slug}`);
  return found;
}

async function handleStories(payload: any = {}): Promise<any> {
  const core = await getCoreBundle();
  let list = core.stories;
  const dynasty: string = payload.dynasty || "";
  const q = queryAlternatives(payload, "search_text", "q");
  const limit: number = Math.max(1, parseInt(payload.limit, 10) || 50);
  const offset: number = Math.max(0, parseInt(payload.offset, 10) || 0);

  // 1:1 对齐 upstream editorial.list_stories：status 缺省 'published'（SQL `s.status=?`，
  // webxuanshisrv stories 端点 `_str(d,"status","published")`）——原库 50 篇里 20 篇 draft
  // 此前因资产无 status 列而混入已发布列表；status 由 scripts/extract-xuanshi-story-columns.cjs
  // 从原版 editorial.sqlite 补入（见 tests/xuanshi-stories-status-parity.test.tsx 金标 30/20）。
  const statusRaw = payload.status !== undefined && payload.status !== null ? String(payload.status).trim() : "";
  const status = statusRaw || "published";
  list = list.filter((s: any) => s.status === status);

  if (dynasty && dynasty !== "全部") {
    list = list.filter((s) => s.dynasty === dynasty);
  }
  if (q.length) {
    list = list.filter((s) =>
      [s.title, (s as any).subtitle, s.summary, s.body_md]
        .some((field) => matchesAnyQuery(field || "", q))
    );
  }

  return {
    items: list.slice(offset, offset + limit),
    total: list.length,
    limit,
    offset,
  };
}

async function handleStory(payload: any = {}): Promise<any> {
  const slug: string = payload.slug || "";
  const core = await getCoreBundle();
  const found = core.stories.find((s) => s.slug === slug);
  if (!found) throw new Error(`Story not found: ${slug}`);
  return found;
}

async function handleChannels(): Promise<any> {
  // 原版 editorial.list_channels()：`SELECT c.*, (SELECT COUNT(*) FROM story …) AS story_count
  //   FROM channel c WHERE c.is_published=1 ORDER BY c.sort_order, c.id` —— 真实库 6 个频道。
  // 资产由 scripts/extract-xuanshi-editorial.cjs 从原版 editorial.sqlite 抽取（含出处 sha256/SQL）；
  // 取不到就如实空表，不再手写频道。
  try {
    const ch = await fetchEditorialAsset("editorial_channels.json");
    return Array.isArray(ch?.channels) ? ch.channels : [];
  } catch {
    return [];
  }
}

async function handleMap(payload: any = {}): Promise<any> {
  return await getMapData(payload.period);
}

async function handlePersonsGraph(payload: any = {}): Promise<any> {
  const minWeight = parseInt(payload.min_weight || payload.minWeight, 10) || 2;
  const topN = parseInt(payload.top_n || payload.topN, 10) || 70;
  return await getPersonsGraph(minWeight, topN);
}

async function handleTimeline(payload: any = {}): Promise<any> {
  const macro: string = (payload.macro || "").trim();
  const limit: number = Math.max(1, parseInt(payload.limit, 10) || 80);
  if (macro) {
    const drilldown = await getTimelineDrilldown(macro, limit);
    return { drilldown };
  }
  return await getTimelineData();
}

const FACET_DYNASTY_GROUPS: Array<[string, string]> = [
  ["先秦两汉", "☰"],
  ["东汉", "☱"],
  ["三国", "☲"],
  ["两晋", "☴"],
  ["南北朝", "☷"],
  ["隋", "☵"],
  ["唐", "☉"],
  ["五代", "☶"],
  ["宋", "☯"],
  ["辽金", "☋"],
  ["元", "☄"],
  ["明", "☽"],
];

const FACET_CORPUS_GROUPS: Array<[string, string]> = [
  ["志怪笔记", "☲"],
  ["道教神仙", "☯"],
  ["佛教神异", "卍"],
  ["占书天象", "☄"],
];

function filterEventsForFacets(
  events: any[],
  opts: {
    tradition?: string;
    qAlternatives?: string[];
    dynasties?: string[];
    techniques?: string[];
    histories?: string[];
    evidence?: string;
  }
): any[] {
  let list = events;
  if (opts.tradition && opts.tradition !== "全部") {
    list = list.filter((e) => (e.tradition || "正史") === opts.tradition);
  }
  if (opts.dynasties && opts.dynasties.length > 0) {
    const s = new Set(opts.dynasties);
    list = list.filter((e) => s.has((e.dynasty || "").trim()));
  }
  if (opts.techniques && opts.techniques.length > 0) {
    const s = new Set(opts.techniques);
    list = list.filter((e) => {
      const evTechs = (e.techniques || "")
        .split(";")
        .map((t: string) => t.trim())
        .filter(Boolean);
      return evTechs.some((t: string) => s.has(t));
    });
  }
  if (opts.histories && opts.histories.length > 0) {
    const s = new Set(opts.histories);
    list = list.filter((e) => s.has(e.history || ""));
  }
  if (opts.evidence && opts.evidence !== "全部") {
    list = list.filter((e) => (e.evidence || "") === opts.evidence);
  }
  if (opts.qAlternatives?.length) {
    list = list.filter((e) => {
      const hay = [
        e.title || "",
        e.original_text || "",
        e.modern_text || "",
        e.reading || "",
        e.operators || "",
        e.targets || "",
        e.techniques || "",
        e.history || "",
      ]
        .join(" ")
        .toLowerCase();
      return matchesAnyQuery(hay, opts.qAlternatives!);
    });
  }
  return list;
}

async function handleFacets(payload: any = {}): Promise<any> {
  const trad: string = (payload.tradition || "").trim() === "野载" ? "野载" : "正史";
  const qAlternatives = queryAlternatives(payload, "q");
  const dynasties: string[] = Array.isArray(payload.dynasties)
    ? payload.dynasties
    : Array.isArray(payload.dynasty)
    ? payload.dynasty
    : payload.dynasty && payload.dynasty !== "全部"
    ? [payload.dynasty]
    : [];
  const techniques: string[] = Array.isArray(payload.techniques)
    ? payload.techniques
    : Array.isArray(payload.technique)
    ? payload.technique
    : payload.technique && payload.technique !== "全部"
    ? [payload.technique]
    : [];
  const histories: string[] = Array.isArray(payload.histories)
    ? payload.histories
    : Array.isArray(payload.history)
    ? payload.history
    : payload.history && payload.history !== "全部"
    ? [payload.history]
    : [];
  const evidence: string = (payload.evidence || "").trim();

  const all = await getAllEvents();
  const scoped = all.filter((e) => (e.tradition || "正史") === trad);

  // 稳定选项宇宙 (该传统内全部出现值)
  const order = (trad === "正史" ? FACET_DYNASTY_GROUPS : FACET_CORPUS_GROUPS).map((g) => g[0]);
  const presentDyn = new Set(scoped.map((e) => (e.dynasty || "").trim()).filter(Boolean));
  let dynNames = order.filter((d) => presentDyn.has(d));
  const extraDyn = Array.from(presentDyn)
    .filter((d) => !dynNames.includes(d))
    .sort((a, b) => {
      const cntA = scoped.filter((e) => (e.dynasty || "").trim() === a).length;
      const cntB = scoped.filter((e) => (e.dynasty || "").trim() === b).length;
      return cntB - cntA;
    });
  dynNames = dynNames.concat(extraDyn);

  const techCounter = new Map<string, number>();
  const histCounter = new Map<string, number>();
  scoped.forEach((e) => {
    if (e.history) {
      histCounter.set(e.history, (histCounter.get(e.history) || 0) + 1);
    }
    const tList = (e.techniques || "")
      .split(";")
      .map((t: string) => t.trim())
      .filter(Boolean);
    tList.forEach((t: string) => {
      techCounter.set(t, (techCounter.get(t) || 0) + 1);
    });
  });

  const techNames = Array.from(techCounter.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 24)
    .map((e) => e[0]);

  const histNames = Array.from(histCounter.entries())
    .sort((a, b) => b[1] - a[1])
    .map((e) => e[0]);

  const evNames = ["高", "中", "低"];

  function countWith(dim: string, value: string): number {
    let d = dynasties;
    let t = techniques;
    let h = histories;
    let ev = evidence;

    if (dim === "dynasty") {
      d = [value];
    } else if (dim === "technique") {
      t = [value];
    } else if (dim === "history") {
      h = [value];
    } else if (dim === "evidence") {
      ev = value;
    }

    return filterEventsForFacets(scoped, {
      tradition: trad,
      qAlternatives,
      dynasties: d.length > 0 ? d : undefined,
      techniques: t.length > 0 ? t : undefined,
      histories: h.length > 0 ? h : undefined,
      evidence: ev || undefined,
    }).length;
  }

  const total = filterEventsForFacets(scoped, {
    tradition: trad,
    qAlternatives,
    dynasties: dynasties.length > 0 ? dynasties : undefined,
    techniques: techniques.length > 0 ? techniques : undefined,
    histories: histories.length > 0 ? histories : undefined,
    evidence: evidence || undefined,
  }).length;

  const tradCounts = {
    正史: all.filter((e) => (e.tradition || "正史") === "正史").length,
    野载: all.filter((e) => (e.tradition || "正史") === "野载").length,
  };

  return {
    tradition: trad,
    total_matched: total,
    traditions: [
      { key: "正史", label: "正史玄学", count: tradCounts.正史 },
      { key: "野载", label: "野载玄学", count: tradCounts.野载 },
    ],
    options: {
      dynasty: dynNames.map((n) => ({ name: n, count: countWith("dynasty", n) })),
      technique: techNames.map((n) => ({ name: n, count: countWith("technique", n) })),
      history: histNames.map((n) => ({ name: n, count: countWith("history", n) })),
      evidence: evNames.map((n) => ({ name: n, count: countWith("evidence", n) })),
    },
    totals: {
      xuanxue_events: total,
      corpus_paragraphs: 0,
    },
  };
}

async function handleEventsMeta(payload: any = {}): Promise<any> {
  const trad: string = (payload.tradition || "").trim() === "野载" ? "野载" : "正史";
  const all = await getAllEvents();
  const scoped = all.filter((e) => (e.tradition || "正史") === trad);
  const total = scoped.length;
  const translated = scoped.filter((e) => (e.modern_text || "").trim().length > 0).length;

  const groups = trad === "正史" ? FACET_DYNASTY_GROUPS : FACET_CORPUS_GROUPS;
  const byDyn: Record<string, any[]> = {};
  scoped.forEach((e) => {
    const d = (e.dynasty || "").trim();
    if (d) {
      if (!byDyn[d]) byDyn[d] = [];
      byDyn[d].push(e);
    }
  });

  const all_dynasties = groups
    .map(([name, icon]) => {
      const evs = byDyn[name] || [];
      const hc: Record<string, number> = {};
      evs.forEach((e) => {
        if (e.history) hc[e.history] = (hc[e.history] || 0) + 1;
      });
      const histories = Object.entries(hc)
        .map(([hName, c]) => ({ name: hName, count: c }))
        .sort((a, b) => b.count - a.count);
      return {
        name,
        icon,
        count: evs.length,
        histories,
      };
    })
    .filter((d) => d.count > 0);

  const histories_n = new Set(scoped.map((e) => e.history).filter(Boolean)).size;

  let zsCount = 0;
  let yzCount = 0;
  all.forEach((e) => {
    if ((e.tradition || "正史") === "正史") zsCount++;
    else yzCount++;
  });

  const tradition_tabs = [
    { key: "正史", label: "正史玄学", count: zsCount },
    { key: "野载", label: "野载玄学", count: yzCount },
  ];

  const facets = await getFacetsData();
  const core = await getCoreBundle();

  return {
    tradition: trad,
    stats: {
      total,
      translated,
      dynasties: all_dynasties.length,
      histories: histories_n,
    },
    all_dynasties,
    tradition_tabs,
    // 兼容既有字段测试:
    counts: core.summary.counts,
    dynasty_cards: facets.options.dynasty.slice(0, 12),
    traditions: facets.traditions,
  };
}

async function handleSearch(payload: any = {}): Promise<any> {
  const q = queryAlternatives(payload, "q", "query");
  const limit: number = Math.max(1, parseInt(payload.limit, 10) || 30);
  if (!q.length) return { items: [], total: 0 };

  const [events, celestial, figures] = await Promise.all([
    getAllEvents(),
    getAllCelestial(),
    getAllFigures(),
  ]);

  const eventHits = events
    .filter((e) => matchesAnyQuery(e.title || "", q) || matchesAnyQuery(e.original_text || "", q))
    .slice(0, 15)
    .map((e) => ({ ...e, _kind: "event" }));

  const celestialHits = celestial
    .filter((c) => matchesAnyQuery(c.original || "", q) || matchesAnyQuery(c.omen || "", q))
    .slice(0, 10)
    .map((c) => ({ ...c, _kind: "celestial" }));

  const figureHits = figures
    .filter((f) => matchesAnyQuery(f.name || "", q) || matchesAnyQuery(f.pinyin || "", q))
    .slice(0, 10)
    .map((f) => ({ ...f, _kind: "figure" }));

  const items = [...eventHits, ...figureHits, ...celestialHits].slice(0, limit);
  return { items, total: items.length };
}

async function handleDaily(payload: any = {}): Promise<any> {
  const core = await getCoreBundle();
  const pick = (core.daily_picks && core.daily_picks[0]) || core.daily_pick || {
    date_key: "today",
    pick_kind: "story",
    pick_ref: "shiji-cq-001",
    title: "周西伯出猎卜兆遇吕尚",
    blurb: "易兆得霸王之辅，渭水求贤立万世之基。",
  };
  const fig = core.top_figures[0] || null;
  const story = core.stories[0] || null;
  const event = core.featured_events[0] || null;
  const cel = core.featured_celestial[0] || null;
  return {
    ...pick,
    date: payload.date || pick.date_key || "today",
    daily_picks: core.daily_picks && core.daily_picks.length > 0 ? core.daily_picks : [pick],
    title: pick.title || (story && story.title) || "今日精选",
    blurb: pick.blurb || (story && story.summary) || "",
    figure: fig,
    story,
    event,
    celestial: cel,
  };
}

// --------------------------------------------------------------------------
// 统一分发器 (RPC Dispatcher)
// --------------------------------------------------------------------------

async function dispatchLocalOrWasm(driver: BackendDriverMode, action: string, payload: any = {}): Promise<any> {
  const normAction = action.replace(/-/g, "_");

  // 按请求发起时的驱动选择 SQLite WASM，避免等待期间切换驱动改变请求来源。
  if (driver === "wasm-sqlite") {
    await initSqliteWasm();
    if (normAction === "event" && (payload.event_id || payload.id)) {
      const eid = payload.event_id || payload.id;
      const qRes = await executeSql<XuanxueEventItem>(
        "SELECT * FROM xuanxue_event WHERE event_id = ? LIMIT 1",
        [eid],
        "public"
      );
      if (qRes.rows && qRes.rows.length > 0) return qRes.rows[0];
    }
    if (normAction === "figure" && payload.slug) {
      const qRes = await executeSql<FigureItem>(
        "SELECT * FROM figure WHERE slug = ? LIMIT 1",
        [payload.slug],
        "editorial"
      );
      if (qRes.rows && qRes.rows.length > 0) return qRes.rows[0];
    }
  }

  switch (normAction) {
    case "summary":
      return await handleSummary();
    case "events":
      return await handleEvents(payload);
    case "event":
      return await handleEvent(payload);
    case "celestial":
      return await handleCelestial(payload);
    case "celestial_event":
      return await handleCelestialEvent(payload);
    case "microchronology":
      return await handleMicrochronology(payload);
    case "decade_omens":
      return await handleDecadeOmens(payload);
    case "celestial_term_profile":
      return await handleCelestialTermProfile(payload);
    case "figures":
      return await handleFigures(payload);
    case "figure":
      return await handleFigure(payload);
    case "techniques":
      return await handleTechniques(payload);
    case "technique":
      return await handleTechnique(payload);
    case "celestial_terms":
      return await handleCelestialTerms();
    case "celestial_term":
      return await handleCelestialTerm(payload);
    case "dynasties":
      return await handleDynasties();
    case "dynasty":
      return await handleDynasty(payload);
    case "stories":
      return await handleStories(payload);
    case "story":
      return await handleStory(payload);
    case "channels":
      return await handleChannels();
    case "map":
      return await handleMap(payload);
    case "persons_graph":
      return await handlePersonsGraph(payload);
    case "timeline":
      return await handleTimeline(payload);
    case "facets":
      return await handleFacets(payload);
    case "events_meta":
      return await handleEventsMeta(payload);
    case "search":
      return await handleSearch(payload);
    case "daily":
      return await handleDaily(payload);
    default:
      throw new Error(`[XuanShiBackend] Unknown action: ${action}`);
  }
}

/** Capture both the driver and HTTP target before any asynchronous preprocessing. */
function captureXuanShiTarget(): { driver: BackendDriverMode; apiBase?: string } {
  const driver = currentDriver;
  return {
    driver,
    apiBase: driver === "rust-service" ? `${apiOrigin()}/api/v1` : undefined,
  };
}

async function prepareXuanShiPayload(target: { driver: BackendDriverMode }, payload: any): Promise<any> {
  // 两种 Rust 入口均保留无效入参，交给后端返回真实校验错误。
  if ((target.driver === "rust-service" || target.driver === "tauri-rust") &&
      (payload === null || typeof payload !== "object" || Array.isArray(payload))) {
    return payload;
  }
  return await prepareQuery(payload);
}

async function requireTauriXuanShi(action: string) {
  const bridge = await import("../platform/tauriBridge");
  if (!bridge.isTauri()) {
    throw new Error(
      `[XuanShiBackend] tauri-rust 驱动不可用：当前不在 Tauri 原生环境（not available）；` +
        `拒绝以本地引擎结果冒充原生 Rust 结果。action=${action}`
    );
  }
  return bridge;
}

async function dispatchXuanShi(
  target: { driver: BackendDriverMode; apiBase?: string },
  action: string,
  payload: any,
): Promise<any> {
  if (target.driver === "tauri-rust") {
    const { invokeXuanShiRpc } = await requireTauriXuanShi(action);
    const rustRes = await invokeXuanShiRpc(action, payload);
    if (rustRes && (rustRes as any).err) {
      throw new Error(`[XuanShiBackend] 原生 Rust 后端拒绝了 action=${action}：${String((rustRes as any).err)}`);
    }
    return rustRes;
  }
  if (target.driver === "rust-service") {
    const { invokeXuanShiService } = await import("../platform/tauriBridge");
    return await invokeXuanShiService(action, payload, { apiBase: target.apiBase });
  }

  // python-remote 的兼容行为仍使用本地引擎。
  return await dispatchLocalOrWasm(target.driver, action, payload);
}

/**
 * 核心调用方法：与 upstream services/xuanshi.js 100% 签名与语义对齐
 */
export async function postXuanShi(action: string, payload: any = {}): Promise<any> {
  const target = captureXuanShiTarget();
  payload = await prepareXuanShiPayload(target, payload);
  return await dispatchXuanShi(target, action, payload);
}

/** 带缓存的只读 POST；缓存按驱动和 Rust 服务基址隔离。 */
export async function postXuanShiCached(action: string, payload: any = {}): Promise<any> {
  const target = captureXuanShiTarget();
  payload = await prepareXuanShiPayload(target, payload);
  // 即使命中缓存，显式原生模式也不能在通道消失后报告成功。
  if (target.driver === "tauri-rust") await requireTauriXuanShi(action);
  const key = JSON.stringify([target.driver, target.apiBase ?? null, action, payload]);
  const hit = _cacheGet(key);
  if (hit !== undefined) return hit;

  const res = await dispatchXuanShi(target, action, payload);
  _cacheSet(key, res);
  return res;
}

// --------------------------------------------------------------------------
// 导出便捷端点（与 upstream services/xuanshi.js 逐一对应）
// --------------------------------------------------------------------------
export const fetchSummary = () => postXuanShiCached("summary", {});
export const fetchEvents = (p: any) => postXuanShi("events", p);
export const fetchEvent = (event_id: string) => postXuanShiCached("event", { event_id });
export const fetchCelestial = (p: any) => postXuanShiCached("celestial", p);
export const fetchCelestialEvent = (event_id: string) => postXuanShiCached("celestial_event", { event_id });
export const fetchDecadeOmens = (p?: any) => postXuanShiCached("decade_omens", p || {});
export const fetchMicrochronology = (p: any) => postXuanShiCached("microchronology", p);
export const fetchFigures = (p: any) => postXuanShiCached("figures", p);
export const fetchFigure = (slug: string) => postXuanShiCached("figure", { slug });
export const fetchTechniques = (p?: any) => postXuanShiCached("techniques", p || {});
export const fetchTechnique = (slug: string) => postXuanShiCached("technique", { slug });
export const fetchCelestialTerms = () => postXuanShiCached("celestial-terms", {});
export const fetchCelestialTerm = (slug: string) => postXuanShiCached("celestial-term", { slug });
export const fetchDynasties = () => postXuanShiCached("dynasties", {});
export const fetchDynasty = (slug: string) => postXuanShiCached("dynasty", { slug });
export const fetchStories = (p?: any) => postXuanShiCached("stories", p || {});
export const fetchStory = (slug: string) => postXuanShiCached("story", { slug });
export const fetchChannels = () => postXuanShiCached("channels", {});
export async function fetchMap(period?: string): Promise<MapData> {
  const result = await postXuanShi("map", { period });
  if (!Array.isArray(result?.points) || result.total !== result.points.length) {
    throw new Error("地图服务返回的数据不完整");
  }
  return result;
}
export const fetchPersonsGraph = (p?: any) => postXuanShi("persons-graph", p || {});
export const fetchTimeline = (p?: any) => postXuanShi("timeline", p || {});
export const fetchSearch = (p: any) => postXuanShi("search", p);
export const fetchFacets = (p?: any) => postXuanShi("facets", p || {});
export const fetchEventsMeta = (tradition?: string) => postXuanShiCached("events_meta", { tradition: tradition || "" });
export const fetchDaily = (date?: string) => postXuanShi("daily", { date });

// 原生 SQLite WebAssembly 引擎接口直出
export {
  initSqliteWasm,
  executeSql,
  getWasmSqliteState,
  type SqlQueryResult,
  type WasmSqliteEngineState,
};

