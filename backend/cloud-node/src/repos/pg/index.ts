import type { PgDriver } from "./driver.js";
import { createPgAiJobRepository, type AsyncAiJobRepository } from "./aiJobs.js";
import { createPgChartRepository, type AsyncChartRepository } from "./charts.js";
import { createPgOrderStores, type AsyncOrderStores } from "./orders.js";
import { createPgSessionRepository, type AsyncSessionRepository } from "./sessions.js";
import { createPgUserRepository, type AsyncUserRepository } from "./users.js";

/**
 * B8-13 适配器聚合面：一个 driver → 五组仓储（users / sessions / orders(4 表) / charts / aiJobs）。
 * 接线约定（未在本轮落地）：真实运行需要把调用方从同步改成 await；默认可跑路径仍是内存实现
 * （src/app.ts 不动，禁改默认装配表）。真 pg 的用法：
 *   import pg from "pg";
 *   const pool = new pg.Pool({ connectionString: HOROSA_DB_URL });
 *   const repos = createPgRepositories({ query: (q) => pool.query({ text: q.text, values: q.values as unknown[], types: q.types }) });
 */
export interface PgRepositories {
  readonly users: AsyncUserRepository;
  readonly sessions: AsyncSessionRepository;
  readonly orderStores: AsyncOrderStores;
  readonly charts: AsyncChartRepository;
  readonly aiJobs: AsyncAiJobRepository;
}

export function createPgRepositories(driver: PgDriver): PgRepositories {
  return Object.freeze({
    users: createPgUserRepository(driver),
    sessions: createPgSessionRepository(driver),
    orderStores: createPgOrderStores(driver),
    charts: createPgChartRepository(driver),
    aiJobs: createPgAiJobRepository(driver),
  });
}

export { PG_SQL_USERS } from "./users.js";
export { PG_SQL_SESSIONS } from "./sessions.js";
export { PG_SQL_ORDERS } from "./orders.js";
export { PG_SQL_CHARTS } from "./charts.js";
export { PG_SQL_AI_JOBS } from "./aiJobs.js";
export { TEXT_COLUMN_OIDS, TEXT_TYPE_PARSERS, query as pgQuery } from "./driver.js";
export type { PgDriver, PgQuery, PgQueryResult, PgParam, PgTypesConfig, AsyncRepository } from "./driver.js";
