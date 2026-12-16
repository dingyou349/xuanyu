import type { Chart, SavedCalculation } from "../types";
import { validatePcChart } from "../pc/contract";
import { newLocalId } from "../platform/localId";
import {
  cloneJson,
  isObject,
  type ArchiveFields,
  type ArchiveLifecycle,
  type ArchiveMetadata,
  type ArchiveRecord,
  type ArchiveSummary,
  type JsonObject,
  type JsonValue,
  type RecordType,
} from "../types/archiveTypes";

export { newLocalId, isObject, cloneJson };
export type {
  JsonValue,
  JsonObject,
  RecordType,
  LegacyArchive,
  CloudSource,
  ArchiveRecord,
  ArchiveSummary,
  ArchiveLifecycle,
  TrashEntry,
  ArchiveVersion,
  ArchiveMetadata,
  ArchiveQuery,
  ImportConflict,
  ImportResult,
} from "../types/archiveTypes";

export const MAX_IMPORT_RECORDS = 1000;
export const MAX_IMPORT_BYTES = 50 * 1024 * 1024;
const MAX_RESULT_BYTES = 8 * 1024 * 1024;
const MAX_SETTINGS_BYTES = 256 * 1024;
const MAX_TAGS = 20;
const MAX_TAG_LENGTH = 40;
const MAX_GROUP_LENGTH = 60;
const MAX_MEMOS = 40;
const MAX_MEMO_KEY_LENGTH = 80;
const MAX_MEMO_LENGTH = 20000;
/** 每盘保留的版本数上限（超出淘汰最旧）。 */
export const MAX_VERSIONS = 20;
/**
 * 原版 ChartMemo 八路技法下拉（models/astro.js memoType 0–7 的存档字段
 * memoAstro/memoBaZi/memoZiWei/memo74/memoGua/memoLiuReng/memoQiMeng/memoSuZhan），
 * 键为本应用的技法 kind；宿盘尚无独立模块 kind，沿用原版 subtab 名 suzhan。
 */
