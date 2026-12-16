/**
 * 玄学事件、多维分面检索与元信息处理器 (events / event / facets / events_meta)
 */

import { getAllEvents, getCoreBundle } from "./xuanshiCoreLoader";
import { getFacetsData } from "./xuanshiGeoAndTimeline";
import {
  asPayload,
  intField,
  matchesAnyQuery,
  queryAlternatives,
  strField,
  stringListField,
  type XuanShiPayload,
} from "./xuanshiQueryUtils";
import type {
  FacetsData,
  XuanShiEventsMetaResponse,
  XuanShiEventsResponse,
  XuanxueEventItem,
} from "./xuanshiTypes";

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

export async function handleEvents(rawPayload: unknown = {}): Promise<XuanShiEventsResponse> {
  const payload = asPayload(rawPayload);
  const all = await getAllEvents();
  const q = queryAlternatives(payload, "q");
  const tradition = strField(payload, "tradition");
  const evidence = strField(payload, "evidence");
  const dynasties = stringListField(payload, "dynasties", "dynasty");
  const histories = stringListField(payload, "histories", "history");
  const techniques = stringListField(payload, "techniques", "technique");

  const page = Math.max(1, intField(payload, 1, "page"));
  const pageSize = Math.max(1, intField(payload, 30, "page_size", "pageSize"));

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

  filtered = filtered.toSorted(compareXuanxueEvents);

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

export async function handleEvent(rawPayload: unknown = {}): Promise<XuanxueEventItem> {
  const payload = asPayload(rawPayload);
  const eventId = strField(payload, "event_id", "id");
  if (!eventId) throw new Error("Missing event_id");
  const all = await getAllEvents();
  const found = all.find((e) => e.event_id === eventId);
  if (!found) throw new Error(`Event not found: ${eventId}`);

  const byId = new Map<string, XuanxueEventItem>(all.map((e) => [e.event_id, e]));
  const related: XuanxueEventItem[] = [];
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

  const same_dyn: XuanxueEventItem[] = [];
  const same_hist: XuanxueEventItem[] = [];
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
  events: XuanxueEventItem[],
  opts: {
    tradition?: string;
    qAlternatives?: string[];
    dynasties?: string[];
    techniques?: string[];
    histories?: string[];
    evidence?: string;
  },
): XuanxueEventItem[] {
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
      const evTechs = (e.techniques || "").split(";").map((t: string) => t.trim()).filter(Boolean);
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

export async function handleFacets(rawPayload: unknown = {}): Promise<FacetsData> {
  const payload: XuanShiPayload = asPayload(rawPayload);
  const trad = strField(payload, "tradition") === "野载" ? "野载" : "正史";
  const qAlternatives = queryAlternatives(payload, "q");
  const dynasties = stringListField(payload, "dynasties", "dynasty");
  const techniques = stringListField(payload, "techniques", "technique");
  const histories = stringListField(payload, "histories", "history");
  const evidence = strField(payload, "evidence");

  const all = await getAllEvents();
  const scoped = all.filter((e) => (e.tradition || "正史") === trad);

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
    const tList = (e.techniques || "").split(";").map((t: string) => t.trim()).filter(Boolean);
    tList.forEach((t: string) => {
      techCounter.set(t, (techCounter.get(t) || 0) + 1);
    });
  });

  const techNames = Array.from(techCounter.entries()).sort((a, b) => b[1] - a[1]).slice(0, 24).map((e) => e[0]);
  const histNames = Array.from(histCounter.entries()).sort((a, b) => b[1] - a[1]).map((e) => e[0]);
  const evNames = ["高", "中", "低"];

  function countWith(dim: string, value: string): number {
    let d = dynasties;
    let t = techniques;
    let h = histories;
    let ev = evidence;
    if (dim === "dynasty") d = [value];
    else if (dim === "technique") t = [value];
    else if (dim === "history") h = [value];
    else if (dim === "evidence") ev = value;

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

export async function handleEventsMeta(rawPayload: unknown = {}): Promise<XuanShiEventsMetaResponse> {
  const payload = asPayload(rawPayload);
  const trad = strField(payload, "tradition") === "野载" ? "野载" : "正史";
  const all = await getAllEvents();
  const scoped = all.filter((e) => (e.tradition || "正史") === trad);
  const total = scoped.length;
  const translated = scoped.filter((e) => (e.modern_text || "").trim().length > 0).length;

  const groups = trad === "正史" ? FACET_DYNASTY_GROUPS : FACET_CORPUS_GROUPS;
  const byDyn: Record<string, XuanxueEventItem[]> = {};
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
      return { name, icon, count: evs.length, histories };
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
    counts: core.summary.counts,
    dynasty_cards: facets.options.dynasty.slice(0, 12),
    traditions: facets.traditions,
  };
}
