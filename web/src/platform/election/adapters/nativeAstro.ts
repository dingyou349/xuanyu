/* [mobile-election-adapter] 择日合参的真实后端取数适配层。
 *
 * 原版 returnCharts 经 `services/astro.fetchChart` 与 `divination/mundane/momentPipeline.chartAtMoment`
 * 逐次请求 /chart。移动端没有原版后端，统一走已验收的双通道原生排盘：
 *   - 桌面 / 原生：calculateChartNative → tauri `calculate_chart`
 *   - 网页：calculateChartNative → 同源本地 Rust 服务 POST /api/v1/calculate
 *
 * 纪律：端点失败、返回不含 chart.objects、缺真实经纬度/时区一律抛错（由面板显式「未取数」）；
 * 绝不返回估算星盘或默认地点。
 */
import { calculateChartNative } from "../../tauriBridge";
import { validateSiderealAyanamsa } from "../../astro/astroCustomAyanamsa";

type UnknownRecord = Record<string, unknown>;
export type ElectionChartEnvelope = UnknownRecord & { params: UnknownRecord };

function asRecord(value: unknown): UnknownRecord | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as UnknownRecord) : null;
}

export class ElectionAstroUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ElectionAstroUnavailableError";
  }
}

function firstPresent(...values: unknown[]): unknown {
  return values.find((value) => value !== undefined && value !== null && String(value).trim() !== "");
}

/** 取 /chart Result 形对象；Rust 信封把请求 params 放在外层，这里如实合并（不派生任何盘面字段）。 */
export function normalizeChartResult(envelope: unknown, requestParams?: UnknownRecord): ElectionChartEnvelope {
  const env = asRecord(envelope);
  const raw = asRecord(env?.result) ?? (env && env.chart ? env : null);
  const rawChart = asRecord(raw?.chart);
  if (!raw || !rawChart || !Array.isArray(rawChart.objects)) {
    throw new ElectionAstroUnavailableError("排盘端点未返回 chart.objects（拒绝以示例盘冒充）");
  }
  // Responses may contain a partial params object. Retain every requested field while
  // allowing explicit server values to supply canonical coordinates and dates.
  const params = {
    ...(requestParams || {}),
    ...(asRecord(env?.params) || {}),
    ...(asRecord(raw.params) || {}),
  };
  return { ...raw, params };
}

export async function calculateElectionChart(
  params: UnknownRecord,
  name = "择日盘",
): Promise<ElectionChartEnvelope> {
  let envelope: unknown;
  try {
    envelope = await calculateChartNative<unknown>({
      kind: "astrology",
      name,
      params,
      fullAstrology: true,
      chartDefaults: "derived",
    });
  } catch (reason) {
    const detail = reason instanceof Error ? reason.message : String(reason);
    throw new ElectionAstroUnavailableError(`排盘失败：${detail}`);
  }
  return normalizeChartResult(envelope, params);
}

/** 拆分 'YYYY-MM-DD HH:mm:ss'（或带 T）为 date/time；失败 null。 */
export function splitMomentString(momentStr: string): { date: string; time: string } | null {
  const m = /^(-?\d{1,6})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/.exec(
    String(momentStr || "").trim(),
  );
  if (!m) return null;
  const p2 = (v: string) => String(v).padStart(2, "0");
  return {
    date: `${m[1]}/${p2(m[2]!)}/${p2(m[3]!)}`,
    time: `${p2(m[4] || "0")}:${p2(m[5] || "0")}:${p2(m[6] || "0")}`,
  };
}

/**
 * 原版 momentPipeline.chartAtMoment 的移动端等价：任意时刻 + 给定地点独立排一盘。
 * 与 momentPipeline 的差别：缺经纬度/时区显式失败，不用 0n00 默认地点。
 */
export async function chartAtMoment(momentStr: string, fieldsLike: UnknownRecord): Promise<ElectionChartEnvelope> {
  const split = splitMomentString(momentStr);
  if (!split) throw new ElectionAstroUnavailableError(`时刻格式无效：${momentStr}`);
  const f = fieldsLike || {};
  const lat = firstPresent(f.lat, f.latitude);
  const lon = firstPresent(f.lon, f.longitude);
  const zone = firstPresent(f.zone);
  if (lat === undefined || lon === undefined) {
    throw new ElectionAstroUnavailableError("缺少真实经纬度，不能起该时刻星盘");
  }
  if (!zone) throw new ElectionAstroUnavailableError("缺少真实时区，不能起该时刻星盘");
  const ad = String(momentStr || "").trim().startsWith("-") ? 0 : 1;
  const params: UnknownRecord = {
    ad,
    date: split.date,
    time: split.time,
    zone,
    lat,
    lon,
    hsys: f.hsys != null ? f.hsys : 0,
    zodiacal: f.zodiacal != null ? f.zodiacal : 0,
    siderealAyanamsa: f.siderealAyanamsa != null ? f.siderealAyanamsa : "",
    tradition: f.tradition != null ? f.tradition : 1,
    predictive: 0,
    pdaspects: [0, 60, 90, 120, 180],
  };
  Object.assign(params, asRecord(f.backendOverrides) || {});
  Object.assign(
    params,
    validateSiderealAyanamsa(f.zodiacal, f.siderealAyanamsa, f.userAyanT0, f.userAyanDeg) || {},
  );
  if (f.gpsLat != null) params.gpsLat = f.gpsLat;
  if (f.gpsLon != null) params.gpsLon = f.gpsLon;
  return await calculateElectionChart(params, "择日·合参时刻盘");
}

/** 原版 services/astro.fetchChart 的 `{ Result }` 形状（returnCharts 主限命中链路）。 */
export async function fetchChart(
  params: UnknownRecord,
  _opts?: { cache?: boolean },
): Promise<{ Result: ElectionChartEnvelope }> {
  const result = await calculateElectionChart(params, "择日·本命主限");
  return { Result: result };
}

export default { fetchChart };
