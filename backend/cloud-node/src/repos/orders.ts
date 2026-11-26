import { randomUUID } from "node:crypto";

import { apiErrors } from "../errors.js";

/**
 * 订单域的仓储端口 + 进程内实现（B8-3b）。
 *
 * 列口径与 migrations/1700000000000_baseline.sql 逐列对应（products:64 / purchase_orders:74 /
 * entitlements:90 / audits:101），字段名用 Java 实体的驼峰名（Entities.java:81-130），
 * 落 PG 时由适配器映射回 snake_case，禁止在这里另起一套模型。
 *
 * 真 Postgres 适配器（B8-4）：实现同样的四个接口，SQL 直接取自 baseline 迁移；
 * 本轮**不实现**（cloud-node 没有 pg 依赖，见 package.json）。
 */

export type Provider = "wechat" | "alipay";

/** Entities.PurchaseOrder.status（Entities.java:104 默认 "PENDING"）；状态机见 OrderService.java:144-219。 */
export type OrderStatus = "PENDING" | "PAID" | "CLOSED" | "REFUNDED";

export interface ProductRow {
  readonly id: string;
  readonly createdAt: Date;
  readonly name: string;
  readonly description: string;
  /** Entities.java:89 int amountFen —— 单位分，int32，禁止用浮点/字符串表示（与 Java 逐字一致） */
  readonly amountFen: number;
  readonly durationDays: number;
  readonly enabled: boolean;
}

export interface OrderRow {
  readonly id: string;
  readonly createdAt: Date;
  readonly userId: string;
  readonly productId: string;
  readonly productName: string;
  readonly amountFen: number;
  readonly durationDays: number;
  readonly status: OrderStatus;
  readonly provider: Provider | null;
  readonly transactionId: string | null;
  readonly refundRequested: boolean;
  /** 对应 @Version（Entities.java:108）；内存实现用它在 update 时做乐观并发校验 */
  readonly version: number;
}

export interface EntitlementRow {
  readonly id: string;
  readonly createdAt: Date;
  readonly orderId: string;
  readonly userId: string;
  readonly productId: string;
  readonly startsAt: Date;
  readonly expiresAt: Date;
  readonly revoked: boolean;
}

export interface AuditRow {
  readonly id: string;
  readonly createdAt: Date;
  readonly actor: string;
  readonly action: string;
  readonly target: string;
}

export interface NewProduct {
  readonly id?: string;
  readonly createdAt?: Date;
  readonly name: string;
  readonly description: string;
  readonly amountFen: number;
  readonly durationDays: number;
  readonly enabled: boolean;
}

export type NewOrder = Omit<OrderRow, "id" | "createdAt" | "version"> & { readonly id?: string; readonly createdAt?: Date };

export type NewEntitlement = Omit<EntitlementRow, "id" | "createdAt"> & { readonly id?: string; readonly createdAt?: Date };

export interface ProductRepository {
  /** OrderService.java:55-59 —— where enabled=true order by createdAt（升序） */
  listEnabled(): readonly ProductRow[];
  findById(id: string): ProductRow | null;
  insert(product: NewProduct): ProductRow;
}

export interface OrderRepository {
  insert(order: NewOrder): OrderRow;
  findById(id: string): OrderRow | null;
  /** OrderService.java:87-96 —— where userId=? order by createdAt desc */
  listByUser(userId: string): readonly OrderRow[];
  /**
   * B8-10：管理台 GET /api/v1/admin/orders 的全量面（AdminController.java:48-54
   * "select o from PurchaseOrder o order by o.createdAt desc"）。与 AdminOrderRepository.listAll 同形，
   * 所以管理台直接复用订单域仓储实例，不再自建第二张订单表。
   */
  listAll(): readonly OrderRow[];
  /** OrderService.java:201-207 —— where provider=? and transactionId=?（唯一约束的第二道闸） */
  findByProviderTransaction(provider: Provider, transactionId: string): OrderRow | null;
  /**
   * OrderService.java 的 db.lock(o)（Store.java:64-66 PESSIMISTIC_WRITE refresh）：返回最新副本。
   * 内存实现没有悲观锁，用「重新读 + update 时校验 version」等价串行化。
   */
  lock(id: string): OrderRow;
  /** 乐观并发：expectedVersion 与库中不一致 → 409 CONFLICT（PG 适配器改用 SELECT ... FOR UPDATE / @Version） */
  update(next: OrderRow, expectedVersion: number): OrderRow;
}

export interface EntitlementRepository {
  /** @Column(unique = true) order_id（Entities.java:114）：重复授予 → 409 CONFLICT */
  insert(entitlement: NewEntitlement): EntitlementRow;
  findByOrderId(orderId: string): EntitlementRow | null;
  /** OrderService.java:121-142 —— where userId=? and revoked=false order by createdAt desc */
  listActiveByUser(userId: string): readonly EntitlementRow[];
  update(next: EntitlementRow): EntitlementRow;
}

/** Store.audit（Store.java:52-58）：只追加，不删改。 */
export interface AuditSink {
  append(actor: string, action: string, target: string): AuditRow;
  entries(): readonly AuditRow[];
}

export interface OrderStores {
  readonly products: ProductRepository;
  readonly orders: OrderRepository;
  readonly entitlements: EntitlementRepository;
  readonly audits: AuditSink;
}

export interface MemoryStoreOptions {
  /** 注入固定时钟，便于断言 expiresAt（默认 new Date()） */
  readonly now?: () => Date;
}

