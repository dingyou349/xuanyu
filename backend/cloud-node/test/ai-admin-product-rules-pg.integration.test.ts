import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createConsoleBusiness } from '../src/console/business.js';
import { createNodePgDriver } from '../src/repos/pg/nodeDriver.js';
import type { PgDriver, PgTransactionalDriver } from '../src/repos/pg/driver.js';
import { createConsoleServer } from '../src/console/server.js';
import { createPersistentAuthRuntime } from '../src/auth/persistent.js';
import { hashPassword } from '../src/auth/password.js';

const address = process.env.HOROSA_TEST_PG_URL;
if (!address) throw new Error('Explicit isolated PostgreSQL URL required');
const url = new URL(address);
if (url.hostname !== '127.0.0.1' || url.port !== '55435' || url.username !== 'horosa_test' || url.pathname !== '/horosa_test_ai_orders') throw new Error('Unsafe AI admin rules fixture address');
const pool = new pg.Pool({ connectionString: address, max: 5 });
const driver = createNodePgDriver(pool);
const business = createConsoleBusiness({ driver }) as unknown as {
  getProductAiRule(id: string): Promise<unknown>;
  listBenefits(params: Record<string, unknown>): Promise<{items: Array<Record<string, unknown>>;nextCursor: string | null}>;
  overview(): Promise<{ memberships: {active: number} }>;
};
const product = '00000000-0000-4000-8000-000000000001';
const rule = { dailyUnits: 100, modelUnits: { 'synthetic-model': 5 } };

async function resetFixture(installed = true) {
  const identity = (await pool.query('SELECT current_database() AS db, current_user AS role, version() AS version')).rows[0];
  expect(identity.db).toBe('horosa_test_ai_orders');
  expect(identity.role).toBe('horosa_test');
  console.info(`AI admin rule fixture: ${identity.db}, ${identity.role}, loopback host port 55435, ${identity.version}`);
  await pool.query('DROP SCHEMA IF EXISTS quality CASCADE; DROP SCHEMA public CASCADE; CREATE SCHEMA public');
  const migrations = ['1700000000000_baseline.sql', 'console/001_console.sql', 'console/002_product_version.sql', 'console/003_model_policy.sql', 'console/004_ai_providers.sql'];
  if (installed) migrations.push('console/005_ai_commerce.sql');
  for (const name of migrations) await pool.query((await readFile(new URL(`../migrations/${name}`, import.meta.url), 'utf8')).split('-- Down Migration')[0]!);
  await pool.query("INSERT INTO products(id,created_at,name,description,amount_fen,duration_days,enabled) VALUES($1,now(),'Fixture','',100,30,true)", [product]);
}

