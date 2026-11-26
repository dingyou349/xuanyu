import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";

import { buildServer } from "../src/app.js";
import { createPersistentAuthRuntime } from "../src/auth/persistent.js";
import { hashPassword } from "../src/auth/password.js";
import { createHeaderPrincipalResolver, type Principal } from "../src/auth/principal.js";
import { apiErrors } from "../src/errors.js";
import { resolveUserMemberships } from "../src/memberships/resolver.js";
import { createPersistentOrderRuntime } from "../src/orders/persistent.js";
import { createConfiguredProviderPort, type PaymentProviderPort } from "../src/orders/providers.js";
import type { Confirmation } from "../src/payments/types.js";
import { query, type PgDriver, type PgTransactionalDriver } from "../src/repos/pg/driver.js";
import { createNodePgDriver } from "../src/repos/pg/nodeDriver.js";
import { configFromEnv } from "./helpers.js";
import { dashed, findParityCase, loadParityFixtures, paymentsSettingsFor } from "./payments-fixtures.js";

const databaseUrl = process.env.HOROSA_TEST_PG_URL;
const suite = databaseUrl ? describe : describe.skip;
const paidAt = new Date("2026-11-12T10:00:00Z");

suite("persistent order runtime with PostgreSQL", () => {
  const pool = new pg.Pool({ connectionString: databaseUrl, user: process.env.HOROSA_TEST_PG_USER,
    password: process.env.HOROSA_TEST_PG_PASSWORD, max: 10 });
  const driver = createNodePgDriver(pool);
  let user: Principal;
  let admin: Principal;
  let productId: string;
  let userIds: string[];
  let productIds: string[];
  let refundResult: Confirmation | null;
  let refundFailure: Error | null;
  let payFailure: Error | null;

  function confirmation(order: { readonly id: string; readonly amountFen: number; readonly transactionId?: string | null },
    transactionId = order.transactionId ?? `trade-${order.id}`, refund = false): Confirmation {
    return { provider: "wechat", orderId: order.id, transactionId, appId: "test-app", merchantId: "test-merchant",
      amountFen: order.amountFen, currency: "CNY", state: "SUCCESS", refund };
  }

  const providers: PaymentProviderPort = {
    require(provider) { if (provider === null) throw apiErrors.paymentNotConfigured(); },
    setting(_provider, key) { return key === "app-id" ? "test-app" : key === "merchant-id" ? "test-merchant" : ""; },
    async pay() { if (payFailure !== null) throw payFailure; return { codeUrl: "test://prepay" }; },
    async sync(order) { return confirmation(order); },
    async refund(order) {
      if (refundFailure !== null) throw refundFailure;
      return refundResult ?? confirmation(order, order.transactionId ?? "", true);
    },
  };

  async function runtime(testDriver: PgTransactionalDriver = driver) {
    return createPersistentOrderRuntime({ driver: testDriver, providers, resolvePrincipal: createHeaderPrincipalResolver(),
      now: () => new Date(paidAt) });
  }

  async function addUser(role: "USER" | "ADMIN" = "USER"): Promise<Principal> {
    const id = randomUUID();
    userIds.push(id);
    await pool.query("INSERT INTO accounts (id, created_at, email, password_hash, display_name, role, status) VALUES ($1, now(), $2, $3, $4, $5, $6)",
      [id, `${id}@example.test`, "fixture", "Fixture", role, "ACTIVE"]);
    return { userId: id, role };
  }

  async function addProduct(): Promise<string> {
    const id = randomUUID();
    productIds.push(id);
    await pool.query("INSERT INTO products (id, created_at, name, description, amount_fen, duration_days, enabled) VALUES ($1, now(), $2, $3, $4, $5, true)",
      [id, "Fixture plan", "A synthetic product", 9900, 30]);
    return id;
  }

  async function prepared(service: Awaited<ReturnType<typeof runtime>>["service"], owner = user, product = productId) {
    const order = await service.create(owner, { productId: product });
    await service.payOrder(owner, order.id, { provider: "wechat", scene: "native" }, "127.0.0.1");
    return order;
  }

  async function entitlement(orderId: string) {
    const result = await pool.query("SELECT starts_at, expires_at, revoked FROM entitlements WHERE order_id = $1", [orderId]);
    return result.rows[0] as { starts_at: Date; expires_at: Date; revoked: boolean } | undefined;
  }

  async function revision(id = user.userId): Promise<number> {
    const result = await pool.query("SELECT membership_revision FROM accounts WHERE id = $1", [id]);
    return Number(result.rows[0].membership_revision);
  }

  beforeEach(async () => {
    userIds = []; productIds = []; refundResult = null; refundFailure = null; payFailure = null;
    user = await addUser(); admin = await addUser("ADMIN"); productId = await addProduct();
  });

  afterEach(async () => {
    // Remove only rows identified by this test's synthetic accounts and products.
    for (const id of userIds) await pool.query("DELETE FROM admin_membership_grants WHERE user_id = $1 OR actor_id = $1", [id]);
    for (const id of userIds) {
      await pool.query("DELETE FROM audits WHERE target IN (SELECT id FROM purchase_orders WHERE user_id = $1)", [id]);
      await pool.query("DELETE FROM entitlements WHERE user_id = $1", [id]);
      await pool.query("DELETE FROM purchase_orders WHERE user_id = $1", [id]);
      await pool.query("DELETE FROM sessions WHERE user_id = $1", [id]);
      await pool.query("DELETE FROM accounts WHERE id = $1", [id]);
    }
    for (const id of productIds) {
      await pool.query("DELETE FROM audits WHERE target = $1", [id]);
      await pool.query("DELETE FROM products WHERE id = $1", [id]);
    }
  });
  afterAll(async () => pool.end());

  it("serializes simultaneous renewals after existing purchases and manual grants without rewriting history", async () => {
    const { service, sink } = await runtime();
    const first = await prepared(service);
    await sink.confirm(confirmation(first));
    const before = await entitlement(first.id);
    await pool.query("INSERT INTO admin_membership_grants (id, created_at, user_id, product_id, starts_at, expires_at, revoked, version, reason, actor_id) VALUES ($1, now(), $2, $3, $4, $5, false, 0, $6, $7)",
      [randomUUID(), user.userId, productId, "2026-12-12T10:00:00Z", "2027-01-01T10:00:00Z", "fixture", admin.userId]);
    await pool.query("INSERT INTO admin_membership_grants (id, created_at, user_id, product_id, starts_at, expires_at, revoked, version, reason, actor_id) VALUES ($1, now(), $2, $3, $4, $5, true, 0, $6, $7)",
      [randomUUID(), user.userId, productId, "2029-01-01T10:00:00Z", "2030-01-01T10:00:00Z", "revoked fixture", admin.userId]);
    const otherProduct = await addProduct();
    await pool.query("INSERT INTO admin_membership_grants (id, created_at, user_id, product_id, starts_at, expires_at, revoked, version, reason, actor_id) VALUES ($1, now(), $2, $3, $4, $5, false, 0, $6, $7)",
      [randomUUID(), user.userId, otherProduct, "2029-01-01T10:00:00Z", "2030-01-01T10:00:00Z", "different plan", admin.userId]);
    const second = await prepared(service);
    const third = await prepared(service);
    await Promise.all([sink.confirm(confirmation(second)), sink.confirm(confirmation(third))]);
    const intervals = [await entitlement(second.id), await entitlement(third.id)].sort((a, b) =>
      (a?.starts_at.getTime() ?? 0) - (b?.starts_at.getTime() ?? 0));
    expect(intervals).toEqual([
      { starts_at: new Date("2027-01-01T10:00:00Z"), expires_at: new Date("2027-01-31T10:00:00Z"), revoked: false },
      { starts_at: new Date("2027-01-31T10:00:00Z"), expires_at: new Date("2027-03-02T10:00:00Z"), revoked: false },
    ]);
    expect(await entitlement(first.id)).toEqual(before);
    expect(await revision()).toBe(3);
  });

  it.each([
    ["missing start", null, "2027-01-01T10:00:00Z"],
    ["missing expiry", "2026-12-01T10:00:00Z", null],
    ["inverted interval", "2027-01-01T10:00:00Z", "2026-12-01T10:00:00Z"],
    ["zero-length interval", "2026-12-01T10:00:00Z", "2026-12-01T10:00:00Z"],
  ])("refuses renewal when a historical purchase has %s", async (_description, startsAt, expiresAt) => {
    const current = await runtime();
    const valid = await prepared(current.service);
    await current.sink.confirm(confirmation(valid));
    const historicalId = randomUUID();
    await pool.query("INSERT INTO entitlements (id, created_at, order_id, user_id, product_id, starts_at, expires_at, revoked) VALUES ($1, now(), $2, $3, $4, $5, $6, false)",
      [historicalId, randomUUID(), user.userId, productId, startsAt, expiresAt]);
    const before = await pool.query("SELECT id, starts_at, expires_at, revoked FROM entitlements WHERE user_id = $1 ORDER BY id", [user.userId]);
    const next = await prepared(current.service);

    await expect(current.sink.confirm(confirmation(next))).rejects.toMatchObject({ status: 503, code: "MEMBERSHIP_DATA_INCOMPLETE" });
    expect(await current.stores.orders.findById(next.id)).toMatchObject({ status: "PENDING", transactionId: null });
    expect(await entitlement(next.id)).toBeUndefined();
    expect(await revision()).toBe(1);
    expect((await pool.query("SELECT count(*)::int AS n FROM audits WHERE target = $1", [next.id])).rows[0].n).toBe(0);
    expect((await pool.query("SELECT id, starts_at, expires_at, revoked FROM entitlements WHERE user_id = $1 ORDER BY id", [user.userId])).rows).toEqual(before.rows);
    await expect(current.sink.confirm(confirmation(valid))).resolves.toBeUndefined();
  });

  it.each([
    ["missing start", null, "2027-01-01T10:00:00Z"],
    ["missing expiry", "2026-12-01T10:00:00Z", null],
    ["inverted interval", "2027-01-01T10:00:00Z", "2026-12-01T10:00:00Z"],
  ])("refuses renewal when a historical manual grant has %s", async (_description, startsAt, expiresAt) => {
    const normal = await runtime();
    const order = await prepared(normal.service);
    // Current migration prevents such rows. A transaction-local temp table models
    // older malformed data without altering the shared schema or any real rows.
    const damaged: PgTransactionalDriver = {
      query: statement => driver.query(statement),
      withTransaction<T>(work: (transaction: PgDriver) => Promise<T>): Promise<T> {
        return driver.withTransaction(async transaction => {
          await transaction.query(query("CREATE TEMP TABLE admin_membership_grants (user_id text, product_id text, starts_at timestamptz, expires_at timestamptz, revoked boolean) ON COMMIT DROP"));
          await transaction.query(query("INSERT INTO admin_membership_grants (user_id, product_id, starts_at, expires_at, revoked) VALUES ($1, $2, $3, $4, false)",
            [user.userId, productId, startsAt, expiresAt]));
          return work(transaction);
        });
      },
    };
    const broken = await runtime(damaged);
    await expect(broken.sink.confirm(confirmation(order))).rejects.toMatchObject({ status: 503, code: "MEMBERSHIP_DATA_INCOMPLETE" });
    expect(await normal.stores.orders.findById(order.id)).toMatchObject({ status: "PENDING", transactionId: null });
    expect(await entitlement(order.id)).toBeUndefined();
    expect(await revision()).toBe(0);
    expect((await pool.query("SELECT count(*)::int AS n FROM audits WHERE target = $1", [order.id])).rows[0].n).toBe(0);
  });

  it("does not block renewal for malformed revoked records, other plans, or other accounts", async () => {
    const current = await runtime();
    const otherProduct = await addProduct();
    const otherUser = await addUser();
    for (const [owner, product, revoked] of [[user.userId, productId, true], [user.userId, otherProduct, false],
      [otherUser.userId, productId, false]] as const) {
      await pool.query("INSERT INTO entitlements (id, created_at, order_id, user_id, product_id, starts_at, expires_at, revoked) VALUES ($1, now(), $2, $3, $4, NULL, NULL, $5)",
        [randomUUID(), randomUUID(), owner, product, revoked]);
    }
    const order = await prepared(current.service);
    await current.sink.confirm(confirmation(order));
    expect((await current.stores.orders.findById(order.id))?.status).toBe("PAID");
    expect(await entitlement(order.id)).toMatchObject({ starts_at: paidAt, expires_at: new Date("2026-12-12T10:00:00Z") });
  });

  it("preserves historical PostgreSQL microseconds when starting the next fixed-day interval", async () => {
    const { service, sink } = await runtime();
    await pool.query("INSERT INTO admin_membership_grants (id, created_at, user_id, product_id, starts_at, expires_at, revoked, version, reason, actor_id) VALUES ($1, now(), $2, $3, $4, $5, false, 0, $6, $7)",
      [randomUUID(), user.userId, productId, "2026-12-12T10:00:00.123456Z", "2027-01-01T10:00:00.123456Z", "microsecond fixture", admin.userId]);
    const order = await prepared(service);
    await sink.confirm(confirmation(order));
    const result = await pool.query(`SELECT
      to_char(starts_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS starts,
      to_char(expires_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS expires
      FROM entitlements WHERE order_id = $1`, [order.id]);
    expect(result.rows[0]).toEqual({ starts: "2027-01-01T10:00:00.123456Z", expires: "2027-01-31T10:00:00.123456Z" });
    expect(await service.listEntitlements(user)).toContainEqual({ id: expect.any(String), orderId: order.id,
      productId, startsAt: "2027-01-01T10:00:00.123456Z", expiresAt: "2027-01-31T10:00:00.123456Z" });
  });

  it("uses exactly 24 hours per day across a daylight-saving transition", async () => {
    await pool.query("UPDATE products SET duration_days = 1 WHERE id = $1", [productId]);
    const localZoneDriver: PgTransactionalDriver = {
      query: statement => driver.query(statement),
      withTransaction<T>(work: (transaction: PgDriver) => Promise<T>): Promise<T> {
        return driver.withTransaction(async transaction => {
          await transaction.query(query("SET LOCAL TIME ZONE 'America/New_York'"));
          return work(transaction);
        });
      },
    };
    const current = createPersistentOrderRuntime({ driver: localZoneDriver, providers,
      resolvePrincipal: createHeaderPrincipalResolver(), now: () => new Date("2027-03-13T17:00:00Z") });
    const order = await prepared(current.service);
    await current.sink.confirm(confirmation(order));
    expect(await entitlement(order.id)).toEqual({ starts_at: new Date("2027-03-13T17:00:00Z"),
      expires_at: new Date("2027-03-14T17:00:00Z"), revoked: false });
  });

  it("deduplicates concurrent callbacks and rejects a conflicting transaction", async () => {
    const { service, sink, stores } = await runtime();
    const order = await prepared(service);
    const notice = confirmation(order);
    await Promise.all([sink.confirm(notice), sink.confirm(notice), sink.confirm(notice)]);
    expect((await stores.orders.findById(order.id))?.status).toBe("PAID");
    expect((await pool.query("SELECT count(*)::int AS n FROM entitlements WHERE order_id = $1", [order.id])).rows[0].n).toBe(1);
    expect((await pool.query("SELECT count(*)::int AS n FROM audits WHERE target = $1", [order.id])).rows[0].n).toBe(1);
    expect(await revision()).toBe(1);
    await expect(sink.confirm({ ...notice, transactionId: "different" })).rejects.toMatchObject({ code: "PAYMENT_VERIFICATION_FAILED" });
  });

  it("waits for the shared account lock and renews after a concurrent manual grant", async () => {
    const { service, sink } = await runtime();
    const order = await prepared(service);
    let announce!: () => void;
    let unblock!: () => void;
    const held = new Promise<void>(resolve => { announce = resolve; });
    const resume = new Promise<void>(resolve => { unblock = resolve; });
    const grant = driver.withTransaction(async transaction => {
      await transaction.query(query("SELECT id FROM accounts WHERE id = $1 FOR UPDATE", [user.userId]));
      await transaction.query(query(
        "INSERT INTO admin_membership_grants (id, created_at, user_id, product_id, starts_at, expires_at, revoked, version, reason, actor_id) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)",
        [randomUUID(), "2026-11-12T10:00:00Z", user.userId, productId, "2026-11-12T10:00:00Z", "2026-12-25T10:00:00Z", false, 0, "fixture", admin.userId],
      ));
      announce();
      await resume;
    });
    await held;
    const purchase = Promise.resolve(sink.confirm(confirmation(order)));
    try {
      expect(await Promise.race([purchase.then(() => "finished"), new Promise<string>(resolve => setTimeout(() => resolve("waiting"), 100))])).toBe("waiting");
    } finally { unblock(); }
    await grant;
    await purchase;
    expect(await entitlement(order.id)).toEqual({ starts_at: new Date("2026-12-25T10:00:00Z"),
      expires_at: new Date("2027-01-24T10:00:00Z"), revoked: false });
  });

  it("rejects a reused provider transaction across concurrent accounts as payment verification failure", async () => {
    const { service, sink } = await runtime();
    const secondUser = await addUser();
    const a = await prepared(service);
    const b = await prepared(service, secondUser);
    const results = await Promise.allSettled([
      sink.confirm(confirmation(a, "shared-trade")), sink.confirm(confirmation(b, "shared-trade")),
    ]);
    expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
    const failure = results.find(result => result.status === "rejected") as PromiseRejectedResult;
    expect(failure.reason).toMatchObject({ code: "PAYMENT_VERIFICATION_FAILED" });
    const result = await pool.query("SELECT count(*)::int AS n FROM entitlements WHERE order_id = ANY($1::text[])", [[a.id, b.id]]);
    expect(result.rows[0].n).toBe(1);
  });

  it("rolls back payment, entitlement, revision and audit together on a write failure", async () => {
    const normal = await runtime();
    const order = await prepared(normal.service);
    const failing: PgTransactionalDriver = {
      query: statement => driver.query(statement),
      withTransaction<T>(work: (transaction: PgDriver) => Promise<T>): Promise<T> {
        return driver.withTransaction(transaction => work({ query: statement => statement.text.startsWith("INSERT INTO audits")
          ? Promise.reject(new Error("synthetic audit failure")) : transaction.query(statement) }));
      },
    };
    const broken = await runtime(failing);
    await expect(broken.sink.confirm(confirmation(order))).rejects.toThrow("synthetic audit failure");
    expect((await normal.stores.orders.findById(order.id))?.status).toBe("PENDING");
    expect(await entitlement(order.id)).toBeUndefined();
    expect(await revision()).toBe(0);
    expect((await pool.query("SELECT count(*)::int AS n FROM audits WHERE target = $1", [order.id])).rows[0].n).toBe(0);
  });

  it("refunds only its own interval, survives a fresh runtime, and ignores duplicate refund callbacks", async () => {
    const { service, sink } = await runtime();
    const first = await prepared(service); const second = await prepared(service);
    await sink.confirm(confirmation(first)); await sink.confirm(confirmation(second));
    const later = await entitlement(second.id);
    const refunded = await service.refundOrder(admin, first.id);
    expect(refunded.status).toBe("REFUNDED");
    expect((await entitlement(first.id))?.revoked).toBe(true);
    expect(await entitlement(second.id)).toEqual(later);
    expect(await revision()).toBe(3);
    const restarted = await runtime();
    await restarted.sink.confirm(confirmation(first, `trade-${first.id}`, true));
    expect((await restarted.service.getOrder(user, first.id)).status).toBe("REFUNDED");
    expect(await restarted.service.listEntitlements(user)).toHaveLength(1);
    expect(await revision()).toBe(3);
    const audits = await pool.query("SELECT action FROM audits WHERE target = $1 ORDER BY created_at, id", [first.id]);
    expect(audits.rows.map(row => row.action).sort()).toEqual(["ENTITLEMENT_GRANTED", "REFUND_CONFIRMED", "REFUND_REQUESTED"].sort());
    await expect(restarted.service.refundOrder(admin, first.id)).rejects.toMatchObject({ code: "ORDER_NOT_REFUNDABLE" });
  });

  it("rolls back confirmation and entitlement revocation, but retains its refund intent, when the confirmation audit fails", async () => {
    const normal = await runtime();
    const order = await prepared(normal.service);
    await normal.sink.confirm(confirmation(order));
    const failing: PgTransactionalDriver = {
      query: statement => driver.query(statement),
      withTransaction<T>(work: (transaction: PgDriver) => Promise<T>): Promise<T> {
        return driver.withTransaction(transaction => work({ query: statement =>
          statement.text.startsWith("INSERT INTO audits") && statement.values?.[3] === "REFUND_CONFIRMED"
            ? Promise.reject(new Error("synthetic refund audit failure")) : transaction.query(statement) }));
      },
    };
    const broken = await runtime(failing);
    await expect(broken.service.refundOrder(admin, order.id)).rejects.toThrow("synthetic refund audit failure");
    expect(await normal.stores.orders.findById(order.id)).toMatchObject({ status: "PAID", refundRequested: true });
    expect((await entitlement(order.id))?.revoked).toBe(false);
    expect(await revision()).toBe(1);
    expect((await pool.query("SELECT count(*)::int AS n FROM audits WHERE target = $1", [order.id])).rows[0].n).toBe(2);
  });

  it("leaves the provider unbound when the outbound payment fails", async () => {
    const { service, stores } = await runtime();
    const order = await service.create(user, { productId });
    payFailure = apiErrors.paymentProviderUnavailable();
    await expect(service.payOrder(user, order.id, { provider: "wechat", scene: "native" }, "127.0.0.1"))
      .rejects.toMatchObject({ code: "PAYMENT_PROVIDER_UNAVAILABLE" });
    expect(await stores.orders.findById(order.id)).toMatchObject({ status: "PENDING", provider: null, version: 0 });
  });

  it("persists a processing refund request and revokes rights only on the later success callback", async () => {
    const { service, sink, stores } = await runtime();
    const order = await prepared(service);
    await sink.confirm(confirmation(order));
    refundResult = { ...confirmation(order, `trade-${order.id}`, true), state: "PROCESSING" };
    expect((await service.refundOrder(admin, order.id)).status).toBe("PAID");
    expect(await stores.orders.findById(order.id)).toMatchObject({ status: "PAID", refundRequested: true });
    expect((await entitlement(order.id))?.revoked).toBe(false);
    expect(await revision()).toBe(1);
    await sink.confirm({ ...refundResult, state: "SUCCESS" });
    expect((await stores.orders.findById(order.id))?.status).toBe("REFUNDED");
    expect((await entitlement(order.id))?.revoked).toBe(true);
    expect(await revision()).toBe(2);
  });

  it("rejects a refund response naming a different order and retains only the original refund intent", async () => {
    const { service, sink, stores } = await runtime();
    const first = await prepared(service); const second = await prepared(service);
    await sink.confirm(confirmation(first)); await sink.confirm(confirmation(second));
    refundResult = confirmation(second, `trade-${second.id}`, true);
    await expect(service.refundOrder(admin, first.id)).rejects.toMatchObject({ code: "PAYMENT_VERIFICATION_FAILED" });
    expect(await stores.orders.findById(first.id)).toMatchObject({ status: "PAID", refundRequested: true });
    expect(await stores.orders.findById(second.id)).toMatchObject({ status: "PAID", refundRequested: false });
    expect((await entitlement(first.id))?.revoked).toBe(false);
    expect((await entitlement(second.id))?.revoked).toBe(false);
  });

  it("rejects invalid provider details and retains the intent after an invalid refund response", async () => {
    const { service, sink, stores } = await runtime();
    const order = await prepared(service);
    for (const invalid of [
      { amountFen: 1 }, { currency: "USD" }, { appId: "wrong" }, { merchantId: "wrong" },
      { transactionId: " " }, { state: "UNEXPECTED" },
    ]) {
      await expect(sink.confirm({ ...confirmation(order), ...invalid })).rejects.toMatchObject({ code: "PAYMENT_VERIFICATION_FAILED" });
    }
    await sink.confirm(confirmation(order));
    refundResult = { ...confirmation(order, `trade-${order.id}`, true), amountFen: 1 };
    await expect(service.refundOrder(admin, order.id)).rejects.toMatchObject({ code: "PAYMENT_VERIFICATION_FAILED" });
    expect(await stores.orders.findById(order.id)).toMatchObject({ status: "PAID", refundRequested: true });
    expect((await entitlement(order.id))?.revoked).toBe(false);
    expect(await revision()).toBe(1);
  });

  it("keeps in-progress payments pending and never grants a closed order", async () => {
    const { service, sink, stores } = await runtime();
    const order = await prepared(service);
    const notice = confirmation(order);
    await sink.confirm({ ...notice, state: "USERPAYING", transactionId: "" });
    expect((await stores.orders.findById(order.id))?.status).toBe("PENDING");
    await sink.confirm({ ...notice, state: "CLOSED", transactionId: "" });
    expect((await stores.orders.findById(order.id))?.status).toBe("CLOSED");
    await expect(sink.confirm(notice)).rejects.toMatchObject({ code: "PAYMENT_VERIFICATION_FAILED" });
    expect(await entitlement(order.id)).toBeUndefined();
    expect(await revision()).toBe(0);
    const audit = await pool.query("SELECT action FROM audits WHERE target = $1", [order.id]);
    expect(audit.rows.map(row => row.action)).toEqual(["ORDER_CLOSED"]);
  });

  it("accepts the established Alipay success states and preserves its pay response shape", async () => {
    const { service, sink, stores } = await runtime();
    const order = await service.create(user, { productId });
    expect(await service.payOrder(user, order.id, { provider: "alipay", scene: "page" }, "127.0.0.1"))
      .toEqual({ provider: "alipay", scene: "page", orderId: order.id, payload: { codeUrl: "test://prepay" } });
    const notice = { ...confirmation(order), provider: "alipay" as const, state: "TRADE_FINISHED" };
    await sink.confirm(notice);
    await sink.confirm({ ...notice, state: "TRADE_SUCCESS" });
    expect((await stores.orders.findById(order.id))?.status).toBe("PAID");
    expect(await revision()).toBe(1);
  });

  it("preserves existing HTTP shapes and ownership boundaries", async () => {
    const current = await runtime();
    const app = await buildServer({ config: configFromEnv(), implemented: current.handlers, paymentSink: current.sink });
    try {
      const headers = { "x-test-user": user.userId };
      const productResponse = await app.inject({ method: "GET", url: "/api/v1/products" });
      expect(productResponse.statusCode).toBe(200);
      expect(productResponse.json()).toContainEqual({ id: productId, name: "Fixture plan", description: "A synthetic product", amountFen: 9900, durationDays: 30, enabled: true });
      const created = await app.inject({ method: "POST", url: "/api/v1/orders", headers, payload: { productId } });
      expect(created.statusCode).toBe(200);
      const order = created.json() as { id: string };
      expect(Object.keys(order).sort()).toEqual(["amountFen", "createdAt", "id", "productId", "productName", "status"].sort());
      const pay = await app.inject({ method: "POST", url: `/api/v1/orders/${order.id}/pay`, headers,
        payload: { provider: "wechat", scene: "native" } });
      expect(pay.json()).toEqual({ provider: "wechat", scene: "native", orderId: order.id, payload: { codeUrl: "test://prepay" } });
      const forbidden = await app.inject({ method: "GET", url: `/api/v1/orders/${order.id}`, headers: { "x-test-user": randomUUID() } });
      expect(forbidden.statusCode).toBe(404);
      const invalid = await app.inject({ method: "POST", url: "/api/v1/orders", headers, payload: { productId, extra: true } });
      expect(invalid.statusCode).toBe(400);
    } finally { await app.close(); }
  });

  it("wires the shared PG order stores into the existing admin and public handlers", async () => {
    const current = await runtime();
    const auth = { ...createPersistentAuthRuntime({ driver, env: { HOROSA_JWT_SECRET: randomUUID() + randomUUID(), HOROSA_BCRYPT_COST: "4" } }),
      resolvePrincipal: createHeaderPrincipalResolver() };
    const app = await buildServer({ config: configFromEnv(), auth, orderRuntime: current });
    try {
      const headers = { "x-test-user": admin.userId, "x-test-role": "ADMIN" };
      const created = await app.inject({ method: "POST", url: "/api/v1/admin/products", headers,
        payload: { name: "Admin fixture", description: "created through admin", amountFen: 400, durationDays: 5 } });
      expect(created.statusCode).toBe(200);
      const product = created.json() as { id: string };
      productIds.push(product.id);
      expect(await current.stores.products.findById(product.id)).toMatchObject({ name: "Admin fixture", amountFen: 400 });
      const order = await current.service.create(user, { productId: product.id });
      const list = await app.inject({ method: "GET", url: "/api/v1/admin/orders", headers });
      expect(list.statusCode).toBe(200);
      expect(list.json()).toContainEqual({ ...order });
      const products = await app.inject({ method: "GET", url: "/api/v1/products" });
      expect(products.json()).toContainEqual(expect.objectContaining({ id: product.id }));
      const audit = await pool.query("SELECT action FROM audits WHERE target = $1", [product.id]);
      expect(audit.rows.map(row => row.action)).toEqual(["PRODUCT_CREATED"]);
      await pool.query("DELETE FROM audits WHERE target = $1", [product.id]);
    } finally { await app.close(); }
  });

  it("routes a verified WeChat notification to the same persistent runtime used by orders", async () => {
    const loaded = await loadParityFixtures();
    let app: Awaited<ReturnType<typeof buildServer>> | undefined;
    try {
      const settings = paymentsSettingsFor(loaded);
      const current = createPersistentOrderRuntime({ driver, resolvePrincipal: createHeaderPrincipalResolver(),
        providers: createConfiguredProviderPort(settings), now: () => new Date(paidAt) });
      const id = dashed(loaded.fixtures.meta.tradeNo);
      await current.stores.orders.insert({ id, userId: user.userId, productId, productName: "Fixture plan", amountFen: 100,
        durationDays: 30, status: "PENDING", provider: "wechat", transactionId: null, refundRequested: false });
      app = await buildServer({ config: configFromEnv(), orderRuntime: current, payments: settings,
        nowSeconds: () => loaded.fixtures.meta.nowSeconds });
      const notice = findParityCase(loaded.fixtures.cases, "wechat-transaction-ok");
      const response = await app.inject({ method: "POST", url: "/api/v1/payments/wechat/notify",
        headers: { "content-type": "application/json", ...(notice.headers ?? {}) }, payload: notice.body ?? "" });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ code: "SUCCESS", message: "成功" });
      expect((await current.service.getOrder(user, id)).status).toBe("PAID");
      expect(await entitlement(id)).toMatchObject({ revoked: false });
    } finally { if (app) await app.close(); loaded.cleanup(); }
  });

  it("returns a retryable callback error when same-plan historical rights are malformed", async () => {
    const loaded = await loadParityFixtures();
    let app: Awaited<ReturnType<typeof buildServer>> | undefined;
    try {
      const settings = paymentsSettingsFor(loaded);
      const current = createPersistentOrderRuntime({ driver, resolvePrincipal: createHeaderPrincipalResolver(),
        providers: createConfiguredProviderPort(settings), now: () => new Date(paidAt) });
      const id = dashed(loaded.fixtures.meta.tradeNo);
      await current.stores.orders.insert({ id, userId: user.userId, productId, productName: "Fixture plan", amountFen: 100,
        durationDays: 30, status: "PENDING", provider: "wechat", transactionId: null, refundRequested: false });
      await pool.query("INSERT INTO entitlements (id, created_at, order_id, user_id, product_id, starts_at, expires_at, revoked) VALUES ($1, now(), $2, $3, $4, NULL, $5, false)",
        [randomUUID(), randomUUID(), user.userId, productId, "2027-01-01T10:00:00Z"]);
      app = await buildServer({ config: configFromEnv(), orderRuntime: current, payments: settings,
        nowSeconds: () => loaded.fixtures.meta.nowSeconds });
      const notice = findParityCase(loaded.fixtures.cases, "wechat-transaction-ok");
      const response = await app.inject({ method: "POST", url: "/api/v1/payments/wechat/notify",
        headers: { "content-type": "application/json", ...(notice.headers ?? {}) }, payload: notice.body ?? "" });
      expect(response.statusCode).toBe(503);
      expect(response.json()).toMatchObject({ code: "MEMBERSHIP_DATA_INCOMPLETE" });
      expect((await current.service.getOrder(user, id)).status).toBe("PENDING");
      expect(await entitlement(id)).toBeUndefined();
      expect(await revision()).toBe(0);
    } finally { if (app) await app.close(); loaded.cleanup(); }
  });

  it("exposes only the authenticated account's purchased and manual memberships when explicitly enabled", async () => {
    const auth = createPersistentAuthRuntime({ driver, env: { HOROSA_JWT_SECRET: randomUUID() + randomUUID(), HOROSA_BCRYPT_COST: "4" } });
    const current = createPersistentOrderRuntime({ driver, providers, resolvePrincipal: auth.resolvePrincipal, now: () => new Date(paidAt) });
    const order = await prepared(current.service);
    await current.sink.confirm(confirmation(order));
    const otherUser = await addUser();
    const password = randomUUID() + "A9!";
    await pool.query("UPDATE accounts SET password_hash = $1 WHERE id = ANY($2::text[])",
      [await hashPassword(password, 4), [user.userId, otherUser.userId]]);
    const myToken = (await auth.service.login({ email: `${user.userId}@example.test`, password }, "127.0.0.1")).accessToken;
    const otherToken = (await auth.service.login({ email: `${otherUser.userId}@example.test`, password }, "127.0.0.1")).accessToken;
    const grants = new Map<string, string>();
    for (const owner of [user, otherUser]) {
      const grantId = randomUUID();
      grants.set(owner.userId, grantId);
      await pool.query("INSERT INTO admin_membership_grants (id, created_at, user_id, product_id, starts_at, expires_at, revoked, version, reason, actor_id) VALUES ($1, now(), $2, $3, $4, $5, false, 0, $6, $7)",
        [grantId, owner.userId, productId, "2026-11-01T10:00:00Z", "2027-01-01T10:00:00Z", "fixture", admin.userId]);
    }
    const membershipResolver = (userId: string) => resolveUserMemberships(driver, userId, new Date(paidAt));
    const app = await buildServer({ config: configFromEnv(), auth, orderRuntime: current, membershipResolver });
    const defaultApp = await buildServer({ config: configFromEnv(), auth, membershipResolver });
    const publicApp = await buildServer({ config: configFromEnv(), auth, orderRuntime: current, membershipResolver,
      publicApi: true, chatQuota: { reserve: async () => {} }, authThrottle: { check: async () => {} } });
    try {
      const anonymous = await app.inject({ method: "GET", url: "/api/v1/me/memberships" });
      expect(anonymous.statusCode).toBe(401);
      const mine = await app.inject({ method: "GET", url: `/api/v1/me/memberships?userId=${otherUser.userId}`,
        headers: { authorization: `Bearer ${myToken}` } });
      expect(mine.statusCode).toBe(200);
      const memberships = mine.json() as { id: string; source: string; orderId: string | null }[];
      expect(memberships).toHaveLength(2);
      for (const item of memberships) expect(Object.keys(item).sort()).toEqual(
        ["id", "productId", "productName", "source", "orderId", "startsAt", "expiresAt", "status"].sort());
      expect(memberships).toContainEqual(expect.objectContaining({ source: "PURCHASE", orderId: order.id }));
      expect(memberships).toContainEqual(expect.objectContaining({ id: `manual:${grants.get(user.userId)}`, source: "MANUAL", orderId: null }));
      expect(memberships).not.toContainEqual(expect.objectContaining({ id: `manual:${grants.get(otherUser.userId)}` }));
      const other = await app.inject({ method: "GET", url: "/api/v1/me/memberships", headers: { authorization: `Bearer ${otherToken}` } });
      expect((other.json() as { id: string }[]).map(item => item.id)).toEqual([`manual:${grants.get(otherUser.userId)}`]);
      await pool.query("UPDATE admin_membership_grants SET revoked = true WHERE id = $1", [grants.get(user.userId)]);
      const afterRevoke = await app.inject({ method: "GET", url: "/api/v1/me/memberships", headers: { authorization: `Bearer ${myToken}` } });
      expect(afterRevoke.json()).toContainEqual(expect.objectContaining({ id: `manual:${grants.get(user.userId)}`, status: "REVOKED" }));
      const logout = await app.inject({ method: "POST", url: "/api/v1/auth/logout", headers: { authorization: `Bearer ${otherToken}` } });
      expect(logout.statusCode).toBe(200);
      const revoked = await app.inject({ method: "GET", url: "/api/v1/me/memberships", headers: { authorization: `Bearer ${otherToken}` } });
      expect(revoked.statusCode).toBe(401);
      const disabled = await defaultApp.inject({ method: "GET", url: "/api/v1/me/memberships", headers: { authorization: `Bearer ${myToken}` } });
      expect(disabled.statusCode).toBe(404);
      const publicResponse = await publicApp.inject({ method: "GET", url: "/api/v1/me/memberships", headers: { authorization: `Bearer ${myToken}` } });
      expect(publicResponse.statusCode).toBe(200);
      expect(publicResponse.json()).toContainEqual(expect.objectContaining({source:"PURCHASE",orderId:order.id}));
    } finally { await Promise.all([app.close(), defaultApp.close(), publicApp.close()]); }
  });
  it("rejects a v1 order if account disable commits after authentication and before the order transaction", async () => {
    const auth=createPersistentAuthRuntime({driver,env:{HOROSA_JWT_SECRET:randomUUID()+randomUUID(),HOROSA_BCRYPT_COST:"4"}});
    const password=randomUUID()+"A9!";
    await pool.query("UPDATE accounts SET password_hash=$1 WHERE id=$2",[await hashPassword(password,4),user.userId]);
    const token=(await auth.service.login({email:`${user.userId}@example.test`,password},"127.0.0.1")).accessToken;
    let reached!:()=>void,resume!:()=>void;
    const authenticated=new Promise<void>(resolve=>{reached=resolve;}),gate=new Promise<void>(resolve=>{resume=resolve;});
    const pausedAuth={...auth,resolvePrincipal:async (...args: Parameters<typeof auth.resolvePrincipal>)=>{
      const principal=await auth.resolvePrincipal(...args);reached();await gate;return principal;
    }};
    const current=createPersistentOrderRuntime({driver,providers,resolvePrincipal:pausedAuth.resolvePrincipal});
    const app=await buildServer({config:configFromEnv(),auth:pausedAuth,orderRuntime:current,publicApi:true,
      chatQuota:{reserve:async()=>{}},authThrottle:{check:async()=>{}}});
    const pending=app.inject({method:"POST",url:"/api/v1/orders",headers:{authorization:`Bearer ${token}`},payload:{productId}}).then(x=>x);
    try {
      const first=await Promise.race([authenticated.then(()=>"authenticated"),pending.then(()=>"early response")]);
      expect(first).toBe("authenticated");
      await pool.query("UPDATE accounts SET status='DISABLED' WHERE id=$1",[user.userId]);
      resume();
      const result=await pending;
      expect(result.statusCode).toBe(401);
      expect((await pool.query("SELECT count(*)::int AS n FROM purchase_orders WHERE user_id=$1",[user.userId])).rows[0].n).toBe(0);
    } finally {resume();await Promise.allSettled([pending]);await app.close();}
  },30_000);
  it("still settles an already initiated payment when its owner is disabled", async () => {
    const current=await runtime();
    const order=await prepared(current.service);
    await pool.query("UPDATE accounts SET status='DISABLED' WHERE id=$1",[user.userId]);
    await current.sink.confirm(confirmation(order));
    expect((await current.stores.orders.findById(order.id))?.status).toBe("PAID");
    expect(await entitlement(order.id)).toMatchObject({revoked:false});
  });
  it("restores a legacy pending order on the restricted persistent HTTP surface and keeps owners separate", async () => {
    const auth=createPersistentAuthRuntime({driver,env:{HOROSA_JWT_SECRET:randomUUID()+randomUUID(),HOROSA_BCRYPT_COST:"4"}});
    const other=await addUser(),password=randomUUID()+"A9!";
    await pool.query("UPDATE accounts SET password_hash=$1 WHERE id=ANY($2::text[])",[await hashPassword(password,4),[user.userId,other.userId]]);
    const token=(await auth.service.login({email:`${user.userId}@example.test`,password},"127.0.0.1")).accessToken;
    const otherToken=(await auth.service.login({email:`${other.userId}@example.test`,password},"127.0.0.1")).accessToken;
    const current=createPersistentOrderRuntime({driver,providers,resolvePrincipal:auth.resolvePrincipal,now:()=>new Date(paidAt)});
    const pending=await current.service.create(user,{productId});
    const headers={authorization:`Bearer ${token}`},otherHeaders={authorization:`Bearer ${otherToken}`};
    const app=await buildServer({config:configFromEnv(),auth,orderRuntime:current,membershipResolver:id=>resolveUserMemberships(driver,id,paidAt),
      publicApi:true,chatQuota:{reserve:async()=>{}},authThrottle:{check:async()=>{}}});
    try {
      const products=await app.inject({method:"GET",url:"/api/v1/products"});
      expect(products.statusCode).toBe(200);
      expect(products.json()).toContainEqual(expect.objectContaining({id:productId,enabled:true}));
      expect((await app.inject({method:"GET",url:"/api/v1/orders"})).statusCode).toBe(401);
      const created=await app.inject({method:"POST",url:"/api/v1/orders",headers,payload:{productId}});
      expect(created.statusCode).toBe(200);
      expect(created.json()).toMatchObject({productId,status:"PENDING"});
      const ownOrders=await app.inject({method:"GET",url:"/api/v1/orders",headers});
      expect(ownOrders.statusCode).toBe(200);
      expect(ownOrders.json()).toContainEqual(pending);
      expect(ownOrders.json()).toContainEqual(created.json());
      const otherOrders=await app.inject({method:"GET",url:"/api/v1/orders",headers:otherHeaders});
      expect(otherOrders.statusCode).toBe(200);
      expect(otherOrders.json()).toEqual([]);
      const ownOrder=await app.inject({method:"GET",url:`/api/v1/orders/${pending.id}`,headers});
      expect(ownOrder.statusCode).toBe(200);
      expect(ownOrder.json()).toEqual(pending);
      for(const [method,url,payload] of [["GET",`/api/v1/orders/${pending.id}`,undefined],
        ["POST",`/api/v1/orders/${pending.id}/pay`,{provider:"wechat",scene:"native"}],
        ["POST",`/api/v1/orders/${pending.id}/sync`,undefined]] as const) {
        expect((await app.inject({method,url,headers:otherHeaders,payload})).statusCode).toBe(404);
      }
      payFailure=apiErrors.paymentNotConfigured();
      expect((await app.inject({method:"POST",url:`/api/v1/orders/${pending.id}/pay`,headers,payload:{provider:"wechat",scene:"native"}})).statusCode).toBe(503);
      expect((await current.stores.orders.findById(pending.id))?.provider).toBeNull();
      payFailure=null;
      expect((await app.inject({method:"POST",url:`/api/v1/orders/${pending.id}/pay`,headers,payload:{provider:"wechat",scene:"native"}})).statusCode).toBe(200);
      expect((await app.inject({method:"POST",url:`/api/v1/orders/${pending.id}/sync`,headers})).json()).toMatchObject({id:pending.id,status:"PAID"});
      const entitlements=await app.inject({method:"GET",url:"/api/v1/me/entitlements",headers});
      expect(entitlements.statusCode).toBe(200);
      expect(entitlements.json()).toContainEqual(expect.objectContaining({orderId:pending.id}));
      const otherMemberships=await app.inject({method:"GET",url:"/api/v1/me/memberships",headers:otherHeaders});
      expect(otherMemberships.statusCode).toBe(200);
      expect(otherMemberships.json()).toEqual([]);
    } finally {await app.close();}
  },30_000);
});
