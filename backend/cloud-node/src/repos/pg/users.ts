import { randomUUID } from "node:crypto";

import { apiErrors } from "../../errors.js";
import {
  type AsyncRepository,
  type PgDriver,
  type PgParam,
  affectedRows,
  instantParam,
  parseInstant,
  query,
  textColumn,
  textColumnOrNull,
  uniqueConflict,
} from "./driver.js";
import type { NewUser, UserRepository, UserRow } from "../users.js";

/**
 * accounts 表的 PG 适配器（B8-13）。列口径 = migrations/1700000000000_baseline.sql:21-29，
 * 与内存实现 createMemoryUserRepository 同端口（异步版见 AsyncRepository）。
 *
 * SQL 全部收敛到 PG_SQL_USERS 常量：test/schema-columns.test.ts 解析的正是这张表，
 * 所以列名写错（或迁移改名）会直接让自检变红，不会出现"测试自己写一套 SQL"。
 */
export type AsyncUserRepository = AsyncRepository<UserRepository>;

export const PG_SQL_USERS = {
  selectByEmail: "SELECT id, created_at, email, password_hash, display_name, role, status FROM accounts WHERE email = $1",
  selectById: "SELECT id, created_at, email, password_hash, display_name, role, status FROM accounts WHERE id = $1",
  insert:
    "INSERT INTO accounts (id, created_at, email, password_hash, display_name, role, status) " +
    "VALUES ($1, $2, $3, $4, $5, $6, $7) " +
    "RETURNING id, created_at, email, password_hash, display_name, role, status",
  listAll:
    "SELECT id, created_at, email, password_hash, display_name, role, status FROM accounts " +
    "ORDER BY created_at DESC, id DESC",
  updateStatus:
    "UPDATE accounts SET status = $2 WHERE id = $1 " +
    "RETURNING id, created_at, email, password_hash, display_name, role, status",
} as const;

function toRow(raw: Record<string, unknown>): UserRow {
  return {
    id: textColumn(raw.id, "accounts.id"),
    createdAt: parseInstant(raw.created_at, "accounts.created_at"),
    // Keep the existing account response shape for clients without an email.
    email: textColumnOrNull(raw.email, "accounts.email") ?? "",
    passwordHash: textColumnOrNull(raw.password_hash, "accounts.password_hash"),
    displayName: textColumn(raw.display_name, "accounts.display_name"),
    role: textColumn(raw.role, "accounts.role"),
    status: textColumn(raw.status, "accounts.status"),
  };
}

const INSERT_IF_EMAIL_AVAILABLE = PG_SQL_USERS.insert.replace(" RETURNING ", " ON CONFLICT (email) DO NOTHING RETURNING ");

function userValues(user: Omit<NewUser, "email"> & { email: string | null }): readonly PgParam[] {
  return [user.id ?? randomUUID(), instantParam(user.createdAt ?? new Date()), user.email, user.passwordHash,
    user.displayName, user.role ?? "USER", user.status ?? "ACTIVE"];
}

export function createPgUserRepository(driver: PgDriver): AsyncUserRepository & {
  findByIdForUpdate(id: string): Promise<UserRow | null>;
  insertIfEmailAvailable(user: NewUser): Promise<UserRow | null>;
  insertWithoutEmail(displayName: string): Promise<UserRow>;
} {
  async function firstRow(sql: string, values: readonly PgParam[]): Promise<UserRow | null> {
    const result = await driver.query(query(sql, values));
    const raw = result.rows[0];
    return raw === undefined ? null : toRow(raw);
  }

  return Object.freeze({
    findByEmail(email: string): Promise<UserRow | null> {
      return firstRow(PG_SQL_USERS.selectByEmail, [email]);
    },
    findById(id: string): Promise<UserRow | null> {
      return firstRow(PG_SQL_USERS.selectById, [id]);
    },
    findByIdForUpdate(id: string): Promise<UserRow | null> {
      return firstRow(PG_SQL_USERS.selectById + " FOR UPDATE", [id]);
    },
    insertIfEmailAvailable(user: NewUser): Promise<UserRow | null> {
      return firstRow(INSERT_IF_EMAIL_AVAILABLE, userValues(user));
    },
    async insertWithoutEmail(displayName: string): Promise<UserRow> {
      const row = await firstRow(PG_SQL_USERS.insert, userValues({ displayName, email: null, passwordHash: null }));
      if (!row) throw apiErrors.internal();
      return row;
    },
    async insert(user: NewUser): Promise<UserRow> {
      try {
        const row = await firstRow(PG_SQL_USERS.insert, userValues(user));
        if (!row) throw new Error("[cloud-node] accounts INSERT 未返回行");
        return row;
      } catch (error) {
        return uniqueConflict(error);
      }
    },
    async listAll(): Promise<readonly UserRow[]> {
      const result = await driver.query(query(PG_SQL_USERS.listAll));
      return result.rows.map(toRow);
    },
    async updateStatus(id: string, status: string): Promise<UserRow> {
      const result = await driver.query(query(PG_SQL_USERS.updateStatus, [id, status]));
      const raw = result.rows[0];
      if (raw === undefined || affectedRows(result) === 0) throw apiErrors.notFound();
      return toRow(raw);
    },
  });
}
