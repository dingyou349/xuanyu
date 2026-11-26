import { randomUUID } from "node:crypto";

import { apiErrors } from "../../errors.js";
import {
  type AsyncRepository,
  type PgDriver,
  type PgParam,
  affectedRows,
  booleanColumn,
  instantParam,
  numberColumn,
  parseInstant,
  query,
  textColumn,
  textColumnOrNull,
  uniqueConflict,
} from "./driver.js";
import type {
  AuditRow,
  AuditSink,
  EntitlementRepository,
  EntitlementRow,
  NewEntitlement,
  NewOrder,
  NewProduct,
  OrderRepository,
  OrderRow,
  OrderStatus,
  ProductRepository,
  ProductRow,
  Provider,
} from "../orders.js";

/**
 * 订单域四张表的 PG 适配器（B8-13）。
 * 列口径 = migrations/1700000000000_baseline.sql:64-107（products / purchase_orders / entitlements / audits）。
 *
 * 与内存实现的**刻意差异**（都在端口注释里登记过）：
 *   · lock() 在真实 PG 里应包在事务里 `SELECT ... FOR UPDATE`；本适配器只做一次普通读，
 *     并发正确性由 update 的 `WHERE version = $2` 条件更新兜底（等价 @Version），
 *     调用方拿到的行若在两读之间被改，update 会 409；
 *   · update() 的 version 自增由 SQL 完成（`version = version + 1`），不依赖调用方传值；
 *   · 唯一约束（purchase_orders_provider_transaction / entitlements.order_id）冲突 → 409。
 */
export interface AsyncOrderStores {
  readonly products: AsyncRepository<ProductRepository>;
  readonly orders: AsyncRepository<OrderRepository>;
  readonly entitlements: AsyncRepository<EntitlementRepository>;
  readonly audits: AsyncRepository<AuditSink>;
}

const PRODUCT_COLUMNS = "id, created_at, name, description, amount_fen, duration_days, enabled";
const ORDER_COLUMNS =
  "id, created_at, user_id, product_id, product_name, amount_fen, duration_days, status, provider, transaction_id, refund_requested, version";
const ENTITLEMENT_COLUMNS = "id, created_at, order_id, user_id, product_id, starts_at, expires_at, revoked";
const AUDIT_COLUMNS = "id, created_at, actor, action, target";

export const PG_SQL_ORDERS = {
  productsSelectEnabled:
    "SELECT " + PRODUCT_COLUMNS + " FROM products WHERE enabled = $1 ORDER BY created_at ASC, id ASC",
  productsSelectById: "SELECT " + PRODUCT_COLUMNS + " FROM products WHERE id = $1",
  productsInsert:
    "INSERT INTO products (id, created_at, name, description, amount_fen, duration_days, enabled) " +
    "VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING " + PRODUCT_COLUMNS,

  ordersInsert:
    "INSERT INTO purchase_orders (id, created_at, user_id, product_id, product_name, amount_fen, duration_days, status, provider, transaction_id, refund_requested, version) " +
    "VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING " + ORDER_COLUMNS,
  ordersSelectById: "SELECT " + ORDER_COLUMNS + " FROM purchase_orders WHERE id = $1",
  ordersListByUser:
    "SELECT " + ORDER_COLUMNS + " FROM purchase_orders WHERE user_id = $1 ORDER BY created_at DESC, id DESC",
  ordersListAll: "SELECT " + ORDER_COLUMNS + " FROM purchase_orders ORDER BY created_at DESC, id DESC",
  ordersSelectByProviderTransaction:
    "SELECT " + ORDER_COLUMNS + " FROM purchase_orders WHERE provider = $1 AND transaction_id = $2",
  ordersUpdate:
    "UPDATE purchase_orders SET created_at = $3, user_id = $4, product_id = $5, product_name = $6, " +
    "amount_fen = $7, duration_days = $8, status = $9, provider = $10, transaction_id = $11, " +
    "refund_requested = $12, version = version + 1 WHERE id = $1 AND version = $2 RETURNING " + ORDER_COLUMNS,
  ordersSelectVersion: "SELECT version FROM purchase_orders WHERE id = $1",

  entitlementsInsert:
    "INSERT INTO entitlements (id, created_at, order_id, user_id, product_id, starts_at, expires_at, revoked) " +
    "VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING " + ENTITLEMENT_COLUMNS,
  entitlementsSelectByOrderId: "SELECT " + ENTITLEMENT_COLUMNS + " FROM entitlements WHERE order_id = $1",
  entitlementsListActiveByUser:
    "SELECT " + ENTITLEMENT_COLUMNS + " FROM entitlements WHERE user_id = $1 AND revoked = $2 ORDER BY created_at DESC, id DESC",
  entitlementsUpdate:
    "UPDATE entitlements SET created_at = $2, order_id = $3, user_id = $4, product_id = $5, starts_at = $6, " +
    "expires_at = $7, revoked = $8 WHERE id = $1 RETURNING " + ENTITLEMENT_COLUMNS,

  auditsInsert:
    "INSERT INTO audits (id, created_at, actor, action, target) VALUES ($1, $2, $3, $4, $5) RETURNING " + AUDIT_COLUMNS,
  auditsList: "SELECT " + AUDIT_COLUMNS + " FROM audits ORDER BY created_at ASC, id ASC",
} as const;

