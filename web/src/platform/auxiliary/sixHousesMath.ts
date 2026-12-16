/**
 * 六宫框（定局法 House Frameworks）类型定义与球面天文数学基础。
 * 拆自 sixHouses.ts，零循环依赖，严格保持原版公式逐位一致。
 */

export type SixHouseFrameKey =
  | "meridian"
  | "ascendant"
  | "sun"
  | "moon"
  | "node"
  | "earth";

export interface SixHouseFrameDef {
  key: SixHouseFrameKey;
  label: string;
  desc: string;
}

/** 原版 FRAME_OPTIONS / FRAME_DESC 逐字（纯中性定局法命名）。 */
export const SIX_HOUSE_FRAMES: ReadonlyArray<SixHouseFrameDef> = [
  {
    key: "meridian",
    label: "子午局",
    desc: "东点为 1 宫头、天顶为 10 宫头（赤道分宫，各宫不等距）",
  },
  { key: "ascendant", label: "上升局", desc: "上升为 1 宫头（等宫）" },
  { key: "sun", label: "太阳局", desc: "太阳落 4 宫（1 宫头 = ☉−90°，等宫）" },
  { key: "moon", label: "月亮局", desc: "太阴落 10 宫（1 宫头 = ☽+90°，等宫）" },
  { key: "node", label: "交点局", desc: "北交为 1 宫头（等宫）" },
  {
    key: "earth",
    label: "地球局",
    desc: "0°巨蟹（天顶）固定，1 宫头恒 180°、与生时无关（等宫）",
  },
];

export interface SixHousePoint {
  id: string;
  lon: number;
  sign?: string;
  signlon?: number;
}

export interface SixHouseFrame {
  key: SixHouseFrameKey;
  label: string;
  /** 12 个宫头黄经（0..360，cusp[0] = 1 宫头，cusp[9] = 10 宫头 MC）。 */
  cusps: number[];
  equal: boolean;
  firstCusp: number;
  tenthCusp: number;
  /** 参与点 id → 落宫序号 1..12（原版 _placements 同式）。 */
  placements: Record<string, number>;
  /** 锚点来源：chart=星盘原值；derived=由真实 MC/东点/纬度几何还原；fixed=地球局定义值。 */
  anchorSource: "chart" | "derived" | "fixed";
}

export interface SixHouseMeta {
  mc: number | null;
  asc: number | null;
  eastPoint: number | null;
  vertex: number | null;
  ic: number | null;
  antivertex: number | null;
  latitude: number | null;
  longitude: number | null;
  jd: number | null;
  /** 本次分宫使用的黄赤交角（度）。 */
  obliquity: number | null;
  ramc: number | null;
  eastPointSource: "chart" | "asc-ra" | "derived" | null;
  obliquitySource: "anchors" | "mean-jd" | null;
  ascSource: "chart" | "derived" | null;
}

export interface SixHousesResult {
  /** 至少一个框可算且存在真实黄经点。 */
  available: boolean;
  /** available=false / 整盘不可用时的原因。 */
  reason?: string;
  frames: Partial<Record<SixHouseFrameKey, SixHouseFrame>>;
  /** 每个不可用框的具体原因（缺哪个真实输入）。 */
  unavailable: Partial<Record<SixHouseFrameKey, string>>;
  points: SixHousePoint[];
  meta: SixHouseMeta;
}

export interface SixHousesOptions {
  /** 宿主 params 的经纬度兜底；chart.geo 优先。 */
  latitude?: unknown;
  longitude?: unknown;
  /** 虚星来自同一出生参数的量化结果，而本命星盘本身不一定包含它们。 */
  tnp?: unknown;
}

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;

export function norm360(value: number): number {
  return ((value % 360) + 360) % 360;
}

export function angularDifference(a: number, b: number): number {
  return Math.abs(((norm360(a - b) + 180) % 360) - 180);
}

