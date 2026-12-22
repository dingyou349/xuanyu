/**
 * 中国玄学史 (XuanShi) 多驱动复刻引擎
 *
 * 驱动架构 (BackendDriverMode):
 * 1. 'local-fast'   : 高性能纯本地化 TypeScript 引擎（毫秒级、0延迟、离线脱机，首选）
 * 2. 'wasm-sqlite'  : WebAssembly SQLite (SQL.js WASM) 数据库驱动内核
 * 3. 'python-remote': 兼容模式，当前使用本地引擎
 * 4. 'tauri-rust'   : Tauri 原生 RPC，不可用时直接报错
 * 5. 'rust-service' : 本机 Rust HTTP 服务，不可用时直接报错
 */

import { apiOrigin } from "../platform/apiTransport";
import { tryDispatchXuanshiWasm } from "./worker/xuanshiWorkerDispatch";
import { getCoreBundle } from "./xuanshiCoreLoader";
import {
  CELESTIAL_CANONICAL_OMENS,
  CELESTIAL_MACROS,
  extractModernYear,
  getEffectiveYear,
  handleCelestial,
  handleCelestialEvent,
  handleCelestialTermProfile,
  handleDecadeOmens,
  handleMicrochronology,
  summarizeCelestialEvents,
} from "./xuanshiCelestialHandler";
import {
  clearEditorialHandlerCache,
  handleCelestialTerm,
  handleCelestialTerms,
  handleChannels,
  handleDaily,
  handleDynasties,
  handleDynasty,
  handleFigure,
  handleFigures,
  handleMap,
  handlePersonsGraph,
  handleSearch,
  handleStories,
  handleStory,
  handleSummary,
  handleTechnique,
  handleTechniques,
  handleTimeline,
} from "./xuanshiEditorialHandler";
import {
  compareXuanxueEvents,
  handleEvent,
  handleEvents,
  handleEventsMeta,
  handleFacets,
} from "./xuanshiEventsHandler";
import { asPayload, prepareQuery, rawStrField, type XuanShiPayload } from "./xuanshiQueryUtils";
import {
  executeSql,
  getWasmSqliteState,
  initSqliteWasm,
  type SqlQueryResult,
  type WasmSqliteEngineState,
} from "./xuanshiSqliteWasm";
import type {
  CelestialEventItem,
  CelestialSummaryResult,
  CelestialTermItem,
  CelestialTermProfileResponse,
  DailyPickResponse,
  DecadeOmensData,
  DynastyItem,
  FacetsData,
  FigureDetailResponse,
  FigureItem,
  MapData,
  MicrochronologyResponse,
  PersonsGraphData,
  StoryDetailResponse,
  TechniqueItem,
  TimelineData,
  XuanShiCelestialResponse,
  XuanShiChannelItem,
  XuanShiEventsMetaResponse,
  XuanShiEventsResponse,
  XuanShiFiguresResponse,
  XuanShiSearchResponse,
  XuanShiStoriesResponse,
  XuanShiSummaryResponse,
  XuanxueEventItem,
} from "./xuanshiTypes";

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

export interface XuanShiActionResultMap {
  summary: XuanShiSummaryResponse;
  events: XuanShiEventsResponse;
  event: XuanxueEventItem;
  celestial: XuanShiCelestialResponse;
  celestial_event: CelestialEventItem;
  "celestial-event": CelestialEventItem;
  microchronology: MicrochronologyResponse;
  decade_omens: DecadeOmensData;
  "decade-omens": DecadeOmensData;
  celestial_term_profile: CelestialTermProfileResponse;
  figures: XuanShiFiguresResponse;
  figure: FigureDetailResponse;
  techniques: TechniqueItem[];
  technique: TechniqueItem;
  celestial_terms: CelestialTermItem[];
  "celestial-terms": CelestialTermItem[];
  celestial_term: CelestialTermItem;
  "celestial-term": CelestialTermItem;
  dynasties: DynastyItem[];
  dynasty: DynastyItem;
  stories: XuanShiStoriesResponse;
  story: StoryDetailResponse;
  channels: XuanShiChannelItem[];
  map: MapData & { all_total: number | null };
  persons_graph: PersonsGraphData;
  "persons-graph": PersonsGraphData;
  timeline: TimelineData & { drilldown?: XuanxueEventItem[] };
  facets: FacetsData;
  events_meta: XuanShiEventsMetaResponse;
  "events-meta": XuanShiEventsMetaResponse;
  search: XuanShiSearchResponse;
  daily: DailyPickResponse;
}

let currentDriver: BackendDriverMode = "local-fast";
let pythonDaemonAlive = false;

const XUANSHI_CACHE_MAX = 96;
const _requestCache = new Map<string, unknown>();

function _cacheGet(key: string): unknown {
  if (!_requestCache.has(key)) return undefined;
  const val = _requestCache.get(key);
  _requestCache.delete(key);
  _requestCache.set(key, val);
  return val;
}

