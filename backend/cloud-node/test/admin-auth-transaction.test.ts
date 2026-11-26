import { Pool } from 'pg';
import { describe, expect, it, vi } from 'vitest';
import { createPersistentAuthRuntime } from '../src/auth/persistent.js';
import { createNodePgDriver, createNodePgPool } from '../src/repos/pg/nodeDriver.js';
import { query, type PgDriver, type PgTransactionalDriver } from '../src/repos/pg/driver.js';

const env = { HOROSA_JWT_SECRET: 'synthetic-test-secret-at-least-32-bytes', HOROSA_BCRYPT_COST: '4' };
const account = { id: 'user-1', created_at: '2026-01-01T00:00:00Z', email: 'test@example.test',
  password_hash: 'hash', display_name: 'Test', role: 'USER', status: 'DISABLED' };

describe('账号状态和会话事务', () => {
  it('连接池接收空闲连接断开事件，日志只包含固定消息', async () => {
    const warn = vi.fn();
    const first = createNodePgPool({ max: 1 }, warn);
    const second = createNodePgPool({ max: 1 }, warn);
    try {
      expect(first).toBeInstanceOf(Pool);
      const details = Object.assign(new Error('postgres://fixture-user:fixture-password@localhost/db'), {
        code: '57P01', detail: 'synthetic private database detail',
      });
      expect(() => first.emit('error', details)).not.toThrow();
      expect(() => second.emit('error', details)).not.toThrow();
      expect(warn.mock.calls).toEqual([
        ['PostgreSQL idle connection closed unexpectedly'],
        ['PostgreSQL idle connection closed unexpectedly'],
      ]);
    } finally {
      await first.end();
      await second.end();
    }
  });

  it('node-pg 使用同一 client，失败时回滚并释放连接', async () => {
    const client = { query: vi.fn(async (_statement: string | { text: string }) => ({ rows: [], rowCount: 0 })), release: vi.fn() };
    const pool = { connect: vi.fn(async () => client), query: vi.fn() } as unknown as Pool;
    const driver = createNodePgDriver(pool);
    await expect(driver.withTransaction(async tx => {
      await tx.query(query('UPDATE accounts SET status = $2 WHERE id = $1', ['user-1', 'DISABLED']));
      throw Error('synthetic failure');
    })).rejects.toThrow('synthetic failure');
    expect(client.query.mock.calls.map(([q]) => typeof q === 'string' ? q : q.text)).toEqual([
      'BEGIN ISOLATION LEVEL READ COMMITTED', 'UPDATE accounts SET status = $2 WHERE id = $1', 'ROLLBACK',
    ]);
    expect(pool.query).not.toHaveBeenCalled();
    expect(client.release).toHaveBeenCalledOnce();
  });

  it('回滚失败时丢弃连接并返回安全的回滚错误', async () => {
    const client = { query: vi.fn(async (statement: { text: string }) => {
      if (statement.text === 'ROLLBACK') throw Error('sensitive pg detail');
      return { rows: [], rowCount: 0 };
    }), release: vi.fn() };
    const pool = { connect: vi.fn(async () => client) } as unknown as Pool;
    const driver = createNodePgDriver(pool);
    await expect(driver.withTransaction(async () => { throw Error('original'); })).rejects.toThrow('PostgreSQL transaction rollback failed');
    expect(client.release).toHaveBeenCalledWith(true);
  });

  it('停用和吊销会话在同一事务中；吊销失败不提交', async () => {
    const calls: string[] = [];
    const tx: PgDriver = { query: vi.fn(async statement => {
      calls.push(statement.text);
      if (statement.text.startsWith('UPDATE accounts')) return { rows: [account], rowCount: 1 };
      if (statement.text.startsWith('UPDATE sessions')) throw Error('synthetic revoke failure');
      throw Error('unexpected query');
    }) };
    const driver: PgTransactionalDriver = { query: vi.fn(), async withTransaction<T>(work: (value: PgDriver) => Promise<T>): Promise<T> {
      calls.push('BEGIN');
      try { const result = await work(tx); calls.push('COMMIT'); return result; }
      catch (error) { calls.push('ROLLBACK'); throw error; }
    } };
    const runtime = createPersistentAuthRuntime({ driver, env });
    await expect(runtime.setUserStatus('user-1', 'DISABLED')).rejects.toThrow('synthetic revoke failure');
    expect(calls[0]).toBe('BEGIN');
    expect(calls[1]).toMatch(/^UPDATE accounts/);
    expect(calls[2]).toMatch(/^UPDATE sessions/);
    expect(calls[3]).toBe('ROLLBACK');
    expect(calls).not.toContain('COMMIT');
    expect(driver.query).not.toHaveBeenCalled();
  });

  it('签发会话前锁定账号并重新检查状态，停用账号不插入新会话', async () => {
    const calls: string[] = [];
    const tx: PgDriver = { query: vi.fn(async statement => {
      calls.push(statement.text);
      if (statement.text.includes('FOR UPDATE')) return { rows: [{ status: 'DISABLED' }], rowCount: 1 };
      throw Error('session must not be inserted');
    }) };
    const driver: PgTransactionalDriver = { query: vi.fn(), async withTransaction<T>(work: (value: PgDriver) => Promise<T>): Promise<T> { return work(tx); } };
    const runtime = createPersistentAuthRuntime({ driver, env });
    await expect(runtime.sessions.insert({ userId: 'user-1', accessHash: 'a', refreshHash: 'b',
      accessExpires: new Date('2030-01-01'), refreshExpires: new Date('2030-01-02') })).rejects.toThrow();
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatch(/accounts.*FOR UPDATE/i);
  });

  it('有效账号签发会话时，锁和插入使用同一个事务', async () => {
    const calls: string[] = [];
    const tx: PgDriver = { query: vi.fn(async statement => {
      calls.push(statement.text);
      if (statement.text.includes('FOR UPDATE')) return { rows: [{ status: 'ACTIVE' }], rowCount: 1 };
      if (statement.text.startsWith('INSERT INTO sessions')) {
        const v = statement.values!;
        return { rows: [{ id: v[0], created_at: v[1], user_id: v[2], access_hash: v[3], refresh_hash: v[4],
          access_expires: v[5], refresh_expires: v[6], revoked: v[7] }], rowCount: 1 };
      }
      throw Error('unexpected query');
    }) };
    const driver: PgTransactionalDriver = { query: vi.fn(), async withTransaction<T>(work: (value: PgDriver) => Promise<T>): Promise<T> { return work(tx); } };
    const runtime = createPersistentAuthRuntime({ driver, env });
    const result = await runtime.sessions.insert({ userId: 'user-1', accessHash: 'a', refreshHash: 'b',
      accessExpires: new Date('2030-01-01'), refreshExpires: new Date('2030-01-02') });
    expect(result.userId).toBe('user-1');
    expect(calls).toHaveLength(2);
    expect(calls[0]).toMatch(/accounts.*FOR UPDATE/i);
    expect(calls[1]).toMatch(/^INSERT INTO sessions/);
    expect(driver.query).not.toHaveBeenCalled();
  });
});
