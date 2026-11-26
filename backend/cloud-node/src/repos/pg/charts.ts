import {
  affectedRows,
  type AsyncRepository,
  type PgDriver,
  type PgParam,
  epochMsParam,
  parseEpochMs,
  isUniqueViolation,
  numberColumn,
  query,
  textColumn,
  textColumnOrNull,
} from "./driver.js";
import { apiErrors } from "../../errors.js";
import {
  DEFAULT_CHART_SUMMARY_PAGE,
  type ChartMetadataUpdate, type ChartRepository, type SavedChartRecord, type SavedChartSummary,
} from "../../repositories/charts.js";

/**
 * saved_charts 表的 PG 适配器（B8-13）。列口径 = migrations/1700000000000_baseline.sql:42-62（18 列）。
 *
 * JSON 列（settings_json / params_json / result_json）：
 *   写：直接把记录里的**原文文本**作为 $n 传给 json 列（Postgres 会原样保存输入文本）；
 *   读：query 级 types 把 json(114) 固定成 string，所以读回来与写入时字节一致，绝不二次 parse→stringify
 *      （1.0 的尾零、键序、空白都由这条保证）。
 * The archive path uses the same columns and enforces owner, idempotency and revision in PostgreSQL.
 */
export type AsyncChartRepository = AsyncRepository<ChartRepository>;

const SUMMARY_COLUMNS =
  "id, created_at, user_id, name, kind, calculation_format, core_version, calculated_at, calculated_at_text, " +
  "record_type, notes, settings_json, client_save_id, payload_hash, revision, updated_at, params_json";
const CHART_COLUMNS = SUMMARY_COLUMNS + ", result_json";
const INSERT_CHART = "INSERT INTO saved_charts (" + CHART_COLUMNS + ") " +
  "VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)";

export const PG_SQL_CHARTS = {
  probe: "SELECT " + CHART_COLUMNS + " FROM saved_charts LIMIT 0",
  listSummaries:
    "SELECT " + SUMMARY_COLUMNS + " FROM saved_charts WHERE user_id = $1 ORDER BY created_at DESC, id DESC LIMIT $2 OFFSET $3",
  listByUser:
    "SELECT " + CHART_COLUMNS + " FROM saved_charts WHERE user_id = $1 ORDER BY created_at DESC",
  selectById: "SELECT " + CHART_COLUMNS + " FROM saved_charts WHERE id = $1",
  selectOwned: "SELECT " + CHART_COLUMNS + " FROM saved_charts WHERE id = $1 AND user_id = $2",
  insert: INSERT_CHART + " RETURNING " + CHART_COLUMNS,
  insertOnce: INSERT_CHART + " ON CONFLICT (user_id, client_save_id) DO NOTHING RETURNING " + CHART_COLUMNS,
  replace:
    "UPDATE saved_charts SET created_at = $2, user_id = $3, name = $4, kind = $5, calculation_format = $6, " +
    "core_version = $7, calculated_at = $8, calculated_at_text = $9, record_type = $10, notes = $11, " +
    "settings_json = $12, client_save_id = $13, payload_hash = $14, revision = $15, updated_at = $16, " +
    "params_json = $17, result_json = $18 WHERE id = $1 RETURNING " + CHART_COLUMNS,
  remove: "DELETE FROM saved_charts WHERE id = $1",
  removeOwned: "DELETE FROM saved_charts WHERE id = $1 AND user_id = $2",
  updateOwnedMetadata: "UPDATE saved_charts SET name = $4, notes = $5, revision = $6, updated_at = $7 " +
    "WHERE id = $1 AND user_id = $2 AND COALESCE(revision, 0) = $3 RETURNING " + CHART_COLUMNS,
  selectByClientSaveId:
    "SELECT " + CHART_COLUMNS + " FROM saved_charts WHERE user_id = $1 AND client_save_id = $2",
  listAll: "SELECT " + CHART_COLUMNS + " FROM saved_charts ORDER BY created_at ASC, id ASC",
} as const;

export async function assertPgChartStorage(driver: PgDriver): Promise<void> {
  await driver.query(query(PG_SQL_CHARTS.probe));
  // Planning the real statement verifies the unique index without writing data.
  await driver.query(query("EXPLAIN " + PG_SQL_CHARTS.insertOnce, Array<PgParam>(18).fill(null)));
}

