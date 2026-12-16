import { ZODIAC_SIGNS } from "./astroConstants";
import { splitLongitudeDms } from "../shared/angleFormat";
import { ZH_NAMES, ZH_SYMBOLS } from "../deck/astroDeckConstants";
import { buildAspectSections, readAspectGlobals, resolveAstroResult } from "../deck/astroAspectSource";
import {
  extractAstroEnvelope,
  extractRawHouses,
  extractRawObjects,
  type AstroHouseLike,
  type AstroRawObjectLike,
} from "./astroTypes";

export interface AstroBeginnerProps {
  chartData: unknown;
  selectedPlanetId?: string | null;
  highlightedAspectPair?: [string, string] | null;
  onSelectPlanet?: (id: string) => void;
  onHoverPlanet?: (id: string | null) => void;
  onSelectAspectPair?: (pair: [string, string] | null) => void;
  onHoverAspectPair?: (pair: [string, string] | null) => void;
  onOpenDirection?: (tab?: string) => void;
  onOpenMulti?: () => void;
}

export interface PlainDeckBody extends AstroRawObjectLike {
  id: string;
  lon: number;
  zh: string;
  sym: string;
  signId: string;
  signZh: string;
  signColor: string;
  deg: number;
  min: number;
  sec: number;
  houseNum: number | null;
  isRetrograde: boolean;
}

export interface BeginnerAspectItem {
  key: string;
  p1: string;
  p2: string;
  asp: number;
  orb: number;
  tone: "fusion" | "harmony" | "tension";
  toneLabel: string;
  aspLabel: string;
  symbol: string;
}

export const ELEMENT_META: Record<string, { label: string; trait: string; color: string }> = {
  火: { label: "火象", trait: "热情直觉 · 行动驱动", color: "var(--xy-chart-element-fire, var(--xy-natal-aspect-90))" },
  土: { label: "土象", trait: "务实稳健 · 落地深耕", color: "var(--xy-chart-element-earth, var(--xy-natal-aspect-0))" },
  风: { label: "风象", trait: "理性思辨 · 联结沟通", color: "var(--xy-chart-element-air, var(--xy-natal-aspect-60))" },
  水: { label: "水象", trait: "共情敏锐 · 内在洞察", color: "var(--xy-chart-element-water, var(--xy-natal-aspect-120))" },
};

export const SIGN_ELEMENT: Record<string, "火" | "土" | "风" | "水"> = {
  Aries: "火", Leo: "火", Sagittarius: "火",
  Taurus: "土", Virgo: "土", Capricorn: "土",
  Gemini: "风", Libra: "风", Aquarius: "风",
  Cancer: "水", Scorpio: "水", Pisces: "水",
};

export const SIGN_MODALITY: Record<string, "基本" | "固定" | "变动"> = {
  Aries: "基本", Cancer: "基本", Libra: "基本", Capricorn: "基本",
  Taurus: "固定", Leo: "固定", Scorpio: "固定", Aquarius: "固定",
  Gemini: "变动", Virgo: "变动", Sagittarius: "变动", Pisces: "变动",
};

export const SIGN_KEYWORDS: Record<string, string> = {
  Aries: "果敢开拓 · 先行者",
  Taurus: "沉稳笃定 · 质感生活",
  Gemini: "机敏善变 · 好奇联结",
  Cancer: "温润细腻 · 重情护家",
  Leo: "炽热大方 · 自带光芒",
  Virgo: "细致精微 · 秩序匠心",
  Libra: "优雅平衡 · 关系美学",
  Scorpio: "深邃专注 · 洞穿本质",
  Sagittarius: "辽阔坦荡 · 追寻真理",
  Capricorn: "克制远见 · 长期主义",
  Aquarius: "独立前瞻 · 破界思辨",
  Pisces: "灵动共情 · 丰沛想象",
};

export const SIGN_RULERS: Record<string, string> = {
  Aries: "Mars", Taurus: "Venus", Gemini: "Mercury", Cancer: "Moon",
  Leo: "Sun", Virgo: "Mercury", Libra: "Venus", Scorpio: "Mars",
  Sagittarius: "Jupiter", Capricorn: "Saturn", Aquarius: "Saturn", Pisces: "Jupiter",
};

export const CORE_PLANET_IDS = [
  "Sun", "Moon", "Mercury", "Venus", "Mars",
  "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto",
  "Asc", "MC", "North Node",
];

