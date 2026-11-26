import { randomUUID } from "node:crypto";

import { apiErrors } from "../errors.js";

/**
 * 账号仓储端口 + 进程内实现（B8-3a）。
 *
 * 列口径与 migrations/1700000000000_baseline.sql:21-30（accounts）逐列对应，
 * 字段名沿用 Java 实体的驼峰名（backend/src/main/java/com/horosa/mobile/Entities.java:14-24）；
 * 落 PostgreSQL 时由适配器映射回 snake_case（B8-4），禁止在这里另起一套模型。
 * 真 PostgreSQL 适配器本轮不实现（cloud-node 没有 pg 依赖，见 package.json）。
 */

/** Entities.Account 的列（Entities.java:14-24）。 */
export interface UserRow {
  readonly id: string;
  readonly createdAt: Date;
  readonly email: string;
  /** BCrypt 哈希：Java 产出 $2a$12$...，Node 产出 $2b$12$...，双向可校验（见 docs/architecture 实测） */
  readonly passwordHash: string | null;
  readonly displayName: string;
  /** Entities.java:22 默认 "USER"；AccountService.java:142 只把 "ADMIN" 视为管理员 */
  readonly role: string;
  /** Entities.java:23 默认 "ACTIVE"；AccountService.java:102/117/128 非 "ACTIVE" 一律拒绝 */
  readonly status: string;
}

export interface NewUser {
  readonly id?: string;
  readonly createdAt?: Date;
  readonly email: string;
  readonly passwordHash: string | null;
  readonly displayName: string;
  /** 缺省 "USER"（Entities.java:22） */
  readonly role?: string;
  /** 缺省 "ACTIVE"（Entities.java:23） */
  readonly status?: string;
}

export interface UserRepository {
  /** 邮箱查账号（AccountService.java:77/98，where email=?1 的派生查询）；无则 null。 */
  findByEmail(email: string): UserRow | null;
  /** 主键查账号（AccountService.java:116/127/133 db.get(Account, id)）；无则 null。 */
  findById(id: string): UserRow | null;
  /**
   * 插入账号。email 唯一（baseline SQL 的 UNIQUE 约束），
   * 重复插入抛 409 CONFLICT（ErrorAdvice.java:44-47 的 DataIntegrityViolationException 口径）。
   */
  insert(user: NewUser): UserRow;
  /**
   * B8-10：管理台 GET /api/v1/admin/users 的全量面（AdminController.java:22-28
   * "select ... order by createdAt desc"）。与 AdminUserRepository.listAll 同形，
   * 所以管理台可以直接复用本仓储实例，不需要第二张表。
   */
  listAll(): readonly UserRow[];
  /**
   * B8-10：管理台 PATCH /api/v1/admin/users/{id} 落 status（AdminController.java:41）。
   * 缺失抛 404 NOT_FOUND（Store.java:35-39 em.find 为 null → ApiError.missing）。
   * 乐观并发由 PG 适配器负责（内存实现单线程，无并发写）。
   */
  updateStatus(id: string, status: string): UserRow;
}

export interface MemoryUserRepositoryOptions {
  /** 注入固定时钟，便于断言 createdAt（默认 new Date()） */
  readonly now?: () => Date;
}

export function createMemoryUserRepository(options: MemoryUserRepositoryOptions = {}): UserRepository {
  const now = options.now ?? ((): Date => new Date());
  const rowsById = new Map<string, UserRow>();
  const idsByEmail = new Map<string, string>();

  return Object.freeze({
    findByEmail(email: string): UserRow | null {
      const id = idsByEmail.get(email);
      return id === undefined ? null : (rowsById.get(id) ?? null);
    },
    findById(id: string): UserRow | null {
      return rowsById.get(id) ?? null;
    },
    listAll(): readonly UserRow[] {
      return [...rowsById.values()].sort(byCreatedAtDesc);
    },
    updateStatus(id: string, status: string): UserRow {
      const current = rowsById.get(id);
      // Store.java:35-39 —— em.find 为 null → ApiError.missing()（404「记录不存在」）
      if (current === undefined) throw apiErrors.notFound();
      const next: UserRow = { ...current, status };
      rowsById.set(id, next);
      return next;
    },
    insert(user: NewUser): UserRow {
      if (idsByEmail.has(user.email)) throw apiErrors.conflict();
      const row: UserRow = {
        id: user.id ?? randomUUID(),
        createdAt: user.createdAt ?? now(),
        email: user.email,
        passwordHash: user.passwordHash,
        displayName: user.displayName,
        role: user.role ?? "USER",
        status: user.status ?? "ACTIVE",
      };
      rowsById.set(row.id, row);
      idsByEmail.set(row.email, row.id);
      return row;
    },
  });
}

/** 降序；同刻用 id 兜底（JPQL "order by createdAt desc" 未定义同刻顺序，这里固定成可复现顺序）。 */
function byCreatedAtDesc(
  left: { readonly createdAt: Date; readonly id: string },
  right: { readonly createdAt: Date; readonly id: string },
): number {
  const delta = right.createdAt.getTime() - left.createdAt.getTime();
  return delta !== 0 ? delta : right.id.localeCompare(left.id);
}
