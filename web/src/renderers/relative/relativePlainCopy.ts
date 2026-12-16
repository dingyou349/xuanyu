import { ZODIAC_SIGNS } from "../astro/astroConstants";
import { splitLongitudeDms } from "../shared/angleFormat";
import { asArray, asNullableRecord, asRecord } from "../astro/astroTypes";
import { normalizeStarId } from "../astroSettings/astroSettingsConstants";
import { aspectLabel, pointLabel } from "./relativePanelCommon";
import type { CompareAspectRow } from "./RelativeComparePanel";
import {
  CORE_PLANET_WEIGHT,
  KOOTA_PLAIN_GUIDE,
  NAKSHATRA_ZH_27,
  PAIR_PLAIN_MAP,
  RELATIVE_MODE_GUIDE,
  type RelativeModeGuide,
  type RelativeModeKey,
} from "./relativePlainCatalog";

export { KOOTA_PLAIN_GUIDE, RELATIVE_MODE_GUIDE };
export type { RelativeModeGuide, RelativeModeKey };

const MALIFIC_SET = new Set(["Mars", "Saturn", "Pluto", "Uranus"]);

function pairKey(a: string, b: string): string {
  return [normalizeStarId(a), normalizeStarId(b)].sort().join(":");
}

export interface ComparePlainItem {
  id: string;
  outerId: string;
  innerId: string;
  outerLabel: string;
  innerLabel: string;
  aspectDeg: number;
  aspectText: string;
  delta: number;
  nature: "harmonic" | "tension";
  meaning: string;
  pairTuple: [string, string];
}

export function extractComparePlainHighlights(
  rows: CompareAspectRow[] | undefined,
  outerName: string,
  innerName: string,
): {
  harmonic: ComparePlainItem[];
  tension: ComparePlainItem[];
  all: ComparePlainItem[];
} {
  if (!Array.isArray(rows)) return { harmonic: [], tension: [], all: [] };
  const items: Array<ComparePlainItem & { rank: number }> = [];
  for (const row of rows) {
    if (!row?.id || !Array.isArray(row.objects)) continue;
    for (const obj of row.objects) {
      if (!obj?.id || !Number.isFinite(Number(obj.aspect)) || !Number.isFinite(Number(obj.delta))) continue;
      const deg = Number(obj.aspect);
      const delta = Math.abs(Number(obj.delta));
      const normA = normalizeStarId(row.id);
      const normB = normalizeStarId(obj.id);
      const isTension = deg === 90 || deg === 180 || (deg === 0 && (MALIFIC_SET.has(normA) || MALIFIC_SET.has(normB)));
      const nature: "harmonic" | "tension" = isTension ? "tension" : "harmonic";
      const known = PAIR_PLAIN_MAP[pairKey(row.id, obj.id)];
      const outerLabel = pointLabel(row.id);
      const innerLabel = pointLabel(obj.id);
      const meaning = known
        ? known[nature]
        : nature === "harmonic"
          ? `${outerName}的${outerLabel}与${innerName}的${innerLabel}成${aspectLabel(deg)}，互动能量顺畅呼应，容易形成正向加持。`
          : `${outerName}的${outerLabel}与${innerName}的${innerLabel}成${aspectLabel(deg)}，能量碰撞较直接，需要耐心磨合与清晰沟通。`;
      const weight = (CORE_PLANET_WEIGHT[normA] ?? 2) + (CORE_PLANET_WEIGHT[normB] ?? 2);
      const rank = weight * 10 - delta * 18;
      items.push({
        id: `${row.id}-${deg}-${obj.id}-${delta.toFixed(3)}`,
        outerId: row.id,
        innerId: obj.id,
        outerLabel,
        innerLabel,
        aspectDeg: deg,
        aspectText: aspectLabel(deg),
        delta,
        nature,
        meaning,
        pairTuple: [row.id, obj.id],
        rank,
      });
    }
  }
  items.sort((x, y) => y.rank - x.rank || x.delta - y.delta);
  const all = items.map(({ rank: _rank, ...rest }) => rest);
  return {
    harmonic: all.filter((i) => i.nature === "harmonic"),
    tension: all.filter((i) => i.nature === "tension"),
    all,
  };
}

export interface DerivedAnchorSummary {
  id: string;
  label: string;
  signId: string;
  signSym: string;
  signZh: string;
  degText: string;
  houseText: string;
  retrograde: boolean;
}

export interface DerivedAspectBrief {
  aLabel: string;
  bLabel: string;
  aspectText: string;
  orbText: string;
  nature: "harmonic" | "tension";
}

