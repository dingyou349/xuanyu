import { SEASONS, SOLAR_TERMS, type SeasonId, type SeasonMeta, type SolarTermDef } from "../../design/solarTerms";
import { PLANET_ZH, UNICODE_FALLBACK, ZODIAC_SIGNS, getPlanetHouse } from "../astro/astroConstants";
import type { SolarTermItem } from "./fenZhiEngine";
import { isRecord, type FenZhiChartHouse, type FenZhiChartObject, type FenZhiSeasonalChart } from "./fenzhiTypes";

export type FenzhiSeasonFilter = "all" | "cardinal" | SeasonId;

export interface FenzhiCardinalInfo {
  term: "春分" | "夏至" | "秋分" | "冬至";
  longitude: number;
  eyebrow: string;
  roleTitle: string;
  plainFocus: string;
  mundaneRole: string;
}

export const FENZHI_CARDINAL_META: Record<string, FenzhiCardinalInfo> = {
  春分: {
    term: "春分",
    longitude: 0,
    eyebrow: "黄经 0° · 白羊入宫",
    roleTitle: "岁首定年运",
    plainFocus: "昼夜均分，太阳入白羊 0°，传统世运占星以此盘定全年主轴与气象格局。",
    mundaneRole: "春分盘为四至之首，主看上升/中天四轴落座、日月位置及强入角宫行星。",
  },
  夏至: {
    term: "夏至",
    longitude: 90,
    eyebrow: "黄经 90° · 巨蟹入宫",
    roleTitle: "盛夏阳极转枢",
    plainFocus: "日影至短、阳气至极而一阴初生，主看夏季中段节奏、民生热度与情绪转向。",
    mundaneRole: "夏至盘主夏季三月气机，重点核对角宫行星与春分盘的承接变化。",
  },
  秋分: {
    term: "秋分",
    longitude: 180,
    eyebrow: "黄经 180° · 天秤入宫",
    roleTitle: "金秋衡平收成",
    plainFocus: "昼夜再均、天地始肃，主看下半年协议平衡、资源收成与策略收束。",
    mundaneRole: "秋分盘主秋季三月与年末收口，常与春分盘对参检验全年兑现度。",
  },
  冬至: {
    term: "冬至",
    longitude: 270,
    eyebrow: "黄经 270° · 摩羯入宫",
    roleTitle: "一阳复始定基",
    plainFocus: "黑夜最长而微阳自地底生发，主看冬季深藏沉淀、制度定调与来年伏笔。",
    mundaneRole: "冬至盘主隆冬三月及跨年铺垫，关注土星、太阳与十宫中天结构。",
  },
};

export const FENZHI_SEASON_FILTERS: ReadonlyArray<{ id: FenzhiSeasonFilter; label: string }> = [
  { id: "all", label: "全部 24 节气" },
  { id: "cardinal", label: "二分二至" },
  { id: "spring", label: "春 · 木" },
  { id: "summer", label: "夏 · 火" },
  { id: "autumn", label: "秋 · 金" },
  { id: "winter", label: "冬 · 水" },
];

const TERM_DEF_BY_NAME = new Map<string, SolarTermDef>(SOLAR_TERMS.map((def) => [def.name, def]));

export interface SolarTermRichMeta {
  name: string;
  def: SolarTermDef | null;
  season: SeasonMeta | null;
  cardinal: FenzhiCardinalInfo | null;
}

export function getSolarTermRichMeta(termName: string): SolarTermRichMeta {
  const def = TERM_DEF_BY_NAME.get(termName) ?? null;
  const season = def ? SEASONS[def.season] : null;
  const cardinal = FENZHI_CARDINAL_META[termName] ?? null;
  return { name: termName, def, season, cardinal };
}

export function formatEraYearLabel(era: "AD" | "BC", year: number): string {
  return era === "BC" ? `公元前 ${year} 年` : `${year} 年`;
}

