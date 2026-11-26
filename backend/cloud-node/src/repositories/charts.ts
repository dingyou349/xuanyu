// SavedChart 的内存仓储（B8-4）。列语义对齐 migrations/1700000000000_baseline.sql 的 saved_charts
// 与 Entities.SavedChart；JSON 列在这里保存为"原文文本"，读取时再按保数字面量解析，
// 这样 PATCH/GET 的输出与写入时字节一致（Jackson JsonNode#toString 语义）。
import { randomUUID } from "node:crypto";

import { stringifyJsonTree } from "../lib/jsonTree.js";

export interface SavedChartRecord {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly kind: string;
  readonly calculationFormat?: string;
  readonly coreVersion: string;
  /** calculatedAt 的毫秒值（Spring 侧是 Instant） */
  readonly calculatedAt: number;
  /** 客户端原文（Entity.calculatedAtText，输出优先用它） */
  readonly calculatedAtText?: string;
  readonly recordType: string;
  readonly notes: string;
  readonly settingsJson: string;
  readonly clientSaveId?: string;
  readonly payloadHash?: string;
  readonly revision: number;
  readonly updatedAt: number;
  readonly createdAt: number;
  readonly paramsJson: string;
  readonly resultJson: string;
}

export type ChartMetadataUpdate = Pick<SavedChartRecord, "name" | "notes" | "updatedAt">;
export type SavedChartSummary = Omit<SavedChartRecord, "resultJson">;
export interface ChartSummaryPage {
  readonly limit: number;
  readonly offset: number;
}
export const DEFAULT_CHART_SUMMARY_PAGE: ChartSummaryPage = Object.freeze({ limit: 100, offset: 0 });

export interface ChartRepository {
  /** Store.chartSummaries：where userId order by createdAt desc, id desc，默认取前 100 条。 */
  listSummaries(userId: string, page?: ChartSummaryPage): SavedChartSummary[];
  /** GET /charts：where userId order by createdAt desc（无 id desc、不截断） */
  listByUser(userId: string): SavedChartRecord[];
  get(id: string): SavedChartRecord | undefined;
  insert(record: SavedChartRecord): void;
  replace(record: SavedChartRecord): void;
  remove(id: string): void;
  findByClientSaveId(userId: string, clientSaveId: string): SavedChartRecord | undefined;
  /** All archive mutations bind to the authenticated owner at the storage boundary. */
  getOwned(userId: string, id: string): SavedChartRecord | undefined;
  saveOnce(record: SavedChartRecord): SavedChartRecord;
  updateOwnedMetadata(userId: string, id: string, expectedRevision: number, values: ChartMetadataUpdate): SavedChartRecord | undefined;
  removeOwned(userId: string, id: string): boolean;
  all(): SavedChartRecord[];
}

function compareDesc(left: SavedChartRecord, right: SavedChartRecord): number {
  if (left.createdAt !== right.createdAt) return right.createdAt - left.createdAt;
  return right.id < left.id ? -1 : right.id > left.id ? 1 : 0;
}

export function createMemoryChartRepository(): ChartRepository {
  const rows = new Map<string, SavedChartRecord>();

  function getOwned(userId: string, id: string): SavedChartRecord | undefined {
    const chart = rows.get(id);
    return chart?.userId === userId ? chart : undefined;
  }

  function findByClientSaveId(userId: string, clientSaveId: string): SavedChartRecord | undefined {
    for (const row of rows.values()) {
      if (row.userId === userId && row.clientSaveId === clientSaveId) return row;
    }
    return undefined;
  }

  function insert(record: SavedChartRecord): void {
    if (rows.has(record.id)) throw new Error("saved chart already exists: " + record.id);
    rows.set(record.id, record);
  }

  return {
    listSummaries(userId: string, { limit, offset } = DEFAULT_CHART_SUMMARY_PAGE): SavedChartSummary[] {
      return Array.from(rows.values())
        .filter((row) => row.userId === userId)
        .sort(compareDesc)
        .slice(offset, offset + limit)
        .map(({ resultJson: _resultJson, ...summary }) => summary);
    },
    listByUser(userId: string): SavedChartRecord[] {
      return Array.from(rows.values())
        .filter((row) => row.userId === userId)
        .sort((left, right) => right.createdAt - left.createdAt);
    },
    get(id: string): SavedChartRecord | undefined { return rows.get(id); },
    insert,
    replace(record: SavedChartRecord): void {
      if (!rows.has(record.id)) throw new Error("saved chart not found: " + record.id);
      rows.set(record.id, record);
    },
    remove(id: string): void { rows.delete(id); },
    findByClientSaveId,
    getOwned,
    saveOnce(record: SavedChartRecord): SavedChartRecord {
      const prior = record.clientSaveId === undefined ? undefined : findByClientSaveId(record.userId, record.clientSaveId);
      if (prior) return prior;
      insert(record);
      return record;
    },
    updateOwnedMetadata(userId, id, expectedRevision, values) {
      const prior = getOwned(userId, id);
      if (!prior || prior.revision !== expectedRevision) return undefined;
      const updated = { ...prior, name: values.name, notes: values.notes, updatedAt: values.updatedAt, revision: prior.revision + 1 };
      rows.set(id, updated);
      return updated;
    },
    removeOwned(userId: string, id: string): boolean {
      return getOwned(userId, id) !== undefined && rows.delete(id);
    },
    all(): SavedChartRecord[] { return Array.from(rows.values()); },
  };
}

/** Entity.id 默认值：UUID.randomUUID().toString()。 */
export function newChartId(): string { return randomUUID(); }

/** 便捷构造：把 params/result 树存成 Jackson toString 文本。 */
export function chartJsonColumns(params: unknown, result: unknown): { paramsJson: string; resultJson: string } {
  return { paramsJson: stringifyJsonTree(params), resultJson: stringifyJsonTree(result) };
}

