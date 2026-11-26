import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { EmailCodeMessage } from '../src/auth/emailDelivery.js';
import { hashPassword } from '../src/auth/password.js';
import { createPersistentAuthRuntime } from '../src/auth/persistent.js';
import { migrateConsoleDatabase } from '../src/console/cli.js';
import { createConsoleServer } from '../src/console/server.js';
import { createNodePgDriver } from '../src/repos/pg/nodeDriver.js';

const database = process.env.HOROSA_CONSOLE_MFA_TEST_PG_URL;
const suite = database ? describe : describe.skip;
const origin = 'http://127.0.0.1:5199';
const base = '/api/v1/admin/console/session';
const password = 'Synthetic-console-mfa-only9';

suite('PostgreSQL console email verification', () => {
  const address = new URL(database ?? 'postgresql://horosa_test@127.0.0.1:55435/horosa_test_console_email_mfa');
  if (address.protocol !== 'postgresql:' || address.hostname !== '127.0.0.1' || address.port !== '55435' ||
      address.pathname !== '/horosa_test_console_email_mfa' || address.username !== 'horosa_test' || address.password || address.search || address.hash)
    throw new Error('Dedicated console email verification database required');
  const pool = new pg.Pool({ connectionString: address.toString() });
  const driver = createNodePgDriver(pool);
  const auth = createPersistentAuthRuntime({ driver, env: { HOROSA_JWT_SECRET: 'synthetic-fixture-not-a-deployment-key', HOROSA_BCRYPT_COST: '4' } });
  const messages: EmailCodeMessage[] = [];
  const apps: FastifyInstance[] = [];
  const accountIds: string[] = [];
  let app: FastifyInstance;
  let time = Date.now();
  let failDelivery = false;
  let attemptedDeliveries = 0;

  async function start(deliveryAvailable = true) {
    const instance = await createConsoleServer({ driver, auth, origins: [origin], secureCookies: true,
      now: () => new Date(time),
      emailMfa: deliveryAvailable ? { secret: 'synthetic-email-console-fixture-secret', send: async (message: EmailCodeMessage) => {
        attemptedDeliveries++;
        if (failDelivery) throw new Error('sensitive provider reply');
        messages.push(message);
      } } : {} });
    apps.push(instance);
    return instance;
  }
  async function administrator(role = 'ADMIN') {
    const account = await auth.users.insert({ email: `${randomUUID()}@example.test`, passwordHash: await hashPassword(password, 4), displayName: '测试管理员', role, status: 'ACTIVE' });
    accountIds.push(account.id);
    return account;
  }
  const post = (path: string, payload: object, token?: string, instance = app) => instance.inject({
    method: 'POST', url: base + path, payload, headers: { origin, ...(token ? { authorization: `Bearer ${token}` } : {}) },
  });
  const login = (email: string, platform = 'web', instance = app) => post('/login', { email, password, platform }, undefined, instance);
  const enroll = (token: string, email: string, currentPassword = password) => post('/email-mfa/code', { email, currentPassword }, token);
  const lastMessage = () => messages.at(-1)!;
  async function waitForRecoveryCode(challengeId: string) {
    await expect.poll(async () => (await pool.query("SELECT code_hash IS NOT NULL AS ready FROM admin_console_email_challenges WHERE id=$1 AND purpose='reset'", [challengeId])).rows[0]?.ready).toBe(true);
    return lastMessage().code;
  }

  beforeAll(async () => {
    expect((await pool.query('SELECT current_database() AS db, current_user AS role, inet_server_port() AS port')).rows)
      .toEqual([{ db: 'horosa_test_console_email_mfa', role: 'horosa_test', port: 5432 }]);
    await migrateConsoleDatabase({ pool, allowBootstrap: true });
    await pool.query('TRUNCATE auth_rate_usage');
    app = await start();
  });
  afterAll(async () => {
    await Promise.all(apps.map(instance => instance.close()));
    for (const id of accountIds) {
      await pool.query('DELETE FROM sessions WHERE user_id=$1', [id]);
      await pool.query('DELETE FROM admin_console_sessions WHERE user_id=$1', [id]);
      await pool.query('DELETE FROM admin_audit_events WHERE actor_id=$1 OR target_id=$1', [id]);
      await pool.query('DELETE FROM accounts WHERE id=$1', [id]);
    }
    await pool.end();
  });

  it('confirms the intended mailbox using the current password and the initiating session, then requires both factors', async () => {
    await pool.query(`INSERT INTO auth_rate_usage(scope,bucket,subject,attempts) VALUES
      ('email-send-global',floor(extract(epoch FROM CURRENT_TIMESTAMP)/86400)::bigint,'',250),
      ('email-complete-global',floor(extract(epoch FROM CURRENT_TIMESTAMP)/86400)::bigint,'',2500)`);
    const admin = await administrator();
    const email = 'synthetic-admin-mailbox@example.test';
    const first = await login(admin.email);
    expect(first.statusCode).toBe(200);
    const token = first.json().accessToken;
    const other = (await login(admin.email)).json().accessToken;
    expect((await enroll(token, email, 'incorrect-password')).json().code).toBe('CURRENT_PASSWORD_INVALID');
    expect((await enroll('', email)).statusCode).toBe(401);

    const begun = await enroll(token, email);
    expect(begun.statusCode).toBe(200);
    expect(begun.json()).toMatchObject({ emailCodeRequired: true, expiresIn: 600, deliveryHint: 's***@example.test' });
    expect(begun.body).not.toContain(email);
    expect(lastMessage()).toMatchObject({ to: email, purpose: 'console-verify' });
    const proof = { challengeId: begun.json().challengeId, code: lastMessage().code };
    expect((await post('/login/email', { ...proof, platform: 'web' })).statusCode).toBe(400);
    expect((await post('/email-mfa/confirm', proof, other)).statusCode).toBe(400);
    const confirmed = await post('/email-mfa/confirm', proof, token);
    expect(confirmed.json()).toEqual({ ok: true, reauthenticate: true });
    expect(confirmed.headers['set-cookie']).toContain('Max-Age=0');
    expect((await app.inject({ url: base, headers: { authorization: `Bearer ${other}` } })).statusCode).toBe(401);
    expect((await post('/refresh', { platform: 'web' }, undefined)).statusCode).toBe(401);
    const oldCookie = String(first.headers['set-cookie']).split(';')[0]!;
    expect((await app.inject({ method: 'POST', url: base + '/refresh', headers: { origin, cookie: oldCookie }, payload: { platform: 'web' } })).statusCode).toBe(401);

    const initiated = await login(admin.email);
    expect(initiated.json()).toEqual({ emailCodeRequired: true, challengeId: expect.any(String), deliveryHint: 's***@example.test', expiresIn: 600 });
    expect(initiated.headers['set-cookie']).toBeUndefined();
    expect(lastMessage()).toMatchObject({ to: email, purpose: 'console-login' });
    const loginProof = { challengeId: initiated.json().challengeId, code: lastMessage().code };
    for (let attempt = 0; attempt < 31; attempt++) {
      expect((await post('/login/email', { challengeId: randomUUID(), code: '000000', platform: 'web' })).statusCode).toBe(400);
    }
    expect((await post('/login/email', { ...loginProof, platform: 'native' })).statusCode).toBe(400);
    const wrong = loginProof.code === '000000' ? '000001' : '000000';
    expect((await post('/login/email', { ...loginProof, code: wrong, platform: 'web' })).statusCode).toBe(400);
    const completions = await Promise.all([1, 2].map(() => post('/login/email', { ...loginProof, platform: 'web' })));
    expect(completions.map(item => item.statusCode).sort()).toEqual([200, 400]);
    const authenticated = completions.find(item => item.statusCode === 200)!;
    expect(authenticated.headers['set-cookie']).toContain('HttpOnly');
    expect(authenticated.json()).not.toHaveProperty('refreshToken');
    const status = await app.inject({ url: base + '/email-mfa', headers: { authorization: `Bearer ${authenticated.json().accessToken}` } });
    expect(status.json()).toEqual({ configured: true, deliveryAvailable: true, deliveryHint: 's***@example.test' });

    const noDelivery = await start(false);
    const unavailable = await login(admin.email, 'web', noDelivery);
    expect(unavailable.statusCode).toBe(503);
    expect(unavailable.headers['set-cookie']).toBeUndefined();
  });

  it('enforces the resend interval, attempt limit and expiry, and discards old password proofs', async () => {
    const admin = await administrator();
    const session = (await login(admin.email, 'native')).json();
    const token = session.accessToken;
    const email = 'second-synthetic-mailbox@example.test';
    const begun = await enroll(token, email);
    expect(begun.statusCode).toBe(200);
    expect((await enroll(token, email)).statusCode).toBe(429);
    const proof = { challengeId: begun.json().challengeId, code: lastMessage().code };
    const wrong = proof.code === '000000' ? '000001' : '000000';
    for (let attempt = 0; attempt < 5; attempt++) {
      expect((await post('/email-mfa/confirm', { ...proof, code: wrong }, token)).statusCode).toBe(400);
    }
    expect((await post('/email-mfa/confirm', proof, token)).statusCode).toBe(400);
    time += 61_000;
    const retry = await enroll(token, email);
    expect(retry.statusCode).toBe(200);
    const retryProof = { challengeId: retry.json().challengeId, code: lastMessage().code };
    time += 599_999;
    const refreshed = await post('/refresh', { platform: 'native', refreshToken: session.refreshToken });
    expect(refreshed.statusCode).toBe(200);
    time += 1;
    const current = refreshed.json().accessToken;
    expect((await post('/email-mfa/confirm', retryProof, current)).statusCode).toBe(400);

    const final = await enroll(current, email);
    expect(final.statusCode).toBe(200);
    expect((await post('/email-mfa/confirm', { challengeId: final.json().challengeId, code: lastMessage().code }, current)).statusCode).toBe(200);
    const pending = await login(admin.email, 'native');
    const pendingProof = { challengeId: pending.json().challengeId, code: lastMessage().code, platform: 'native' };
    await pool.query('UPDATE accounts SET admin_version=admin_version+1 WHERE id=$1', [admin.id]);
    expect((await post('/login/email', pendingProof)).statusCode).toBe(400);
    time += 61_000;
    const fresh = await login(admin.email, 'native');
    const done = await post('/login/email', { challengeId: fresh.json().challengeId, code: lastMessage().code, platform: 'native' });
    expect(done.json().refreshToken).toMatch(/^hcr_/);
    expect(done.headers['set-cookie']).toBeUndefined();
  });

  it('keeps a failed delivery from enrolling an address and returns a sanitized error', async () => {
    const admin = await administrator();
    const token = (await login(admin.email, 'native')).json().accessToken;
    failDelivery = true;
    try {
      const failed = await enroll(token, 'unreachable@example.test');
      expect(failed.statusCode).toBe(503);
      expect(failed.json().code).toBe('EMAIL_DELIVERY_UNAVAILABLE');
      expect(failed.body).not.toContain('sensitive provider reply');
      const status = await app.inject({ url: base + '/email-mfa', headers: { authorization: `Bearer ${token}` } });
      expect(status.json()).toEqual({ configured: false, deliveryAvailable: true, deliveryHint: null });
    } finally {
      failDelivery = false;
    }
  });

  it('requires an authorized mailbox for first-time recovery and enables two-step login after proof', async () => {
    const admin = await administrator();
    const destination = 'synthetic-recovery@example.test';
    const resetPassword = 'Synthetic12!';
    const prior = (await login(admin.email, 'native')).json();
    const businessSession = await auth.service.login({ email: admin.email, password }, '127.0.0.1');
    const send = (recoveryEmail: string) => post('/recovery/code', { email: admin.email, recoveryEmail, platform: 'web' });
    const before = messages.length;
    const unapproved = await send(destination);
    expect(unapproved.statusCode).toBe(200);
    expect(unapproved.json()).toEqual({ challengeId: expect.any(String), expiresIn: 600 });
    expect(messages).toHaveLength(before);
    expect((await post('/recovery/complete', { challengeId: unapproved.json().challengeId, code: '123456', newPassword: resetPassword, platform: 'web' })).statusCode).toBe(400);

    const { authorizeConsolePasswordRecovery } = await import('../src/console/cli.js');
    await authorizeConsolePasswordRecovery({ pool, accountId: admin.id, email: destination, operator: 'fixture', reason: 'Synthetic initial recovery' });
    expect((await send('other@example.test')).statusCode).toBe(200);
    expect(messages).toHaveLength(before);
    const requested = await send(destination);
    expect(requested.statusCode).toBe(200);
    const proof = { challengeId: requested.json().challengeId, code: await waitForRecoveryCode(requested.json().challengeId) };
    expect(lastMessage()).toMatchObject({ to: destination, purpose: 'console-reset' });
    // Failed resends must keep the last deliverable code valid.
    time += 61_000;
    const previousAttempts = attemptedDeliveries;
    failDelivery = true;
    try {
      const replacement = await send(destination);
      expect(replacement.statusCode).toBe(200);
      expect(replacement.json()).toEqual({ challengeId: expect.any(String), expiresIn: 600 });
      await expect.poll(() => attemptedDeliveries).toBe(previousAttempts + 1);
    } finally { failDelivery = false; }
    expect((await post('/login/email', { ...proof, platform: 'web' })).statusCode).toBe(400);
    expect((await post('/recovery/complete', { ...proof, platform: 'native', newPassword: resetPassword })).statusCode).toBe(400);
    expect((await post('/recovery/complete', { ...proof, platform: 'web', newPassword: 'Synthetic12' })).statusCode).toBe(400);
    const done = await post('/recovery/complete', { ...proof, platform: 'web', newPassword: resetPassword });
    expect(done.json()).toEqual({ ok: true, reauthenticate: true });
    expect(done.headers['set-cookie']).toMatch(/Max-Age=0/);
    expect((await post('/recovery/complete', { ...proof, platform: 'web', newPassword: resetPassword })).statusCode).toBe(400);
    expect((await post('/refresh', { platform: 'native', refreshToken: prior.refreshToken })).statusCode).toBe(401);
    await expect(auth.service.authenticate(`Bearer ${businessSession.accessToken}`)).rejects.toMatchObject({ status: 401 });
    expect((await login(admin.email)).statusCode).toBe(401);

    const newLogin = await post('/login', { email: admin.email, password: resetPassword, platform: 'web' });
    expect(newLogin.json()).toMatchObject({ emailCodeRequired: true, deliveryHint: 's***@example.test' });
    expect(newLogin.headers['set-cookie']).toBeUndefined();
    expect(lastMessage()).toMatchObject({ to: destination, purpose: 'console-login' });
    expect((await post('/login/email', { challengeId: newLogin.json().challengeId, code: lastMessage().code, platform: 'web' })).statusCode).toBe(200);
    expect((await pool.query('SELECT 1 FROM admin_console_password_recovery_grants WHERE user_id=$1', [admin.id])).rowCount).toBe(0);
    await expect(authorizeConsolePasswordRecovery({ pool, accountId: admin.id, email: 'other@example.test', operator: 'fixture', reason: 'Existing factor must stay' })).rejects.toThrow(/verified/i);

    time += 61_000;
    const normal = await send(destination);
    const normalCode = await waitForRecoveryCode(normal.json().challengeId);
    expect(lastMessage()).toMatchObject({ to: destination, purpose: 'console-reset' });
    const changedAgain = await post('/recovery/complete', { challengeId: normal.json().challengeId, code: normalCode, newPassword: 'Synthetic-password-again9', platform: 'web' });
    expect(changedAgain.statusCode).toBe(200);
    expect((await pool.query('SELECT email FROM admin_console_email_factors WHERE user_id=$1', [admin.id])).rows).toEqual([{ email: destination }]);
  });

  it('rejects ordinary accounts and rechecks authorization expiry after a code was sent', async () => {
    const { authorizeConsolePasswordRecovery } = await import('../src/console/cli.js');
    const admin = await administrator();
    const ordinary = await administrator('USER');
    const destination = 'expiring-grant@example.test';
    const grant = { pool, email: destination, operator: 'fixture', reason: 'Synthetic grant expiry' };
    await expect(authorizeConsolePasswordRecovery({ ...grant, accountId: ordinary.id })).rejects.toThrow(/active administrator/i);
    await authorizeConsolePasswordRecovery({ ...grant, accountId: admin.id });
    const requested = await post('/recovery/code', { email: admin.email, recoveryEmail: destination, platform: 'web' });
    const code = await waitForRecoveryCode(requested.json().challengeId);
    expect(lastMessage()).toMatchObject({ to: destination, purpose: 'console-reset' });
    await pool.query(`UPDATE admin_console_password_recovery_grants SET created_at=$2::timestamptz - interval '1 hour',expires_at=$2
      WHERE user_id=$1`, [admin.id, new Date(time).toISOString()]);
    const expired = await post('/recovery/complete', { challengeId: requested.json().challengeId, code, newPassword: 'Synthetic-expired-attempt9', platform: 'web' });
    expect(expired.statusCode).toBe(400);
    expect((await pool.query('SELECT email FROM admin_console_email_factors WHERE user_id=$1', [admin.id])).rowCount).toBe(0);
    expect((await login(admin.email)).json()).toHaveProperty('accessToken');
  });
});
