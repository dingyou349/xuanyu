// @ts-nocheck
/**
 * 量化盘（germany）AI 快照的本仓持久化桥（task-14 第二批）。
 *
 * 原版 `components/germany/AstroMidpoint.js` 的落库点是 `saveGermanySnapshot()`：
 *   `buildGermanySnapshotText(params, this.props.chart, result, this.props.fields)` → `saveModuleAISnapshot('germany', text, {date,time,zone,lon,lat})`。
 * 本仓对应：同一逐字移植的 `buildGermanySnapshotText` → `saveTechniqueSnapshot('germany', …)`。
 *
 * 铁律：只有拿到**真实中点盘结果**（result.midpoints 为非空数组）才写；空/失败不写、不覆盖旧值。
 */

import { saveTechniqueSnapshot } from '../../techniqueSnapshots';
import { buildGermanySnapshotText } from './germanySnapshot';
import moment from './momentShim';

/**
 * **取数层适配（登记）**：原版 `fields` 是 antd 表单对象（每个键形如 `{ value, format }`，
 * `date/time` 为 moment 对象：`fields.date.value.format('YYYY/MM/DD')`）。
 * 本仓只有扁平 `params`。这里把扁平参数包装成原版 fields 形状，**只做形状适配，不改读数值**；
 * 缺失键补空串 `{value: ''}`（原版 builder 对这些键本身就是 `fields.x ? fields.x.value : ''` 的容错读法）。
 */
export function toOriginalGermanyFields(params: Record<string, any> | null | undefined): Record<string, any> {
  const p = params || {};
  const fields: Record<string, any> = {};
  for (const [key, value] of Object.entries(p)) fields[key] = { value };
  const dateText = `${p.date ?? ""}`.trim();
  fields.date = { value: moment(dateText, "YYYY/MM/DD") };
  const timeText = `${p.time ?? ""}`.trim() || "00:00:00";
  fields.time = { value: moment(`2000-01-01 ${timeText}`, "YYYY/MM/DD HH:mm:ss") };
  for (const key of [
    "zone",
    "lat",
    "lon",
    "gpsLat",
    "gpsLon",
    "hsys",
    "zodiacal",
    "siderealAyanamsa",
    "tradition",
    "strongRecption",
    "simpleAsp",
    "virtualPointReceiveAsp",
  ]) {
    if (!fields[key]) fields[key] = { value: "" };
  }
  return fields;
}

export interface GermanySnapshotInput {
  /** 排盘表单参数（原版 params：date/time/zone/lon/lat/hsys/…；本仓也可只给 birth/latitude/longitude）。 */
  params: Record<string, any>;
  /** 本命盘（原版 chartObj：`{chart:{…},params:{…}}` 或裸 chart）。 */
  chart?: any;
  /** 中点盘结果（原版 result：`{midpoints:[…], aspects:{…}, houseFrames?…}`）。 */
  result?: any;
  /** 原版 fields（可选）；缺省用 params。 */
  fields?: Record<string, any>;
  /** 原版 disp（显示设置）；缺省由移植件内部 `getStoredUranianDisplay()` 读取。 */
  disp?: Record<string, any>;
}

/**
 * **取数层适配（登记）**：原版 `params` 由 `fieldsToParams(fields)` 产出，键为 `date/time/zone/lat/lon…`；
 * 本仓录制/存档常用 `birth:"YYYY-MM-DD HH:mm:ss"` 携带时刻，或直接用 `latitude/longitude`。
 * 这里只把等价字段**归一到原版键名**，不改任何数值。
 */
export function normalizeGermanyParams(params: Record<string, any> | null | undefined): Record<string, any> {
  const p = params || {};
  const birth = `${p.birth ?? ""}`.trim().split(/[ T]/);
  return {
    ...p,
    date: `${p.date ?? birth[0] ?? ""}`.replace(/\//g, "-"),
    time: p.time ?? birth[1] ?? "",
    zone: p.zone ?? "",
    lat: p.lat ?? p.latitude ?? "",
    lon: p.lon ?? p.longitude ?? "",
  };
}

/** 是否具备真实中点盘结果（不接受空壳）。 */
export function hasRealGermanyResult(input: GermanySnapshotInput | null | undefined): boolean {
  const midpoints = input?.result?.midpoints;
  return Array.isArray(midpoints) && midpoints.length > 0;
}

/** 生成 germany 快照正文（逐字移植的 buildGermanySnapshotText）。 */
export function buildGermanySnapshotTextFor(input: GermanySnapshotInput): string {
  if (!hasRealGermanyResult(input)) return '';
  try {
    return `${buildGermanySnapshotText(
      normalizeGermanyParams(input.params),
      input.chart || null,
      input.result,
      input.fields || toOriginalGermanyFields(input.params),
      null,
      input.disp || null,
    ) || ""}`.trim();
  } catch {
    // 原版同样静默：快照失败不影响页面主流程，也不覆盖旧快照。
    return '';
  }
}

/** 保存 germany 快照；无真实结果 → null 且不覆盖旧值。 */
export function saveGermanySnapshotFor(input: GermanySnapshotInput) {
  const text = buildGermanySnapshotTextFor(input);
  if (!text) return null;
  const params = input.params || {};
  return saveTechniqueSnapshot('germany', text, {
    tab: 'germany',
    date: params.date,
    time: params.time,
    zone: params.zone,
    lon: params.lon ?? params.longitude,
    lat: params.lat ?? params.latitude,
  });
}


