/**
 * 编辑层与综合目录处理器（summary / figures / techniques / terms / dynasties / stories / channels / map / graph / timeline / search / daily）
 */

import { resolveAssetUrl } from "../utils/assetPath";
import { getAllCelestial, getAllEvents, getAllFigures, getCoreBundle, getFigureDetail } from "./xuanshiCoreLoader";
import { getMapData, getPersonsGraph, getTimelineData, getTimelineDrilldown } from "./xuanshiGeoAndTimeline";
import {
  asPayload,
  intField,
  matchesAnyQuery,
  queryAlternatives,
  rawStrField,
  strField,
} from "./xuanshiQueryUtils";
import type {
  CelestialTermItem,
  DailyPickResponse,
  DynastyItem,
  FigureDetailResponse,
  MapData,
  PersonsGraphData,
  StoryDetailResponse,
  TechniqueItem,
  TimelineData,
  XuanShiChannelItem,
  XuanShiEventFacets,
  XuanShiFiguresResponse,
  XuanShiSearchHit,
  XuanShiSearchResponse,
  XuanShiStoriesResponse,
  XuanShiSummaryResponse,
  XuanxueEventItem,
} from "./xuanshiTypes";

let cachedEditorialStats: Record<string, number | null> | null = null;
let cachedEventFacets: XuanShiEventFacets | null = null;

const EDITORIAL_STATS_KEYS = [
  "channels", "stories_published", "figures_published", "figures_total",
  "techniques_published", "celestial_terms", "dynasty_terms",
  "translations_published", "daily_picks",
] as const;

export function clearEditorialHandlerCache(): void {
  cachedEditorialStats = null;
  cachedEventFacets = null;
}

async function fetchEditorialAsset<T>(name: string): Promise<T> {
  const res = await fetch(resolveAssetUrl(`data/xuanshi/${name}`));
  if (!res.ok) throw new Error(`xuanshi editorial asset unavailable: ${name}`);
  return (await res.json()) as T;
}