function _cacheSet(key: string, val: unknown): void {
  if (!key || val === undefined || val === null) return;
  if (_requestCache.has(key)) _requestCache.delete(key);
  _requestCache.set(key, val);
  if (_requestCache.size > XUANSHI_CACHE_MAX) {
    const firstKey = _requestCache.keys().next().value;
    if (firstKey !== undefined) _requestCache.delete(firstKey);
  }
}

export function clearXuanShiCache(): void {
  _requestCache.clear();
  clearEditorialHandlerCache();
}

export function getBackendDriver(): BackendDriverMode {
  return currentDriver;
}

export function setBackendDriver(driver: BackendDriverMode): void {
  currentDriver = driver;
}

export async function probePythonDaemon(_timeoutMs = 1500): Promise<boolean> {
  pythonDaemonAlive = false;
  return false;
}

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

async function dispatchLocalOrWasm(
  driver: BackendDriverMode,
  action: string,
  rawPayload: unknown = {},
): Promise<unknown> {
  const normAction = action.replace(/-/g, "_");
  const payload = asPayload(rawPayload);

  if (driver === "wasm-sqlite") {
    await initSqliteWasm();
    const eid = rawStrField(payload, "event_id", "id");
    if (normAction === "event" && eid) {
      const qRes = await executeSql<XuanxueEventItem>(
        "SELECT * FROM xuanxue_event WHERE event_id = ? LIMIT 1",
        [eid],
        "public",
      );
      if (qRes.rows && qRes.rows.length > 0) return qRes.rows[0];
    }
    const slug = rawStrField(payload, "slug");
    if (normAction === "figure" && slug) {
      const qRes = await executeSql<FigureItem>(
        "SELECT * FROM figure WHERE slug = ? LIMIT 1",
        [slug],
        "editorial",
      );
      if (qRes.rows && qRes.rows.length > 0) return qRes.rows[0];
    }
  }

  if (driver === "local-fast") {
    const wasmResult = await tryDispatchXuanshiWasm(normAction, payload);
    if (wasmResult !== null) return wasmResult;
  }

  switch (normAction) {
    case "summary": return await handleSummary();
    case "events": return await handleEvents(payload);
    case "event": return await handleEvent(payload);
    case "celestial": return await handleCelestial(payload);
    case "celestial_event": return await handleCelestialEvent(payload);
    case "microchronology": return await handleMicrochronology(payload);
    case "decade_omens": return await handleDecadeOmens(payload);
    case "celestial_term_profile": return await handleCelestialTermProfile(payload);
    case "figures": return await handleFigures(payload);
    case "figure": return await handleFigure(payload);
    case "techniques": return await handleTechniques(payload);
    case "technique": return await handleTechnique(payload);
    case "celestial_terms": return await handleCelestialTerms();
    case "celestial_term": return await handleCelestialTerm(payload);
    case "dynasties": return await handleDynasties();
    case "dynasty": return await handleDynasty(payload);
    case "stories": return await handleStories(payload);
    case "story": return await handleStory(payload);
    case "channels": return await handleChannels();
    case "map": return await handleMap(payload);
    case "persons_graph": return await handlePersonsGraph(payload);
    case "timeline": return await handleTimeline(payload);
    case "facets": return await handleFacets(payload);
    case "events_meta": return await handleEventsMeta(payload);
    case "search": return await handleSearch(payload);
    case "daily": return await handleDaily(payload);
    default:
      throw new Error(`[XuanShiBackend] Unknown action: ${action}`);
  }
}

function captureXuanShiTarget(): { driver: BackendDriverMode; apiBase?: string } {
  const driver = currentDriver;
  return {
    driver,
    apiBase: driver === "rust-service" ? `${apiOrigin()}/api/v1` : undefined,
  };
}

async function prepareXuanShiPayload(
  target: { driver: BackendDriverMode },
  payload: unknown,
): Promise<unknown> {
  if (
    (target.driver === "rust-service" || target.driver === "tauri-rust") &&
    (payload === null || typeof payload !== "object" || Array.isArray(payload))
  ) {
    return payload;
  }
  return await prepareQuery(payload);
}

async function requireTauriXuanShi(_action: string) {
  const bridge = await import("../platform/tauriBridge");
  if (!bridge.isTauri()) {
    throw new Error("玄学史本地服务当前不可用，请在桌面端使用或切换数据源。");
  }
  return bridge;
}

async function dispatchXuanShi(
  target: { driver: BackendDriverMode; apiBase?: string },
  action: string,
  payload: unknown,
): Promise<unknown> {
  if (target.driver === "tauri-rust") {
    const { invokeXuanShiRpc } = await requireTauriXuanShi(action);
    const rustRes: unknown = await invokeXuanShiRpc(action, payload);
    if (rustRes && typeof rustRes === "object" && "err" in rustRes && (rustRes as { err?: unknown }).err) {
      throw new Error(`玄学史数据读取失败：${String((rustRes as { err?: unknown }).err)}`);
    }
    return rustRes;
  }
  if (target.driver === "rust-service") {
    const { invokeXuanShiService } = await import("../platform/tauriBridge");
    return await invokeXuanShiService(action, payload, { apiBase: target.apiBase });
  }
  return await dispatchLocalOrWasm(target.driver, action, payload);
}

