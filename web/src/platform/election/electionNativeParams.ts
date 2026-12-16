/* 择日合参参数规范化与起盘请求构造（拆自 electionNative.ts，零 explicit any）。 */
import moment from "./adapters/momentCompat.js";
import { validateSiderealAyanamsa } from "../astro/astroCustomAyanamsa";
import { ElectionAstroUnavailableError, calculateElectionChart, type ElectionChartEnvelope } from "./adapters/nativeAstro";
import { civilInputDateToSlash } from "../calendar/civilCalendar";
import type { ZeriSavedSearchRange } from "../zeri/zeriCase";

export type UnknownRecord = Record<string, unknown>;
export type ElectionFacts = UnknownRecord | null;

export type ElectionGeo = {
  zone: string;
  lat: string | number;
  lon: string | number;
  gpsLat?: string | number;
  gpsLon?: string | number;
  hsys?: number;
  zodiacal?: number;
  siderealAyanamsa?: string;
  userAyanT0?: number;
  userAyanDeg?: number;
  tradition?: number;
  backendOverrides?: Record<string, unknown>;
};

export interface ElectionNatalParams extends UnknownRecord {
  ad: number;
  date: string;
  time: string;
  zone: string;
  lat: string | number;
  lon: string | number;
  gpsLat?: string | number;
  gpsLon?: string | number;
  hsys: unknown;
  zodiacal: unknown;
  siderealAyanamsa: unknown;
  tradition: number;
}

export type ScanRow = {
  label: string;
  moment: string;
  idx: number;
  score: number;
  grade: string;
  crit: number;
  high: number;
};

export type ScanResult = {
  rows: ScanRow[];
  errors: Array<{ label: string; moment: string; message: string }>;
  done: number;
  total: number;
  cancelled: boolean;
};

export type ReturnSetResult = {
  solar: { momentStr: string; facts: ElectionFacts } | null;
  lunar: { momentStr: string; facts: ElectionFacts } | null;
};

export type PdHit = {
  promissor: string;
  significator: string;
  method: string;
  date: string;
  deltaDays: number;
};

export type MundaneSetResult = {
  set: {
    ingress: ElectionFacts | null;
    newMoon: ElectionFacts | null;
    fullMoon: ElectionFacts | null;
    eclipse: ElectionFacts | null;
  };
  missing: string[];
  events: { newMoon: string | null; fullMoon: string | null; eclipse: string | null; ingress: string | null };
};

const p2 = (value: number | string) => String(value).padStart(2, "0");

export function asRecord(value: unknown): UnknownRecord {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as UnknownRecord) : {};
}

export function firstPresent(...values: unknown[]): unknown {
  return values.find((value) => value !== undefined && value !== null && String(value).trim() !== "");
}

function asCoord(value: unknown): string | number {
  return typeof value === "number" ? value : String(value);
}

export function normalizeDateText(raw: unknown): string {
  const m = /^(-?\d{1,6})[-/](\d{1,2})[-/](\d{1,2})/.exec(String(raw == null ? "" : raw).trim());
  if (!m) return "";
  return `${m[1]}-${p2(m[2]!)}-${p2(m[3]!)}`;
}

export function normalizeTimeText(raw: unknown): string {
  const m = /^(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?/.exec(String(raw == null ? "" : raw).trim());
  if (!m) return "";
  return `${p2(m[1]!)}:${p2(m[2]!)}:${p2(m[3] || "0")}`;
}

export function addDaysToYmd(dateText: string, days: number): string {
  const d = moment(normalizeDateText(dateText), "YYYY-MM-DD");
  if (!d.isValid()) return "";
  return d.add(days, "days").format("YYYY-MM-DD");
}

/** 盘面参数里的真实起盘时刻（date/birth + time）；缺则 null。 */
export function momentOfResult(result: unknown): string | null {
  const p = asRecord(asRecord(result).params);
  const birth = String(p.birth || "").trim().split(/[ T]/);
  const date = normalizeDateText(firstPresent(p.date, birth[0]));
  const time = normalizeTimeText(firstPresent(p.time, birth[1]));
  if (!date || !time) return null;
  return `${date} ${time}`;
}

export function momentKey(dateStr: string, timeStr: string): string | null {
  const date = normalizeDateText(dateStr);
  const time = normalizeTimeText(timeStr);
  return date && time ? `${date} ${time}` : null;
}

/** 原版 fetchChart 请求包口径：本命出生参数（缺任一真实地点/时区 → null，绝不填默认地点）。 */
export function natalParamsOf(
  result: unknown,
  fallback?: UnknownRecord,
): ElectionNatalParams | null {
  const p: UnknownRecord = { ...(fallback || {}) };
  // 盘面 params 优先，但空串不覆盖调用方传入的真实地点（Rust 回传的 params 常把 lat/lon 留空）。
  Object.entries(asRecord(asRecord(result).params)).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== "") p[key] = value;
  });
  const birth = String(p.birth || "").trim().split(/[ T]/);
  const date = normalizeDateText(firstPresent(p.date, birth[0]));
  const time = normalizeTimeText(firstPresent(p.time, birth[1]));
  const zone = firstPresent(p.zone);
  const lat = firstPresent(p.lat, p.latitude, p.gpsLat);
  const lon = firstPresent(p.lon, p.longitude, p.gpsLon);
  if (!date || !time || !zone || lat === undefined || lon === undefined) return null;
  const out: ElectionNatalParams = {
    ad: date.startsWith("-") ? -1 : p.ad != null ? Number(p.ad) : 1,
    date: civilInputDateToSlash(date),
    time,
    zone: String(zone),
    lat: asCoord(lat),
    lon: asCoord(lon),
    hsys: p.hsys != null ? p.hsys : 0,
    zodiacal: p.zodiacal != null ? p.zodiacal : 0,
    siderealAyanamsa: p.siderealAyanamsa != null ? p.siderealAyanamsa : "",
    tradition: 1,
  };
  if (p.gpsLat != null) out.gpsLat = asCoord(p.gpsLat);
  if (p.gpsLon != null) out.gpsLon = asCoord(p.gpsLon);
  const pOpts = asRecord(p.options);
  if (String(p.siderealAyanamsa || "").toLowerCase() === "user") {
    for (const key of ["userAyanT0", "userAyanDeg"]) {
      const value = p[key] !== undefined ? p[key] : pOpts[key];
      if (value !== undefined && value !== null) out[key] = value;
    }
  }
  for (const key of [
    "termsVariant", "leoBoundFirst", "geminiBoundEmended", "triplicity",
    "sectBuffer", "lotReversal", "houseCuspAdvance", "voidClassical",
  ]) {
    if (p[key] !== undefined && p[key] !== null) out[key] = p[key];
  }
  return out;
}

