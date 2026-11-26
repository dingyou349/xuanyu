import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { createNodePgDriver } from '../src/repos/pg/nodeDriver.js';
import { createPersistentAuthRuntime } from '../src/auth/persistent.js';
import { hashPassword, verifyAccountPassword } from '../src/auth/password.js';
import { createConsoleServer } from '../src/console/server.js';
import { migrateConsoleDatabase } from '../src/console/cli.js';
import type { PgTransactionalDriver } from '../src/repos/pg/driver.js';

const address = process.env.HOROSA_TEST_PG_URL;
const suite = address ? describe : describe.skip;
const ORIGIN = 'http://127.0.0.1:5199';
const CURRENT = 'Synthetic-current-passphrase';
const NEXT = 'Synthetic12!';
const path = '/api/v1/admin/console/session/password';

suite('self-service console password changes', () => {
  const url = new URL(address ?? 'postgresql://horosa_test@127.0.0.1:55433/horosa_test_password');
  const pool = new pg.Pool({ host: url.hostname, port: Number(url.port || 5432), database: url.pathname.slice(1), user: process.env.HOROSA_TEST_PG_USER ?? url.username, password: process.env.HOROSA_TEST_PG_PASSWORD ?? '', max: 8 });
  const driver = createNodePgDriver(pool);
  const auth = createPersistentAuthRuntime({ driver, env: { HOROSA_JWT_SECRET: 'synthetic-password-tests-not-a-deployment-key', HOROSA_BCRYPT_COST: '4' } });
  const owners: string[] = [];
  const authThrottle = { check: async () => {} };
  let app: FastifyInstance;
  async function fixture(role = 'ADMIN', platform = 'native') {
    const owner = await auth.users.insert({ email: `${randomUUID()}@example.invalid`, displayName: 'Synthetic password test', role, passwordHash: await hashPassword(CURRENT, 4) });
    owners.push(owner.id);
    const response = await app.inject({ method: 'POST', url: '/api/v1/admin/console/session/login', headers: platform === 'web' ? { origin: ORIGIN } : {}, payload: { email: owner.email, password: CURRENT, platform } });
    return { owner, token: response.statusCode === 200 ? response.json().accessToken as string : '', cookie: String(response.headers['set-cookie'] ?? '').split(';')[0] };
  }
  const change = (token: string, currentPassword = CURRENT, newPassword = NEXT, extra: Record<string, unknown> = {}) => app.inject({ method: 'POST', url: path, headers: { authorization: `Bearer ${token}`, origin: ORIGIN }, payload: { currentPassword, newPassword, ...extra } });
  beforeAll(async () => {
    if (!/^horosa_test_password(?:_[a-z0-9]+)?$/.test(url.pathname.slice(1))) throw new Error('Use a dedicated password integration database');
    await migrateConsoleDatabase({ pool, allowBootstrap: true });
    app = await createConsoleServer({ driver, auth, authThrottle, origins: [ORIGIN] });
  });
  afterAll(async () => {
    if (app) await app.close();
    for (const id of owners) {
      await pool.query('DELETE FROM admin_audit_events WHERE actor_id=$1 OR target_id=$1', [id]);
      await pool.query('DELETE FROM admin_console_sessions WHERE user_id=$1', [id]);
      await pool.query('DELETE FROM sessions WHERE user_id=$1', [id]);
      await pool.query('DELETE FROM accounts WHERE id=$1', [id]);
    }
    await pool.end();
  });

  it('requires an active own admin session and trusted web origin', async () => {
    const { token } = await fixture('ADMIN', 'web');
    expect((await change('')).statusCode).toBe(401);
    for (const headers of [{ authorization: `Bearer ${token}` }, { authorization: `Bearer ${token}`, origin: 'https://other.invalid' }]) {
      expect((await app.inject({ method: 'POST', url: path, headers, payload: { currentPassword: CURRENT, newPassword: NEXT } })).statusCode).toBe(403);
    }
  });

  it('rejects incorrect current passwords without changing credentials, sessions or audit', async () => {
    const { owner, token } = await fixture();
    const response = await change(token, 'Unrelated-synthetic-value');
    expect(response.statusCode).toBe(400);
    expect(response.json().code).toBe('CURRENT_PASSWORD_INVALID');
    expect(await verifyAccountPassword(CURRENT, (await auth.users.findById(owner.id))?.passwordHash)).toBe(true);
    expect((await app.inject({ url: '/api/v1/admin/console/session', headers: { authorization: `Bearer ${token}` } })).statusCode).toBe(200);
    expect((await pool.query("SELECT count(*)::int AS count FROM admin_audit_events WHERE actor_id=$1 AND action='PASSWORD_CHANGED'", [owner.id])).rows[0].count).toBe(0);
  });

  it('rejects short, overlong UTF-8, unchanged and foreign-account input', async () => {
    const { token } = await fixture();
    for (const newPassword of ['Synthetic12', '界'.repeat(25), CURRENT]) expect((await change(token, CURRENT, newPassword)).statusCode).toBe(400);
    expect((await change(token, CURRENT, NEXT, { userId: randomUUID() })).statusCode).toBe(400);
  });

  it('atomically changes the shared account, revokes all session types and records no credentials', async () => {
    const { owner, token } = await fixture();
    const second = await app.inject({ method: 'POST', url: '/api/v1/admin/console/session/login', payload: { email: owner.email, password: CURRENT, platform: 'native' } });
    const legacy = await auth.service.login({ email: owner.email, password: CURRENT }, '127.0.0.1');
    const response = await change(token);
    expect(response.statusCode).toBe(200);
    expect(response.json().ok).toBe(true);
    expect(response.body.includes(CURRENT) || response.body.includes(NEXT) || response.body.includes('hash')).toBe(false);
    expect(await verifyAccountPassword(NEXT, (await auth.users.findById(owner.id))?.passwordHash)).toBe(true);
    for (const access of [token, second.json().accessToken]) expect((await app.inject({ url: '/api/v1/admin/console/session', headers: { authorization: `Bearer ${access}` } })).statusCode).toBe(401);
    await expect(auth.service.authenticate(`Bearer ${legacy.accessToken}`)).rejects.toMatchObject({ status: 401 });
    await expect(auth.service.refresh({ refreshToken: legacy.refreshToken })).rejects.toMatchObject({ status: 401 });
    const audits = await pool.query("SELECT before_json,after_json,reason FROM admin_audit_events WHERE actor_id=$1 AND action='PASSWORD_CHANGED'", [owner.id]);
    expect(audits.rowCount).toBe(1);
    expect(JSON.stringify(audits.rows).includes(CURRENT) || JSON.stringify(audits.rows).includes(NEXT) || JSON.stringify(audits.rows).includes('password_hash')).toBe(false);
    for (const [password, expected] of [[CURRENT, 401], [NEXT, 200]] as const) expect((await app.inject({ method: 'POST', url: '/api/v1/admin/console/session/login', payload: { email: owner.email, password, platform: 'native' } })).statusCode).toBe(expected);
  });

  it('clears the refresh cookie after a successful web password change', async () => {
    const { token, cookie } = await fixture('ADMIN', 'web');
    const response = await change(token);
    expect(response.statusCode).toBe(200);
    expect(response.headers['set-cookie']).toContain('Max-Age=0');
    expect((await app.inject({ method: 'POST', url: '/api/v1/admin/console/session/refresh', headers: { origin: ORIGIN, cookie }, payload: { platform: 'web' } })).statusCode).toBe(401);
  });

  it('allows only one concurrent password mutation from the same old credentials', async () => {
    const { owner, token } = await fixture();
    const responses = await Promise.all([change(token), change(token, CURRENT, 'Other-synthetic-next-passphrase')]);
    expect(responses.filter(response => response.statusCode === 200)).toHaveLength(1);
    expect(responses.filter(response => [401, 409].includes(response.statusCode) || (response.statusCode===400 && response.json().code==='CURRENT_PASSWORD_INVALID'))).toHaveLength(1);
    expect((await pool.query("SELECT count(*)::int AS count FROM admin_audit_events WHERE actor_id=$1 AND action='PASSWORD_CHANGED'", [owner.id])).rows[0].count).toBe(1);
  });

  it('rolls back the password and revocations if the audit cannot be committed', async () => {
    const { owner, token } = await fixture();
    const failingDriver: PgTransactionalDriver = { query: driver.query, withTransaction: work => driver.withTransaction(tx => work({ query: statement => { if (statement.text.includes('INSERT INTO admin_audit_events')) throw new Error('Synthetic audit storage failure'); return tx.query(statement); } })) };
    const failing = await createConsoleServer({ driver: failingDriver, auth, authThrottle, origins: [ORIGIN] });
    try {
      const response = await failing.inject({ method: 'POST', url: path, headers: { authorization: `Bearer ${token}`, origin: ORIGIN }, payload: { currentPassword: CURRENT, newPassword: NEXT } });
      expect(response.statusCode).toBe(500);
      expect(await verifyAccountPassword(CURRENT, (await auth.users.findById(owner.id))?.passwordHash)).toBe(true);
      expect((await app.inject({ url: '/api/v1/admin/console/session', headers: { authorization: `Bearer ${token}` } })).statusCode).toBe(200);
    } finally { await failing.close(); }
  });

  it('rejects a business login that verified the old password before a concurrent password change', async () => {
    const { owner, token } = await fixture();
    let arrived!:()=>void, release!:()=>void;
    const reached = new Promise<void>(resolve => { arrived=resolve; }), resumed = new Promise<void>(resolve => { release=resolve; });
    let waiting = true;
    const delayedDriver: PgTransactionalDriver = { query: driver.query, withTransaction: work => driver.withTransaction(tx => work({ query: async statement => {
      if(waiting && statement.text.includes('FROM accounts') && statement.text.includes('FOR UPDATE')) { waiting=false; arrived(); await resumed; }
      return tx.query(statement);
    } })) };
    const delayed = createPersistentAuthRuntime({ driver: delayedDriver, env: { HOROSA_JWT_SECRET: 'synthetic-stale-issuance-tests-not-a-deployment-key', HOROSA_BCRYPT_COST: '4' } });
    const issued = delayed.service.login({ email: owner.email, password: CURRENT }, '127.0.0.1');
    const outcome = issued.then(()=>({accepted:true}),()=>({accepted:false}));
    try {
      await reached;
      expect((await change(token)).statusCode).toBe(200);
    } finally { release(); }
    expect((await outcome).accepted).toBe(false);
    expect((await pool.query('SELECT count(*)::int AS count FROM sessions WHERE user_id=$1 AND revoked=false',[owner.id])).rows[0].count).toBe(0);
  });
});