function formatZodiacPosition(lon: number): { signId: string; signSym: string; signZh: string; degText: string } {
  const dms = splitLongitudeDms(lon);
  const sign = ZODIAC_SIGNS[dms.signIndex];
  return {
    signId: sign.id,
    signSym: sign.sym,
    signZh: sign.zh,
    degText: `${dms.deg}°${String(dms.min).padStart(2, "0")}′${String(dms.sec).padStart(2, "0")}″`,
  };
}

function formatHouseLabel(house: unknown): string {
  if (typeof house !== "string" || !house) return "";
  const m = /(\d+)/.exec(house);
  return m ? `${m[1]}宫` : house;
}

export function extractDerivedSinglePlainSummary(chartData: unknown): {
  anchors: Array<{ key: string; title: string; item: DerivedAnchorSummary | null }>;
  topAspects: DerivedAspectBrief[];
  objectCount: number;
} | null {
  const envelope = asRecord(chartData);
  const resultObj = asRecord(envelope.result);
  const chart = asNullableRecord(resultObj.chart) ?? asRecord(envelope.chart);
  const objects = asArray<Record<string, unknown>>(chart.objects);
  if (!objects.length) return null;

  const findAnchor = (ids: readonly string[], label: string): DerivedAnchorSummary | null => {
    const found = objects.find((obj) => ids.includes(String(obj?.id ?? "")) && Number.isFinite(Number(obj?.lon)));
    if (!found) return null;
    const pos = formatZodiacPosition(Number(found.lon));
    const speed = Number(found.lonspeed ?? found.speed);
    return {
      id: String(found.id),
      label,
      ...pos,
      houseText: formatHouseLabel(found.house),
      retrograde: Number.isFinite(speed) && speed < 0,
    };
  };

  const anchors = [
    { key: "Sun", title: "太阳 ☉（关系核心）", item: findAnchor(["Sun"], "太阳") },
    { key: "Moon", title: "月亮 ☽（情绪氛围）", item: findAnchor(["Moon"], "月亮") },
    { key: "Asc", title: "上升 ASC（外显气质）", item: findAnchor(["Asc", "ASC", "Ascendant"], "上升") },
    { key: "Venus", title: "金星 ♀（情感联结）", item: findAnchor(["Venus"], "金星") },
  ];

  const rawAsp = resultObj.aspects ?? chart.aspects;
  const rawAspObj = asNullableRecord(rawAsp);
  const normal = asNullableRecord(rawAspObj?.normalAsp);
  const flat: Array<{ a: string; b: string; deg: number; orb: number }> = [];
  if (Array.isArray(rawAsp)) {
    for (const rawRow of rawAsp) {
      const row = asRecord(rawRow);
      const a = String(row.p1 ?? row.a ?? "");
      const b = String(row.p2 ?? row.b ?? row.id ?? "");
      const deg = Number(row.aspectDeg ?? row.aspect ?? row.asp);
      const orb = Math.abs(Number(row.orb ?? row.delta));
      if (a && b && Number.isFinite(deg) && Number.isFinite(orb)) flat.push({ a, b, deg, orb });
    }
  } else if (normal) {
    const seen = new Set<string>();
    for (const [p1, rawBuckets] of Object.entries(normal)) {
      const buckets = asRecord(rawBuckets);
      const list = [
        ...asArray(buckets.Exact),
        ...asArray(buckets.Applicative),
        ...asArray(buckets.Separative),
        ...asArray(buckets.None),
        ...asArray(buckets.Obvious),
      ];
      for (const rawEntry of list) {
        const entry = asRecord(rawEntry);
        const p2 = String(entry.id ?? entry.p2 ?? "");
        const deg = Number(entry.asp ?? entry.aspect ?? entry.aspectDeg);
        const orb = Math.abs(Number(entry.orb ?? entry.delta));
        const sig = [p1, p2].sort().join(":") + `:${deg}`;
        if (p1 && p2 && Number.isFinite(deg) && Number.isFinite(orb) && !seen.has(sig)) {
          seen.add(sig);
          flat.push({ a: p1, b: p2, deg, orb });
        }
      }
    }
  }

  flat.sort((x, y) => x.orb - y.orb);
  const topAspects: DerivedAspectBrief[] = flat.slice(0, 6).map((item) => ({
    aLabel: pointLabel(item.a),
    bLabel: pointLabel(item.b),
    aspectText: aspectLabel(item.deg),
    orbText: `${item.orb.toFixed(2)}°`,
    nature: item.deg === 90 || item.deg === 180 ? "tension" : "harmonic",
  }));

  return { anchors, topAspects, objectCount: objects.length };
}