export const ARCHIVE_MEMO_KINDS: readonly { kind: string; label: string }[] = [
  { kind: "astrology", label: "星盘" },
  { kind: "bazi", label: "八字" },
  { kind: "ziwei", label: "紫微斗数" },
  { kind: "qizhengkin", label: "七政四余" },
  { kind: "guazhan", label: "易卦" },
  { kind: "liureng-gods", label: "六壬" },
  { kind: "qimen", label: "奇门遁甲" },
  { kind: "suzhan", label: "宿盘" },
];
/** Replaced by the registered source host in the following renderer task. */
export const PC_RENDERER_UNAVAILABLE = "该旧版桌面档案暂不支持在此还原盘面，原始记录已完整保留。";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function assertUuid(value: unknown, field = "id"): asserts value is string {
  if (typeof value !== "string" || !UUID.test(value)) throw new Error(`${field} must be a UUID`);
}
function assertText(value: unknown, field: string, max: number, min = 0): asserts value is string {
  if (typeof value !== "string" || [...value].length < min || [...value].length > max)
    throw new Error(`${field} must contain ${min}–${max} Unicode codepoints`);
}
export function assertTimestamp(value: unknown, field: string): asserts value is string {
  if (typeof value !== "string" || value.length > 80 || !Number.isFinite(Date.parse(value)))
    throw new Error(`${field} must be a valid timestamp`);
}
/** Reject values JSON would silently drop/coerce, including cycles and non-finite numbers. */
export function assertJson(value: unknown, field: string, ancestors = new Set<object>()): asserts value is JsonValue {
  if (value === null || typeof value === "string" || typeof value === "boolean") return;
  if (typeof value === "number" && Number.isFinite(value)) return;
  if (typeof value !== "object" || (!Array.isArray(value) && !isObject(value)))
    throw new Error(`${field} must contain only JSON values`);
  if (ancestors.has(value)) throw new Error(`${field} must be acyclic JSON`);
  if (Object.getOwnPropertySymbols(value).length) throw new Error(`${field} must contain only JSON keys`);
  ancestors.add(value);
  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index++) assertJson(value[index], field, ancestors);
  } else {
    for (const item of Object.values(value)) assertJson(item, field, ancestors);
  }
  ancestors.delete(value);
}
export function utf8Bytes(text: string): number { return new TextEncoder().encode(text).byteLength; }
export function validateMetadata(value: { name: unknown; recordType: unknown; notes: unknown; settings: unknown }): void {
  assertText(value.name, "name", 80);
  if (value.recordType !== "chart" && value.recordType !== "case") throw new Error("recordType must be chart or case");
  assertText(value.notes, "notes", 20000);
  if (!isObject(value.settings)) throw new Error("settings must be a JSON object");
  assertJson(value.settings, "settings");
  if (utf8Bytes(JSON.stringify(value.settings)) > MAX_SETTINGS_BYTES) throw new Error("settings exceeds 256 KiB");
}
export function validateTags(value: unknown): asserts value is string[] {
  if (!Array.isArray(value)) throw new Error("tags must be a string array");
  if (value.length > MAX_TAGS) throw new Error(`tags exceeds ${MAX_TAGS} entries`);
  for (const tag of value) assertText(tag, "tags[]", MAX_TAG_LENGTH, 1);
}
export function validateGroup(value: unknown): asserts value is string {
  assertText(value, "group", MAX_GROUP_LENGTH);
}
export function validateMemos(value: unknown): asserts value is Record<string, string> {
  if (!isObject(value)) throw new Error("memos must be a string map");
  const keys = Object.keys(value);
  if (keys.length > MAX_MEMOS) throw new Error(`memos exceeds ${MAX_MEMOS} entries`);
  for (const key of keys) {
    assertText(key, "memos key", MAX_MEMO_KEY_LENGTH, 1);
    assertText(value[key], `memos.${key}`, MAX_MEMO_LENGTH);
  }
}
/** 读取时补齐默认值：缺省字段按“活动 / 无标签 / 未置顶 / 未分组 / 无备注”解释。 */
export function archiveLifecycle(source: ArchiveFields): ArchiveLifecycle {
  return {
    deletedAt: source.deletedAt ?? null,
    tags: source.tags ? [...source.tags] : [],
    pinned: source.pinned ?? false,
    group: source.group ?? "",
    memos: source.memos ? { ...source.memos } : {},
  };
}
/** 返回补齐后的新对象；已存在的字段保持原键序（备份字节稳定性）。 */
export function normalizeArchiveRecord<T extends ArchiveFields>(record: T): T & ArchiveLifecycle {
  const lifecycle = archiveLifecycle(record);
  return { ...record,
    deletedAt: lifecycle.deletedAt, tags: lifecycle.tags, pinned: lifecycle.pinned,
    group: lifecycle.group, memos: lifecycle.memos };
}
export function validateChart(value: unknown): asserts value is Chart {
  if (!isObject(value)) throw new Error("chart must be an object");
  assertText(value.name, "chart.name", 80);
  assertText(value.kind, "chart.kind", 80, 1);
  assertText(value.coreVersion, "chart.coreVersion", 160, 1);
  assertTimestamp(value.calculatedAt, "chart.calculatedAt");
  if (!isObject(value.params)) throw new Error("chart.params must be a JSON object");
  if (typeof value.params.gender === "number") {
    value.params.gender = value.params.gender === 0 ? "female" : "male";
  } else if (typeof value.params.gender === "boolean") {
    value.params.gender = value.params.gender ? "male" : "female";
  }
  for (const key of ["date", "time", "zone"])
    if (typeof value.params[key] !== "string") throw new Error(`chart.params.${key} must be a string`);
  if (value.params.gender !== undefined && typeof value.params.gender !== "string") {
    throw new Error("chart.params.gender must be a string");
  }
  for (const key of ["latitude", "longitude"])
    if (typeof value.params[key] !== "number" || !Number.isFinite(value.params[key]))
      throw new Error(`chart.params.${key} must be a finite number`);
  assertJson(value.params, "chart.params");
  assertJson(value.result, "chart.result");
  if (utf8Bytes(JSON.stringify(value.result)) > MAX_RESULT_BYTES) throw new Error("chart.result exceeds 8 MiB");
}
export function validateCalculation(value: unknown): asserts value is SavedCalculation {
  if (!isObject(value)) throw new Error("chart must be an object");
  if (Object.prototype.hasOwnProperty.call(value, "calculationFormat")) validatePcChart(value);
  else validateChart(value);
  // Validate known parent/cloud metadata before a whitelist can discard it.
  if (Object.prototype.hasOwnProperty.call(value, "id")) assertText(value.id, "chart.id", 160, 1);
  if (Object.prototype.hasOwnProperty.call(value, "calculationId")) assertText(value.calculationId, "chart.calculationId", 160, 1);
  for (const key of ["createdAt", "updatedAt"])
    if (Object.prototype.hasOwnProperty.call(value, key)) assertTimestamp(value[key], `chart.${key}`);
  if (Object.prototype.hasOwnProperty.call(value, "revision")
    && (!Number.isSafeInteger(value.revision) || (value.revision as number) < 0)) throw new Error("chart.revision must be a nonnegative integer");
  validateMetadata({ name: value.name,
    recordType: Object.prototype.hasOwnProperty.call(value, "recordType") ? value.recordType : "chart",
    notes: Object.prototype.hasOwnProperty.call(value, "notes") ? value.notes : "",
    settings: Object.prototype.hasOwnProperty.call(value, "settings") ? value.settings : {},
  });
}
export function calculationFields(chart: SavedCalculation): SavedCalculation {
  validateCalculation(chart);
  const out = { kind: chart.kind, name: chart.name, params: chart.params, coreVersion: chart.coreVersion,
    result: chart.result, calculatedAt: chart.calculatedAt,
    ...(chart.calculationId !== undefined ? { calculationId: chart.calculationId } : {}) };
  return cloneJson(chart.calculationFormat === "pc-v1" ? { ...out, calculationFormat: "pc-v1" } : out) as SavedCalculation;
}
export function resolvedMetadata(source: SavedCalculation | ArchiveRecord, overrides: ArchiveMetadata = {}):
  { name: string; recordType: RecordType; notes: string; settings: JsonObject } {
  if (!isObject(overrides)) throw new Error("metadata must be an object");
  const value = {
    name: overrides.name === undefined ? source.name : overrides.name,
    recordType: overrides.recordType === undefined ? source.recordType ?? "chart" : overrides.recordType,
    notes: overrides.notes === undefined ? source.notes ?? "" : overrides.notes,
    settings: overrides.settings === undefined ? source.settings ?? {} : overrides.settings,
  };
  validateMetadata(value);
  return { name: value.name as string, recordType: value.recordType as RecordType,
    notes: value.notes as string, settings: value.settings as JsonObject };
}
export function createArchiveRecord(chart: SavedCalculation, metadata: ArchiveMetadata = {}): ArchiveRecord {
  validateCalculation(chart);
  const fields = resolvedMetadata(chart, metadata);
  const timestamp = new Date().toISOString();
  const record: ArchiveRecord = {
    formatVersion: 1, id: newLocalId(), createdAt: timestamp, updatedAt: timestamp,
    ...fields, kind: chart.kind,
    deletedAt: null, tags: [], pinned: false, group: "", memos: {},
    chart: calculationFields(chart),
  };
  validateRecord(record);
  return cloneJson(record);
}
/** 校验新字段（缺省视为旧存档默认值；显式 undefined 等同缺省）。 */
function validateLifecycleFields(value: Record<string, unknown>): void {
  const present = (key: string) => Object.prototype.hasOwnProperty.call(value, key) && value[key] !== undefined;
  if (present("deletedAt") && value.deletedAt !== null) assertTimestamp(value.deletedAt, "deletedAt");
  if (present("tags")) validateTags(value.tags);
  if (present("pinned") && typeof value.pinned !== "boolean") throw new Error("pinned must be a boolean");
  if (present("group")) validateGroup(value.group);
  if (present("memos")) validateMemos(value.memos);
}
export function validateRecord(value: unknown): asserts value is ArchiveRecord {
  if (!isObject(value) || value.formatVersion !== 1) throw new Error("archive formatVersion must be 1");
  assertUuid(value.id);
  if (value.recoveredFromId !== undefined) {
    assertUuid(value.recoveredFromId, "recoveredFromId");
    if (value.recoveredFromId.toLowerCase() === value.id.toLowerCase()) throw new Error("recoveredFromId must identify a different record");
  }
  assertTimestamp(value.createdAt, "createdAt");
  assertTimestamp(value.updatedAt, "updatedAt");
  assertText(value.kind, "kind", 80, 1);
  validateMetadata({ name: value.name, recordType: value.recordType, notes: value.notes, settings: value.settings });
  validateLifecycleFields(value);
  if (value.chart === undefined && value.legacy === undefined) throw new Error("archive must contain chart or legacy");
  if (value.chart !== undefined) {
    validateCalculation(value.chart);
    if (value.chart.kind !== value.kind) throw new Error("archive kind must match chart.kind");
  }
  if (value.legacy !== undefined) {
    if (!isObject(value.legacy)) throw new Error("legacy must be an object");
    assertText(value.legacy.format, "legacy.format", 160, 1);
    assertJson(value.legacy.raw, "legacy.raw");
    if (!Array.isArray(value.legacy.unmappedFields) || value.legacy.unmappedFields.some((key) => typeof key !== "string"))
      throw new Error("legacy.unmappedFields must be a string array");
  }
  if (value.cloudSource !== undefined) {
    const source = value.cloudSource;
    if (!isObject(source) || typeof source.userId !== "string" || !source.userId || typeof source.id !== "string" || !source.id
      || !Number.isSafeInteger(source.revision) || (source.revision as number) < 0) throw new Error("invalid cloudSource");
  }
  assertJson(value, "archive");
}
export function validateImport(value: unknown): asserts value is ArchiveRecord[] {
  if (!Array.isArray(value)) throw new Error("records must be an array");
  if (value.length > MAX_IMPORT_RECORDS) throw new Error("import exceeds 1000 records");
  const ids = new Map<string, { original: string; deleted: boolean }>();
  for (const record of value) {
    validateRecord(record);
    const id = record.id.toLowerCase();
    const existing = ids.get(id);
    const deleted = Boolean(record.deletedAt);
    // Same-state repeats are classified as skips/conflicts by the importer.
    // A mixed active/trash ID or casing-only variant is ambiguous across stores.
    if (existing && existing.original !== record.id)
      throw new Error("有多条档案使用同编号，只有字母大小写不同，请将这些档案分别导出");
    if (existing && existing.deleted !== deleted)
      throw new Error("备份中有同编号的活动档案和回收站记录；请先在回收站恢复为独立档案，再重新备份");
    ids.set(id, { original: record.id, deleted });
  }
  if (utf8Bytes(JSON.stringify(value)) > MAX_IMPORT_BYTES) throw new Error("import exceeds 50 MiB");
}
export function legacyIdentity(record: Pick<ArchiveRecord, "legacy" | "recoveredFromId">): string | undefined {
  if (record.recoveredFromId) return;
  const legacy = record.legacy;
  if (!legacy || !["horosa-local-charts", "horosa-local-cases"].includes(legacy.format) || !isObject(legacy.raw)) return;
  const cid = legacy.raw.cid;
  if ((typeof cid !== "string" && typeof cid !== "number") || String(cid) === "") return;
  return JSON.stringify([legacy.format, String(cid)]);
}
export function summarize(record: ArchiveRecord): ArchiveSummary {
  const { chart, legacy, ...fields } = record;
  const summary: ArchiveSummary = { ...fields, ...archiveLifecycle(record),
    notesPreview: [...record.notes].slice(0, 200).join("") };
  if (chart) { const { result: _result, ...rest } = chart; summary.chart = rest; }
  if (legacy) summary.legacy = { format: legacy.format, unmappedFields: legacy.unmappedFields };
  if (legacy && !chart) summary.restoreLabel = "旧版桌面档案";
  const identity = legacyIdentity(record);
  if (identity) summary.legacyIdentity = identity;
  return summary;
}
/** JSON object key order is immaterial; array order remains meaningful. */
export function sameJson(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((item, i) => sameJson(item, b[i]));
  if (isObject(a) && isObject(b)) {
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every((key) => Object.prototype.hasOwnProperty.call(b, key) && sameJson(a[key], b[key]));
  }
  return false;
}
