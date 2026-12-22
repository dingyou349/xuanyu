/**
 * 玄学史 Rust WASM Worker 分派适配器
 * 负责将高计算/大数据集动作转发至后台线程，并把复合视图（events_meta / search）与轻量元数据拼装成同构契约。
 */

import { getAllFigures, getCoreBundle } from "../xuanshiCoreLoader";
import { getFacetsData } from "../xuanshiGeoAndTimeline";
import { intField, matchesAnyQuery, queryAlternatives, type XuanShiPayload } from "../xuanshiQueryUtils";
import type {
  CelestialEventItem,
  XuanShiEventsMetaResponse,
  XuanShiSearchResponse,
  XuanxueEventItem,
} from "../xuanshiTypes";
import { queryXuanshiWasm } from "./xuanshiWorkerClient";

const DIRECT_WASM_ACTIONS = new Set([
  "celestial",
  "celestial_event",
  "microchronology",
  "celestial_term_profile",
  "events",
  "event",
  "facets",
]);

export async function tryDispatchXuanshiWasm(
  normAction: string,
  payload: XuanShiPayload,
): Promise<unknown | null> {
  if (DIRECT_WASM_ACTIONS.has(normAction)) {
    return await queryXuanshiWasm(normAction, payload);
  }

  if (normAction === "events_meta") {
    const coreMeta = await queryXuanshiWasm<{
      tradition: string;
      stats: XuanShiEventsMetaResponse["stats"];
      all_dynasties: XuanShiEventsMetaResponse["all_dynasties"];
      tradition_tabs: XuanShiEventsMetaResponse["tradition_tabs"];
    }>("events_meta_core", payload);
    if (!coreMeta) return null;
    const [facets, core] = await Promise.all([getFacetsData(), getCoreBundle()]);
    return {
      ...coreMeta,
      counts: core.summary.counts,
      dynasty_cards: facets.options.dynasty.slice(0, 12),
      traditions: facets.traditions,
    } satisfies XuanShiEventsMetaResponse;
  }

  if (normAction === "search") {
    const q = queryAlternatives(payload, "q", "query");
    const limit = Math.max(1, intField(payload, 30, "limit"));
    if (!q.length) return { items: [], total: 0 } satisfies XuanShiSearchResponse;
    const [wasmHits, figures] = await Promise.all([
      queryXuanshiWasm<{ events: XuanxueEventItem[]; celestial: CelestialEventItem[] }>("search_index", {
        queries: q,
        event_limit: 15,
        celestial_limit: 10,
      }),
      getAllFigures(),
    ]);
    if (!wasmHits) return null;
    const eventHits = wasmHits.events.map((e) => ({ ...e, _kind: "event" as const }));
    const celestialHits = wasmHits.celestial.map((c) => ({ ...c, _kind: "celestial" as const }));
    const figureHits = figures
      .filter((f) => matchesAnyQuery(f.name || "", q) || matchesAnyQuery(f.pinyin || "", q))
      .slice(0, 10)
      .map((f) => ({ ...f, _kind: "figure" as const }));
    const items = [...eventHits, ...figureHits, ...celestialHits].slice(0, limit);
    return { items, total: items.length } satisfies XuanShiSearchResponse;
  }

  return null;
}
