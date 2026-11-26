/**
 * 六宫框（定局法 House Frameworks）—— 原版 Windows 项目的逐函数移植。
 *
 * 原版来源与对应关系（逐函数，无近似）：
 *   astropy/astrostudy/germany/houseframes.py
 *     compute_house_frames / _meridian_cusps / _equal_cusps / _house_of / _placements / _frame
 *   astrostudyui/src/utils/uranianDial.js
 *     equalHouseFramework / planetHouse（原版前端降级同式）
 *   astrostudyui/src/components/germany/UranianHouseFrames.js
 *     FRAME_OPTIONS / FRAME_DESC / collectPoints 的六框口径
 *
 * 口径要点（与原版完全一致）：
 *   - 子午局 meridian：赤道分宫（Swiss Ephemeris houses_ex hsys='X'）。
 *     1 宫头 = 东点 ascmc[4]（赤道上升点），10 宫头 = MC ascmc[1]；各宫不等距。
 *     原版直连 houses_ex，不经 flatlib sweHouses（后者会把东点当 ASC 赤经误转）。
 *   - 上升局 ascendant：Asc 为 1 宫头，等宫。
 *   - 太阳局 sun：☉ 落 4 宫 ⇒ 1 宫头 = ☉ − 90°，等宫。
 *   - 月亮局 moon：☽ 落 10 宫 ⇒ 1 宫头 = ☽ + 90°，等宫。
 *   - 交点局 node：北交为 1 宫头，等宫。
 *   - 地球局 earth：0° 巨蟹（=90°）为 MC ⇒ 1 宫头恒 180°，与生时无关，等宫。
 *
 * 子午局的 12 宫头在纯 TS 中按同一赤道分宫定义还原：
 *   先把 MC 黄经反推 RAMC、把 MC/东点两只真实锚点反解黄赤交角 ε，再令
 *   第 10 宫 RA = RAMC、逐宫 RA + 30°，映射回黄经。该式与 swisseph
 *   houses_ex(..., 'X') 的 cusps 在 1e-13° 内一致（见单测金标）。
 *
 * 本模块只读不写：不修改 chart / result，不发明任何固定星位。
 * 缺真实输入时由调用方显式「未取数」；本模块只返回可算出的框与缺失原因。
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

export const D2R = Math.PI / 180;
export const R2D = 180 / Math.PI;

export function norm360(value: number): number {
  return ((value % 360) + 360) % 360;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asArray(value: unknown): unknown[] | null {
  return Array.isArray(value) ? value : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function firstNumber(...values: unknown[]): number | null {
  for (const value of values) {
    const n = asNumber(value);
    if (n !== null) return n;
  }
  return null;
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
 * 两点的赤经差恒 90°：
 *   tan λ_MC = tan α / cos ε
 *   tan λ_EP = tan(α+90°) / cos ε = −cot α / cos ε
 * ⇒ tan λ_MC · tan λ_EP = −sec² ε。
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
  // MC 落在 90°/270° 附近时 tan 病态，反解会漂到 90°；用合理区间挡掉，
  // 交由调用方回退到同式平均交角（不是固定示意值）。
  if (!(eps >= 20 && eps <= 30)) return null;
  return eps;
}

/**
 * 子午局 12 宫头：赤道分宫（Swiss Ephemeris hsys='X' / 轴向旋转）。
 * 第 10 宫 RA = RAMC，逐宫 +30°；cusp[0]（1 宫头）即东点。
 * 返回 null 表示锚点/黄赤交角不足或输入病态。
 */
