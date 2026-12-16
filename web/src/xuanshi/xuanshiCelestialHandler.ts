/**
 * 星象大典、天象微年表与十年天象统计处理器
 */

import { getAllCelestial } from "./xuanshiCoreLoader";
import { getCelestialSummaryData, getDecadeOmensData } from "./xuanshiGeoAndTimeline";
import {
  asPayload,
  intField,
  matchesAnyQuery,
  optIntField,
  queryAlternatives,
  strField,
} from "./xuanshiQueryUtils";
import type {
  CelestialEventItem,
  CelestialSummaryResult,
  CelestialTermProfileResponse,
  DecadeOmensData,
  MicrochronologyEventItem,
  MicrochronologyResponse,
  XuanShiCelestialResponse,
} from "./xuanshiTypes";

export const CELESTIAL_MACROS = [
  "西周", "春秋", "战国", "秦", "西汉", "新莽", "东汉", "三国", "西晋", "东晋",
  "十六国", "南朝", "北朝", "隋", "唐", "五代", "北宋", "南宋", "辽", "金",
  "西夏", "元", "明",
];

export const CELESTIAL_CANONICAL_OMENS = [
  "日食", "月食", "月犯", "流星", "彗孛", "客星", "五星",
  "太白昼见", "老人星", "北斗", "合聚", "星变", "云气", "其他",
];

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
    const src = e.source_label || e.source;
    if (src) bySource[src] = (bySource[src] || 0) + 1;
    if (e.history) byHist[e.history] = (byHist[e.history] || 0) + 1;
    if (e.dynasty) byDyn[e.dynasty] = (byDyn[e.dynasty] || 0) + 1;
    if (e.omen) byOmen[e.omen] = (byOmen[e.omen] || 0) + 1;

    const yr = typeof e.year === "number" ? e.year : e.year ? parseInt(String(e.year), 10) : null;
    if (yr !== null && !isNaN(yr)) {
      with_year++;
      const dec = Math.floor(yr / 10) * 10;
      byDecade[dec] = (byDecade[dec] || 0) + 1;
    }

    if (e.has_crosswalk) has_crosswalk++;
    if (e.in_chapter) in_chapter++;

    if (e.dynasty && e.omen && e.omen !== "未分类") {
      const k = `${e.dynasty}|${e.omen}`;
      matrix[k] = (matrix[k] || 0) + 1;
    }
  }

  const macroOrder = CELESTIAL_MACROS.filter((m) => byDyn[m] !== undefined);
  const omenOrder = CELESTIAL_CANONICAL_OMENS.filter(
    (o) => byOmen[o] !== undefined && o !== "未分类" && o !== "其他",
  );

  const matrix_rows = macroOrder.map((m) => ({
    macro: m,
    total: byDyn[m] || 0,
    cells: omenOrder.map((o) => ({ omen: o, n: matrix[`${m}|${o}`] || 0 })),
  }));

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

