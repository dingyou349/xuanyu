import pg, { type Pool, type PoolClient, type PoolConfig, type QueryConfig } from "pg";
import { query, type PgDriver, type PgQuery, type PgTransactionalDriver } from "./driver.js";

export function createNodePgPool(config: PoolConfig, warn: (message: string) => void): Pool {
  const pool = new pg.Pool(config);
  // node-postgres removes failed idle clients. The next request can open a new connection.
  pool.on("error", () => warn("PostgreSQL idle connection closed unexpectedly"));
  return pool;
}

function safeError(error: unknown): Error & { code?: string } {
  const safe = new Error("PostgreSQL operation failed") as Error & { code?: string };
  if (typeof error === "object" && error !== null && (error as { code?: unknown }).code === "23505") safe.code = "23505";
  return safe;
}

async function execute(target: Pool | PoolClient, statement: PgQuery) {
  try {
    const result = await target.query({ text: statement.text, values: [...(statement.values ?? [])],
      types: statement.types as QueryConfig["types"] });
    return { rows: result.rows, rowCount: result.rowCount };
  } catch (error) {
    // Preserve only the SQLSTATE used by repositories; never expose PG details or credentials.
    throw safeError(error);
  }
}

/** Adapt node-postgres without changing the existing repository SQL contract. */
export function createNodePgDriver(pool: Pool): PgTransactionalDriver {
  return {
    async query(statement) {
      return execute(pool, statement);
    },
    async withTransaction<T>(work: (transaction: PgDriver) => Promise<T>): Promise<T> {
      let client: PoolClient;
      try { client = await pool.connect(); } catch (error) { throw safeError(error); }
      let discard = false;
      try {
        await execute(client, query('BEGIN ISOLATION LEVEL READ COMMITTED'));
        const transaction: PgDriver = { query: statement => execute(client, statement) };
        const result = await work(transaction);
        await execute(client, query('COMMIT'));
        return result;
      } catch (error) {
        try { await execute(client, query('ROLLBACK')); } catch {
          // Do not return a caller's retry signal when rollback is unconfirmed.
          // The connection is discarded and no SQL or underlying error escapes.
          discard = true;
          throw new Error('PostgreSQL transaction rollback failed');
        }
        throw error;
      } finally {
        client.release(discard);
      }
    },
  };
}