function toProduct(raw: Record<string, unknown>): ProductRow {
  return {
    id: textColumn(raw.id, "products.id"),
    createdAt: parseInstant(raw.created_at, "products.created_at"),
    name: textColumn(raw.name, "products.name"),
    description: textColumn(raw.description, "products.description"),
    amountFen: numberColumn(raw.amount_fen, "products.amount_fen"),
    durationDays: numberColumn(raw.duration_days, "products.duration_days"),
    enabled: booleanColumn(raw.enabled, "products.enabled"),
  };
}

function toOrder(raw: Record<string, unknown>): OrderRow {
  return {
    id: textColumn(raw.id, "purchase_orders.id"),
    createdAt: parseInstant(raw.created_at, "purchase_orders.created_at"),
    userId: textColumn(raw.user_id, "purchase_orders.user_id"),
    productId: textColumn(raw.product_id, "purchase_orders.product_id"),
    productName: textColumn(raw.product_name, "purchase_orders.product_name"),
    amountFen: numberColumn(raw.amount_fen, "purchase_orders.amount_fen"),
    durationDays: numberColumn(raw.duration_days, "purchase_orders.duration_days"),
    status: textColumn(raw.status, "purchase_orders.status") as OrderStatus,
    provider: textColumnOrNull(raw.provider, "purchase_orders.provider") as Provider | null,
    transactionId: textColumnOrNull(raw.transaction_id, "purchase_orders.transaction_id"),
    refundRequested: booleanColumn(raw.refund_requested, "purchase_orders.refund_requested"),
    version: numberColumn(raw.version, "purchase_orders.version"),
  };
}

function toEntitlement(raw: Record<string, unknown>): EntitlementRow {
  return {
    id: textColumn(raw.id, "entitlements.id"),
    createdAt: parseInstant(raw.created_at, "entitlements.created_at"),
    orderId: textColumn(raw.order_id, "entitlements.order_id"),
    userId: textColumn(raw.user_id, "entitlements.user_id"),
    productId: textColumn(raw.product_id, "entitlements.product_id"),
    startsAt: parseInstant(raw.starts_at, "entitlements.starts_at"),
    expiresAt: parseInstant(raw.expires_at, "entitlements.expires_at"),
    revoked: booleanColumn(raw.revoked, "entitlements.revoked"),
  };
}

function toAudit(raw: Record<string, unknown>): AuditRow {
  return {
    id: textColumn(raw.id, "audits.id"),
    createdAt: parseInstant(raw.created_at, "audits.created_at"),
    actor: textColumn(raw.actor, "audits.actor"),
    action: textColumn(raw.action, "audits.action"),
    target: textColumn(raw.target, "audits.target"),
  };
}

