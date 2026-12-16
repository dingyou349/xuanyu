/**
 * 原版 `saveAstroAISnapshot` 的**本仓持久化桥**（task-14）。
 *
 * 原版把 astro 快照写两份：内存 + `localStorage['horosa.ai.snapshot.astro.v1']` + `window.__xuanyu_astro_ai_snapshot`。
 * 本仓快照持久化已统一到 `web/src/ai/techniqueSnapshots.ts`（键前缀 `horosa.ai.snapshot.module.v1.`），
 * 由 AI 上下文按技法键统一挂载 —— 因此这里只负责两件事：
 *   1. 把本仓 astrology 结果映射成原版 `chartObj` / `fields`（Rust astro_engine 输出与原版同构）；
 *   2. 用**已逐字移植**的 `buildAstroSnapshotContent` 生成文本，交给 `saveTechniqueSnapshot('astro', …)`。
 *
 * 铁律：只有拿到真实结果（chart.result.chart.objects 非空）才写；构建失败/为空一律不写，绝不写占位文本。
 */

import { saveTechniqueSnapshot, type TechniqueSnapshotRecord } from "../../techniqueSnapshots";
import { buildAstroSnapshotContent } from "./astroAiSnapshot";
import { skillTextFromChart, techniqueSnapshotMeta } from '../../../techniques/chartAdapter';

