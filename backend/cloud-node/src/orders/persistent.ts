import { randomUUID } from "node:crypto";
import { attachOrderBenefit, commerceEnabled, commerceInstalled, createAiCommerce, currentProductRule, snapshotOrder, type AiCommerce } from "../ai/commerce.js";
import type { FastifyRequest } from "fastify";

import { requireAdmin, unauthorized, type Principal, type PrincipalResolver } from "../auth/principal.js";
import { ApiError, apiErrors } from "../errors.js";
import { respondJson } from "../lib/rawJson.js";
import { loadPaymentsSettings } from "../payments/config.js";
import type { Confirmation, PaymentSink } from "../payments/types.js";
import type { OrderRow, Provider } from "../repos/orders.js";
import { instantParam, query, textColumn, uniqueConflict, type AsyncRepository, type PgDriver, type PgTransactionalDriver } from "../repos/pg/driver.js";
import { createPgOrderStores, type AsyncOrderStores } from "../repos/pg/orders.js";
import type { RouteHandler } from "../routes/contract.js";
import { createConfiguredProviderPort, isProvider, scenesFor, type PayScene, type PaymentProviderPort } from "./providers.js";
import { bodyObject, onlyFields, productView, textField, view, type OrderService } from "./service.js";

export type PersistentOrderService = AsyncRepository<OrderService>;

export interface PersistentOrderRuntimeOptions {
  readonly driver: PgTransactionalDriver;
  readonly resolvePrincipal: PrincipalResolver;
  readonly providers?: PaymentProviderPort;
  readonly now?: () => Date;
  /** Server-owned HMAC key; never supplied by a request. */
  readonly commerceSecret?: string;
}

export interface PersistentOrderRuntime {
  readonly kind: "persistent";
  readonly commerce: AiCommerce;
  readonly resolvePrincipal: PrincipalResolver;
  readonly handlers: Readonly<Record<string, RouteHandler>>;
  readonly service: PersistentOrderService;
  readonly stores: AsyncOrderStores;
  readonly sink: PaymentSink;
  /** Prepare a refund within a caller-owned transaction; the caller must commit before provider I/O. */
  readonly prepareRefundIntent: (transaction: PgDriver, principal: Principal, id: string, ownerId: string, expectedVersion?: number) => Promise<OrderRow>;
}

