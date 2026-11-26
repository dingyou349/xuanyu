import { ApiError } from "../errors.js";
import { createPgChartRepository, type AsyncChartRepository } from "../repos/pg/charts.js";
import { query, type PgDriver, type PgTransactionalDriver } from "../repos/pg/driver.js";
import { lockSharedDatabaseGrowth, MAX_SHARED_DATABASE_BYTES } from "../repos/pg/storageBudget.js";
import type { SavedChartRecord } from "../repositories/charts.js";

export interface ChartArchiveLimits {
  readonly maxOwnerCharts: number;
  readonly maxOwnerBytes: number;
  readonly maxDatabaseBytes: number;
}

const DEFAULT_LIMITS: ChartArchiveLimits = Object.freeze({
  maxOwnerCharts: 100,
  maxOwnerBytes: 32 * 1024 * 1024,
  maxDatabaseBytes: MAX_SHARED_DATABASE_BYTES,
});

const fieldBytes = (...values: string[]) => values.reduce((total, value) => total + Buffer.byteLength(value, "utf8"), 0);
const metadataBytes = (chart: Pick<SavedChartRecord, "name" | "notes">) => fieldBytes(chart.name, chart.notes);
const payloadBytes = (chart: SavedChartRecord) => metadataBytes(chart) + fieldBytes(chart.paramsJson, chart.settingsJson, chart.resultJson);

const METADATA_BYTES = "COALESCE(octet_length(name), 0) + COALESCE(octet_length(notes), 0)";
const QUOTA_USAGE = "SELECT count(*) AS chart_count, COALESCE(sum(" + METADATA_BYTES +
  " + COALESCE(octet_length(params_json::text), 0) + COALESCE(octet_length(settings_json::text), 0)" +
  " + COALESCE(octet_length(result_json::text), 0)), 0) AS owner_bytes," +
  " pg_database_size(current_database()) AS database_bytes FROM saved_charts WHERE user_id = $1";
const PRIOR_METADATA_BYTES = "SELECT " + METADATA_BYTES + " AS bytes FROM saved_charts" +
  " WHERE id = $1 AND user_id = $2 AND COALESCE(revision, 0) = $3";

function bytesOf(raw: unknown): number {
  const number = Number(raw);
  if (raw == null || !Number.isSafeInteger(number) || number < 0) throw Error("Invalid archive usage");
  return number;
}

/** The HTTP archive surface applies the database budget before each growing write. */
export function createPersistentChartArchive(driver: PgTransactionalDriver,
  limits: ChartArchiveLimits = DEFAULT_LIMITS): AsyncChartRepository {
  if ([limits.maxOwnerCharts, limits.maxOwnerBytes, limits.maxDatabaseBytes].some((n) => !Number.isSafeInteger(n) || n < 1))
    throw Error("Invalid cloud archive storage limits");
  const charts = createPgChartRepository(driver);

  async function checkBudget(tx: PgDriver, owner: string, extraBytes: number, addChart: boolean): Promise<void> {
    if (!addChart && extraBytes <= 0) return;
    const row = (await tx.query(query(QUOTA_USAGE, [owner]))).rows[0];
    if ((addChart && bytesOf(row?.chart_count) >= limits.maxOwnerCharts) ||
        bytesOf(row?.owner_bytes) + extraBytes > limits.maxOwnerBytes) {
      throw new ApiError(413, "CLOUD_CHART_LIMIT_REACHED", "云档案已达到该账号的数量或空间上限");
    }
    if (bytesOf(row?.database_bytes) + extraBytes > limits.maxDatabaseBytes)
      throw new ApiError(507, "CLOUD_CHART_CAPACITY_REACHED", "云档案存储空间暂不足，请稍后重试");
  }

  return {
    ...charts,
    saveOnce: (record) => driver.withTransaction(async tx => {
      await lockSharedDatabaseGrowth(tx);
      const store = createPgChartRepository(tx);
      if (record.clientSaveId !== undefined) {
        const prior = await store.findByClientSaveId(record.userId, record.clientSaveId);
        if (prior) return prior;
      }
      await checkBudget(tx, record.userId, payloadBytes(record), true);
      return await store.saveOnce(record);
    }),
    updateOwnedMetadata: (userId, id, revision, update) => driver.withTransaction(async tx => {
      await lockSharedDatabaseGrowth(tx);
      const prior = (await tx.query(query(PRIOR_METADATA_BYTES, [id, userId, revision]))).rows[0];
      if (!prior) return undefined;
      await checkBudget(tx, userId, metadataBytes(update) - bytesOf(prior.bytes), false);
      return await createPgChartRepository(tx).updateOwnedMetadata(userId, id, revision, update);
    }),
  };
}
