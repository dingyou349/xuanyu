import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildServer } from '../src/app.js';
import { createPersistentAuthRuntime } from '../src/auth/persistent.js';
import { hashPassword } from '../src/auth/password.js';
import { createConsoleServer } from '../src/console/server.js';
import { createPersistentOrderRuntime } from '../src/orders/persistent.js';
import { createNodePgDriver } from '../src/repos/pg/nodeDriver.js';
import type { PgDriver, PgTransactionalDriver } from '../src/repos/pg/driver.js';
import { configFromEnv } from './helpers.js';

const databaseUrl = process.env.HOROSA_TEST_PG_URL;
const suite = databaseUrl ? describe : describe.skip;
const password = 'Synthetic-Legacy-Console-Test9';
const env = { HOROSA_JWT_SECRET: 'synthetic-test-secret-at-least-32-bytes', HOROSA_BCRYPT_COST: '4' };

suite('旧管理接口与后台会话共享状态', () => {
  const parsed = new URL(databaseUrl ?? 'postgresql://127.0.0.1/test');
  const pool = new pg.Pool({ host: parsed.hostname, port: Number(parsed.port || 5432), database: parsed.pathname.slice(1),
    user: process.env.HOROSA_TEST_PG_USER ?? parsed.username, password: process.env.HOROSA_TEST_PG_PASSWORD ?? '', max: 8 });
  const driver = createNodePgDriver(pool);
  const auth = createPersistentAuthRuntime({ driver, env, consoleAdministration: true });
  const accounts: string[] = [];
  let legacy: FastifyInstance;
  let console: FastifyInstance;

  async function newAdmin() {
    const user = await auth.users.insert({ email: `${randomUUID()}@example.test`, passwordHash: await hashPassword(password, 4),
      displayName: '测试管理员', role: 'ADMIN' });
    accounts.push(user.id);
    return user;
  }
  async function nativeLogin(email: string) {
    const response = await console.inject({ method: 'POST', url: '/api/v1/admin/console/session/login',
      payload: { email, password, platform: 'native' } });
    expect(response.statusCode).toBe(200);
    return response.json() as { accessToken: string; refreshToken: string };
  }
  beforeAll(async () => {
    const orderRuntime = createPersistentOrderRuntime({ driver, resolvePrincipal: auth.resolvePrincipal });
    legacy = await buildServer({ config: configFromEnv(), auth, orderRuntime });
    console = await createConsoleServer({ driver, auth, origins: ['http://127.0.0.1:5199'] });
  });
  afterAll(async () => {
    if (legacy) await legacy.close();
    if (console) await console.close();
    for (const id of accounts) {
      await pool.query('DELETE FROM admin_commands WHERE actor_id=$1', [id]);
      await pool.query('DELETE FROM admin_audit_events WHERE actor_id=$1 OR target_id=$1', [id]);
      await pool.query('DELETE FROM audits WHERE actor=$1 OR target=$1', [id]);
      await pool.query('DELETE FROM admin_console_sessions WHERE user_id=$1', [id]);
      await pool.query('DELETE FROM sessions WHERE user_id=$1', [id]);
      await pool.query('DELETE FROM accounts WHERE id=$1', [id]);
    }
    await pool.end();
  });

  it('停用后再恢复不会复活旧后台令牌，两个接口都看到更新的版本与审计', async () => {
    const actor = await newAdmin(), target = await newAdmin();
    const actorAccess = (await auth.service.login({ email: actor.email, password }, '127.0.0.1')).accessToken;
    const targetAccess = await nativeLogin(target.email);
    const actorConsole = await nativeLogin(actor.email);
    const businessSession = await auth.sessions.insert({ userId: target.id, accessHash: randomUUID(), refreshHash: randomUUID(),
      accessExpires: new Date('2030-01-01'), refreshExpires: new Date('2030-01-02') });
    const change = (status: string) => legacy.inject({ method: 'PATCH', url: `/api/v1/admin/users/${target.id}`,
      headers: { authorization: `Bearer ${actorAccess}` }, payload: { status } });

    expect((await change('DISABLED')).statusCode).toBe(200);
    expect((await auth.sessions.findById(businessSession.id))?.revoked).toBe(true);
    expect((await change('ACTIVE')).statusCode).toBe(200);
    const denied = await console.inject({ url: '/api/v1/admin/console/overview', headers: { authorization: `Bearer ${targetAccess.accessToken}` } });
    expect(denied.statusCode).toBe(401);
    const refresh = await console.inject({ method: 'POST', url: '/api/v1/admin/console/session/refresh',
      payload: { platform: 'native', refreshToken: targetAccess.refreshToken } });
    expect(refresh.statusCode).toBe(401);
    const current = await console.inject({ url: `/api/v1/admin/console/users/${target.id}`,
      headers: { authorization: `Bearer ${actorConsole.accessToken}` } });
    expect(current.statusCode).toBe(200);
    expect(current.json().user).toMatchObject({ status: 'ACTIVE', version: 2 });
    const stale = await console.inject({ method: 'PATCH', url: `/api/v1/admin/console/users/${target.id}/status`,
      headers: { authorization: `Bearer ${actorConsole.accessToken}`, 'idempotency-key': randomUUID() },
      payload: { status: 'DISABLED', expectedVersion: 0, reason: '旧版本验证' } });
    expect(stale.statusCode).toBe(409);
    const events = await pool.query('SELECT actor_id,action,before_json,after_json FROM admin_audit_events WHERE target_id=$1 ORDER BY created_at,id', [target.id]);
    expect(events.rows).toHaveLength(2);
    expect(events.rows.map(row => row.actor_id)).toEqual([actor.id, actor.id]);
    expect(events.rows.map(row => row.action)).toEqual(['USER_STATUS_CHANGED', 'USER_STATUS_CHANGED']);
    expect(events.rows.map(row => row.after_json.version).sort()).toEqual([1, 2]);
    const legacyAudit = await pool.query('SELECT actor,action FROM audits WHERE target=$1 ORDER BY created_at,id', [target.id]);
    expect(legacyAudit.rows.map(row => row.actor)).toEqual([actor.id, actor.id]);
    expect(legacyAudit.rows.map(row => row.action).sort()).toEqual(['USER_ACTIVE', 'USER_DISABLED']);
  });

  it('审计写入失败时状态、版本和两类会话全部回滚', async () => {
    const actor = await newAdmin(), target = await newAdmin();
    const actorAccess = (await auth.service.login({ email: actor.email, password }, '127.0.0.1')).accessToken;
    const targetAccess = await nativeLogin(target.email);
    const businessSession = await auth.sessions.insert({ userId: target.id, accessHash: randomUUID(), refreshHash: randomUUID(),
      accessExpires: new Date('2030-01-01'), refreshExpires: new Date('2030-01-02') });
    const failingDriver: PgTransactionalDriver = { query: statement => driver.query(statement),
      withTransaction<T>(work: (tx: PgDriver) => Promise<T>): Promise<T> {
        return driver.withTransaction(tx => work({ query: statement => statement.text.includes('INSERT INTO admin_audit_events')
          ? Promise.reject(Error('synthetic audit failure')) : tx.query(statement) }));
      } };
    const failingAuth = createPersistentAuthRuntime({ driver: failingDriver, env, consoleAdministration: true });
    const orderRuntime = createPersistentOrderRuntime({ driver, resolvePrincipal: failingAuth.resolvePrincipal });
    const failingApp = await buildServer({ config: configFromEnv(), auth: failingAuth, orderRuntime });
    try {
      const response = await failingApp.inject({ method: 'PATCH', url: `/api/v1/admin/users/${target.id}`,
        headers: { authorization: `Bearer ${actorAccess}` }, payload: { status: 'DISABLED' } });
      expect(response.statusCode).toBe(500);
      const account = await pool.query('SELECT status,admin_version::int AS version FROM accounts WHERE id=$1', [target.id]);
      expect(account.rows[0]).toEqual({ status: 'ACTIVE', version: 0 });
      expect((await auth.sessions.findById(businessSession.id))?.revoked).toBe(false);
      expect((await console.inject({ url: '/api/v1/admin/console/overview',
        headers: { authorization: `Bearer ${targetAccess.accessToken}` } })).statusCode).toBe(200);
      expect((await pool.query('SELECT id FROM audits WHERE target=$1', [target.id])).rows).toHaveLength(0);
      expect((await pool.query('SELECT id FROM admin_audit_events WHERE target_id=$1', [target.id])).rows).toHaveLength(0);
    } finally { await failingApp.close(); }
  });

  it('并发登录先取得账号锁时，停用等待并撤销刚签发的后台会话', async () => {
    const actor = await newAdmin(), target = await newAdmin();
    const actorAccess = (await auth.service.login({ email: actor.email, password }, '127.0.0.1')).accessToken;
    let announce!: () => void, release!: () => void;
    const inserted = new Promise<void>(resolve => { announce = resolve; });
    const resume = new Promise<void>(resolve => { release = resolve; });
    const gatedDriver: PgTransactionalDriver = { query: statement => driver.query(statement),
      withTransaction<T>(work: (tx: PgDriver) => Promise<T>): Promise<T> {
        return driver.withTransaction(tx => work({ async query(statement) {
          const result = await tx.query(statement);
          if (statement.text.includes('INSERT INTO admin_console_sessions') && statement.values?.[1] === target.id) {
            announce();
            await resume;
          }
          return result;
        } }));
      } };
    const gatedConsole = await createConsoleServer({ driver: gatedDriver, auth, origins: ['http://127.0.0.1:5199'] });
    const login = gatedConsole.inject({ method: 'POST', url: '/api/v1/admin/console/session/login',
      payload: { email: target.email, password, platform: 'native' } }).then(response => response);
    try {
      await inserted;
      const disabled = legacy.inject({ method: 'PATCH', url: `/api/v1/admin/users/${target.id}`,
        headers: { authorization: `Bearer ${actorAccess}` }, payload: { status: 'DISABLED' } }).then(response => response);
      try {
        expect(await Promise.race([disabled.then(() => 'finished'), new Promise(resolve => setTimeout(() => resolve('waiting'), 100))])).toBe('waiting');
      } finally { release(); }
      const logged = await login;
      expect(logged.statusCode).toBe(200);
      expect((await disabled).statusCode).toBe(200);
      expect((await console.inject({ url: '/api/v1/admin/console/overview',
        headers: { authorization: `Bearer ${logged.json().accessToken}` } })).statusCode).toBe(401);
    } finally { release(); await gatedConsole.close(); }
  });

  it('操作者在事务开始前被停用时，已解析的身份不能继续修改账号', async () => {
    const owner = await newAdmin(), staleActor = await newAdmin(), target = await newAdmin();
    const ownerAccess = (await auth.service.login({ email: owner.email, password }, '127.0.0.1')).accessToken;
    const disabled = await legacy.inject({ method: 'PATCH', url: `/api/v1/admin/users/${staleActor.id}`,
      headers: { authorization: `Bearer ${ownerAccess}` }, payload: { status: 'DISABLED' } });
    expect(disabled.statusCode).toBe(200);
    await expect(auth.setUserStatus(target.id, 'DISABLED', staleActor.id)).rejects.toMatchObject({ status: 401 });
    const current = await pool.query('SELECT status,admin_version::int AS version FROM accounts WHERE id=$1', [target.id]);
    expect(current.rows[0]).toEqual({ status: 'ACTIVE', version: 0 });
    expect((await pool.query('SELECT id FROM admin_audit_events WHERE target_id=$1', [target.id])).rows).toHaveLength(0);
  });

  it('账号版本无法再安全递增时拒绝操作而不吊销会话', async () => {
    const actor = await newAdmin(), target = await newAdmin();
    const actorAccess = (await auth.service.login({ email: actor.email, password }, '127.0.0.1')).accessToken;
    await nativeLogin(target.email);
    await pool.query('UPDATE accounts SET admin_version=9007199254740991 WHERE id=$1', [target.id]);
    const response = await legacy.inject({ method: 'PATCH', url: `/api/v1/admin/users/${target.id}`,
      headers: { authorization: `Bearer ${actorAccess}` }, payload: { status: 'DISABLED' } });
    expect(response.statusCode).toBe(409);
    expect((await auth.users.findById(target.id))?.status).toBe('ACTIVE');
    const sessions = await pool.query('SELECT revoked FROM admin_console_sessions WHERE user_id=$1', [target.id]);
    expect(sessions.rows.map(row => row.revoked)).toEqual([false]);
    expect((await pool.query('SELECT id FROM admin_audit_events WHERE target_id=$1', [target.id])).rows).toHaveLength(0);
  });
});