/** 九项编辑统计：取不到即逐项 null，不以公开层计数冒充编辑层。 */
async function getEditorialStats(): Promise<Record<string, number | null>> {
  if (!cachedEditorialStats) {
    try {
      const asset = await fetchEditorialAsset<{ stats?: Record<string, unknown> }>("editorial_stats.json");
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

async function getEventFacets(): Promise<XuanShiEventFacets> {
  if (cachedEventFacets) return cachedEventFacets;
  try {
    const asset = await fetchEditorialAsset<{ facets?: XuanShiEventFacets }>("event_facets.json");
    if (asset && asset.facets) {
      cachedEventFacets = asset.facets;
      return cachedEventFacets;
    }
  } catch {}
  cachedEventFacets = { dynasties: [], histories: [], techniques: [], traditions: [] };
  return cachedEventFacets;
}

export async function handleSummary(): Promise<XuanShiSummaryResponse> {
  const core = await getCoreBundle();
  const eventFacets = await getEventFacets();
  const editorialStats = await getEditorialStats();
  const counts = core.summary?.counts || ({} as XuanShiSummaryResponse["counts"]);
  const histories = core.summary?.histories || [];
  return {
    ...core.summary,
    counts,
    events_by_tradition: core.summary?.events_by_tradition || { 正史: 1666, 野载: 6255 },
    editorial: editorialStats,
    event_facets: eventFacets,
    histories,
    health: {
      public_data_exists: true,
      editorial_exists: true,
    },
  };
}

export async function handleFigures(rawPayload: unknown = {}): Promise<XuanShiFiguresResponse> {
  const payload = asPayload(rawPayload);
  const all = await getAllFigures();
  const dynasty = strField(payload, "dynasty");
  const q = queryAlternatives(payload, "q");
  const limit = Math.max(1, intField(payload, 100, "limit"));
  const offset = Math.max(0, intField(payload, 0, "offset"));
  const statusParam = payload.status !== undefined ? String(payload.status).trim() : "";
  const status = statusParam === "all" || statusParam === "全部" || !statusParam ? null : statusParam;

  let filtered = all;
  if (status) filtered = filtered.filter((f) => f.status === status);
  if (dynasty && dynasty !== "全部") filtered = filtered.filter((f) => f.dynasty === dynasty);
  if (q.length) {
    filtered = filtered.filter(
      (f) =>
        matchesAnyQuery(f.name || "", q) ||
        matchesAnyQuery(f.alt_names || "", q) ||
        matchesAnyQuery(f.pinyin || "", q),
    );
  }

  filtered = filtered.toSorted((a, b) => {
    const aNull = a.birth_year === null || a.birth_year === undefined;
    const bNull = b.birth_year === null || b.birth_year === undefined;
    if (aNull !== bNull) return aNull ? 1 : -1;
    if (!aNull && !bNull && a.birth_year !== b.birth_year) {
      return (a.birth_year as number) - (b.birth_year as number);
    }
    return (a.name || "").localeCompare(b.name || "", "zh-CN");
  });

  let dynastyBase = all;
  if (status) dynastyBase = dynastyBase.filter((f) => f.status === status);
  const dynCountMap: Record<string, number> = {};
  dynastyBase.forEach((f) => {
    if (f.dynasty && f.dynasty.trim()) {
      dynCountMap[f.dynasty] = (dynCountMap[f.dynasty] || 0) + 1;
    }
  });

  const MACRO_DYNASTIES = [
    "上古", "夏", "商", "西周", "春秋", "战国", "秦", "西汉", "新莽", "东汉", "三国", "西晋", "东晋",
    "十六国", "南朝", "北朝", "隋", "唐", "五代", "北宋", "南宋", "辽", "金",
    "西夏", "元", "明", "清", "近代", "当代",
  ];
  const macroOrder = new Map(MACRO_DYNASTIES.map((m, i) => [m, i]));
  const dynasties: [string, number][] = Object.entries(dynCountMap).sort((a, b) => {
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

export async function handleFigure(rawPayload: unknown = {}): Promise<FigureDetailResponse> {
  const payload = asPayload(rawPayload);
  const slug = rawStrField(payload, "slug");
  if (!slug) throw new Error("Missing figure slug");
  const detail = await getFigureDetail(slug);
  if (!detail) throw new Error(`Figure not found: ${slug}`);
  return {
    ...detail,
    figure: detail,
    links: detail.links || [],
    related_events: detail.related_events || [],
    stories: detail.stories || [],
  };
}

export async function handleTechniques(rawPayload: unknown = {}): Promise<TechniqueItem[]> {
  const payload = asPayload(rawPayload);
  const core = await getCoreBundle();
  let list = core.techniques;
  const category = rawStrField(payload, "category");
  if (category && category !== "全部") list = list.filter((t) => t.category === category);
  return list;
}

export async function handleTechnique(rawPayload: unknown = {}): Promise<TechniqueItem> {
  const payload = asPayload(rawPayload);
  const slug = rawStrField(payload, "slug");
  const core = await getCoreBundle();
  const found = core.techniques.find((t) => t.slug === slug);
  if (!found) throw new Error(`Technique not found: ${slug}`);
  return found;
}

export async function handleCelestialTerms(): Promise<CelestialTermItem[]> {
  const core = await getCoreBundle();
  return core.celestial_terms;
}

export async function handleCelestialTerm(rawPayload: unknown = {}): Promise<CelestialTermItem> {
  const payload = asPayload(rawPayload);
  const slug = rawStrField(payload, "slug");
  const core = await getCoreBundle();
  const found = core.celestial_terms.find((t) => t.slug === slug);
  if (!found) throw new Error(`Celestial term not found: ${slug}`);
  return found;
}

export async function handleDynasties(): Promise<DynastyItem[]> {
  const core = await getCoreBundle();
  return core.dynasty_terms;
}

export async function handleDynasty(rawPayload: unknown = {}): Promise<DynastyItem> {
  const payload = asPayload(rawPayload);
  const slug = rawStrField(payload, "slug");
  const core = await getCoreBundle();
  const found = core.dynasty_terms.find((d) => d.slug === slug);
  if (!found) throw new Error(`Dynasty not found: ${slug}`);
  return found;
}

export async function handleStories(rawPayload: unknown = {}): Promise<XuanShiStoriesResponse> {
  const payload = asPayload(rawPayload);
  const core = await getCoreBundle();
  let list = core.stories;
  const dynasty = rawStrField(payload, "dynasty");
  const q = queryAlternatives(payload, "search_text", "q");
  const limit = Math.max(1, intField(payload, 50, "limit"));
  const offset = Math.max(0, intField(payload, 0, "offset"));

  const statusRaw = payload.status !== undefined && payload.status !== null ? String(payload.status).trim() : "";
  const status = statusRaw || "published";
  list = list.filter((s) => s.status === status);

  if (dynasty && dynasty !== "全部") list = list.filter((s) => s.dynasty === dynasty);
  if (q.length) {
    list = list.filter((s) =>
      [s.title, s.subtitle, s.summary, s.body_md].some((field) => matchesAnyQuery(field || "", q)),
    );
  }

  return {
    items: list.slice(offset, offset + limit),
    total: list.length,
    limit,
    offset,
  };
}

export async function handleStory(rawPayload: unknown = {}): Promise<StoryDetailResponse> {
  const payload = asPayload(rawPayload);
  const slug = rawStrField(payload, "slug");
  const core = await getCoreBundle();
  const found = core.stories.find((s) => s.slug === slug);
  if (!found) throw new Error(`Story not found: ${slug}`);
  return { ...found, sources: found.sources || [] };
}

export async function handleChannels(): Promise<XuanShiChannelItem[]> {
  try {
    const ch = await fetchEditorialAsset<{ channels?: XuanShiChannelItem[] }>("editorial_channels.json");
    return Array.isArray(ch?.channels) ? ch.channels : [];
  } catch {
    return [];
  }
}

export async function handleMap(rawPayload: unknown = {}): Promise<MapData & { all_total: number | null }> {
  const payload = asPayload(rawPayload);
  return await getMapData(payload.period);
}

export async function handlePersonsGraph(rawPayload: unknown = {}): Promise<PersonsGraphData> {
  const payload = asPayload(rawPayload);
  const minWeight = intField(payload, 2, "min_weight", "minWeight") || 2;
  const topN = intField(payload, 70, "top_n", "topN") || 70;
  return await getPersonsGraph(minWeight, topN);
}

export async function handleTimeline(
  rawPayload: unknown = {},
): Promise<TimelineData | { drilldown: XuanxueEventItem[] }> {
  const payload = asPayload(rawPayload);
  const macro = strField(payload, "macro");
  const limit = Math.max(1, intField(payload, 80, "limit"));
  if (macro) {
    const drilldown = await getTimelineDrilldown(macro, limit);
    return { drilldown };
  }
  return await getTimelineData();
}

export async function handleSearch(rawPayload: unknown = {}): Promise<XuanShiSearchResponse> {
  const payload = asPayload(rawPayload);
  const q = queryAlternatives(payload, "q", "query");
  const limit = Math.max(1, intField(payload, 30, "limit"));
  if (!q.length) return { items: [], total: 0 };

  const [events, celestial, figures] = await Promise.all([
    getAllEvents(),
    getAllCelestial(),
    getAllFigures(),
  ]);

  const eventHits: XuanShiSearchHit[] = events
    .filter((e) => matchesAnyQuery(e.title || "", q) || matchesAnyQuery(e.original_text || "", q))
    .slice(0, 15)
    .map((e) => ({ ...e, _kind: "event" as const }));

  const celestialHits: XuanShiSearchHit[] = celestial
    .filter((c) => matchesAnyQuery(c.original || "", q) || matchesAnyQuery(c.omen || "", q))
    .slice(0, 10)
    .map((c) => ({ ...c, _kind: "celestial" as const }));

  const figureHits: XuanShiSearchHit[] = figures
    .filter((f) => matchesAnyQuery(f.name || "", q) || matchesAnyQuery(f.pinyin || "", q))
    .slice(0, 10)
    .map((f) => ({ ...f, _kind: "figure" as const }));

  const items = [...eventHits, ...figureHits, ...celestialHits].slice(0, limit);
  return { items, total: items.length };
}

export async function handleDaily(rawPayload: unknown = {}): Promise<DailyPickResponse> {
  const payload = asPayload(rawPayload);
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
  const dateStr = rawStrField(payload, "date") || pick.date_key || "today";
  return {
    ...pick,
    date: dateStr,
    daily_picks: core.daily_picks && core.daily_picks.length > 0 ? core.daily_picks : [pick],
    title: pick.title || (story && story.title) || "今日精选",
    blurb: pick.blurb || (story && story.summary) || "",
    figure: fig,
    story,
    event,
    celestial: cel,
  };
}