export function createMemoryOrderStores(options: MemoryStoreOptions = {}): OrderStores {
  const now = options.now ?? ((): Date => new Date());
  return Object.freeze({
    products: createMemoryProducts(now),
    orders: createMemoryOrders(now),
    entitlements: createMemoryEntitlements(now),
    audits: createMemoryAudits(now),
  });
}

function createMemoryProducts(now: () => Date): ProductRepository {
  const rows = new Map<string, ProductRow>();
  return {
    listEnabled(): readonly ProductRow[] {
      return [...rows.values()].filter((row) => row.enabled).sort(byCreatedAtAsc);
    },
    findById(id: string): ProductRow | null {
      return rows.get(id) ?? null;
    },
    insert(product: NewProduct): ProductRow {
      const row: ProductRow = {
        id: product.id ?? randomUUID(),
        createdAt: product.createdAt ?? now(),
        name: product.name,
        description: product.description,
        amountFen: product.amountFen,
        durationDays: product.durationDays,
        enabled: product.enabled,
      };
      rows.set(row.id, row);
      return row;
    },
  };
}

function createMemoryOrders(now: () => Date): OrderRepository {
  const rows = new Map<string, OrderRow>();

  function assertUniquePair(candidate: OrderRow): void {
    if (candidate.provider === null || candidate.transactionId === null) return;
    for (const row of rows.values()) {
      if (row.id === candidate.id) continue;
      if (row.provider === candidate.provider && row.transactionId === candidate.transactionId) {
        // ErrorAdvice.java:44-47 DataIntegrityViolationException → 409 CONFLICT
        throw apiErrors.conflict();
      }
    }
  }

  return {
    insert(order: NewOrder): OrderRow {
      const row: OrderRow = {
        id: order.id ?? randomUUID(),
        createdAt: order.createdAt ?? now(),
        userId: order.userId,
        productId: order.productId,
        productName: order.productName,
        amountFen: order.amountFen,
        durationDays: order.durationDays,
        status: order.status,
        provider: order.provider,
        transactionId: order.transactionId,
        refundRequested: order.refundRequested,
        version: 0,
      };
      assertUniquePair(row);
      rows.set(row.id, row);
      return row;
    },
    findById(id: string): OrderRow | null {
      return rows.get(id) ?? null;
    },
    listByUser(userId: string): readonly OrderRow[] {
      return [...rows.values()].filter((row) => row.userId === userId).sort(byCreatedAtDesc);
    },
    listAll(): readonly OrderRow[] {
      return [...rows.values()].sort(byCreatedAtDesc);
    },
    findByProviderTransaction(provider: Provider, transactionId: string): OrderRow | null {
      for (const row of rows.values()) {
        if (row.provider === provider && row.transactionId === transactionId) return row;
      }
      return null;
    },
    lock(id: string): OrderRow {
      const row = rows.get(id);
      if (row === undefined) throw apiErrors.notFound();
      return { ...row };
    },
    update(next: OrderRow, expectedVersion: number): OrderRow {
      const current = rows.get(next.id);
      if (current === undefined) throw apiErrors.notFound();
      if (current.version !== expectedVersion) throw apiErrors.conflict();
      const saved: OrderRow = { ...next, version: expectedVersion + 1 };
      assertUniquePair(saved);
      rows.set(saved.id, saved);
      return saved;
    },
  };
}

function createMemoryEntitlements(now: () => Date): EntitlementRepository {
  const rows = new Map<string, EntitlementRow>();
  return {
    insert(entitlement: NewEntitlement): EntitlementRow {
      for (const row of rows.values()) {
        if (row.orderId === entitlement.orderId) throw apiErrors.conflict();
      }
      const row: EntitlementRow = {
        id: entitlement.id ?? randomUUID(),
        createdAt: entitlement.createdAt ?? now(),
        orderId: entitlement.orderId,
        userId: entitlement.userId,
        productId: entitlement.productId,
        startsAt: entitlement.startsAt,
        expiresAt: entitlement.expiresAt,
        revoked: entitlement.revoked,
      };
      rows.set(row.id, row);
      return row;
    },
    findByOrderId(orderId: string): EntitlementRow | null {
      for (const row of rows.values()) if (row.orderId === orderId) return row;
      return null;
    },
    listActiveByUser(userId: string): readonly EntitlementRow[] {
      return [...rows.values()].filter((row) => row.userId === userId && !row.revoked).sort(byCreatedAtDesc);
    },
    update(next: EntitlementRow): EntitlementRow {
      rows.set(next.id, next);
      return next;
    },
  };
}

function createMemoryAudits(now: () => Date): AuditSink {
  const rows: AuditRow[] = [];
  return {
    append(actor: string, action: string, target: string): AuditRow {
      const row: AuditRow = { id: randomUUID(), createdAt: now(), actor, action, target };
      rows.push(row);
      return row;
    },
    entries(): readonly AuditRow[] {
      return rows;
    },
  };
}

/** 升序；同一时刻用 id 兜底（JPQL 只写 order by createdAt，同刻顺序未定义，这里固定成可复现的顺序）。 */
function byCreatedAtAsc(left: { readonly createdAt: Date; readonly id: string }, right: { readonly createdAt: Date; readonly id: string }): number {
  const delta = left.createdAt.getTime() - right.createdAt.getTime();
  return delta !== 0 ? delta : left.id.localeCompare(right.id);
}

function byCreatedAtDesc(left: { readonly createdAt: Date; readonly id: string }, right: { readonly createdAt: Date; readonly id: string }): number {
  return -byCreatedAtAsc(left, right);
}