function formatLongitudeDegMin(lon: number): { signId: string; signZh: string; signSym: string; degText: string; element: string } {
  const norm = ((lon % 360) + 360) % 360;
  const totalMinutes = Math.round(norm * 60) % (360 * 60);
  const signIdx = Math.floor(totalMinutes / 1800) % 12;
  const remMinutes = totalMinutes % 1800;
  const sign = ZODIAC_SIGNS[signIdx] ?? ZODIAC_SIGNS[0];
  const deg = Math.floor(remMinutes / 60);
  const min = remMinutes % 60;
  return {
    signId: sign.id,
    signZh: `${sign.zh}座`,
    signSym: sign.sym,
    degText: `${deg}°${String(min).padStart(2, "0")}′`,
    element: sign.element,
  };
}

export interface IngressBodySummary {
  id: string;
  zh: string;
  sym: string;
  lon: number;
  signId: string;
  signZh: string;
  signSym: string;
  degText: string;
  houseNum: number | null;
  isAngular: boolean;
  isRetrograde: boolean;
}

export interface IngressAspectSummary {
  key: string;
  p1: string;
  p1Zh: string;
  p2: string;
  p2Zh: string;
  asp: number;
  aspLabel: string;
  aspSym: string;
  orb: number;
  tone: "fusion" | "harmony" | "tension";
  toneLabel: string;
}

export interface IngressElementSummary {
  key: "fire" | "earth" | "air" | "water";
  label: string;
  trait: string;
  count: number;
  pct: number;
}

export interface IngressHighlights {
  asc: { signId: string; signZh: string; signSym: string; degText: string; lon: number } | null;
  mc: { signId: string; signZh: string; signSym: string; degText: string; lon: number } | null;
  sun: IngressBodySummary | null;
  moon: IngressBodySummary | null;
  angularBodies: IngressBodySummary[];
  topBodies: IngressBodySummary[];
  aspects: IngressAspectSummary[];
  elements: IngressElementSummary[];
  dominantElement: IngressElementSummary | null;
  zodiacalLabel: string;
  hsysLabel: string;
  isDiurnalLabel: string | null;
  totalBodies: number;
}

const MAIN_PLANET_ORDER = [
  "Sun",
  "Moon",
  "Mercury",
  "Venus",
  "Mars",
  "Jupiter",
  "Saturn",
  "Uranus",
  "Neptune",
  "Pluto",
];

const ELEMENT_META: Record<"fire" | "earth" | "air" | "water", { label: string; trait: string }> = {
  fire: { label: "火象", trait: "动能显发 · 开拓推进" },
  earth: { label: "土象", trait: "务实落地 · 资源沉淀" },
  air: { label: "风象", trait: "信息流通 · 议题交互" },
  water: { label: "水象", trait: "情绪敏感 · 暗流酝酿" },
};

const ASP_INFO: Record<number, { label: string; sym: string; tone: "fusion" | "harmony" | "tension"; toneLabel: string }> = {
  0: { label: "合相", sym: "☌", tone: "fusion", toneLabel: "能量汇聚" },
  60: { label: "六合", sym: "⚹", tone: "harmony", toneLabel: "顺势助力" },
  120: { label: "三合", sym: "△", tone: "harmony", toneLabel: "气机贯通" },
  90: { label: "刑相", sym: "□", tone: "tension", toneLabel: "冲突磨合" },
  180: { label: "冲相", sym: "☍", tone: "tension", toneLabel: "对峙拉扯" },
};

function parseHouseNumber(rawHouse: unknown, lon: number, houses: readonly FenZhiChartHouse[]): number | null {
  if (typeof rawHouse === "number" && rawHouse >= 1 && rawHouse <= 12) return rawHouse;
  if (typeof rawHouse === "string") {
    const num = Number(rawHouse.replace(/[^0-9]/g, ""));
    if (Number.isInteger(num) && num >= 1 && num <= 12) return num;
  }
  const numericHouses = houses
    .map((house) => Number(house.lon ?? house.longitude))
    .filter((cusp) => Number.isFinite(cusp))
    .map((cusp) => ({ lon: cusp }));
  if (numericHouses.length >= 12) return getPlanetHouse(lon, numericHouses);
  return null;
}