/** 黄经（β=0）→ 赤经（0..360），原版 pdHouseCuspsOriginal.raOfEclLon 同式。 */
export function raOfEcliptic(lon: number, eps: number): number {
  const l = lon * D2R;
  const e = eps * D2R;
  return norm360(Math.atan2(Math.sin(l) * Math.cos(e), Math.cos(l)) * R2D);
}

/** 赤经（β=0）→ 黄经（0..360），原版 eclLonOfRa 同式。 */
export function eclipticLonOfRa(ra: number, eps: number): number {
  const r = ra * D2R;
  const e = eps * D2R;
  return norm360(Math.atan2(Math.sin(r), Math.cos(r) * Math.cos(e)) * R2D);
}

/** 东点（赤道上升点）黄经：RA = RAMC + 90° 的黄道点。 */
export function eastPointOfRamc(ramc: number, eps: number): number {
  return eclipticLonOfRa(ramc + 90, eps);
}

/** 东点黄经：由 MC 黄经 + 黄赤交角直接求（MC 的 RA 即 RAMC）。 */
export function eastPointFromMc(mcLon: number, eps: number): number {
  return eastPointOfRamc(raOfEcliptic(mcLon, eps), eps);
}

/** 上升黄经（东地平升点）标准式，原版 ascLon 同式。 */
export function ascendantOf(ramc: number, latitude: number, eps: number): number {
  const r = ramc * D2R;
  const p = latitude * D2R;
  const e = eps * D2R;
  return norm360(
    Math.atan2(
      Math.cos(r),
      -(Math.sin(r) * Math.cos(e) + Math.tan(p) * Math.sin(e)),
    ) * R2D,
  );
}

/**
 * Vertex（天顶点 / 卯酉圈西交点）：
 * 原版 swisseph ascmc[3]；以余纬（90°−φ，带符号）代入 ASC 式、取 RAMC+180° 支。
 * 与 swisseph 在南北纬均逐位一致（见单测）。
 */
export function vertexOf(ramc: number, latitude: number, eps: number): number {
  const coLatitude = 90 - latitude;
  return ascendantOf(norm360(ramc + 180), coLatitude, eps);
}

/** 平均黄赤交角（IAU 1980），与 web/src/platform/offline/offlineAstroMath.ts 同式。 */
export function meanObliquity(jd: number): number {
  const t = (jd - 2451545.0) / 36525.0;
  return (
    23.43929111 -
    (46.815 * t + 0.00059 * t * t - 0.001813 * t * t * t) / 3600.0
  );
}

/**
 * 由 MC 黄经与东点黄经反解黄赤交角。
 * 病态输入（乘积非负 / 超界）返回 null，交由调用方显式未取数。
 */
export function deriveObliquityFromAnchors(
  mcLon: number,
  eastPointLon: number,
): number | null {
  const product = Math.tan(mcLon * D2R) * Math.tan(eastPointLon * D2R);
  if (!Number.isFinite(product) || product >= 0) return null;
  const cosSquared = -1 / product;
  if (!(cosSquared > 0) || cosSquared > 1 + 1e-12) return null;
  const eps = Math.acos(Math.sqrt(Math.min(1, cosSquared))) * R2D;
  if (!(eps >= 20 && eps <= 30)) return null;
  return eps;
}

/**
 * 子午局 12 宫头：赤道分宫（Swiss Ephemeris hsys='X' / 轴向旋转）。
 * 第 10 宫 RA = RAMC，逐宫 +30°；cusp[0]（1 宫头）即东点。
 */
export function meridianHouseCusps(
  mcLon: number,
  eastPointLon: number,
  jd?: number | null,
): { cusps: number[]; eps: number; ramc: number; obliquitySource: "anchors" | "mean-jd" } | null {
  let eps = deriveObliquityFromAnchors(mcLon, eastPointLon);
  let obliquitySource: "anchors" | "mean-jd" = "anchors";
  if (eps === null) {
    const jdValue = typeof jd === "number" && Number.isFinite(jd) ? jd : null;
    if (jdValue === null) return null;
    eps = meanObliquity(jdValue);
    obliquitySource = "mean-jd";
  }
  const ramc = raOfEcliptic(mcLon, eps);
  const cusps = Array.from({ length: 12 }, (_unused, index) =>
    eclipticLonOfRa(ramc + (index - 9) * 30, eps),
  );
  return { cusps, eps, ramc, obliquitySource };
}

