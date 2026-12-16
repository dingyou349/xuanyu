import { getSession, isSessionCurrent } from "../../api";
import { alignBaziChartIfRaw } from "../../platform/bazi/baziAgeAlign";
import type { CalculationSummary, SavedCalculation } from "../../types";
import type { ArchiveSortKey } from "../archiveWorkspacePrefs";
import type { ArchiveUpdate } from "../repository";
import { sameJson, type ArchiveRecord, type ArchiveSummary } from "../types";

export interface CloudScope {
  userId: string;
  generation: number;
}

export interface CloudListing {
  scope: CloudScope;
  rows: CalculationSummary[];
  phase: "loading" | "ready" | "error";
  nextOffset?: number;
  nextCursor?: string;
  error?: string;
}

export interface EditDraft {
  id: string;
  kind?: string;
  updatedAt?: string;
  name: string;
  notes: string;
  revision: number;
  scope?: CloudScope;
  localBaseline?: Pick<EditDraft, "name" | "notes" | "tags" | "group" | "pinned" | "memos">;
  /** 本地档案的标签（逗号分隔的编辑态）、分组、置顶与八路技法备注。 */
  tags: string;
  group: string;
  pinned: boolean;
  memos: Record<string, string>;
  memoKind: string;
}

export interface ArchiveFacetCounts {
  kinds: Array<[string, number]>;
  groups: Array<[string, number]>;
  tags: Array<[string, number]>;
  pinned: number;
  cases: number;
  pendingFollowup: number;
}

export const CLOUD_PAGE_SIZE = 25;
export const LOCAL_RENDER_CHUNK = 60;

export const ARCHIVE_SORT_LABELS: Record<ArchiveSortKey, string> = {
  pinned: "置顶优先",
  updated: "最近更新",
  created: "创建时间",
  name: "名称排序",
};

export const isCurrentCloudScope = (scope: CloudScope): boolean =>
  isSessionCurrent(scope.generation) && getSession()?.user.id === scope.userId;

export const sameScope = (a: CloudScope, b: CloudScope): boolean =>
  a.userId === b.userId && a.generation === b.generation;

export const localChart = (record: ArchiveRecord): SavedCalculation => {
  // 修复前保存的八字档案仍是 Java 0 基岁数：打开时对齐一次（幂等，不会重复加）。
  const chart = record.chart!;
  const restored = chart.kind === "bazi" ? alignBaziChartIfRaw(chart) : chart;
  return {
    ...restored,
    name: record.name,
    recordType: record.recordType,
    notes: record.notes,
    settings: record.settings,
  };
};

export const rowTags = (row: ArchiveSummary | CalculationSummary): string[] =>
  "tags" in row && Array.isArray(row.tags) ? row.tags : [];

export const rowPinned = (row: ArchiveSummary | CalculationSummary): boolean =>
  "pinned" in row && row.pinned === true;

export const rowGroup = (row: ArchiveSummary | CalculationSummary): string =>
  "group" in row && typeof row.group === "string" ? row.group : "";

export const rowDeletedAt = (row: ArchiveSummary | CalculationSummary): string | null =>
  "deletedAt" in row && typeof row.deletedAt === "string" ? row.deletedAt : null;

export const parseTags = (text: string): string[] =>
  [...new Set(text.split(/[,，]/).map((tag) => tag.trim()).filter(Boolean))];

export function parseTimestamp(value?: string): number {
  if (!value) return 0;
  const ts = Date.parse(value);
  return Number.isFinite(ts) ? ts : 0;
}

export function collectLocalChanges(
  draft: EditDraft,
  baseline: NonNullable<EditDraft["localBaseline"]>,
): ArchiveUpdate {
  const changes: ArchiveUpdate = {};
  if (draft.name !== baseline.name) changes.name = draft.name;
  if (draft.notes !== baseline.notes) changes.notes = draft.notes;
  const tags = parseTags(draft.tags);
  if (!sameJson(tags, parseTags(baseline.tags))) changes.tags = tags;
  if (draft.group !== baseline.group) changes.group = draft.group;
  if (draft.pinned !== baseline.pinned) changes.pinned = draft.pinned;
  if (!sameJson(draft.memos, baseline.memos)) changes.memos = draft.memos;
  return changes;
}