export async function handleCelestial(rawPayload: unknown = {}): Promise<XuanShiCelestialResponse> {
  const payload = asPayload(rawPayload);
  if (!_cachedGlobalSummary) {
    const precomputed = await getCelestialSummaryData();
    if (precomputed) _cachedGlobalSummary = precomputed;
  }
  const all = await getAllCelestial();
  if (!_cachedGlobalSummary) {
    _cachedGlobalSummary = summarizeCelestialEvents(all);
  }

  const dynasty = strField(payload, "dynasty");
  const omen = strField(payload, "omen");
  const history = strField(payload, "history");
  const source = strField(payload, "source");

  const yearFrom = optIntField(payload, "year_from", "yearFrom");
  const yearTo = optIntField(payload, "year_to", "yearTo");

  const hasCrosswalkRaw = payload.has_crosswalk !== undefined && payload.has_crosswalk !== null
    ? payload.has_crosswalk
    : payload.crosswalk;
  const hasCrosswalk = hasCrosswalkRaw !== undefined && hasCrosswalkRaw !== null && hasCrosswalkRaw !== ""
    ? hasCrosswalkRaw === "1" || hasCrosswalkRaw === true || hasCrosswalkRaw === 1
    : undefined;

  const inChapterRaw = payload.in_chapter !== undefined && payload.in_chapter !== null
    ? payload.in_chapter
    : payload.inChapter;
  const inChapter = inChapterRaw !== undefined && inChapterRaw !== null && inChapterRaw !== ""
    ? inChapterRaw === "1" || inChapterRaw === true || inChapterRaw === 1
    : undefined;

  const keyword = queryAlternatives(payload, "keyword", "q");
  const page = Math.max(1, intField(payload, 1, "page"));
  const pageSize = Math.max(1, Math.min(intField(payload, 20, "page_size", "pageSize"), 200));

  let filtered = all;

  if (dynasty && dynasty !== "全部") filtered = filtered.filter((c) => c.dynasty === dynasty);
  if (omen && omen !== "全部") filtered = filtered.filter((c) => c.omen === omen);
  if (history && history !== "全部") filtered = filtered.filter((c) => c.history === history);
  if (source && source !== "全部") {
    filtered = filtered.filter((c) => c.source_label === source || c.source === source);
  }
  if (yearFrom !== undefined && !isNaN(yearFrom)) {
    filtered = filtered.filter((c) => {
      const yr = typeof c.year === "number" ? c.year : c.year ? parseInt(String(c.year), 10) : null;
      return yr !== null && !isNaN(yr) && yr >= yearFrom;
    });
  }
  if (yearTo !== undefined && !isNaN(yearTo)) {
    filtered = filtered.filter((c) => {
      const yr = typeof c.year === "number" ? c.year : c.year ? parseInt(String(c.year), 10) : null;
      return yr !== null && !isNaN(yr) && yr <= yearTo;
    });
  }
  if (hasCrosswalk !== undefined) filtered = filtered.filter((c) => !!c.has_crosswalk === hasCrosswalk);
  if (inChapter !== undefined) filtered = filtered.filter((c) => !!c.in_chapter === inChapter);
  if (keyword.length) {
    filtered = filtered.filter((c) => {
      const hay = [
        c.original,
        c.interpretation,
        c.date_phrase,
        c.subject,
        c.action,
        c.target,
        c.omen_raw,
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
      keyword.length,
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

export async function handleCelestialEvent(rawPayload: unknown = {}): Promise<CelestialEventItem> {
  const payload = asPayload(rawPayload);
  const eventId = strField(payload, "event_id", "id");
  if (!eventId) throw new Error("Missing celestial event_id");
  const all = await getAllCelestial();
  const found = all.find((c) => c.event_id === eventId);
  if (!found) throw new Error(`Celestial event not found: ${eventId}`);
  return found;
}

/** 提取 modern_date 中的公历年份（'0760-07-11' / '-0014-01-30' / '1011-03-08' -> number） */
export function extractModernYear(md?: string | number | null): number | null {
  if (!md) return null;
  const m = String(md).match(/^(-?\d{1,5})-/);
  if (!m) return null;
  const y = parseInt(m[1], 10);
  return isNaN(y) ? null : y;
}

/** 计算天象事件的有效公历年（对齐 upstream celestial.py effective_year） */
export function getEffectiveYear(c?: { year?: number | string | null; modern_date?: string | null } | null): number | null {
  if (!c) return null;
  if (c.year !== undefined && c.year !== null && c.year !== "") {
    const parsed = typeof c.year === "number" ? c.year : parseInt(String(c.year), 10);
    if (!isNaN(parsed)) return parsed;
  }
  return extractModernYear(c.modern_date);
}

export async function handleMicrochronology(rawPayload: unknown = {}): Promise<MicrochronologyResponse> {
  const payload = asPayload(rawPayload);
  const all = await getAllCelestial();
  const history = strField(payload, "history");
  const omenType = strField(payload, "omen_type", "omenType", "omen");
  const decade = optIntField(payload, "decade");
  const limitRaw = optIntField(payload, "limit");
  const limit = limitRaw !== undefined ? Math.max(0, limitRaw) : undefined;

  const CANONICAL_OMENS = new Set([
    "日食", "月食", "月犯", "五星", "客星", "彗孛", "流星", "星变", "云气", "风霾", "地震", "水旱", "物怪", "其它",
  ]);
  const isCanonicalOmen = Boolean(omenType && CANONICAL_OMENS.has(omenType));

  const hits: Array<{ item: CelestialEventItem; yr: number | null }> = [];
  const byHistCount: Record<string, number> = {};
  const byOmenCount: Record<string, number> = {};
  const byDecadeCount: Record<number, number> = {};
  const decadeOmensMap: Record<string, Record<string, number>> = {};
  let withYearCount = 0;

  for (const c of all) {
    if (history && history !== "全部" && c.history !== history) continue;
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

    const yr = getEffectiveYear(c);
    if (decade !== undefined && !isNaN(decade)) {
      if (yr === null || yr < decade || yr >= decade + 10) continue;
    }

    hits.push({ item: c, yr });
    if (c.history) byHistCount[c.history] = (byHistCount[c.history] || 0) + 1;
    if (c.omen) byOmenCount[c.omen] = (byOmenCount[c.omen] || 0) + 1;
    if (yr !== null) {
      withYearCount++;
      const dec = Math.floor(yr / 10) * 10;
      byDecadeCount[dec] = (byDecadeCount[dec] || 0) + 1;
      const decKey = String(dec);
      if (!decadeOmensMap[decKey]) decadeOmensMap[decKey] = {};
      const om = c.omen || "其它";
      decadeOmensMap[decKey][om] = (decadeOmensMap[decKey][om] || 0) + 1;
    }
  }

  hits.sort((a, b) => {
    const aNull = a.yr === null;
    const bNull = b.yr === null;
    if (aNull !== bNull) return aNull ? 1 : -1;
    if (!aNull && !bNull && a.yr !== b.yr) return (a.yr as number) - (b.yr as number);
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

  const events: MicrochronologyEventItem[] = kept.map((h) => {
    const r = h.item;
    return {
      event_id: r.event_id,
      history: r.history || "",
      volume_no: r.volume_no || "",
      paragraph_no: r.paragraph_no ?? "",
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

  const by_history: [string, number][] = Object.entries(byHistCount).sort((a, b) => b[1] - a[1]);
  const by_omen: [string, number][] = Object.entries(byOmenCount).sort((a, b) => b[1] - a[1]).slice(0, 30);
  const by_decade: [number, number][] = Object.entries(byDecadeCount)
    .map(([dec, count]) => [parseInt(dec, 10), count] as [number, number])
    .sort((a, b) => a[0] - b[0]);

  return {
    events,
    summary: {
      by_history,
      by_omen,
      by_decade,
      decade_omens: decadeOmensMap,
      total,
      with_year: withYearCount,
    },
  };
}

export async function handleDecadeOmens(_payload: unknown = {}): Promise<DecadeOmensData> {
  return await getDecadeOmensData();
}

export async function handleCelestialTermProfile(rawPayload: unknown = {}): Promise<CelestialTermProfileResponse> {
  const payload = asPayload(rawPayload);
  const omen = strField(payload, "omen", "label");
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
