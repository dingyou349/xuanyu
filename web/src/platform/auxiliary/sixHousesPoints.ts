/**
 * 六宫框星盘信封拆包与真实黄经点收集器。
 * 拆自 sixHouses.ts，负责只读提取星盘经纬、儒略日与参与点。
 */
import { norm360, type SixHousePoint, type SixHousesOptions } from "./sixHousesMath";

export function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function asArray(value: unknown): unknown[] | null {
  return Array.isArray(value) ? value : null;
}

export function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

export function firstNumber(...values: unknown[]): number | null {
  for (const value of values) {
    const n = asNumber(value);
    if (n !== null) return n;
  }
  return null;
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

export interface ChartEnvelope {
  source: Record<string, unknown>;
  root: Record<string, unknown>;
  chart: Record<string, unknown>;
}

export function unwrapChart(source: unknown): ChartEnvelope | null {
  const src = asRecord(source);
  if (!src) return null;
  const result = asRecord(src.result) ?? src;
  const chart = asRecord(result.chart) ?? asRecord(src.chart) ?? result;
  return { source: src, root: result, chart };
}

export function chartJd(envelope: ChartEnvelope): number | null {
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

export function chartGeo(envelope: ChartEnvelope, options: SixHousesOptions) {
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

export function findPoint(
  points: SixHousePoint[],
  aliases: string[],
): SixHousePoint | null {
  const wanted = new Set(aliases.map(normalizeId));
  for (const point of points) {
    if (wanted.has(normalizeId(point.id))) return point;
  }
  return null;
}

export function findRawPoint(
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