export function createPgOrderStores(driver: PgDriver): AsyncOrderStores {
  async function one<T>(sql: string, values: readonly PgParam[], map: (raw: Record<string, unknown>) => T): Promise<T | null> {
    const result = await driver.query(query(sql, values));
    const raw = result.rows[0];
    return raw === undefined ? null : map(raw);
  }

  const products: AsyncRepository<ProductRepository> = Object.freeze({
    async listEnabled(): Promise<readonly ProductRow[]> {
      const result = await driver.query(query(PG_SQL_ORDERS.productsSelectEnabled, [true]));
      return result.rows.map(toProduct);
    },
    findById(id: string): Promise<ProductRow | null> {
      return one(PG_SQL_ORDERS.productsSelectById, [id], toProduct);
    },
    async insert(product: NewProduct): Promise<ProductRow> {
      const raw = await one(
        PG_SQL_ORDERS.productsInsert,
        [
          product.id ?? randomUUID(),
          instantParam(product.createdAt ?? new Date()),
          product.name,
          product.description,
          product.amountFen,
          product.durationDays,
          product.enabled,
        ],
        toProduct,
      );
      if (raw === null) throw new Error("[cloud-node] products INSERT 未返回行");
      return raw;
    },
  });

  const orders: AsyncRepository<OrderRepository> = Object.freeze({
    async insert(order: NewOrder): Promise<OrderRow> {
      try {
        const raw = await one(
          PG_SQL_ORDERS.ordersInsert,
          [
            order.id ?? randomUUID(),
            instantParam(order.createdAt ?? new Date()),
            order.userId,
            order.productId,
            order.productName,
            order.amountFen,
            order.durationDays,
            order.status,
            order.provider,
            order.transactionId,
            order.refundRequested,
            0,
          ],
          toOrder,
        );
        if (raw === null) throw new Error("[cloud-node] purchase_orders INSERT 未返回行");
        return raw;
      } catch (error) {
        return uniqueConflict(error);
      }
    },
    findById(id: string): Promise<OrderRow | null> {
      return one(PG_SQL_ORDERS.ordersSelectById, [id], toOrder);
    },
    async listByUser(userId: string): Promise<readonly OrderRow[]> {
      const result = await driver.query(query(PG_SQL_ORDERS.ordersListByUser, [userId]));
      return result.rows.map(toOrder);
    },
    async listAll(): Promise<readonly OrderRow[]> {
      const result = await driver.query(query(PG_SQL_ORDERS.ordersListAll));
      return result.rows.map(toOrder);
    },
    findByProviderTransaction(provider: Provider, transactionId: string): Promise<OrderRow | null> {
      return one(PG_SQL_ORDERS.ordersSelectByProviderTransaction, [provider, transactionId], toOrder);
    },
    async lock(id: string): Promise<OrderRow> {
      const row = await one(PG_SQL_ORDERS.ordersSelectById, [id], toOrder);
      if (row === null) throw apiErrors.notFound();
      return row;
    },
    async update(next: OrderRow, expectedVersion: number): Promise<OrderRow> {
      try {
        const result = await driver.query(
          query(PG_SQL_ORDERS.ordersUpdate, [
            next.id,
            expectedVersion,
            instantParam(next.createdAt),
            next.userId,
            next.productId,
            next.productName,
            next.amountFen,
            next.durationDays,
            next.status,
            next.provider,
            next.transactionId,
            next.refundRequested,
          ]),
        );
        const raw = result.rows[0];
        if (raw !== undefined && affectedRows(result) > 0) return toOrder(raw);
      } catch (error) {
        uniqueConflict(error);
      }
      // 0 行：区分"不存在"与"版本冲突"（内存实现同样区分：404 vs 409）
      const current = await one(PG_SQL_ORDERS.ordersSelectVersion, [next.id], (row) => ({
        version: numberColumn(row.version, "purchase_orders.version"),
      }));
      if (current === null) throw apiErrors.notFound();
      throw apiErrors.conflict();
    },
  });

  const entitlements: AsyncRepository<EntitlementRepository> = Object.freeze({
    async insert(entitlement: NewEntitlement): Promise<EntitlementRow> {
      try {
        const raw = await one(
          PG_SQL_ORDERS.entitlementsInsert,
          [
            entitlement.id ?? randomUUID(),
            instantParam(entitlement.createdAt ?? new Date()),
            entitlement.orderId,
            entitlement.userId,
            entitlement.productId,
            instantParam(entitlement.startsAt),
            instantParam(entitlement.expiresAt),
            entitlement.revoked,
          ],
          toEntitlement,
        );
        if (raw === null) throw new Error("[cloud-node] entitlements INSERT 未返回行");
        return raw;
      } catch (error) {
        return uniqueConflict(error);
      }
    },
    findByOrderId(orderId: string): Promise<EntitlementRow | null> {
      return one(PG_SQL_ORDERS.entitlementsSelectByOrderId, [orderId], toEntitlement);
    },
    async listActiveByUser(userId: string): Promise<readonly EntitlementRow[]> {
      const result = await driver.query(query(PG_SQL_ORDERS.entitlementsListActiveByUser, [userId, false]));
      return result.rows.map(toEntitlement);
    },
    async update(next: EntitlementRow): Promise<EntitlementRow> {
      const raw = await one(
        PG_SQL_ORDERS.entitlementsUpdate,
        [
          next.id,
          instantParam(next.createdAt),
          next.orderId,
          next.userId,
          next.productId,
          instantParam(next.startsAt),
          instantParam(next.expiresAt),
          next.revoked,
        ],
        toEntitlement,
      );
      if (raw === null) throw apiErrors.notFound();
      return raw;
    },
  });

  const audits: AsyncRepository<AuditSink> = Object.freeze({
    async append(actor: string, action: string, target: string): Promise<AuditRow> {
      const raw = await one(
        PG_SQL_ORDERS.auditsInsert,
        [randomUUID(), instantParam(new Date()), actor, action, target],
        toAudit,
      );
      if (raw === null) throw new Error("[cloud-node] audits INSERT 未返回行");
      return raw;
    },
    async entries(): Promise<readonly AuditRow[]> {
      const result = await driver.query(query(PG_SQL_ORDERS.auditsList));
      return result.rows.map(toAudit);
    },
  });

  return Object.freeze({ products, orders, entitlements, audits });
}
