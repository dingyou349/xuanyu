import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hashPassword } from '../src/auth/password.js';
import { createPersistentAuthRuntime } from '../src/auth/persistent.js';
import { createConsoleServer } from '../src/console/server.js';
import { createNodePgDriver } from '../src/repos/pg/nodeDriver.js';

const url=process.env.HOROSA_MODEL_POLICY_TEST_PG_URL;
if(url){const target=new URL(url);if(!['127.0.0.1','localhost','[::1]'].includes(target.hostname)||!/^\/horosa_test_models_[a-z0-9_]+$/.test(target.pathname))throw new Error('A dedicated local model policy test database is required');}
const suite=url?describe:describe.skip;
suite('model administration HTTP authorization and transactions',()=>{
  const pool=new pg.Pool({connectionString:url,user:process.env.HOROSA_TEST_PG_USER,password:process.env.HOROSA_TEST_PG_PASSWORD});
  const driver=createNodePgDriver(pool);
  const auth=createPersistentAuthRuntime({driver,env:{HOROSA_JWT_SECRET:'synthetic-route-fixture-not-a-real-key',HOROSA_BCRYPT_COST:'4'}});
  const password='Synthetic-route-only-Password9', origin='http://127.0.0.1:5199';
  const revision=randomUUID(); let actor='';let token='';let channelAvailable=true;
  let app:Awaited<ReturnType<typeof createConsoleServer>>;
  let trustedApp:Awaited<ReturnType<typeof createConsoleServer>>;
  const headers=()=>({authorization:`Bearer ${token}`,origin});
  beforeAll(async()=>{
    await pool.query("UPDATE admin_ai_model_policy SET mode='legacy',version=0,allowed_models='[]'::jsonb,default_model=NULL,config_identity=NULL WHERE singleton=true");
    await pool.query('DELETE FROM admin_ai_model_snapshot');
    await pool.query("INSERT INTO admin_ai_model_snapshot(singleton,revision,config_identity,provider_label,models,fetched_at,expires_at) VALUES(true,$1,'synthetic-identity','测试提供方',$2::jsonb,now(),now()+interval '60 seconds')",[revision,JSON.stringify(['model-a','model-b'])]);
    const admin=await auth.users.insert({email:`${randomUUID()}@example.test`,passwordHash:await hashPassword(password,4),displayName:'测试管理员',role:'ADMIN',status:'ACTIVE'});actor=admin.id;
    app=await createConsoleServer({driver,auth,origins:[origin],secureCookies:false});
    trustedApp=await createConsoleServer({driver,auth,origins:[origin],secureCookies:false,
      modelRefresh:async()=>({configured:true,snapshotId:revision}),
      modelVerify:async(id:string)=>{if(!channelAvailable)throw new Error('channel offline');return id===revision ? {configured:true,snapshotId:id} : {configured:false};}});
    const login=await app.inject({method:'POST',url:'/api/v1/admin/console/session/login',headers:{origin},payload:{email:admin.email,password,platform:'web'}});
    expect(login.statusCode).toBe(200);token=login.json().accessToken;
  });
  afterAll(async()=>{
    if(app)await app.close();if(trustedApp)await trustedApp.close();
    if(actor){await pool.query('DELETE FROM admin_commands WHERE actor_id=$1',[actor]);await pool.query('DELETE FROM admin_audit_events WHERE actor_id=$1',[actor]);await pool.query('DELETE FROM admin_console_sessions WHERE user_id=$1',[actor]);await pool.query('DELETE FROM accounts WHERE id=$1',[actor]);}
    await pool.end();
  });
  it('requires authorization and a trusted service for refresh',async()=>{
    expect((await app.inject({url:'/api/v1/admin/console/models'})).statusCode).toBe(401);
    expect((await app.inject({method:'POST',url:'/api/v1/admin/console/models/policy',payload:{}})).statusCode).toBe(401);
    const noChannel=await app.inject({method:'POST',url:'/api/v1/admin/console/models/refresh',headers:headers()});
    expect(noChannel.statusCode).toBe(503);
    const read=await app.inject({url:'/api/v1/admin/console/models',headers:headers()});
    expect(read.statusCode).toBe(200);expect(read.json().snapshot.models).toEqual(['model-a','model-b']);
    expect(read.body).not.toContain('synthetic-identity');
    const cannotEnable=await app.inject({method:'POST',url:'/api/v1/admin/console/models/policy',headers:{...headers(),'idempotency-key':randomUUID()},payload:{mode:'managed',allowedModels:['model-a'],defaultModel:'model-a',snapshotId:revision,expectedVersion:0,reason:'启用模型策略'}});
    expect(cannotEnable.statusCode).toBe(503);
    expect((await pool.query('SELECT mode,version FROM admin_ai_model_policy')).rows[0]).toMatchObject({mode:'legacy',version:'0'});
  });
  it('validates origin, versions and idempotency for actual HTTP writes',async()=>{
    const body={mode:'managed',allowedModels:['model-a'],defaultModel:'model-a',snapshotId:revision,expectedVersion:0,reason:'启用模型策略'};
    const key=randomUUID();
    const forged=await trustedApp.inject({method:'POST',url:'/api/v1/admin/console/models/policy',headers:{...headers(),origin:'https://attacker.invalid','idempotency-key':key},payload:body});
    expect(forged.statusCode).toBe(403);
    const send=(value:object,idempotencyKey:string)=>trustedApp.inject({method:'POST',url:'/api/v1/admin/console/models/policy',headers:{...headers(),'idempotency-key':idempotencyKey},payload:value});
    expect((await send(body,key)).statusCode).toBe(200);
    channelAvailable=false;
    expect((await send(body,key)).json()).toMatchObject({mode:'managed',version:1});
    expect((await send({...body,reason:'不同内容'},key)).statusCode).toBe(409);
    expect((await send({...body,expectedVersion:1},randomUUID())).statusCode).toBe(503);
    channelAvailable=true;
    expect((await send(body,randomUUID())).statusCode).toBe(409);
    const audits=await pool.query('SELECT before_json,after_json FROM admin_audit_events WHERE actor_id=$1',[actor]);
    expect(audits.rows).toHaveLength(1);expect(JSON.stringify(audits.rows)).not.toContain('synthetic-identity');
  });
  it('checks the account role on each request',async()=>{
    await pool.query("UPDATE accounts SET role='USER' WHERE id=$1",[actor]);
    expect((await app.inject({url:'/api/v1/admin/console/models',headers:headers()})).statusCode).toBe(403);
  });
});
