/**
 * 玄学史离线兜底数据的**派生规则**（纯函数，唯一来源＝随包真实库 public/data/xuanshi/*.json）。
 *
 * 契约（严禁造假）：
 * - 兜底里的每一条都必须逐字来自真实库：本模块只做「切片 + JSON 字符串字段解析」，不改写任何数值；
 * - 切片规模登记在 XUANSHI_FALLBACK_SLICES，改规模必须同时更新脚本与测试；
 * - 生成脚本 scripts/generate-xuanshi-fallback-assets.cjs 与测试 tests/xuanshi-fallback-honest.test.ts
 *   共用本模块，保证「兜底 = 真实库的登记子集」永不漂移。
 */

/** 兜底切片规模（真实库总量远大于此，切片只为控制离线包体积；顺序＝真实库顺序）。 */
export const XUANSHI_FALLBACK_SLICES = {
  techniques: 12,          // 真实库 12（全量）
  celestialTerms: 14,      // 真实库 14（全量）
  dynastyTerms: 22,        // 真实库 22（全量）
  stories: 12,             // 真实库 50
  dailyPicks: 6,           // 真实库 6（全量）
  topFigures: 12,          // 真实库 120
  featuredEvents: 8,       // 真实库 500
  featuredCelestial: 8,    // 真实库 500
  mapPoints: 12,           // 真实库 48（按 count 降序取前 12）
  timelineSeries: 22,      // 真实库 22（全量）
};

const take = (list, n) => (Array.isArray(list) ? list.slice(0, n) : []);

/** 核心包兜底：摘要逐字全量 + 各列表按登记规模切片（顺序保持真实库顺序）。 */
export function deriveCoreFallback(source) {
  const s = XUANSHI_FALLBACK_SLICES;
  return {
    summary: source.summary,
    techniques: take(source.techniques, s.techniques),
    celestial_terms: take(source.celestial_terms, s.celestialTerms),
    dynasty_terms: take(source.dynasty_terms, s.dynastyTerms),
    stories: take(source.stories, s.stories),
    daily_picks: take(source.daily_picks, s.dailyPicks),
    top_figures: take(source.top_figures, s.topFigures),
    featured_events: take(source.featured_events, s.featuredEvents),
    featured_celestial: take(source.featured_celestial, s.featuredCelestial),
  };
}

/** 地图点兜底：解析真实库的 *_json 串字段，按 count 降序取前 N（计数/坐标/名称原样照录）。 */
export function deriveMapPoints(source) {
  const points = Array.isArray(source && source.points) ? source.points : [];
  return points
    .slice()
    .sort((a, b) => (b.count || 0) - (a.count || 0))
    .slice(0, XUANSHI_FALLBACK_SLICES.mapPoints)
    .map((p) => ({
      modern: p.modern,
      lng: p.lng,
      lat: p.lat,
      count: p.count,
      ancient_names: JSON.parse(p.ancient_names_json || "[]"),
      by_period: JSON.parse(p.by_period_json || "{}"),
      by_history: JSON.parse(p.by_history_json || "{}"),
    }));
}

export default { XUANSHI_FALLBACK_SLICES, deriveCoreFallback, deriveMapPoints };
