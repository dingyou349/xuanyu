import { createCipheriv, createSign, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildServer } from '../src/app.js';
import { createPersistentOrderRuntime } from '../src/orders/persistent.js';
import { createHeaderPrincipalResolver } from '../src/auth/principal.js';
import { createNodePgDriver } from '../src/repos/pg/nodeDriver.js';
import { createConsoleBusiness } from '../src/console/business.js';
import { resolveUserMemberships } from '../src/memberships/resolver.js';
import { createPersistentAuthRuntime } from '../src/auth/persistent.js';
import { hashPassword } from '../src/auth/password.js';
import { apiErrors } from '../src/errors.js';
import type { PaymentProviderPort } from '../src/orders/providers.js';
import type { PgDriver, PgTransactionalDriver } from '../src/repos/pg/driver.js';
import { loadParityFixtures, paymentsSettingsFor } from './payments-fixtures.js';
import { configFromEnv } from './helpers.js';

const address = process.env.HOROSA_TEST_PG_URL;
if (!address) throw new Error('Explicit isolated PostgreSQL URL required');
const url = new URL(address);
if (url.hostname !== '127.0.0.1' || url.port !== '55435' || url.username !== 'horosa_test' || url.password || url.search || url.hash || url.pathname !== '/horosa_test_ai_orders') throw new Error('Unsafe commerce fixture address');
const pool = new pg.Pool({connectionString:address,max:10});
const driver = createNodePgDriver(pool);
const user = {userId:'synthetic-user',role:'USER' as const};
const ai = '00000000-0000-4000-8000-000000000001';
const member = '00000000-0000-4000-8000-000000000002';
const rule = {dailyUnits:100,modelUnits:{'synthetic-model':5}};
const memberRule = {dailyUnits:60,modelUnits:{'second-model':3}};
const at = new Date('2026-11-13T00:00:00Z');
const admin = {userId:'synthetic-admin',role:'ADMIN' as const};
const secret = randomUUID()+randomUUID();
const confirm = (order: {id:string;amountFen:number}, refund=false) => ({provider:'wechat' as const,orderId:order.id,transactionId:`trade-${order.id}`,appId:'fixture-app',merchantId:'fixture-merchant',amountFen:order.amountFen,currency:'CNY',state:'SUCCESS',refund});
const providers:PaymentProviderPort = {
  require(p){if(!p)throw apiErrors.paymentNotConfigured();},
  setting(_p,k){return k==='app-id'?'fixture-app':k==='merchant-id'?'fixture-merchant':'';},
  async pay(){return {codeUrl:'test://synthetic'};},async sync(o){return confirm(o);},async refund(o){return confirm(o,true);}
};
const runtime = (db:PgTransactionalDriver=driver) => createPersistentOrderRuntime({driver:db,resolvePrincipal:createHeaderPrincipalResolver(),commerceSecret:secret,providers,now:()=>at});
const business = (db:PgTransactionalDriver=driver) => createConsoleBusiness({driver:db,now:()=>at});
const command=()=>({userId:admin.userId,idempotencyKey:randomUUID(),requestId:randomUUID()});
const draft = (productId=ai) => ({productId,idempotencyKey:randomUUID()});
const publish=(productId:string,aiRule:unknown,productType='AI_ONLY',db:PgTransactionalDriver=driver)=>business(db).publishProductRule(productId,{productType,aiRule,expectedVersion:1,reason:'Synthetic rule edit'},command());
const fault=(text:string):PgTransactionalDriver=>({query:q=>driver.query(q),withTransaction:<T>(work:(db:PgDriver)=>Promise<T>)=>driver.withTransaction(db=>work({query:q=>q.text.startsWith(text)?Promise.reject(new Error('synthetic audit failure')):db.query(q)}))});
async function paid(productId=ai, rt=runtime()) {const o=await rt.commerce.create(user,draft(productId));await rt.service.payOrder(user,o.id,{provider:'wechat',scene:'native'},'127.0.0.1');await rt.sink.confirm(confirm(o));return o;}
async function count(table:string) {return (await pool.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n;}



async function authenticatedServer(options: { afterAuth?: () => Promise<void>; paymentProviders?: PaymentProviderPort } = {}) {
  const baseAuth=createPersistentAuthRuntime({driver,env:{HOROSA_JWT_SECRET:randomUUID()+randomUUID(),HOROSA_BCRYPT_COST:'4'}});
  const resolvePrincipal:typeof baseAuth.resolvePrincipal=async request=>{const principal=await baseAuth.resolvePrincipal(request);await options.afterAuth?.();return principal;};
  const auth={...baseAuth,resolvePrincipal};
  const password=randomUUID()+'A9!', hash=await hashPassword(password,4);
  await pool.query('UPDATE accounts SET password_hash=$1 WHERE id=$2',[hash,user.userId]);
  await pool.query("INSERT INTO accounts(id,created_at,email,password_hash,display_name,role,status) VALUES('other-user',now(),'other@example.test',$1,'Other','USER','ACTIVE')",[hash]);
  const token=(await auth.service.login({email:'synthetic@example.test',password},'127.0.0.1')).accessToken;
  const other=(await auth.service.login({email:'other@example.test',password},'127.0.0.1')).accessToken;
  const rt=createPersistentOrderRuntime({driver,resolvePrincipal,commerceSecret:secret,providers:options.paymentProviders??providers,now:()=>at});
  const app=await buildServer({config:configFromEnv(),auth,orderRuntime:rt,membershipResolver:userId=>resolveUserMemberships(driver,userId,at),publicApi:true,chatQuota:{reserve:async()=>{}},authThrottle:{check:async()=>{}}});
  return {app,rt,headers:{authorization:`Bearer ${token}`},otherHeaders:{authorization:`Bearer ${other}`}};
}

async function resetFixture(includeAi = true) {
    expect((await pool.query('SELECT current_database() AS name, current_user AS "role", inet_server_port() AS port')).rows[0])
      .toEqual({name:'horosa_test_ai_orders',role:'horosa_test',port:5432});
    await pool.query('DROP SCHEMA IF EXISTS quality CASCADE; DROP SCHEMA public CASCADE; CREATE SCHEMA public');
    for(const name of ['1700000000000_baseline.sql','console/001_console.sql','console/002_product_version.sql','console/003_model_policy.sql','console/004_ai_providers.sql','console/005_ai_commerce.sql']) {
      if (!includeAi && name === 'console/005_ai_commerce.sql') continue;
      await pool.query((await readFile(new URL(`../migrations/${name}`,import.meta.url),'utf8')).split('-- Down Migration')[0]!);
    }
    await pool.query("INSERT INTO accounts(id,created_at,email,display_name,role,status) VALUES($1,now(),'synthetic@example.test','Fixture','USER','ACTIVE'),('synthetic-admin',now(),'admin@example.test','Admin','ADMIN','ACTIVE')",[user.userId]);
    for(const [id,type] of [[ai,'AI_ONLY'],[member,'MEMBERSHIP']]) {
      await pool.query("INSERT INTO products(id,created_at,name,description,amount_fen,duration_days,enabled) VALUES($1,now(),$2,'Fixture',100,30,true)",[id,type]);
      if (!includeAi) continue;
      await pool.query('INSERT INTO ai_product_rule_versions(product_id,version,product_type,rule_json) VALUES($1,1,$2,$3::jsonb)',[id,type,JSON.stringify(id===member?memberRule:rule)]);
      await pool.query('INSERT INTO ai_product_rules(product_id,rule_version) VALUES($1,1)',[id]);
    }
    if (includeAi) {
      await pool.query("INSERT INTO ai_platform_models(id) VALUES('synthetic-model'),('second-model')");
      await pool.query('UPDATE ai_commerce_state SET enabled=true');
    }
}

describe('AI commerce using isolated PostgreSQL',()=>{
  afterAll(()=>pool.end());
  beforeEach(()=>resetFixture());
  it('excludes AI-only products from the unchanged v1 product view',async()=>{
    expect((await runtime().service.listProducts()).map(p=>p.id)).toEqual([member]);
  });
  it('rejects buying an AI-only product through v1',async()=>{
    await expect(runtime().service.create(user,{productId:ai})).rejects.toMatchObject({status:404});
  });
  it('fails closed if the restricted commerce server has no shared persistent authentication',async()=>{
    const app=await buildServer({config:configFromEnv(),orderRuntime:runtime(),publicApi:true,chatQuota:{reserve:async()=>{}},authThrottle:{check:async()=>{}}});
    try { expect((await app.inject({method:'GET',url:'/api/v2/products'})).statusCode).toBe(503); }
    finally {await app.close();}
  });
  it('freezes rule/type/price/duration and returns the original order on concurrent account-bound replay',async()=>{
    const rt=runtime(), body=draft(), [a,b]=await Promise.all([rt.commerce.create(user,body),runtime().commerce.create(user,body)]);
    expect(a).toEqual(b); expect(a).toMatchObject({productType:'AI_ONLY',ruleVersion:1,aiRule:rule,durationDays:30,amountFen:100});
    await publish(ai,{dailyUnits:20,modelUnits:{'second-model':2}},'MEMBERSHIP');
    await pool.query('UPDATE products SET amount_fen=200,duration_days=5 WHERE id=$1',[ai]);
    expect(await rt.commerce.create(user,body)).toEqual(a);
    await expect(rt.commerce.create(user,{...body,productId:member})).rejects.toMatchObject({status:409});
    await expect(rt.commerce.create(user,{...body,requestDigest:'a'.repeat(64)})).rejects.toMatchObject({status:400});
    const other={userId:'other',role:'USER' as const};
    await pool.query("INSERT INTO accounts(id,email,created_at,role,status) VALUES('other','other@example.test',now(),'USER','ACTIVE')");
    const separate=await rt.commerce.create(other,body);expect(separate.id).not.toBe(a.id);
    await expect(rt.commerce.getOrder(other,a.id)).rejects.toMatchObject({status:404});
    expect(await count('purchase_orders')).toBe(2);expect(await count('ai_order_commands')).toBe(2);
    expect(await rt.service.getOrder(user,a.id)).toEqual({id:a.id,productId:ai,productName:'AI_ONLY',amountFen:100,status:'PENDING',createdAt:a.createdAt});
    expect(await rt.service.listOrders(user)).toHaveLength(1);
  });
  it('grants the frozen benefit once on verified replay and refunds only its own entitlement',async()=>{
    const rt=runtime(), a=await rt.commerce.create(user,draft()), b=await paid(member,rt);
    await publish(ai,{dailyUnits:20,modelUnits:{'second-model':2}},'MEMBERSHIP');
    await rt.service.payOrder(user,a.id,{provider:'wechat',scene:'native'},'127.0.0.1');
    await Promise.all([rt.sink.confirm(confirm(a)),runtime().sink.confirm(confirm(a))]);
    expect(await count('ai_benefits')).toBe(2);expect(await count('entitlements')).toBe(2);
    const benefits=await rt.commerce.listBenefits(user);
    expect(benefits.find(x=>x.orderId===a.id)).toMatchObject({productType:'AI_ONLY',ruleVersion:1,aiRule:rule});
    expect(await rt.service.listEntitlements(user)).toHaveLength(1);
    expect(await resolveUserMemberships(driver,user.userId,at)).toHaveLength(1);
    const untouched=(await pool.query('SELECT row_to_json(e)::text AS raw FROM entitlements e WHERE order_id=$1',[b.id])).rows;
    await rt.service.refundOrder(admin,a.id);await rt.sink.confirm(confirm(a,true));
    expect((await rt.commerce.listBenefits(user)).find(x=>x.orderId===a.id)?.status).toBe('REVOKED');
    expect((await pool.query('SELECT row_to_json(e)::text AS raw FROM entitlements e WHERE order_id=$1',[b.id])).rows).toEqual(untouched);
    expect(await count('ai_benefits')).toBe(2);
  });
  it('appends exact 24-hour same-product periods with six fractional digits while different products overlap',async()=>{
    await pool.query("INSERT INTO admin_membership_grants(id,created_at,user_id,product_id,starts_at,expires_at,reason,actor_id) VALUES('legacy-grant',now(),$1,$2,'2026-11-01T00:00:00.123456Z','2026-12-01T00:00:00.123456Z','fixture',$3)",[user.userId,ai,admin.userId]);
    const a=await paid(), b=await paid(), c=await paid(member);
    const rows=(await pool.query("SELECT order_id,to_char(starts_at AT TIME ZONE 'UTC','YYYY-MM-DD HH24:MI:SS.US') AS start,to_char(expires_at AT TIME ZONE 'UTC','YYYY-MM-DD HH24:MI:SS.US') AS finish,extract(epoch from expires_at-starts_at)::int AS seconds FROM entitlements ORDER BY starts_at")).rows;
    expect(rows.find(r=>r.order_id===a.id)).toMatchObject({start:'2026-12-01 00:00:00.123456',finish:'2026-12-31 00:00:00.123456',seconds:30*86400});
    expect(rows.find(r=>r.order_id===b.id)).toMatchObject({start:'2026-12-31 00:00:00.123456',finish:'2027-01-30 00:00:00.123456'});
    expect(rows.find(r=>r.order_id===c.id)).toMatchObject({start:'2026-11-13 00:00:00.000000'});
  });
  it('leaves historical orders and grants without inferred snapshots after a rule/type change',async()=>{
    await pool.query('UPDATE ai_commerce_state SET enabled=false');
    const rt=runtime(), old=await rt.service.create(user,{productId:member});
    const body={userId:user.userId,productId:member,durationDays:2,mode:'EXTEND',expectedVersion:0,reason:'Synthetic grant'};
    await business().createMembership(body,command());
    await pool.query('UPDATE ai_commerce_state SET enabled=true');
    await publish(member,rule,'AI_ONLY');
    await rt.service.payOrder(user,old.id,{provider:'wechat',scene:'native'},'127.0.0.1');await rt.sink.confirm(confirm(old));
    expect(await count('ai_order_snapshots')).toBe(0);expect(await count('ai_grant_snapshots')).toBe(0);expect(await count('ai_benefits')).toBe(0);
    expect(await rt.commerce.getOrder(user,old.id)).toMatchObject({productType:'MEMBERSHIP',ruleVersion:null,aiRule:null});
    expect(await rt.service.listEntitlements(user)).toHaveLength(1);expect(await resolveUserMemberships(driver,user.userId,at)).toHaveLength(2);
  });
  it('snapshots manual grants once and revokes only the selected source',async()=>{
    const body={userId:user.userId,productId:ai,durationDays:3,mode:'EXTEND',expectedVersion:0,reason:'Synthetic grant'};
    const key=command(), grant=await business().createMembership(body,key);
    expect(await business().createMembership(body,key)).toEqual(grant);
    await publish(ai,{dailyUnits:20,modelUnits:{'second-model':2}},'MEMBERSHIP');
    await business().createMembership({...body,expectedVersion:1},command());
    expect(await count('ai_grant_snapshots')).toBe(2);expect(await count('ai_benefits')).toBe(2);
    expect(await resolveUserMemberships(driver,user.userId,at)).toHaveLength(1);
    await business().revokeMembership(grant.id,{expectedVersion:0,reason:'Synthetic revoke'},command());
    const benefits=await runtime().commerce.listBenefits(user);
    expect(benefits.filter(b=>b.status==='REVOKED')).toHaveLength(1);
    expect(benefits.find(b=>b.productType==='AI_ONLY')).toMatchObject({aiRule:rule,ruleVersion:1,status:'REVOKED'});
  });
  it('rolls back order/snapshot/idempotency rows together on audit failure',async()=>{
    const body=draft();await expect(runtime(fault('INSERT INTO audits')).commerce.create(user,body)).rejects.toThrow('synthetic audit failure');
    for(const table of ['purchase_orders','ai_order_snapshots','ai_order_commands','audits'])expect(await count(table)).toBe(0);
    expect((await runtime().commerce.create(user,body)).status).toBe('PENDING');
  });
  it('rolls back payment entitlement/benefit/status together on audit failure',async()=>{
    const rt=runtime(), order=await rt.commerce.create(user,draft());await rt.service.payOrder(user,order.id,{provider:'wechat',scene:'native'},'127.0.0.1');
    await expect(runtime(fault('INSERT INTO audits')).sink.confirm(confirm(order))).rejects.toThrow('synthetic audit failure');
    expect(await count('entitlements')).toBe(0);expect(await count('ai_benefits')).toBe(0);
    expect((await rt.commerce.getOrder(user,order.id)).status).toBe('PENDING');
  });
  it('rolls back grant snapshots and rule publication with the existing admin command/audit',async()=>{
    const db=fault('INSERT INTO admin_audit_events');
    await expect(business(db).createMembership({userId:user.userId,productId:ai,durationDays:3,mode:'EXTEND',expectedVersion:0,reason:'Synthetic grant'},command())).rejects.toThrow('synthetic audit failure');
    for(const table of ['admin_membership_grants','ai_grant_snapshots','ai_benefits','admin_commands'])expect(await count(table)).toBe(0);
    await expect(publish(ai,{dailyUnits:20,modelUnits:{'second-model':2}},'AI_ONLY',db)).rejects.toThrow('synthetic audit failure');
    expect(await count('ai_product_rule_versions')).toBe(2);expect(await count('admin_commands')).toBe(0);
  });
  it.each([null,{}, {dailyUnits:0,modelUnits:{'synthetic-model':1}},{dailyUnits:1.5,modelUnits:{'synthetic-model':1}},{dailyUnits:Number.MAX_SAFE_INTEGER+1,modelUnits:{'synthetic-model':1}},{dailyUnits:5,modelUnits:{'synthetic-model':6}},{dailyUnits:5,modelUnits:{}},{dailyUnits:5,modelUnits:{'synthetic-model':0}},{dailyUnits:5,modelUnits:{'synthetic-model':1},extra:true},{dailyUnits:5,modelUnits:{unknown:1}}])('rejects invalid or unknown-model rules without publishing %j',async invalid=>{
    await expect(publish(ai,invalid)).rejects.toMatchObject({status:400});expect(await count('ai_product_rule_versions')).toBe(2);
  });
  it('publishes immutable versions with stale-version and idempotency protection; ordinary membership may omit AI',async()=>{
    const body={productType:'MEMBERSHIP',aiRule:null,expectedVersion:1,reason:'Synthetic edit'}, key=command();
    const saved=await business().publishProductRule(member,body,key);expect(saved).toEqual({productType:'MEMBERSHIP',ruleVersion:2,aiRule:null});
    expect(await business().publishProductRule(member,body,key)).toEqual(saved);
    await expect(business().publishProductRule(member,body,command())).rejects.toMatchObject({status:409});
    await expect(pool.query('UPDATE ai_product_rule_versions SET rule_json=NULL WHERE product_id=$1',[ai])).rejects.toThrow();
    expect((await runtime().commerce.create(user,draft(member))).aiRule).toBeNull();
  });
  it('keeps disabled v1 behavior, rejects v2 sales and rejects missing secure configuration',async()=>{
    await pool.query('UPDATE ai_commerce_state SET enabled=false');
    const rt=runtime();await expect(rt.commerce.create(user,draft())).rejects.toMatchObject({status:503,code:'AI_NOT_CONFIGURED'});
    await expect(rt.commerce.listProducts()).rejects.toMatchObject({status:503});
    await rt.service.create(user,{productId:member});expect(await count('ai_order_snapshots')).toBe(0);
    await expect(business().createMembership({userId:user.userId,productId:ai,durationDays:1,mode:'EXTEND',expectedVersion:0,reason:'Synthetic grant'},command())).rejects.toMatchObject({status:503});
    expect(await count('admin_membership_grants')).toBe(0);
    await pool.query('UPDATE ai_commerce_state SET enabled=true');
    const missing=createPersistentOrderRuntime({driver,resolvePrincipal:createHeaderPrincipalResolver(),commerceSecret:''});
    await expect(missing.commerce.create(user,draft())).rejects.toMatchObject({status:503});
  });

  it('rolls back AI refund and grant revocation when their audit fails',async()=>{
    const rt=runtime(), order=await paid(ai,rt);
    const failing:PgTransactionalDriver={query:q=>driver.query(q),withTransaction:<T>(work:(db:PgDriver)=>Promise<T>)=>driver.withTransaction(db=>work({query:q=>q.text.startsWith('INSERT INTO audits')&&q.values?.[3]==='REFUND_CONFIRMED'?Promise.reject(new Error('synthetic refund audit failure')):db.query(q)}))};
    await expect(runtime(failing).service.refundOrder(admin,order.id)).rejects.toThrow('synthetic refund audit failure');
    expect((await rt.commerce.listBenefits(user))[0]?.status).toBe('ACTIVE');
    expect((await rt.commerce.getOrder(user,order.id)).status).toBe('PAID');
    const grant=await business().createMembership({userId:user.userId,productId:member,durationDays:1,mode:'EXTEND',expectedVersion:1,reason:'Synthetic grant'},command());
    await expect(business(fault('INSERT INTO admin_audit_events')).revokeMembership(grant.id,{expectedVersion:0,reason:'Synthetic revoke'},command())).rejects.toThrow('synthetic audit failure');
    expect((await rt.commerce.listBenefits(user)).filter(b=>b.status==='REVOKED')).toHaveLength(0);
  });
  it('serves v2 purchases and restricted legacy membership reads with persistent identity and orders',async()=>{
    const auth=createPersistentAuthRuntime({driver,env:{HOROSA_JWT_SECRET:randomUUID()+randomUUID(),HOROSA_BCRYPT_COST:'4'}});
    const password=randomUUID()+'A9!';await pool.query('UPDATE accounts SET password_hash=$1 WHERE id=$2',[await hashPassword(password,4),user.userId]);
    const token=(await auth.service.login({email:'synthetic@example.test',password},'127.0.0.1')).accessToken;
    const rt=createPersistentOrderRuntime({driver,resolvePrincipal:auth.resolvePrincipal,commerceSecret:secret,providers,now:()=>at});
    const injected=vi.fn(async()=>{throw new Error('injected public order handler must not run');});
    const app=await buildServer({config:configFromEnv({HOROSA_CORS_ALLOWED_ORIGINS:'https://client.example.test'}),auth,orderRuntime:rt,publicApi:true,chatQuota:{reserve:async()=>{}},authThrottle:{check:async()=>{}},
      implemented:{'GET /api/v1/products':injected,'GET /api/v1/orders':injected}});
    const headers={authorization:`Bearer ${token}`};
    try {
      expect((await app.inject({method:'GET',url:'/api/v2/products'})).statusCode).toBe(401);
      const preflight=await app.inject({method:'OPTIONS',url:'/api/v2/orders',headers:{origin:'https://client.example.test','access-control-request-method':'POST','access-control-request-headers':'authorization,content-type'}});
      expect(preflight.statusCode).toBe(204);expect(preflight.headers['access-control-allow-headers']).toBe('Authorization, Content-Type');
      const products=await app.inject({method:'GET',url:'/api/v2/products',headers});expect(products.statusCode).toBe(200);expect(products.json()).toHaveLength(2);expect(products.json()).toContainEqual(expect.objectContaining({id:member,productType:'MEMBERSHIP',aiRule:memberRule}));expect(products.json()).toContainEqual(expect.objectContaining({id:ai,productType:'AI_ONLY',aiRule:rule}));
      const body=draft(), created=await app.inject({method:'POST',url:'/api/v2/orders',headers,payload:body});expect(created.statusCode).toBe(200);
      const order=created.json();expect(order.productType).toBe('AI_ONLY');
      const replay=await app.inject({method:'POST',url:'/api/v2/orders',headers,payload:body});expect(replay.json()).toEqual(order);
      const conflict=await app.inject({method:'POST',url:'/api/v2/orders',headers,payload:{...body,productId:member}});expect(conflict.statusCode).toBe(409);
      expect((await app.inject({method:'POST',url:`/api/v2/orders/${order.id}/pay`,payload:{provider:'wechat',scene:'native'}})).statusCode).toBe(401);
      const payment=await app.inject({method:'POST',url:`/api/v2/orders/${order.id}/pay`,headers,payload:{provider:'wechat',scene:'native'}});expect(payment.statusCode).toBe(200);expect(payment.json()).toMatchObject({orderId:order.id,payload:{codeUrl:'test://synthetic'}});
      const synced=await app.inject({method:'POST',url:`/api/v2/orders/${order.id}/sync`,headers});expect(synced.statusCode).toBe(200);expect(synced.json()).toMatchObject({status:'PAID',productType:'AI_ONLY'});
      expect((await app.inject({method:'GET',url:'/api/v2/me/ai-benefits',headers})).json()).toHaveLength(1);
      const oldProducts=await app.inject({method:'GET',url:'/api/v1/products',headers});
      expect(oldProducts.statusCode).toBe(200);
      expect(oldProducts.json()).toContainEqual(expect.objectContaining({id:member}));
      expect(oldProducts.json()).not.toContainEqual(expect.objectContaining({id:ai}));
      const oldOrders=await app.inject({method:'GET',url:'/api/v1/orders',headers});
      expect(oldOrders.statusCode).toBe(200);expect(oldOrders.json()).toContainEqual(expect.objectContaining({id:order.id}));
      expect(injected).not.toHaveBeenCalled();
      expect((await app.inject({method:'GET',url:'/api/v1/me/memberships',headers})).statusCode).toBe(503);
      for(const path of ['/api/v1/admin/orders','/api/v2/admin/console/products'])expect((await app.inject({method:'GET',url:path,headers})).statusCode).toBe(404);
      expect((await app.inject({method:'POST',url:`/api/v2/admin/console/products/${ai}/ai-rule`,headers,payload:{}})).statusCode).toBe(404);
      expect((await app.inject({method:'POST',url:'/api/v1/payments/wechat/other',headers,payload:{}})).statusCode).toBe(404);
      await pool.query('UPDATE ai_commerce_state SET enabled=false');
      expect((await app.inject({method:'GET',url:'/api/v2/products',headers})).statusCode).toBe(503);
      for(const path of ['/api/v2/orders','/api/v2/me/ai-benefits'])expect((await app.inject({method:'GET',url:path,headers})).statusCode).toBe(200);
      const disabled=await app.inject({method:'POST',url:'/api/v2/orders',headers,payload:draft()});expect(disabled.statusCode).toBe(503);expect(await count('purchase_orders')).toBe(1);
      expect((await app.inject({method:'POST',url:'/api/v1/auth/logout',headers})).statusCode).toBe(200);
      expect((await app.inject({method:'GET',url:'/api/v2/products',headers})).statusCode).toBe(401);
    }finally{await app.close();}
    // Even two persistent runtimes must share the exact principal resolver;
    // otherwise an injected order runtime could use a different account truth.
    const anotherAuth=createPersistentAuthRuntime({driver,env:{HOROSA_JWT_SECRET:randomUUID()+randomUUID(),HOROSA_BCRYPT_COST:'4'}});
    const mismatched=await buildServer({config:configFromEnv(),auth:anotherAuth,orderRuntime:rt,publicApi:true,
      chatQuota:{reserve:async()=>{}},authThrottle:{check:async()=>{}}});
    try {
      expect((await mismatched.inject({method:'GET',url:'/api/v1/products'})).statusCode).toBe(503);
      expect((await mismatched.inject({method:'GET',url:'/api/v2/products'})).statusCode).toBe(503);
      expect((await mismatched.inject({method:'POST',url:'/api/v1/payments/wechat/notify'})).statusCode).toBe(503);
    } finally {await mismatched.close();}
  });
  it('serves legacy membership purchases and owner-only reads with persistent auth and orders',async()=>{
    const {app,headers,otherHeaders}=await authenticatedServer();
    try {
      await pool.query('UPDATE ai_commerce_state SET enabled=false');
      const products=await app.inject({method:'GET',url:'/api/v1/products'});
      expect(products.statusCode).toBe(200);expect(products.json()).toContainEqual(expect.objectContaining({id:member}));
      expect(products.json()).not.toContainEqual(expect.objectContaining({id:ai}));
      expect((await app.inject({method:'POST',url:'/api/v1/orders',headers,payload:{productId:ai}})).statusCode).toBe(404);
      const created=await app.inject({method:'POST',url:'/api/v1/orders',headers,payload:{productId:member}});
      expect(created.statusCode).toBe(200);const order=created.json();
      for(const [method,path,payload] of [['GET',`/api/v1/orders/${order.id}`,undefined],['POST',`/api/v1/orders/${order.id}/pay`,{provider:'wechat',scene:'native'}],['POST',`/api/v1/orders/${order.id}/sync`,undefined]] as const) {
        expect((await app.inject({method,url:path,headers:otherHeaders,payload})).statusCode).toBe(404);
      }
      expect((await app.inject({method:'GET',url:'/api/v1/orders',headers:otherHeaders})).json()).toEqual([]);
      expect((await app.inject({method:'POST',url:`/api/v1/orders/${order.id}/pay`,headers,payload:{provider:'wechat',scene:'native'}})).statusCode).toBe(200);
      expect((await app.inject({method:'POST',url:`/api/v1/orders/${order.id}/sync`,headers})).statusCode).toBe(200);
      expect((await app.inject({method:'GET',url:'/api/v1/me/entitlements',headers})).json()).toContainEqual(expect.objectContaining({orderId:order.id}));
      expect((await app.inject({method:'GET',url:'/api/v1/me/memberships',headers})).json()).toContainEqual(expect.objectContaining({orderId:order.id,source:'PURCHASE'}));
      for(const path of ['/api/v1/me/entitlements','/api/v1/me/memberships'])expect((await app.inject({method:'GET',url:path,headers:otherHeaders})).json()).toEqual([]);
      expect((await app.inject({method:'POST',url:`/api/v1/admin/orders/${order.id}/refund`,headers})).statusCode).toBe(404);
    }finally{await app.close();}
  });
  it('verifies synthetic WeChat signatures on public callbacks, rejects tampering, and confirms one frozen benefit even after disable',async()=>{
    const loaded=await loadParityFixtures(), settings=paymentsSettingsFor(loaded);
    const auth=createPersistentAuthRuntime({driver,env:{HOROSA_JWT_SECRET:randomUUID()+randomUUID(),HOROSA_BCRYPT_COST:'4'}});
    const rt=createPersistentOrderRuntime({driver,resolvePrincipal:auth.resolvePrincipal,commerceSecret:secret,now:()=>at,
      providers:{...providers,setting(p,k){const config=p==='wechat'?settings.wechat:settings.alipay;return k==='app-id'?config.appId:k==='merchant-id'?config.merchantId:'';}}});
    const injected=vi.fn(async()=>{throw new Error('injected callback handler must not run');});
    const fakeSink=vi.fn(async()=>{throw new Error('injected callback sink must not run');});
    const app=await buildServer({config:configFromEnv(),auth,orderRuntime:rt,payments:settings,nowSeconds:()=>loaded.fixtures.meta.nowSeconds,publicApi:true,chatQuota:{reserve:async()=>{}},authThrottle:{check:async()=>{}},
      implemented:{'POST /api/v1/payments/wechat/notify':injected},paymentSink:{confirm:fakeSink}});
    try {
      const order=await rt.commerce.create(user,draft());await rt.service.payOrder(user,order.id,{provider:'wechat',scene:'native'},'127.0.0.1');
      await publish(ai,{dailyUnits:20,modelUnits:{'second-model':2}},'MEMBERSHIP');
      const plain=JSON.stringify({appid:settings.wechat.appId,mchid:settings.wechat.merchantId,out_trade_no:order.id.replaceAll('-',''),transaction_id:`trade-${order.id}`,trade_state:'SUCCESS',amount:{total:100,currency:'CNY'}});
      const nonce='0123456789ab',aad='synthetic',cipher=createCipheriv('aes-256-gcm',Buffer.from(settings.wechat.apiV3Key),Buffer.from(nonce));cipher.setAAD(Buffer.from(aad));
      const ciphertext=Buffer.concat([cipher.update(plain),cipher.final(),cipher.getAuthTag()]).toString('base64');
      const body=JSON.stringify({event_type:'TRANSACTION.SUCCESS',resource:{algorithm:'AEAD_AES_256_GCM',nonce,associated_data:aad,ciphertext}});
      const timestamp=String(loaded.fixtures.meta.nowSeconds), signingNonce=randomUUID();
      const signature=createSign('RSA-SHA256').update(timestamp+'\n'+signingNonce+'\n'+body+'\n').sign(String(loaded.fixtures.keys.wechatPlatformPrivateKeyPem),'base64');
      const headers={'content-type':'application/json','wechatpay-timestamp':timestamp,'wechatpay-nonce':signingNonce,'wechatpay-serial':settings.wechat.platformSerial,'wechatpay-signature':signature};
      const invalid=await app.inject({method:'POST',url:'/api/v1/payments/wechat/notify',headers,payload:body+' '});expect(invalid.statusCode).toBe(400);expect(invalid.json().code).toBe('PAYMENT_VERIFICATION_FAILED');
      expect(await count('ai_benefits')).toBe(0);
      await pool.query('UPDATE ai_commerce_state SET enabled=false');
      await pool.query("UPDATE accounts SET status='DISABLED' WHERE id=$1",[user.userId]);
      for(let i=0;i<2;i++){const response=await app.inject({method:'POST',url:'/api/v1/payments/wechat/notify',headers,payload:body});expect(response.statusCode).toBe(200);}
      expect(injected).not.toHaveBeenCalled();expect(fakeSink).not.toHaveBeenCalled();
      expect(await count('ai_benefits')).toBe(1);expect(await count('entitlements')).toBe(1);
      expect((await pool.query('SELECT product_type,rule_version::int,rule_json FROM ai_order_snapshots WHERE order_id=$1',[order.id])).rows[0]).toEqual({product_type:'AI_ONLY',rule_version:1,rule_json:rule});
      const invalidAlipay=await app.inject({method:'POST',url:'/api/v1/payments/alipay/notify',headers:{'content-type':'application/x-www-form-urlencoded'},payload:'sign_type=RSA2&sign=invalid'});expect(invalidAlipay.statusCode).toBe(400);expect(invalidAlipay.json().code).toBe('PAYMENT_VERIFICATION_FAILED');
    }finally{await app.close();loaded.cleanup();}
  });

  it('snapshots v1 membership bundle purchases while retaining the six-field order contract',async()=>{
    const rt=runtime(), order=await rt.service.create(user,{productId:member});
    expect(Object.keys(order).sort()).toEqual(['id','productId','productName','amountFen','status','createdAt'].sort());
    await publish(member,{dailyUnits:20,modelUnits:{'second-model':2}},'AI_ONLY');
    await rt.service.payOrder(user,order.id,{provider:'wechat',scene:'native'},'127.0.0.1');await rt.sink.confirm(confirm(order));
    expect((await rt.commerce.listBenefits(user))[0]).toMatchObject({productType:'MEMBERSHIP',ruleVersion:1,aiRule:memberRule});
    expect(await resolveUserMemberships(driver,user.userId,at)).toHaveLength(1);expect(await rt.service.listEntitlements(user)).toHaveLength(1);
  });
  it('serializes product publication with a pending order creation snapshot',async()=>{
    let inserted!:()=>void, resume!:()=>void;
    const inserting=new Promise<void>(resolve=>{inserted=resolve;}), gate=new Promise<void>(resolve=>{resume=resolve;});
    const blocked:PgTransactionalDriver={query:q=>driver.query(q),withTransaction:<T>(work:(db:PgDriver)=>Promise<T>)=>driver.withTransaction(db=>work({query:async q=>{
      const result=await db.query(q);if(q.text.startsWith('INSERT INTO purchase_orders')){inserted();await gate;}return result;
    }}))};
    const creating=runtime(blocked).commerce.create(user,draft());await inserting;
    const editing=publish(ai,{dailyUnits:20,modelUnits:{'second-model':2}},'MEMBERSHIP');
    resume();const order=await creating;await editing;
    expect(order).toMatchObject({ruleVersion:1,productType:'AI_ONLY',aiRule:rule});
    expect(await runtime().commerce.getOrder(user,order.id)).toEqual(order);
    expect((await runtime().commerce.create(user,draft())).ruleVersion).toBe(2);
  });

  it('rejects malformed source periods instead of presenting a successful AI benefit',async()=>{
    const order=await paid();await pool.query('UPDATE entitlements SET starts_at=expires_at WHERE order_id=$1',[order.id]);
    await expect(runtime().commerce.listBenefits(user)).rejects.toMatchObject({status:503,code:'MEMBERSHIP_DATA_INCOMPLETE'});
  });

  it('retains every source in the existing admin user view while the v1 user membership view excludes AI-only',async()=>{
    await paid(ai);await paid(member);
    expect((await business().getUser(user.userId)).memberships).toHaveLength(2);
    expect(await resolveUserMemberships(driver,user.userId,at)).toHaveLength(1);
  });

  it('fails closed after an HMAC key change and never creates a second order for the retained command',async()=>{
    const body=draft(), order=await runtime().commerce.create(user,body);
    const changed=createPersistentOrderRuntime({driver,resolvePrincipal:createHeaderPrincipalResolver(),commerceSecret:randomUUID()+randomUUID()});
    await expect(changed.commerce.create(user,body)).rejects.toMatchObject({status:409,code:'CONFLICT'});
    expect(await count('purchase_orders')).toBe(1);expect(await count('ai_order_commands')).toBe(1);
    expect((await changed.commerce.getOrder(user,order.id)).id).toBe(order.id);
    expect(await runtime().commerce.create(user,body)).toEqual(order);
  });

  it('fix round 1: preserves authenticated accepted-order recovery while new sales are disabled',async()=>{
    const {app,rt,headers,otherHeaders}=await authenticatedServer();
    try {
      const body=draft(), accepted=await app.inject({method:'POST',url:'/api/v2/orders',headers,payload:body});expect(accepted.statusCode).toBe(200);const original=accepted.json();
      await publish(ai,{dailyUnits:20,modelUnits:{'second-model':2}},'MEMBERSHIP');
      await pool.query('UPDATE products SET enabled=false,amount_fen=999 WHERE id=$1',[ai]);
      await pool.query('UPDATE ai_commerce_state SET enabled=false');
      const replay=await app.inject({method:'POST',url:'/api/v2/orders',headers,payload:body});expect(replay.statusCode).toBe(200);expect(replay.json()).toEqual(original);
      expect((await app.inject({method:'POST',url:'/api/v2/orders',headers,payload:{...body,productId:member}})).statusCode).toBe(409);
      expect((await app.inject({method:'POST',url:'/api/v2/orders',headers,payload:draft(member)})).statusCode).toBe(503);
      expect((await app.inject({method:'POST',url:'/api/v2/orders',headers:otherHeaders,payload:body})).statusCode).toBe(503);
      expect((await app.inject({method:'GET',url:'/api/v2/orders',headers})).json()).toEqual([original]);
      expect((await app.inject({method:'GET',url:`/api/v2/orders/${original.id}`,headers})).json()).toEqual(original);
      for(const [method,path,payload] of [['GET',`/api/v2/orders/${original.id}`,undefined],['POST',`/api/v2/orders/${original.id}/pay`,{provider:'wechat',scene:'native'}],['POST',`/api/v2/orders/${original.id}/sync`,undefined]] as const) {
        expect((await app.inject({method,url:path,headers:otherHeaders,payload})).statusCode).toBe(404);
      }
      expect((await app.inject({method:'GET',url:'/api/v2/orders',headers:otherHeaders})).json()).toEqual([]);
      const pay=await app.inject({method:'POST',url:`/api/v2/orders/${original.id}/pay`,headers,payload:{provider:'wechat',scene:'native'}});expect(pay.statusCode).toBe(200);
      const sync=await app.inject({method:'POST',url:`/api/v2/orders/${original.id}/sync`,headers});expect(sync.statusCode).toBe(200);expect(sync.json()).toMatchObject({status:'PAID',productType:'AI_ONLY',aiRule:rule,amountFen:100});
      expect((await app.inject({method:'GET',url:'/api/v2/me/ai-benefits',headers})).json()).toContainEqual(expect.objectContaining({orderId:original.id,productType:'AI_ONLY',aiRule:rule}));
      expect((await app.inject({method:'GET',url:'/api/v2/me/ai-benefits',headers:otherHeaders})).json()).toEqual([]);
      expect(await count('purchase_orders')).toBe(1);expect(await count('ai_benefits')).toBe(1);expect((await rt.commerce.getOrder(user,original.id)).status).toBe('PAID');
    }finally{await app.close();}
  });
  it('fix round 1: rechecks ACTIVE after authentication but before payment preparation under the account lock',async()=>{
    let authenticated!:()=>void,resume!:()=>void,payCalls=0;
    const reached=new Promise<void>(resolve=>{authenticated=resolve;}),gate=new Promise<void>(resolve=>{resume=resolve;});
    const {app,rt,headers}=await authenticatedServer({afterAuth:async()=>{authenticated();await gate;},paymentProviders:{...providers,async pay(){payCalls++;return {codeUrl:'test://synthetic'};}}});
    try {
      const order=await rt.commerce.create(user,draft());
      const pending=app.inject({method:'POST',url:`/api/v2/orders/${order.id}/pay`,headers,payload:{provider:'wechat',scene:'native'}}).then(response=>response);
      await reached;
      await business().setUserStatus(user.userId,{status:'DISABLED',expectedVersion:0,reason:'Synthetic account disable'},command());
      resume();const response=await pending;
      expect(response.statusCode).toBe(401);expect(response.json().code).toBe('UNAUTHORIZED');expect(payCalls).toBe(0);
      expect((await rt.stores.orders.findById(order.id))?.provider).toBeNull();expect(await count('ai_benefits')).toBe(0);
    }finally{resume();await app.close();}
  });
  it.each([true,false])('fix round 1: rejects a deleted published product head while enabled=%s',async enabled=>{
    const before=await runtime().commerce.create(user,draft());
    await pool.query('DELETE FROM ai_product_rules WHERE product_id=$1',[ai]);await pool.query('UPDATE ai_commerce_state SET enabled=$1',[enabled]);
    await expect(runtime().service.listProducts()).rejects.toMatchObject({status:503});
    await expect(runtime().service.create(user,{productId:ai})).rejects.toMatchObject({status:503});
    await expect(business().createMembership({userId:user.userId,productId:ai,durationDays:1,mode:'EXTEND',expectedVersion:0,reason:'Synthetic grant'},command())).rejects.toMatchObject({status:503});
    await expect(publish(ai,rule)).rejects.toMatchObject({status:503});
    expect(await count('purchase_orders')).toBe(1);expect(await count('admin_membership_grants')).toBe(0);expect(await count('ai_product_rule_versions')).toBe(2);
    expect(await runtime().commerce.getOrder(user,before.id)).toEqual(before);
  });
  it('fix round 1: rejects a head rolled back behind immutable publication history',async()=>{
    await publish(ai,{dailyUnits:20,modelUnits:{'second-model':2}},'MEMBERSHIP');
    await pool.query('UPDATE ai_product_rules SET rule_version=1 WHERE product_id=$1',[ai]);
    await expect(runtime().commerce.listProducts()).rejects.toMatchObject({status:503});
    await expect(runtime().commerce.create(user,draft())).rejects.toMatchObject({status:503});
    expect(await count('purchase_orders')).toBe(0);
  });
  it('fix round 1: fails closed on a missing installed singleton instead of producing an unsnapshotted v1 order',async()=>{
    const {app,headers}=await authenticatedServer();
    try {
      await pool.query('DELETE FROM ai_commerce_state');
      await expect(runtime().service.create(user,{productId:member})).rejects.toMatchObject({status:503});
      await expect(runtime().service.listProducts()).rejects.toMatchObject({status:503});
      await expect(business().createMembership({userId:user.userId,productId:member,durationDays:1,mode:'EXTEND',expectedVersion:0,reason:'Synthetic grant'},command())).rejects.toMatchObject({status:503});
      expect((await app.inject({method:'GET',url:'/api/v2/orders',headers})).statusCode).toBe(503);
      expect((await app.inject({method:'POST',url:'/api/v2/orders',headers,payload:draft()})).statusCode).toBe(503);
      expect(await count('purchase_orders')).toBe(0);expect(await count('admin_membership_grants')).toBe(0);
    }finally{await app.close();}
  });
  it('fix round 1: preserves never-configured legacy products and explicitly disabled membership purchases',async()=>{
    const id=randomUUID();await pool.query("INSERT INTO products(id,created_at,name,description,amount_fen,duration_days,enabled) VALUES($1,now(),'Never configured','Fixture',100,30,true)",[id]);
    expect((await runtime().service.listProducts()).some(p=>p.id===id)).toBe(true);
    const enabled=await runtime().service.create(user,{productId:id});expect((await runtime().commerce.getOrder(user,enabled.id)).aiRule).toBeNull();
    await pool.query('UPDATE ai_commerce_state SET enabled=false');
    const disabled=await runtime().service.create(user,{productId:id});expect(disabled.status).toBe('PENDING');
    expect((await pool.query('SELECT count(*)::int AS n FROM ai_order_snapshots WHERE order_id=$1',[disabled.id])).rows[0].n).toBe(0);
  });
  it('fix round 1: distinguishes an absent migration from installed corruption',async()=>{
    await resetFixture(false);const {app,rt,headers}=await authenticatedServer();
    try {
      const order=await rt.service.create(user,{productId:member});expect(order.status).toBe('PENDING');
      for(const path of ['/api/v2/products','/api/v2/orders','/api/v2/me/ai-benefits',`/api/v2/orders/${order.id}`])expect((await app.inject({method:'GET',url:path,headers})).statusCode).toBe(503);
      expect((await app.inject({method:'POST',url:'/api/v2/orders',headers,payload:draft()})).statusCode).toBe(503);
      expect(await count('purchase_orders')).toBe(1);
    }finally{await app.close();}
  });

});
