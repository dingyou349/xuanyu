import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, describe, expect, it } from 'vitest';
import { createPersistentAuthRuntime } from '../src/auth/persistent.js';
import { createNodePgDriver } from '../src/repos/pg/nodeDriver.js';
import { createPgSessionRepository } from '../src/repos/pg/sessions.js';
import { createPgUserRepository } from '../src/repos/pg/users.js';
import { query, type PgDriver } from '../src/repos/pg/driver.js';

const databaseUrl = process.env.HOROSA_TEST_PG_URL;
const suite = databaseUrl ? describe : describe.skip;
const env = { HOROSA_JWT_SECRET: 'synthetic-test-secret-at-least-32-bytes', HOROSA_BCRYPT_COST: '4' };

suite('PostgreSQL 账号和会话事务', () => {
  const database = new URL(databaseUrl ?? 'postgresql://127.0.0.1/test');
  const pool = new pg.Pool({ host: database.hostname, port: Number(database.port || 5432), database: database.pathname.slice(1),
    user: process.env.HOROSA_TEST_PG_USER, password: process.env.HOROSA_TEST_PG_PASSWORD, max: 5 });
  const driver = createNodePgDriver(pool);
  const auth = createPersistentAuthRuntime({ driver, env });
  const owners: string[] = [];
  const makeUser = async () => {
    const user = await auth.users.insert({ email: `${randomUUID()}@example.test`, passwordHash: 'fixture', displayName: 'Fixture' });
    owners.push(user.id); return user;
  };
  const session = (userId: string) => ({ userId, accessHash: randomUUID(), refreshHash: randomUUID(),
    accessExpires: new Date('2030-01-01'), refreshExpires: new Date('2030-01-02') });
  const failSessionWrite = (prefix: string, message: string) => createPersistentAuthRuntime({ env, driver: {
    query: statement => driver.query(statement),
    withTransaction<T>(work: (tx: PgDriver) => Promise<T>): Promise<T> {
      return driver.withTransaction(tx => work({ query: statement => statement.text.startsWith(prefix)
        ? Promise.reject(Error(message)) : tx.query(statement) }));
    },
  } });
  afterAll(async () => {
    for (const owner of owners) {
      await pool.query('DELETE FROM sessions WHERE user_id = $1', [owner]);
      await pool.query('DELETE FROM accounts WHERE id = $1', [owner]);
    }
    await pool.end();
  });

  it('会话吊销失败时状态和现有会话均回滚', async () => {
    const user = await makeUser();
    const created = await auth.sessions.insert(session(user.id));
    const failing = failSessionWrite('UPDATE sessions', 'synthetic revoke failure');
    await expect(failing.setUserStatus(user.id, 'DISABLED')).rejects.toThrow('synthetic revoke failure');
    expect((await auth.users.findById(user.id))?.status).toBe('ACTIVE');
    expect((await auth.sessions.findById(created.id))?.revoked).toBe(false);
  });

  it('并发签发先提交时，停用等待账号锁并吊销新会话', async () => {
    const user = await makeUser();
    let unblock!: () => void, announce!: () => void;
    const held = new Promise<void>(resolve => { announce = resolve; });
    const resume = new Promise<void>(resolve => { unblock = resolve; });
    const issuing = driver.withTransaction(async tx => {
      await tx.query(query('SELECT status FROM accounts WHERE id = $1 FOR UPDATE', [user.id]));
      const created = await createPgSessionRepository(tx).insert(session(user.id));
      announce(); await resume; return created;
    });
    await held;
    const disabling = auth.setUserStatus(user.id, 'DISABLED');
    try {
      expect(await Promise.race([disabling.then(() => 'finished'), new Promise<string>(resolve => setTimeout(() => resolve('waiting'), 100))])).toBe('waiting');
    } finally { unblock(); }
    const created = await issuing;
    await disabling;
    expect((await auth.sessions.findById(created.id))?.revoked).toBe(true);
    await auth.setUserStatus(user.id, 'ACTIVE');
    expect((await auth.sessions.findById(created.id))?.revoked).toBe(true);
  });

  it('停用先取得账号锁时，等待中的签发不得创建新会话', async () => {
    const user = await makeUser();
    let unblock!: () => void, announce!: () => void;
    const held = new Promise<void>(resolve => { announce = resolve; });
    const resume = new Promise<void>(resolve => { unblock = resolve; });
    const disabling = driver.withTransaction(async tx => {
      await createPgUserRepository(tx).updateStatus(user.id, 'DISABLED');
      announce(); await resume;
      await createPgSessionRepository(tx).revokeAllForUser(user.id);
    });
    await held;
    const issuing = auth.sessions.insert(session(user.id));
    try {
      expect(await Promise.race([issuing.then(() => 'created', () => 'failed'), new Promise<string>(resolve => setTimeout(() => resolve('waiting'), 100))])).toBe('waiting');
    } finally { unblock(); }
    await disabling;
    await expect(issuing).rejects.toThrow();
    const count = await pool.query('SELECT count(*)::int AS n FROM sessions WHERE user_id = $1', [user.id]);
    expect(count.rows[0].n).toBe(0);
  });

  it('首次会话写入失败后，邮箱仍能重新注册', async () => {
    const account = { email: `${randomUUID()}@example.test`, password: 'Synthetic-42!', displayName: 'Fixture' };
    await expect(failSessionWrite('INSERT INTO sessions', 'synthetic registration issue failure').service.register(account))
      .rejects.toThrow('synthetic registration issue failure');
    const incomplete = await auth.users.findByEmail(account.email);
    if (incomplete) owners.push(incomplete.id);
    expect(incomplete).toBeNull();
    const attempts = await Promise.allSettled([auth.service.register(account), auth.service.register(account)]);
    for (const result of attempts) if (result.status === 'fulfilled') owners.push(result.value.user.id);
    expect(attempts.map(result => result.status === 'fulfilled' ? result.value.user.email : result.reason.code))
      .toEqual(expect.arrayContaining([account.email, 'EMAIL_EXISTS']));
  });

  it('会话轮换写入失败后可重试，多个实例只签发一次替换', async () => {
    const registered = await auth.service.register({ email: `${randomUUID()}@example.test`, password: 'Synthetic-42!', displayName: 'Fixture' });
    owners.push(registered.user.id);
    const current = await auth.service.authenticate(`Bearer ${registered.accessToken}`);
    const body = { refreshToken: registered.refreshToken };
    await expect(failSessionWrite('INSERT INTO sessions', 'synthetic rotation issue failure').service.refresh(body))
      .rejects.toThrow('synthetic rotation issue failure');
    expect(await auth.sessions.findById(current.session.id)).toMatchObject({ revoked: false });

    const second = createPersistentAuthRuntime({ driver, env });
    const attempts = await Promise.allSettled([auth.service.refresh(body), second.service.refresh(body)]);
    expect(attempts.map(result => result.status === 'fulfilled' ? result.value.user.id : result.reason.code))
      .toEqual(expect.arrayContaining([registered.user.id, 'UNAUTHORIZED']));
    expect(await auth.sessions.findById(current.session.id)).toMatchObject({ revoked: true });
    const rows = await auth.sessions.entries();
    expect(rows.filter(row => row.userId === registered.user.id && !row.revoked)).toHaveLength(1);
  });
});
