import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { migrateConsoleDatabase } from '../src/console/cli.js';
import { createConsoleServer } from '../src/console/server.js';
import { createPersistentAuthRuntime } from '../src/auth/persistent.js';
import { hashPassword } from '../src/auth/password.js';
import { createAiUsageAdmin } from '../src/ai/usageViews.js';
import { createNodePgDriver } from '../src/repos/pg/nodeDriver.js';

const address=process.env.HOROSA_TEST_PG_URL;
if(!address)throw new Error('Explicit isolated PostgreSQL URL required');
const url=new URL(address);
if(url.protocol!=='postgresql:'||url.hostname!=='127.0.0.1'||url.port!=='55435'||url.username!=='horosa_test'||url.password||url.pathname!=='/horosa_test_ai_requests2'||url.search||url.hash)
  throw new Error('Unsafe usage HTTP fixture address');
const pool=new pg.Pool({connectionString:address,max:12});
const driver=createNodePgDriver(pool),secret='synthetic-usage-ledger-secret-at-least-32-bytes';
const origin='http://127.0.0.1:5199',password='Synthetic-console-fixture-Only9';

describe('usage on the real console HTTP listener',()=>{
  let app:Awaited<ReturnType<typeof createConsoleServer>>,base='',token='';
  beforeAll(async()=>{
    const identity=await pool.query('SELECT current_database() AS db,current_user AS role,inet_server_port() AS port');
    expect(identity.rows).toEqual([{db:'horosa_test_ai_requests2',role:'horosa_test',port:5432}]);
    await pool.query('DROP SCHEMA IF EXISTS quality CASCADE; DROP SCHEMA public CASCADE; CREATE SCHEMA public');
    await migrateConsoleDatabase({pool,allowBootstrap:true});
    await pool.query((await readFile(new URL('../migrations/ai/202611100001_chat_quota.sql',import.meta.url),'utf8')).split('-- Down Migration')[0]!);
    const auth=createPersistentAuthRuntime({driver,env:{HOROSA_JWT_SECRET:'synthetic-fixture-not-a-deployment-key',HOROSA_BCRYPT_COST:'4'}});
    const admin=await auth.users.insert({email:`${randomUUID()}@example.test`,passwordHash:await hashPassword(password,4),displayName:'Synthetic Admin',role:'ADMIN',status:'ACTIVE',createdAt:new Date()});
    await pool.query(`INSERT INTO accounts(id,email,role,status) VALUES('owner','owner@example.test','USER','ACTIVE');
      INSERT INTO ai_platform_models(id) VALUES('model');
      INSERT INTO ai_platform_model_versions(model_id,version,display_name,enabled,supports_chat,supports_analysis,max_output_tokens)
        VALUES('model',1,'Model',true,true,true,100);
      INSERT INTO ai_route_versions(id,model_id,model_version,version) VALUES('route','model',1,1);
      INSERT INTO admin_ai_providers(id,name) VALUES('provider','Provider');
      INSERT INTO admin_ai_provider_connections(id,provider_id,revision,display_name,base_url,token_field,timeout_ms,encryption_key_id,nonce,ciphertext,tag)
        VALUES('connection','provider',1,'Connection','https://fixture.invalid','max_tokens',1000,'fixture','fixture','fixture','fixture');
      INSERT INTO ai_route_mappings(id,route_id,connection_id,upstream_model_id,enabled,priority,weight)
        VALUES('mapping','route','connection','upstream',true,1,1);
      INSERT INTO ai_channel_price_versions(id,mapping_id,version,effective_at,currency,input_per_million,output_per_million,source)
        VALUES('price','mapping',1,now()-interval '1 hour','CNY',1,2,'Synthetic rate source');
      INSERT INTO ai_calls(id,user_id,operation,idempotency_key,request_digest,model_id,route_id,mapping_id,price_version_id,quota_day,units,state,free_counted,global_counted,dispatched_at)
        VALUES('call','owner','chat','private-key',repeat('a',64),'model','route','mapping','price',CURRENT_DATE,1,'UNKNOWN',false,false,now());`);
    const create=createConsoleServer as unknown as (options:Parameters<typeof createConsoleServer>[0]&{usageAdmin:ReturnType<typeof createAiUsageAdmin>})=>ReturnType<typeof createConsoleServer>;
    app=await create({driver,auth,origins:[origin],secureCookies:false,usageAdmin:createAiUsageAdmin({driver,secret})});
    base=await app.listen({host:'127.0.0.1',port:0});
    const logged=await fetch(`${base}/api/v1/admin/console/session/login`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:admin.email,password,platform:'native'})});
    expect(logged.status).toBe(200);token=(await logged.json() as {accessToken:string}).accessToken;
  },30_000);
  afterAll(async()=>{if(app)await app.close();await pool.end();});

  it('requires a real console session, validates preflight and redacts records',async()=>{
    const path='/api/v2/admin/console/ai/usage';
    expect((await fetch(`${base}${path}`)).status).toBe(401);
    const preflight=await fetch(`${base}${path}/call/resolve`,{method:'OPTIONS',headers:{origin,'access-control-request-method':'POST','access-control-request-headers':'authorization,content-type,idempotency-key'}});
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('access-control-allow-headers')?.toLowerCase()).toContain('idempotency-key');
    const response=await fetch(`${base}${path}?userId=owner&state=UNKNOWN`,{headers:{authorization:`Bearer ${token}`}});
    expect(response.status).toBe(200);
    const body=await response.text();
    expect(JSON.parse(body)).toMatchObject({items:[{id:'call',userId:'owner',state:'UNKNOWN',inputTokens:null,estimatedCost:null,
      priceVersionId:'price',priceSource:'Synthetic rate source'}],summary:{unknownCalls:1}});
    expect(body).not.toMatch(/private-key|requestDigest|ciphertext|fixture\.invalid|synthetic-usage-ledger-secret/i);
  });

  it('audits a real HTTP resolution and refuses unverified release',async()=>{
    const path=`${base}/api/v2/admin/console/ai/usage/call/resolve`;
    const send=(decision:string,key:string)=>fetch(path,{method:'POST',headers:{authorization:`Bearer ${token}`,'content-type':'application/json','idempotency-key':key},body:JSON.stringify({decision,reason:'Synthetic verification'})});
    expect((await send('RELEASED','release-key')).status).toBe(409);
    expect((await pool.query("SELECT state FROM ai_calls WHERE id='call'")).rows[0].state).toBe('UNKNOWN');
    const done=await send('SETTLED','settle-key');expect(done.status).toBe(200);expect(await done.json()).toMatchObject({state:'SETTLED'});
    expect((await send('SETTLED','settle-key')).status).toBe(200);
    expect((await pool.query("SELECT count(*)::int AS n FROM admin_audit_events WHERE action='AI_CALL_UNKNOWN_RESOLVED'")).rows[0].n).toBe(1);
  });
});
