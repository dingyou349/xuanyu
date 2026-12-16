/**
 * 主限法（primarydirect）AI 快照的本仓持久化桥（task-19）。
 *
 * **取数层替换（逐条登记）**
 *  - 原版：`AstroDirectMain.js:1287` 处 `buildPrimaryDirectSnapshotText(snapshotChartObj)`，其中
 *    `snapshotChartObj.predictives.primaryDirection` 是后端 `/predict/pd` 返回的**原始元组数组**，
 *    元组形状 `[arc, promittor, significator, category, dateUTC]`（本仓
 *    `direction/primaryDirectionEngine.ts:249 formatPdRawRow` 记录了同一契约）。
 *  - 本仓：主限表面板拿到的是原生 `astro_predictive_native` 经 `fetchPrimaryDirections` 归一后的
 *    `PdEventRow[]`。这里把 `PdEventRow` **逐字段还原**成上述元组（第 4 位 category builder 不读，
 *    置空字符串）；不做任何数值改写，不补造行。
 *  - `obj.params` 用本仓当前主限设置（与面板控件同源：pdMethod/pdTimeKey/pdtype/pdDirect/…），
 *    并补 `birth/lon/lat/zone` 供 `appendBirthAndChartInfo` 的[出生时间]/[星盘信息]段。
 *
 * 铁律：只有拿到**真实行**（rows 非空）才写；空/失败不写、不覆盖旧值。
 */

import { saveTechniqueSnapshot } from '../../techniqueSnapshots';
import { sourceSignature } from '../../sourceIdentity';
import { buildPrimaryDirectSnapshotText } from './primaryDirectSnapshot';

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as UnknownRecord) : {};
}

/** 原版元组：[arc, promittor, significator, category, dateUTC] */
export type PrimaryDirectTuple = [number, string, string, string, string];

export interface PrimaryDirectSnapshotInput {
  /** 本仓主限表行（原生结果归一后的 PdEventRow[]）。 */
  rows: ReadonlyArray<object> | null | undefined;
  /** 本命盘（`{chart:{…},params:{…}}` 或裸 chart）。 */
  chart?: unknown;
  /** 主限设置（面板控件值；原版 obj.params）。 */
  params?: UnknownRecord;
  /** 本命出生信息（用于 [出生时间]/[星盘信息] 段）。 */
  birthParams?: UnknownRecord;
}

/** 是否具备真实主限行。 */
export function hasRealPrimaryDirectRows(rows: ReadonlyArray<object> | null | undefined): boolean {
  return Array.isArray(rows) && rows.length > 0;
}

/**
 * PdEventRow → 原版元组（仅字段搬运；`degree` 即 arc，`promittorId`/`significatorId`/`date` 同名搬运）。
 * 行里缺 `date` 时写空串（原版 builder 对空 date 输出「无」，不伪造日期）。
 */
export function primaryDirectTuplesFromRows(rows: ReadonlyArray<object> | null | undefined): PrimaryDirectTuple[] {
  if (!Array.isArray(rows)) return [];
  const out: PrimaryDirectTuple[] = [];
  for (const rawRow of rows) {
    if (!rawRow) continue;
    const row = rawRow as UnknownRecord;
    // 缺 arc（null/undefined/空串）一律跳过：Number(null)===0 会把"没算出来"伪装成 0 度。
    if (row.degree === null || row.degree === undefined || row.degree === "") continue;
    const arc = Number(row.degree);
    if (!Number.isFinite(arc)) continue;
    const promittor = `${row.promittorId ?? ""}`;
    const significator = `${row.significatorId ?? ""}`;
    if (!promittor && !significator) continue;
    out.push([arc, promittor, significator, "", `${row.date ?? ""}`]);
  }
  return out;
}

/** 组装原版 `chartObj`（`{params, chart, predictives:{primaryDirection}}`）。 */
export function primaryDirectChartObjectOf(input: PrimaryDirectSnapshotInput) {
  if (!hasRealPrimaryDirectRows(input?.rows)) return null;
  const tuples = primaryDirectTuplesDirectRowsSafe(input.rows);
  if (!tuples.length) return null;
  const birth = { ...(input.birthParams || {}), ...(input.params || {}) };
  const chartRec = asRecord(input.chart);
  const source = asRecord(chartRec.result ?? input.chart);
  const chart = source.chart || source;
  return {
    params: {
      ...birth,
      birth: birth.birth || `${birth.date ?? ""} ${birth.time ?? ""}`.trim(),
      lon: birth.lon ?? birth.longitude,
      lat: birth.lat ?? birth.latitude,
      zodiacal: birth.zodiacal,
      hsys: birth.hsys,
      siderealAyanamsa: birth.siderealAyanamsa,
    },
    chart,
    predictives: { primaryDirection: tuples },
  };
}

function primaryDirectTuplesDirectRowsSafe(rows: ReadonlyArray<object> | null | undefined) {
  return primaryDirectTuplesFromRows(rows);
}

/** 生成快照正文（逐字移植的 buildPrimaryDirectSnapshotText）。 */
export function buildPrimaryDirectSnapshotTextFor(input: PrimaryDirectSnapshotInput): string {
  const chartObj = primaryDirectChartObjectOf(input);
  if (!chartObj) return "";
  try {
    return `${buildPrimaryDirectSnapshotText(chartObj) || ""}`.trim();
  } catch {
    return "";
  }
}

/** 保存 'primarydirect' 快照；无真实行 → null 且不覆盖旧值（meta 记录盘面基点便于溯源）。 */
export function savePrimaryDirectSnapshotFor(input: PrimaryDirectSnapshotInput) {
  const text = buildPrimaryDirectSnapshotTextFor(input);
  if (!text) return null;
  const p = { ...(input.birthParams || {}), ...(input.params || {}) };
  return saveTechniqueSnapshot("primarydirect", text, {
    tab: "primarydirect",
    rows: primaryDirectTuplesFromRows(input.rows).length,
    date: p.date,
    time: p.time,
    zone: p.zone,
    lon: p.lon ?? p.longitude,
    lat: p.lat ?? p.latitude,
    sourceSignature: sourceSignature(input.chart),
  });
}

