import { randomUUID } from "node:crypto";

import { apiErrors } from "../errors.js";

/**
 * 会话仓储端口 + 进程内实现（B8-3a）。
 *
 * 列口径与 migrations/1700000000000_baseline.sql:31-40（sessions）逐列对应，
 * 字段名沿用 Java 实体的驼峰名（Entities.java:26-40）。accessHash / refreshHash 列有 UNIQUE 约束。
 *
 * 与 Spring 的差异（设计文档 §5.3）：access_hash / refresh_hash 存的是 **JWT 的 SHA-256**
 * （64 位 hex，列宽足够），而不是 opaque 令牌的 SHA-256；切换期两种形态共存（§5.7 双读）。
 */

export interface SessionRow {
  readonly id: string;
  readonly createdAt: Date;
  readonly userId: string;
  /** sha256hex(accessToken)；AccountService.java:125 按它查会话 */
  readonly accessHash: string;
  /** sha256hex(refreshToken)；AccountService.java:113 按它查会话 */
  readonly refreshHash: string;
  readonly accessExpires: Date;
  readonly refreshExpires: Date;
  readonly revoked: boolean;
}

export interface NewSession {
  readonly id?: string;
  readonly createdAt?: Date;
  readonly userId: string;
  readonly accessHash: string;
  readonly refreshHash: string;
  readonly accessExpires: Date;
  readonly refreshExpires: Date;
  readonly revoked?: boolean;
}

export interface SessionRepository {
  insert(session: NewSession): SessionRow;
  findById(id: string): SessionRow | null;
  findByAccessHash(hash: string): SessionRow | null;
  findByRefreshHash(hash: string): SessionRow | null;
  /** AccountService.java:119/137 —— s.revoked = true（logout 与 refresh 轮换都用它）。 */
  revoke(id: string): SessionRow;
  /**
   * B8-10：管理台停用账号时连带吊销该用户全部会话（AdminController.java:42-43
   * "update Session s set s.revoked = true where s.userId = ?1"）。返回被吊销条数（Spring 不返回，
   * 这里只为可观测性；语义相同）。
   */
  revokeAllForUser(userId: string): number;
  /** B8-10：只读快照（测试/可观测性用；契约不暴露会话）。 */
  entries(): readonly SessionRow[];
}

export interface MemorySessionRepositoryOptions {
  readonly now?: () => Date;
}

export interface MemorySessionRepository extends SessionRepository {
  rotateRefresh(previous: SessionRow, next: NewSession, at: Date): SessionRow | null;
}

export function createMemorySessionRepository(options: MemorySessionRepositoryOptions = {}): MemorySessionRepository {
  const now = options.now ?? ((): Date => new Date());
  const rows = new Map<string, SessionRow>();

  function insert(session: NewSession): SessionRow {
    const row: SessionRow = {
      id: session.id ?? randomUUID(),
      createdAt: session.createdAt ?? now(),
      userId: session.userId,
      accessHash: session.accessHash,
      refreshHash: session.refreshHash,
      accessExpires: session.accessExpires,
      refreshExpires: session.refreshExpires,
      revoked: session.revoked ?? false,
    };
    if (rows.has(row.id)) throw apiErrors.conflict();
    for (const row of rows.values()) {
      // baseline SQL 对两列都是 UNIQUE；冲突等价 Spring 的 DataIntegrityViolationException → 409
      if (row.accessHash === session.accessHash || row.refreshHash === session.refreshHash) throw apiErrors.conflict();
    }
    rows.set(row.id, row);
    return row;
  }

  return Object.freeze({
    insert,
    findById(id: string): SessionRow | null {
      return rows.get(id) ?? null;
    },
    findByAccessHash(hash: string): SessionRow | null {
      for (const row of rows.values()) {
        if (row.accessHash === hash) return row;
      }
      return null;
    },
    findByRefreshHash(hash: string): SessionRow | null {
      for (const row of rows.values()) {
        if (row.refreshHash === hash) return row;
      }
      return null;
    },
    revoke(id: string): SessionRow {
      const current = rows.get(id);
      if (current === undefined) throw apiErrors.notFound();
      const revoked: SessionRow = { ...current, revoked: true };
      rows.set(id, revoked);
      return revoked;
    },
    rotateRefresh(previous: SessionRow, next: NewSession, at: Date): SessionRow | null {
      const current = rows.get(previous.id);
      if (!current || current.userId !== next.userId || current.refreshHash !== previous.refreshHash
        || current.revoked || current.refreshExpires.getTime() <= at.getTime()) return null;
      // Both writes are synchronous, and uniqueness is checked before revocation.
      const replacement = insert(next);
      rows.set(current.id, { ...current, revoked: true });
      return replacement;
    },
    revokeAllForUser(userId: string): number {
      let revoked = 0;
      for (const row of rows.values()) {
        if (row.userId !== userId || row.revoked) continue;
        rows.set(row.id, { ...row, revoked: true });
        revoked += 1;
      }
      return revoked;
    },
    entries(): readonly SessionRow[] {
      return [...rows.values()];
    },
  });
}