function normalizeAspectDegree(raw: unknown): number | null {
  const n = Math.abs(Math.round(Number(raw)));
  return n in ASP_INFO ? n : null;
}

export function extractIngressHighlights(seasonalChart: FenZhiSeasonalChart | Record<string, unknown> | null | undefined): IngressHighlights | null {
  const typed = isRecord(seasonalChart) ? (seasonalChart as FenZhiSeasonalChart) : null;
  const chart = typed?.result?.chart;
  if (!chart || !Array.isArray(chart.objects)) return null;

  const objects: readonly FenZhiChartObject[] = chart.objects;
  const houses: readonly FenZhiChartHouse[] = Array.isArray(chart.houses) ? chart.houses : [];

  const bodyById = new Map<string, IngressBodySummary>();
  const elementCounts: Record<"fire" | "earth" | "air" | "water", number> = {
    fire: 0,
    earth: 0,
    air: 0,
    water: 0,
  };

  for (const raw of objects) {
    const id = String(raw?.id ?? raw?.name ?? "");
    const lon = Number(raw?.lon ?? raw?.longitude);
    if (!id || !Number.isFinite(lon)) continue;
    const pos = formatLongitudeDegMin(lon);
    const houseNum = parseHouseNumber(raw?.house, lon, houses);
    const speed = Number(raw?.lonspeed ?? raw?.speed);
    const summary: IngressBodySummary = {
      id,
      zh: PLANET_ZH[id] ?? id,
      sym: UNICODE_FALLBACK.planets[id] ?? "✦",
      lon,
      signId: pos.signId,
      signZh: pos.signZh,
      signSym: pos.signSym,
      degText: pos.degText,
      houseNum,
      isAngular: houseNum === 1 || houseNum === 4 || houseNum === 7 || houseNum === 10,
      isRetrograde: Number.isFinite(speed) && speed < 0,
    };
    bodyById.set(id, summary);
    if (MAIN_PLANET_ORDER.includes(id) && (pos.element === "fire" || pos.element === "earth" || pos.element === "air" || pos.element === "water")) {
      elementCounts[pos.element] += 1;
    }
  }

  const findAxis = (axisId: string, houseIndex: number) => {
    const obj = bodyById.get(axisId);
    if (obj) return { signId: obj.signId, signZh: obj.signZh, signSym: obj.signSym, degText: obj.degText, lon: obj.lon };
    const h = houses[houseIndex];
    const lon = Number(h?.lon ?? h?.longitude);
    if (!Number.isFinite(lon)) return null;
    const pos = formatLongitudeDegMin(lon);
    return { signId: pos.signId, signZh: pos.signZh, signSym: pos.signSym, degText: pos.degText, lon };
  };

  const asc = findAxis("Asc", 0);
  const mc = findAxis("MC", 9);

  const topBodies = MAIN_PLANET_ORDER.map((id) => bodyById.get(id)).filter((item): item is IngressBodySummary => Boolean(item));
  const angularBodies = topBodies.filter((item) => item.isAngular);

  const aspectMap = new Map<string, IngressAspectSummary>();
  const normalAsp = typed?.result?.aspects?.normalAsp;
  if (isRecord(normalAsp)) {
    for (const [p1, groups] of Object.entries(normalAsp)) {
      if (!groups || typeof groups !== "object") continue;
      const entries: unknown[] = Array.isArray(groups)
        ? groups
        : Object.values(groups as Record<string, unknown>).flatMap((v) => (Array.isArray(v) ? v : []));
      for (const rawEntry of entries) {
        if (!isRecord(rawEntry)) continue;
        const p2 = String(rawEntry.id ?? rawEntry.target ?? "");
        const asp = normalizeAspectDegree(rawEntry.asp ?? rawEntry.angle);
        const orb = Math.abs(Number(rawEntry.orb));
        if (!p2 || p1 === p2 || asp === null || !Number.isFinite(orb)) continue;
        const pairKey = [p1, p2].sort().join("|") + `|${asp}`;
        const existing = aspectMap.get(pairKey);
        if (!existing || orb < existing.orb) {
          const info = ASP_INFO[asp];
          aspectMap.set(pairKey, {
            key: pairKey,
            p1,
            p1Zh: PLANET_ZH[p1] ?? p1,
            p2,
            p2Zh: PLANET_ZH[p2] ?? p2,
            asp,
            aspLabel: info.label,
            aspSym: info.sym,
            orb,
            tone: info.tone,
            toneLabel: info.toneLabel,
          });
        }
      }
    }
  }
  const aspects = Array.from(aspectMap.values())
    .sort((a, b) => a.orb - b.orb)
    .slice(0, 8);

  const totalEl = elementCounts.fire + elementCounts.earth + elementCounts.air + elementCounts.water;
  const elements: IngressElementSummary[] = (["fire", "earth", "air", "water"] as const).map((key) => ({
    key,
    label: ELEMENT_META[key].label,
    trait: ELEMENT_META[key].trait,
    count: elementCounts[key],
    pct: totalEl > 0 ? Math.round((elementCounts[key] / totalEl) * 100) : 0,
  }));
  const sortedEl = elements.toSorted((a, b) => b.count - a.count);
  const dominantElement = totalEl > 0 && sortedEl[0].count > 0 ? sortedEl[0] : null;

  const isDiurnalRaw = chart.isDiurnal;
  const isDiurnalLabel = isDiurnalRaw === true ? "日生交节盘" : isDiurnalRaw === false ? "夜生交节盘" : null;

  return {
    asc,
    mc,
    sun: bodyById.get("Sun") ?? null,
    moon: bodyById.get("Moon") ?? null,
    angularBodies,
    topBodies,
    aspects,
    elements,
    dominantElement,
    zodiacalLabel: String(chart.zodiacal ?? typed?.params?.zodiacal ?? "回归黄道"),
    hsysLabel: String(chart.hsys ?? typed?.params?.hsys ?? ""),
    isDiurnalLabel,
    totalBodies: bodyById.size,
  };
}

