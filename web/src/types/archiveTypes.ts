import type { CalculationSummary, SavedCalculation } from "../types";

export type JsonValue = null | boolean | number | string | JsonValue[] | JsonObject;
export interface JsonObject { [key: string]: JsonValue }
export type RecordType = "chart" | "case";
export interface LegacyArchive { format: string; raw: unknown; unmappedFields: string[] }
export interface CloudSource { userId: string; id: string; revision: number }

export interface ArchiveFields {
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
  restoreLabel?: "旧版桌面档案";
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

export function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    && Object.prototype.toString.call(value) === "[object Object]";
}

export function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