export function postXuanShi<K extends keyof XuanShiActionResultMap>(
  action: K,
  payload?: unknown,
): Promise<XuanShiActionResultMap[K]>;
export function postXuanShi<T = Record<string, unknown>>(
  action: string,
  payload?: unknown,
): Promise<T>;
export async function postXuanShi(action: string, payload: unknown = {}): Promise<unknown> {
  const target = captureXuanShiTarget();
  const prepared = await prepareXuanShiPayload(target, payload);
  return await dispatchXuanShi(target, action, prepared);
}

export function postXuanShiCached<K extends keyof XuanShiActionResultMap>(
  action: K,
  payload?: unknown,
): Promise<XuanShiActionResultMap[K]>;
export function postXuanShiCached<T = Record<string, unknown>>(
  action: string,
  payload?: unknown,
): Promise<T>;
export async function postXuanShiCached(action: string, payload: unknown = {}): Promise<unknown> {
  const target = captureXuanShiTarget();
  const prepared = await prepareXuanShiPayload(target, payload);
  if (target.driver === "tauri-rust") await requireTauriXuanShi(action);
  const key = JSON.stringify([target.driver, target.apiBase ?? null, action, prepared]);
  const hit = _cacheGet(key);
  if (hit !== undefined) return hit;

  const res = await dispatchXuanShi(target, action, prepared);
  _cacheSet(key, res);
  return res;
}

// 导出便捷端点
export const fetchSummary = () => postXuanShiCached("summary", {});
export const fetchEvents = (p?: XuanShiPayload) => postXuanShi("events", p ?? {});
export const fetchEvent = (event_id: string) => postXuanShiCached("event", { event_id });
export const fetchCelestial = (p?: XuanShiPayload) => postXuanShiCached("celestial", p ?? {});
export const fetchCelestialEvent = (event_id: string) => postXuanShiCached("celestial_event", { event_id });
export const fetchDecadeOmens = (p?: XuanShiPayload) => postXuanShiCached("decade_omens", p || {});
export const fetchMicrochronology = (p?: XuanShiPayload) => postXuanShiCached("microchronology", p ?? {});
export const fetchFigures = (p?: XuanShiPayload) => postXuanShiCached("figures", p ?? {});
export const fetchFigure = (slug: string) => postXuanShiCached("figure", { slug });
export const fetchTechniques = (p?: XuanShiPayload) => postXuanShiCached("techniques", p || {});
export const fetchTechnique = (slug: string) => postXuanShiCached("technique", { slug });
export const fetchCelestialTerms = () => postXuanShiCached("celestial-terms", {});
export const fetchCelestialTerm = (slug: string) => postXuanShiCached("celestial-term", { slug });
export const fetchDynasties = () => postXuanShiCached("dynasties", {});
export const fetchDynasty = (slug: string) => postXuanShiCached("dynasty", { slug });
export const fetchStories = (p?: XuanShiPayload) => postXuanShiCached("stories", p || {});
export const fetchStory = (slug: string) => postXuanShiCached("story", { slug });
export const fetchChannels = () => postXuanShiCached("channels", {});
export async function fetchMap(period?: string): Promise<MapData> {
  const result = await postXuanShi("map", { period });
  if (!Array.isArray(result?.points) || result.total !== result.points.length) {
    throw new Error("地图服务返回的数据不完整");
  }
  return result;
}
export const fetchPersonsGraph = (p?: XuanShiPayload) => postXuanShi("persons-graph", p || {});
export function fetchTimeline(): Promise<TimelineData>;
export function fetchTimeline(p: { macro: string; limit?: number }): Promise<{ drilldown: XuanxueEventItem[] }>;
export function fetchTimeline(p?: XuanShiPayload): Promise<TimelineData | { drilldown: XuanxueEventItem[] }>;
export function fetchTimeline(
  p?: XuanShiPayload | { macro?: string; limit?: number },
): Promise<TimelineData | { drilldown: XuanxueEventItem[] }> {
  return postXuanShi("timeline", (p as XuanShiPayload) || {});
}
export const fetchSearch = (p?: XuanShiPayload) => postXuanShi("search", p ?? {});
export const fetchFacets = (p?: XuanShiPayload) => postXuanShi("facets", p || {});
export const fetchEventsMeta = (tradition?: string) => postXuanShiCached("events_meta", { tradition: tradition || "" });
export const fetchDaily = (date?: string) => postXuanShi("daily", { date });

export {
  CELESTIAL_CANONICAL_OMENS,
  CELESTIAL_MACROS,
  compareXuanxueEvents,
  executeSql,
  extractModernYear,
  getEffectiveYear,
  getWasmSqliteState,
  initSqliteWasm,
  summarizeCelestialEvents,
  type CelestialSummaryResult,
  type SqlQueryResult,
  type WasmSqliteEngineState,
};