export interface FenzhiAiPromptChip {
  id: string;
  label: string;
  prompt: string;
}

export function buildFenzhiTermAiPrompt(
  termRow: SolarTermItem | undefined,
  termName: string,
  yearLabel: string,
  placeName: string,
): string {
  const loc = placeName ? `${placeName}` : "当前观测地";
  if (!termRow) {
    return `请结合当前分至年表，为我解读${yearLabel}「${termName}」节气的岁时气机特点、世运观察要点与顺时规划建议。`;
  }
  return `请结合${yearLabel}（${loc}）「${termRow.jieqi}」真实交节时刻（${termRow.time}，太阳黄经 ${termRow.solarLongitude}°）与交节四柱「${termRow.yearGanZhi} ${termRow.monthGanZhi} ${termRow.dayGanZhi} ${termRow.hourGanZhi}」（纳音：${termRow.yearNaYin}/${termRow.monthNaYin}/${termRow.dayNaYin}/${termRow.hourNaYin}），用通俗易懂的语言解读本节气的气机主题、需要注意的变化与节奏建议。`;
}

export function buildFenzhiIngressAiPrompts(
  termRow: SolarTermItem | undefined,
  termName: string,
  highlights: IngressHighlights | null,
  yearLabel: string,
  placeName: string,
  activeView: "二十四节气" | "星盘" | "宿盘" | "3D盘",
): FenzhiAiPromptChip[] {
  const loc = placeName || "当前坐标";
  const stamp = termRow?.time ? `（交节 ${termRow.time}）` : "";
  const axisSummary = highlights?.asc && highlights?.mc
    ? `上升落${highlights.asc.signZh} ${highlights.asc.degText}、中天落${highlights.mc.signZh} ${highlights.mc.degText}`
    : "本节气交节星盘";
  const topAspect = highlights?.aspects[0]
    ? `${highlights.aspects[0].p1Zh}${highlights.aspects[0].aspLabel}${highlights.aspects[0].p2Zh}（容许度 ${highlights.aspects[0].orb.toFixed(2)}°）`
    : "盘中核心行星相位";

  if (activeView === "二十四节气") {
    return [
      {
        id: "overview-year",
        label: `解读${yearLabel}岁运总脉络`,
        prompt: `请基于${yearLabel}（${loc}）的二十四节气实算年表与二分二至交节四柱，帮我提炼全年春夏秋冬四季的节奏起伏与关键转折节点。`,
      },
      {
        id: "overview-term",
        label: `精读「${termName}」交节四柱`,
        prompt: buildFenzhiTermAiPrompt(termRow, termName, yearLabel, placeName),
      },
      {
        id: "overview-cardinal",
        label: "春分/冬至如何定全年走势？",
        prompt: `请用初学者也能听懂的方式，结合${yearLabel}春分与冬至的交节四柱，讲清楚传统分至盘如何看一年大势与季运分工。`,
      },
      {
        id: "overview-plan",
        label: "顺应本节气的事业与生活节奏",
        prompt: `围绕${yearLabel}「${termName}」${stamp}的节气气机与物候特点，给出适合当下推进与宜暂缓收敛的务实建议。`,
      },
    ];
  }

  if (activeView === "宿盘") {
    return [
      {
        id: "suzhan-core",
        label: `解读「${termName}」二十八宿盘`,
        prompt: `请结合${yearLabel}「${termName}」${stamp}（${loc}）的真实二十八宿交节盘，解读太阳、月亮与主要星曜入宿的象征与本季气象重点。`,
      },
      {
        id: "suzhan-pillars",
        label: "宿盘与交节四柱合参",
        prompt: `请将${yearLabel}「${termName}」二十八宿盘与交节四柱干支纳音结合起来，说明古法天象与干支气机的呼应关系。`,
      },
      {
        id: "suzhan-beginner",
        label: "小白怎么看懂这张宿盘？",
        prompt: `我是初学者，请用通俗语言带我一步步看懂${yearLabel}「${termName}」二十八宿盘里的核心星宿和宫位含义。`,
      },
      {
        id: "suzhan-timing",
        label: "本节气前后关键留意点",
        prompt: `结合${yearLabel}「${termName}」交节宿盘结构，指出未来半月到一季内最值得把握的时机与避坑方向。`,
      },
    ];
  }

  return [
    {
      id: "ingress-theme",
      label: `直断${yearLabel}${termName}盘主轴`,
      prompt: `请结合${yearLabel}「${termName}」${stamp}（${loc}）交节实盘（${axisSummary}），用清晰分层的方式解读这一季的整体世运主题与核心焦点。`,
    },
    {
      id: "ingress-aspect",
      label: `解析核心相位：${highlights?.aspects[0] ? `${highlights.aspects[0].p1Zh}${highlights.aspects[0].aspSym}${highlights.aspects[0].p2Zh}` : "主要相位"}`,
      prompt: `请重点分析${yearLabel}「${termName}」交节星盘中的${topAspect}，说明这组相位在本季会如何体现为机遇或张力。`,
    },
    {
      id: "ingress-pillars",
      label: "西占交节盘 × 东方四柱合参",
      prompt: `请把${yearLabel}「${termName}」的西洋交节星盘（${axisSummary}）与同刻东方交节四柱干支纳音合参，给出东西双视角的交叉印证。`,
    },
    {
      id: "ingress-advice",
      label: "对个人事业/财务的落地启发",
      prompt: `基于${yearLabel}「${termName}」交节天象盘的真实行星分布，给出普通人在本季关于工作推进、财务稳健与作息调适的可执行建议。`,
    },
  ];
}
