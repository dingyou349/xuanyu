import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createManagedModelPolicy } from '../src/ai/managedModelPolicy.js';
import { createModelPolicyAdmin } from '../src/console/modelPolicyAdmin.js';
import { createNodePgDriver } from '../src/repos/pg/nodeDriver.js';
import type { AiConfig } from '../src/ai/config.js';
import type { PgTransactionalDriver } from '../src/repos/pg/driver.js';

const url=process.env.HOROSA_MODEL_POLICY_TEST_PG_URL;
if (url) { const target=new URL(url); if (!['127.0.0.1','localhost','[::1]'].includes(target.hostname) || !/^\/horosa_test_models_[a-z0-9_]+$/.test(target.pathname)) throw new Error('A dedicated local model policy test database is required'); }
const suite=url ? describe : describe.skip;

suite('shared managed model policy',()=>{
  const pool=new pg.Pool({connectionString:url,user:process.env.HOROSA_TEST_PG_USER,password:process.env.HOROSA_TEST_PG_PASSWORD,max:10});
  const driver=createNodePgDriver(pool);
  const syntheticKey=['synthetic','provider','credential'].join('-');
  const secret=['fixture','identity','binding','secret','only','for','tests'].join('-');
  const config:AiConfig={endpoint:'http://127.0.0.1:44444/v1/chat/completions',apiKey:syntheticKey,model:'legacy-model',label:'Synthetic Provider',tokenField:'max_tokens',timeoutMs:5000};
  const list=vi.fn(async()=>['model-a','model-b']);
  const catalog={list};
  const ai=createManagedModelPolicy({driver,configuration:()=>config,catalog,secret});
  const manager=createModelPolicyAdmin({driver,refresh:()=>ai.refresh(),verify:id=>ai.verify(id)});
  let actor='';
  const command=()=>({userId:actor,requestId:randomUUID(),idempotencyKey:randomUUID()});
  beforeAll(async()=>{
    await pool.query("UPDATE admin_ai_model_policy SET mode='legacy',version=0,allowed_models='[]'::jsonb,default_model=NULL,config_identity=NULL WHERE singleton=true");
    await pool.query('DELETE FROM admin_ai_model_snapshot WHERE singleton=true');
    await pool.query('UPDATE admin_ai_model_lease SET lease_id=NULL,lease_until=NULL,last_attempt_at=NULL WHERE singleton=true');
  });
  afterAll(async()=>{
    if(actor){await pool.query('DELETE FROM admin_commands WHERE actor_id=$1',[actor]);await pool.query('DELETE FROM admin_audit_events WHERE actor_id=$1',[actor]);await pool.query('DELETE FROM accounts WHERE id=$1',[actor]);}
    await pool.end();
  });
  it('starts in legacy mode and only enables from a fresh actual-service snapshot',async()=>{
    actor=randomUUID(); await pool.query("INSERT INTO accounts(id,created_at,email,password_hash,display_name,role,status) VALUES($1,now(),$2,'fixture','管理员','ADMIN','ACTIVE')",[actor,`${actor}@example.test`]);
    expect(await ai.resolve(config,{})).toMatchObject({mode:'legacy',config:{model:'legacy-model'}});
    expect((await manager.get()).mode).toBe('legacy');
    const view=await manager.refresh();
    expect(view.snapshot?.models).toEqual(['model-a','model-b']);
    expect(JSON.stringify(view)).not.toContain(syntheticKey);
    expect(JSON.stringify(view)).not.toContain(secret);
    const change={mode:'managed',allowedModels:['model-a','model-b'],defaultModel:'model-a',snapshotId:view.snapshot!.id,expectedVersion:0,reason:'启用管理'};
    const key=command();
    expect(await manager.change(change,key)).toMatchObject({mode:'managed',version:1,defaultModel:'model-a'});
    expect(await manager.change(change,key)).toMatchObject({mode:'managed',version:1});
    await expect(manager.change({...change,defaultModel:'model-b'},key)).rejects.toMatchObject({status:409});
    expect(await ai.resolve(config,{})).toMatchObject({mode:'managed',config:{model:'model-a'},models:['model-a','model-b']});
    expect(await ai.resolve(config,{model:'model-b'})).toMatchObject({config:{model:'model-b'}});
    await expect(ai.resolve(config,{model:'not-allowed'})).rejects.toMatchObject({status:400,code:'AI_MODEL_NOT_ALLOWED'});
    const rows=await pool.query('SELECT before_json,after_json FROM admin_audit_events WHERE actor_id=$1',[actor]);
    expect(JSON.stringify(rows.rows)).not.toContain(syntheticKey);
    expect(JSON.stringify(rows.rows)).not.toContain(secret);
  });
  it('fails closed for a different provider credential, unavailable policy store and missing identity key',async()=>{
    await expect(ai.resolve({...config,apiKey:'other-credential'},{})).rejects.toMatchObject({status:503});
    const missing=createManagedModelPolicy({driver,configuration:()=>config,catalog});
    await expect(missing.resolve(config,{})).rejects.toMatchObject({status:503});
    const unavailable:PgTransactionalDriver={query:async()=>{throw new Error('synthetic store down');},withTransaction:async()=>{throw new Error('synthetic store down');}};
    await expect(createManagedModelPolicy({driver:unavailable,configuration:()=>config,catalog,secret}).resolve(config,{})).rejects.toMatchObject({status:503});
  });
  it('pauses without erasing settings and requires a fresh valid snapshot to recover',async()=>{
    const paused=await manager.change({mode:'paused',expectedVersion:1,reason:'临时暂停'},command());
    expect(paused).toMatchObject({mode:'paused',defaultModel:'model-a',allowedModels:['model-a','model-b'],version:2});
    await expect(ai.resolve(config,{})).rejects.toMatchObject({status:503});
    const view=await manager.get();
    await expect(manager.change({mode:'managed',allowedModels:['unknown'],defaultModel:'unknown',snapshotId:view.snapshot!.id,expectedVersion:2,reason:'恢复测试'},command())).rejects.toMatchObject({status:400});
    expect(await manager.change({mode:'managed',allowedModels:['model-a','model-b'],defaultModel:'model-b',snapshotId:view.snapshot!.id,expectedVersion:2,reason:'恢复服务'},command())).toMatchObject({mode:'managed',version:3,defaultModel:'model-b'});
  });
  it('rejects a disappeared default and never extends an expired snapshot on provider failure',async()=>{
    await pool.query("UPDATE admin_ai_model_snapshot SET fetched_at=now()-interval '61 seconds',expires_at=now()-interval '1 second'");
    await pool.query('UPDATE admin_ai_model_lease SET last_attempt_at=NULL,lease_until=NULL,lease_id=NULL');
    list.mockRejectedValueOnce(new Error('synthetic provider failure'));
    await expect(ai.resolve(config,{})).rejects.toMatchObject({status:503});
    const expired=await pool.query('SELECT expires_at < now() AS expired FROM admin_ai_model_snapshot');
    expect(expired.rows[0].expired).toBe(true);
    await pool.query("UPDATE admin_ai_model_lease SET last_attempt_at=NULL,lease_until=NULL,lease_id=NULL");
    list.mockResolvedValueOnce(['model-a']);
    await expect(ai.resolve(config,{})).rejects.toMatchObject({status:503});
    expect(await ai.resolve(config,{model:'model-a'})).toMatchObject({config:{model:'model-a'},models:['model-a']});
  });
  it('never reports an old in-flight catalogue as verified after provider credentials rotate',async()=>{
    await pool.query("UPDATE admin_ai_model_policy SET mode='legacy',version=0,allowed_models='[]'::jsonb,default_model=NULL,config_identity=NULL WHERE singleton=true");
    await pool.query('DELETE FROM admin_ai_model_snapshot');
    await pool.query('UPDATE admin_ai_model_lease SET last_attempt_at=NULL,lease_until=NULL,lease_id=NULL');
    let current=config;
    let release!:()=>void;
    const gate=new Promise<void>(resolve=>{release=resolve;});
    const delayed=vi.fn(async (captured:AiConfig)=>{await gate;return captured.apiKey===config.apiKey?['old-model']:['new-model'];});
    const service=createManagedModelPolicy({driver,configuration:()=>current,catalog:{list:delayed},secret});
    const oldRefresh=service.refresh();
    await vi.waitFor(()=>expect(delayed).toHaveBeenCalledTimes(1));
    current={...config,apiKey:'rotated-synthetic-credential'};
    const verifiedRefresh=service.refresh({allowRotation:true});
    const outcomes=Promise.allSettled([oldRefresh,verifiedRefresh]);
    release();
    expect((await outcomes).map(result=>result.status)).toEqual(['rejected','rejected']);
    await pool.query('UPDATE admin_ai_model_lease SET last_attempt_at=NULL,lease_until=NULL,lease_id=NULL');
    const next=await service.refresh({allowRotation:true});
    expect(next.configured).toBe(true);
    expect((await pool.query('SELECT models FROM admin_ai_model_snapshot')).rows[0].models).toEqual(['new-model']);
  });
  it('rejects a verification if the service configuration changes while reading its snapshot',async()=>{
    await pool.query("UPDATE admin_ai_model_policy SET mode='legacy',version=0,allowed_models='[]'::jsonb,default_model=NULL,config_identity=NULL WHERE singleton=true");
    await pool.query('DELETE FROM admin_ai_model_snapshot');
    await pool.query('UPDATE admin_ai_model_lease SET last_attempt_at=NULL,lease_until=NULL,lease_id=NULL');
    const initial=await ai.refresh();let current=config;let release!:()=>void;let started=false;
    const gate=new Promise<void>(resolve=>{release=resolve;});
    const delayedDriver:PgTransactionalDriver={query:async statement=>{const result=await driver.query(statement);if(statement.text.includes('FROM admin_ai_model_policy p LEFT JOIN')){started=true;await gate;}return result;},withTransaction:work=>driver.withTransaction(work)};
    const service=createManagedModelPolicy({driver:delayedDriver,configuration:()=>current,catalog,secret});
    const verification=service.verify(initial.snapshotId!);
    await vi.waitFor(()=>expect(started).toBe(true));
    current={...config,apiKey:'rotated-synthetic-credential'};release();
    await expect(verification).rejects.toMatchObject({status:503});
  });
  it('rejects a refresh if configuration changes during its final snapshot check',async()=>{
    await pool.query("UPDATE admin_ai_model_policy SET mode='legacy',version=0,allowed_models='[]'::jsonb,default_model=NULL,config_identity=NULL WHERE singleton=true");
    await pool.query('DELETE FROM admin_ai_model_snapshot');
    await pool.query('UPDATE admin_ai_model_lease SET last_attempt_at=NULL,lease_until=NULL,lease_id=NULL');
    await ai.refresh();let current=config;let release!:()=>void;let reads=0;
    const gate=new Promise<void>(resolve=>{release=resolve;});
    const delayedDriver:PgTransactionalDriver={query:async statement=>{const result=await driver.query(statement);if(statement.text.includes('FROM admin_ai_model_policy p LEFT JOIN')&&++reads===2)await gate;return result;},withTransaction:work=>driver.withTransaction(work)};
    const service=createManagedModelPolicy({driver:delayedDriver,configuration:()=>current,catalog,secret});
    const refresh=service.refresh({allowRotation:true});await vi.waitFor(()=>expect(reads).toBe(2));
    current={...config,apiKey:'rotated-synthetic-credential'};release();
    await expect(refresh).rejects.toMatchObject({status:503});
  });
  it('keeps a valid snapshot usable while two service instances coalesce an early refresh',async()=>{
    await pool.query("UPDATE admin_ai_model_policy SET mode='legacy',version=0,allowed_models='[]'::jsonb,default_model=NULL,config_identity=NULL WHERE singleton=true");
    await pool.query('DELETE FROM admin_ai_model_snapshot');
    await pool.query('UPDATE admin_ai_model_lease SET last_attempt_at=NULL,lease_until=NULL,lease_id=NULL');
    const initial=await manager.refresh();
    await manager.change({mode:'managed',allowedModels:['model-a'],defaultModel:'model-a',snapshotId:initial.snapshot!.id,expectedVersion:0,reason:'并发刷新测试'},command());
    await pool.query("UPDATE admin_ai_model_snapshot SET fetched_at=now()-interval '46 seconds',expires_at=now()+interval '14 seconds'");
    await pool.query('UPDATE admin_ai_model_lease SET last_attempt_at=NULL,lease_until=NULL,lease_id=NULL');
    let release!:()=>void; const gate=new Promise<void>(resolve=>{release=resolve;});
    const slow=vi.fn(async()=>{await gate;return ['model-a','model-b'];});
    // Each resolve can start its own detached refresh. Observe both actual
    // promises and await them before the next test resets shared storage.
    const refreshes:Promise<{configured:boolean;snapshotId?:string}>[]=[];
    const observed=(work:Promise<{configured:boolean;snapshotId?:string}>)=>{refreshes.push(work);};
    const first=createManagedModelPolicy({driver,configuration:()=>config,catalog:{list:slow},secret,onBackgroundRefresh:observed});
    const second=createManagedModelPolicy({driver,configuration:()=>config,catalog:{list:slow},secret,onBackgroundRefresh:observed});
    try {
      const results=await Promise.all([first.resolve(config,{}),second.resolve(config,{})]);
      expect(results.map(result=>result.config.model)).toEqual(['model-a','model-a']);
      expect(refreshes).toHaveLength(2);
      await vi.waitFor(()=>expect(slow).toHaveBeenCalledTimes(1));
      release();
      expect((await Promise.allSettled(refreshes)).map(result=>result.status)).toEqual(['fulfilled','fulfilled']);
      await vi.waitFor(async()=>expect((await pool.query('SELECT revision FROM admin_ai_model_snapshot')).rows[0].revision).not.toBe(initial.snapshot!.id));
      await vi.waitFor(async()=>expect((await pool.query('SELECT lease_id FROM admin_ai_model_lease')).rows[0].lease_id).toBeNull());
      expect(slow).toHaveBeenCalledTimes(1);
      for(const kind of ['synchronous','asynchronous']) {
        await pool.query("UPDATE admin_ai_model_snapshot SET fetched_at=now()-interval '46 seconds',expires_at=now()+interval '14 seconds'");
        await pool.query('UPDATE admin_ai_model_lease SET last_attempt_at=NULL');
        let observedFailure:Promise<{configured:boolean;snapshotId?:string}>|undefined;
        const faultyObserver=createManagedModelPolicy({driver,configuration:()=>config,catalog:{list:async()=>['model-a']},secret,
          onBackgroundRefresh:work=>{
            observedFailure=work;
            if(kind==='synchronous')throw new Error('Synthetic observer failure');
            return Promise.reject(new Error('Synthetic observer rejection'));
          }});
        expect((await faultyObserver.resolve(config,{})).config.model).toBe('model-a');
        expect(observedFailure).toBeDefined();
        await expect(observedFailure).resolves.toMatchObject({configured:true});
      }
    } finally { release(); await Promise.allSettled(refreshes); }
  });
  it('prevents an expired lease owner from overwriting the replacement instance snapshot',async()=>{
    await pool.query("UPDATE admin_ai_model_policy SET mode='legacy',version=0,allowed_models='[]'::jsonb,default_model=NULL,config_identity=NULL WHERE singleton=true");
    await pool.query('DELETE FROM admin_ai_model_snapshot');
    await pool.query('UPDATE admin_ai_model_lease SET last_attempt_at=NULL,lease_until=NULL,lease_id=NULL');
    let release!:()=>void;const gate=new Promise<void>(resolve=>{release=resolve;});
    const oldList=vi.fn(async()=>{await gate;return ['old-model'];});
    const old=createManagedModelPolicy({driver,configuration:()=>config,catalog:{list:oldList},secret});
    const replacement=createManagedModelPolicy({driver,configuration:()=>config,catalog:{list:async()=>['new-model']},secret});
    const first=old.refresh();const outcome=Promise.allSettled([first]);
    try {
      await vi.waitFor(()=>expect(oldList).toHaveBeenCalledTimes(1));
      await pool.query("UPDATE admin_ai_model_lease SET lease_until=now()-interval '1 second',last_attempt_at=now()-interval '6 seconds'");
      const next=await replacement.refresh();release();
      expect((await outcome)[0].status).toBe('rejected');
      const saved=(await pool.query('SELECT revision,models FROM admin_ai_model_snapshot')).rows[0];
      expect(saved).toMatchObject({revision:next.snapshotId,models:['new-model']});
    } finally {release();}
  });
  it('bounds a stalled catalogue refresh and releases its lease',async()=>{
    await pool.query("UPDATE admin_ai_model_policy SET mode='legacy',version=0,allowed_models='[]'::jsonb,default_model=NULL,config_identity=NULL WHERE singleton=true");
    await pool.query('DELETE FROM admin_ai_model_snapshot');
    await pool.query('UPDATE admin_ai_model_lease SET last_attempt_at=NULL,lease_until=NULL,lease_id=NULL');
    const stalled=vi.fn(()=>new Promise<string[]>(()=>{}));
    const service=createManagedModelPolicy({driver,configuration:()=>config,catalog:{list:stalled},secret});
    const start=Date.now();
    const outcomes=await Promise.allSettled([service.refresh(),service.refresh()]);
    const elapsed=Date.now()-start;
    expect(outcomes.every(result=>result.status==='rejected' && result.reason.status===503)).toBe(true);
    expect(stalled).toHaveBeenCalledTimes(1);
    expect(elapsed).toBeGreaterThanOrEqual(9000);
    expect(elapsed).toBeLessThan(15000);
    expect((await pool.query('SELECT lease_id,lease_until FROM admin_ai_model_lease')).rows[0]).toMatchObject({lease_id:null,lease_until:null});
    expect((await pool.query('SELECT count(*)::int AS n FROM admin_ai_model_snapshot')).rows[0].n).toBe(0);
  },20000);
  it('serializes competing administrator changes and rolls back when audit persistence fails',async()=>{
    await pool.query("UPDATE admin_ai_model_policy SET mode='legacy',version=0,allowed_models='[]'::jsonb,default_model=NULL,config_identity=NULL WHERE singleton=true");
    await pool.query('DELETE FROM admin_ai_model_snapshot');
    await pool.query('UPDATE admin_ai_model_lease SET last_attempt_at=NULL,lease_until=NULL,lease_id=NULL');
    const current=await manager.refresh();
    const body={mode:'managed',allowedModels:['model-a'],defaultModel:'model-a',snapshotId:current.snapshot!.id,expectedVersion:current.version,reason:'并发修改策略'};
    const competing=await Promise.allSettled([manager.change(body,command()),manager.change(body,command())]);
    expect(competing.filter(result=>result.status==='fulfilled')).toHaveLength(1);
    expect((competing.find(result=>result.status==='rejected') as PromiseRejectedResult).reason).toMatchObject({status:409});
    const next=await manager.get();
    const broken:PgTransactionalDriver={query:statement=>driver.query(statement),withTransaction:work=>driver.withTransaction(tx=>work({query:statement=>statement.text.startsWith('INSERT INTO admin_audit_events') ? Promise.reject(new Error('synthetic audit failure')) : tx.query(statement)}))};
    const key=command();
    await expect(createModelPolicyAdmin({driver:broken}).change({mode:'paused',expectedVersion:next.version,reason:'审计回滚测试'},key)).rejects.toMatchObject({status:503});
    expect(await manager.get()).toMatchObject({mode:'managed',version:next.version});
    expect((await pool.query('SELECT count(*)::int AS n FROM admin_commands WHERE actor_id=$1 AND idempotency_key=$2',[actor,key.idempotencyKey])).rows[0].n).toBe(0);
  });
});
