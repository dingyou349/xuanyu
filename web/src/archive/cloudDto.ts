import type { CalculationSummary, Chart, SavedCalculation } from "../types";
import type { PcChart } from "../pc/contract";
import {
  type ArchiveMetadata, type ArchiveRecord, type JsonObject, type RecordType,
  assertUuid, calculationFields, cloneJson, createArchiveRecord, isObject, resolvedMetadata, validateCalculation, validateRecord,
} from "./types";

export type CloudSaveDto = (Pick<Chart, "calculationFormat" | "kind" | "name" | "params" | "coreVersion" | "result" | "calculatedAt"> | PcChart) & {
  recordType: RecordType;
  notes: string;
  settings: JsonObject;
  clientSaveId?: string;
}
/** Deliberate whitelist matching ChartController.save; never spread a local/cloud row into a request. */
export function toCloudSave(value: ArchiveRecord | SavedCalculation, metadata: ArchiveMetadata = {}, clientSaveId?: string): CloudSaveDto {
  const isArchive = "formatVersion" in value;
  if (isArchive) validateRecord(value);
  const chart = isArchive ? value.chart : value;
  if (!chart) throw new Error("Cloud save requires a complete calculation; this PC archive is pending adaptation");
  validateCalculation(chart);
  if (!isObject(chart.result) || Object.keys(chart.result).length === 0) throw new Error("Cloud result must be a nonempty object");
  // The current cloud API has a strict whitelist and does not store the
  // direction controller's local calculation generation.
  const { calculationId: _calculationId, ...cloudCalculation } = calculationFields(chart);
  const dto: CloudSaveDto = {
    ...cloudCalculation, ...resolvedMetadata(value, metadata),
  };
  if (clientSaveId !== undefined) { assertUuid(clientSaveId, "clientSaveId"); dto.clientSaveId = clientSaveId; }
  return cloneJson(dto);
}

export function readCloudSummaries(value: unknown): (CalculationSummary & { id: string })[] {
  if (!Array.isArray(value) || value.some((row) => !isObject(row) ||
    typeof row.id !== "string" || !row.id || typeof row.name !== "string" || typeof row.kind !== "string" ||
    (row.notes != null && typeof row.notes !== "string"))) {
    throw new Error("云端档案列表返回异常，请重试。");
  }
  return value;
}

export function readCloudArchive(value: unknown, id?: string): SavedCalculation {
  validateCalculation(value);
  if (typeof value.id !== "string" || !value.id || (id !== undefined && value.id !== id) ||
      typeof value.revision !== "number" || !Number.isSafeInteger(value.revision) || value.revision < 0) {
    throw new Error("云端未返回有效的档案记录，请重试。");
  }
  return value;
}

/** Pure conversion: callers explicitly persist/upload; the requesting user is supplied, never read globally. */
export function fromCloud(chart: SavedCalculation, userId: string): ArchiveRecord {
  if (typeof chart.id !== "string" || !chart.id) throw new Error("cloud chart id is required");
  if (typeof userId !== "string" || !userId) throw new Error("requesting cloud userId is required");
  const record = createArchiveRecord(chart);
  record.cloudSource = { userId, id: chart.id, revision: chart.revision ?? 0 };
  validateRecord(record);
  return record;
}
