import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, describe, expect, it } from 'vitest';
import { createConsoleBusiness } from '../src/console/business.js';
import { resolveUserMemberships } from '../src/memberships/resolver.js';
import { query, type PgDriver, type PgTransactionalDriver } from '../src/repos/pg/driver.js';
import { createNodePgDriver } from '../src/repos/pg/nodeDriver.js';

const databaseUrl = process.env.HOROSA_TEST_PG_URL;
const suite = databaseUrl ? describe : describe.skip;
const instant = new Date('2026-11-12T06:00:00.000Z');

suite('PostgreSQL console business transactions', () => {
  const database = new URL(databaseUrl ?? 'postgresql://127.0.0.1/test');
  const pool = new pg.Pool({ host: database.hostname, port: Number(database.port || 5432), database: database.pathname.slice(1),
    user: process.env.HOROSA_TEST_PG_USER ?? database.username, password: process.env.HOROSA_TEST_PG_PASSWORD ?? '', max: 10 });
  const driver = createNodePgDriver(pool);
  const service = createConsoleBusiness({ driver, now: () => instant });
  const accounts: string[] = [];
  const products: string[] = [];
  const command = (userId: string) => ({ userId, requestId: randomUUID(), idempotencyKey: randomUUID() });
  const fixture = async () => {
    const actor = randomUUID(), user = randomUUID(), product = randomUUID();
    accounts.push(actor, user); products.push(product);
    await pool.query("INSERT INTO accounts(id,created_at,email,password_hash,display_name,role,status) VALUES($1,$2,$3,'fixture',$4,'ADMIN','ACTIVE'),($5,$2,$6,'fixture',$4,'USER','ACTIVE')",
      [actor, instant, `${actor}@example.test`, '测试', user, `${user}@example.test`]);
    await pool.query('INSERT INTO products(id,created_at,name,description,amount_fen,duration_days,enabled) VALUES($1,$2,$3,$4,100,30,true)',
      [product, instant, '测试套餐', 'fixture']);
    return { actor, user, product };
  };
  afterAll(async () => {
    for (const id of accounts) {
      await pool.query('DELETE FROM admin_commands WHERE actor_id=$1', [id]);
      await pool.query('DELETE FROM admin_audit_events WHERE actor_id=$1 OR target_id=$1', [id]);
      await pool.query('DELETE FROM admin_console_sessions WHERE user_id=$1', [id]);
      await pool.query('DELETE FROM admin_membership_grants WHERE user_id=$1 OR actor_id=$1', [id]);
      await pool.query('DELETE FROM entitlements WHERE user_id=$1', [id]);
      await pool.query('DELETE FROM purchase_orders WHERE user_id=$1', [id]);
      await pool.query('DELETE FROM sessions WHERE user_id=$1', [id]);
      await pool.query('DELETE FROM accounts WHERE id=$1', [id]);
    }
    for (const id of products) await pool.query('DELETE FROM products WHERE id=$1', [id]);
    await pool.end();
  });

  it('serializes competing grants and rejects the stale revision', async () => {
    const { actor, user, product } = await fixture();
    const body = { userId: user, productId: product, durationDays: 30, mode: 'EXTEND', reason: '并发补偿', expectedVersion: 0 };
    const results = await Promise.allSettled([service.createMembership(body, command(actor)), service.createMembership(body, command(actor))]);
    expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1);
    const failed = results.find(result => result.status === 'rejected') as PromiseRejectedResult;
    expect(failed.reason).toMatchObject({ status: 409, code: 'CONFLICT' });
    expect((await pool.query('SELECT membership_revision FROM accounts WHERE id=$1', [user])).rows[0].membership_revision).toBe('1');
    expect((await pool.query('SELECT count(*)::int AS n FROM admin_membership_grants WHERE user_id=$1', [user])).rows[0].n).toBe(1);
    expect((await pool.query('SELECT count(*)::int AS n FROM admin_audit_events WHERE target_id=$1', [user])).rows[0].n).toBe(1);
  });

  it('rolls back the grant, revision, command and audit when the audit write fails', async () => {
    const { actor, user, product } = await fixture();
    const broken: PgTransactionalDriver = { query: statement => driver.query(statement),
      withTransaction<T>(work: (tx: PgDriver) => Promise<T>): Promise<T> {
        return driver.withTransaction(tx => work({ query: statement => statement.text.startsWith('INSERT INTO admin_audit_events')
          ? Promise.reject(new Error('synthetic audit failure')) : tx.query(statement) }));
      } };
    const failing = createConsoleBusiness({ driver: broken, now: () => instant });
    const key = command(actor);
    const body = { userId: user, productId: product, durationDays: 1, mode: 'EXTEND', reason: '回滚测试', expectedVersion: 0 };
    await expect(failing.createMembership(body, key)).rejects.toThrow('synthetic audit failure');
    expect((await pool.query('SELECT membership_revision FROM accounts WHERE id=$1', [user])).rows[0].membership_revision).toBe('0');
    expect((await pool.query('SELECT count(*)::int AS n FROM admin_membership_grants WHERE user_id=$1', [user])).rows[0].n).toBe(0);
    expect((await pool.query('SELECT count(*)::int AS n FROM admin_commands WHERE actor_id=$1 AND idempotency_key=$2', [actor, key.idempotencyKey])).rows[0].n).toBe(0);
    expect((await service.createMembership(body, key)).expiresAt).toBe('2026-11-13T06:00:00.000Z');
  });

  it('uses purchase and manual expiry for extension and revokes only the requested interval', async () => {
    const { actor, user, product } = await fixture();
    const order = randomUUID(), entitlement = randomUUID();
    await pool.query("INSERT INTO purchase_orders(id,created_at,user_id,product_id,product_name,amount_fen,duration_days,status,refund_requested,version) VALUES($1,$2,$3,$4,'套餐',100,30,'PAID',false,0)", [order, instant, user, product]);
    await pool.query('INSERT INTO entitlements(id,created_at,order_id,user_id,product_id,starts_at,expires_at,revoked) VALUES($1,$2,$3,$4,$5,$2,$6,false)',
      [entitlement, instant, order, user, product, '2026-12-12T06:00:00Z']);
    const draft = { userId: user, productId: product, durationDays: 10, mode: 'EXTEND' };
    expect(await service.previewMembership(draft)).toMatchObject({ startsAt: '2026-12-12T06:00:00.000Z', expiresAt: '2026-12-22T06:00:00.000Z', currentExpiresAt: '2026-12-12T06:00:00.000Z' });
    const granted = await service.createMembership({ ...draft, reason: '顺延测试', expectedVersion: 0 }, command(actor));
    expect(granted).toMatchObject({ status: 'SCHEDULED', orderId: null });
    const revoked = await service.revokeMembership(`purchase:${entitlement}`, { expectedVersion: 0, reason: '权益撤销' }, command(actor));
    expect(revoked).toMatchObject({ status: 'REVOKED', orderId: order });
    const all = await resolveUserMemberships(driver, user, instant);
    expect(all.find(item => item.id === granted.id)).toMatchObject({ status: 'SCHEDULED', startsAt: '2026-12-12T06:00:00.000Z', expiresAt: '2026-12-22T06:00:00.000Z' });
    expect((await pool.query('SELECT status,refund_requested FROM purchase_orders WHERE id=$1', [order])).rows[0]).toMatchObject({ status: 'PAID', refund_requested: false });
  });

  it('rejects malformed commands and does not create a grant', async () => {
    const { actor, user, product } = await fixture();
    const draft = { userId: user, productId: product, durationDays: 1, mode: 'EXTEND', reason: '正常原因', expectedVersion: 0 };
    for (const body of [{ ...draft, durationDays: 0 }, { ...draft, durationDays: 1.5 }, { ...draft, mode: 'OTHER' }, { ...draft, reason: '短' }, { ...draft, expectedVersion: -1 }, { ...draft, extra: true }]) {
      await expect(service.createMembership(body, command(actor))).rejects.toMatchObject({ status: 400 });
    }
    expect((await pool.query('SELECT count(*)::int AS n FROM admin_membership_grants WHERE user_id=$1', [user])).rows[0].n).toBe(0);
  });

  it('treats search wildcards literally and binds cursors to their filters', async () => {
    const { user } = await fixture();
    await pool.query('UPDATE accounts SET display_name=$2 WHERE id=$1', [user, '字面%_名字']);
    const exact = await service.listUsers({ search: '字面%_名字' });
    expect(exact.items.map(row => row.id)).toEqual([user]);
    expect((await service.listUsers({ search: '字面%不存在' })).items).toEqual([]);
    const first = await service.listUsers({ limit: 1 });
    expect(first.nextCursor).toEqual(expect.any(String));
    const second = await service.listUsers({ limit: 1, cursor: first.nextCursor });
    expect(second.items[0]?.id).not.toBe(first.items[0]?.id);
    const decoded = JSON.parse(Buffer.from(first.nextCursor!, 'base64url').toString()) as Record<string, unknown>;
    decoded.createdAt = '2026-02-31T01:01:01.000Z';
    const invalidDate = Buffer.from(JSON.stringify(decoded)).toString('base64url');
    await expect(service.listUsers({ limit: 1, cursor: invalidDate })).rejects.toMatchObject({ status: 400 });
    await expect(service.listUsers({ limit: 1, status: 'DISABLED', cursor: first.nextCursor })).rejects.toMatchObject({ status: 400 });
    await expect(service.listMemberships({ status: 'PENDING' })).rejects.toMatchObject({ status: 400 });
    await expect(service.listUsers({ cursor: 'not-a-valid-cursor' })).rejects.toMatchObject({ status: 400 });
  });

  it('keeps microsecond precision when moving between pages', async () => {
    const marker = `pagination-${randomUUID()}`;
    const ids = [randomUUID(), randomUUID(), randomUUID()];
    accounts.push(...ids);
    for (const [index, id] of ids.entries()) {
      const created = ['2026-11-12T06:00:00.123456Z', '2026-11-12T06:00:00.123123Z', '2026-11-12T06:00:00.123000Z'][index];
      await pool.query("INSERT INTO accounts(id,created_at,email,password_hash,display_name,role,status) VALUES($1,$2,$3,'fixture',$4,'USER','ACTIVE')", [id, created, `${id}@example.test`, marker]);
    }
    const first = await service.listUsers({ search: marker, limit: 1 });
    const second = await service.listUsers({ search: marker, limit: 1, cursor: first.nextCursor });
    const third = await service.listUsers({ search: marker, limit: 1, cursor: second.nextCursor });
    expect([first.items[0]?.id, second.items[0]?.id, third.items[0]?.id]).toEqual(ids);
    expect(third.nextCursor).toBeNull();
  });

  it('rolls back account and both session types if the disable audit fails', async () => {
    const { actor, user } = await fixture();
    const session = randomUUID(), consoleSession = randomUUID();
    await pool.query(`INSERT INTO sessions(id,created_at,user_id,access_hash,refresh_hash,access_expires,refresh_expires,revoked)
      VALUES($1,$2,$3,$4,$5,'2030-01-01','2030-01-02',false)`, [session, instant, user, randomUUID(), randomUUID()]);
    await pool.query(`INSERT INTO admin_console_sessions(id,user_id,platform,created_at,access_hash,refresh_hash,access_expires,refresh_expires,revoked)
      VALUES($1,$2,'native',$3,$4,$5,'2030-01-01','2030-01-02',false)`, [consoleSession, user, instant, randomUUID(), randomUUID()]);
    const broken: PgTransactionalDriver = { query: statement => driver.query(statement),
      withTransaction<T>(work: (tx: PgDriver) => Promise<T>): Promise<T> {
        return driver.withTransaction(tx => work({ query: statement => statement.text.startsWith('INSERT INTO admin_audit_events')
          ? Promise.reject(new Error('synthetic audit failure')) : tx.query(statement) }));
      } };
    const failing = createConsoleBusiness({ driver: broken, now: () => instant });
    const key = command(actor), body = { status: 'DISABLED', expectedVersion: 0, reason: '安全停用' };
    await expect(failing.setUserStatus(user, body, key)).rejects.toThrow('synthetic audit failure');
    expect((await pool.query('SELECT status,admin_version FROM accounts WHERE id=$1', [user])).rows[0]).toEqual({ status: 'ACTIVE', admin_version: '0' });
    expect((await pool.query('SELECT revoked FROM sessions WHERE id=$1', [session])).rows[0].revoked).toBe(false);
    expect((await pool.query('SELECT revoked FROM admin_console_sessions WHERE id=$1', [consoleSession])).rows[0].revoked).toBe(false);
    expect(await service.setUserStatus(user, body, key)).toMatchObject({ status: 'DISABLED', version: 1 });
    expect((await pool.query('SELECT revoked FROM sessions WHERE id=$1', [session])).rows[0].revoked).toBe(true);
    expect((await pool.query('SELECT revoked FROM admin_console_sessions WHERE id=$1', [consoleSession])).rows[0].revoked).toBe(true);
    expect(await service.setUserStatus(user, body, key)).toMatchObject({ status: 'DISABLED', version: 1 });
    await expect(service.setUserStatus(user, { ...body, status: 'ACTIVE' }, key)).rejects.toMatchObject({ status: 409 });
  });

  it('revokes both session types once, advances the account version and rejects stale writes', async () => {
    const { actor, user } = await fixture();
    const session = randomUUID(), consoleSession = randomUUID();
    await pool.query(`INSERT INTO sessions(id,created_at,user_id,access_hash,refresh_hash,access_expires,refresh_expires,revoked)
      VALUES($1,$2,$3,$4,$5,'2030-01-01','2030-01-02',false)`, [session, instant, user, randomUUID(), randomUUID()]);
    await pool.query(`INSERT INTO admin_console_sessions(id,user_id,platform,created_at,access_hash,refresh_hash,access_expires,refresh_expires,revoked)
      VALUES($1,$2,'web',$3,$4,$5,'2030-01-01','2030-01-02',false)`, [consoleSession, user, instant, randomUUID(), randomUUID()]);
    const body = { reason: '安全检查', expectedVersion: 0 }, key = command(actor);
    const result = await service.revokeUserSessions(user, body, key);
    expect(result).toMatchObject({ revoked: 2, user: { status: 'ACTIVE', version: 1 } });
    expect(await service.revokeUserSessions(user, body, key)).toEqual(result);
    await expect(service.revokeUserSessions(user, body, command(actor))).rejects.toMatchObject({ status: 409 });
    const events = await service.listAudits({ userId: user });
    expect(events.items).toHaveLength(1);
    expect(events.items[0]).toMatchObject({ action: 'USER_SESSIONS_REVOKED', targetId: user, reason: '安全检查' });
    expect(JSON.stringify(events)).not.toMatch(/password|access_hash|refresh_hash/i);
    expect((await pool.query('SELECT revoked FROM sessions WHERE id=$1', [session])).rows[0].revoked).toBe(true);
    expect((await pool.query('SELECT revoked FROM admin_console_sessions WHERE id=$1', [consoleSession])).rows[0].revoked).toBe(true);
  });

  it('uses half-open intervals for active, scheduled and expired manual grants', async () => {
    const { actor, user, product } = await fixture();
    const ids = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
    const intervals = [
      ['2026-11-12T06:00:00Z', '2026-11-13T06:00:00Z', false],
      ['2026-11-13T06:00:00Z', '2026-11-14T06:00:00Z', false],
      ['2026-11-11T06:00:00Z', '2026-11-12T06:00:00Z', false],
      ['2026-11-12T06:00:00Z', '2026-11-13T06:00:00Z', true],
    ] as const;
    for (const [index, item] of intervals.entries()) await pool.query(`INSERT INTO admin_membership_grants
      (id,created_at,user_id,product_id,starts_at,expires_at,revoked,version,reason,actor_id) VALUES($1,$2,$3,$4,$5,$6,$7,0,'测试', $8)`,
      [ids[index], instant, user, product, item[0], item[1], item[2], actor]);
    const memberships = await resolveUserMemberships(driver, user, instant);
    expect(ids.map(id => memberships.find(row => row.id === `manual:${id}`)?.status)).toEqual(['ACTIVE', 'SCHEDULED', 'EXPIRED', 'REVOKED']);
    expect((await service.listMemberships({ userId: user, status: 'ACTIVE' })).items.map(row => row.id)).toEqual([`manual:${ids[0]}`]);
  });

  it('rechecks the acting administrator inside each transaction', async () => {
    const { actor, user, product } = await fixture();
    await pool.query("UPDATE accounts SET status='DISABLED' WHERE id=$1", [actor]);
    const body = { userId: user, productId: product, durationDays: 1, mode: 'IMMEDIATE', reason: '安全测试', expectedVersion: 0 };
    await expect(service.createMembership(body, command(actor))).rejects.toMatchObject({ status: 403 });
    expect((await pool.query('SELECT count(*)::int AS n FROM admin_membership_grants WHERE user_id=$1', [user])).rows[0].n).toBe(0);
  });

  it('preserves historical microseconds at an extension boundary', async () => {
    const { actor, user, product } = await fixture();
    const order = randomUUID(), entitlement = randomUUID();
    await pool.query("INSERT INTO purchase_orders(id,created_at,user_id,product_id,product_name,amount_fen,duration_days,status,refund_requested,version) VALUES($1,$2,$3,$4,'历史套餐名',100,30,'PAID',false,0)", [order, instant, user, product]);
    await pool.query("INSERT INTO entitlements(id,created_at,order_id,user_id,product_id,starts_at,expires_at,revoked) VALUES($1,$2,$3,$4,$5,$2,'2026-12-12T06:00:00.123456Z',false)",
      [entitlement, instant, order, user, product]);
    const draft = { userId: user, productId: product, durationDays: 1, mode: 'EXTEND' };
    expect(await service.previewMembership(draft)).toMatchObject({ startsAt: '2026-12-12T06:00:00.123456Z', expiresAt: '2026-12-13T06:00:00.123456Z' });
    const grant = await service.createMembership({ ...draft, reason: '精度测试', expectedVersion: 0 }, command(actor));
    expect(grant).toMatchObject({ startsAt: '2026-12-12T06:00:00.123456Z', expiresAt: '2026-12-13T06:00:00.123456Z' });
    expect((await pool.query("SELECT to_char(starts_at AT TIME ZONE 'UTC','YYYY-MM-DD HH24:MI:SS.US') AS start FROM admin_membership_grants WHERE id=$1", [grant.id.slice('manual:'.length)])).rows[0].start).toBe('2026-12-12 06:00:00.123456');
    expect((await resolveUserMemberships(driver, user, instant)).find(item => item.id === `purchase:${entitlement}`)?.productName).toBe('历史套餐名');
  });

  it('reports missing historical creation timestamps rather than inventing one', async () => {
    const { user } = await fixture();
    await pool.query('UPDATE accounts SET created_at=NULL WHERE id=$1', [user]);
    await expect(service.listUsers({ userId: user })).rejects.toMatchObject({ status: 503, code: 'INCOMPLETE_DATA' });
  });

  it('does not count an entitlement with missing dates as active', async () => {
    const { user, product } = await fixture();
    await expect(driver.withTransaction(async tx => {
      await tx.query(query('INSERT INTO entitlements(id,created_at,order_id,user_id,product_id,starts_at,expires_at,revoked) VALUES($1,$2,NULL,$3,$4,NULL,NULL,false)', [randomUUID(), instant.toISOString(), user, product]));
      const sameTransaction: PgTransactionalDriver = { query: statement => tx.query(statement), withTransaction: work => work(tx) };
      const local = createConsoleBusiness({ driver: sameTransaction, now: () => instant });
      await expect(local.overview()).rejects.toMatchObject({ status: 503, code: 'INCOMPLETE_DATA' });
      throw new Error('rollback temporary fixture');
    })).rejects.toThrow('rollback temporary fixture');
  });

  it('refuses filtered membership results and renewal when matching historical dates are unknown', async () => {
    const { user, product } = await fixture();
    await expect(driver.withTransaction(async tx => {
      await tx.query(query("INSERT INTO entitlements(id,created_at,order_id,user_id,product_id,starts_at,expires_at,revoked) VALUES($1,$2,NULL,$3,$4,'2027-01-01',NULL,false)", [randomUUID(), instant.toISOString(), user, product]));
      const sameTransaction: PgTransactionalDriver = { query: statement => tx.query(statement), withTransaction: work => work(tx) };
      const local = createConsoleBusiness({ driver: sameTransaction, now: () => instant });
      await expect(local.listMemberships({ userId: user, status: 'ACTIVE' })).rejects.toMatchObject({ status: 503, code: 'INCOMPLETE_DATA' });
      await expect(local.previewMembership({ userId: user, productId: product, durationDays: 1, mode: 'EXTEND' })).rejects.toMatchObject({ status: 503, code: 'INCOMPLETE_DATA' });
      throw new Error('rollback temporary fixture');
    })).rejects.toThrow('rollback temporary fixture');
  });

  it('rejects an inverted historical interval instead of treating it as a future membership', async () => {
    const { user, product } = await fixture();
    await expect(driver.withTransaction(async tx => {
      await tx.query(query("INSERT INTO entitlements(id,created_at,order_id,user_id,product_id,starts_at,expires_at,revoked) VALUES($1,$2,NULL,$3,$4,'2027-01-03','2027-01-02',false)", [randomUUID(), instant.toISOString(), user, product]));
      const sameTransaction: PgTransactionalDriver = { query: statement => tx.query(statement), withTransaction: work => work(tx) };
      const local = createConsoleBusiness({ driver: sameTransaction, now: () => instant });
      await expect(local.overview()).rejects.toMatchObject({ status: 503, code: 'INCOMPLETE_DATA' });
      await expect(local.previewMembership({ userId: user, productId: product, durationDays: 1, mode: 'EXTEND' })).rejects.toMatchObject({ status: 503, code: 'INCOMPLETE_DATA' });
      throw new Error('rollback temporary fixture');
    })).rejects.toThrow('rollback temporary fixture');
  });

  it('does not silently omit accounts with unknown status from overview counts', async () => {
    const { user } = await fixture();
    await expect(driver.withTransaction(async tx => {
      await tx.query(query('UPDATE accounts SET status=NULL WHERE id=$1', [user]));
      const sameTransaction: PgTransactionalDriver = { query: statement => tx.query(statement), withTransaction: work => work(tx) };
      const local = createConsoleBusiness({ driver: sameTransaction, now: () => instant });
      await expect(local.overview()).rejects.toMatchObject({ status: 503, code: 'INCOMPLETE_DATA' });
      throw new Error('rollback temporary fixture');
    })).rejects.toThrow('rollback temporary fixture');
  });

  it('reports missing required account and product fields instead of returning fabricated empty strings', async () => {
    const { user, product } = await fixture();
    await expect(driver.withTransaction(async tx => {
      const sameTransaction: PgTransactionalDriver = { query: statement => tx.query(statement), withTransaction: work => work(tx) };
      const local = createConsoleBusiness({ driver: sameTransaction, now: () => instant });
      await tx.query(query('UPDATE accounts SET display_name=NULL WHERE id=$1', [user]));
      await expect(local.listUsers({ userId: user })).rejects.toMatchObject({ status: 503, code: 'INCOMPLETE_DATA' });
      await tx.query(query('UPDATE products SET name=NULL WHERE id=$1', [product]));
      await expect(local.listProducts()).rejects.toMatchObject({ status: 503, code: 'INCOMPLETE_DATA' });
      throw new Error('rollback temporary fixture');
    })).rejects.toThrow('rollback temporary fixture');
  });

  it('does not round a historical version beyond JavaScript safe integer precision', async () => {
    const { user } = await fixture();
    await expect(driver.withTransaction(async tx => {
      await tx.query(query('UPDATE accounts SET admin_version=9007199254740993 WHERE id=$1', [user]));
      const sameTransaction: PgTransactionalDriver = { query: statement => tx.query(statement), withTransaction: work => work(tx) };
      const local = createConsoleBusiness({ driver: sameTransaction, now: () => instant });
      await expect(local.listUsers({ userId: user })).rejects.toMatchObject({ status: 503, code: 'INCOMPLETE_DATA' });
      throw new Error('rollback temporary fixture');
    })).rejects.toThrow('rollback temporary fixture');
  });

  it('does not advance a membership revision beyond safe integer precision', async () => {
    const { actor, user, product } = await fixture();
    await pool.query('UPDATE accounts SET membership_revision=9007199254740991 WHERE id=$1', [user]);
    const key = command(actor);
    await expect(service.createMembership({ userId: user, productId: product, durationDays: 1, mode: 'IMMEDIATE', reason: '版本边界', expectedVersion: 9007199254740991 }, key))
      .rejects.toMatchObject({ status: 503, code: 'INCOMPLETE_DATA' });
    expect((await pool.query('SELECT membership_revision FROM accounts WHERE id=$1', [user])).rows[0].membership_revision).toBe('9007199254740991');
    expect((await pool.query('SELECT count(*)::int AS n FROM admin_commands WHERE actor_id=$1 AND idempotency_key=$2', [actor, key.idempotencyKey])).rows[0].n).toBe(0);
    expect((await pool.query('SELECT count(*)::int AS n FROM admin_membership_grants WHERE user_id=$1', [user])).rows[0].n).toBe(0);
  });
});
