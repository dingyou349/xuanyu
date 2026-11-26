import { query, type PgDriver } from "./driver.js";

export const MAX_SHARED_DATABASE_BYTES = 2 * 1024 ** 3;

/** Serialize database growth checks across chart and conversation writers. */
export async function lockSharedDatabaseGrowth(tx: PgDriver): Promise<void> {
  await tx.query(query("SELECT set_config('lock_timeout', '3s', true), set_config('statement_timeout', '5s', true)"));
  await tx.query(query("SELECT pg_advisory_xact_lock(1953655137, 1936286770)"));
}