describe('AI product rules for the management console', () => {
  beforeEach(() => resetFixture());
  afterAll(() => pool.end());
  it('reads the actual AI-only head and preserves a never-published membership as legacy', async () => {
    expect(await business.getProductAiRule(product)).toEqual({ productType: 'MEMBERSHIP', ruleVersion: null, aiRule: null });
    await pool.query('INSERT INTO ai_product_rule_versions(product_id,version,product_type,rule_json) VALUES($1,1,$2,$3::jsonb)', [product, 'AI_ONLY', JSON.stringify(rule)]);
    await pool.query('INSERT INTO ai_product_rules(product_id,rule_version) VALUES($1,1)', [product]);
    expect(await business.getProductAiRule(product)).toEqual({ productType: 'AI_ONLY', ruleVersion: 1, aiRule: rule });
  });
  it('does not invent an unconfigured rule when the migration is missing', async () => {
    await resetFixture(false);
    await expect(business.getProductAiRule(product)).rejects.toMatchObject({ status: 503 });
  });
  it('fails closed when a published rule head is missing', async () => {
    await pool.query('INSERT INTO ai_product_rule_versions(product_id,version,product_type,rule_json) VALUES($1,1,$2,$3::jsonb)', [product, 'AI_ONLY', JSON.stringify(rule)]);
    await expect(business.getProductAiRule(product)).rejects.toMatchObject({ status: 503 });
  });
  it('rejects a nonexistent product', async () => {
    await expect(business.getProductAiRule('missing-product')).rejects.toMatchObject({ status: 404 });
  });
  it('labels purchased, manual and legacy benefits by their original snapshots and excludes AI-only from membership totals', async () => {
    await pool.query("INSERT INTO accounts(id,created_at,email,display_name,role,status) VALUES('u1',now(),'fixture@example.test','Fixture','USER','ACTIVE'),('admin',now(),'admin@example.test','Admin','ADMIN','ACTIVE')");
    await pool.query("INSERT INTO products(id,created_at,name,description,amount_fen,duration_days,enabled) VALUES('member',now(),'Membership','',100,30,true)");
    await pool.query('INSERT INTO ai_product_rule_versions(product_id,version,product_type,rule_json) VALUES($1,1,$2,$3::jsonb)', [product, 'AI_ONLY', JSON.stringify(rule)]);
    await pool.query("INSERT INTO ai_product_rule_versions(product_id,version,product_type,rule_json) VALUES('member',1,'MEMBERSHIP',$1::jsonb)", [JSON.stringify(rule)]);
    await pool.query("INSERT INTO admin_membership_grants(id,created_at,user_id,product_id,starts_at,expires_at,revoked,version,reason,actor_id) VALUES('ai-grant',now(),'u1',$1,now()-interval '1 day',now()+interval '29 days',false,0,'fixture','admin'),('legacy-grant',now()-interval '1 second','u1','member',now()-interval '1 day',now()+interval '29 days',false,0,'fixture','admin')", [product]);
    await pool.query("INSERT INTO ai_grant_snapshots(grant_id,user_id,product_id,rule_version,product_type,product_name,duration_days,rule_json) VALUES('ai-grant','u1',$1,1,'AI_ONLY','Fixture',30,$2::jsonb)", [product, JSON.stringify(rule)]);
    await pool.query("INSERT INTO purchase_orders(id,created_at,user_id,product_id,product_name,amount_fen,duration_days,status,refund_requested,version) VALUES('order-1',now(),'u1','member','Membership',100,30,'PAID',false,0)");
    await pool.query("INSERT INTO entitlements(id,created_at,order_id,user_id,product_id,starts_at,expires_at,revoked) VALUES('e1',now()-interval '2 seconds','order-1','u1','member',now()-interval '1 day',now()+interval '29 days',false)");
    await pool.query("INSERT INTO ai_order_snapshots(order_id,user_id,product_id,rule_version,product_type,product_name,amount_fen,duration_days,rule_json) VALUES('order-1','u1','member',1,'MEMBERSHIP','Membership',100,30,$1::jsonb)", [JSON.stringify(rule)]);
    const first = await business.listBenefits({userId:'u1',limit:2});
    expect(first.items).toHaveLength(2); expect(first.nextCursor).toBeTruthy();
    const second = await business.listBenefits({userId:'u1',limit:2,cursor:first.nextCursor});
    const all = [...first.items,...second.items];
    expect(all).toHaveLength(3);
    expect(all.find(item => item.id === 'manual:ai-grant')).toMatchObject({productType:'AI_ONLY',snapshotAvailable:true,ruleVersion:1,aiRule:rule,source:'MANUAL'});
    expect(all.find(item => item.id === 'manual:legacy-grant')).toMatchObject({productType:'MEMBERSHIP',snapshotAvailable:false,ruleVersion:null,aiRule:null});
    expect(all.find(item => item.id === 'purchase:e1')).toMatchObject({productType:'MEMBERSHIP',snapshotAvailable:true,ruleVersion:1,aiRule:rule,source:'PURCHASE',orderId:'order-1'});
    expect((await business.overview()).memberships.active).toBe(2);
    expect((await business.listBenefits({userId:'other'})).items).toEqual([]);
  });
  it('keeps legacy benefit history readable when AI storage has never been installed', async () => {
    await resetFixture(false);
    await pool.query("INSERT INTO accounts(id,created_at,email,display_name,role,status) VALUES('u1',now(),'fixture@example.test','Fixture','USER','ACTIVE'),('admin',now(),'admin@example.test','Admin','ADMIN','ACTIVE')");
    await pool.query("INSERT INTO admin_membership_grants(id,created_at,user_id,product_id,starts_at,expires_at,revoked,version,reason,actor_id) VALUES('legacy',now(),'u1',$1,now()-interval '1 day',now()+interval '29 days',false,0,'fixture','admin')", [product]);
    expect((await business.listBenefits({})).items).toMatchObject([{id:'manual:legacy',productType:'MEMBERSHIP',snapshotAvailable:false,ruleVersion:null,aiRule:null}]);
    expect((await business.overview()).memberships.active).toBe(1);
  });
  it.each(['overview','listBenefits'] as const)('holds the migration boundary while %s reads legacy storage', async method => {
    await resetFixture(false);
    let entered!:()=>void, resume!:()=>void;
    const waiting = new Promise<void>(resolve=>{entered=resolve;});
    const gate = new Promise<void>(resolve=>{resume=resolve;});
    let paused = false;
    const wrap = (db:PgDriver):PgDriver => ({query:async q=>{
      const result=await db.query(q);
      if (!paused && q.text.includes("to_regclass('public.ai_commerce_state')")) { paused=true; entered(); await gate; }
      return result;
    }});
    const observed:PgTransactionalDriver={query:q=>wrap(driver).query(q),withTransaction:work=>driver.withTransaction(tx=>work(wrap(tx)))};
    const reader=createConsoleBusiness({driver:observed});
    const pending=method==='overview' ? reader.overview() : reader.listBenefits({});
    const lock=await pool.connect();
    try {
      await waiting;
      await lock.query('BEGIN');
      await lock.query("SET LOCAL lock_timeout='200ms'");
      let code:string|undefined;
      try { await lock.query('SELECT pg_advisory_xact_lock($1,$2)', [0x484f524f,0x5341434f]); }
      catch (error) { code=(error as {code?:string}).code; }
      expect(code).toBe('55P03');
    } finally {
      await lock.query('ROLLBACK'); lock.release(); resume();
      await pending;
    }
  });
  it('serves real typed records through an authenticated loopback console listener', async () => {
    const password='Synthetic-Console-Fixture9';
    await pool.query((await readFile(new URL('../migrations/ai/202611100002_auth_throttle.sql',import.meta.url),'utf8')).split('-- Down Migration')[0]!);
    await pool.query("INSERT INTO accounts(id,created_at,email,display_name,role,status,password_hash) VALUES('u1',now(),'u@example.test','User','USER','ACTIVE',NULL),('admin',now(),'admin@example.test','Admin','ADMIN','ACTIVE',$1)", [await hashPassword(password,4)]);
    await pool.query('INSERT INTO ai_product_rule_versions(product_id,version,product_type,rule_json) VALUES($1,1,$2,$3::jsonb)', [product,'AI_ONLY',JSON.stringify(rule)]);
    await pool.query('INSERT INTO ai_product_rules(product_id,rule_version) VALUES($1,1)', [product]);
    await pool.query("INSERT INTO admin_membership_grants(id,created_at,user_id,product_id,starts_at,expires_at,revoked,version,reason,actor_id) VALUES('new',now(),'u1',$1,now()-interval '1 day',now()+interval '29 days',false,0,'fixture','admin'),('old',now()-interval '1 second','u1',$1,now()-interval '1 day',now()+interval '29 days',false,0,'fixture','admin')",[product]);
    await pool.query("INSERT INTO ai_grant_snapshots(grant_id,user_id,product_id,rule_version,product_type,product_name,duration_days,rule_json) VALUES('new','u1',$1,1,'AI_ONLY','Fixture',30,$2::jsonb)",[product,JSON.stringify(rule)]);
    const auth=createPersistentAuthRuntime({driver,env:{HOROSA_JWT_SECRET:'synthetic-jwt-secret-at-least-32-bytes',HOROSA_BCRYPT_COST:'4'}});
    const app=await createConsoleServer({driver,auth,origins:['http://127.0.0.1:5199']});
    const base=await app.listen({host:'127.0.0.1',port:0});
    console.info(`Owned console listener ${base}`);
    try {
      expect((await fetch(`${base}/api/v2/admin/console/benefits`)).status).toBe(401);
      const login=await fetch(`${base}/api/v1/admin/console/session/login`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'admin@example.test',password,platform:'native'})});
      expect(login.status).toBe(200);
      const {accessToken}=await login.json() as {accessToken:string};
      const headers={authorization:`Bearer ${accessToken}`};
      const response=await fetch(`${base}/api/v2/admin/console/benefits?userId=u1&limit=1`,{headers});
      expect(response.status).toBe(200);
      const first=await response.json() as {items:Array<Record<string,unknown>>;nextCursor:string};
      expect(first.items).toMatchObject([{id:'manual:new',productType:'AI_ONLY',snapshotAvailable:true,ruleVersion:1,aiRule:rule}]);
      const page=await fetch(`${base}/api/v2/admin/console/benefits?userId=u1&limit=1&cursor=${encodeURIComponent(first.nextCursor)}`,{headers});
      expect((await page.json() as {items:unknown[]}).items).toMatchObject([{id:'manual:old',productType:'MEMBERSHIP',snapshotAvailable:false}]);
      const current=await fetch(`${base}/api/v2/admin/console/products/${product}/ai-rule`,{headers});
      expect(await current.json()).toEqual({productType:'AI_ONLY',ruleVersion:1,aiRule:rule});
      await pool.query("UPDATE accounts SET role='USER' WHERE id='admin'");
      expect((await fetch(`${base}/api/v2/admin/console/benefits`,{headers})).status).toBe(403);
    } finally {
      await app.close();
      await expect(fetch(`${base}/healthz`)).rejects.toThrow();
    }
  },30_000);
});
