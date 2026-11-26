import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { migrateConsoleDatabase } from '../src/console/cli.js';
import { buildServer } from '../src/app.js';
import { createPersistentAuthRuntime } from '../src/auth/persistent.js';
import { hashPassword } from '../src/auth/password.js';
import { createNodePgDriver } from '../src/repos/pg/nodeDriver.js';
import { createPgChatQuota } from '../src/ai/chatQuota.js';
import { createPgAuthThrottle } from '../src/auth/throttle.js';
import { createPgChartRepository } from '../src/repos/pg/charts.js';
import { emptyChartRepository,seedChart } from './b8-4-fixtures.js';
import { createAiGateway } from '../src/ai/gateway.js';

const address=process.env.HOROSA_TEST_PG_URL;
if(!address)throw new Error('Explicit isolated PostgreSQL URL required');
const url=new URL(address);
if(url.protocol!=='postgresql:'||url.hostname!=='127.0.0.1'||url.port!=='55435'||url.username!=='horosa_test'||url.password||url.pathname!=='/horosa_test_ai_requests2'||url.search||url.hash)
  throw new Error('Unsafe user usage HTTP fixture address');
const pool=new pg.Pool({connectionString:address,max:12}),driver=createNodePgDriver(pool);
const password='Synthetic-user-fixture-Only9';

