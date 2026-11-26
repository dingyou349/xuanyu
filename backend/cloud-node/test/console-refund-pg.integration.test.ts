import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createHeaderPrincipalResolver, type Principal } from '../src/auth/principal.js';
import { hashPassword } from '../src/auth/password.js';
import { createPersistentAuthRuntime } from '../src/auth/persistent.js';
import { createConsoleRefunds } from '../src/console/refunds.js';
import { createConsoleServer } from '../src/console/server.js';
import { apiErrors } from '../src/errors.js';
import { createPersistentOrderRuntime } from '../src/orders/persistent.js';
import type { PaymentProviderPort } from '../src/orders/providers.js';
import type { Confirmation } from '../src/payments/types.js';
import type { OrderRow } from '../src/repos/orders.js';
import type { PgDriver, PgTransactionalDriver } from '../src/repos/pg/driver.js';
import { createNodePgDriver } from '../src/repos/pg/nodeDriver.js';

const databaseUrl = process.env.HOROSA_TEST_PG_URL;
const suite = databaseUrl ? describe : describe.skip;

suite('console refund commands with PostgreSQL', () => {
  const pool = new pg.Pool({ connectionString: databaseUrl, user: process.env.HOROSA_TEST_PG_USER,
    password: process.env.HOROSA_TEST_PG_PASSWORD, max: 10 });
  const driver = createNodePgDriver(pool);
  const resolver = createHeaderPrincipalResolver();
  let user: Principal;
  let admin: Principal;
  let disabled: Principal;
  let productId: string;
  let userIds: string[];
  let orderIds: string[];
  let refund: (order: OrderRow) => Promise<Confirmation>;
  let calls: string[];

  function notice(order: { readonly id: string; readonly amountFen: number }, isRefund = false): Confirmation {
    return { provider: 'wechat', orderId: order.id, transactionId: `trade-${order.id}`, appId: 'test-app',
      merchantId: 'test-merchant', amountFen: order.amountFen, currency: 'CNY', state: 'SUCCESS', refund: isRefund };
  }
  const providers: PaymentProviderPort = {
    require(provider) { if (provider === null) throw apiErrors.paymentNotConfigured(); },
    setting(_provider, key) { return key === 'app-id' ? 'test-app' : key === 'merchant-id' ? 'test-merchant' : ''; },
    async pay() { return { codeUrl: 'test://prepay' }; },
    async sync(order) { return notice(order); },
    async refund(order) { calls.push(order.id); return refund(order); },
  };
  function orders(testDriver: PgTransactionalDriver = driver) {
    return createPersistentOrderRuntime({ driver: testDriver, providers, resolvePrincipal: resolver,
      now: () => new Date('2026-11-12T10:00:00Z') });
  }
  function command(key = 'refund-key') { return { userId: admin.userId, requestId: 'request-1', idempotencyKey: key }; }
  function body(expectedVersion: number) { return { expectedVersion, reason: 'Duplicate charge' }; }
  async function account(role: 'USER' | 'ADMIN', status = 'ACTIVE'): Promise<Principal> {
    const id = randomUUID(); userIds.push(id);
    await pool.query("INSERT INTO accounts (id, created_at, email, password_hash, display_name, role, status) VALUES ($1, now(), $2, 'fixture', 'Fixture', $3, $4)",
      [id, `${id}@example.test`, role, status]);
    return { userId: id, role };
  }
  async function paid(current = orders()) {
    const order = await current.service.create(user, { productId }); orderIds.push(order.id);
    await current.service.payOrder(user, order.id, { provider: 'wechat', scene: 'native' }, '127.0.0.1');
    await current.sink.confirm(notice(order));
    return (await current.stores.orders.findById(order.id))!;
  }
  async function audit(orderId: string) {
    return (await pool.query('SELECT actor_id,action,target_id,reason,request_id,before_json,after_json FROM admin_audit_events WHERE target_id=$1 ORDER BY created_at,id', [orderId])).rows;
  }
  async function commandRows() {
    return (await pool.query('SELECT actor_id,idempotency_key,request_hash,response_json FROM admin_commands WHERE actor_id=$1', [admin.userId])).rows;
  }
  async function revoked(orderId: string): Promise<boolean> {
    return (await pool.query('SELECT revoked FROM entitlements WHERE order_id=$1', [orderId])).rows[0].revoked;
  }
  beforeEach(async () => {
    userIds = []; orderIds = []; calls = []; productId = randomUUID();
    refund = async order => notice(order, true);
    user = await account('USER'); admin = await account('ADMIN'); disabled = await account('ADMIN', 'DISABLED');
    await pool.query("INSERT INTO products (id, created_at, name, description, amount_fen, duration_days, enabled) VALUES ($1, now(), 'Fixture plan', 'Synthetic', 9900, 30, true)", [productId]);
  });
  afterEach(async () => {
    for (const id of orderIds) {
      await pool.query('DELETE FROM admin_audit_events WHERE target_id=$1', [id]);
      await pool.query('DELETE FROM audits WHERE target=$1', [id]);
      await pool.query('DELETE FROM entitlements WHERE order_id=$1', [id]);
      await pool.query('DELETE FROM purchase_orders WHERE id=$1', [id]);
    }
    for (const id of userIds) {
      await pool.query('DELETE FROM admin_commands WHERE actor_id=$1', [id]);
      await pool.query('DELETE FROM admin_console_sessions WHERE user_id=$1', [id]);
      await pool.query('DELETE FROM sessions WHERE user_id=$1', [id]);
    }
    await pool.query('DELETE FROM products WHERE id=$1', [productId]);
    for (const id of userIds) await pool.query('DELETE FROM accounts WHERE id=$1', [id]);
  });
  afterAll(async () => pool.end());

  it('returns the complete order, audits the initiator, and replays a completed refund without calling the provider again', async () => {
    const current = orders(); const order = await paid(current);
    const service = createConsoleRefunds({ driver, orders: current });
    const result = await service.requestRefund(order.id, body(order.version), command());
    expect(result).toEqual({ id: order.id, userId: user.userId, userEmail: `${user.userId}@example.test`,
      productId, productName: 'Fixture plan', amountFen: 9900, durationDays: 30, status: 'REFUNDED',
      createdAt: expect.any(String), version: order.version + 2, refundRequested: true });
    expect(await revoked(order.id)).toBe(true);
    expect(await service.requestRefund(order.id, body(order.version), command())).toEqual(result);
    expect(calls).toEqual([order.id]);
    const events = await audit(order.id);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ actor_id: admin.userId, action: 'ORDER_REFUND_REQUESTED', target_id: order.id,
      reason: 'Duplicate charge', request_id: 'request-1', before_json: { status: 'PAID', refundRequested: false, version: order.version },
      after_json: { status: 'PAID', refundRequested: true, version: order.version + 1 } });
    const row = (await commandRows())[0];
    expect(row).toMatchObject({ actor_id: admin.userId, idempotency_key: 'refund-key', response_json: expect.any(Object) });
    expect(events[0].after_json).toMatchObject({ idempotencyKey: 'refund-key', requestHash: row.request_hash });
  });

  it('exposes refunds through an authenticated console session and requires an idempotency key', async () => {
    const current = orders(); const order = await paid(current);
    const password = 'Synthetic-console-fixture-Only9';
    await pool.query('UPDATE accounts SET password_hash=$2 WHERE id=$1', [admin.userId, await hashPassword(password, 4)]);
    const auth = createPersistentAuthRuntime({ driver, env: { HOROSA_JWT_SECRET: 'synthetic-fixture-not-a-deployment-key', HOROSA_BCRYPT_COST: '4' } });
    const app = await createConsoleServer({ driver, auth, orders: current, origins: ['http://127.0.0.1:5199'],
      authThrottle: { async check() {} } });
    try {
      const url = `/api/v1/admin/console/orders/${order.id}/refund`;
      const anonymous = await app.inject({ method: 'POST', url, payload: body(order.version), headers: { 'idempotency-key': 'key-1' } });
      expect(anonymous.statusCode).toBe(401);
      const login = await app.inject({ method: 'POST', url: '/api/v1/admin/console/session/login',
        payload: { email: `${admin.userId}@example.test`, password, platform: 'native' } });
      expect(login.statusCode).toBe(200);
      const authorization = `Bearer ${login.json().accessToken}`;
      const session = await app.inject({ url: '/api/v1/admin/console/session', headers: { authorization } });
      expect(session.json().capabilities).toContain('orders:refund');
      const noKey = await app.inject({ method: 'POST', url, payload: body(order.version), headers: { authorization } });
      expect(noKey.statusCode).toBe(400);
      const forged = await app.inject({ method: 'POST', url, payload: body(order.version),
        headers: { authorization, origin: 'https://evil.invalid', 'idempotency-key': 'key-1' } });
      expect(forged.statusCode).toBe(403);
      expect(calls).toEqual([]);
      const request = () => app.inject({ method: 'POST', url, payload: body(order.version), headers: { authorization, 'idempotency-key': 'key-1' } });
      const accepted = await request();
      expect(accepted.statusCode).toBe(200);
      expect(accepted.json()).toMatchObject({ id: order.id, userId: user.userId, status: 'REFUNDED', refundRequested: true });
      expect((await request()).json()).toEqual(accepted.json());
      expect(calls).toEqual([order.id]);
      await pool.query("UPDATE accounts SET status='DISABLED' WHERE id=$1", [admin.userId]);
      expect((await request()).statusCode).toBe(401);
    } finally { await app.close(); }
  });

  it('replays the current confirmed order after an initially processing refund receives a callback', async () => {
    const current = orders(); const order = await paid(current);
    refund = async requested => ({ ...notice(requested, true), state: 'PROCESSING' });
    const service = createConsoleRefunds({ driver, orders: current });
    expect(await service.requestRefund(order.id, body(order.version), command())).toMatchObject({ status: 'PAID', refundRequested: true });
    expect(await revoked(order.id)).toBe(false);
    await current.sink.confirm(notice(order, true));
    expect(await service.requestRefund(order.id, body(order.version), command())).toMatchObject({ status: 'REFUNDED', refundRequested: true });
    expect(calls).toEqual([order.id]);
  });

  it('keeps an uncertain intent after a lost response and observes the successful callback on replay', async () => {
    const current = orders(); const order = await paid(current);
    refund = async () => { throw new Error('provider accepted, response lost'); };
    const service = createConsoleRefunds({ driver, orders: current });
    await expect(service.requestRefund(order.id, body(order.version), command())).rejects.toThrow('provider accepted, response lost');
    expect(await current.stores.orders.findById(order.id)).toMatchObject({ status: 'PAID', refundRequested: true });
    expect((await commandRows())[0].response_json).toBeNull();
    expect(await audit(order.id)).toHaveLength(1);
    await current.sink.confirm(notice(order, true));
    expect(await service.requestRefund(order.id, body(order.version), command())).toMatchObject({ status: 'REFUNDED' });
    expect(calls).toEqual([order.id]);
  });

  it('retries a pending command with the same intent and same key after a lost response', async () => {
    const current = orders(); const order = await paid(current);
    refund = async () => { throw new Error('provider accepted, response lost'); };
    const service = createConsoleRefunds({ driver, orders: current });
    await expect(service.requestRefund(order.id, body(order.version), command())).rejects.toThrow();
    refund = async requested => notice(requested, true);
    expect(await service.requestRefund(order.id, body(order.version), command())).toMatchObject({ status: 'REFUNDED' });
    expect(calls).toEqual([order.id, order.id]);
    expect(await audit(order.id)).toHaveLength(1);
  });

  it('rejects stale versions and changed payloads for an existing key', async () => {
    const current = orders(); const order = await paid(current);
    const service = createConsoleRefunds({ driver, orders: current });
    await expect(service.requestRefund(order.id, body(order.version - 1), command('stale'))).rejects.toMatchObject({ status: 409 });
    expect(calls).toEqual([]);
    refund = async () => { throw new Error('uncertain'); };
    await expect(service.requestRefund(order.id, body(order.version), command())).rejects.toThrow('uncertain');
    await expect(service.requestRefund(order.id, { ...body(order.version), reason: 'Changed reason' }, command())).rejects.toMatchObject({ status: 409 });
    await expect(service.requestRefund(order.id, body(order.version), command('new-key'))).rejects.toMatchObject({ status: 409 });
    expect(calls).toEqual([order.id]);
    expect(await audit(order.id)).toHaveLength(1);
  });

  it('resumes an uncertain intent with a new key, current version, and auditable reason after restart', async () => {
    const current = orders(); const order = await paid(current);
    refund = async () => { throw new Error('provider accepted, response lost'); };
    await expect(createConsoleRefunds({ driver, orders: current }).requestRefund(order.id, body(order.version), command())).rejects.toThrow('provider accepted, response lost');
    const pending = (await current.stores.orders.findById(order.id))!;
    const restarted = createConsoleRefunds({ driver, orders: orders() });
    await expect(restarted.requestRefund(order.id, body(order.version), command('after-restart'))).rejects.toMatchObject({ status: 409 });
    refund = async requested => notice(requested, true);
    const resumed = await restarted.requestRefund(order.id, { expectedVersion: pending.version, reason: 'Resume after restart' }, command('after-restart'));
    expect(resumed).toMatchObject({ status: 'REFUNDED', refundRequested: true });
    expect(calls).toEqual([order.id, order.id]);
    const events = await audit(order.id);
    expect(events.map(row => row.action).sort()).toEqual(['ORDER_REFUND_REQUESTED', 'REFUND_RETRIED'].sort());
    const retry = events.find(row => row.action === 'REFUND_RETRIED');
    const retryCommand = (await commandRows()).find(row => row.idempotency_key === 'after-restart');
    expect(retry).toMatchObject({ actor_id: admin.userId, reason: 'Resume after restart',
      before_json: { status: 'PAID', refundRequested: true, version: pending.version },
      after_json: { status: 'PAID', refundRequested: true, version: pending.version,
        idempotencyKey: 'after-restart', requestHash: retryCommand.request_hash } });
    expect((await pool.query("SELECT action FROM audits WHERE target=$1 AND action='REFUND_REQUESTED'", [order.id])).rows).toHaveLength(1);
    expect(await restarted.requestRefund(order.id, body(order.version), command())).toMatchObject({ status: 'REFUNDED' });
    expect(calls).toEqual([order.id, order.id]);
  });

  it('rechecks active administrator status under lock before writing an intent', async () => {
    const current = orders(); const order = await paid(current);
    const service = createConsoleRefunds({ driver, orders: current });
    for (const principal of [user, disabled]) {
      await expect(service.requestRefund(order.id, body(order.version), { ...command(), userId: principal.userId })).rejects.toMatchObject({ status: 403 });
    }
    expect(calls).toEqual([]);
    expect(await current.stores.orders.findById(order.id)).toMatchObject({ status: 'PAID', refundRequested: false });
    expect(await audit(order.id)).toHaveLength(0);
  });

  it('does not persist a command or call the channel when payment configuration is missing', async () => {
    const current = orders(); const order = await paid(current);
    const unavailable = createPersistentOrderRuntime({ driver, resolvePrincipal: resolver,
      providers: { ...providers, require() { throw apiErrors.paymentNotConfigured(); } } });
    await expect(createConsoleRefunds({ driver, orders: unavailable }).requestRefund(order.id, body(order.version), command()))
      .rejects.toMatchObject({ status: 503, code: 'PAYMENT_NOT_CONFIGURED' });
    expect(calls).toEqual([]);
    expect(await current.stores.orders.findById(order.id)).toMatchObject({ status: 'PAID', refundRequested: false, version: order.version });
    expect(await commandRows()).toHaveLength(0);
    expect(await audit(order.id)).toHaveLength(0);
  });

  it('coalesces concurrent same-key commands into one durable intent and audit', async () => {
    const current = orders(); const order = await paid(current);
    let release!: () => void;
    const bothStarted = new Promise<void>(resolve => { release = resolve; });
    refund = async requested => {
      if (calls.length === 2) release();
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([bothStarted, new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('concurrent provider call blocked')), 3000);
        })]);
      } finally { if (timer !== undefined) clearTimeout(timer); }
      return { ...notice(requested, true), state: 'PROCESSING' };
    };
    const service = createConsoleRefunds({ driver, orders: current });
    const results = await Promise.all([
      service.requestRefund(order.id, body(order.version), command()),
      createConsoleRefunds({ driver, orders: orders() }).requestRefund(order.id, body(order.version), command()),
    ]);
    expect(results).toEqual([expect.objectContaining({ status: 'PAID', refundRequested: true }),
      expect.objectContaining({ status: 'PAID', refundRequested: true })]);
    expect(calls).toEqual([order.id, order.id]);
    expect(await audit(order.id)).toHaveLength(1);
    expect(await commandRows()).toHaveLength(1);
    expect((await current.stores.orders.findById(order.id))?.version).toBe(order.version + 1);
    await service.requestRefund(order.id, body(order.version), command());
    expect(calls).toEqual([order.id, order.id]);
  });

  it('rejects malformed refund commands before writing state', async () => {
    const current = orders(); const order = await paid(current);
    const service = createConsoleRefunds({ driver, orders: current });
    for (const invalid of [{ expectedVersion: -1, reason: 'valid reason' }, { expectedVersion: order.version, reason: 'x' },
      { expectedVersion: order.version, reason: 'valid reason', amountFen: 1 }, { expectedVersion: 1.5, reason: 'valid reason' }]) {
      await expect(service.requestRefund(order.id, invalid, command())).rejects.toMatchObject({ status: 400 });
    }
    await expect(service.requestRefund(order.id, body(order.version), command('bad key'))).rejects.toMatchObject({ status: 400 });
    expect(calls).toEqual([]);
    expect(await commandRows()).toHaveLength(0);
    expect(await audit(order.id)).toHaveLength(0);
  });

  it('rolls back the whole intent and skips the provider when the console audit fails', async () => {
    const current = orders(); const order = await paid(current);
    const failing: PgTransactionalDriver = {
      query: statement => driver.query(statement),
      withTransaction<T>(work: (transaction: PgDriver) => Promise<T>): Promise<T> {
        return driver.withTransaction(transaction => work({ query: statement => statement.text.includes('INSERT INTO admin_audit_events')
          ? Promise.reject(new Error('synthetic console audit failure')) : transaction.query(statement) }));
      },
    };
    const service = createConsoleRefunds({ driver: failing, orders: orders(failing) });
    await expect(service.requestRefund(order.id, body(order.version), command())).rejects.toThrow('synthetic console audit failure');
    expect(calls).toEqual([]);
    expect(await current.stores.orders.findById(order.id)).toMatchObject({ status: 'PAID', refundRequested: false, version: order.version });
    expect(await audit(order.id)).toHaveLength(0);
    expect(await commandRows()).toHaveLength(0);
  });

  it('finishes a pending command after a callback wins the race before provider invocation', async () => {
    const current = orders(); const order = await paid(current);
    const raced = { ...current, service: { ...current.service, async refundOrder(principal: Principal, id: string) {
      await current.sink.confirm(notice(order, true));
      return current.service.refundOrder(principal, id);
    } } };
    const service = createConsoleRefunds({ driver, orders: raced });
    expect(await service.requestRefund(order.id, body(order.version), command())).toMatchObject({ status: 'REFUNDED' });
    expect(calls).toEqual([]);
  });

  it('recovers after the provider confirms but the command response cannot be stored', async () => {
    const current = orders(); const order = await paid(current);
    const failing: PgTransactionalDriver = {
      query: statement => driver.query(statement),
      withTransaction<T>(work: (transaction: PgDriver) => Promise<T>): Promise<T> {
        return driver.withTransaction(transaction => work({ query: statement => statement.text.startsWith('UPDATE admin_commands SET response_json')
          ? Promise.reject(new Error('synthetic command completion failure')) : transaction.query(statement) }));
      },
    };
    await expect(createConsoleRefunds({ driver: failing, orders: orders(failing) }).requestRefund(order.id, body(order.version), command()))
      .rejects.toThrow('synthetic command completion failure');
    expect(await current.stores.orders.findById(order.id)).toMatchObject({ status: 'REFUNDED', refundRequested: true });
    expect((await commandRows())[0].response_json).toBeNull();
    expect(await createConsoleRefunds({ driver, orders: current }).requestRefund(order.id, body(order.version), command())).toMatchObject({ status: 'REFUNDED' });
    expect(calls).toEqual([order.id]);
  });
});