export interface ScoreThemeSummary {
  id: "emotion" | "attraction" | "rhythm";
  title: string;
  subtitle: string;
  positiveCount: number;
  tensionCount: number;
  netImpact: number;
  topItems: Array<{ a: string; b: string; aspect: number; orb: number; impact: number }>;
}

const EMOTION_BODIES = new Set(["Sun", "Moon", "Venus", "Juno", "Ceres"]);
const ATTRACTION_BODIES = new Set(["Venus", "Mars", "Pluto", "Uranus", "Asc"]);

export function groupScoreAspectsByTheme(
  highlights: Array<{ a: string; b: string; aspect: number; orb: number; impact: number }>,
  challenges: Array<{ a: string; b: string; aspect: number; orb: number; impact: number }>,
): ScoreThemeSummary[] {
  const buckets: Record<"emotion" | "attraction" | "rhythm", ScoreThemeSummary> = {
    emotion: {
      id: "emotion",
      title: "情感与共鸣",
      subtitle: "日 · 月 · 金星系交互",
      positiveCount: 0,
      tensionCount: 0,
      netImpact: 0,
      topItems: [],
    },
    attraction: {
      id: "attraction",
      title: "吸引与激情",
      subtitle: "金 · 火 · 冥 · 天 · 上升交互",
      positiveCount: 0,
      tensionCount: 0,
      netImpact: 0,
      topItems: [],
    },
    rhythm: {
      id: "rhythm",
      title: "沟通与步调",
      subtitle: "水 · 木 · 土 · 中天与交点",
      positiveCount: 0,
      tensionCount: 0,
      netImpact: 0,
      topItems: [],
    },
  };

  const classify = (a: string, b: string): "emotion" | "attraction" | "rhythm" => {
    const na = normalizeStarId(a);
    const nb = normalizeStarId(b);
    if ((na === "Mars" || na === "Pluto" || nb === "Mars" || nb === "Pluto") && (ATTRACTION_BODIES.has(na) && ATTRACTION_BODIES.has(nb))) {
      return "attraction";
    }
    if (EMOTION_BODIES.has(na) && EMOTION_BODIES.has(nb)) return "emotion";
    if (ATTRACTION_BODIES.has(na) && ATTRACTION_BODIES.has(nb)) return "attraction";
    if (EMOTION_BODIES.has(na) || EMOTION_BODIES.has(nb)) return "emotion";
    return "rhythm";
  };

  const merged = [
    ...highlights.map((item) => ({ ...item, positive: true })),
    ...challenges.map((item) => ({ ...item, positive: false })),
  ];

  for (const item of merged) {
    const key = classify(item.a, item.b);
    const target = buckets[key];
    if (item.positive) target.positiveCount += 1;
    else target.tensionCount += 1;
    target.netImpact += Number(item.impact) || 0;
    target.topItems.push({ a: item.a, b: item.b, aspect: item.aspect, orb: item.orb, impact: item.impact });
  }

  for (const bucket of Object.values(buckets)) {
    bucket.topItems.sort((x, y) => Math.abs(y.impact) - Math.abs(x.impact));
    bucket.topItems = bucket.topItems.slice(0, 3);
  }
  return [buckets.emotion, buckets.attraction, buckets.rhythm];
}

export function nakshatraZhName(index1Based: number): string {
  const idx = Math.floor(Number(index1Based)) - 1;
  return NAKSHATRA_ZH_27[idx] ?? `第 ${index1Based} 宿`;
}

export function scoreBandLabel(score: number): { label: string; tone: "good" | "neutral" | "tension" } {
  if (score >= 70) return { label: "高度顺畅", tone: "good" };
  if (score >= 56) return { label: "顺畅偏多", tone: "good" };
  if (score >= 45) return { label: "平衡互参", tone: "neutral" };
  if (score >= 32) return { label: "磨合偏多", tone: "tension" };
  return { label: "张力显著", tone: "tension" };
}

export function ashtakootaBandLabel(total: number): { label: string; tone: "good" | "neutral" | "tension" } {
  if (total >= 25) return { label: "上佳契合", tone: "good" };
  if (total >= 18) return { label: "平稳可合", tone: "good" };
  if (total >= 13) return { label: "中平需磨", tone: "neutral" };
  return { label: "偏低慎参", tone: "tension" };
}
