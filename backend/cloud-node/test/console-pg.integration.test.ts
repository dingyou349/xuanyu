import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { createNodePgDriver, createNodePgPool } from '../src/repos/pg/nodeDriver.js';
import { createPersistentAuthRuntime } from '../src/auth/persistent.js';
import { hashPassword } from '../src/auth/password.js';
import { createPgAuthThrottle } from '../src/auth/throttle.js';
import { createConsoleServer } from '../src/console/server.js';

const enabled = process.env.HOROSA_TEST_PG_URL;
const suite = enabled ? describe : describe.skip;
const NOW = new Date('2026-11-12T06:00:00.000Z');
const ORIGIN = 'http://127.0.0.1:5199';
const password = 'Synthetic-console-fixture-Only9';

suite('PostgreSQL console: scoped sessions and atomic administration', () => {
  const parsed = new URL(enabled ?? 'postgresql://127.0.0.1/test');
  const pool = new pg.Pool({ host: parsed.hostname, port: Number(parsed.port || 5432), database: parsed.pathname.slice(1),
    user: process.env.HOROSA_TEST_PG_USER ?? parsed.username, password: process.env.HOROSA_TEST_PG_PASSWORD ?? '', max: 10 });
  const driver = createNodePgDriver(pool);
  const auth = createPersistentAuthRuntime({ driver, env: { HOROSA_JWT_SECRET: 'synthetic-fixture-not-a-deployment-key', HOROSA_BCRYPT_COST: '4' } });
  const authThrottle=createPgAuthThrottle(driver,randomUUID()+randomUUID());
  const accountIds: string[] = [];
  const productIds: string[] = [];
  let app: FastifyInstance;
  let owner: {id:string;email:string};
  let member: {id:string;email:string};
  let token = '';
  let cookie = '';
  const hdr = () => ({ authorization: `Bearer ${token}`, origin: ORIGIN });
  const account = async (role = 'USER', status = 'ACTIVE') => {
    const created = await auth.users.insert({ email: `${randomUUID()}@example.test`, passwordHash: await hashPassword(password, 4), displayName: '测试用户', role, status, createdAt: NOW });
    accountIds.push(created.id); return created;
  };
  beforeAll(async () => {
    owner = await account('ADMIN'); member = await account();
    app = await createConsoleServer({ driver, auth, authThrottle, origins: [ORIGIN], secureCookies: false, now: () => NOW });
    const logged = await app.inject({ method: 'POST', url: '/api/v1/admin/console/session/login', headers: { origin: ORIGIN },
      payload: { email: owner.email, password, platform: 'web' } });
    expect(logged.statusCode).toBe(200);
    token = logged.json().accessToken;
    cookie = String(logged.headers['set-cookie']).split(';')[0]!;
  });
  afterAll(async () => {
    if (app) await app.close();
    for (const id of accountIds) {
      await pool.query('DELETE FROM admin_commands WHERE actor_id=$1', [id]);
      await pool.query('DELETE FROM admin_audit_events WHERE actor_id=$1 OR target_id=$1', [id]);
      await pool.query('DELETE FROM admin_console_sessions WHERE user_id=$1', [id]);
      await pool.query('DELETE FROM admin_membership_grants WHERE user_id=$1 OR actor_id=$1', [id]);
      await pool.query('DELETE FROM entitlements WHERE user_id=$1', [id]);
      await pool.query('DELETE FROM purchase_orders WHERE user_id=$1', [id]);
      await pool.query('DELETE FROM sessions WHERE user_id=$1', [id]);
      await pool.query('DELETE FROM accounts WHERE id=$1', [id]);
    }
    for (const id of productIds) await pool.query('DELETE FROM products WHERE id=$1', [id]);
    await pool.end();
  });

  it('rejects anonymous, ordinary and disabled accounts; login never returns password/hash/cookie refresh tokens', async () => {
    const anonymous = await app.inject({ url: '/api/v1/admin/console/users' });
    expect(anonymous.statusCode).toBe(401);
    const normal = await app.inject({ method: 'POST', url: '/api/v1/admin/console/session/login', payload: { email: member.email, password, platform: 'native' } });
    expect(normal.statusCode).toBe(403);
    const disabled = await account('ADMIN', 'DISABLED');
    const inactive = await app.inject({ method: 'POST', url: '/api/v1/admin/console/session/login', payload: { email: disabled.email, password, platform: 'native' } });
    expect(inactive.statusCode).toBe(401);
    const logged = await app.inject({ method: 'POST', url: '/api/v1/admin/console/session/login', headers: { origin: ORIGIN }, payload: { email: owner.email, password, platform: 'web' } });
    expect(logged.json()).not.toHaveProperty('refreshToken');
    expect(logged.body).not.toContain('passwordHash');
    expect(logged.body).not.toContain(password);
    expect(logged.headers['set-cookie']).toMatch(/HttpOnly/);
    expect(logged.headers['set-cookie']).toMatch(/SameSite=Strict/);
  });

  it('rejects forged origins and rotates each web refresh only once under concurrent requests', async () => {
    const forged = await app.inject({ method: 'POST', url: '/api/v1/admin/console/session/refresh', headers: { cookie, origin: 'https://evil.invalid' }, payload: { platform: 'web' } });
    expect(forged.statusCode).toBe(403);
    const responses = await Promise.all([1,2].map(() => app.inject({ method: 'POST', url: '/api/v1/admin/console/session/refresh', headers: { cookie, origin: ORIGIN }, payload: { platform: 'web' } })));
    expect(responses.map(r => r.statusCode).sort()).toEqual([200,401]);
    const success = responses.find(r => r.statusCode === 200)!;
    token = success.json().accessToken;
    cookie = String(success.headers['set-cookie']).split(';')[0]!;
  });

  it('uses stable filtered pagination and returns no credential fields', async () => {
    const response = await app.inject({ url: '/api/v1/admin/console/users?limit=1', headers: hdr() });
    expect(response.statusCode).toBe(200);
    expect(response.json().items).toHaveLength(1);
    expect(response.json().nextCursor).toEqual(expect.any(String));
    const second = await app.inject({ url: '/api/v1/admin/console/users?limit=1&cursor='+encodeURIComponent(response.json().nextCursor), headers: hdr() });
    expect(second.json().items[0].id).not.toBe(response.json().items[0].id);
    const filtered = await app.inject({ url: '/api/v1/admin/console/users?search='+encodeURIComponent(member.email), headers: hdr() });
    expect(filtered.json().items.map((r:{id:string})=>r.id)).toEqual([member.id]);
    expect(filtered.body).not.toMatch(/password_hash|passwordHash|refresh_hash|access_hash/);
    const wrongScope = await app.inject({ url: '/api/v1/admin/console/users?status=DISABLED&cursor='+encodeURIComponent(response.json().nextCursor), headers: hdr() });
    expect(wrongScope.statusCode).toBe(400);
  });

  it('shows sign-in methods only to an authenticated administrator and preserves unknown legacy state', async () => {
    const user = await account();
    const availability = (await pool.query(`SELECT to_regclass('auth_oauth_identities') IS NOT NULL AS oauth,
      EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid='accounts'::regclass AND attname='email_verified_at' AND NOT attisdropped) AS email`)).rows[0];
    if (availability.email) await pool.query('UPDATE accounts SET email_verified_at=$2 WHERE id=$1', [user.id, NOW]);
    const subject = '707218345912986';
    if (availability.oauth) {
      await pool.query(`INSERT INTO auth_oauth_identities(provider,provider_subject,account_id,created_at)
        VALUES ('github',$1,$2,$3)`, [subject, user.id, NOW]);
    }
    const url = `/api/v1/admin/console/users/${user.id}`;
    expect((await app.inject({ url })).statusCode).toBe(401);
    const response = await app.inject({ url, headers: hdr() });
    expect(response.statusCode).toBe(200);
    expect(response.json().loginMethods).toEqual({
      passwordConfigured: true, emailVerified: availability.email ? true : null,
      oauth: availability.oauth ? [{ provider: 'github', linkedAt: NOW.toISOString() }] : null,
    });
    expect(response.body).not.toContain(subject);
    expect(response.body).not.toMatch(/password_hash|passwordHash|provider_subject/);
  });

  it('revokes a rotated native session when logout carries the immediately previous credentials', async () => {
    const logged=await app.inject({method:'POST',url:'/api/v1/admin/console/session/login',payload:{email:owner.email,password,platform:'native'}});
    expect(logged.statusCode).toBe(200);
    const previous=logged.json();
    const refreshed=await app.inject({method:'POST',url:'/api/v1/admin/console/session/refresh',payload:{platform:'native',refreshToken:previous.refreshToken}});
    expect(refreshed.statusCode).toBe(200);
    const exited=await app.inject({method:'POST',url:'/api/v1/admin/console/session/logout',headers:{authorization:'Bearer '+previous.accessToken},payload:{platform:'native',refreshToken:previous.refreshToken}});
    expect(exited.statusCode).toBe(200);
    const denied=await app.inject({url:'/api/v1/admin/console/overview',headers:{authorization:'Bearer '+refreshed.json().accessToken}});
    expect(denied.statusCode).toBe(401);
    const cannotRestore=await app.inject({method:'POST',url:'/api/v1/admin/console/session/refresh',payload:{platform:'native',refreshToken:refreshed.json().refreshToken}});
    expect(cannotRestore.statusCode).toBe(401);
  });

  it('rejects cross-origin business commands even with a valid browser access token', async () => {
    const rejected=await app.inject({method:'PATCH',url:`/api/v1/admin/console/users/${member.id}/status`,headers:{authorization:'Bearer '+token,origin:'https://evil.invalid','idempotency-key':randomUUID()},payload:{status:'DISABLED',expectedVersion:0,reason:'伪造来源测试'}});
    expect(rejected.statusCode).toBe(403);
    expect((await auth.users.findById(member.id))?.status).toBe('ACTIVE');
  });

  it('accepts existing legacy password length for login without imposing new-registration requirements', async () => {
    const existing=await auth.users.insert({email:`${randomUUID()}@example.test`,passwordHash:await hashPassword('x',4),displayName:'已有账号',role:'ADMIN',createdAt:NOW});
    accountIds.push(existing.id);
    const logged=await app.inject({method:'POST',url:'/api/v1/admin/console/session/login',payload:{email:existing.email,password:'x',platform:'native'}});
    expect(logged.statusCode).toBe(200);
    expect(logged.json().user.id).toBe(existing.id);
  });

  it('rejects incomplete historical admin identity before creating a console session', async () => {
    const incomplete=await account('ADMIN');
    await pool.query('UPDATE accounts SET created_at=NULL WHERE id=$1',[incomplete.id]);
    const logged=await app.inject({method:'POST',url:'/api/v1/admin/console/session/login',payload:{email:incomplete.email,password,platform:'native'}});
    expect(logged.statusCode).toBe(503);
    expect(logged.json().code).toBe('INCOMPLETE_DATA');
    const sessions=await pool.query('SELECT count(*)::int AS n FROM admin_console_sessions WHERE user_id=$1',[incomplete.id]);
    expect(sessions.rows[0].n).toBe(0);
  });

  it('previews and grants fixed 24-hour intervals, replays idempotently and rejects changed content', async () => {
    const id = randomUUID(); productIds.push(id);
    await pool.query('INSERT INTO products(id,created_at,name,description,amount_fen,duration_days,enabled) VALUES($1,$2,$3,$4,100,30,true)',[id,NOW,'测试套餐','仅测试']);
    const draft = { userId: member.id, productId:id, durationDays:30, mode:'EXTEND' };
    const preview = await app.inject({ method:'POST',url:'/api/v1/admin/console/memberships/preview',headers:hdr(),payload:draft });
    expect(preview.statusCode).toBe(200);
    expect(preview.json()).toMatchObject({startsAt:'2026-11-12T06:00:00.000Z',expiresAt:'2026-12-12T06:00:00.000Z',version:0});
    const command = {...draft,reason:'测试补偿',expectedVersion:0};
    const key=randomUUID();
    const create=()=>app.inject({method:'POST',url:'/api/v1/admin/console/memberships',headers:{...hdr(),'idempotency-key':key},payload:command});
    const [first,replay]=await Promise.all([create(),create()]);
    expect(first.statusCode).toBe(200); expect(replay.statusCode).toBe(200);
    expect(replay.json().id).toBe(first.json().id);
    expect(first.json().source).toBe('MANUAL');
    expect(first.json().orderId).toBeNull();
    expect(first.json().status).toBe('ACTIVE');
    const changed=await app.inject({method:'POST',url:'/api/v1/admin/console/memberships',headers:{...hdr(),'idempotency-key':key},payload:{...command,durationDays:31}});
    expect(changed.statusCode).toBe(409);
    const count=await pool.query('SELECT count(*)::int AS n FROM admin_membership_grants WHERE user_id=$1',[member.id]);
    expect(count.rows[0].n).toBe(1);
    const next=await app.inject({method:'POST',url:'/api/v1/admin/console/memberships/preview',headers:hdr(),payload:draft});
    expect(next.json()).toMatchObject({startsAt:'2026-12-12T06:00:00.000Z',expiresAt:'2027-01-11T06:00:00.000Z',version:1});
  });

  it('rejects stale membership revisions and audits successful changes only', async () => {
    const productId=productIds[0]!;
    const result=await app.inject({method:'POST',url:'/api/v1/admin/console/memberships',headers:{...hdr(),'idempotency-key':randomUUID()},payload:{userId:member.id,productId,durationDays:2,mode:'EXTEND',reason:'旧版本测试',expectedVersion:0}});
    expect(result.statusCode).toBe(409);
    const audit=await app.inject({url:'/api/v1/admin/console/audits?userId='+member.id,headers:hdr()});
    expect(audit.statusCode).toBe(200);
    expect(audit.json().items.filter((e:{action:string})=>e.action==='MEMBERSHIP_GRANTED')).toHaveLength(1);
    expect(audit.json().items[0]).toMatchObject({actorId:owner.id,targetId:member.id,reason:'测试补偿'});
  });

  it('disables an account atomically with business and console session revocation, rejects stale replay', async () => {
    const target=await account('ADMIN');
    const native=await app.inject({method:'POST',url:'/api/v1/admin/console/session/login',payload:{email:target.email,password,platform:'native'}});
    const business=await auth.sessions.insert({userId:target.id,accessHash:randomUUID(),refreshHash:randomUUID(),accessExpires:new Date('2030-01-01'),refreshExpires:new Date('2030-01-02')});
    const body={status:'DISABLED',expectedVersion:0,reason:'测试停用'};
    const disabled=await app.inject({method:'PATCH',url:`/api/v1/admin/console/users/${target.id}/status`,headers:{...hdr(),'idempotency-key':randomUUID()},payload:body});
    expect(disabled.statusCode).toBe(200);
    expect(disabled.json()).toMatchObject({status:'DISABLED',version:1});
    expect((await auth.sessions.findById(business.id))?.revoked).toBe(true);
    const denied=await app.inject({url:'/api/v1/admin/console/overview',headers:{authorization:'Bearer '+native.json().accessToken}});
    expect(denied.statusCode).toBe(401);
    const stale=await app.inject({method:'PATCH',url:`/api/v1/admin/console/users/${target.id}/status`,headers:{...hdr(),'idempotency-key':randomUUID()},payload:{...body,status:'ACTIVE'}});
    expect(stale.statusCode).toBe(409);
    const self=await app.inject({method:'PATCH',url:`/api/v1/admin/console/users/${owner.id}/status`,headers:{...hdr(),'idempotency-key':randomUUID()},payload:body});
    expect(self.statusCode).toBe(409);
  });

  it('survives an application restart and logs out without accepting the old refresh cookie', async () => {
    await app.close();
    app=await createConsoleServer({driver,auth,authThrottle,origins:[ORIGIN],secureCookies:false,now:()=>NOW});
    const restored=await app.inject({url:'/api/v1/admin/console/users/'+member.id,headers:hdr()});
    expect(restored.statusCode).toBe(200);
    expect(restored.json().memberships).toHaveLength(1);
    const logout=await app.inject({method:'POST',url:'/api/v1/admin/console/session/logout',headers:{...hdr(),cookie},payload:{platform:'web'}});
    expect(logout.statusCode).toBe(200);
    const stale=await app.inject({method:'POST',url:'/api/v1/admin/console/session/refresh',headers:{cookie,origin:ORIGIN},payload:{platform:'web'}});
    expect(stale.statusCode).toBe(401);
  });

  it('reconnects the same management app after PostgreSQL closes an idle connection', async () => {
    const warnings: string[] = [];
    const livePool = createNodePgPool({ host: parsed.hostname, port: Number(parsed.port || 5432),
      database: parsed.pathname.slice(1), user: process.env.HOROSA_TEST_PG_USER ?? parsed.username,
      password: process.env.HOROSA_TEST_PG_PASSWORD ?? '', max: 1, connectionTimeoutMillis: 3000, idleTimeoutMillis: 0 },
    message => warnings.push(message));
    const liveDriver = createNodePgDriver(livePool);
    const liveAuth = createPersistentAuthRuntime({ driver: liveDriver,
      env: { HOROSA_JWT_SECRET: 'synthetic-fixture-not-a-deployment-key', HOROSA_BCRYPT_COST: '4' } });
    let liveApp: FastifyInstance | undefined;
    try {
      liveApp = await createConsoleServer({ driver: liveDriver, auth: liveAuth, origins: [ORIGIN] });
      expect((await liveApp.inject({ url: '/healthz' })).statusCode).toBe(200);
      const before = (await livePool.query<{ pid: number }>('SELECT pg_backend_pid() AS pid')).rows[0]!.pid;
      expect(livePool.idleCount).toBe(1);
      const stopped = await pool.query<{ stopped: boolean }>('SELECT pg_terminate_backend($1) AS stopped', [before]);
      expect(stopped.rows[0]?.stopped).toBe(true);
      await expect.poll(() => warnings).toEqual(['PostgreSQL idle connection closed unexpectedly']);
      expect(livePool.idleCount).toBe(0);
      expect((await liveApp.inject({ url: '/healthz' })).statusCode).toBe(200);
      const after = (await livePool.query<{ pid: number }>('SELECT pg_backend_pid() AS pid')).rows[0]!.pid;
      expect(after).not.toBe(before);
    } finally {
      await liveApp?.close();
      await livePool.end();
    }
  });
});
