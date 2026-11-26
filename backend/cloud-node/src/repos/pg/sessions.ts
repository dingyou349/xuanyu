import { randomUUID } from "node:crypto";

import { apiErrors } from "../../errors.js";
import {
  type AsyncRepository,
  type PgDriver,
  type PgParam,
  affectedRows,
  booleanColumn,
  instantParam,
  parseInstant,
  query,
  textColumn,
  uniqueConflict,
} from "./driver.js";
import type { NewSession, SessionRepository, SessionRow } from "../sessions.js";

/**
 * sessions 表的 PG 适配器（B8-13）。列口径 = migrations/1700000000000_baseline.sql:31-40。
 * access_hash / refresh_hash 有 UNIQUE 约束 → 23505 映射 409（AccountService 的 DataIntegrityViolation 口径）。
 */
export type AsyncSessionRepository = AsyncRepository<SessionRepository>;

const SESSION_COLUMNS =
  "id, created_at, user_id, access_hash, refresh_hash, access_expires, refresh_expires, revoked";

export const PG_SQL_SESSIONS = {
  insert:
    "INSERT INTO sessions (id, created_at, user_id, access_hash, refresh_hash, access_expires, refresh_expires, revoked) " +
    "VALUES ($1, $2, $3, $4, $5, $6, $7, $8) " +
    "RETURNING " + SESSION_COLUMNS,
  selectById: "SELECT " + SESSION_COLUMNS + " FROM sessions WHERE id = $1",
  selectByAccessHash: "SELECT " + SESSION_COLUMNS + " FROM sessions WHERE access_hash = $1",
  selectByRefreshHash: "SELECT " + SESSION_COLUMNS + " FROM sessions WHERE refresh_hash = $1",
  revoke: "UPDATE sessions SET revoked = $2 WHERE id = $1 RETURNING " + SESSION_COLUMNS,
  consumeRefresh: "UPDATE sessions SET revoked = true WHERE id = $1 AND user_id = $2 " +
    "AND refresh_hash = $3 AND refresh_expires > $4 AND revoked = false",
  revokeAllForUser:
    "UPDATE sessions SET revoked = $2 WHERE user_id = $1 AND revoked = $3",
  entries: "SELECT " + SESSION_COLUMNS + " FROM sessions ORDER BY created_at ASC, id ASC",
} as const;

function toRow(raw: Record<string, unknown>): SessionRow {
  return {
    id: textColumn(raw.id, "sessions.id"),
    createdAt: parseInstant(raw.created_at, "sessions.created_at"),
    userId: textColumn(raw.user_id, "sessions.user_id"),
    accessHash: textColumn(raw.access_hash, "sessions.access_hash"),
    refreshHash: textColumn(raw.refresh_hash, "sessions.refresh_hash"),
    accessExpires: parseInstant(raw.access_expires, "sessions.access_expires"),
    refreshExpires: parseInstant(raw.refresh_expires, "sessions.refresh_expires"),
    revoked: booleanColumn(raw.revoked, "sessions.revoked"),
  };
}

export function createPgSessionRepository(driver: PgDriver): AsyncSessionRepository & { consumeRefresh(previous: SessionRow, at: Date): Promise<boolean> } {
  async function firstRow(sql: string, values: readonly PgParam[]): Promise<SessionRow | null> {
    const result = await driver.query(query(sql, values));
    const raw = result.rows[0];
    return raw === undefined ? null : toRow(raw);
  }

  return Object.freeze({
    async insert(session: NewSession): Promise<SessionRow> {
      const values: readonly PgParam[] = [
        session.id ?? randomUUID(),
        instantParam(session.createdAt ?? new Date()),
        session.userId,
        session.accessHash,
        session.refreshHash,
        instantParam(session.accessExpires),
        instantParam(session.refreshExpires),
        session.revoked ?? false,
      ];
      try {
        const result = await driver.query(query(PG_SQL_SESSIONS.insert, values));
        const raw = result.rows[0];
        if (raw === undefined) throw new Error("[cloud-node] sessions INSERT 未返回行");
        return toRow(raw);
      } catch (error) {
        return uniqueConflict(error);
      }
    },
    findById(id: string): Promise<SessionRow | null> {
      return firstRow(PG_SQL_SESSIONS.selectById, [id]);
    },
    findByAccessHash(hash: string): Promise<SessionRow | null> {
      return firstRow(PG_SQL_SESSIONS.selectByAccessHash, [hash]);
    },
    findByRefreshHash(hash: string): Promise<SessionRow | null> {
      return firstRow(PG_SQL_SESSIONS.selectByRefreshHash, [hash]);
    },
    async revoke(id: string): Promise<SessionRow> {
      const result = await driver.query(query(PG_SQL_SESSIONS.revoke, [id, true]));
      const raw = result.rows[0];
      if (raw === undefined || affectedRows(result) === 0) throw apiErrors.notFound();
      return toRow(raw);
    },
    async consumeRefresh(previous: SessionRow, at: Date): Promise<boolean> {
      const result = await driver.query(query(PG_SQL_SESSIONS.consumeRefresh,
        [previous.id, previous.userId, previous.refreshHash, instantParam(at)]));
      return affectedRows(result) === 1;
    },
    async revokeAllForUser(userId: string): Promise<number> {
      const result = await driver.query(query(PG_SQL_SESSIONS.revokeAllForUser, [userId, true, false]));
      return affectedRows(result);
    },
    async entries(): Promise<readonly SessionRow[]> {
      const result = await driver.query(query(PG_SQL_SESSIONS.entries));
      return result.rows.map(toRow);
    },
  });
}