export interface AstroSnapshotChartLike {
  id?: string;
  chartId?: string;
  name?: string;
  techniqueResult?: Parameters<typeof techniqueSnapshotMeta>[0];
  params?: Record<string, unknown>;
  result?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface AstroSnapshotDisplayCoordinates {
  lat?: unknown;
  lon?: unknown;
}

// Python's getParallel inserts keys while walking LIST_ALL_POINTS. The Rust
// JSON response may serialize the same map in another order.
const PARALLEL_POINT_ORDER = [
  'Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto',
  'Chiron', 'North Node', 'South Node', 'Syzygy', 'Pars Fortuna', 'Dark Moon', 'Purple Clouds',
  'Pholus', 'Ceres', 'Pallas', 'Juno', 'Vesta', 'Intp_Apog', 'Intp_Perg', 'MC', 'IC', 'Asc', 'Desc',
];
const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

function referenceParallelOrder(declParallel: unknown): unknown {
  if (!isRecord(declParallel) || !isRecord(declParallel.contraParallel)) return declParallel;
  const contra = declParallel.contraParallel;
  const keys = [...PARALLEL_POINT_ORDER.filter(key => Object.hasOwn(contra, key)),
    ...Object.keys(contra).filter(key => !PARALLEL_POINT_ORDER.includes(key))];
  return { ...declParallel, contraParallel: Object.fromEntries(keys.map(key => [key, contra[key]])) };
}

// The Java reference builds PlanetSign in a HashMap while iterating objects.
// Reconstruct its bucket order for the supported planet IDs from the actual
// chart, including insertion order inside collisions and resize to 32 buckets.
function referencePredictOrder(predict: unknown, objects: unknown): unknown {
  if (!isRecord(predict) || !isRecord(predict.PlanetSign) || !Array.isArray(objects)) return predict;
  const signs = predict.PlanetSign;
  const insertion = [...new Set(objects.map(object => (isRecord(object) ? object.id : undefined))
    .filter((id): id is string => typeof id === 'string' && Object.hasOwn(signs, id)))];
  for (const id of Object.keys(signs)) if (!insertion.includes(id)) insertion.push(id);
  let capacity = 16;
  while (insertion.length > capacity * 0.75) capacity *= 2;
  const bucket = (id: string) => {
    let hash = 0;
    for (let i = 0; i < id.length; i++) hash = (Math.imul(hash, 31) + id.charCodeAt(i)) | 0;
    return (hash ^ (hash >>> 16)) & (capacity - 1);
  };
  insertion.sort((a, b) => bucket(a) - bucket(b));
  return { ...predict, PlanetSign: Object.fromEntries(insertion.map(id => [id, signs[id]])) };
}

/**
 * 本仓 chart → 原版 `chartObj`（`{chart, params, aspects, receptions, mutuals, declParallel, surround, lots}`）。
 *
 * 对照 Rust `web/src-tauri/src/astro_engine.rs:850-880`：本仓 astrology 结果的字段名与原版逐项同构
 * （`chart.objects/houses/hsys/zodiacal`、`aspects.normalAsp|immediateAsp|signAsp`、`receptions`、
 * `mutuals`、`declParallel`、`lots`、`surround`），因此这里只做**取值兜底**，不重命名、不造值。
 */
export interface AstroChartObject extends Record<string, unknown> {
  chart: Record<string, unknown>;
  params: Record<string, unknown>;
  aspects?: unknown;
  receptions?: unknown;
  mutuals?: unknown;
  declParallel?: Record<string, unknown> | unknown;
  predict?: Record<string, unknown> | unknown;
  surround?: unknown;
  lots?: unknown;
  isDiurnal?: unknown;
  chartId?: string | null;
}

export function astroChartObjectOf(chart: AstroSnapshotChartLike | null | undefined): AstroChartObject | null {
  if (!chart) return null;
  const res = isRecord(chart.result) ? chart.result : {};
  const inner = isRecord(res.chart) ? res.chart : (isRecord(chart.chart) ? chart.chart : null);
  if (!inner) return null;
  const params = { ...(isRecord(chart.params) ? chart.params : {}), ...(isRecord(res.params) ? res.params : {}) };
  const configs = isRecord(res.configurations) ? res.configurations : undefined;
  return {
    // The reference builder consumes other top-level result fields as well,
    // notably predict.PlanetSign and optional extraAspects. Preserve the real
    // response before normalizing the handful of alternate field names below.
    ...res,
    chart: inner,
    params,
    aspects: res.aspects ?? inner.aspects,
    receptions: res.receptions,
    mutuals: res.mutuals,
    declParallel: referenceParallelOrder(res.declParallel ?? res.declinationParallel),
    predict: referencePredictOrder(res.predict, inner.objects),
    surround: res.surround ?? configs?.surroundings,
    lots: res.lots ?? inner.lots,
    isDiurnal: res.isDiurnal ?? inner.isDiurnal,
    chartId: chart.id ?? chart.chartId ?? null,
  };
}

/**
 * 本仓 chart → 原版 `fields`（排盘表单设置）。原版 `fieldValue()` 读的就是这份：
 * 请求参数优先、`result.params` echo 兜底，与 `astro_engine.rs` 回传的 `params` 同源。
 */
export function astroSnapshotFieldsOf(chart: AstroSnapshotChartLike | null | undefined): Record<string, unknown> {
  if (!chart) return {};
  const params = isRecord(chart.params) ? chart.params : {};
  const options = isRecord(params.options) ? params.options : {};
  const resParams = isRecord(chart.result) && isRecord(chart.result.params) ? chart.result.params : {};
  return {
    ...options,
    ...params,
    ...resParams,
  };
}

const DECIMAL_COORDINATE = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;

function coordinateNumber(value: unknown, axis: 'lat' | 'lon'): number | undefined {
  const limit = axis === 'lat' ? 90 : 180;
  if (typeof value === 'number') return Number.isFinite(value) && Math.abs(value) <= limit ? value : undefined;
  if (typeof value !== 'string') return undefined;
  const text = value.trim();
  let result: number;
  if (DECIMAL_COORDINATE.test(text)) result = Number(text);
  else {
    const match = /^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/i.exec(text);
    if (!match || !(axis === 'lat' ? /^[ns]$/i : /^[ew]$/i).test(match[2]!) ||
        Number(match[3]) >= 60 || Number(match[4] || 0) >= 60) return undefined;
    result = (Number(match[1]) + Number(match[3]) / 60 + Number(match[4] || 0) / 3600) *
      (/[sw]/i.test(match[2]!) ? -1 : 1);
  }
  return Number.isFinite(result) && Math.abs(result) <= limit ? result : undefined;
}

export function matchingCoordinateLabel(input: unknown, computed: unknown, axis: 'lat' | 'lon'): string | undefined {
  const original = coordinateNumber(input, axis), actual = coordinateNumber(computed, axis);
  if (original === undefined || actual === undefined ||
      Math.abs(original - actual) > 4 * Number.EPSILON * Math.max(1, Math.abs(original), Math.abs(actual))) return;
  return String(input).trim();
}

/** A decimal string in the archive's lat/lon fields carries explicit precision. */
export function matchingArchivedDecimalCoordinate(input: unknown, effective: unknown, axis: 'lat' | 'lon'): string | undefined {
  if (typeof input === 'string' && DECIMAL_COORDINATE.test(input.trim())) return matchingCoordinateLabel(input, effective, axis);
}

/** Preserve input notation when drawing and display use the same exact coordinate. */
export function astroSnapshotCoordinates(source: Record<string, unknown>, computed: AstroSnapshotDisplayCoordinates) {
  return {
    lat: matchingCoordinateLabel(source.lat, computed.lat, 'lat') ??
      matchingCoordinateLabel(source.latitude, computed.lat, 'lat') ?? computed.lat,
    lon: matchingCoordinateLabel(source.lon, computed.lon, 'lon') ??
      matchingCoordinateLabel(source.longitude, computed.lon, 'lon') ?? computed.lon,
  };
}

function applyCoordinateDisplay(fields: Record<string, unknown>, chart: AstroSnapshotChartLike,
  display?: AstroSnapshotDisplayCoordinates): void {
  if (!display) return;
  for (const axis of ['lat', 'lon'] as const) {
    const original = display[axis];
    if (typeof original !== 'string') continue;
    const input = chart.params?.[axis === 'lat' ? 'latitude' : 'longitude'] ?? chart.params?.[axis];
    if (typeof input !== 'number') continue;
    if (matchingCoordinateLabel(original, input, axis) !== undefined &&
        matchingCoordinateLabel(original, fields[axis] ?? input, axis) !== undefined) fields[axis] = original.trim();
  }
}

/** 是否具备「真实结果」：必须有真实星体数组（不接受空壳盘）。 */
export function hasRealAstroResult(chart: AstroSnapshotChartLike | null | undefined): boolean {
  const resChart = isRecord(chart?.result) && isRecord(chart.result.chart) ? chart.result.chart : null;
  const objects = resChart?.objects;
  return Array.isArray(objects) && objects.length > 0;
}

/**
 * 生成 astro 快照正文（原版 `buildAstroSnapshotContent` 逐字移植版）。
 * 原版本命盘保存路径传 `classicalDerived: true`（衍化四段），此处保持同口径。
 */
export function buildAstroSnapshotTextForChart(
  chart: AstroSnapshotChartLike | null | undefined,
  options: Record<string, unknown> = {},
  displayCoordinates?: AstroSnapshotDisplayCoordinates,
): string {
  const skillText = skillTextFromChart(chart, 'astrochart');
  if (skillText !== null) return skillText;
  if (!hasRealAstroResult(chart)) return "";
  const chartObj = astroChartObjectOf(chart);
  if (!chartObj?.chart) return "";
  const fields = astroSnapshotFieldsOf(chart);
  applyCoordinateDisplay(fields, chart!, displayCoordinates);
  try {
    return `${buildAstroSnapshotContent(chartObj, fields, { classicalDerived: true, ...options }) || ""}`;
  } catch {
    // 构建失败只丢本次快照，保留旧值（原版 saveAstroAISnapshotLazy 同语义）。
    return "";
  }
}

/**
 * 保存 astro 快照（键 'astro'，原版专用键 `horosa.ai.snapshot.astro.v1` 的本仓对应）。
 * 返回写入记录；无真实结果/构建为空 → 返回 null 且**不覆盖**旧快照。
 */
export function saveAstroSnapshotForChart(
  chart: AstroSnapshotChartLike | null | undefined,
  meta: Record<string, unknown> = {},
): TechniqueSnapshotRecord | null {
  const text = buildAstroSnapshotTextForChart(chart);
  if (!text.trim()) return null;
  return saveTechniqueSnapshot("astro", text, { tab: "astro", ...meta,
    ...(chart?.techniqueResult ? techniqueSnapshotMeta(chart.techniqueResult) : {}) });
}