/** The payment sink, public handlers, and admin stores all share the existing PG tables. */
export function createPersistentOrderRuntime(options: PersistentOrderRuntimeOptions): PersistentOrderRuntime {
  const { driver, resolvePrincipal } = options;
  const stores = createPgOrderStores(driver);
  const providers = options.providers ?? createConfiguredProviderPort(loadPaymentsSettings());
  const now = options.now ?? (() => new Date());

  async function own(repository: AsyncOrderStores, principal: Principal, id: string): Promise<OrderRow> {
    const order = await repository.orders.findById(id);
    if (order === null || order.userId !== principal.userId) throw apiErrors.notFound();
    return order;
  }

  // All rights mutations take this same lock before any order lock. Console membership
  // commands use it too, so purchases and manual grants observe one serial history.
  async function lockAccount(transaction: PgDriver, userId: string): Promise<void> {
    const result = await transaction.query(query("SELECT id FROM accounts WHERE id = $1 FOR UPDATE", [userId]));
    if (result.rows.length === 0) throw apiErrors.paymentVerificationFailed();
  }

  async function lockOrder(transaction: PgDriver, repository: AsyncOrderStores, id: string): Promise<OrderRow> {
    const result = await transaction.query(query("SELECT id FROM purchase_orders WHERE id = $1 FOR UPDATE", [id]));
    if (result.rows.length === 0) throw apiErrors.notFound();
    const order = await repository.orders.findById(id);
    if (order === null) throw apiErrors.notFound();
    return order;
  }

  async function incrementMembershipRevision(transaction: PgDriver, userId: string): Promise<void> {
    await transaction.query(query("UPDATE accounts SET membership_revision = membership_revision + 1 WHERE id = $1", [userId]));
  }

  function assertChannelMatches(confirmation: Confirmation, order: OrderRow): void {
    if (order.provider === null || order.provider !== confirmation.provider ||
      providers.setting(confirmation.provider, "app-id") !== confirmation.appId ||
      providers.setting(confirmation.provider, "merchant-id") !== confirmation.merchantId ||
      order.amountFen !== confirmation.amountFen || confirmation.currency !== "CNY") {
      throw apiErrors.paymentVerificationFailed();
    }
  }

  async function applyConfirmation(
    transaction: PgDriver,
    repository: AsyncOrderStores,
    order: OrderRow,
    confirmation: Confirmation,
  ) {
    assertChannelMatches(confirmation, order);
    const success = confirmation.refund
      ? confirmation.state === "SUCCESS"
      : confirmation.provider === "wechat"
        ? confirmation.state === "SUCCESS"
        : confirmation.state === "TRADE_SUCCESS" || confirmation.state === "TRADE_FINISHED";

    if (!success) {
      if (confirmation.refund) {
        if (["PROCESSING", "ABNORMAL", "CLOSED"].includes(confirmation.state)) return view(order);
      } else {
        if (order.status === "PENDING" && ["CLOSED", "TRADE_CLOSED", "REVOKED"].includes(confirmation.state)) {
          const closed = await repository.orders.update({ ...order, status: "CLOSED" }, order.version);
          await repository.audits.append("provider:" + confirmation.provider, "ORDER_CLOSED", order.id);
          return view(closed);
        }
        if (["NOTPAY", "USERPAYING", "WAIT_BUYER_PAY", "CLOSED", "TRADE_CLOSED", "REVOKED", "PAYERROR"].includes(confirmation.state)) {
          return view(order);
        }
      }
      throw apiErrors.paymentVerificationFailed();
    }

    const transactionId = typeof confirmation.transactionId === "string" ? confirmation.transactionId : null;
    if (transactionId === null || transactionId.trim() === "" || [...transactionId].length > 100 ||
      (order.transactionId !== null && order.transactionId !== transactionId)) {
      throw apiErrors.paymentVerificationFailed();
    }

    if (confirmation.refund) {
      if (order.status === "REFUNDED") return view(order);
      if (!order.refundRequested || order.status !== "PAID") throw apiErrors.paymentVerificationFailed();
      const refunded = await repository.orders.update({ ...order, status: "REFUNDED" }, order.version);
      const entitlement = await repository.entitlements.findByOrderId(order.id);
      if (entitlement !== null && !entitlement.revoked) {
        // The admin version is also advanced so a previously previewed manual edit
        // cannot overwrite this refund using a stale entitlement version.
        await transaction.query(query("UPDATE entitlements SET revoked = true, admin_version = admin_version + 1 WHERE id = $1 AND revoked = false", [entitlement.id]));
        await incrementMembershipRevision(transaction, order.userId);
      }
      await repository.audits.append("provider:" + confirmation.provider, "REFUND_CONFIRMED", order.id);
      return view(refunded);
    }

    if (order.status === "PAID" || order.status === "REFUNDED") return view(order);
    if (order.status !== "PENDING") throw apiErrors.paymentVerificationFailed();
    const reused = await repository.orders.findByProviderTransaction(confirmation.provider, transactionId);
    if (reused !== null && reused.id !== order.id) throw apiErrors.paymentVerificationFailed();

    // MAX(expires_at) alone silently ignores NULL or reversed historical periods.
    // The account lock already held here also serializes this check with grants.
    const invalidHistory = await transaction.query(query(
      "SELECT 1 FROM entitlements WHERE user_id = $1 AND product_id = $2 AND revoked = false " +
      "AND (starts_at IS NULL OR expires_at IS NULL OR expires_at <= starts_at) " +
      "UNION ALL SELECT 1 FROM admin_membership_grants WHERE user_id = $1 AND product_id = $2 AND revoked = false " +
      "AND (starts_at IS NULL OR expires_at IS NULL OR expires_at <= starts_at) LIMIT 1",
      [order.userId, order.productId],
    ));
    if (invalidHistory.rows.length > 0) throw apiErrors.membershipDataIncomplete();

    const paid = await repository.orders.update({ ...order, status: "PAID", transactionId }, order.version);
    // Calculate and insert in PostgreSQL: historical timestamps can contain six
    // fractional digits, which a JavaScript Date would truncate and make overlap.
    // A duration is explicitly hours, not calendar days affected by DST.
    try {
      await transaction.query(query(
        "INSERT INTO entitlements (id, created_at, order_id, user_id, product_id, starts_at, expires_at, revoked) " +
        "SELECT $1, $2, $3, $4, $5, start_at, start_at + ($7::integer * INTERVAL '24 hours'), false FROM (" +
        "SELECT GREATEST($6::timestamptz, COALESCE(MAX(expires_at), $6::timestamptz)) AS start_at FROM (" +
        "SELECT expires_at FROM entitlements WHERE user_id = $4 AND product_id = $5 AND revoked = false " +
        "UNION ALL SELECT expires_at FROM admin_membership_grants WHERE user_id = $4 AND product_id = $5 AND revoked = false" +
        ") AS membership_periods) AS allocation",
        [randomUUID(), instantParam(new Date()), order.id, order.userId, order.productId, instantParam(now()), order.durationDays],
      ));
    } catch (error) {
      uniqueConflict(error);
    }
    await attachOrderBenefit(transaction, order.id);
    await incrementMembershipRevision(transaction, order.userId);
    await repository.audits.append("provider:" + confirmation.provider, "ENTITLEMENT_GRANTED", order.id);
    return view(paid);
  }

  async function confirm(confirmation: Confirmation) {
    const found = await stores.orders.findById(confirmation.orderId);
    if (found === null) throw apiErrors.paymentVerificationFailed();
    try {
      return await driver.withTransaction(async transaction => {
        const repository = createPgOrderStores(transaction);
        await lockAccount(transaction, found.userId);
        const order = await lockOrder(transaction, repository, found.id);
        if (order.userId !== found.userId) throw apiErrors.paymentVerificationFailed();
        return applyConfirmation(transaction, repository, order, confirmation);
      });
    } catch (error) {
      // Two users can race the same provider transaction. The unique index decides
      // the winner; after rollback translate the loser to the established callback error.
      if (error instanceof ApiError && error.code === "CONFLICT" && typeof confirmation.transactionId === "string") {
        const reused = await stores.orders.findByProviderTransaction(confirmation.provider, confirmation.transactionId);
        if (reused !== null && reused.id !== confirmation.orderId) throw apiErrors.paymentVerificationFailed();
      }
      throw error;
    }
  }

  async function prepareRefundIntent(transaction: PgDriver, principal: Principal, id: string, ownerId: string, expectedVersion?: number): Promise<OrderRow> {
    requireAdmin(principal);
    const repository = createPgOrderStores(transaction);
    await lockAccount(transaction, ownerId);
    const locked = await lockOrder(transaction, repository, id);
    if (locked.userId !== ownerId) throw apiErrors.paymentVerificationFailed();
    if (expectedVersion !== undefined && locked.version !== expectedVersion) throw apiErrors.conflict();
    if (locked.status !== "PAID") throw apiErrors.orderNotRefundable();
    providers.require(locked.provider);
    // Reuse the original intent on retries. Both configured providers derive
    // their idempotent refund request number from this immutable order ID.
    if (locked.refundRequested) return locked;
    const saved = await repository.orders.update({ ...locked, refundRequested: true }, locked.version);
    await repository.audits.append(principal.userId, "REFUND_REQUESTED", locked.id);
    return saved;
  }

  const service: PersistentOrderService = {
    confirm,
    async listProducts() {
      const products = await stores.products.listEnabled();
      const allowed = await Promise.all(products.map(async product => (await currentProductRule(driver, product.id)).productType !== "AI_ONLY"));
      return products.filter((_product, index) => allowed[index]).map(productView);
    },
    async create(principal, body) {
      const node = bodyObject(body);
      onlyFields(node, ["productId"]);
      const productId = textField(node, "productId", 36, 36);
      return driver.withTransaction(async transaction => {
        const enabled = await commerceEnabled(transaction, true);
        // Authentication may precede a committed account disable. The new
        // order decision must serialize with account status changes.
        const account = (await transaction.query(query("SELECT status FROM accounts WHERE id = $1 FOR UPDATE", [principal.userId]))).rows[0];
        if (!account || account.status !== "ACTIVE") throw unauthorized();
        // Serialize the snapshot and insert with administrator price/availability changes.
        await transaction.query(query("SELECT id FROM products WHERE id = $1 FOR SHARE", [productId]));
        const repository = createPgOrderStores(transaction);
        const product = await repository.products.findById(productId);
        if (product === null || !product.enabled) throw apiErrors.notFound();
        const snapshot = await currentProductRule(transaction, product.id);
        if (snapshot.productType === "AI_ONLY") throw apiErrors.notFound();
        const order = await repository.orders.insert({ userId: principal.userId, productId: product.id,
          productName: product.name, amountFen: product.amountFen, durationDays: product.durationDays,
          status: "PENDING", provider: null, transactionId: null, refundRequested: false });
        if (enabled) {
          await snapshotOrder(transaction, order.id, snapshot);
          await repository.audits.append(principal.userId, "ORDER_CREATED", order.id);
        }
        return view(order);
      });
    },
    async listOrders(principal) {
      return (await stores.orders.listByUser(principal.userId)).map(view);
    },
    async getOrder(principal, id) {
      return view(await own(stores, principal, id));
    },
    async payOrder(principal, id, body, remoteAddress) {
      await own(stores, principal, id);
      const node = bodyObject(body);
      onlyFields(node, ["provider", "scene"]);
      const providerText = textField(node, "provider", 1, 10);
      const sceneText = textField(node, "scene", 1, 10);
      if (!isProvider(providerText) || !scenesFor(providerText).includes(sceneText as PayScene)) throw apiErrors.invalidInput();
      const provider: Provider = providerText;
      const scene = sceneText as PayScene;
      providers.require(provider);
      return driver.withTransaction(async transaction => {
        // Authentication may precede a committed account disable. Serialize the
        // payment-preparation decision with account changes before locking the order.
        const account = (await transaction.query(query("SELECT status FROM accounts WHERE id = $1 FOR UPDATE", [principal.userId]))).rows[0];
        if (!account || account.status !== "ACTIVE") throw unauthorized();
        const repository = createPgOrderStores(transaction);
        const locked = await lockOrder(transaction, repository, id);
        if (locked.userId !== principal.userId) throw apiErrors.notFound();
        if (locked.status !== "PENDING" || (locked.provider !== null && locked.provider !== provider)) throw apiErrors.orderNotPayable();
        const prepared: OrderRow = { ...locked, provider };
        const payload = await providers.pay(prepared, scene, remoteAddress);
        await repository.orders.update(prepared, locked.version);
        return { provider, scene, orderId: prepared.id, payload };
      });
    },
    async syncOrder(principal, id) {
      const order = await own(stores, principal, id);
      if (order.provider === null) throw apiErrors.paymentNotConfigured();
      const confirmation = await providers.sync(order);
      if (confirmation.orderId !== order.id) throw apiErrors.paymentVerificationFailed();
      return confirm(confirmation);
    },
    async listEntitlements(principal) {
      const filter = await commerceInstalled(driver) ? " AND NOT EXISTS (SELECT 1 FROM ai_order_snapshots s WHERE s.order_id=entitlements.order_id AND s.product_type='AI_ONLY')" : "";
      const result = await driver.query(query(
        "SELECT id, order_id, product_id, " +
        "to_char(starts_at AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') AS starts_at_text, " +
        "to_char(expires_at AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') AS expires_at_text " +
        "FROM entitlements WHERE user_id = $1 AND revoked = false" + filter + " ORDER BY created_at DESC, id DESC", [principal.userId]));
      return result.rows.map(row => ({ id: textColumn(row.id, "entitlements.id"),
        orderId: textColumn(row.order_id, "entitlements.order_id"), productId: textColumn(row.product_id, "entitlements.product_id"),
        startsAt: instantFromPgText(row.starts_at_text), expiresAt: instantFromPgText(row.expires_at_text) }));
    },
    async refundOrder(principal, id) {
      requireAdmin(principal);
      const found = await stores.orders.findById(id);
      if (found === null) throw apiErrors.notFound();
      const requested = await driver.withTransaction(transaction => prepareRefundIntent(transaction, principal, id, found.userId));
      // Never hold database locks across external I/O. An accepted request may
      // lose its response; the committed intent lets a later callback/retry finish.
      const confirmation = await providers.refund(requested);
      if (confirmation.orderId !== requested.id || confirmation.refund !== true) throw apiErrors.paymentVerificationFailed();
      return confirm(confirmation);
    },
  };

  const commerce = createAiCommerce({ driver, orders: service, now, secret: options.commerceSecret ?? process.env.HOROSA_AI_COMMERCE_HMAC_SECRET });
  const handlers: Record<string, RouteHandler> = {
    "GET /api/v1/products": async (_request, reply) => respondJson(reply, await service.listProducts()),
    "POST /api/v1/orders": async (request, reply) => respondJson(reply, await service.create(await resolvePrincipal(request), request.body)),
    "GET /api/v1/orders": async (request, reply) => respondJson(reply, await service.listOrders(await resolvePrincipal(request))),
    "GET /api/v1/orders/{id}": async (request, reply) => respondJson(reply, await service.getOrder(await resolvePrincipal(request), pathId(request))),
    "POST /api/v1/orders/{id}/pay": async (request, reply) => respondJson(reply, await service.payOrder(await resolvePrincipal(request), pathId(request), request.body, request.ip)),
    "POST /api/v1/orders/{id}/sync": async (request, reply) => respondJson(reply, await service.syncOrder(await resolvePrincipal(request), pathId(request))),
    "GET /api/v1/me/entitlements": async (request, reply) => respondJson(reply, await service.listEntitlements(await resolvePrincipal(request))),
    "POST /api/v1/admin/orders/{id}/refund": async (request, reply) => respondJson(reply, await service.refundOrder(await resolvePrincipal(request), pathId(request))),
  };
  const sink: PaymentSink = { async confirm(confirmation) { await service.confirm(confirmation); } };
  return Object.freeze({ kind: "persistent", commerce, resolvePrincipal, handlers: Object.freeze(handlers), service, stores, sink, prepareRefundIntent });
}

function pathId(request: FastifyRequest): string {
  const params = request.params;
  if (typeof params !== "object" || params === null) return "";
  const id = (params as Record<string, unknown>).id;
  return typeof id === "string" ? id : "";
}

/** Java Instant.toString emits zero, three or six fractional digits for PG values. */
function instantFromPgText(value: unknown): string {
  const text = textColumn(value, "entitlements.instant");
  const match = /^(.*)\.(\d{6})Z$/.exec(text);
  if (match === null) throw new Error("[cloud-node] invalid entitlement instant");
  const fraction = match[2] ?? "";
  const suffix = fraction === "000000" ? "" : fraction.endsWith("000") ? "." + fraction.slice(0, 3) : "." + fraction;
  return (match[1] ?? "") + suffix + "Z";
}
