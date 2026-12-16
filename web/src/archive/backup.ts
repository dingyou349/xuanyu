import legacyArchiveFields from "../../../shared/archives/legacy-fields.json";
import type { SavedCalculation } from "../types";
import { archiveRepository, type ArchiveRepository } from "./repository";
import { VERDICT_MEMO_KEY } from "./caseOutcome";
import {
  type ArchiveRecord, type ImportResult, type JsonObject, type JsonValue,
  MAX_IMPORT_BYTES, MAX_IMPORT_RECORDS, assertJson, assertTimestamp, calculationFields, cloneJson,
  isObject, legacyIdentity, newLocalId, normalizeArchiveRecord, utf8Bytes, validateCalculation, validateImport,
} from "./types";

/** v2 起备份携带回收站/标签/置顶/分组/技法备注状态；仍接受 v1 旧备份。 */
export interface BackupEnvelope { format: "xuanyu-archive"; version: 2; exportedAt: string; records: ArchiveRecord[] }
export interface BackupWarning {
  recordId: string;
  code: "unmapped-fields" | "legacy-only" | "missing-cid";
  message: string;
  fields?: string[];
}
export interface ParsedBackup { sourceFormat: string; records: ArchiveRecord[]; warnings: BackupWarning[]; legacyOnly: number; trashed: number }
export interface BackupImportResult extends ImportResult { sourceFormat: string; warnings: BackupWarning[]; legacyOnly: number; trashed: number }

// Field names inspected read-only in the PC snapshot astrostudyui/src/utils/localcharts.js,
// localcases.js and localRecordStore.js at Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c.
// These are preservation mappings, not copied builders or claims of algorithm/PC parity.
const PC_INPUT_FIELDS = new Set(legacyArchiveFields.inputFields);
const PC_NOTES_FIELDS = new Set(legacyArchiveFields.noteFields);

