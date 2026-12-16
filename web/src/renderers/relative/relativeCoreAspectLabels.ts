/**
 * User-facing Chinese body labels & major-body priority for 合盘 core cross-aspects strip.
 * Prevents raw engine identifiers (e.g. Intp_Apog, Syzygy, Dark Moon, Pars Fortuna)
 * from leaking into end-user UI copy.
 */
const RELATIVE_BODY_CN: Record<string, string> = {
  Sun: "太阳",
  Moon: "月亮",
  Mercury: "水星",
  Venus: "金星",
  Mars: "火星",
  Jupiter: "木星",
  Saturn: "土星",
  Uranus: "天王星",
  Neptune: "海王星",
  Pluto: "冥王星",
  Asc: "上升",
  MC: "中天",
  Desc: "下降",
  IC: "天底",
  Node: "北交点",
  "North Node": "北交点",
  "South Node": "南交点",
  TrueNode: "真北交",
  MeanNode: "平北交",
  Chiron: "凯龙星",
  Ceres: "谷神星",
  Pallas: "智神星",
  Juno: "婚神星",
  Vesta: "灶神星",
  Lilith: "莉莉丝",
  "Dark Moon": "暗月",
  Intp_Apog: "暗月",
  Mean_Apog: "平暗月",
  Oscu_Apog: "真暗月",
  "Pars Fortuna": "福点",
  Fortune: "福点",
  Syzygy: "朔望点",
  Vertex: "宿命点",
  "East Point": "东点",
  Pholus: "福洛斯",
  Eris: "阋神星",
};

const MAJOR_BODY_SET = new Set([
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
  "Asc",
  "MC",
  "Node",
  "North Node",
  "Chiron",
]);

export function formatRelativeBodyName(id: string): string {
  return RELATIVE_BODY_CN[id] ?? id;
}

export function pickCoreCrossAspects<T extends { pA: string; pB: string; orb: number }>(
  aspects: readonly T[],
  limit = 4,
): T[] {
  const major = aspects.filter((item) => MAJOR_BODY_SET.has(item.pA) && MAJOR_BODY_SET.has(item.pB));
  if (major.length >= limit) return major.slice(0, limit);
  const seen = new Set(major);
  const rest = aspects.filter(
    (item) => !seen.has(item) && Boolean(RELATIVE_BODY_CN[item.pA]) && Boolean(RELATIVE_BODY_CN[item.pB]),
  );
  return [...major, ...rest].slice(0, limit);
}
