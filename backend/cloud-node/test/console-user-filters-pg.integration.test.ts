import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, describe, expect, it } from 'vitest';
import { createConsoleBusiness } from '../src/console/business.js';
import { createNodePgDriver } from '../src/repos/pg/nodeDriver.js';
import type { PgTransactionalDriver } from '../src/repos/pg/driver.js';

const url = process.env.HOROSA_TEST_PG_URL;
const suite = url ? describe : describe.skip;
const now = new Date('2026-11-12T06:00:00.000Z');

suite('console user filters with PostgreSQL', () => {
  const parsed = new URL(url ?? 'postgresql://127.0.0.1/test');
  const pool = new pg.Pool({ host: parsed.hostname, port: Number(parsed.port || 5432), database: parsed.pathname.slice(1),
    user: process.env.HOROSA_TEST_PG_USER ?? parsed.username, password: process.env.HOROSA_TEST_PG_PASSWORD ?? '' });
  const service = createConsoleBusiness({ driver: createNodePgDriver(pool), now: () => now });
  const accountIds: string[] = [], productIds: string[] = [];
  const addUser = async (prefix: string, createdAt = '2026-11-12T06:00:00Z', role = 'USER') => {
    const id = randomUUID(); accountIds.push(id);
    await pool.query('INSERT INTO accounts(id,created_at,email,password_hash,display_name,role,status) VALUES($1,$2,$3,$4,$5,$6,$7)',
      [id, createdAt, `${id}@example.test`, 'synthetic', `${prefix}-${id}`, role, 'ACTIVE']);
    return id;
  };
  const addProduct = async () => {
    const id = randomUUID(); productIds.push(id);
    await pool.query("INSERT INTO products(id,created_at,name,description,amount_fen,duration_days,enabled) VALUES($1,$2,'fixture','',100,30,true)", [id, now]);
    return id;
  };
  const grant = async (actor: string, user: string, product: string, startsAt: string, expiresAt: string) => {
    await pool.query('INSERT INTO admin_membership_grants(id,created_at,user_id,product_id,starts_at,expires_at,revoked,version,reason,actor_id) VALUES($1,$2,$3,$4,$5,$6,false,0,$7,$8)',
      [randomUUID(), now, user, product, startsAt, expiresAt, '合成测试', actor]);
  };
  afterAll(async () => {
    for (const id of accountIds) {
      await pool.query('DELETE FROM admin_membership_grants WHERE user_id=$1 OR actor_id=$1', [id]);
      await pool.query('DELETE FROM entitlements WHERE user_id=$1', [id]);
      await pool.query('DELETE FROM sessions WHERE user_id=$1', [id]);
      await pool.query('DELETE FROM admin_console_sessions WHERE user_id=$1', [id]);
      await pool.query('DELETE FROM accounts WHERE id=$1', [id]);
    }
    for (const id of productIds) await pool.query('DELETE FROM products WHERE id=$1', [id]);
    await pool.end();
  });

  it('matches each existing right state, including overlapping states, without treating scheduled as active', async () => {
    const prefix = randomUUID(), actor = await addUser('actor', undefined, 'ADMIN');
    const mixed = await addUser(prefix), scheduled = await addUser(prefix), none = await addUser(prefix), product = await addProduct();
    await grant(actor, mixed, product, '2026-11-11T00:00:00Z', '2026-11-13T00:00:00Z');
    await grant(actor, mixed, product, '2026-11-01T00:00:00Z', '2026-11-02T00:00:00Z');
    await grant(actor, mixed, product, '2026-11-14T00:00:00Z', '2026-11-15T00:00:00Z');
    await grant(actor, scheduled, product, '2026-11-14T00:00:00Z', '2026-11-15T00:00:00Z');
    const ids = async (membershipStatus: string) => (await service.listUsers({ search: prefix, membershipStatus })).items.map(x => x.id).sort();
    expect(await ids('ACTIVE')).toEqual([mixed]);
    expect(await ids('EXPIRED')).toEqual([mixed]);
    expect(await ids('SCHEDULED')).toEqual([mixed, scheduled].sort());
    expect(await ids('NO_ACTIVE')).toEqual([scheduled, none].sort());
  });

  it('rejects filtered results when a scoped historical interval is incomplete', async () => {
    const prefix = randomUUID(), user = await addUser(prefix), product = await addProduct();
    await pool.query('INSERT INTO entitlements(id,created_at,order_id,user_id,product_id,starts_at,expires_at,revoked) VALUES($1,$2,$3,$4,$5,NULL,NULL,false)',
      [randomUUID(), now, randomUUID(), user, product]);
    await expect(service.listUsers({ search: prefix, membershipStatus: 'NO_ACTIVE' })).rejects.toMatchObject({ status: 503, code: 'INCOMPLETE_DATA' });
  });

  it('uses inclusive Shanghai dates and binds cursor to the full filter', async () => {
    const prefix = randomUUID(), before = await addUser(prefix, '2026-11-11T15:59:59Z');
    const firstDay = await addUser(prefix, '2026-11-11T16:00:00Z');
    const lastDay = await addUser(prefix, '2026-11-12T15:59:59.999Z');
    const nextDay = await addUser(prefix, '2026-11-12T16:00:00Z');
    const filters = { search: prefix, createdFrom: '2026-11-12', createdThrough: '2026-11-12' };
    const page = await service.listUsers({ ...filters, limit: 1 });
    expect(page.nextCursor).toEqual(expect.any(String));
    const page2 = await service.listUsers({ ...filters, limit: 1, cursor: page.nextCursor });
    expect([page.items[0]?.id, page2.items[0]?.id].sort()).toEqual([firstDay, lastDay].sort());
    expect([before, nextDay]).not.toContain(page.items[0]?.id);
    await expect(service.listUsers({ ...filters, createdFrom: '2026-11-11', cursor: page.nextCursor })).rejects.toMatchObject({ status: 400 });
    await expect(service.listUsers({ ...filters, createdFrom: '2026-02-31' })).rejects.toMatchObject({ status: 400 });
  });

  it('counts only unrevoked, unexpired user and console sessions without returning credentials', async () => {
    const user = await addUser('sessions');
    for (const [expiry, revoked] of [['2026-11-12T07:00:00Z', false], ['2026-11-12T05:00:00Z', false], ['2026-11-12T07:00:00Z', true]] as const) {
      const id = randomUUID();
      await pool.query('INSERT INTO sessions(id,created_at,user_id,access_hash,refresh_hash,access_expires,refresh_expires,revoked) VALUES($1,$2,$3,$4,$5,$6,$6,$7)',
        [id, now, user, `access-${id}`, `refresh-${id}`, expiry, revoked]);
      await pool.query("INSERT INTO admin_console_sessions(id,user_id,platform,created_at,access_hash,refresh_hash,access_expires,refresh_expires,revoked) VALUES($1,$2,'web',$3,$4,$5,$6,$6,$7)",
        [randomUUID(), user, now, `admin-access-${id}`, `admin-refresh-${id}`, expiry, revoked]);
    }
    const detail = await service.getUser(user);
    expect(detail.sessions).toEqual({ userSessions: 1, consoleSessions: 1 });
    expect(JSON.stringify(detail)).not.toContain('refresh-');
    expect(JSON.stringify(detail)).not.toContain('access-');
  });

  it('reports unknown counts if only the session count lookup fails', async () => {
    const user = await addUser('sessions-unavailable');
    const base=createNodePgDriver(pool);
    const failing:PgTransactionalDriver={query:statement=>statement.text.includes('AS user_sessions') ? Promise.reject(new Error('synthetic count failure')) : base.query(statement),withTransaction:work=>base.withTransaction(work)};
    const result=await createConsoleBusiness({driver:failing,now:()=>now}).getUser(user);
    expect(result.user.id).toBe(user);
    expect(result.sessions).toBeNull();
  });
});