export const PLANET_ROLE_HINT: Record<string, string> = {
  Sun: "核心自我与人生主旋律",
  Moon: "内在情绪与安全感来源",
  Mercury: "思维方式与沟通表达",
  Venus: "审美偏好与亲密吸引",
  Mars: "行动力、边界与渴望",
  Jupiter: "幸运扩张与贵人机缘",
  Saturn: "责任磨砺与长期成就",
  Uranus: "突破常规与独立创新",
  Neptune: "灵感直觉与精神理想",
  Pluto: "深层蜕变与执念力量",
  Asc: "外在气质与人生起跑线",
  MC: "事业成就与社会名望",
  "North Node": "今生功课与成长方向",
};

const ASP_INFO: Record<number, { label: string; sym: string; tone: "fusion" | "harmony" | "tension"; toneLabel: string }> = {
  0: { label: "合相", sym: "☌", tone: "fusion", toneLabel: "能量融合" },
  60: { label: "六合", sym: "⚹", tone: "harmony", toneLabel: "顺畅助力" },
  120: { label: "拱相", sym: "△", tone: "harmony", toneLabel: "天赋流淌" },
  90: { label: "刑相", sym: "□", tone: "tension", toneLabel: "成长张力" },
  180: { label: "冲相", sym: "☍", tone: "tension", toneLabel: "对立平衡" },
};

export function parseChartBodies(chartData: unknown): {
  byId: Map<string, PlainDeckBody>;
  houses: AstroHouseLike[];
} {
  const { result: r, chart: c } = extractAstroEnvelope(chartData);
  const rawObjects = extractRawObjects(r, c);
  const houses = extractRawHouses(r, c);

  const byId = new Map<string, PlainDeckBody>();
  for (const o of rawObjects) {
    const id = o.id || o.name;
    if (id && typeof o.lon === "number" && Number.isFinite(o.lon)) {
      const dms = splitLongitudeDms(o.lon);
      const signObj = ZODIAC_SIGNS[dms.signIndex] || ZODIAC_SIGNS[0];
      const houseNum =
        typeof o.house === "number"
          ? o.house
          : Number(String(o.house || "").replace(/[^0-9]/g, "")) || null;
      byId.set(id, {
        ...o,
        id,
        lon: o.lon,
        zh: ZH_NAMES[id] || id,
        sym: ZH_SYMBOLS[id] || "✦",
        signId: o.sign || signObj.id,
        signZh: `${signObj.zh}座`,
        signColor: signObj.color,
        deg: dms.deg,
        min: dms.min,
        sec: dms.sec,
        houseNum,
        isRetrograde: o.movedir === "Retrograde" || (typeof o.lonspeed === "number" && o.lonspeed < 0),
      });
    }
  }
  const h1 = houses.find((h) => h.id === "House1" || h.house === 1 || h.num === 1) || houses[0];
  if (!byId.has("Asc") && typeof h1?.lon === "number") {
    const dms = splitLongitudeDms(h1.lon);
    const signObj = ZODIAC_SIGNS[dms.signIndex] || ZODIAC_SIGNS[0];
    byId.set("Asc", {
      id: "Asc",
      lon: h1.lon,
      zh: "上升",
      sym: "ASC",
      signId: signObj.id,
      signZh: `${signObj.zh}座`,
      signColor: signObj.color,
      deg: dms.deg,
      min: dms.min,
      sec: dms.sec,
      houseNum: 1,
      isRetrograde: false,
    });
  }
  return { byId, houses };
}

export function extractBeginnerAspects(chartData: unknown): BeginnerAspectItem[] {
  const nativeResult = resolveAstroResult(chartData);
  const vm = buildAspectSections(nativeResult, readAspectGlobals());
  const seen = new Set<string>();
  const list: BeginnerAspectItem[] = [];
  const mainSet = new Set(CORE_PLANET_IDS);

  for (const group of vm.standard) {
    if (!mainSet.has(group.body)) continue;
    for (const row of group.rows) {
      if (!mainSet.has(row.target)) continue;
      const aspNum = Number(row.asp);
      const info = ASP_INFO[aspNum];
      if (!info) continue;
      const pairKey = `${[group.body, row.target].sort().join(":")}:${aspNum}`;
      if (seen.has(pairKey)) continue;
      seen.add(pairKey);
      list.push({
        key: pairKey,
        p1: group.body,
        p2: row.target,
        asp: aspNum,
        orb: typeof row.orb === "number" ? Math.abs(row.orb) : 99,
        tone: info.tone,
        toneLabel: info.toneLabel,
        aspLabel: info.label,
        symbol: info.sym,
      });
    }
  }
  list.sort((a, b) => a.orb - b.orb);
  return list;
}

export function formatCoord(body: PlainDeckBody | null | undefined): string {
  if (!body) return "—";
  return `${body.signZh} ${body.deg}°${String(body.min).padStart(2, "0")}′${String(body.sec).padStart(2, "0")}″`;
}