export function meridianHouseCusps(
  mcLon: number,
  eastPointLon: number,
  jd?: number | null,
): { cusps: number[]; eps: number; ramc: number; obliquitySource: "anchors" | "mean-jd" } | null {
  let eps = deriveObliquityFromAnchors(mcLon, eastPointLon);
  let obliquitySource: "anchors" | "mean-jd" = "anchors";
  if (eps === null) {
    const jdValue = asNumber(jd ?? null);
    if (jdValue === null) return null;
    // 东点可能本身由平均交角推得；此时反解会退化，回退同式平均交角。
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

function placements(
  points: SixHousePoint[],
  cusps: number[],
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const point of points) {
    out[point.id] = planetHouse(point.lon, cusps);
  }
  return out;
}

function makeFrame(
  key: SixHouseFrameKey,
  cusps: number[],
  equal: boolean,
  points: SixHousePoint[],
  firstCusp?: number,
  tenthCusp?: number,
  anchorSource: SixHouseFrame["anchorSource"] = "chart",
): SixHouseFrame {
  const normalized = cusps.map(norm360);
  const definition = SIX_HOUSE_FRAMES.find((item) => item.key === key)!;
  return {
    key,
    label: definition.label,
    cusps: normalized,
    equal,
    firstCusp: norm360(firstCusp ?? normalized[0]),
    tenthCusp: norm360(tenthCusp ?? normalized[9]),
    placements: placements(points, normalized),
    anchorSource,
  };
}

const BODY_IDS = new Set([
  "sun",
  "moon",
  "mercury",
  "venus",
  "mars",
  "jupiter",
  "saturn",
  "uranus",
  "neptune",
  "pluto",
  "northnode",
  "southnode",
  "asc",
  "ascendant",
  "mc",
  "midheaven",
]);

const TNP_IDS = new Set([
  "cupido",
  "hades",
  "zeus",
  "kronos",
  "apollon",
  "admetos",
  "vulkanus",
  "vulcanus",
  "poseidon",
]);

function normalizeId(id: string): string {
  return id.toLowerCase().replace(/[\s_.\-()[\]/]+/g, "");
}

function pointFrom(item: unknown): SixHousePoint | null {
  const record = asRecord(item);
  if (!record) return null;
  const id =
    asString(record.id) ?? asString(record.name) ?? asString(record.key);
  if (!id) return null;
  const lon = firstNumber(record.lon, record.longitude, record.long);
  if (lon === null) return null;
  const sign = asString(record.sign) ?? undefined;
  const signlon = firstNumber(record.signlon);
  return {
    id,
    lon: norm360(lon),
    ...(sign ? { sign } : {}),
    ...(signlon !== null ? { signlon } : {}),
  };
}

function collectFromBuckets(
  buckets: Array<unknown[] | null>,
  target: Map<string, SixHousePoint>,
): void {
  for (const bucket of buckets) {
    if (!bucket) continue;
    for (const item of bucket) {
      const point = pointFrom(item);
      if (!point) continue;
      const key = normalizeId(point.id);
      if (!target.has(key)) target.set(key, point);
    }
  }
}

interface ChartEnvelope {
  source: Record<string, unknown>;
  root: Record<string, unknown>;
  chart: Record<string, unknown>;
}

function unwrapChart(source: unknown): ChartEnvelope | null {
  const src = asRecord(source);
  if (!src) return null;
  const result = asRecord(src.result) ?? src;
  const chart = asRecord(result.chart) ?? asRecord(src.chart) ?? result;
  return { source: src, root: result, chart };
}

function chartJd(envelope: ChartEnvelope): number | null {
  const date = asRecord(envelope.chart.date);
  const dateInner = date ? asRecord(date.date) : null;
  return firstNumber(
    envelope.chart.jd,
    date?.jd,
    dateInner?.jd,
    envelope.root.jd,
    envelope.source.jd,
    asRecord(envelope.root.date)?.jd,
    asRecord(envelope.source.date)?.jd,
  );
}

function chartGeo(envelope: ChartEnvelope, options: SixHousesOptions) {
  const geo = asRecord(envelope.chart.geo) ?? asRecord(envelope.root.geo);
  const params =
    asRecord(envelope.root.params) ??
    asRecord(envelope.chart.params) ??
    asRecord(envelope.source.params) ??
    asRecord(asRecord(envelope.root.result)?.params);
  const latitude = firstNumber(
    geo?.lat,
    geo?.latitude,
    envelope.chart.lat,
    envelope.chart.latitude,
    params?.lat,
    params?.latitude,
    options.latitude,
  );
  const longitude = firstNumber(
    geo?.lon,
    geo?.lng,
    geo?.longitude,
    envelope.chart.lon,
    envelope.chart.lng,
    envelope.chart.longitude,
    params?.lon,
    params?.lng,
    params?.longitude,
    options.longitude,
  );
  return { latitude, longitude };
}

function findPoint(
  points: SixHousePoint[],
  aliases: string[],
): SixHousePoint | null {
  const wanted = new Set(aliases.map(normalizeId));
  for (const point of points) {
    if (wanted.has(normalizeId(point.id))) return point;
  }
  return null;
}

function findRawPoint(
  envelope: ChartEnvelope,
  aliases: string[],
): Record<string, unknown> | null {
  const wanted = new Set(aliases.map(normalizeId));
  const buckets = [
    asArray(envelope.chart.objects),
    asArray(envelope.chart.angles),
    asArray(envelope.root.positions),
    asArray(envelope.chart.planets),
  ];
  for (const bucket of buckets) {
    if (!bucket) continue;
    for (const item of bucket) {
      const record = asRecord(item);
      if (!record) continue;
      const id =
        asString(record.id) ?? asString(record.name) ?? asString(record.key);
      if (id && wanted.has(normalizeId(id))) return record;
    }
  }
  return null;
}

function angularDifference(a: number, b: number): number {
  return Math.abs(((norm360(a - b) + 180) % 360) - 180);
}

/** 参与点：原版 collectPoints 口径（七政·三王·南北交·Asc/MC + 8 TNP + 白羊点）。 */
export function collectSixHousePoints(
  source: unknown,
  tnp?: unknown,
): SixHousePoint[] {
  const envelope = unwrapChart(source);
  if (!envelope) return [];
  const collected = new Map<string, SixHousePoint>();
  collectFromBuckets(
    [
      asArray(envelope.chart.objects),
      asArray(envelope.chart.angles),
      asArray(envelope.chart.planets),
      asArray(envelope.root.positions),
      asArray(envelope.root.objects),
    ],
    collected,
  );

  const anyBody = Array.from(collected.keys()).some((id) => BODY_IDS.has(id));
  let points = Array.from(collected.values());
  if (anyBody) {
    points = points.filter((point) => {
      const id = normalizeId(point.id);
      return BODY_IDS.has(id) || TNP_IDS.has(id);
    });
  }

  // TNP 可能在独立的 tnp 数组里（原版 /germany/midpoint 口径）。
  const tnpMap = new Map<string, SixHousePoint>();
  collectFromBuckets(
    [
      asArray(envelope.chart.tnp),
      asArray(envelope.root.tnp),
      asArray(envelope.chart.virtualPoints),
      asArray(envelope.root.virtualPoints),
      asArray(tnp),
    ],
    tnpMap,
  );
  for (const [id, point] of tnpMap) {
    if (!points.some((item) => normalizeId(item.id) === id)) points.push(point);
  }

  // 没有任何真实点时 fail-closed，不靠白羊点 0° 冒充「有数据」。
  if (points.length === 0) return [];

  // 原版端点固定追加白羊点 0°（不是示意值，是汉堡学派点集定义）。
  if (!points.some((point) => normalizeId(point.id) === "ariespoint")) {
    points.push({ id: "AriesPoint", lon: 0 });
  }
  return points.sort((a, b) => a.lon - b.lon || a.id.localeCompare(b.id));
}

/**
 * 六宫框总装。输入为宿主星盘（`{result:{chart}}` / `{chart}` / 裸 chart 均可）。
 * 缺真实输入时对应框进入 unavailable，绝不合成近似框。
 */
export function computeSixHouseFrames(
  source: unknown,
  options: SixHousesOptions = {},
): SixHousesResult {
  const envelope = unwrapChart(source);
  const meta: SixHouseMeta = {
    mc: null,
    asc: null,
    eastPoint: null,
    vertex: null,
    ic: null,
    antivertex: null,
    latitude: null,
    longitude: null,
    jd: null,
    obliquity: null,
    ramc: null,
    eastPointSource: null,
    obliquitySource: null,
    ascSource: null,
  };

  if (!envelope) {
    return {
      available: false,
      reason: "缺少星盘结果（未取数）",
      frames: {},
      unavailable: {},
      points: [],
      meta,
    };
  }

  const points = collectSixHousePoints(source, options.tnp);
  if (points.length === 0) {
    return {
      available: false,
      reason: "星盘缺少真实黄经点（未取数）",
      frames: {},
      unavailable: {},
      points: [],
      meta,
    };
  }

  const geo = chartGeo(envelope, options);
  meta.latitude = geo.latitude;
  meta.longitude = geo.longitude;
  meta.jd = chartJd(envelope);

  const mcPoint = findPoint(points, ["MC", "Midheaven", "Medium Coeli"]);
  const ascPoint = findPoint(points, ["Asc", "Ascendant", "Rising"]);
  const sunPoint = findPoint(points, ["Sun"]);
  const moonPoint = findPoint(points, ["Moon"]);
  const nodePoint = findPoint(points, [
    "North Node",
    "NorthNode",
    "True Node",
    "Mean Node",
    "Node",
    "Rahu",
  ]);

  const mc =
    firstNumber(
      envelope.chart.mc,
      envelope.root.mc,
      envelope.chart.angles && asRecord(envelope.chart.angles)?.mc,
    ) ?? (mcPoint ? mcPoint.lon : null);
  const ascChart =
    firstNumber(
      envelope.chart.asc,
      envelope.root.asc,
      envelope.chart.angles && asRecord(envelope.chart.angles)?.asc,
    ) ?? (ascPoint ? ascPoint.lon : null);
  meta.mc = mc === null ? null : norm360(mc);
  meta.asc = ascChart === null ? null : norm360(ascChart);
  if (meta.asc !== null) meta.ascSource = "chart";

  // —— 东点：星盘显式字段 → Asc.ra（原版/本机原生口径 ascmc[4]）→ MC + 平均交角 ——
  const eastPointRaw = findRawPoint(envelope, [
    "East Point",
    "EastPoint",
    "Equatorial Ascendant",
  ]);
  const explicitEastPoint = firstNumber(
    envelope.chart.eastPoint,
    envelope.root.eastPoint,
    envelope.source.eastPoint,
    eastPointRaw ? eastPointRaw.lon : null,
    eastPointRaw ? eastPointRaw.longitude : null,
  );
  const ascRaw = findRawPoint(envelope, ["Asc", "Ascendant", "Rising"]);
  const ascRa = ascRaw ? firstNumber(ascRaw.ra) : null;
  const meanEpsForFallback =
    meta.jd !== null ? meanObliquity(meta.jd) : null;
  const derivedEastPoint =
    meta.mc !== null && meanEpsForFallback !== null
      ? eastPointFromMc(meta.mc, meanEpsForFallback)
      : null;

  let eastPoint: number | null = null;
  if (explicitEastPoint !== null) {
    eastPoint = norm360(explicitEastPoint);
    meta.eastPointSource = "chart";
  } else if (
    ascRa !== null &&
    // 原版 flatlib / 本机原生均把 Asc.ra 存为 ascmc[4]（东点黄经）。
    // 若某数据源把 Asc.ra 存成真正的赤经，则与 MC+平均交角推得的东点明显不符，拒用。
    (derivedEastPoint === null ||
      angularDifference(ascRa, derivedEastPoint) <= 1)
  ) {
    eastPoint = norm360(ascRa);
    meta.eastPointSource = "asc-ra";
  } else if (derivedEastPoint !== null) {
    eastPoint = derivedEastPoint;
    meta.eastPointSource = "derived";
  }
  meta.eastPoint = eastPoint;

  // —— 黄赤交角 / RAMC / 派生 Asc / Vertex ——
  let eps: number | null = null;
  let ramc: number | null = null;
  if (meta.mc !== null && eastPoint !== null && meta.eastPointSource !== "derived") {
    eps = deriveObliquityFromAnchors(meta.mc, eastPoint);
    if (eps !== null) {
      ramc = raOfEcliptic(meta.mc, eps);
      meta.obliquitySource = "anchors";
    }
  }
  if (eps === null && meta.mc !== null && meta.jd !== null) {
    eps = meanObliquity(meta.jd);
    ramc = raOfEcliptic(meta.mc, eps);
    meta.obliquitySource = "mean-jd";
  }
  meta.obliquity = eps;
  meta.ramc = ramc;

  if (meta.asc === null && ramc !== null && eps !== null && meta.latitude !== null) {
    meta.asc = ascendantOf(ramc, meta.latitude, eps);
    meta.ascSource = "derived";
  }
  if (ramc !== null && eps !== null && meta.latitude !== null && Math.abs(meta.latitude) < 89.999) {
    meta.vertex = vertexOf(ramc, meta.latitude, eps);
    meta.antivertex = norm360(meta.vertex + 180);
  }
  meta.ic = meta.mc === null ? null : norm360(meta.mc + 180);

  const frames: Partial<Record<SixHouseFrameKey, SixHouseFrame>> = {};
  const unavailable: Partial<Record<SixHouseFrameKey, string>> = {};

  // 子午局：赤道分宫（不等距）。缺 MC / 东点即显式未取数，绝不回退上升局近似。
  if (meta.mc !== null && eastPoint !== null) {
    const meridian = meridianHouseCusps(meta.mc, eastPoint, meta.jd);
    if (meridian) {
      frames.meridian = makeFrame(
        "meridian",
        meridian.cusps,
        false,
        points,
        eastPoint,
        meta.mc,
      );
      if (meta.obliquity === null) {
        meta.obliquity = meridian.eps;
        meta.obliquitySource = meridian.obliquitySource;
      }
    } else {
      unavailable.meridian = "子午局缺少可用黄赤交角/赤道分宫锚点（未取数）";
    }
  } else {
    unavailable.meridian = "子午局缺少 MC 或东点黄经，无法还原赤道分宫（未取数）";
  }

  // 上升局：Asc 为 1 宫头（等宫）。
  if (meta.asc !== null) {
    frames.ascendant = makeFrame(
      "ascendant",
      equalHouseFramework(meta.asc),
      true,
      points,
      meta.asc,
      undefined,
      meta.ascSource === "derived" ? "derived" : "chart",
    );
  } else {
    unavailable.ascendant = "上升局缺少 Asc 黄经（未取数）";
  }

  // 太阳局：☉ 落 4 宫 ⇒ 1 宫头 = ☉−90°（等宫）。
  if (sunPoint) {
    const first = norm360(sunPoint.lon - 90);
    frames.sun = makeFrame("sun", equalHouseFramework(first), true, points, first);
  } else {
    unavailable.sun = "太阳局缺少太阳真实黄经（未取数）";
  }

  // 月亮局：☽ 落 10 宫 ⇒ 1 宫头 = ☽+90°（等宫）。
  if (moonPoint) {
    const first = norm360(moonPoint.lon + 90);
    frames.moon = makeFrame("moon", equalHouseFramework(first), true, points, first);
  } else {
    unavailable.moon = "月亮局缺少月亮真实黄经（未取数）";
  }

  // 交点局：北交为 1 宫头（等宫）。
  if (nodePoint) {
    const first = norm360(nodePoint.lon);
    frames.node = makeFrame("node", equalHouseFramework(first), true, points, first);
  } else {
    unavailable.node = "交点局缺少北交点真实黄经（未取数）";
  }

  // 地球局：0°巨蟹（=90°）为 MC ⇒ 1 宫头恒 180°（等宫，与生时无关）。
  frames.earth = makeFrame(
    "earth",
    equalHouseFramework(180),
    true,
    points,
    180,
    undefined,
    "fixed",
  );

  const available = Object.keys(frames).length > 0;
  return {
    available,
    ...(available ? {} : { reason: "六宫框没有可用真实输入（未取数）" }),
    frames,
    unavailable,
    points,
    meta,
  };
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

export function zodiacAt(lon: number): {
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