function completePayload(payload: unknown): SavedCalculation | undefined {
  let value = payload;
  if (typeof value === "string") {
    try { value = JSON.parse(value); } catch { return; }
  }
  try {
    validateCalculation(value);
    if (!isObject(value.result) || Object.keys(value.result).length === 0) return;
    return calculationFields(value);
  } catch { return; }
}
function preservePcRow(value: unknown, format: string): ArchiveRecord {
  if (!isObject(value)) throw new Error("PC row must be an object");
  assertJson(value, "PC row");
  const chart = completePayload(value.payload);
  const pcInput: JsonObject = {};
  const mapped = new Set<string>();
  for (const [key, field] of Object.entries(value)) {
    if (PC_INPUT_FIELDS.has(key)) { pcInput[key] = field as JsonValue; mapped.add(key); }
  }
  const noteParts: string[] = [];
  for (const key of PC_NOTES_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(value, key)) continue;
    if (typeof value[key] === "string" || value[key] === null) {
      mapped.add(key);
      if (value[key]) noteParts.push(key === "memo" || key === "notes" ? value[key] as string : `${key}: ${value[key]}`);
    }
  }
  const nameKey = format === "horosa-local-cases" && typeof value.event === "string" ? "event" : "name";
  const name = typeof value[nameKey] === "string" ? value[nameKey] as string : chart?.name ?? "旧版桌面档案";
  if (typeof value[nameKey] === "string") mapped.add(nameKey);
  if ((typeof value.cid === "string" || typeof value.cid === "number") && String(value.cid)) mapped.add("cid");
  const settings: JsonObject = { pcInput };
  if (isObject(value.settings)) { settings.pcSettings = value.settings as JsonObject; mapped.add("settings"); }
  if (chart) mapped.add("payload");
  const timestamp = new Date().toISOString();
  const memos: Record<string, string> = {};
  if (format === "horosa-local-cases") {
    const verdictPayload: Record<string, unknown> = {};
    for (const key of legacyArchiveFields.caseVerdictFields) {
      if (Object.prototype.hasOwnProperty.call(value, key) && value[key] !== undefined) {
        verdictPayload[key] = value[key];
        mapped.add(key);
      }
    }
    if (Object.keys(verdictPayload).length > 0) {
      memos[VERDICT_MEMO_KEY] = JSON.stringify(verdictPayload);
    }
  }
  const record: ArchiveRecord = {
    formatVersion: 1, id: newLocalId(), createdAt: timestamp, updatedAt: timestamp,
    name, kind: chart?.kind ?? ([value.sourceModule, value.chartType, value.caseType].find((kind) => typeof kind === "string" && kind) as string | undefined) ?? "pc-legacy",
    recordType: format === "horosa-local-cases" ? "case" : "chart", notes: noteParts.join("\n\n"), settings,
    ...(Object.keys(memos).length ? { memos } : {}),
    legacy: { format, raw: cloneJson(value), unmappedFields: Object.keys(value).filter((key) => !mapped.has(key)).sort() },
  };
  if (chart) record.chart = chart;
  // Metadata limits apply to all mapped PC fields too; no truncation or invented params/results.
  return record;
}
function warningsFor(record: ArchiveRecord): BackupWarning[] {
  if (!record.legacy) return [];
  const warnings: BackupWarning[] = [];
  if (record.legacy.unmappedFields.length) warnings.push({ recordId: record.id, code: "unmapped-fields",
    fields: record.legacy.unmappedFields, message: `以下字段仅保留在原始档案中：${record.legacy.unmappedFields.join("、")}` });
  if (!record.chart) warnings.push({ recordId: record.id, code: "legacy-only", message: "旧版桌面档案：已保留原始记录，暂不支持在此还原盘面" });
  if (!record.recoveredFromId && ["horosa-local-charts", "horosa-local-cases"].includes(record.legacy.format) && !legacyIdentity(record))
    warnings.push({ recordId: record.id, code: "missing-cid", message: "缺少唯一标识，重复导入会另存为新记录" });
  return warnings;
}
/** Validate/inspect a JSON import without performing any storage writes. */
export function parseBackup(text: string): ParsedBackup {
  if (typeof text !== "string") throw new Error("backup must be JSON text");
  if (utf8Bytes(text) > MAX_IMPORT_BYTES) throw new Error("backup exceeds 50 MB");
  let envelope: unknown;
  try { envelope = JSON.parse(text); } catch { throw new Error("backup contains malformed JSON"); }
  if (!isObject(envelope)) throw new Error("backup envelope must be an object");
  if (!["xuanyu-archive", "horosa-local-charts", "horosa-local-cases"].includes(envelope.format as string)) throw new Error("unsupported backup format");
  const format = envelope.format as string;
  // xuanyu-archive 现在是 v2（含回收站状态）；v1 旧备份继续可导入并在读取时补齐默认值。
  if (format === "xuanyu-archive" ? envelope.version !== 1 && envelope.version !== 2 : envelope.version !== 1)
    throw new Error(format === "xuanyu-archive"
      ? "unsupported backup version; expected 1 or 2"
      : "unsupported backup version; expected 1");
  const field = format === "xuanyu-archive" ? "records" : format === "horosa-local-charts" ? "charts" : "cases";
  const incoming = envelope[field];
  if (!Array.isArray(incoming)) throw new Error(`${field} must be an array`);
  if (incoming.length > MAX_IMPORT_RECORDS) throw new Error("backup exceeds 1000 records");
  let records: ArchiveRecord[];
  if (format === "xuanyu-archive") {
    assertTimestamp(envelope.exportedAt, "exportedAt");
    validateImport(incoming);
    records = incoming;
  } else {
    records = incoming.map((row) => preservePcRow(row, format));
    validateImport(records);
  }
  // 导入即迁移：旧版没有的新字段按默认值补齐后落盘（备份往返保持显式状态）。
  records = records.map((record) => normalizeArchiveRecord(record));
  return { sourceFormat: format, records, warnings: records.flatMap(warningsFor),
    legacyOnly: records.filter((record) => !record.chart).length,
    trashed: records.filter((record) => Boolean(record.deletedAt)).length };
}
export async function exportBackup(repository: ArchiveRepository = archiveRepository): Promise<BackupEnvelope> {
  return buildBackup(await repository.getAllLocal());
}
export function checkExportCount(count: number) {
  if (count > MAX_IMPORT_RECORDS)
    throw new Error("导出的档案超过 1000 条，请减少档案数量后重试；没有删除任何档案。");
}
export function buildBackup(records: ArchiveRecord[]): BackupEnvelope {
  checkExportCount(records.length);
  const envelope: BackupEnvelope = { format: "xuanyu-archive", version: 2, exportedAt: new Date().toISOString(), records };
  // Check the complete envelope before validating records, so either source of
  // an oversize backup receives the same actionable export message.
  if (utf8Bytes(JSON.stringify(envelope)) > MAX_IMPORT_BYTES)
    throw new Error("导出的备份超过 50 MB，请减少档案数量或内容后重试；没有删除任何档案。");
  try {
    validateImport(records);
  } catch (failure) {
    const detail = failure instanceof Error ? failure.message : String(failure);
    throw new Error(`备份暂不可恢复：${detail}。请处理上述问题后重试；没有删除任何档案。`, { cause: failure });
  }
  return envelope;
}
export async function importBackup(text: string, repository: ArchiveRepository = archiveRepository): Promise<BackupImportResult> {
  const parsed = parseBackup(text);
  const result = await repository.importLocal(parsed.records, parsed.sourceFormat);
  return { ...result, sourceFormat: parsed.sourceFormat, warnings: parsed.warnings,
    legacyOnly: parsed.legacyOnly, trashed: parsed.trashed };
}