function toSummary(raw: Record<string, unknown>): SavedChartSummary {
  const createdAt = parseEpochMs(raw.created_at, "saved_charts.created_at");
  return {
    id: textColumn(raw.id, "saved_charts.id"),
    userId: textColumn(raw.user_id, "saved_charts.user_id"),
    name: textColumn(raw.name, "saved_charts.name"),
    kind: textColumn(raw.kind, "saved_charts.kind"),
    calculationFormat: textColumnOrNull(raw.calculation_format, "saved_charts.calculation_format") ?? undefined,
    coreVersion: textColumn(raw.core_version, "saved_charts.core_version"),
    calculatedAt: parseEpochMs(raw.calculated_at, "saved_charts.calculated_at"),
    calculatedAtText: textColumnOrNull(raw.calculated_at_text, "saved_charts.calculated_at_text") ?? undefined,
    recordType: textColumnOrNull(raw.record_type, "saved_charts.record_type") ?? "chart",
    notes: textColumnOrNull(raw.notes, "saved_charts.notes") ?? "",
    settingsJson: textColumnOrNull(raw.settings_json, "saved_charts.settings_json") ?? "{}",
    clientSaveId: textColumnOrNull(raw.client_save_id, "saved_charts.client_save_id") ?? undefined,
    payloadHash: textColumnOrNull(raw.payload_hash, "saved_charts.payload_hash") ?? undefined,
    revision: numberColumn(raw.revision ?? 0, "saved_charts.revision"),
    updatedAt: raw.updated_at == null ? createdAt : parseEpochMs(raw.updated_at, "saved_charts.updated_at"),
    createdAt,
    paramsJson: textColumn(raw.params_json, "saved_charts.params_json"),
  };
}

function toRecord(raw: Record<string, unknown>): SavedChartRecord {
  return { ...toSummary(raw), resultJson: textColumn(raw.result_json, "saved_charts.result_json") };
}

/** INSERT 18 列与 UPDATE 的 $2..$18 顺序完全一致，所以共用同一组值。 */
function insertValues(record: SavedChartRecord): readonly PgParam[] {
  return [
    record.id,
    epochMsParam(record.createdAt),
    record.userId,
    record.name,
    record.kind,
    record.calculationFormat ?? null,
    record.coreVersion,
    epochMsParam(record.calculatedAt),
    record.calculatedAtText ?? null,
    record.recordType,
    record.notes,
    record.settingsJson,
    record.clientSaveId ?? null,
    record.payloadHash ?? null,
    record.revision,
    epochMsParam(record.updatedAt),
    record.paramsJson,
    record.resultJson,
  ];
}

export function createPgChartRepository(driver: PgDriver): AsyncChartRepository {
  async function rows(sql: string, values: readonly PgParam[] = []): Promise<SavedChartRecord[]> {
    const result = await driver.query(query(sql, values));
    return result.rows.map(toRecord);
  }

  async function one(sql: string, values: readonly PgParam[]): Promise<SavedChartRecord | undefined> {
    const found = await rows(sql, values);
    return found[0];
  }

  const findByClientSaveId = (userId: string, clientSaveId: string) =>
    one(PG_SQL_CHARTS.selectByClientSaveId, [userId, clientSaveId]);

  return Object.freeze({
    async listSummaries(userId: string, { limit, offset } = DEFAULT_CHART_SUMMARY_PAGE): Promise<SavedChartSummary[]> {
      const result = await driver.query(query(PG_SQL_CHARTS.listSummaries, [userId, limit, offset]));
      return result.rows.map(toSummary);
    },
    async listByUser(userId: string): Promise<SavedChartRecord[]> {
      return rows(PG_SQL_CHARTS.listByUser, [userId]);
    },
    get(id: string): Promise<SavedChartRecord | undefined> {
      return one(PG_SQL_CHARTS.selectById, [id]);
    },
    async insert(record: SavedChartRecord): Promise<void> {
      try {
        await driver.query(query(PG_SQL_CHARTS.insert, insertValues(record)));
      } catch (error) {
        if (isUniqueViolation(error)) throw new Error("saved chart already exists: " + record.id);
        throw error;
      }
    },
    async replace(record: SavedChartRecord): Promise<void> {
      const result = await driver.query(query(PG_SQL_CHARTS.replace, insertValues(record)));
      if (result.rows.length === 0) throw new Error("saved chart not found: " + record.id);
    },
    async remove(id: string): Promise<void> {
      await driver.query(query(PG_SQL_CHARTS.remove, [id]));
    },
    findByClientSaveId,
    getOwned(userId: string, id: string): Promise<SavedChartRecord | undefined> {
      return one(PG_SQL_CHARTS.selectOwned, [id, userId]);
    },
    async saveOnce(record: SavedChartRecord): Promise<SavedChartRecord> {
      const saved = await one(PG_SQL_CHARTS.insertOnce, insertValues(record));
      if (saved) return saved;
      if (record.clientSaveId === undefined) throw new Error("PostgreSQL did not return the saved chart");
      // The next statement sees the winning transaction under READ COMMITTED.
      const prior = await findByClientSaveId(record.userId, record.clientSaveId);
      if (!prior) throw apiErrors.notFound();
      return prior;
    },
    updateOwnedMetadata(userId: string, id: string, expectedRevision: number, values: ChartMetadataUpdate): Promise<SavedChartRecord | undefined> {
      return one(PG_SQL_CHARTS.updateOwnedMetadata, [
        id, userId, expectedRevision, values.name, values.notes, expectedRevision + 1, epochMsParam(values.updatedAt),
      ]);
    },
    async removeOwned(userId: string, id: string): Promise<boolean> {
      return affectedRows(await driver.query(query(PG_SQL_CHARTS.removeOwned, [id, userId]))) === 1;
    },
    async all(): Promise<SavedChartRecord[]> {
      return rows(PG_SQL_CHARTS.listAll);
    },
  });
}
