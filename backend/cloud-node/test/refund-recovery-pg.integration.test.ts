import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";

import { createHeaderPrincipalResolver, type Principal } from "../src/auth/principal.js";
import { apiErrors } from "../src/errors.js";
import { createPersistentOrderRuntime } from "../src/orders/persistent.js";
import { createConfiguredProviderPort, type PaymentProviderPort } from "../src/orders/providers.js";
import type { HttpRequestSpec } from "../src/payments/outbound/transport.js";
import type { Confirmation } from "../src/payments/types.js";
import type { OrderRow } from "../src/repos/orders.js";
import { type PgDriver, type PgTransactionalDriver } from "../src/repos/pg/driver.js";
import { createNodePgDriver } from "../src/repos/pg/nodeDriver.js";
import { loadParityFixtures, paymentsSettingsFor } from "./payments-fixtures.js";

const databaseUrl = process.env.HOROSA_TEST_PG_URL;
const suite = databaseUrl ? describe : describe.skip;

suite("durable refund recovery with PostgreSQL", () => {
  const pool = new pg.Pool({ connectionString: databaseUrl, user: process.env.HOROSA_TEST_PG_USER,
    password: process.env.HOROSA_TEST_PG_PASSWORD, max: 10 });
  const driver = createNodePgDriver(pool);
  const resolver = createHeaderPrincipalResolver();
  let user: Principal;
  let admin: Principal;
  let productId: string;
  let userIds: string[];
  let orderIds: string[];
  let refund: (order: OrderRow) => Promise<Confirmation>;
  let requireProvider: PaymentProviderPort["require"];

  function confirmation(order: { readonly id: string; readonly amountFen: number }, isRefund = false): Confirmation {
    return { provider: "wechat", orderId: order.id, transactionId: `trade-${order.id}`,
      appId: "test-app", merchantId: "test-merchant", amountFen: order.amountFen,
      currency: "CNY", state: "SUCCESS", refund: isRefund };
  }

  const providers: PaymentProviderPort = {
    require(provider) { requireProvider(provider); },
    setting(_provider, key) { return key === "app-id" ? "test-app" : key === "merchant-id" ? "test-merchant" : ""; },
    async pay() { return { codeUrl: "test://prepay" }; },
    async sync(order) { return confirmation(order); },
    async refund(order) { return refund(order); },
  };

  function runtime(testDriver: PgTransactionalDriver = driver) {
    return createPersistentOrderRuntime({ driver: testDriver, providers, resolvePrincipal: resolver,
      now: () => new Date("2026-11-12T10:00:00Z") });
  }

  async function account(role: "USER" | "ADMIN"): Promise<Principal> {
    const id = randomUUID();
    userIds.push(id);
    await pool.query("INSERT INTO accounts (id, created_at, email, password_hash, display_name, role, status) VALUES ($1, now(), $2, 'fixture', 'Fixture', $3, 'ACTIVE')",
      [id, `${id}@example.test`, role]);
    return { userId: id, role };
  }

  async function paidOrder(current = runtime(), provider: "wechat" | "alipay" = "wechat") {
    const order = await current.service.create(user, { productId });
    orderIds.push(order.id);
    await current.service.payOrder(user, order.id, { provider, scene: "native" }, "127.0.0.1");
    await current.sink.confirm({ ...confirmation(order), provider, state: provider === "alipay" ? "TRADE_SUCCESS" : "SUCCESS" });
    return order;
  }

  async function audits(orderId: string) {
    return (await pool.query("SELECT action, actor FROM audits WHERE target = $1 ORDER BY action", [orderId])).rows;
  }

  async function entitlement(orderId: string) {
    return (await pool.query("SELECT starts_at, expires_at, revoked FROM entitlements WHERE order_id = $1", [orderId])).rows[0];
  }

  beforeEach(async () => {
    userIds = []; orderIds = []; productId = randomUUID();
    refund = async order => confirmation(order, true);
    requireProvider = provider => { if (provider === null) throw apiErrors.paymentNotConfigured(); };
    user = await account("USER"); admin = await account("ADMIN");
    await pool.query("INSERT INTO products (id, created_at, name, description, amount_fen, duration_days, enabled) VALUES ($1, now(), 'Fixture plan', 'Synthetic', 9900, 30, true)", [productId]);
  });

  afterEach(async () => {
    for (const id of orderIds) {
      await pool.query("DELETE FROM audits WHERE target = $1", [id]);
      await pool.query("DELETE FROM entitlements WHERE order_id = $1", [id]);
      await pool.query("DELETE FROM purchase_orders WHERE id = $1", [id]);
    }
    await pool.query("DELETE FROM products WHERE id = $1", [productId]);
    for (const id of userIds) await pool.query("DELETE FROM accounts WHERE id = $1", [id]);
  });
  afterAll(async () => pool.end());

  it("commits the refund intent before a lost provider response so a later callback can finish it", async () => {
    const current = runtime();
    const first = await paidOrder(current);
    const second = await paidOrder(current);
    const secondInterval = await entitlement(second.id);
    let intentVisibleToAnotherConnection = false;
    refund = async order => {
      const observed = await pool.query("SELECT refund_requested FROM purchase_orders WHERE id = $1", [order.id]);
      intentVisibleToAnotherConnection = observed.rows[0].refund_requested;
      throw new Error("provider accepted, response lost");
    };

    await expect(current.service.refundOrder(admin, first.id)).rejects.toThrow("provider accepted, response lost");
    expect(intentVisibleToAnotherConnection).toBe(true);
    expect(await current.stores.orders.findById(first.id)).toMatchObject({ status: "PAID", refundRequested: true });
    expect((await entitlement(first.id)).revoked).toBe(false);
    const restarted = runtime();
    await expect(restarted.sink.confirm({ ...confirmation(first, true), amountFen: 1 })).rejects.toMatchObject({ code: "PAYMENT_VERIFICATION_FAILED" });
    await expect(restarted.sink.confirm(confirmation(second, true))).rejects.toMatchObject({ code: "PAYMENT_VERIFICATION_FAILED" });
    await restarted.sink.confirm(confirmation(first, true));
    await restarted.sink.confirm(confirmation(first, true));
    expect(await restarted.stores.orders.findById(first.id)).toMatchObject({ status: "REFUNDED", refundRequested: true });
    expect((await entitlement(first.id)).revoked).toBe(true);
    expect(await entitlement(second.id)).toEqual(secondInterval);
    expect((await audits(first.id)).map(row => row.action)).toEqual(["ENTITLEMENT_GRANTED", "REFUND_CONFIRMED", "REFUND_REQUESTED"]);
  });

  it("retains one intent after a confirmation transaction fails and retries the same order", async () => {
    const normal = runtime();
    const order = await paidOrder(normal);
    const attempts: string[] = [];
    refund = async requested => { attempts.push(requested.id); return confirmation(requested, true); };
    const failing: PgTransactionalDriver = {
      query: statement => driver.query(statement),
      withTransaction<T>(work: (transaction: PgDriver) => Promise<T>): Promise<T> {
        return driver.withTransaction(transaction => work({ query: statement =>
          statement.text.startsWith("INSERT INTO audits") && statement.values?.[3] === "REFUND_CONFIRMED"
            ? Promise.reject(new Error("synthetic confirmation failure")) : transaction.query(statement) }));
      },
    };

    await expect(runtime(failing).service.refundOrder(admin, order.id)).rejects.toThrow("synthetic confirmation failure");
    const pending = await normal.stores.orders.findById(order.id);
    expect(pending).toMatchObject({ status: "PAID", refundRequested: true });
    expect((await entitlement(order.id)).revoked).toBe(false);
    expect((await audits(order.id)).map(row => row.action)).toEqual(["ENTITLEMENT_GRANTED", "REFUND_REQUESTED"]);
    expect((await runtime().service.refundOrder(admin, order.id)).status).toBe("REFUNDED");
    expect(attempts).toEqual([order.id, order.id]);
    expect((await audits(order.id)).map(row => row.action)).toEqual(["ENTITLEMENT_GRANTED", "REFUND_CONFIRMED", "REFUND_REQUESTED"]);
    expect((await entitlement(order.id)).revoked).toBe(true);
  });

  it("allows the verified callback to complete while the provider call is still running", async () => {
    const current = runtime();
    const order = await paidOrder(current);
    refund = async requested => {
      const callback = Promise.resolve(current.sink.confirm(confirmation(requested, true)));
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([callback, new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error("callback blocked behind refund transaction")), 3000);
        })]);
      } finally {
        if (timer !== undefined) clearTimeout(timer);
        void callback.catch(() => undefined);
      }
      return confirmation(requested, true);
    };
    expect((await current.service.refundOrder(admin, order.id)).status).toBe("REFUNDED");
    expect((await audits(order.id)).map(row => row.action)).toEqual(["ENTITLEMENT_GRANTED", "REFUND_CONFIRMED", "REFUND_REQUESTED"]);
  });

  it("validates every refund response and leaves the confirmed rights untouched on mismatch", async () => {
    const current = runtime();
    const order = await paidOrder(current);
    const good = confirmation(order, true);
    for (const invalid of [
      { orderId: randomUUID() }, { provider: "alipay" as const }, { appId: "wrong" }, { merchantId: "wrong" },
      { amountFen: 1 }, { currency: "USD" }, { transactionId: " " }, { transactionId: "another-trade" },
      { state: "UNEXPECTED" }, { refund: false },
    ]) {
      refund = async () => ({ ...good, ...invalid });
      await expect(current.service.refundOrder(admin, order.id)).rejects.toMatchObject({ code: "PAYMENT_VERIFICATION_FAILED" });
      expect(await current.stores.orders.findById(order.id)).toMatchObject({ status: "PAID", refundRequested: true });
      expect((await entitlement(order.id)).revoked).toBe(false);
    }
    expect((await audits(order.id)).map(row => row.action)).toEqual(["ENTITLEMENT_GRANTED", "REFUND_REQUESTED"]);
  });

  it("does not create an intent when the caller or channel configuration is invalid", async () => {
    const current = runtime();
    const order = await paidOrder(current);
    await expect(current.service.refundOrder(user, order.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    requireProvider = () => { throw apiErrors.paymentNotConfigured(); };
    await expect(current.service.refundOrder(admin, order.id)).rejects.toMatchObject({ code: "PAYMENT_NOT_CONFIGURED" });
    expect(await current.stores.orders.findById(order.id)).toMatchObject({ status: "PAID", refundRequested: false });
    expect((await audits(order.id)).map(row => row.action)).toEqual(["ENTITLEMENT_GRANTED"]);
  });

  it("does not call the provider when the intent audit cannot be committed", async () => {
    const current = runtime();
    const order = await paidOrder(current);
    let calls = 0;
    refund = async requested => { calls += 1; return confirmation(requested, true); };
    const failing: PgTransactionalDriver = {
      query: statement => driver.query(statement),
      withTransaction<T>(work: (transaction: PgDriver) => Promise<T>): Promise<T> {
        return driver.withTransaction(transaction => work({ query: statement =>
          statement.text.startsWith("INSERT INTO audits") && statement.values?.[3] === "REFUND_REQUESTED"
            ? Promise.reject(new Error("synthetic intent audit failure")) : transaction.query(statement) }));
      },
    };
    await expect(runtime(failing).service.refundOrder(admin, order.id)).rejects.toThrow("synthetic intent audit failure");
    expect(calls).toBe(0);
    expect(await current.stores.orders.findById(order.id)).toMatchObject({ status: "PAID", refundRequested: false });
    expect((await entitlement(order.id)).revoked).toBe(false);
    expect((await audits(order.id)).map(row => row.action)).toEqual(["ENTITLEMENT_GRANTED"]);
  });

  it("shares a single durable intent across concurrent retries", async () => {
    const current = runtime();
    const order = await paidOrder(current);
    const attempts: string[] = [];
    let release!: () => void;
    const bothStarted = new Promise<void>(resolve => { release = resolve; });
    refund = async requested => {
      attempts.push(requested.id);
      if (attempts.length === 2) release();
      await bothStarted;
      return { ...confirmation(requested, true), state: "PROCESSING" };
    };
    const results = await Promise.all([current.service.refundOrder(admin, order.id), runtime().service.refundOrder(admin, order.id)]);
    expect(results.map(result => result.status)).toEqual(["PAID", "PAID"]);
    expect(attempts).toEqual([order.id, order.id]);
    expect((await audits(order.id)).map(row => row.action)).toEqual(["ENTITLEMENT_GRANTED", "REFUND_REQUESTED"]);
    expect((await current.stores.orders.findById(order.id))?.version).toBe(3);
    expect((await entitlement(order.id)).revoked).toBe(false);
  });

  it.each(["wechat", "alipay"] as const)("reuses the actual %s refund request number after an uncertain response", async provider => {
    const loaded = await loadParityFixtures();
    try {
      const order = await paidOrder(runtime(), provider);
      const requests: HttpRequestSpec[] = [];
      const configured = createConfiguredProviderPort(paymentsSettingsFor(loaded), {
        transport: { async send(request) { requests.push(request); throw new Error("synthetic lost response"); } },
      });
      const current = createPersistentOrderRuntime({ driver, providers: configured, resolvePrincipal: resolver });
      await expect(current.service.refundOrder(admin, order.id)).rejects.toThrow("synthetic lost response");
      await expect(runtimeWith(configured).service.refundOrder(admin, order.id)).rejects.toThrow("synthetic lost response");
      expect(requests).toHaveLength(2);
      const merchantOrder = order.id.replaceAll("-", "");
      if (provider === "wechat") {
        for (const request of requests) {
          expect(JSON.parse(request.body)).toMatchObject({ out_trade_no: merchantOrder, out_refund_no: `refund${merchantOrder}`,
            amount: { refund: 9900, total: 9900, currency: "CNY" } });
        }
      } else {
        for (const request of requests) {
          const form = new URLSearchParams(request.body);
          expect(form.get("method")).toBe("alipay.trade.refund");
          expect(JSON.parse(form.get("biz_content") ?? "null")).toEqual({ out_trade_no: merchantOrder,
            out_request_no: `refund${merchantOrder}`, refund_amount: "99.00" });
        }
      }
      expect((await audits(order.id)).map(row => row.action)).toEqual(["ENTITLEMENT_GRANTED", "REFUND_REQUESTED"]);
    } finally { loaded.cleanup(); }
  });

  function runtimeWith(configured: PaymentProviderPort) {
    return createPersistentOrderRuntime({ driver, providers: configured, resolvePrincipal: resolver });
  }
});
