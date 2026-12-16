import type { UserProfile } from "../profile/profileManager";
import FALLBACK_PERSONS_GRAPH from "../assets/persons_graph.json";
import FALLBACK_MAP_POINTS_ASSET from "../assets/xuanshi/fallback_map_points.json";
import FALLBACK_TIMELINE_ASSET from "../assets/xuanshi/fallback_timeline.json";
import FALLBACK_FACETS_ASSET from "../assets/xuanshi/fallback_facets.json";
import { resolveChartDate } from "./xuanshiDate";
import { resolveAssetUrl } from "../utils/assetPath";
import { getAllEvents } from "./xuanshiCoreLoader";
import type {
  CelestialEventItem,
  CelestialSummaryResult,
  DecadeOmensData,
  FacetsData,
  MapData,
  MapPointItem,
  PersonEdgeItem,
  PersonsGraphData,
  TimelineData,
  XuanxueEventItem,
} from "./xuanshiTypes";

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

/** 经度 → 地方平时时区串 '±HH:MM'。 */
function lmtZoneOfLon(lon: number): string {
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
  return {
    y,
    date: `${m[1].startsWith("-") ? "-" : ""}${String(Math.abs(y)).padStart(4, "0")}-${String(m[2]).padStart(2, "0")}-${String(m[3]).padStart(2, "0")}`,
  };
}

/** 玄学事件 → 排盘档案。只认真实日期依据；无日期返回 null。 */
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

/** 历代天象 → 排盘档案。只认真实 modern_date/year；无日期返回 null。 */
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

let cachedMapPoints: MapPointItem[] | null = null;
let mapPointsRequest: Promise<MapPointItem[] | null> | null = null;
let personsPairsRequest: Promise<PersonEdgeItem[] | null> | null = null;
let cachedTimelineData: TimelineData | null = null;
let cachedDecadeOmens: DecadeOmensData | null = null;
let cachedCelestialSummary: CelestialSummaryResult | null = null;
let cachedFacetsData: FacetsData | null = null;

const FALLBACK_MAP_POINTS: MapPointItem[] = FALLBACK_MAP_POINTS_ASSET as unknown as MapPointItem[];
const FALLBACK_TIMELINE: TimelineData = FALLBACK_TIMELINE_ASSET as unknown as TimelineData;
export const FALLBACK_FACETS: FacetsData = FALLBACK_FACETS_ASSET as unknown as FacetsData;

// 细朝代含其粗桶映射
const MAP_PERIOD_BUCKET: Record<string, string> = {
  西周: "先秦两汉", 春秋: "先秦两汉", 战国: "先秦两汉", 秦: "先秦两汉", 西汉: "先秦两汉", 新莽: "先秦两汉",
  东汉: "东汉", 三国: "三国", 西晋: "两晋", 东晋: "两晋", 十六国: "南北朝", 南朝: "南北朝", 北朝: "南北朝",
  隋: "隋", 唐: "唐", 五代: "五代", 北宋: "宋", 南宋: "宋", 辽: "辽金", 金: "辽金", 西夏: "辽金",
  元: "元", 明: "明",
};

