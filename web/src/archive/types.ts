import type { CalculationSummary, Chart, SavedCalculation } from "../types";
import { validatePcChart } from "../pc/contract";
import { newLocalId } from "../platform/localId";

export { newLocalId };

export type JsonValue = null | boolean | number | string | JsonValue[] | JsonObject;
export interface JsonObject { [key: string]: JsonValue }
export type RecordType = "chart" | "case";
export interface LegacyArchive { format: string; raw: unknown; unmappedFields: string[] }
export interface CloudSource { userId: string; id: string; revision: number }
interface ArchiveFields {
  formatVersion: 1;
  id: string;
  createdAt: string;
  updatedAt: string;
  recordType: RecordType;
  name: string;
  kind: string;
  notes: string;
  settings: JsonObject;
  cloudSource?: CloudSource;
  /** 原编号冲突时恢复出的副本；保留来源且不按 PC 原始编号去重。 */
  recoveredFromId?: string;
  /** 软删除时间；缺省或 null 表示活动档案，字符串表示在回收站中。 */
  deletedAt?: string | null;
  /** 标签，最多 MAX_TAGS 个，每个最多 MAX_TAG_LENGTH 个码点。 */
  tags?: string[];
  /** 置顶排序：列表排序时置顶档案优先。 */
  pinned?: boolean;
  /** 分组名；空字符串表示未分组。 */
  group?: string;
  /** ChartMemo 八路技法备注，键为技法 kind。 */
  memos?: Record<string, string>;
}
export type ArchiveRecord = ArchiveFields & (
  { chart: SavedCalculation; legacy?: LegacyArchive } | { chart?: SavedCalculation; legacy: LegacyArchive }
);
export interface ArchiveSummary extends ArchiveFields {
  chart?: CalculationSummary;
  legacy?: Omit<LegacyArchive, "raw">;
  notesPreview: string;
  restoreLabel?: "待适配 PC 档案";
  /** Stable PC row identity, used only for duplicate detection. */
  legacyIdentity?: string;
}
/** 读取时补齐的默认值：旧存档（无新字段）照此解释。 */
export interface ArchiveLifecycle {
  deletedAt: string | null;
  tags: string[];
  pinned: boolean;
  group: string;
  memos: Record<string, string>;
}
/** 回收站条目：完整记录 + 摘要 + 删除时间（保留原始计算结果，恢复不重算）。 */
export interface TrashEntry {
  id: string;
  deletedAt: string;
  record: ArchiveRecord;
  summary: ArchiveSummary;
  /** 恢复副本前预留的编号，使跨库操作失败后可以重试。 */
  restoreAsId?: string;
}
/** 版本史快照：每次 update/rollback 保存的上一版完整记录。 */
export interface ArchiveVersion {
  versionId: string;
  recordId: string;
  /** 每盘单调递增的序号，决定新旧与淘汰顺序。 */
  seq: number;
  savedAt: string;
  record: ArchiveRecord;
}
export interface ArchiveMetadata {
  name?: string;
  recordType?: RecordType;
  notes?: string;
  settings?: Record<string, unknown>;
}
export type ArchiveQuery = string | {
  search?: string;
  recordType?: RecordType;
  kind?: string;
  /** true 时列出回收站中的档案；缺省只列活动档案。 */
  trash?: boolean;
  /** 必须全部命中的标签（AND）。 */
  tags?: string[];
  /** 精确匹配的分组名。 */
  group?: string;
};
export interface ImportConflict { id: string; existingId: string; reason: "id" | "legacy-identity" }
export interface ImportResult { imported: number; skipped: number; conflicts: ImportConflict[]; total: number }

export const MAX_IMPORT_RECORDS = 1000;
export const MAX_IMPORT_BYTES = 50 * 1024 * 1024;
export const MAX_RESULT_BYTES = 8 * 1024 * 1024;
export const MAX_SETTINGS_BYTES = 256 * 1024;
export const MAX_TAGS = 20;
export const MAX_TAG_LENGTH = 40;
export const MAX_GROUP_LENGTH = 60;
export const MAX_MEMOS = 40;
export const MAX_MEMO_KEY_LENGTH = 80;
export const MAX_MEMO_LENGTH = 20000;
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
export const PC_RENDERER_UNAVAILABLE = "PC 命盘的源渲染器尚未可用；档案已保留，可继续复制或导出备份。";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    && Object.prototype.toString.call(value) === "[object Object]";
}
export function assertUuid(value: unknown, field = "id"): asserts value is string {
  if (typeof value !== "string" || !UUID.test(value)) throw new Error(`${field} must be a UUID`);
}
export function assertText(value: unknown, field: string, max: number, min = 0): asserts value is string {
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
export function cloneJson<T>(value: T): T { return JSON.parse(JSON.stringify(value)) as T; }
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
  for (const key of ["date", "time", "zone", "gender"])
    if (typeof value.params[key] !== "string") throw new Error(`chart.params.${key} must be a string`);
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
    if (existing && (existing.deleted !== deleted || existing.original !== record.id))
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
  if (legacy && !chart) summary.restoreLabel = "待适配 PC 档案";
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
