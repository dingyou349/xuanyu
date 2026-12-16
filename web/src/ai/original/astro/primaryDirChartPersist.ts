/**
 * 主限法盘（primarydirchart）AI 快照的本仓持久化桥（task-19）。
 *
 * **取数层替换（登记）**
 *  - 原版：`components/astro/AstroPrimaryDirectionChart.js:1111` 附近
 *    `saveModuleAISnapshot('primarydirchart', txt, …)`，正文来自同文件 `buildSnapshotText(chartObj, currentDt, currentArc, dirChart)`：
 *    `chartObj` = 本命盘；`currentDt/currentArc` = 页面时间 ↔ 主限弧换算结果；
 *    `dirChart` = 后台推出的「主限法盘」（外圈）星位。
 *  - 本仓：以上三者全部来自**原生主限事件面板**（`astro_predictive_native` 的真实返回）：
 *    `currentArc` = `result.arc`（真实主限弧）、`currentDt` = 该事件真实日期、
 *    `dirChart` = `result.chart`（原生推进后的星盘）；本命盘取自 `chart` 属性。
 *    不推算、不补造任何星位；缺 `dirChart` 时按**原版语义**输出「无」。
 *
 * 铁律：只有拿到真实主限事件结果（arc 有限且 date 非空）才写；空/失败不写、不覆盖旧值。
 */

import { saveTechniqueSnapshot } from '../../techniqueSnapshots';
import { sourceSignature } from '../../sourceIdentity';
import { buildPrimaryDirChartSnapshotText } from './primaryDirChartSnapshot';
import moment from './momentShim';

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as UnknownRecord) : {};
}

export interface PrimaryDirChartSnapshotInput {
  /** 本命盘（`{chart:{…},params:{…}}` 或裸 chart）。 */
  chart?: unknown;
  /** 本命参数（用于 [星盘信息] 段：birth/lon/lat/zone/zodiacal/hsys）。 */
  chartParams?: UnknownRecord;
  /** 主限设置（原版 params：pdMethod/pdTimeKey/direction）。 */
  pdOptions?: UnknownRecord;
  /** 真实主限弧（度）。 */
  arc?: number | null;
  /** 真实事件日期时间（`YYYY-MM-DD HH:mm:ss` 或 `YYYY-MM-DD`）。 */
  dateText?: string | null;
  /** 主限法盘（外圈）原生星位：`{chart:{objects,houses}}`；缺则按原版语义写「无」。 */
  dirChart?: unknown;
}

/** 是否具备可入快照的真实主限事件（弧有限 + 有真实日期）。 */
export function hasRealPrimaryDirChartEvent(input: PrimaryDirChartSnapshotInput | null | undefined): boolean {
  const arc = input?.arc == null ? NaN : Number(input.arc);
  const date = `${input?.dateText ?? ""}`.trim();
  return Number.isFinite(arc) && date.length > 0;
}

/** 生成 primarydirchart 快照正文（逐字移植的 buildSnapshotText）。 */
export function buildPrimaryDirChartSnapshotTextFor(input: PrimaryDirChartSnapshotInput): string {
  if (!hasRealPrimaryDirChartEvent(input)) return "";
  const chartRec = asRecord(input.chart);
  const source = asRecord(chartRec.result ?? input.chart);
  const chartObj = {
    ...source,
    chart: source.chart || source,
    params: {
      ...(input.chartParams || {}),
      ...asRecord(source.params),
      ...(input.pdOptions || {}),
    },
  };
  const currentDt = moment(`${input.dateText}`.trim(), "YYYY-MM-DD HH:mm:ss");
  try {
    return `${buildPrimaryDirChartSnapshotText(chartObj, currentDt, Number(input.arc), input.dirChart || null) || ""}`.trim();
  } catch {
    return "";
  }
}

/** 保存 'primarydirchart' 快照；无真实事件 → null 且不覆盖旧值。 */
export function savePrimaryDirChartSnapshotFor(input: PrimaryDirChartSnapshotInput) {
  const text = buildPrimaryDirChartSnapshotTextFor(input);
  if (!text) return null;
  const params = { ...(input.chartParams || {}), ...(input.pdOptions || {}) };
  return saveTechniqueSnapshot("primarydirchart", text, {
    tab: "primarydirchart",
    arc: Number(input.arc),
    date: params.date,
    time: params.time,
    zone: params.zone,
    eventDate: `${input.dateText ?? ""}`.trim(),
    sourceSignature: sourceSignature(input.chart),
  });
}