export function mapPeriodKeys(period?: unknown): string[] {
  const p = typeof period === "string" ? period.trim() : period == null ? "" : JSON.stringify(period);
  if (!p) return [];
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
    const { points, total } = (await response.json()) as { points?: MapPointItem[]; total?: number };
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

function loadPersonsPairs(): Promise<PersonEdgeItem[] | null> {
  personsPairsRequest ??= (async () => {
    try {
      const res = await fetch(resolveAssetUrl("data/xuanshi/persons_pairs.json"));
      if (res.ok) {
        const data = (await res.json()) as { pairs?: PersonEdgeItem[] } | null;
        if (Array.isArray(data?.pairs) && data.pairs.length > 0) return data.pairs;
      }
    } catch {}
    return null;
  })().then((pairs) => {
    if (!pairs) personsPairsRequest = null;
    return pairs;
  });
  return personsPairsRequest;
}

export async function getPersonsGraph(minWeight: number = 2, topN: number = 80): Promise<PersonsGraphData> {
  const pairs = await loadPersonsPairs();
  const rows = (pairs ?? FALLBACK_PERSONS_GRAPH.edges).filter((edge) => edge.weight >= minWeight);
  const degree = new Map<string, number>();
  for (const { source, target, weight } of rows) {
    degree.set(source, (degree.get(source) ?? 0) + weight);
    degree.set(target, (degree.get(target) ?? 0) + weight);
  }
  const top = new Set(
    [...degree]
      .sort(([, left], [, right]) => right - left)
      .slice(0, topN)
      .map(([name]) => name),
  );
  const edges = rows.filter((edge) => top.has(edge.source) && top.has(edge.target)).map((edge) => ({ ...edge }));
  const used = new Set(edges.flatMap((edge) => [edge.source, edge.target]));
  const nodes = [...used]
    .map((id) => ({ id, weight: degree.get(id)! }))
    .sort((left, right) => right.weight - left.weight || (left.id < right.id ? -1 : left.id > right.id ? 1 : 0));
  return { nodes, edges, count: nodes.length, edgeCount: edges.length, ...(!pairs && { partial: true }) };
}

// 60+ 条子字符串 → macro 的映射；命中第一个即停
const MICRO_TO_MACRO: [string, string][] = [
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
  ["后梁", "五代"], ["后唐", "五代"], ["后晋", "五代"], ["后汉", "五代"],
  ["后周", "五代"], ["五代", "五代"],
  ["徽宗", "北宋"], ["钦宗", "北宋"], ["神宗", "北宋"], ["哲宗", "北宋"],
  ["宋初", "北宋"], ["北宋", "北宋"], ["徽宗朝", "北宋"],
  ["高宗", "南宋"], ["孝宗", "南宋"], ["宁宗", "南宋"], ["理宗", "南宋"],
  ["度宗", "南宋"], ["南宋", "南宋"],
  ["宋", "北宋"], ["宋代", "北宋"],
  ["辽", "辽"], ["金", "金"], ["元", "元"], ["元代", "元"], ["元廷", "元"],
  ["洪武", "明"], ["建文", "明"], ["永乐", "明"], ["洪熙", "明"],
  ["宣德", "明"], ["正统", "明"], ["景泰", "明"], ["天顺", "明"],
  ["成化", "明"], ["弘治", "明"], ["正德", "明"], ["嘉靖", "明"],
  ["隆庆", "明"], ["万历", "明"], ["泰昌", "明"], ["天启", "明"],
  ["崇祯", "明"], ["明初", "明"], ["明末", "明"], ["明代", "明"], ["明", "明"],
  ["隋文帝", "隋"], ["隋炀帝", "隋"], ["开皇", "隋"], ["大业", "隋"],
  ["隋", "隋"],
  ["北魏", "北朝"], ["东魏", "北朝"], ["西魏", "北朝"], ["北齐", "北朝"],
  ["北周", "北朝"],
  ["刘宋", "南朝"], ["萧齐", "南朝"], ["南齐", "南朝"], ["萧梁", "南朝"],
  ["陈朝", "南朝"], ["南朝", "南朝"],
  ["西晋", "西晋"], ["东晋", "东晋"], ["晋", "西晋"],
  ["曹魏", "三国"], ["孙吴", "三国"], ["东吴", "三国"], ["蜀汉", "三国"],
  ["三国", "三国"],
  ["前秦", "十六国"], ["后赵", "十六国"], ["前赵", "十六国"],
  ["十六国", "十六国"],
  ["西汉武帝", "西汉"], ["武帝", "西汉"], ["汉武帝", "西汉"],
  ["西汉", "西汉"], ["前汉", "西汉"],
  ["新莽", "新莽"], ["王莽", "新莽"],
  ["东汉", "东汉"], ["后汉", "东汉"],
  ["汉", "西汉"],
  ["秦末", "秦"], ["秦", "秦"],
  ["战国", "战国"],
  ["春秋", "春秋"],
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
  const ordered = allEvents.toSorted((a, b) =>
    a.event_id < b.event_id ? -1 : a.event_id > b.event_id ? 1 : 0,
  );
  const out: XuanxueEventItem[] = [];
  for (const e of ordered) {
    const m = classifyPeriodToMacro(e.period, e.dynasty);
    if (m === macro) {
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
        cachedTimelineData = (await res.json()) as TimelineData;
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
        cachedDecadeOmens = (await res.json()) as DecadeOmensData;
      }
    } catch {}
  }
  return cachedDecadeOmens || { decades: [], series: [], top_omens: [] };
}

export async function getCelestialSummaryData(): Promise<CelestialSummaryResult | null> {
  if (!cachedCelestialSummary) {
    try {
      const res = await fetch(resolveAssetUrl("data/xuanshi/celestial_summary.json"));
      if (res.ok) {
        cachedCelestialSummary = (await res.json()) as CelestialSummaryResult;
      }
    } catch {}
  }
  return cachedCelestialSummary;
}

export async function getFacetsData(): Promise<FacetsData> {
  if (!cachedFacetsData) {
    try {
      const res = await fetch(resolveAssetUrl("data/xuanshi/facets_data.json"));
      if (res.ok) {
        cachedFacetsData = (await res.json()) as FacetsData;
      }
    } catch {}
  }
  return cachedFacetsData || FALLBACK_FACETS;
}