/** 择日时刻起盘参数（与点「按择日时刻排盘」一致）。 */
export function electionChartParams(dateText: string, timeText: string, geo: ElectionGeo): UnknownRecord {
  const date = normalizeDateText(dateText);
  const time = normalizeTimeText(timeText);
  if (!date || !time) throw new ElectionAstroUnavailableError("择日日期/时刻无效（需 YYYY-MM-DD 与 HH:mm:ss）");
  if (!geo || !geo.zone || firstPresent(geo.lat) === undefined || firstPresent(geo.lon) === undefined) {
    throw new ElectionAstroUnavailableError("择日盘缺少真实时区/经纬度");
  }
  const custom = validateSiderealAyanamsa(geo.zodiacal, geo.siderealAyanamsa, geo.userAyanT0, geo.userAyanDeg);
  return {
    ad: date.startsWith("-") ? -1 : 1,
    date: civilInputDateToSlash(date),
    time,
    zone: geo.zone,
    lat: geo.lat,
    lon: geo.lon,
    hsys: geo.hsys != null ? geo.hsys : 0,
    zodiacal: geo.zodiacal != null ? geo.zodiacal : 0,
    siderealAyanamsa: geo.siderealAyanamsa || "",
    tradition: geo.tradition != null ? geo.tradition : 1,
    predictive: 0,
    pdaspects: [0, 60, 90, 120, 180],
    ...(geo.backendOverrides || {}),
    ...(custom || {}),
  };
}

/** 本命盘起盘参数（合参四段共用；结果带原始 params，保证 natalIntegration 可读出生日期）。 */
export async function calculateElectionChartForMoment(
  dateText: string,
  timeText: string,
  geo: ElectionGeo,
  name = "择日盘",
): Promise<ElectionChartEnvelope> {
  return await calculateElectionChart(electionChartParams(dateText, timeText, geo), name);
}

/** PerChart runs the full point roster for the selected Tianxing chart. */
export function calculateTianxingSelectedChart(
  date: string,
  time: string,
  geo: ElectionGeo,
): Promise<ElectionChartEnvelope> {
  return calculateElectionChartForMoment(date, time, { ...geo, tradition: 0 }, "天星择日");
}

/** Use the full first and last selected minutes for an election search. */
export function tianxingSearchRequest(
  cfg: ZeriSavedSearchRange,
  geo: { gpsLat?: unknown; gpsLon?: unknown; lat?: unknown; lon?: unknown; zone?: string },
  options: Record<string, unknown> | undefined,
  conditions: unknown,
) {
  const gpsLat = Number(geo.gpsLat ?? geo.lat);
  const gpsLon = Number(geo.gpsLon ?? geo.lon);
  if (!Number.isFinite(gpsLat) || !Number.isFinite(gpsLon)) {
    throw new Error("请填写搜索地点的经纬度后重试。");
  }
  const asSeconds = (value: string, seconds: string) => (/^\d{2}:\d{2}$/.test(value) ? `${value}:${seconds}` : value);
  return {
    ...options,
    startDate: cfg.startDate,
    startTime: asSeconds(cfg.startTime || "00:00", "00"),
    endDate: cfg.endDate,
    endTime: asSeconds(cfg.endTime || "23:59", "59"),
    zone: geo.zone || "+08:00",
    gpsLat,
    gpsLon,
    conditions,
  };
}