/** 等宫：1 宫头 = first，其后每 30° 一宫（原版 _equal_cusps / equalHouseFramework）。 */
export function equalHouseFramework(first: number): number[] {
  const base = norm360(first);
  return Array.from({ length: 12 }, (_unused, index) => norm360(base + 30 * index));
}

/** 点 lon 落第几宫（1..12）：宫 i = [cusps[i], cusps[i+1])，按模 360 弧长比较。 */
export function planetHouse(lon: number, cusps: number[]): number {
  const target = norm360(lon);
  for (let index = 0; index < 12; index += 1) {
    const start = cusps[index];
    const end = cusps[(index + 1) % 12];
    if (norm360(target - start) < norm360(end - start)) return index + 1;
  }
  return 12;
}

/** 十二星座（原版 AstroConst.LIST_SIGNS 顺序）。 */
export const ZODIAC_SIGNS = [
  { name: "Aries", zh: "白羊", glyph: "♈" },
  { name: "Taurus", zh: "金牛", glyph: "♉" },
  { name: "Gemini", zh: "双子", glyph: "♊" },
  { name: "Cancer", zh: "巨蟹", glyph: "♋" },
  { name: "Leo", zh: "狮子", glyph: "♌" },
  { name: "Virgo", zh: "处女", glyph: "♍" },
  { name: "Libra", zh: "天秤", glyph: "♎" },
  { name: "Scorpio", zh: "天蝎", glyph: "♏" },
  { name: "Sagittarius", zh: "射手", glyph: "♐" },
  { name: "Capricorn", zh: "摩羯", glyph: "♑" },
  { name: "Aquarius", zh: "水瓶", glyph: "♒" },
  { name: "Pisces", zh: "双鱼", glyph: "♓" },
] as const;

function zodiacAt(lon: number): {
  index: number;
  name: string;
  zh: string;
  glyph: string;
  signlon: number;
} {
  const L = norm360(lon);
  const index = Math.floor(L / 30) % 12;
  const sign = ZODIAC_SIGNS[index];
  return { index, ...sign, signlon: L - index * 30 };
}

/** 黄经格式化：星座字形 + 度°分′（原版 dms 同口径，四舍五入到分）。 */
export function formatZodiac(lon: number): string {
  const totalMinutes = Math.round(norm360(lon) * 60);
  const normalized = norm360(totalMinutes / 60);
  const sign = zodiacAt(normalized);
  const withinMinutes = Math.round(sign.signlon * 60);
  const degree = Math.floor(withinMinutes / 60);
  const minute = withinMinutes % 60;
  return `${sign.glyph} ${degree}°${String(minute).padStart(2, "0")}′`;
}

/**
 * 字形避让：按黄经排序后把过近的字形沿环推开（原版 spreadDialAngles 同式）。
 * displayLon 保持真实黄经，glyphLon 仅用于标签位置。
 */
export function spreadAngles<T extends { lon: number }>(
  items: T[],
  minGap: number,
): Array<T & { displayLon: number; glyphLon: number }> {
  const sorted = items
    .map((item) => ({ ...item, displayLon: norm360(item.lon) }))
    .sort((a, b) => a.displayLon - b.displayLon);
  let last = -Infinity;
  for (const item of sorted) {
    let glyphLon = item.displayLon;
    if (glyphLon - last < minGap) glyphLon = last + minGap;
    (item as T & { displayLon: number; glyphLon: number }).glyphLon = glyphLon;
    last = glyphLon;
  }
  return sorted as Array<T & { displayLon: number; glyphLon: number }>;
}