describe('user usage on the restricted real HTTP listener',()=>{
  let app:Awaited<ReturnType<typeof buildServer>>,base='',tokens:string[]=[];
  beforeAll(async()=>{
    const identity=await pool.query('SELECT current_database() AS db,current_user AS role,inet_server_port() AS port');
    expect(identity.rows).toEqual([{db:'horosa_test_ai_requests2',role:'horosa_test',port:5432}]);
    await pool.query('DROP SCHEMA IF EXISTS quality CASCADE; DROP SCHEMA public CASCADE; CREATE SCHEMA public');
    await migrateConsoleDatabase({pool,allowBootstrap:true});
    const auth=createPersistentAuthRuntime({driver,env:{HOROSA_JWT_SECRET:'synthetic-fixture-not-a-deployment-key',HOROSA_BCRYPT_COST:'4'}});
    const users=[];
    for(let i=0;i<2;i++)users.push(await auth.users.insert({email:`${randomUUID()}@example.test`,passwordHash:await hashPassword(password,4),displayName:'Synthetic user',role:'USER',status:'ACTIVE',createdAt:new Date()}));
    await pool.query(`INSERT INTO ai_platform_models(id) VALUES('model');
      INSERT INTO ai_platform_model_versions(model_id,version,display_name,enabled,supports_chat,supports_analysis,max_output_tokens)
        VALUES('model',1,'Model',true,true,true,100);
      INSERT INTO ai_route_versions(id,model_id,model_version,version) VALUES('route','model',1,1);
      INSERT INTO ai_model_heads(model_id,route_id) VALUES('model','route');
      INSERT INTO admin_ai_providers(id,name) VALUES('provider','Provider');
      INSERT INTO admin_ai_provider_connections(id,provider_id,revision,display_name,base_url,token_field,timeout_ms,encryption_key_id,nonce,ciphertext,tag)
        VALUES('connection','provider',1,'Connection','https://fixture.invalid','max_tokens',1000,'fixture','fixture','fixture','fixture');
      INSERT INTO ai_route_mappings(id,route_id,connection_id,upstream_model_id,enabled,priority,weight)
        VALUES('mapping','route','connection','upstream',true,1,1);
      INSERT INTO admin_ai_provider_snapshots(id,connection_id,models,fetched_at,expires_at)
        VALUES('catalog','connection','["upstream"]',now()-interval '1 minute',now()+interval '1 day');
      UPDATE ai_commerce_state SET enabled=true,default_model_id='model',free_model_ids='["model"]',free_daily_limit=2;`);
    await pool.query((await readFile(new URL('../migrations/ai/202611100001_chat_quota.sql',import.meta.url),'utf8')).split('-- Down Migration')[0]!);
    for(let i=0;i<2;i++) await pool.query(`INSERT INTO ai_calls(id,user_id,operation,idempotency_key,request_digest,model_id,route_id,quota_day,units,state,free_counted,global_counted)
      VALUES($1,$2,'chat','private-key',repeat('a',64),'model','route',CURRENT_DATE,1,'RESERVED',true,true)`,[`call-${i}`,users[i]!.id]);
    const chart=seedChart(emptyChartRepository(),{id:'33333333-3333-4333-8333-333333333333',userId:users[0]!.id,name:'Synthetic'});
    await createPgChartRepository(driver).insert(chart);
    const create=buildServer as unknown as (options:Parameters<typeof buildServer>[0]&{publicAiGateway:ReturnType<typeof createAiGateway>})=>ReturnType<typeof buildServer>;
    app=await create({auth,modelPolicyStore:{driver,secret:'synthetic-policy-secret-at-least-32-bytes'},publicApi:true,
      publicAiGateway:createAiGateway({driver,consentSecret:'synthetic-gateway-secret-at-least-32-bytes'}),
      chatQuota:createPgChatQuota(driver,{userDailyLimit:10,globalDailyLimit:200}),authThrottle:createPgAuthThrottle(driver,'synthetic-throttle-secret-at-least-32-bytes')});
    base=await app.listen({host:'127.0.0.1',port:0});
    for(const user of users) {
      const logged=await fetch(`${base}/api/v1/auth/login`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:user.email,password})});
      expect(logged.status).toBe(200);tokens.push((await logged.json() as {accessToken:string}).accessToken);
    }
  },30_000);
  afterAll(async()=>{if(app)await app.close();await pool.end();});
  it('requires authentication, restricts each account, and preserves unknown values',async()=>{
    const path='/api/v2/me/ai-usage';
    expect((await fetch(`${base}${path}`)).status).toBe(401);
    for(let i=0;i<2;i++){
      const response=await fetch(`${base}${path}?limit=1`,{headers:{authorization:`Bearer ${tokens[i]}`}});
      expect(response.status).toBe(200);
      const raw=await response.text(),body=JSON.parse(raw);
      expect(body.items).toHaveLength(1);expect(body.items[0]).toMatchObject({id:`call-${i}`,inputTokens:null,outputTokens:null,estimatedCost:null,currency:null});
      expect(body.nextCursor).toBeNull();
      expect(raw).not.toMatch(/private-key|requestDigest|ciphertext|accessToken/i);
    }
    expect((await fetch(`${base}${path}?userId=other`,{headers:{authorization:`Bearer ${tokens[0]}`}})).status).toBe(400);
    expect((await fetch(`${base}/api/v2/admin/console/ai/usage`,{headers:{authorization:`Bearer ${tokens[0]}`}})).status).toBe(404);
  });
  it('previews only saved facts owned by the account and reports unavailable storage honestly',async()=>{
    const path='/api/v1/ai/preview',payload=JSON.stringify({sourceChartIds:['33333333-3333-4333-8333-333333333333']});
    const send=(token?:string)=>fetch(`${base}${path}`,{method:'POST',headers:{'content-type':'application/json',...(token?{authorization:`Bearer ${token}`}:{})},body:payload});
    expect((await send()).status).toBe(401);
    const first=await send(tokens[0]);expect(first.status).toBe(200);const preview=await first.json() as {previewHash:string;sourceSummaries:unknown[]};
    expect(preview.sourceSummaries).toHaveLength(1);expect(preview.previewHash).toMatch(/^[a-f0-9]{64}$/);
    expect((await send(tokens[1])).status).toBe(404);
    await pool.query('UPDATE saved_charts SET result_json=$2::json WHERE id=$1',['33333333-3333-4333-8333-333333333333','{"kind":"bazi","value":123}']);
    const changed=await send(tokens[0]);expect(changed.status).toBe(200);
    expect((await changed.json() as {previewHash:string}).previewHash).not.toBe(preview.previewHash);
    await pool.query('DROP TABLE saved_charts');
    expect((await send(tokens[0])).status).toBe(503);
  });
  it('shows authorized live models and requires a server-generated recipient confirmation',async()=>{
    const models=`${base}/api/v2/ai/models`,consent=`${base}/api/v2/ai/consent`;
    expect((await fetch(models)).status).toBe(401);
    const response=await fetch(models,{headers:{authorization:`Bearer ${tokens[0]}`}});
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({items:[{id:'model',freeAllowed:true,freeDailyLimit:2,benefits:[]}],nextCursor:null});
    const post=(body:unknown)=>fetch(consent,{method:'POST',headers:{authorization:`Bearer ${tokens[0]}`,'content-type':'application/json'},body:JSON.stringify(body)});
    expect((await post({modelId:'model',operation:'chat',providerId:'untrusted'})).status).toBe(400);
    const result=await post({modelId:'model',operation:'chat'});expect(result.status).toBe(200);
    expect(await result.json()).toMatchObject({routeId:'route',providers:[{id:'provider',name:'Provider'}],consentToken:expect.stringMatching(/^[a-f0-9]{64}$/)});
  });
  it('does not expose provider or route details to an authenticated account without model access',async()=>{
    await pool.query("UPDATE ai_commerce_state SET free_model_ids='[]'");
    try {
      const response=await fetch(`${base}/api/v2/ai/consent`,{method:'POST',headers:{authorization:`Bearer ${tokens[0]}`,'content-type':'application/json'},
        body:JSON.stringify({modelId:'model',operation:'chat'})});
      expect(response.status).toBe(400);
      const body=await response.text();
      expect(body).toContain('AI_MODEL_NOT_ALLOWED');
      expect(body).not.toMatch(/Provider|provider|routeId|consentToken|connection/);
    } finally {
      await pool.query("UPDATE ai_commerce_state SET free_model_ids='[\"model\"]'");
    }
  });
  it('reports admission mode to anonymous trials without interpreting unavailable storage as legacy',async()=>{
    const path=`${base}/api/v2/ai/mode`,read=()=>fetch(path,{headers:{authorization:`Bearer ${tokens[0]}`}});
    const anonymous=await fetch(path);
    expect(anonymous.status).toBe(200);
    expect(anonymous.headers.get('cache-control')).toContain('no-store');
    expect(await anonymous.json()).toEqual({mode:'commerce',paused:false});
    expect(await (await read()).json()).toEqual({mode:'commerce',paused:false});
    await pool.query('UPDATE ai_commerce_state SET enabled=false');
    expect(await (await read()).json()).toEqual({mode:'legacy',paused:false});
    await pool.query("UPDATE admin_ai_model_policy SET mode='paused' WHERE singleton=true");
    expect(await (await read()).json()).toEqual({mode:'legacy',paused:true});
    expect(await (await fetch(path)).json()).toEqual({mode:'legacy',paused:true});
    await pool.query('DELETE FROM admin_ai_model_policy WHERE singleton=true');
    expect((await read()).status).toBe(503);
    await pool.query("INSERT INTO admin_ai_model_policy(singleton,mode) VALUES(true,'legacy')");
    expect(await (await read()).json()).toEqual({mode:'legacy',paused:false});
    await pool.query('UPDATE ai_commerce_state SET enabled=true,paused=true');
    expect(await (await read()).json()).toEqual({mode:'commerce',paused:true});
    await pool.query('DELETE FROM ai_commerce_state');
    expect((await read()).status).toBe(503);
    expect((await fetch(path)).status).toBe(503);
  });
});
