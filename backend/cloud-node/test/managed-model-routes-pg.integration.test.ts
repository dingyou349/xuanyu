import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildServer } from '../src/app.js';
import { createAiRuntime } from '../src/ai/runtime.js';
import { createManagedModelPolicy } from '../src/ai/managedModelPolicy.js';
import { createModelPolicyAdmin } from '../src/console/modelPolicyAdmin.js';
import { createNodePgDriver } from '../src/repos/pg/nodeDriver.js';
import { createMemoryAiJobRepository } from '../src/repositories/aiJobs.js';
import { createAiFacts } from '../src/services/aiFacts.js';
import { TEST_USER_ID, createDomainApp, emptyChartRepository, principalResolver, seedChart } from './b8-4-fixtures.js';
import type { AiConfig } from '../src/ai/config.js';

const url=process.env.HOROSA_MODEL_POLICY_TEST_PG_URL;
if(url){const target=new URL(url);if(!['127.0.0.1','localhost','[::1]'].includes(target.hostname)||!/^\/horosa_test_models_[a-z0-9_]+$/.test(target.pathname))throw new Error('A dedicated local model policy test database is required');}
const suite=url?describe:describe.skip;

suite('managed policy on real AI routes',()=>{
  const pool=new pg.Pool({connectionString:url,user:process.env.HOROSA_TEST_PG_USER,password:process.env.HOROSA_TEST_PG_PASSWORD,max:10});
  const driver=createNodePgDriver(pool);
  const secret=['synthetic','identity','binding','secret','only','for','tests'].join('-');
  const config:AiConfig={endpoint:'http://127.0.0.1:44444/v1/chat/completions',apiKey:['synthetic','provider','key'].join('-'),model:'old-default',label:'Fixture',tokenField:'max_tokens',timeoutMs:5000};
  let actor='';
  const command=()=>({userId:actor,requestId:randomUUID(),idempotencyKey:randomUUID()});
  beforeEach(async()=>{
    await pool.query("UPDATE admin_ai_model_policy SET mode='legacy',version=0,allowed_models='[]'::jsonb,default_model=NULL,config_identity=NULL WHERE singleton=true");
    await pool.query('DELETE FROM admin_ai_model_snapshot WHERE singleton=true');
    await pool.query('UPDATE admin_ai_model_lease SET lease_id=NULL,lease_until=NULL,last_attempt_at=NULL WHERE singleton=true');
    actor=randomUUID();await pool.query("INSERT INTO accounts(id,created_at,email,password_hash,display_name,role,status) VALUES($1,now(),$2,'fixture','管理员','ADMIN','ACTIVE')",[actor,`${actor}@example.test`]);
  });
  afterEach(async()=>{await pool.query('DELETE FROM admin_commands WHERE actor_id=$1',[actor]);await pool.query('DELETE FROM admin_audit_events WHERE actor_id=$1',[actor]);await pool.query('DELETE FROM accounts WHERE id=$1',[actor]);});
  afterAll(async()=>pool.end());

  it('uses one policy for user status, explicit chat, default chat and anonymous trials across instances',async()=>{
    const sent:string[]=[];
    let catalogueOffline=false;
    const upstream:typeof fetch=async(input,init)=>{
      if(String(input).endsWith('/models'))return catalogueOffline ? new Response(null,{status:503}) : Response.json({data:[{id:'model-a'},{id:'model-b'},{id:'other'}]});
      sent.push(JSON.parse(String(init?.body)).model);
      return new Response('data: [DONE]\n\n',{headers:{'content-type':'text/event-stream'}});
    };
    const guard={authorize:vi.fn(async()=>undefined)};
    const app=await buildServer({chatConfig:()=>config,chatFetch:upstream,modelPolicyStore:{driver,secret},trialGuard:guard});
    const other=await buildServer({chatConfig:()=>({...config,apiKey:'different-credential'}),chatFetch:upstream,modelPolicyStore:{driver,secret},trialGuard:guard});
    try {
      const manager=createModelPolicyAdmin({driver,refresh:()=>app.horosa.modelPolicy!.refresh({allowRotation:true}),verify:id=>app.horosa.modelPolicy!.verify(id)});
      const refreshed=await manager.refresh();
      await manager.change({mode:'managed',allowedModels:['model-a','model-b'],defaultModel:'model-a',snapshotId:refreshed.snapshot!.id,expectedVersion:0,reason:'启用模型'},command());
      const login=await app.inject({method:'POST',url:'/api/v1/auth/register',payload:{email:`${randomUUID()}@example.test`,password:'Synthetic-Only42!',displayName:'测试'}});
      const headers={authorization:`Bearer ${login.json().accessToken}`};
      const status=await app.inject({url:'/api/v1/ai/status?includeModels=1',headers});
      expect(status.statusCode).toBe(200);expect(status.json()).toMatchObject({model:'model-a',models:['model-a','model-b']});
      expect(status.body).not.toContain(config.apiKey);expect(status.body).not.toContain(secret);
      const chat={messages:[{role:'user',content:'fixture'}]};
      expect((await app.inject({method:'POST',url:'/api/v1/ai/chat/stream',headers,payload:chat})).statusCode).toBe(200);
      expect((await app.inject({method:'POST',url:'/api/v1/ai/chat/stream',headers,payload:{...chat,model:'model-b'}})).statusCode).toBe(200);
      expect((await app.inject({method:'POST',url:'/api/v1/ai/chat/stream',headers,payload:{...chat,model:'other'}})).statusCode).toBe(400);
      expect((await app.inject({method:'POST',url:'/api/v1/ai/chat/stream',payload:{...chat,trial:{device:'A'.repeat(43),token:'synthetic'}}})).statusCode).toBe(200);
      expect(sent).toEqual(['model-a','model-b','model-a']);
      expect((await other.inject({method:'POST',url:'/api/v1/ai/chat/stream',payload:{...chat,trial:{device:'A'.repeat(43),token:'synthetic'}}})).statusCode).toBe(503);
      await pool.query("UPDATE admin_ai_model_snapshot SET models='[\"model-b\"]'::jsonb");
      expect((await app.inject({url:'/api/v1/ai/status?includeModels=1',headers})).statusCode).toBe(503);
      expect((await app.inject({method:'POST',url:'/api/v1/ai/chat/stream',headers,payload:chat})).statusCode).toBe(503);
      expect((await app.inject({method:'POST',url:'/api/v1/ai/chat/stream',payload:{...chat,trial:{device:'A'.repeat(43),token:'synthetic'}}})).statusCode).toBe(503);
      expect((await app.inject({method:'POST',url:'/api/v1/ai/chat/stream',headers,payload:{...chat,model:'model-b'}})).statusCode).toBe(200);
      catalogueOffline=true;
      await pool.query("UPDATE admin_ai_model_snapshot SET fetched_at=now()-interval '61 seconds',expires_at=now()-interval '1 second'");
      await pool.query('UPDATE admin_ai_model_lease SET last_attempt_at=NULL,lease_until=NULL,lease_id=NULL');
      const offline=await buildServer({chatConfig:()=>config,chatFetch:upstream,modelPolicyStore:{driver,secret},trialGuard:guard});
      try {
        const account=await offline.inject({method:'POST',url:'/api/v1/auth/register',payload:{email:`${randomUUID()}@example.test`,password:'Synthetic-Only42!',displayName:'测试'}});
        const offlineHeaders={authorization:`Bearer ${account.json().accessToken}`};
        expect((await offline.inject({url:'/api/v1/ai/status?includeModels=1',headers:offlineHeaders})).statusCode).toBe(503);
        expect((await offline.inject({method:'POST',url:'/api/v1/ai/chat/stream',headers:offlineHeaders,payload:chat})).statusCode).toBe(503);
        expect((await offline.inject({method:'POST',url:'/api/v1/ai/chat/stream',payload:{...chat,trial:{device:'A'.repeat(43),token:'synthetic'}}})).statusCode).toBe(503);
      } finally {await offline.close();}
      await manager.change({mode:'paused',expectedVersion:1,reason:'暂停服务'},command());
      expect((await app.inject({method:'POST',url:'/api/v1/ai/chat/stream',headers,payload:chat})).statusCode).toBe(503);
      expect((await app.inject({method:'POST',url:'/api/v1/ai/chat/stream',payload:{...chat,trial:{device:'A'.repeat(43),token:'synthetic'}}})).statusCode).toBe(503);
    } finally {await app.close();await other.close();}
  });

  it('freezes the accepted model for queued analyses while pause stops new work',async()=>{
    const catalog={list:async()=>['model-a','model-b']};
    const policy=createManagedModelPolicy({driver,configuration:()=>config,catalog,secret});
    const manager=createModelPolicyAdmin({driver,refresh:()=>policy.refresh({allowRotation:true}),verify:id=>policy.verify(id)});
    const refreshed=await manager.refresh();
    await manager.change({mode:'managed',allowedModels:['model-a','model-b'],defaultModel:'model-a',snapshotId:refreshed.snapshot!.id,expectedVersion:0,reason:'启用模型'},command());
    let release!:()=>void;const gate=new Promise<void>(resolve=>{release=resolve;});
    const analyze=vi.fn(async (_config:AiConfig)=>{if(analyze.mock.calls.length===1)await gate;return '合成结果';});
    const charts=emptyChartRepository(),chartId='33333333-3333-4333-8333-333333333333';seedChart(charts,{id:chartId,userId:TEST_USER_ID,name:'合成命盘'});
    const runtime=createAiRuntime({charts,jobs:createMemoryAiJobRepository(),facts:createAiFacts(),provider:{configuration:()=>config,analyze},modelPolicy:policy,resolvePrincipal:principalResolver(TEST_USER_ID),poolSize:1});
    const app=await createDomainApp(runtime.handlers);
    try {
      const preview=await app.inject({method:'POST',url:'/api/v1/ai/preview',payload:{sourceChartIds:[chartId]}});
      const draft={sourceChartIds:[chartId],question:'合成问题',template:'general',shareConfirmed:true,previewHash:preview.json().previewHash};
      const first=await app.inject({method:'POST',url:'/api/v1/ai/analyses',payload:draft});
      expect(first.statusCode).toBe(202);expect(first.json().model).toBe('model-a');
      await vi.waitFor(()=>expect(analyze).toHaveBeenCalledTimes(1));
      const second=await app.inject({method:'POST',url:'/api/v1/ai/analyses',payload:draft});
      expect(second.statusCode).toBe(202);expect(second.json().model).toBe('model-a');
      await manager.change({mode:'paused',expectedVersion:1,reason:'暂停服务'},command());
      expect((await app.inject({method:'POST',url:'/api/v1/ai/analyses',payload:draft})).statusCode).toBe(503);
      release();await runtime.whenIdle();
      expect(analyze.mock.calls.map(call=>call[0].model)).toEqual(['model-a','model-a']);
    } finally {release();await runtime.whenIdle();await app.close();}
  });
  it('rejects new analyses when the configured default disappears or its directory expires offline',async()=>{
    let online=true;const catalog={list:async()=>{if(!online)throw new Error('offline');return ['model-a','model-b'];}};
    const policy=createManagedModelPolicy({driver,configuration:()=>config,catalog,secret});
    const manager=createModelPolicyAdmin({driver,refresh:()=>policy.refresh({allowRotation:true}),verify:id=>policy.verify(id)});
    const refreshed=await manager.refresh();await manager.change({mode:'managed',allowedModels:['model-a','model-b'],defaultModel:'model-a',snapshotId:refreshed.snapshot!.id,expectedVersion:0,reason:'启用模型'},command());
    const charts=emptyChartRepository(),chartId='33333333-3333-4333-8333-333333333333';seedChart(charts,{id:chartId,userId:TEST_USER_ID,name:'合成命盘'});
    const runtime=createAiRuntime({charts,jobs:createMemoryAiJobRepository(),facts:createAiFacts(),provider:{configuration:()=>config,analyze:async()=> '合成结果'},modelPolicy:policy,resolvePrincipal:principalResolver(TEST_USER_ID)});
    const app=await createDomainApp(runtime.handlers);
    try {
      const preview=await app.inject({method:'POST',url:'/api/v1/ai/preview',payload:{sourceChartIds:[chartId]}});
      const draft={sourceChartIds:[chartId],question:'合成问题',template:'general',shareConfirmed:true,previewHash:preview.json().previewHash};
      await pool.query("UPDATE admin_ai_model_snapshot SET models='[\"model-b\"]'::jsonb");
      expect((await app.inject({method:'POST',url:'/api/v1/ai/analyses',payload:draft})).statusCode).toBe(503);
      online=false;await pool.query("UPDATE admin_ai_model_snapshot SET fetched_at=now()-interval '61 seconds',expires_at=now()-interval '1 second'");
      await pool.query('UPDATE admin_ai_model_lease SET last_attempt_at=NULL,lease_until=NULL,lease_id=NULL');
      expect((await app.inject({method:'POST',url:'/api/v1/ai/analyses',payload:draft})).statusCode).toBe(503);
    } finally {await runtime.whenIdle();await app.close();}
  });
});
