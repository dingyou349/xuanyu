import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createNodePgDriver } from '../src/repos/pg/nodeDriver.js';
import { createAiUsageLedger } from '../src/ai/usageLedger.js';
import { createPgTrialQuota } from '../src/ai/trial.js';
import { createProviderCrypto } from '../src/ai/providerCrypto.js';
import { createProviderRegistry } from '../src/ai/providerRegistry.js';
import { createModelCatalog } from '../src/ai/modelCatalog.js';
import * as usageModule from '../src/ai/usageViews.js';
import { createAiUserModels } from '../src/ai/userModels.js';
import { createAiAnalysisAdmission, type AiAnalysisAdmissionInput } from '../src/ai/analysisAdmission.js';
import { createAnalysisSources } from '../src/ai/analysisSources.js';
import { createPgChartRepository } from '../src/repos/pg/charts.js';
import { emptyChartRepository, seedChart } from './b8-4-fixtures.js';
import type { PgDriver, PgTransactionalDriver } from '../src/repos/pg/driver.js';

const address = process.env.HOROSA_TEST_PG_URL;
if (!address) throw new Error('Explicit isolated PostgreSQL URL required');
const url = new URL(address);
if (url.protocol !== 'postgresql:' || url.hostname !== '127.0.0.1' || url.port !== '55435' || url.username !== 'horosa_test' || url.password || url.pathname !== '/horosa_test_ai_ledger' || url.search || url.hash) throw new Error('Unsafe ledger fixture address');
const pool = new pg.Pool({connectionString: address, max: 20});
const driver = createNodePgDriver(pool);
const secret = randomUUID() + randomUUID();
const providerCrypto=createProviderCrypto({currentEncryptionKeyId:'enc',encryptionKeys:{enc:Buffer.alloc(32,7)},currentCommandKeyId:'cmd',commandKeys:{cmd:Buffer.alloc(32,8)}});
const route = async () => ({routeId:'route',mappingId:'mapping',providerIds:['provider']});
const validateDispatch=async()=>true;
const ledger = (db:PgTransactionalDriver=driver) => createAiUsageLedger({driver:db,secret,resolveRoute:route,validateDispatch,unclaimedReservationTtlMs:60_000});
const input = (key:string = randomUUID()) => ({userId:'user',model:'model',operation:'chat' as const,key,requestDigest:'a'.repeat(64),consentToken:'synthetic-consent'});
const legacyInput = (key:string = randomUUID()) => {
  const {consentToken: _unused, ...trustedInput}=input(key);
  return trustedInput;
};
const legacyLedger = () => {
  const options={driver,secret,resolveRoute:route,validateDispatch,unclaimedReservationTtlMs:60_000,
    resolveLegacyRoute:route,validateLegacyDispatch:validateDispatch};
  return createAiUsageLedger(options) as ReturnType<typeof createAiUsageLedger> & {
    reserveLegacy(input:ReturnType<typeof legacyInput>):ReturnType<ReturnType<typeof createAiUsageLedger>['reserve']>;
  };
};
async function waitForAccountLock():Promise<void> {
  for(let n=0;n<75;n++) {
    const result=await pool.query(`SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname=current_database()
      AND wait_event_type='Lock' AND query LIKE 'SELECT id,role,status FROM accounts WHERE id=%'`);
    if(result.rows[0].n>0)return;
    await new Promise(resolve=>setTimeout(resolve,20));
  }
  throw new Error('Dispatch did not wait on the account lock');
}
async function waitForRouteLock():Promise<void> {
  for(let n=0;n<75;n++) {
    const result=await pool.query(`SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname=current_database()
      AND wait_event_type='Lock' AND query LIKE '%SELECT m.id FROM ai_model_heads h%'`);
    if(result.rows[0].n>0)return;
    await new Promise(resolve=>setTimeout(resolve,20));
  }
  throw new Error('Dispatch did not wait on the route lock');
}
async function provisionRegistry():Promise<ReturnType<typeof createProviderRegistry>> {
  const stored=providerCrypto.seal({providerId:'provider',connectionId:'connection',baseUrl:'https://fixture.invalid'},'synthetic-provider-credential');
  await pool.query('UPDATE admin_ai_provider_connections SET encryption_key_id=$1,nonce=$2,ciphertext=$3,tag=$4 WHERE id=\'connection\'',
    [stored.keyId,stored.nonce,stored.ciphertext,stored.tag]);
  return createProviderRegistry({driver,crypto:providerCrypto,verifyCandidate:async(connectionId,snapshotId)=>({connectionId,snapshotId})});
}
function pausedTransaction(marker:string):{driver:PgTransactionalDriver;entered:Promise<void>;release:()=>void} {
  let enter!:()=>void,release!:()=>void;
  const entered=new Promise<void>(resolve=>{enter=resolve;}),gate=new Promise<void>(resolve=>{release=resolve;});
  const wrapped:PgTransactionalDriver={query:q=>driver.query(q),withTransaction:<T>(work:(tx:PgDriver)=>Promise<T>)=>driver.withTransaction(tx=>work({query:async q=>{
    const result=await tx.query(q);
    if(q.text.includes(marker)){enter();await gate;}
    return result;
  }}))};
  return {driver:wrapped,entered,release};
}
/** Simulates a first transaction that started yesterday using a PostgreSQL
 * expression. All later clock checks and subsequent transactions use the real
 * database clock; this does not claim a test was run at an actual midnight. */
function firstAdmissionYesterday(base:PgTransactionalDriver):{driver:PgTransactionalDriver;transactions:()=>number} {
  let transactions=0;
  const initial="SELECT (clock_timestamp() AT TIME ZONE 'Asia/Shanghai')::date::text AS day";
  const driver:PgTransactionalDriver={query:q=>base.query(q),withTransaction:<T>(work:(tx:PgDriver)=>Promise<T>)=>{
    const first=++transactions===1;
    return base.withTransaction(tx=>work({query:q=>tx.query(first&&q.text===initial
      ? {...q,text:"SELECT ((clock_timestamp() AT TIME ZONE 'Asia/Shanghai')::date-1)::text AS day"}:q)}));
  }};
  return {driver,transactions:()=>transactions};
}
/** Set the expiry immediately before the actual event INSERT, after all admission
 * locks have been obtained. This removes timing sensitivity in setup without
 * weakening the event-write/expiry race being exercised. */
function expireDuringEvent(sql:string,values:string[]):PgTransactionalDriver {
  return {query:q=>driver.query(q),withTransaction:<T>(work:(tx:PgDriver)=>Promise<T>)=>driver.withTransaction(tx=>work({query:async q=>{
    if(q.text.includes('INSERT INTO ai_call_events')) await tx.query({text:sql,values});
    return tx.query(q);
  }}))};
}
async function awaitBlockedOrCompleted<T>(result:Promise<T>,marker:string):Promise<'blocked'|'completed'> {
  let done=false;void result.then(()=>{done=true;},()=>{done=true;});
  for(let n=0;n<100;n++) {
    if(done)return 'completed';
    const rows=await pool.query("SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND position($1 in query)>0",[marker]);
    if(rows.rows[0].n>0)return 'blocked';
    await new Promise(resolve=>setTimeout(resolve,20));
  }
  throw new Error('Neither operation completed or showed its expected lock wait');
}
async function waitForExpired(sql:string,values:unknown[]=[]):Promise<void> {
  for(let n=0;n<200;n++) {
    if((await pool.query(sql,values)).rows[0]?.expired===true)return;
    await new Promise(resolve=>setTimeout(resolve,20));
  }
  throw new Error('Fixture did not reach its database expiry');
}
async function seedActiveRegistry():Promise<ReturnType<typeof createProviderRegistry>> {
  const registry=await provisionRegistry();
  await pool.query(`INSERT INTO admin_ai_provider_policies(id,connection_id,revision,allowed_models,default_model,model_settings)
    VALUES('policy','connection',1,'["upstream"]','upstream','{}');
    UPDATE admin_ai_provider_registry SET enabled=true,active_connection_id='connection',active_policy_id='policy',active_snapshot_id='catalog';
    UPDATE admin_ai_model_policy SET mode='managed',version=1,allowed_models='["upstream"]',default_model='upstream',config_identity='registry:connection';
    INSERT INTO admin_ai_model_snapshot(singleton,revision,config_identity,provider_label,models,fetched_at,expires_at)
      VALUES(true,'catalog','registry:connection','Connection','["upstream"]',now()-interval '1 minute',now()+interval '1 day')`);
  return registry;
}

async function installTrialMigrationEvidence():Promise<void> {
  await pool.query('CREATE TABLE admin_schema_migrations (name text PRIMARY KEY,sha256 text NOT NULL)');
  for (const name of ['console/005_ai_commerce.sql','console/006_ai_gateway.sql','console/007_ai_requests.sql']) {
    const raw=await readFile(new URL(`../migrations/${name}`,import.meta.url));
    await pool.query('INSERT INTO admin_schema_migrations(name,sha256) VALUES($1,$2)',[name,createHash('sha256').update(raw).digest('hex')]);
  }
}

async function reset() {
  const identity = await pool.query('SELECT current_database() AS db, current_user AS role, inet_server_addr()::text AS host, inet_server_port() AS port');
  expect(identity.rows[0]).toMatchObject({db:'horosa_test_ai_ledger',role:'horosa_test',port:5432});

  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public');
  for (const name of ['1700000000000_baseline.sql','console/001_console.sql','console/002_product_version.sql','console/003_model_policy.sql','console/004_ai_providers.sql','console/005_ai_commerce.sql','console/006_ai_gateway.sql','console/007_ai_requests.sql','ai/202611100001_chat_quota.sql','ai/202611110001_trial.sql']) {
    await pool.query((await readFile(new URL(`../migrations/${name}`,import.meta.url),'utf8')).split('-- Down Migration')[0]!);
  }
  await pool.query(`
    INSERT INTO accounts(id,email,role,status) VALUES ('user','user@example.test','USER','ACTIVE'),('admin','admin@example.test','ADMIN','ACTIVE');
    INSERT INTO products(id,name,amount_fen,duration_days,enabled) VALUES ('product','Plan',100,30,true);
    INSERT INTO purchase_orders(id,user_id,product_id,product_name,amount_fen,duration_days,status,refund_requested,version)
      VALUES ('order','user','product','Plan',100,30,'PAID',false,0);
    INSERT INTO entitlements(id,order_id,user_id,product_id,starts_at,expires_at,revoked)
      VALUES ('entitlement','order','user','product',now()-interval '1 day',now()+interval '1 day',false);
    INSERT INTO ai_platform_models(id) VALUES('model');
    INSERT INTO ai_platform_model_versions(model_id,version,display_name,enabled,supports_chat,supports_analysis,max_output_tokens)
      VALUES ('model',1,'Model',true,true,true,100);
    INSERT INTO ai_route_versions(id,model_id,model_version,version) VALUES ('route','model',1,1);
    INSERT INTO ai_model_heads(model_id,route_id) VALUES ('model','route');
    INSERT INTO admin_ai_providers(id,name) VALUES ('provider','Provider');
    INSERT INTO admin_ai_provider_connections(id,provider_id,revision,display_name,base_url,token_field,timeout_ms,encryption_key_id,nonce,ciphertext,tag)
      VALUES ('connection','provider',1,'Connection','https://fixture.invalid','max_tokens',1000,'fixture','fixture','fixture','fixture');
    INSERT INTO ai_route_mappings(id,route_id,connection_id,upstream_model_id,enabled,priority,weight)
      VALUES ('mapping','route','connection','upstream',true,1,1);
    INSERT INTO admin_ai_provider_snapshots(id,connection_id,models,fetched_at,expires_at)
      VALUES ('catalog','connection','["upstream"]',now()-interval '1 minute',now()+interval '1 day');
    INSERT INTO ai_product_rule_versions(product_id,version,product_type,rule_json)
      VALUES ('product',1,'AI_ONLY','{"dailyUnits":3,"modelUnits":{"model":1}}');
    INSERT INTO ai_order_snapshots(order_id,user_id,product_id,rule_version,product_type,product_name,amount_fen,duration_days,rule_json)
      VALUES ('order','user','product',1,'AI_ONLY','Plan',100,30,'{"dailyUnits":3,"modelUnits":{"model":1}}');
    INSERT INTO ai_benefits(id,user_id,product_id,entitlement_id,order_id) VALUES ('benefit','user','product','entitlement','order');
    INSERT INTO ai_legacy_recipient_baseline(provider_id,connection_id,activation_version,preview_digest)
      VALUES('provider','connection',1,repeat('a',64));
    UPDATE ai_commerce_state SET enabled=true, free_model_ids='[]',free_daily_limit=10,global_daily_limit=200;
  `);
}

async function analysisFixture() {
  await installTrialMigrationEvidence();
  const chartId='33333333-3333-4333-8333-333333333333';
  const chart=seedChart(emptyChartRepository(),{id:chartId,userId:'user',name:'Synthetic',resultJson:'{"kind":"bazi","value":1}'});
  await createPgChartRepository(driver).insert(chart);
  const sources=createAnalysisSources({driver}),preview=await sources.preview('user',[chartId]);
  const request:AiAnalysisAdmissionInput={userId:'user',model:'model',key:'analysis-key',consentToken:'synthetic-consent',
    sourceChartIds:[chartId],previewHash:preview.previewHash,question:'Synthetic analysis question',template:'general',shareConfirmed:true};
  return {sources,preview,request,chartId};
}

describe('transactional AI usage ledger on isolated PostgreSQL', () => {
  beforeEach(reset, 30_000);
  afterAll(() => pool.end());
  it('atomic analysis admission commits one owner-bound task and replays the same request without a second reservation',async()=>{
    const {sources,preview,request,chartId}=await analysisFixture();
    const admission=createAiAnalysisAdmission({driver,ledger:ledger(),sources});
    const first=await admission.admit(request);
    expect(first).toMatchObject({jobId:expect.any(String),callId:expect.any(String),status:'QUEUED',replayed:false});
    const rows=await pool.query('SELECT id,call_id,user_id,status,source_ids_json,summaries_json FROM ai_analysis_tasks');
    expect(rows.rows).toEqual([{id:first.jobId,call_id:first.callId,user_id:'user',status:'QUEUED',source_ids_json:[chartId],summaries_json:preview.sourceSummaries}]);
    expect((await pool.query('SELECT state FROM ai_calls WHERE id=$1',[first.callId])).rows[0].state).toBe('RESERVED');
    await pool.query('UPDATE saved_charts SET result_json=$2::json WHERE id=$1',[chartId,'{"kind":"bazi","value":2}']);
    expect(await admission.admit(request)).toEqual({...first,replayed:true});
    await expect(admission.admit({...request,question:'Different synthetic question'})).rejects.toMatchObject({code:'CONFLICT'});
    await pool.query("INSERT INTO accounts(id,email,role,status) VALUES('other','other@example.test','USER','ACTIVE')");
    await pool.query(`UPDATE ai_commerce_state SET free_model_ids='["model"]'`);
    await expect(admission.admit({...request,userId:'other',key:'other-key'})).rejects.toMatchObject({code:'NOT_FOUND'});
    expect((await pool.query('SELECT count(*)::int AS n FROM ai_calls')).rows[0].n).toBe(1);
    expect((await pool.query('SELECT count(*)::int AS n FROM ai_analysis_tasks')).rows[0].n).toBe(1);
    expect((await pool.query('SELECT count(*)::int AS n FROM ai_analysis_admissions')).rows[0].n).toBe(1);
    expect((await pool.query('SELECT reserved_units::int AS reserved,settled_units::int AS settled FROM ai_benefit_daily_buckets')).rows[0]).toEqual({reserved:1,settled:0});
    await ledger().cancelUnsent(first.callId,'user');
    expect(await admission.admit(request)).toMatchObject({jobId:first.jobId,callId:first.callId,status:'CANCELLED',replayed:true});
    expect((await pool.query('SELECT count(*)::int AS n FROM ai_analysis_tasks')).rows[0].n).toBe(1);
  },30_000);
  it('atomic analysis admission rolls back the reservation if the source changes or task insertion fails',async()=>{
    const {sources,request,chartId}=await analysisFixture();
    const faulty:PgTransactionalDriver={query:q=>driver.query(q),withTransaction:<T>(work:(tx:PgDriver)=>Promise<T>)=>driver.withTransaction(tx=>work({query:q=>
      q.text.includes('INSERT INTO ai_analysis_tasks')?Promise.reject(new Error('synthetic task storage failure')):tx.query(q)}))};
    await expect(createAiAnalysisAdmission({driver:faulty,ledger:ledger(faulty),sources}).admit(request)).rejects.toThrow();
    await pool.query('UPDATE saved_charts SET result_json=$2::json WHERE id=$1',[chartId,'{"kind":"bazi","value":2}']);
    await expect(createAiAnalysisAdmission({driver,ledger:ledger(),sources}).admit(request)).rejects.toMatchObject({code:'AI_PREVIEW_CHANGED'});
    for(const table of ['ai_calls','ai_analysis_tasks','ai_analysis_admissions','ai_benefit_daily_buckets','ai_chat_daily_usage'])
      expect((await pool.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n).toBe(0);
  },30_000);
  it('atomic analysis admission rejects untrusted fields and snapshots only a completed parent owned by the caller',async()=>{
    const {sources,request}=await analysisFixture(),accounting=ledger();
    const admission=createAiAnalysisAdmission({driver,ledger:accounting,sources});
    for(const invalid of [{...request,shareConfirmed:false},{...request,question:'  '},
      {...request,sourceChartIds:[request.sourceChartIds[0]!,request.sourceChartIds[0]!]},{...request,routeId:'client-selected'}]) {
      await expect(admission.admit(invalid as AiAnalysisAdmissionInput)).rejects.toMatchObject({status:400});
    }
    expect((await pool.query('SELECT count(*)::int AS n FROM ai_calls')).rows[0].n).toBe(0);
    const parent=await admission.admit(request);
    await expect(admission.admit({...request,key:'early-child',parentId:parent.jobId})).rejects.toMatchObject({status:400});
    const lease=await accounting.claimAnalysis(parent.callId,parent.jobId,'synthetic-worker',30_000);
    expect((await accounting.dispatch(parent.callId,lease.owner,lease.generation)).maySend).toBe(true);
    await accounting.markOutputStarted(parent.callId,lease.owner,lease.generation);
    await accounting.settleAnalysis(parent.callId,parent.jobId,lease.owner,lease.generation,'Synthetic parent result');
    const child=await admission.admit({...request,key:'child',parentId:parent.jobId});
    expect((await pool.query('SELECT parent_id,parent_question,parent_output FROM ai_analysis_tasks WHERE id=$1',[child.jobId])).rows[0])
      .toEqual({parent_id:parent.jobId,parent_question:request.question,parent_output:'Synthetic parent result'});
    const otherChart='44444444-4444-4444-8444-444444444444';
    await pool.query("INSERT INTO accounts(id,email,role,status) VALUES('other','other@example.test','USER','ACTIVE')");
    await pool.query(`UPDATE ai_commerce_state SET free_model_ids='["model"]'`);
    await createPgChartRepository(driver).insert(seedChart(emptyChartRepository(),{id:otherChart,userId:'other',name:'Synthetic'}));
    const otherPreview=await sources.preview('other',[otherChart]);
    await expect(admission.admit({...request,userId:'other',key:'foreign-parent',sourceChartIds:[otherChart],previewHash:otherPreview.previewHash,parentId:parent.jobId}))
      .rejects.toMatchObject({code:'NOT_FOUND'});
    expect((await pool.query('SELECT count(*)::int AS n FROM ai_analysis_tasks')).rows[0].n).toBe(2);
  },30_000);
  it('atomic analysis admission holds source locks through commit and serializes the per-user unfinished limit',async()=>{
    const {sources,preview,request,chartId}=await analysisFixture();
    const paused=pausedTransaction('SELECT id FROM saved_charts WHERE');
    const pending=createAiAnalysisAdmission({driver:paused.driver,ledger:ledger(paused.driver),sources}).admit(request);
    const enteredOrFinished=Promise.race([paused.entered.then(()=>true),pending.then(()=>false,()=>false)]);
    try {
      expect(await enteredOrFinished).toBe(true);
      const edit=pool.query('UPDATE saved_charts SET result_json=$2::json WHERE id=$1',[chartId,'{"kind":"bazi","value":3}']);
      expect(await awaitBlockedOrCompleted(edit,'UPDATE saved_charts')).toBe('blocked');
      paused.release();
      const first=await pending;await edit;
      const task=(await pool.query('SELECT summaries_json FROM ai_analysis_tasks WHERE id=$1',[first.jobId])).rows[0];
      expect(task.summaries_json).toEqual(preview.sourceSummaries);
      expect((await sources.preview('user',[chartId])).previewHash).not.toBe(preview.previewHash);
    } finally { paused.release(); }
    const fresh=await sources.preview('user',[chartId]);
    const service=createAiAnalysisAdmission({driver,ledger:ledger(),sources});
    const results=await Promise.allSettled(['next-1','next-2'].map(key=>service.admit({...request,key,previewHash:fresh.previewHash})));
    expect(results.filter(result=>result.status==='fulfilled')).toHaveLength(1);
    expect(results.filter(result=>result.status==='rejected' && result.reason?.code==='AI_THROTTLED')).toHaveLength(1);
    expect((await pool.query('SELECT count(*)::int AS n FROM ai_calls')).rows[0].n).toBe(2);
    expect((await pool.query('SELECT count(*)::int AS n FROM ai_analysis_tasks')).rows[0].n).toBe(2);
    expect((await pool.query('SELECT reserved_units::int AS reserved FROM ai_benefit_daily_buckets')).rows[0].reserved).toBe(2);
  },30_000);
  it('ordinary reservation retries in a fresh transaction if its quota day changes while waiting on an account lock',async()=>{
    const simulated=firstAdmissionYesterday(driver),blocker=await pool.connect();
    let pending:ReturnType<ReturnType<typeof ledger>['reserve']>|undefined;
    try {
      await blocker.query('BEGIN');
      await blocker.query("SELECT id FROM accounts WHERE id='user' FOR UPDATE");
      pending=ledger(simulated.driver).reserve(input('synthetic-midnight-reservation'));
      void pending.catch(()=>undefined);
      await waitForAccountLock();
      await blocker.query('COMMIT');
      const result=await pending;
      const now=(await pool.query("SELECT (clock_timestamp() AT TIME ZONE 'Asia/Shanghai')::date::text AS day")).rows[0].day;
      expect(result).toMatchObject({quotaDay:now,replayed:false});
      expect(simulated.transactions()).toBe(2);
      expect((await pool.query('SELECT count(*)::int AS n FROM ai_calls')).rows[0].n).toBe(1);
      expect((await pool.query("SELECT count(*)::int AS n FROM ai_chat_daily_usage WHERE quota_day<(clock_timestamp() AT TIME ZONE 'Asia/Shanghai')::date")).rows[0].n).toBe(0);
      expect((await pool.query("SELECT count(*)::int AS n FROM ai_benefit_daily_buckets WHERE quota_day<(clock_timestamp() AT TIME ZONE 'Asia/Shanghai')::date")).rows[0].n).toBe(0);
      expect((await pool.query('SELECT reserved_units::int AS reserved FROM ai_benefit_daily_buckets')).rows[0].reserved).toBe(1);
    } finally {
      await blocker.query('ROLLBACK').catch(()=>undefined);
      blocker.release();
      if(pending)await Promise.allSettled([pending]);
    }
  },30_000);
  it('atomic analysis admission retries across quota-day change after a real source lock wait',async()=>{
    const {sources,preview,request,chartId}=await analysisFixture();
    const paused=pausedTransaction('SELECT id FROM saved_charts WHERE'),simulated=firstAdmissionYesterday(paused.driver);
    const pending=createAiAnalysisAdmission({driver:simulated.driver,ledger:ledger(simulated.driver),sources}).admit(request);
    let edit:Promise<unknown>|undefined;
    try {
      expect(await Promise.race([paused.entered.then(()=>true),pending.then(()=>false,()=>false)])).toBe(true);
      edit=pool.query('UPDATE saved_charts SET name=name WHERE id=$1',[chartId]);
      expect(await awaitBlockedOrCompleted(edit,'UPDATE saved_charts')).toBe('blocked');
      paused.release();
      const result=await pending;
      await edit;
      const day=(await pool.query("SELECT (clock_timestamp() AT TIME ZONE 'Asia/Shanghai')::date::text AS day")).rows[0].day;
      expect((await pool.query('SELECT quota_day::text AS day FROM ai_calls WHERE id=$1',[result.callId])).rows[0].day).toBe(day);
      expect(simulated.transactions()).toBe(2);
      expect((await pool.query('SELECT count(*)::int AS n FROM ai_calls')).rows[0].n).toBe(1);
      expect((await pool.query('SELECT count(*)::int AS n FROM ai_analysis_tasks')).rows[0].n).toBe(1);
      expect((await pool.query('SELECT count(*)::int AS n FROM ai_analysis_admissions')).rows[0].n).toBe(1);
      expect((await pool.query('SELECT summaries_json FROM ai_analysis_tasks WHERE id=$1',[result.jobId])).rows[0].summaries_json).toEqual(preview.sourceSummaries);
      expect((await pool.query("SELECT count(*)::int AS n FROM ai_chat_daily_usage WHERE quota_day<(clock_timestamp() AT TIME ZONE 'Asia/Shanghai')::date")).rows[0].n).toBe(0);
      expect((await pool.query("SELECT count(*)::int AS n FROM ai_benefit_daily_buckets WHERE quota_day<(clock_timestamp() AT TIME ZONE 'Asia/Shanghai')::date")).rows[0].n).toBe(0);
    } finally {
      paused.release();
      await Promise.allSettled(edit?[pending,edit]:[pending]);
    }
  },30_000);
  it('atomic analysis admission counts UNKNOWN against global capacity even after manual accounting settlement',async()=>{
    const {sources,request}=await analysisFixture();
    // Synthetic prior-day UNKNOWN records represent dispatches whose executors
    // have not been isolated. No real sender or provider is invoked here.
    await pool.query(`INSERT INTO accounts(id,email,role,status)
      SELECT 'unknown-owner-'||n,'unknown-'||n||'@example.test','USER','ACTIVE' FROM generate_series(1,18) AS n`);
    await pool.query(`INSERT INTO ai_chat_daily_usage(quota_day,owner_id,request_count)
      SELECT (clock_timestamp() AT TIME ZONE 'Asia/Shanghai')::date-1,'',18
      UNION ALL SELECT (clock_timestamp() AT TIME ZONE 'Asia/Shanghai')::date-1,'unknown-owner-'||n,1 FROM generate_series(1,18) AS n`);
    await pool.query(`INSERT INTO ai_calls(id,user_id,operation,idempotency_key,request_digest,model_id,route_id,mapping_id,
      quota_day,units,state,global_counted,free_counted,lease_generation,dispatched_at,consent_provider_ids)
      SELECT 'unknown-call-'||n,'unknown-owner-'||n,'analysis','synthetic-key',repeat('a',64),'model','route','mapping',
        (clock_timestamp() AT TIME ZONE 'Asia/Shanghai')::date-1,1,'UNKNOWN',true,true,1,clock_timestamp()-interval '1 day','["provider"]'::jsonb
      FROM generate_series(1,18) AS n`);
    await pool.query(`INSERT INTO ai_analysis_tasks(id,call_id,user_id,status,generation,source_ids_json,summaries_json,question,template,prompt_version)
      SELECT 'unknown-task-'||n,'unknown-call-'||n,'unknown-owner-'||n,'UNKNOWN',1,
        '["00000000-0000-4000-8000-000000000000"]'::jsonb,'[]'::jsonb,'Synthetic question','general','fixture'
      FROM generate_series(1,18) AS n`);
    const accounting=ledger(),admission=createAiAnalysisAdmission({driver,ledger:accounting,sources});
    await expect(admission.admit(request)).rejects.toMatchObject({code:'AI_THROTTLED'});
    expect((await pool.query("SELECT count(*)::int AS n FROM ai_calls WHERE user_id='user'")).rows[0].n).toBe(0);
    expect((await accounting.resolveUnknown({id:'unknown-call-1',actorId:'admin',requestId:'synthetic',key:'settle-unknown-capacity',
      reason:'Synthetic accounting review',decision:'SETTLED'})).state).toBe('SETTLED');
    expect((await pool.query("SELECT status FROM ai_analysis_tasks WHERE id='unknown-task-1'")).rows[0].status).toBe('UNKNOWN');
    await expect(admission.admit(request)).rejects.toMatchObject({code:'AI_THROTTLED'});
    expect((await pool.query('SELECT count(*)::int AS n FROM ai_analysis_tasks')).rows[0].n).toBe(18);
    expect((await pool.query("SELECT count(*)::int AS n FROM ai_calls WHERE user_id='user'")).rows[0].n).toBe(0);
    expect((await pool.query('SELECT count(*)::int AS n FROM ai_benefit_daily_buckets')).rows[0].n).toBe(0);
  },30_000);
  it('analysis running slots serialize two instances across days and retain UNKNOWN until isolation',async()=>{
    const {sources,request}=await analysisFixture();
    await pool.query(`UPDATE ai_commerce_state SET free_model_ids='["model"]';
      INSERT INTO accounts(id,email,role,status) VALUES('slot-b','slot-b@example.test','USER','ACTIVE'),('slot-c','slot-c@example.test','USER','ACTIVE')`);
    const sourceB='55555555-5555-4555-8555-555555555555',sourceC='66666666-6666-4666-8666-666666666666';
    for(const [id,owner] of [[sourceB,'slot-b'],[sourceC,'slot-c']] as const)
      await createPgChartRepository(driver).insert(seedChart(emptyChartRepository(),{id,userId:owner,name:'Synthetic'}));
    const admission=createAiAnalysisAdmission({driver,ledger:ledger(),sources});
    const first=await admission.admit(request);
    const second=await admission.admit({...request,userId:'slot-b',key:'slot-b-key',sourceChartIds:[sourceB],previewHash:(await sources.preview('slot-b',[sourceB])).previewHash});
    const third=await admission.admit({...request,userId:'slot-c',key:'slot-c-key',sourceChartIds:[sourceC],previewHash:(await sources.preview('slot-c',[sourceC])).previewHash});
    // Put one queued fixture on yesterday's real PostgreSQL quota row, so the
    // competitors cannot serialize merely on today's global counter lock.
    await pool.query(`UPDATE ai_chat_daily_usage SET request_count=request_count-1 WHERE owner_id='' AND quota_day=(clock_timestamp() AT TIME ZONE 'Asia/Shanghai')::date;
      INSERT INTO ai_chat_daily_usage(quota_day,owner_id,request_count) VALUES((clock_timestamp() AT TIME ZONE 'Asia/Shanghai')::date-1,'',1);
      UPDATE ai_chat_daily_usage SET quota_day=quota_day-1 WHERE owner_id='slot-c'`);
    await pool.query('UPDATE ai_calls SET quota_day=quota_day-1 WHERE id=$1',[third.callId]);
    const accounting=ledger(),firstLease=await accounting.claimAnalysis(first.callId,first.jobId,'slot-first',30_000);
    const paused=pausedTransaction('SELECT id,status,generation FROM ai_analysis_tasks WHERE');
    const a=ledger(paused.driver).claimAnalysis(second.callId,second.jobId,'slot-instance-a',30_000);
    let b:ReturnType<typeof accounting.claimAnalysis>|undefined;
    try {
      expect(await Promise.race([paused.entered.then(()=>true),a.then(()=>false,()=>false)])).toBe(true);
      b=ledger().claimAnalysis(third.callId,third.jobId,'slot-instance-b',30_000);
      expect(await awaitBlockedOrCompleted(b,'pg_advisory_xact_lock')).toBe('blocked');
      paused.release();
      const winner=await a;
      await expect(b).rejects.toMatchObject({code:'AI_THROTTLED'});
      expect((await pool.query("SELECT count(*)::int AS n FROM ai_analysis_tasks WHERE status='RUNNING'")).rows[0].n).toBe(2);
      // Reclaiming the same unsent RUNNING task replaces its lease and does not
      // consume a third slot; an old generation must not dispatch.
      await pool.query("UPDATE ai_calls SET lease_until=clock_timestamp()-interval '1 second' WHERE id=$1",[second.callId]);
      const replacement=await accounting.claimAnalysis(second.callId,second.jobId,'slot-replacement',30_000);
      expect(replacement.generation).toBe(winner.generation+1);
      await expect(accounting.dispatch(second.callId,winner.owner,winner.generation)).rejects.toMatchObject({code:'CONFLICT'});
      expect((await accounting.dispatch(first.callId,firstLease.owner,firstLease.generation)).maySend).toBe(true);
      await accounting.markAnalysisUnknown(first.callId,first.jobId,firstLease.owner,firstLease.generation);
      await accounting.resolveUnknown({id:first.callId,actorId:'admin',requestId:'synthetic',key:'slot-unknown-settle',
        reason:'Synthetic accounting review',decision:'SETTLED'});
      await expect(accounting.claimAnalysis(third.callId,third.jobId,'slot-instance-b',30_000)).rejects.toMatchObject({code:'AI_THROTTLED'});
      expect((await accounting.dispatch(second.callId,replacement.owner,replacement.generation)).maySend).toBe(true);
      await accounting.markOutputStarted(second.callId,replacement.owner,replacement.generation);
      await accounting.settleAnalysis(second.callId,second.jobId,replacement.owner,replacement.generation,'Synthetic result');
      expect(await accounting.claimAnalysis(third.callId,third.jobId,'slot-instance-b',30_000)).toMatchObject({callId:third.callId});
      expect((await pool.query("SELECT count(*)::int AS n FROM ai_analysis_tasks WHERE status IN ('RUNNING','UNKNOWN')")).rows[0].n).toBe(2);
    } finally {
      paused.release();
      await Promise.allSettled(b?[a,b]:[a]);
    }
  },30_000);
  it('atomic analysis outcome releases a proven no-output failure with its task and preserves sent global counts',async()=>{
    const {sources,request}=await analysisFixture(),accounting=ledger();
    const admission=createAiAnalysisAdmission({driver,ledger:accounting,sources});
    const first=await admission.admit(request);
    const lease=await accounting.claimAnalysis(first.callId,first.jobId,'worker-a',30_000);
    expect(await accounting.failAnalysis(first.callId,first.jobId,lease.owner,lease.generation,'AI_UNAVAILABLE'))
      .toMatchObject({id:first.callId,state:'RELEASED'});
    expect((await pool.query('SELECT status,error_code FROM ai_analysis_tasks WHERE id=$1',[first.jobId])).rows[0])
      .toEqual({status:'FAILED',error_code:'AI_UNAVAILABLE'});
    expect((await pool.query('SELECT reserved_units::int AS reserved,settled_units::int AS settled FROM ai_benefit_daily_buckets')).rows[0])
      .toEqual({reserved:0,settled:0});
    expect((await pool.query("SELECT count(*)::int AS n FROM ai_chat_daily_usage WHERE owner_id='' ")).rows[0].n).toBe(0);
    expect(await accounting.failAnalysis(first.callId,first.jobId,lease.owner,lease.generation,'AI_UNAVAILABLE')).toMatchObject({state:'RELEASED'});
    await expect(accounting.failAnalysis(first.callId,first.jobId,lease.owner,lease.generation,'arbitrary-input' as never))
      .rejects.toMatchObject({code:'INVALID_INPUT'});
    await expect(accounting.failAnalysis(first.callId,first.jobId,lease.owner,lease.generation,'AI_PROVIDER_ERROR')).rejects.toMatchObject({code:'CONFLICT'});
    await expect(accounting.failAnalysis(first.callId,first.jobId,'other-worker',lease.generation,'AI_UNAVAILABLE')).rejects.toMatchObject({code:'CONFLICT'});
    expect(await admission.admit(request)).toMatchObject({jobId:first.jobId,status:'FAILED',replayed:true});
    const second=await admission.admit({...request,key:'sent-failure'});
    const sent=await accounting.claimAnalysis(second.callId,second.jobId,'worker-b',30_000);
    expect((await accounting.dispatch(second.callId,sent.owner,sent.generation)).maySend).toBe(true);
    // Synthetic decision only: the trusted caller has not entered a sender and
    // ends its path. This does not isolate a different paused executor or prove
    // that an ambiguous prior network attempt produced no output.
    expect(await accounting.failAnalysis(second.callId,second.jobId,sent.owner,sent.generation,'AI_PROVIDER_ERROR'))
      .toMatchObject({state:'RELEASED'});
    expect((await pool.query("SELECT request_count FROM ai_chat_daily_usage WHERE owner_id='' ")).rows[0].request_count).toBe(1);
    expect((await pool.query('SELECT reserved_units::int AS reserved FROM ai_benefit_daily_buckets')).rows[0].reserved).toBe(0);
  },30_000);
  it('atomic analysis outcome keeps ambiguous dispatched work UNKNOWN and reserved',async()=>{
    const {sources,request}=await analysisFixture(),accounting=ledger();
    const admission=createAiAnalysisAdmission({driver,ledger:accounting,sources});
    const task=await admission.admit(request),lease=await accounting.claimAnalysis(task.callId,task.jobId,'worker-a',30_000);
    expect((await accounting.dispatch(task.callId,lease.owner,lease.generation)).maySend).toBe(true);
    await accounting.markOutputStarted(task.callId,lease.owner,lease.generation);
    await expect(accounting.failAnalysis(task.callId,task.jobId,lease.owner,lease.generation,'AI_UNAVAILABLE')).rejects.toMatchObject({code:'CONFLICT'});
    expect(await accounting.markAnalysisUnknown(task.callId,task.jobId,lease.owner,lease.generation)).toMatchObject({state:'UNKNOWN'});
    expect((await pool.query('SELECT status,error_code FROM ai_analysis_tasks WHERE id=$1',[task.jobId])).rows[0])
      .toEqual({status:'UNKNOWN',error_code:'AI_OUTCOME_UNKNOWN'});
    expect((await pool.query('SELECT reserved_units::int AS reserved,settled_units::int AS settled FROM ai_benefit_daily_buckets')).rows[0])
      .toEqual({reserved:1,settled:0});
    expect(await accounting.markAnalysisUnknown(task.callId,task.jobId,lease.owner,lease.generation)).toMatchObject({state:'UNKNOWN'});
    await expect(accounting.markAnalysisUnknown(task.callId,task.jobId,'other-worker',lease.generation)).rejects.toMatchObject({code:'CONFLICT'});
    await expect(accounting.failAnalysis(task.callId,task.jobId,lease.owner,lease.generation,'AI_UNAVAILABLE')).rejects.toMatchObject({code:'CONFLICT'});
    expect(await admission.admit(request)).toMatchObject({jobId:task.jobId,status:'UNKNOWN',replayed:true});
    await expect(accounting.resolveUnknown({id:task.callId,actorId:'admin',requestId:'synthetic',key:'no-fence',reason:'No egress proof',decision:'RELEASED'}))
      .rejects.toMatchObject({code:'CONFLICT'});
  },30_000);
  it('atomic analysis outcome rolls back together and refuses an expired executor',async()=>{
    const {sources,request}=await analysisFixture(),accounting=ledger();
    const task=await createAiAnalysisAdmission({driver,ledger:accounting,sources}).admit(request);
    const lease=await accounting.claimAnalysis(task.callId,task.jobId,'worker-a',30_000);
    expect((await accounting.dispatch(task.callId,lease.owner,lease.generation)).maySend).toBe(true);
    const faulty:PgTransactionalDriver={query:q=>driver.query(q),withTransaction:<T>(work:(tx:PgDriver)=>Promise<T>)=>driver.withTransaction(tx=>work({query:q=>
      q.text.includes('INSERT INTO ai_call_events')?Promise.reject(new Error('synthetic event storage failure')):tx.query(q)}))};
    await expect(ledger(faulty).markAnalysisUnknown(task.callId,task.jobId,lease.owner,lease.generation)).rejects.toThrow();
    expect((await pool.query('SELECT status FROM ai_analysis_tasks WHERE id=$1',[task.jobId])).rows[0].status).toBe('RUNNING');
    expect((await pool.query('SELECT state FROM ai_calls WHERE id=$1',[task.callId])).rows[0].state).toBe('DISPATCHED');
    await pool.query("UPDATE ai_calls SET lease_until=clock_timestamp()-interval '1 second' WHERE id=$1",[task.callId]);
    await expect(accounting.markAnalysisUnknown(task.callId,task.jobId,lease.owner,lease.generation)).rejects.toMatchObject({code:'CONFLICT'});
    expect((await pool.query('SELECT status FROM ai_analysis_tasks WHERE id=$1',[task.jobId])).rows[0].status).toBe('RUNNING');
    expect((await accounting.recoverExpired(task.callId)).state).toBe('UNKNOWN');
    expect((await pool.query('SELECT status FROM ai_analysis_tasks WHERE id=$1',[task.jobId])).rows[0].status).toBe('UNKNOWN');
    expect((await pool.query('SELECT reserved_units::int AS reserved FROM ai_benefit_daily_buckets')).rows[0].reserved).toBe(1);
  },30_000);
  it('tells a trusted transaction whether reservation was created or replayed',async()=>{
    const request=input('reservation-replay-flag');
    const first=await ledger().reserve({...request,operation:'analysis'});
    const replay=await ledger().reserve({...request,operation:'analysis'});
    expect(first).toMatchObject({replayed:false});
    expect(replay).toMatchObject({id:first.id,replayed:true});
    expect((await pool.query('SELECT count(*)::int AS n FROM ai_calls')).rows[0].n).toBe(1);
  });
  it('admin usage returns the actual bound price version and source without inventing a missing price',async()=>{
    const unpriced=await ledger().reserve(input('unpriced-provenance'));
    await pool.query(`INSERT INTO ai_channel_price_versions(id,mapping_id,version,effective_at,currency,input_per_million,output_per_million,source)
      VALUES('price-v1','mapping',1,clock_timestamp()-interval '2 hours','CNY',1,2,'Synthetic source one')`);
    const old=await ledger().reserve(input('old-provenance'));
    await pool.query(`INSERT INTO ai_channel_price_versions(id,mapping_id,version,effective_at,currency,input_per_million,output_per_million,source)
      VALUES('price-v2','mapping',2,clock_timestamp()-interval '1 hour','CNY',3,4,'Synthetic source two')`);
    const current=await ledger().reserve(input('new-provenance'));
    const views=usageModule.createAiUsageViews({driver}),admin=await views.admin({limit:20});
    expect(admin.items.find(row=>row.id===unpriced.id)).toMatchObject({priceVersionId:null,priceSource:null,estimatedCost:null});
    expect(admin.items.find(row=>row.id===old.id)).toMatchObject({priceVersionId:'price-v1',priceSource:'Synthetic source one',estimatedCost:null});
    expect(admin.items.find(row=>row.id===current.id)).toMatchObject({priceVersionId:'price-v2',priceSource:'Synthetic source two',estimatedCost:null});
    const user=await views.user('user',{limit:20});
    for(const row of user.items){expect(row).not.toHaveProperty('priceVersionId');expect(row).not.toHaveProperty('priceSource');}
  },30_000);
  it('paginates redacted owner and administrator usage with isolated currency totals',async()=>{
    const factory=(usageModule as unknown as {createAiUsageViews:(options:{driver:PgTransactionalDriver})=>{
      user:(id:string,filter:Record<string,unknown>)=>Promise<any>;admin:(filter:Record<string,unknown>)=>Promise<any>;
    }}).createAiUsageViews;
    const view=factory({driver});
    const a=await ledger().reserve(input('usage-a'));
    const b=await ledger().reserve(input('usage-b'));
    await pool.query("UPDATE ai_calls SET created_at='2026-11-13T00:00:00.123456Z',estimated_cost=NULL WHERE id=$1",[a.id]);
    await pool.query("UPDATE ai_calls SET created_at='2026-11-12T00:00:00.123456Z' WHERE id=$1",[b.id]);
    const first=await view.user('user',{limit:1});
    expect(first.items).toHaveLength(1);expect(first.items[0].id).toBe(a.id);expect(first.nextCursor).toBeTruthy();
    expect(first.items[0]).toMatchObject({modelId:'model',state:'RESERVED',inputTokens:null,outputTokens:null,estimatedCost:null,currency:null});
    expect(JSON.stringify(first)).not.toMatch(/requestDigest|idempotencyKey|consent|ciphertext|apiKey|secret|synthetic-consent/i);
    expect((await view.user('user',{limit:1,after:first.nextCursor})).items[0].id).toBe(b.id);
    expect((await view.user('other',{limit:20})).items).toEqual([]);
    const filtered=await view.admin({userId:'user',modelId:'model',providerId:'provider',state:'RESERVED',limit:20});
    expect(filtered.items).toHaveLength(2);
    expect(filtered.summary).toEqual({unknownCalls:2,currencies:[]});
  });
  it('sums only known fixed-point costs within each currency and validates filters',async()=>{
    const view=usageModule.createAiUsageViews({driver});
    await pool.query(`INSERT INTO ai_channel_price_versions(id,mapping_id,version,effective_at,currency,input_per_million,output_per_million,source)
      VALUES('price-cny','mapping',1,now()-interval '2 hours','CNY',1,2,'synthetic');`);
    const a=await ledger().reserve(input('cost-a')),b=await ledger().reserve(input('cost-b'));
    await pool.query(`INSERT INTO ai_channel_price_versions(id,mapping_id,version,effective_at,currency,input_per_million,output_per_million,source)
      VALUES('price-usd','mapping',2,now()-interval '1 hour','USD',1,2,'synthetic')`);
    const c=await ledger().reserve(input('cost-c'));
    await pool.query("UPDATE ai_calls SET input_tokens=1,output_tokens=2,estimated_cost='0.100000000001',cost_currency='CNY' WHERE id=$1",[a.id]);
    await pool.query("UPDATE ai_calls SET input_tokens=3,output_tokens=4,estimated_cost='0.200000000002',cost_currency='CNY' WHERE id=$1",[b.id]);
    await pool.query("UPDATE ai_calls SET input_tokens=5,output_tokens=6,estimated_cost='1.000000000001',cost_currency='USD' WHERE id=$1",[c.id]);
    const result=await view.admin({limit:1});
    expect(result.items).toHaveLength(1);
    expect(result.summary).toEqual({unknownCalls:0,currencies:[
      {currency:'CNY',estimatedCost:'0.300000000003',calls:2},
      {currency:'USD',estimatedCost:'1.000000000001',calls:1},
    ]});
    await expect(view.admin({state:'MADE_UP'})).rejects.toMatchObject({code:'INVALID_INPUT'});
    await expect(view.admin({from:'2026-02-30T00:00:00Z'})).rejects.toMatchObject({code:'INVALID_INPUT'});
    await expect(view.admin({from:'2026-11-13T00:00:00.000001Z',to:'2026-11-13T00:00:00Z'})).rejects.toMatchObject({code:'INVALID_INPUT'});
    await expect(view.admin({from:'2026-11-13T00:00:00.1Z',to:'2026-11-13T00:00:00.100000Z'})).rejects.toMatchObject({code:'INVALID_INPUT'});
    await expect(view.admin({from:'2026-11-13T00:00:00Z',to:'2026-11-13T00:00:00.000001Z'})).resolves.toMatchObject({items:[]});
    await expect(view.user('user',{userId:'other'})).rejects.toMatchObject({code:'INVALID_INPUT'});
  });
  it('never permits a released UNKNOWN via the administrator facade without an egress fence',async()=>{
    const call=await ledger().reserve(input('admin-facade')),lease=await ledger().claim(call.id,'worker',30_000);
    await ledger().dispatch(call.id,lease.owner,lease.generation);await ledger().markUnknown(call.id,lease.owner,lease.generation);
    const factory=(usageModule as unknown as {createAiUsageAdmin:(options:{driver:PgTransactionalDriver;secret:string})=>{
      resolve:(id:string,body:unknown,ctx:{userId:string;requestId:string;idempotencyKey:string})=>Promise<any>;
    }}).createAiUsageAdmin;
    const admin=factory({driver,secret}),ctx={userId:'admin',requestId:'synthetic',idempotencyKey:'resolve-facade'};
    await expect(admin.resolve(call.id,{decision:'RELEASED',reason:'No isolated egress'},ctx)).rejects.toMatchObject({code:'CONFLICT'});
    expect((await pool.query('SELECT state FROM ai_calls WHERE id=$1',[call.id])).rows[0].state).toBe('UNKNOWN');
    await expect(admin.resolve(call.id,{decision:'SETTLED',reason:'Verified review'},ctx)).resolves.toMatchObject({id:call.id,state:'SETTLED'});
    await expect(admin.resolve(call.id,{decision:'SETTLED',reason:'Verified review'},ctx)).resolves.toMatchObject({id:call.id,state:'SETTLED'});
    await expect(admin.resolve(call.id,{decision:'SETTLED',reason:'Different review'},ctx)).rejects.toMatchObject({code:'CONFLICT'});
    expect((await pool.query("SELECT count(*)::int AS n FROM admin_audit_events WHERE action='AI_CALL_UNKNOWN_RESOLVED'")).rows[0].n).toBe(1);
  });
  it('lists only actual free or owned paid models with current daily units',async()=>{
    const service=createAiUserModels({driver});
    const paid=await service.list('user',{});
    expect(paid.items).toHaveLength(1);
    expect(paid.items[0]).toMatchObject({id:'model',displayName:'Model',supportsChat:true,supportsAnalysis:true,freeAllowed:false,
      freeDailyLimit:10,freeUsed:0,benefits:[{benefitId:'benefit',unitsRequired:1,remainingUnits:3}]});
    await ledger().reserve(input('used-paid'));
    const next=await service.list('user',{});
    expect(next.items[0]).toMatchObject({benefits:[{benefitId:'benefit',unitsRequired:1,remainingUnits:2}]});
    await pool.query("UPDATE ai_commerce_state SET free_model_ids='[\"model\"]',free_daily_limit=1");
    const free=await service.list('user',{});
    expect(free.items[0]).toMatchObject({freeAllowed:true,freeDailyLimit:1,freeUsed:0});
    await expect(service.list('admin',{})).resolves.toMatchObject({items:[{id:'model',benefits:[]}]});
    await pool.query("UPDATE admin_ai_provider_snapshots SET expires_at=now()-interval '1 second'");
    expect((await service.list('user',{})).items).toEqual([]);
  });
  it('never spends a paid benefit for a legacy free-only admission', async () => {
    await pool.query("UPDATE ai_commerce_state SET free_model_ids='[\"model\"]',free_daily_limit=1");
    await pool.query("INSERT INTO ai_chat_daily_usage VALUES ((clock_timestamp() AT TIME ZONE 'Asia/Shanghai')::date,'user',1)");
    const service=legacyLedger();
    expect(service.reserveLegacy).toBeTypeOf('function');
    await expect(service.reserveLegacy(legacyInput('legacy-exhausted'))).rejects.toMatchObject({code:'AI_DAILY_QUOTA_EXCEEDED'});
    expect((await pool.query('SELECT count(*)::int AS n FROM ai_benefit_daily_buckets')).rows[0].n).toBe(0);
    expect((await pool.query('SELECT count(*)::int AS n FROM ai_calls')).rows[0].n).toBe(0);
  });
  it('serializes free-only admissions, binds their mode to replay, and never debits a paid pool', async () => {
    await pool.query("UPDATE ai_commerce_state SET free_model_ids='[\"model\"]',free_daily_limit=1");
    const service=legacyLedger();
    const requests=Array.from({length:4},(_,i)=>legacyInput(`legacy-${i}`));
    const attempts=await Promise.allSettled(requests.map(item=>service.reserveLegacy(item)));
    const admitted=attempts.flatMap((result,index)=>result.status==='fulfilled'?[{call:result.value,item:requests[index]!}]:[]);
    expect(admitted).toHaveLength(1);
    const first=admitted[0]!;
    expect(first.call.poolId).toBeNull();
    expect((await service.reserveLegacy(first.item)).id).toBe(first.call.id);
    await expect(service.reserveLegacy({...first.item,requestDigest:'b'.repeat(64)})).rejects.toMatchObject({code:'CONFLICT'});
    await expect(service.reserve({...first.item,consentToken:'synthetic-consent'})).rejects.toMatchObject({code:'CONFLICT'});
    expect((await pool.query('SELECT admission_mode,benefit_id FROM ai_calls')).rows).toEqual([{admission_mode:'V1_CHAT',benefit_id:null}]);
    expect((await pool.query('SELECT count(*)::int AS n FROM ai_benefit_daily_buckets')).rows[0].n).toBe(0);
  }, 30_000);
  it('preserves a legacy chat attempt while releasing an unsent v2 reservation on the original day', async () => {
    await pool.query("UPDATE ai_commerce_state SET free_model_ids='[\"model\"]',free_daily_limit=5");
    const service=legacyLedger();
    const old=await service.reserveLegacy(legacyInput('old-attempt'));
    const modern=await service.reserve(input('new-reservation'));
    await pool.query('UPDATE ai_calls SET quota_day=quota_day-1 WHERE id IN ($1,$2)',[old.id,modern.id]);
    await pool.query('UPDATE ai_chat_daily_usage SET quota_day=quota_day-1');
    await service.cancelUnsent(old.id,'user');
    expect((await pool.query('SELECT owner_id,request_count FROM ai_chat_daily_usage ORDER BY owner_id')).rows)
      .toEqual([{owner_id:'',request_count:2},{owner_id:'user',request_count:2}]);
    await service.cancelUnsent(modern.id,'user');
    expect((await pool.query('SELECT owner_id,request_count FROM ai_chat_daily_usage ORDER BY owner_id')).rows)
      .toEqual([{owner_id:'',request_count:1},{owner_id:'user',request_count:1}]);
    expect((await pool.query('SELECT DISTINCT quota_day::text AS day FROM ai_chat_daily_usage')).rows[0].day).not.toBe(old.quotaDay);
  });
  it('atomically stops a queued durable analysis before releasing its expired unclaimed reservation', async () => {
    const service=ledger();
    const call=await service.reserve({...input('queued-analysis'),operation:'analysis'});
    await pool.query(`INSERT INTO ai_analysis_tasks(id,call_id,user_id,source_ids_json,summaries_json,question,template,prompt_version)
      VALUES('job',$1,'user','["chart"]','[]','question','general','v1')`,[call.id]);
    await pool.query("UPDATE ai_calls SET created_at=clock_timestamp()-interval '2 minutes' WHERE id=$1",[call.id]);
    expect((await service.recoverExpired(call.id)).state).toBe('RELEASED');
    expect((await pool.query("SELECT status,generation::int,error_code FROM ai_analysis_tasks WHERE id='job'")).rows)
      .toEqual([{status:'FAILED',generation:1,error_code:'AI_RESERVATION_EXPIRED'}]);
    await expect(service.claim(call.id,'late-worker',30_000)).rejects.toMatchObject({code:'CONFLICT'});
    expect((await pool.query('SELECT reserved_units::int FROM ai_benefit_daily_buckets')).rows[0].reserved_units).toBe(0);
  });
  it('refuses recovery of inconsistent dispatched analysis task status or generation', async () => {
    const service=ledger();
    const call=await service.reserve({...input('inconsistent-recovery'),operation:'analysis'});
    await pool.query(`INSERT INTO ai_analysis_tasks(id,call_id,user_id,status,generation,source_ids_json,summaries_json,question,template,prompt_version)
      VALUES('inconsistent-job',$1,'user','QUEUED',1,'["chart"]','[]','question','general','v1')`,[call.id]);
    // Deliberately corrupt only this isolated fixture; no sender was created.
    await pool.query(`UPDATE ai_calls SET state='DISPATCHED',dispatched_at=clock_timestamp(),lease_generation=1,
      lease_owner='synthetic-worker',lease_until=clock_timestamp()-interval '1 second' WHERE id=$1`,[call.id]);
    const before=(await pool.query('SELECT count(*)::int AS n FROM ai_call_events WHERE call_id=$1',[call.id])).rows[0].n;
    await expect(service.recoverExpired(call.id)).rejects.toMatchObject({code:'CONFLICT'});
    expect((await pool.query(`SELECT c.state,c.lease_generation::int,t.status,t.generation::int FROM ai_calls c
      JOIN ai_analysis_tasks t ON t.call_id=c.id WHERE c.id=$1`,[call.id])).rows).toEqual([{state:'DISPATCHED',lease_generation:1,status:'QUEUED',generation:1}]);
    expect((await pool.query('SELECT reserved_units::int AS reserved FROM ai_benefit_daily_buckets')).rows[0].reserved).toBe(1);
    expect((await pool.query('SELECT count(*)::int AS n FROM ai_call_events WHERE call_id=$1',[call.id])).rows[0].n).toBe(before);
    await pool.query("UPDATE ai_analysis_tasks SET status='RUNNING',generation=2 WHERE id='inconsistent-job'");
    await expect(service.recoverExpired(call.id)).rejects.toMatchObject({code:'CONFLICT'});
    expect((await pool.query("SELECT status,generation::int FROM ai_analysis_tasks WHERE id='inconsistent-job'")).rows)
      .toEqual([{status:'RUNNING',generation:2}]);
    expect((await pool.query('SELECT state FROM ai_calls WHERE id=$1',[call.id])).rows[0].state).toBe('DISPATCHED');
    expect((await pool.query('SELECT reserved_units::int AS reserved FROM ai_benefit_daily_buckets')).rows[0].reserved).toBe(1);
  });
  it('refuses a generic lease that would bypass durable task ownership', async () => {
    const service=ledger();
    const call=await service.reserve({...input('guarded-lease'),operation:'analysis'});
    await pool.query(`INSERT INTO ai_analysis_tasks(id,call_id,user_id,source_ids_json,summaries_json,question,template,prompt_version)
      VALUES('job',$1,'user','["chart"]','[]','question','general','v1')`,[call.id]);
    await expect(service.claim(call.id,'ordinary-worker',30_000)).rejects.toMatchObject({code:'CONFLICT'});
    expect((await pool.query('SELECT lease_owner,lease_generation::int FROM ai_calls WHERE id=$1',[call.id])).rows)
      .toEqual([{lease_owner:null,lease_generation:0}]);
    expect((await pool.query("SELECT status,generation::int FROM ai_analysis_tasks WHERE id='job'")).rows)
      .toEqual([{status:'QUEUED',generation:0}]);
  });
  it('rolls back task invalidation and quota release with its caller transaction', async () => {
    const service=ledger();
    const call=await service.reserve({...input('rollback-recovery'),operation:'analysis'});
    await pool.query(`INSERT INTO ai_analysis_tasks(id,call_id,user_id,source_ids_json,summaries_json,question,template,prompt_version)
      VALUES('job',$1,'user','["chart"]','[]','question','general','v1')`,[call.id]);
    await pool.query("UPDATE ai_calls SET created_at=clock_timestamp()-interval '2 minutes' WHERE id=$1",[call.id]);
    await expect(driver.withTransaction(async tx=>{
      await service.recoverExpiredInTransaction(tx,call.id);
      throw new Error('synthetic rollback');
    })).rejects.toThrow('synthetic rollback');
    expect((await pool.query('SELECT state FROM ai_calls WHERE id=$1',[call.id])).rows).toEqual([{state:'RESERVED'}]);
    expect((await pool.query("SELECT status,generation::int FROM ai_analysis_tasks WHERE id='job'")).rows).toEqual([{status:'QUEUED',generation:0}]);
    expect((await pool.query('SELECT reserved_units::int FROM ai_benefit_daily_buckets')).rows[0].reserved_units).toBe(1);
  });
  it('coordinates durable task claiming with recovery across two instances', async () => {
    const first=ledger(),second=ledger();
    const call=await first.reserve({...input('race-recovery'),operation:'analysis'});
    await pool.query(`INSERT INTO ai_analysis_tasks(id,call_id,user_id,source_ids_json,summaries_json,question,template,prompt_version)
      VALUES('job',$1,'user','["chart"]','[]','question','general','v1')`,[call.id]);
    await pool.query("UPDATE ai_calls SET created_at=clock_timestamp()-interval '2 minutes' WHERE id=$1",[call.id]);
    const worker=first as typeof first & {claimAnalysis(id:string,jobId:string,owner:string,ms:number):ReturnType<typeof first.claim>};
    expect(worker.claimAnalysis).toBeTypeOf('function');
    const [claimed,recovered]=await Promise.allSettled([worker.claimAnalysis(call.id,'job','worker',30_000),second.recoverExpired(call.id)]);
    expect([claimed,recovered].filter(result=>result.status==='fulfilled')).toHaveLength(1);
    const state=(await pool.query(`SELECT c.state,c.lease_generation::int,t.status,t.generation::int FROM ai_calls c
      JOIN ai_analysis_tasks t ON t.call_id=c.id WHERE c.id=$1`,[call.id])).rows[0];
    if(claimed.status==='fulfilled') {
      expect(state).toEqual({state:'RESERVED',lease_generation:claimed.value.generation,status:'RUNNING',generation:claimed.value.generation});
      expect(recovered.status).toBe('rejected');
    } else {
      expect(recovered.status).toBe('fulfilled');
      expect(state).toEqual({state:'RELEASED',lease_generation:1,status:'FAILED',generation:1});
    }
  }, 30_000);
  it('does not dispatch after a durable task generation has been invalidated', async () => {
    const service=ledger();
    const call=await service.reserve({...input('stale-job'),operation:'analysis'});
    await pool.query(`INSERT INTO ai_analysis_tasks(id,call_id,user_id,source_ids_json,summaries_json,question,template,prompt_version)
      VALUES('job',$1,'user','["chart"]','[]','question','general','v1')`,[call.id]);
    const lease=await service.claimAnalysis(call.id,'job','worker',30_000);
    await pool.query("UPDATE ai_analysis_tasks SET status='CANCELLED',generation=generation+1 WHERE id='job'");
    await expect(service.dispatch(call.id,'worker',lease.generation)).rejects.toMatchObject({code:'CONFLICT'});
    expect((await pool.query('SELECT state,dispatched_at FROM ai_calls WHERE id=$1',[call.id])).rows)
      .toEqual([{state:'RESERVED',dispatched_at:null}]);
  });
  it('atomically fails a durable task when dispatch rejects its expired entitlement', async () => {
    const service=ledger();
    const call=await service.reserve({...input('expired-durable-job'),operation:'analysis'});
    await pool.query(`INSERT INTO ai_analysis_tasks(id,call_id,user_id,source_ids_json,summaries_json,question,template,prompt_version)
      VALUES('job',$1,'user','["chart"]','[]','question','general','v1')`,[call.id]);
    const lease=await service.claimAnalysis(call.id,'job','worker',30_000);
    await pool.query("UPDATE entitlements SET expires_at=clock_timestamp()-interval '1 second' WHERE id='entitlement'");
    expect(await service.dispatch(call.id,'worker',lease.generation)).toMatchObject({state:'RELEASED',maySend:false});
    expect((await pool.query("SELECT status,error_code,finished_at IS NOT NULL AS finished FROM ai_analysis_tasks WHERE id='job'")).rows)
      .toEqual([{status:'FAILED',error_code:'AI_DISPATCH_UNAVAILABLE',finished:true}]);
    expect((await pool.query('SELECT reserved_units::int FROM ai_benefit_daily_buckets')).rows[0].reserved_units).toBe(0);
  });
  it('keeps a dispatched task reserved when a paused sender races an operator release', async () => {
    const service=ledger();
    const call=await service.reserve({...input('paused-send'),operation:'analysis'});
    await pool.query(`INSERT INTO ai_analysis_tasks(id,call_id,user_id,source_ids_json,summaries_json,question,template,prompt_version)
      VALUES('job',$1,'user','["chart"]','[]','question','general','v1')`,[call.id]);
    const lease=await service.claimAnalysis(call.id,'job','worker',30_000);
    const sendRight=await service.dispatch(call.id,'worker',lease.generation);
    expect(sendRight.maySend).toBe(true);
    await pool.query("UPDATE ai_calls SET lease_until=clock_timestamp()-interval '1 second' WHERE id=$1",[call.id]);
    const [recovered,released]=await Promise.allSettled([
      service.recoverExpired(call.id),
      service.resolveUnknown({id:call.id,actorId:'admin',requestId:'fixture',key:'operator-release',reason:'synthetic investigation',decision:'RELEASED'}),
    ]);
    expect(recovered).toMatchObject({status:'fulfilled',value:{state:'UNKNOWN'}});
    expect(released).toMatchObject({status:'rejected',reason:{code:'CONFLICT'}});
    expect((await pool.query('SELECT state FROM ai_calls WHERE id=$1',[call.id])).rows).toEqual([{state:'UNKNOWN'}]);
    expect((await pool.query("SELECT status FROM ai_analysis_tasks WHERE id='job'")).rows).toEqual([{status:'UNKNOWN'}]);
    expect((await pool.query('SELECT reserved_units::int,settled_units::int FROM ai_benefit_daily_buckets')).rows)
      .toEqual([{reserved_units:1,settled_units:0}]);
    // The earlier send right cannot be revoked by a database lock or lease;
    // no network send is performed by this fixture.
    expect(sendRight.maySend).toBe(true);
  }, 30_000);
  it('cancels an owner’s queued durable job and its reservation in one transaction', async () => {
    const service=ledger();
    const call=await service.reserve({...input('cancel-job'),operation:'analysis'});
    await pool.query(`INSERT INTO ai_analysis_tasks(id,call_id,user_id,source_ids_json,summaries_json,question,template,prompt_version)
      VALUES('job',$1,'user','["chart"]','[]','question','general','v1')`,[call.id]);
    await expect(service.cancelUnsent(call.id,'other')).rejects.toMatchObject({code:'NOT_FOUND'});
    expect((await service.cancelUnsent(call.id,'user')).state).toBe('RELEASED');
    expect((await pool.query("SELECT status,generation::int FROM ai_analysis_tasks WHERE id='job'")).rows)
      .toEqual([{status:'CANCELLED',generation:1}]);
    expect((await pool.query('SELECT reserved_units::int FROM ai_benefit_daily_buckets')).rows[0].reserved_units).toBe(0);
    await expect(service.claimAnalysis(call.id,'job','worker',30_000)).rejects.toMatchObject({code:'CONFLICT'});
  });
  it('settles a durable task and its actual output with the same transaction', async () => {
    const service=ledger();
    const call=await service.reserve({...input('complete-job'),operation:'analysis'});
    await pool.query(`INSERT INTO ai_analysis_tasks(id,call_id,user_id,source_ids_json,summaries_json,question,template,prompt_version)
      VALUES('job',$1,'user','["chart"]','[]','question','general','v1')`,[call.id]);
    const lease=await service.claimAnalysis(call.id,'job','worker',30_000);
    expect((await service.dispatch(call.id,'worker',lease.generation)).maySend).toBe(true);
    await service.markOutputStarted(call.id,'worker',lease.generation);
    const worker=service as typeof service & {settleAnalysis(id:string,jobId:string,owner:string,generation:number,output:string):ReturnType<typeof service.settle>};
    expect(worker.settleAnalysis).toBeTypeOf('function');
    expect(await worker.settleAnalysis(call.id,'job','worker',lease.generation,'validated synthetic output')).toMatchObject({state:'SETTLED'});
    expect((await pool.query("SELECT status,output,generation::int FROM ai_analysis_tasks WHERE id='job'")).rows)
      .toEqual([{status:'SUCCEEDED',output:'validated synthetic output',generation:lease.generation}]);
    expect((await pool.query('SELECT reserved_units::int,settled_units::int FROM ai_benefit_daily_buckets')).rows)
      .toEqual([{reserved_units:0,settled_units:1}]);
    await expect(worker.settleAnalysis(call.id,'job','worker',lease.generation,'changed')).rejects.toMatchObject({code:'CONFLICT'});
  });
  it('pins the dispatched provider to the activation-time legacy recipient baseline', async () => {
    await pool.query("UPDATE ai_commerce_state SET free_model_ids='[\"model\"]'");
    await pool.query(`INSERT INTO admin_ai_providers(id,name) VALUES('provider-b','Provider B');
      INSERT INTO admin_ai_provider_connections(id,provider_id,revision,display_name,base_url,token_field,timeout_ms,encryption_key_id,nonce,ciphertext,tag)
        VALUES('connection-b','provider-b',1,'B','https://fixture-b.invalid','max_tokens',1000,'fixture','fixture','fixture','fixture');
      INSERT INTO ai_route_mappings(id,route_id,connection_id,upstream_model_id,enabled,priority,weight)
        VALUES('mapping-b','route','connection-b','upstream-b',true,2,1);
      INSERT INTO admin_ai_provider_snapshots(id,connection_id,models,fetched_at,expires_at)
        VALUES('catalog-b','connection-b','["upstream-b"]',now()-interval '1 minute',now()+interval '1 day')`);
    const routeB=async()=>({routeId:'route',mappingId:'mapping-b',providerIds:['provider','provider-b']});
    const unsafe=createAiUsageLedger({driver,secret,unclaimedReservationTtlMs:60_000,resolveRoute:route,validateDispatch,
      resolveLegacyRoute:routeB,validateLegacyDispatch:async()=>true});
    await expect(unsafe.reserveLegacy(legacyInput('unproven'))).rejects.toMatchObject({code:'AI_MODEL_NOT_ALLOWED'});
    expect((await pool.query('SELECT count(*)::int AS n FROM ai_calls')).rows[0].n).toBe(0);
  });
  it('admits exactly three simultaneous paid calls against three units', async () => {
    const results = await Promise.allSettled(Array.from({length:10},()=>ledger().reserve(input())));
    expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(3);
    expect(results.filter(r=>r.status==='rejected')).toHaveLength(7);
    const bucket = await pool.query('SELECT reserved_units::int AS reserved,settled_units::int AS settled FROM ai_benefit_daily_buckets');
    expect(bucket.rows).toEqual([{reserved:3,settled:0}]);
    const global = await pool.query("SELECT request_count FROM ai_chat_daily_usage WHERE owner_id=''");
    expect(global.rows).toEqual([{request_count:3}]);
  }, 30_000);
  it('replays a user and operation key without spending twice, and rejects changed canonical input', async () => {
    const item=input('repeat');
    const [a,b]=await Promise.all([ledger().reserve(item),ledger().reserve(item)]);
    expect(a.id).toBe(b.id);
    await expect(ledger().reserve({...item,requestDigest:'b'.repeat(64)})).rejects.toMatchObject({code:'CONFLICT'});
    expect((await pool.query('SELECT count(*)::int AS n FROM ai_calls')).rows[0].n).toBe(1);
    expect((await pool.query('SELECT reserved_units::int AS n FROM ai_benefit_daily_buckets')).rows[0].n).toBe(1);
    expect((await pool.query('SELECT request_digest FROM ai_calls')).rows[0].request_digest).not.toBe(item.requestDigest);
  });
  it('includes historic and trial global attempts when only the 200th attempt is available', async () => {
    await pool.query("INSERT INTO ai_chat_daily_usage VALUES ((clock_timestamp() AT TIME ZONE 'Asia/Shanghai')::date,'',199)");
    const attempts=await Promise.allSettled(Array.from({length:4},()=>ledger().reserve(input())));
    expect(attempts.filter(a=>a.status==='fulfilled')).toHaveLength(1);
    expect(attempts.filter(a=>a.status==='rejected')).toHaveLength(3);
    expect((await pool.query("SELECT request_count FROM ai_chat_daily_usage WHERE owner_id=''")).rows[0].request_count).toBe(200);
    const success=attempts.find(a=>a.status==='fulfilled');
    if(!success||success.status!=='fulfilled')throw new Error('Expected one call');
    await expect(ledger().reserve({...input(),key:(await pool.query('SELECT idempotency_key FROM ai_calls')).rows[0].idempotency_key})).resolves.toMatchObject({id:success.value.id});
  }, 30_000);
  it('rolls back the reservation with a caller-owned analysis transaction', async () => {
    await pool.query('CREATE TABLE synthetic_analysis(id text PRIMARY KEY)');
    await expect(driver.withTransaction(async tx=>{
      const call=await ledger().reserveInTransaction(tx,{...input(),operation:'analysis'});
      await tx.query({text:'INSERT INTO synthetic_analysis(id) VALUES($1)',values:[call.id]});
      throw new Error('synthetic rollback');
    })).rejects.toThrow('synthetic rollback');
    expect((await pool.query('SELECT (SELECT count(*) FROM ai_calls)::int AS calls,(SELECT count(*) FROM synthetic_analysis)::int AS tasks,(SELECT count(*) FROM ai_chat_daily_usage)::int AS counters')).rows[0]).toEqual({calls:0,tasks:0,counters:0});
  });
  it('takes free quota first, releases last counters by deletion, and preserves old counts', async () => {
    await pool.query(`UPDATE ai_commerce_state SET free_model_ids='["model"]',free_daily_limit=2;
      INSERT INTO ai_chat_daily_usage VALUES ((clock_timestamp() AT TIME ZONE 'Asia/Shanghai')::date,'',8),((clock_timestamp() AT TIME ZONE 'Asia/Shanghai')::date,'user',1)`);
    const call=await ledger().reserve(input());expect(call.poolId).toBeNull();
    const lease=await ledger().claim(call.id,'worker',30_000);
    expect((await ledger().release(call.id,lease.owner,lease.generation)).state).toBe('RELEASED');
    expect((await pool.query('SELECT owner_id,request_count FROM ai_chat_daily_usage ORDER BY owner_id')).rows).toEqual([{owner_id:'',request_count:8},{owner_id:'user',request_count:1}]);
    await pool.query('DELETE FROM ai_chat_daily_usage');
    const another=await ledger().reserve(input()), l=await ledger().claim(another.id,'worker',30_000);
    await ledger().release(another.id,l.owner,l.generation);
    expect((await pool.query('SELECT * FROM ai_chat_daily_usage')).rows).toEqual([]);
  });
  it('releases the original Shanghai day after the calendar day has changed', async () => {
    await pool.query('UPDATE ai_commerce_state SET free_model_ids=\'["model"]\'');
    const call=await ledger().reserve(input());
    await pool.query('UPDATE ai_calls SET quota_day=quota_day-1 WHERE id=$1',[call.id]);
    await pool.query('UPDATE ai_chat_daily_usage SET quota_day=quota_day-1');
    const lease=await ledger().claim(call.id,'worker',30_000);
    await ledger().release(call.id,lease.owner,lease.generation);
    expect((await pool.query('SELECT * FROM ai_chat_daily_usage')).rows).toEqual([]);
    expect((await pool.query('SELECT quota_day::text AS day FROM ai_calls WHERE id=$1',[call.id])).rows[0].day).not.toBe(call.quotaDay);
  });
  it('fences stale generations, disallows blindly reclaiming dispatched calls, and settles once', async () => {
    const call=await ledger().reserve(input());
    const first=await ledger().claim(call.id,'worker-a',30_000);
    await pool.query("UPDATE ai_calls SET lease_until=clock_timestamp()-interval '1 second' WHERE id=$1",[call.id]);
    const second=await ledger().claim(call.id,'worker-b',30_000);
    expect(second.generation).toBeGreaterThan(first.generation);
    await expect(ledger().dispatch(call.id,'worker-a',first.generation)).rejects.toMatchObject({code:'CONFLICT'});
    expect((await ledger().dispatch(call.id,'worker-b',second.generation)).state).toBe('DISPATCHED');
    await expect(ledger().claim(call.id,'worker-c',30_000)).rejects.toMatchObject({code:'CONFLICT'});
    await expect(ledger().settle(call.id,'worker-a',first.generation)).rejects.toMatchObject({code:'CONFLICT'});
    await ledger().markOutputStarted(call.id,'worker-b',second.generation);
    await expect(ledger().release(call.id,'worker-b',second.generation)).rejects.toMatchObject({code:'CONFLICT'});
    expect((await ledger().settle(call.id,'worker-b',second.generation)).state).toBe('SETTLED');
    expect((await ledger().settle(call.id,'worker-b',second.generation)).state).toBe('SETTLED');
    expect((await pool.query('SELECT reserved_units::int,settled_units::int FROM ai_benefit_daily_buckets')).rows[0]).toEqual({reserved_units:0,settled_units:1});
  });
  it('retains the global attempt when an explicitly no-output dispatched call releases', async () => {
    await pool.query('UPDATE ai_commerce_state SET free_model_ids=\'["model"]\'');
    const call=await ledger().reserve(input()), l=await ledger().claim(call.id,'worker',30_000);
    await ledger().dispatch(call.id,l.owner,l.generation);
    await ledger().release(call.id,l.owner,l.generation);
    expect((await pool.query('SELECT owner_id,request_count FROM ai_chat_daily_usage ORDER BY owner_id')).rows).toEqual([{owner_id:'',request_count:1}]);
  });
  it('releases an expired unsent lease and marks a dispatched crash UNKNOWN for audited admin resolution', async () => {
    const unsent=await ledger().reserve(input()), first=await ledger().claim(unsent.id,'worker',30_000);
    await pool.query("UPDATE ai_calls SET lease_until=clock_timestamp()-interval '1 second' WHERE id=$1",[unsent.id]);
    expect((await ledger().recoverExpired(unsent.id)).state).toBe('RELEASED');
    await expect(ledger().dispatch(unsent.id,'worker',first.generation)).rejects.toMatchObject({code:'CONFLICT'});
    const call=await ledger().reserve(input()), l=await ledger().claim(call.id,'worker',30_000);
    await ledger().dispatch(call.id,l.owner,l.generation);await ledger().markOutputStarted(call.id,l.owner,l.generation);
    await pool.query("UPDATE ai_calls SET lease_until=clock_timestamp()-interval '1 second' WHERE id=$1",[call.id]);
    expect((await ledger().recoverExpired(call.id)).state).toBe('UNKNOWN');
    await expect(ledger().claim(call.id,'another',30_000)).rejects.toMatchObject({code:'CONFLICT'});
    await expect(ledger().resolveUnknown({id:call.id,actorId:'user',requestId:'request',key:'resolve',reason:'Synthetic review',decision:'RELEASED'})).rejects.toMatchObject({code:'FORBIDDEN'});
    const command={id:call.id,actorId:'admin',requestId:'request',key:'resolve',reason:'Synthetic review',decision:'SETTLED' as const};
    expect((await ledger().resolveUnknown(command)).state).toBe('SETTLED');
    expect((await ledger().resolveUnknown(command)).state).toBe('SETTLED');
    await expect(ledger().resolveUnknown({...command,reason:'Different reason'})).rejects.toMatchObject({code:'CONFLICT'});
    expect((await pool.query('SELECT count(*)::int AS n FROM admin_audit_events')).rows[0].n).toBe(1);
    expect((await pool.query('SELECT input_tokens,output_tokens,estimated_cost FROM ai_calls WHERE id=$1',[call.id])).rows[0]).toEqual({input_tokens:null,output_tokens:null,estimated_cost:null});
    expect((await pool.query("SELECT request_count FROM ai_chat_daily_usage WHERE owner_id='' ")).rows[0].request_count).toBe(1);
  });
  it('prevents dispatch after account disable or benefit revocation, releasing the unsent reservation', async () => {
    const a=await ledger().reserve(input()), la=await ledger().claim(a.id,'worker',30_000);
    await pool.query("UPDATE accounts SET status='DISABLED' WHERE id='user'");
    expect((await ledger().dispatch(a.id,la.owner,la.generation)).state).toBe('RELEASED');
    await pool.query("UPDATE accounts SET status='ACTIVE' WHERE id='user'");
    const b=await ledger().reserve(input()),lb=await ledger().claim(b.id,'worker',30_000);
    await pool.query("UPDATE entitlements SET revoked=true WHERE id='entitlement'");
    expect((await ledger().dispatch(b.id,lb.owner,lb.generation)).state).toBe('RELEASED');
    expect((await pool.query('SELECT reserved_units::int AS n FROM ai_benefit_daily_buckets')).rows[0].n).toBe(0);
  });
  it('only lets the owner cancel an unsent call and keeps dispatch and cancellation mutually exclusive', async () => {
    const a=await ledger().reserve(input()), l=await ledger().claim(a.id,'worker',30_000);
    await expect(ledger().cancelUnsent(a.id,'other')).rejects.toMatchObject({code:'NOT_FOUND'});
    const races=await Promise.allSettled([ledger().cancelUnsent(a.id,'user'),ledger().dispatch(a.id,l.owner,l.generation)]);
    expect(races.filter(x=>x.status==='fulfilled')).toHaveLength(1);
    const row=(await pool.query('SELECT state FROM ai_calls WHERE id=$1',[a.id])).rows[0];
    expect(['RELEASED','DISPATCHED']).toContain(row.state);
  });
  it('rejects disabled admission and a selector that returns an unbound route', async () => {
    await pool.query('UPDATE ai_commerce_state SET enabled=false');
    await expect(ledger().reserve(input())).rejects.toMatchObject({code:'AI_NOT_CONFIGURED'});
    await pool.query('UPDATE ai_commerce_state SET enabled=true');
    const forged=createAiUsageLedger({driver,secret,resolveRoute:async()=>({routeId:'route',mappingId:'missing',providerIds:['provider']}),validateDispatch,unclaimedReservationTtlMs:60_000});
    await expect(forged.reserve(input())).rejects.toMatchObject({code:'AI_MODEL_NOT_ALLOWED'});
    expect((await pool.query('SELECT * FROM ai_chat_daily_usage')).rows).toEqual([]);
  });
  it('grants one send right under concurrent dispatch, never grants it on replay, and fences expired renewals', async () => {
    const call=await ledger().reserve(input()), l=await ledger().claim(call.id,'worker',30_000);
    const renewed=await ledger().renew(call.id,l.owner,l.generation,30_000);
    expect(renewed.generation).toBe(l.generation);
    const outcomes=await Promise.all(Array.from({length:4},()=>ledger().dispatch(call.id,l.owner,l.generation)));
    expect(outcomes.filter(x=>x.maySend)).toHaveLength(1);
    expect(outcomes.filter(x=>!x.maySend)).toHaveLength(3);
    await pool.query("UPDATE ai_calls SET lease_until=clock_timestamp()-interval '1 second' WHERE id=$1",[call.id]);
    await expect(ledger().renew(call.id,l.owner,l.generation,30_000)).rejects.toMatchObject({code:'CONFLICT'});
    await expect(ledger().dispatch(call.id,l.owner,l.generation)).rejects.toMatchObject({code:'CONFLICT'});
    expect((await ledger().recoverExpired(call.id)).state).toBe('UNKNOWN');
  });
  it('selects the earliest eligible benefit using full microsecond precision and never splits a call', async () => {
    await pool.query(`UPDATE entitlements SET expires_at=date_trunc('second',clock_timestamp())+interval '1 hour'+interval '0.123456 seconds' WHERE id='entitlement';
      INSERT INTO products(id,name,amount_fen,duration_days,enabled) VALUES ('product2','Second',100,30,true);
      INSERT INTO purchase_orders(id,user_id,product_id,product_name,amount_fen,duration_days,status,refund_requested,version) VALUES ('order2','user','product2','Second',100,30,'PAID',false,0);
      INSERT INTO entitlements(id,order_id,user_id,product_id,starts_at,expires_at,revoked) VALUES ('entitlement2','order2','user','product2',now()-interval '1 day',date_trunc('second',clock_timestamp())+interval '1 hour'+interval '0.123455 seconds',false);
      INSERT INTO ai_product_rule_versions(product_id,version,product_type,rule_json) VALUES ('product2',1,'AI_ONLY','{"dailyUnits":3,"modelUnits":{"model":2}}');
      INSERT INTO ai_order_snapshots(order_id,user_id,product_id,rule_version,product_type,product_name,amount_fen,duration_days,rule_json) VALUES ('order2','user','product2',1,'AI_ONLY','Second',100,30,'{"dailyUnits":3,"modelUnits":{"model":2}}');
      INSERT INTO ai_benefits(id,user_id,product_id,entitlement_id,order_id) VALUES ('benefit2','user','product2','entitlement2','order2')`);
    const first=await ledger().reserve(input()),second=await ledger().reserve(input());
    expect(first).toMatchObject({poolId:'benefit2',units:2});
    expect(second).toMatchObject({poolId:'benefit',units:1});
    expect((await pool.query('SELECT benefit_id,reserved_units::int AS n FROM ai_benefit_daily_buckets ORDER BY benefit_id')).rows).toEqual([{benefit_id:'benefit',n:1},{benefit_id:'benefit2',n:2}]);
  });
  it('moves from configured free units to a paid pool without resetting legacy free usage', async () => {
    await pool.query(`UPDATE ai_commerce_state SET free_model_ids='["model"]',free_daily_limit=2;
      INSERT INTO ai_chat_daily_usage VALUES ((clock_timestamp() AT TIME ZONE 'Asia/Shanghai')::date,'user',1)`);
    expect((await ledger().reserve(input())).poolId).toBeNull();
    expect((await ledger().reserve(input())).poolId).toBe('benefit');
    expect((await pool.query("SELECT request_count FROM ai_chat_daily_usage WHERE owner_id='user'")).rows[0].request_count).toBe(2);
  });
  it('snapshots only a live mapping and its latest effective price, leaving unknown usage NULL', async () => {
    await pool.query(`INSERT INTO ai_channel_price_versions(id,mapping_id,version,effective_at,currency,input_per_million,output_per_million,source)
      VALUES ('old-price','mapping',1,clock_timestamp()-interval '2 hours','CNY',1,2,'synthetic'),
      ('current-price','mapping',2,clock_timestamp()-interval '1 hour','CNY',3,4,'synthetic'),
      ('future-price','mapping',3,clock_timestamp()+interval '1 hour','CNY',5,6,'synthetic')`);
    const call=await ledger().reserve(input());
    expect((await pool.query('SELECT route_id,mapping_id,price_version_id,input_tokens,output_tokens,estimated_cost FROM ai_calls WHERE id=$1',[call.id])).rows[0]).toEqual({route_id:'route',mapping_id:'mapping',price_version_id:'current-price',input_tokens:null,output_tokens:null,estimated_cost:null});
    await pool.query('DELETE FROM admin_ai_provider_snapshots');
    await expect(ledger().reserve(input())).rejects.toMatchObject({code:'AI_MODEL_NOT_ALLOWED'});
    expect((await pool.query('SELECT count(*)::int AS n FROM ai_calls')).rows[0].n).toBe(1);
  });
  it('fails closed for missing or malformed switch state', async () => {
    await pool.query(`UPDATE ai_commerce_state SET free_model_ids='["model",4]'`);
    await expect(ledger().reserve(input())).rejects.toMatchObject({code:'AI_NOT_CONFIGURED'});
    await pool.query('DELETE FROM ai_commerce_state');
    await expect(ledger().reserve(input())).rejects.toMatchObject({code:'AI_NOT_CONFIGURED'});
    expect((await pool.query('SELECT count(*)::int AS n FROM ai_calls')).rows[0].n).toBe(0);
  });
  it('rolls back the admin decision and idempotency command when audit persistence fails', async () => {
    const call=await ledger().reserve(input()),l=await ledger().claim(call.id,'worker',30_000);
    await ledger().dispatch(call.id,l.owner,l.generation);await ledger().markUnknown(call.id,l.owner,l.generation);
    const failing:PgTransactionalDriver={query:q=>driver.query(q),withTransaction:<T>(work:(tx:PgDriver)=>Promise<T>)=>driver.withTransaction(tx=>work({query:q=>q.text.includes('INSERT INTO admin_audit_events')?Promise.reject(new Error('synthetic audit failure')):tx.query(q)}))};
    const broken=createAiUsageLedger({driver:failing,secret,resolveRoute:route,validateDispatch,unclaimedReservationTtlMs:60_000});
    const command={id:call.id,actorId:'admin',requestId:'request',key:'audit',reason:'Synthetic review',decision:'SETTLED' as const};
    await expect(broken.resolveUnknown(command)).rejects.toThrow('synthetic audit failure');
    expect((await pool.query('SELECT state FROM ai_calls WHERE id=$1',[call.id])).rows[0].state).toBe('UNKNOWN');
    expect((await pool.query('SELECT reserved_units::int AS reserved,settled_units::int AS settled FROM ai_benefit_daily_buckets')).rows[0]).toEqual({reserved:1,settled:0});
    expect((await pool.query('SELECT count(*)::int AS n FROM admin_commands')).rows[0].n).toBe(0);
    expect((await ledger().resolveUnknown(command)).state).toBe('SETTLED');
    expect((await pool.query('SELECT count(*)::int AS n FROM admin_audit_events')).rows[0].n).toBe(1);
  });
  it('serializes dispatch against a refund and honors an already dispatched call after the refund', async () => {
    const first=await ledger().reserve(input()),l1=await ledger().claim(first.id,'worker',30_000);
    const holder=await pool.connect();
    await holder.query('BEGIN');
    try {
      await holder.query("SELECT id FROM accounts WHERE id='user' FOR UPDATE");
      await holder.query("UPDATE purchase_orders SET status='REFUNDED' WHERE id='order'");
      await holder.query("UPDATE entitlements SET revoked=true WHERE id='entitlement'");
      const pending=ledger().dispatch(first.id,l1.owner,l1.generation);
      await waitForAccountLock();
      await holder.query('COMMIT');
      expect(await pending).toMatchObject({state:'RELEASED',maySend:false});
    } finally {await holder.query('ROLLBACK');holder.release();}
    await pool.query("UPDATE purchase_orders SET status='PAID' WHERE id='order'; UPDATE entitlements SET revoked=false WHERE id='entitlement'");
    const second=await ledger().reserve(input()),l2=await ledger().claim(second.id,'worker',30_000);
    expect(await ledger().dispatch(second.id,l2.owner,l2.generation)).toMatchObject({state:'DISPATCHED',maySend:true});
    await pool.query("UPDATE purchase_orders SET status='REFUNDED' WHERE id='order'; UPDATE entitlements SET revoked=true WHERE id='entitlement'");
    await ledger().markOutputStarted(second.id,l2.owner,l2.generation);
    expect((await ledger().settle(second.id,l2.owner,l2.generation)).state).toBe('SETTLED');
    expect((await pool.query('SELECT reserved_units::int AS reserved,settled_units::int AS settled FROM ai_benefit_daily_buckets')).rows[0]).toEqual({reserved:0,settled:1});
  });
  it('recovers only an expired unclaimed reservation and serializes recovery with claiming', async () => {
    const timed=createAiUsageLedger({driver,secret,resolveRoute:route,validateDispatch,unclaimedReservationTtlMs:1000});
    const call=await timed.reserve(input());
    await expect(timed.recoverExpired(call.id)).rejects.toMatchObject({code:'CONFLICT'});
    await pool.query("UPDATE ai_calls SET created_at=clock_timestamp()-interval '2 seconds' WHERE id=$1",[call.id]);
    expect((await timed.recoverExpired(call.id)).state).toBe('RELEASED');
    await expect(timed.claim(call.id,'worker',30_000)).rejects.toMatchObject({code:'CONFLICT'});
    expect((await pool.query('SELECT count(*)::int AS n FROM ai_chat_daily_usage')).rows[0].n).toBe(0);
    const other=await timed.reserve(input());
    await pool.query("UPDATE ai_calls SET created_at=clock_timestamp()-interval '2 seconds' WHERE id=$1",[other.id]);
    const active=await timed.claim(other.id,'first-worker',30_000);
    await expect(timed.recoverExpired(other.id)).rejects.toMatchObject({code:'CONFLICT'});
    expect((await pool.query('SELECT state FROM ai_calls WHERE id=$1',[other.id])).rows[0].state).toBe('RESERVED');
    await timed.release(other.id,active.owner,active.generation);
    const racing=await timed.reserve(input());
    await pool.query("UPDATE ai_calls SET created_at=clock_timestamp()-interval '2 seconds' WHERE id=$1",[racing.id]);
    const results=await Promise.allSettled([timed.claim(racing.id,'worker',30_000),timed.recoverExpired(racing.id)]);
    expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1);
    expect(['RESERVED','RELEASED']).toContain((await pool.query('SELECT state FROM ai_calls WHERE id=$1',[racing.id])).rows[0].state);
  });
  it('shares the last global attempt atomically with the real trial quota service', async () => {
    await installTrialMigrationEvidence();
    await pool.query("INSERT INTO ai_chat_daily_usage VALUES ((clock_timestamp() AT TIME ZONE 'Asia/Shanghai')::date,'',199)");
    const trial=createPgTrialQuota(driver,secret,{globalDailyLimit:200,globalTrialLimit:500,identityLimit:5},
      {selectEnabled:async()=>({model:'model',routeId:'route',mappingId:'mapping'})});
    const attempts=await Promise.allSettled([ledger().reserve(input()),trial.reserve('AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA','192.0.2.1')]);
    expect(attempts.filter(r=>r.status==='fulfilled')).toHaveLength(1);
    expect(attempts.filter(r=>r.status==='rejected')).toHaveLength(1);
    expect((await pool.query("SELECT request_count FROM ai_chat_daily_usage WHERE owner_id='' ")).rows[0].request_count).toBe(200);
    const calls=(await pool.query('SELECT count(*)::int AS n FROM ai_calls')).rows[0].n;
    const trials=(await pool.query("SELECT count(*)::int AS n FROM ai_trial_usage WHERE scope='global'")).rows[0].n;
    expect(calls+trials).toBe(1);
  });
  it('shares a lowered live global limit between simultaneous paid and trial calls', async () => {
    await installTrialMigrationEvidence();
    await pool.query('UPDATE ai_commerce_state SET global_daily_limit=2');
    const trial=createPgTrialQuota(driver,secret,{globalDailyLimit:200,globalTrialLimit:500,identityLimit:5},
      {selectEnabled:async()=>({model:'model',routeId:'route',mappingId:'mapping'})});
    const attempts=await Promise.allSettled([
      ledger().reserve(input('paid-a')),ledger().reserve(input('paid-b')),
      trial.reserve('AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA','192.0.2.1'),
      trial.reserve('BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB','192.0.2.2'),
    ]);
    expect(attempts.filter(r=>r.status==='fulfilled')).toHaveLength(2);
    expect(attempts.filter(r=>r.status==='rejected'&&r.reason?.code==='AI_DAILY_QUOTA_EXCEEDED')).toHaveLength(2);
    expect((await pool.query("SELECT request_count FROM ai_chat_daily_usage WHERE owner_id='' ")).rows[0].request_count).toBe(2);
  });
  it('selects a live manual grant, excludes a revoked source, and never infers legacy paid benefits', async () => {
    await pool.query(`UPDATE entitlements SET revoked=true WHERE id='entitlement';
      INSERT INTO admin_membership_grants(id,created_at,user_id,product_id,starts_at,expires_at,revoked,reason,actor_id)
        VALUES ('grant',now(),'user','product',now()-interval '1 day',now()+interval '2 days',false,'fixture','admin');
      INSERT INTO ai_grant_snapshots(grant_id,user_id,product_id,rule_version,product_type,product_name,duration_days,rule_json)
        VALUES ('grant','user','product',1,'AI_ONLY','Manual',30,'{"dailyUnits":3,"modelUnits":{"model":1}}');
      INSERT INTO ai_benefits(id,user_id,product_id,grant_id) VALUES ('manual-benefit','user','product','grant');
      INSERT INTO purchase_orders(id,user_id,product_id,product_name,amount_fen,duration_days,status,refund_requested,version)
        VALUES ('legacy-order','user','product','Old',100,30,'PAID',false,0);
      INSERT INTO entitlements(id,order_id,user_id,product_id,starts_at,expires_at,revoked)
        VALUES ('legacy','legacy-order','user','product',now()-interval '1 day',now()+interval '1 hour',false)`);
    const call=await ledger().reserve(input());expect(call.poolId).toBe('manual-benefit');
    await pool.query("UPDATE admin_membership_grants SET revoked=true WHERE id='grant'");
    const l=await ledger().claim(call.id,'worker',30_000);
    expect(await ledger().dispatch(call.id,l.owner,l.generation)).toMatchObject({state:'RELEASED',maySend:false});
    await expect(ledger().reserve(input())).rejects.toMatchObject({code:'AI_DAILY_QUOTA_EXCEEDED'});
  });
  it('keeps chat and analysis idempotency scopes separate for the same key', async () => {
    const chat=await ledger().reserve(input('same'));
    const analysis=await ledger().reserve({...input('same'),operation:'analysis'});
    expect(analysis.id).not.toBe(chat.id);
    expect((await pool.query('SELECT reserved_units::int AS n FROM ai_benefit_daily_buckets')).rows[0].n).toBe(2);
  });
  it('serializes account disable against dispatch and honors a prior dispatch decision', async () => {
    const first=await ledger().reserve(input()),l1=await ledger().claim(first.id,'worker',30_000);
    const holder=await pool.connect();await holder.query('BEGIN');
    try {
      await holder.query("SELECT id FROM accounts WHERE id='user' FOR UPDATE");
      await holder.query("UPDATE accounts SET status='DISABLED' WHERE id='user'");
      const pending=ledger().dispatch(first.id,l1.owner,l1.generation);
      await waitForAccountLock();
      await holder.query('COMMIT');
      expect(await pending).toMatchObject({state:'RELEASED',maySend:false});
    } finally {await holder.query('ROLLBACK');holder.release();}
    await pool.query("UPDATE accounts SET status='ACTIVE' WHERE id='user'");
    const second=await ledger().reserve(input()),l2=await ledger().claim(second.id,'worker',30_000);
    expect((await ledger().dispatch(second.id,l2.owner,l2.generation)).maySend).toBe(true);
    await pool.query("UPDATE accounts SET status='DISABLED' WHERE id='user'");
    await ledger().markOutputStarted(second.id,l2.owner,l2.generation);
    expect((await ledger().settle(second.id,l2.owner,l2.generation)).state).toBe('SETTLED');
  });
  it('rejects a disabled administrator on every resolution attempt', async () => {
    const call=await ledger().reserve(input()),l=await ledger().claim(call.id,'worker',30_000);
    await ledger().dispatch(call.id,l.owner,l.generation);await ledger().markUnknown(call.id,l.owner,l.generation);
    const command={id:call.id,actorId:'admin',requestId:'request',key:'verify-admin',reason:'Synthetic review',decision:'SETTLED' as const};
    await pool.query("UPDATE accounts SET status='DISABLED' WHERE id='admin'");
    await expect(ledger().resolveUnknown(command)).rejects.toMatchObject({code:'FORBIDDEN'});
    expect((await pool.query('SELECT state FROM ai_calls WHERE id=$1',[call.id])).rows[0].state).toBe('UNKNOWN');
    await pool.query("UPDATE accounts SET status='ACTIVE' WHERE id='admin'");
    await ledger().resolveUnknown(command);
    await pool.query("UPDATE accounts SET status='DISABLED' WHERE id='admin'");
    await expect(ledger().resolveUnknown(command)).rejects.toMatchObject({code:'FORBIDDEN'});
    expect((await pool.query('SELECT count(*)::int AS n FROM admin_audit_events')).rows[0].n).toBe(1);
  });
  it('rejects a catalog that is not yet valid and releases when a provider is removed before send', async () => {
    await pool.query("UPDATE admin_ai_provider_snapshots SET fetched_at=clock_timestamp()+interval '1 hour',expires_at=clock_timestamp()+interval '2 hours'");
    await expect(ledger().reserve(input())).rejects.toMatchObject({code:'AI_MODEL_NOT_ALLOWED'});
    await pool.query("UPDATE admin_ai_provider_snapshots SET fetched_at=clock_timestamp()-interval '1 hour',expires_at=clock_timestamp()+interval '2 hours'");
    const call=await ledger().reserve(input()),l=await ledger().claim(call.id,'worker',30_000);
    await pool.query("UPDATE admin_ai_providers SET deleted_at=clock_timestamp() WHERE id='provider'");
    expect(await ledger().dispatch(call.id,l.owner,l.generation)).toMatchObject({state:'RELEASED',maySend:false});
    expect((await pool.query('SELECT count(*)::int AS n FROM ai_chat_daily_usage')).rows[0].n).toBe(0);
  });
  it('does not send when its lease expires while it waits on the route lock', async () => {
    const call=await ledger().reserve(input()),l=await ledger().claim(call.id,'worker',400);
    const holder=await pool.connect();await holder.query('BEGIN');
    try {
      await holder.query("SELECT * FROM ai_model_heads WHERE model_id='model' FOR UPDATE");
      const pending=ledger().dispatch(call.id,l.owner,l.generation);
      const observed=expect(pending).rejects.toMatchObject({code:'CONFLICT'});
      await waitForRouteLock();
      await new Promise(resolve=>setTimeout(resolve,500));
      await holder.query('COMMIT');await observed;
      expect((await pool.query('SELECT state FROM ai_calls WHERE id=$1',[call.id])).rows[0].state).toBe('RESERVED');
      expect((await ledger().recoverExpired(call.id)).state).toBe('RELEASED');
    } finally {await holder.query('ROLLBACK');holder.release();}
  });
  it('does not send when the original benefit expires while the route lock is held', async () => {
    await pool.query("UPDATE entitlements SET expires_at=clock_timestamp()+interval '1 second' WHERE id='entitlement'");
    const call=await ledger().reserve(input()),l=await ledger().claim(call.id,'worker',30_000);
    const holder=await pool.connect();await holder.query('BEGIN');
    try {
      await holder.query("SELECT * FROM ai_model_heads WHERE model_id='model' FOR UPDATE");
      const pending=ledger().dispatch(call.id,l.owner,l.generation);
      await waitForRouteLock();
      await new Promise(resolve=>setTimeout(resolve,1100));
      await holder.query('COMMIT');
      expect(await pending).toMatchObject({state:'RELEASED',maySend:false});
    } finally {await holder.query('ROLLBACK');holder.release();}
  });
  it('does not reserve a benefit which expires while waiting for the product lock', async () => {
    await pool.query("UPDATE entitlements SET expires_at=clock_timestamp()+interval '1 second' WHERE id='entitlement'");
    const holder=await pool.connect();await holder.query('BEGIN');
    try {
      await holder.query("SELECT id FROM products WHERE id='product' FOR UPDATE");
      const pending=ledger().reserve(input());
      const observed=expect(pending).rejects.toMatchObject({code:'AI_DAILY_QUOTA_EXCEEDED'});
      await new Promise(resolve=>setTimeout(resolve,1100));
      await holder.query('COMMIT');await observed;
      expect((await pool.query('SELECT count(*)::int AS n FROM ai_calls')).rows[0].n).toBe(0);
    } finally {await holder.query('ROLLBACK');holder.release();}
  });
  it('rolls back dispatch when its lease expires while the event write is blocked', async () => {
    const call=await ledger().reserve(input()),l=await ledger().claim(call.id,'worker',30_000);
    const holder=await pool.connect();await holder.query('BEGIN');
    try {
      await holder.query('LOCK TABLE ai_call_events IN SHARE MODE');
      const expiring=expireDuringEvent("UPDATE ai_calls SET lease_until=clock_timestamp()+interval '2 seconds' WHERE id=$1",[call.id]);
      const pending=ledger(expiring).dispatch(call.id,l.owner,l.generation);
      const observed=expect(pending).rejects.toMatchObject({code:'CONFLICT'});
      let waiting=false;
      for(let n=0;n<75;n++) {
        const r=await pool.query("SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND query LIKE '%INSERT INTO ai_call_events%'");
        if(r.rows[0].n>0){waiting=true;break;}await new Promise(resolve=>setTimeout(resolve,20));
      }
      expect(waiting).toBe(true);
      await new Promise(resolve=>setTimeout(resolve,2200));
      await holder.query('COMMIT');await observed;
      expect((await pool.query('SELECT state FROM ai_calls WHERE id=$1',[call.id])).rows[0].state).toBe('RESERVED');
    } finally {await holder.query('ROLLBACK');holder.release();}
  });
  it('rolls back dispatch when the benefit expires during the event write', async () => {
    const call=await ledger().reserve(input()),l=await ledger().claim(call.id,'worker',30_000);
    const holder=await pool.connect();await holder.query('BEGIN');
    try {
      await holder.query('LOCK TABLE ai_call_events IN SHARE MODE');
      const expiring=expireDuringEvent("UPDATE entitlements SET expires_at=clock_timestamp()+interval '2 seconds' WHERE id=$1",['entitlement']);
      const pending=ledger(expiring).dispatch(call.id,l.owner,l.generation);
      const observed=expect(pending).rejects.toMatchObject({code:'CONFLICT'});
      let waiting=false;
      for(let n=0;n<75;n++) {
        const r=await pool.query("SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND query LIKE '%INSERT INTO ai_call_events%'");
        if(r.rows[0].n>0){waiting=true;break;}await new Promise(resolve=>setTimeout(resolve,20));
      }
      expect(waiting).toBe(true);
      await new Promise(resolve=>setTimeout(resolve,2200));
      await holder.query('COMMIT');await observed;
      expect((await pool.query('SELECT state FROM ai_calls WHERE id=$1',[call.id])).rows[0].state).toBe('RESERVED');
    } finally {await holder.query('ROLLBACK');holder.release();}
  });
  it('rolls back dispatch when the channel catalog expires during the event write', async () => {
    await pool.query("UPDATE admin_ai_provider_snapshots SET expires_at=clock_timestamp()+interval '1 second'");
    const call=await ledger().reserve(input()),l=await ledger().claim(call.id,'worker',30_000);
    const holder=await pool.connect();await holder.query('BEGIN');
    try {
      await holder.query('LOCK TABLE ai_call_events IN SHARE MODE');
      const pending=ledger().dispatch(call.id,l.owner,l.generation);
      const observed=expect(pending).rejects.toMatchObject({code:'CONFLICT'});
      let waiting=false;
      for(let n=0;n<75;n++) {
        const r=await pool.query("SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND query LIKE '%INSERT INTO ai_call_events%'");
        if(r.rows[0].n>0){waiting=true;break;}await new Promise(resolve=>setTimeout(resolve,20));
      }
      expect(waiting).toBe(true);
      await new Promise(resolve=>setTimeout(resolve,1100));
      await holder.query('COMMIT');await observed;
      expect((await pool.query('SELECT state FROM ai_calls WHERE id=$1',[call.id])).rows[0].state).toBe('RESERVED');
    } finally {await holder.query('ROLLBACK');holder.release();}
  });
  it('does not settle before output is started; an output marker followed by a crash remains UNKNOWN', async () => {
    const call=await ledger().reserve(input()),lease=await ledger().claim(call.id,'worker',30_000);
    expect((await ledger().dispatch(call.id,lease.owner,lease.generation)).maySend).toBe(true);
    await expect(ledger().settle(call.id,lease.owner,lease.generation)).rejects.toMatchObject({code:'CONFLICT'});
    expect((await pool.query('SELECT state FROM ai_calls WHERE id=$1',[call.id])).rows[0].state).toBe('DISPATCHED');
    await ledger().markOutputStarted(call.id,lease.owner,lease.generation);
    await pool.query("UPDATE ai_calls SET lease_until=clock_timestamp()-interval '1 second' WHERE id=$1",[call.id]);
    expect((await ledger().recoverExpired(call.id)).state).toBe('UNKNOWN');
    expect((await pool.query('SELECT reserved_units::int AS r,settled_units::int AS s FROM ai_benefit_daily_buckets')).rows[0]).toEqual({r:1,s:0});
  });
  it('retains UNKNOWN units when a committed send right is delayed past recovery', async () => {
    let delivered!:()=>void, resumed!:()=>void;
    const committed=new Promise<void>(resolve=>{delivered=resolve;}),barrier=new Promise<void>(resolve=>{resumed=resolve;});
    const delayed:PgTransactionalDriver={query:q=>driver.query(q),withTransaction:async <T>(work:(tx:PgDriver)=>Promise<T>)=>{
      const result=await driver.withTransaction(work);delivered();await barrier;return result;
    }};
    const call=await ledger().reserve(input()),lease=await ledger().claim(call.id,'worker',30_000);
    const worker=createAiUsageLedger({driver:delayed,secret,resolveRoute:route,validateDispatch,unclaimedReservationTtlMs:60_000});
    const pending=worker.dispatch(call.id,lease.owner,lease.generation);
    await committed;
    try {
      await pool.query("UPDATE ai_calls SET lease_until=clock_timestamp()-interval '1 second' WHERE id=$1",[call.id]);
      expect((await ledger().recoverExpired(call.id)).state).toBe('UNKNOWN');
      const command={id:call.id,actorId:'admin',requestId:'request',key:'cannot-release',reason:'Synthetic review',decision:'RELEASED' as const};
      await expect(ledger().resolveUnknown(command)).rejects.toMatchObject({code:'CONFLICT'});
      expect((await pool.query('SELECT state FROM ai_calls WHERE id=$1',[call.id])).rows[0].state).toBe('UNKNOWN');
      expect((await pool.query('SELECT reserved_units::int AS r,settled_units::int AS s FROM ai_benefit_daily_buckets')).rows[0]).toEqual({r:1,s:0});
      expect((await pool.query('SELECT count(*)::int AS n FROM admin_audit_events')).rows[0].n).toBe(0);
    } finally {resumed();}
    expect((await pending).maySend).toBe(true); // A stale process can still resume: no outbox fence exists.
  });
  it('rolls back failed reservation savepoint even when the outer transaction catches errors and commits', async () => {
    await pool.query('CREATE TABLE synthetic_outer(id text PRIMARY KEY)');
    await driver.withTransaction(async tx=>{
      await tx.query({text:"UPDATE accounts SET status='DISABLED' WHERE id='user'"});
      await expect(ledger().reserveInTransaction(tx,input())).rejects.toMatchObject({code:'AI_OWNER_DISABLED'});
      await tx.query({text:"UPDATE accounts SET status='ACTIVE' WHERE id='user'"});
      const broken:PgDriver={query:q=>q.text.includes('INSERT INTO ai_call_events')?tx.query({text:'SELECT 1/0'}):tx.query(q)};
      await expect(ledger().reserveInTransaction(broken,input())).rejects.toThrow();
      await tx.query({text:"INSERT INTO synthetic_outer(id) VALUES ('committed')"});
    });
    expect((await pool.query('SELECT id FROM synthetic_outer')).rows).toEqual([{id:'committed'}]);
    expect((await pool.query('SELECT (SELECT count(*) FROM ai_chat_daily_usage)::int AS counters,(SELECT count(*) FROM ai_benefit_daily_buckets)::int AS buckets,(SELECT count(*) FROM ai_calls)::int AS calls')).rows[0]).toEqual({counters:0,buckets:0,calls:0});
  });
  it('replays only the same terminal result for the same owner and generation after lease expiry', async () => {
    const settled=await ledger().reserve(input()),s=await ledger().claim(settled.id,'worker',30_000);
    await ledger().dispatch(settled.id,s.owner,s.generation);await ledger().markOutputStarted(settled.id,s.owner,s.generation);
    await ledger().settle(settled.id,s.owner,s.generation);
    await pool.query("UPDATE ai_calls SET lease_until=clock_timestamp()-interval '1 second' WHERE id=$1",[settled.id]);
    expect((await ledger().settle(settled.id,s.owner,s.generation)).state).toBe('SETTLED');
    await expect(ledger().settle(settled.id,'other',s.generation)).rejects.toMatchObject({code:'CONFLICT'});
    await expect(ledger().settle(settled.id,s.owner,s.generation+1)).rejects.toMatchObject({code:'CONFLICT'});
    await expect(ledger().release(settled.id,s.owner,s.generation)).rejects.toMatchObject({code:'CONFLICT'});
    const released=await ledger().reserve(input()),r=await ledger().claim(released.id,'worker',30_000);
    await ledger().release(released.id,r.owner,r.generation);
    await pool.query("UPDATE ai_calls SET lease_until=clock_timestamp()-interval '1 second' WHERE id=$1",[released.id]);
    expect((await ledger().release(released.id,r.owner,r.generation)).state).toBe('RELEASED');
    await expect(ledger().release(released.id,'other',r.generation)).rejects.toMatchObject({code:'CONFLICT'});
    await expect(ledger().release(released.id,r.owner,r.generation+1)).rejects.toMatchObject({code:'CONFLICT'});
    await expect(ledger().settle(released.id,r.owner,r.generation)).rejects.toMatchObject({code:'CONFLICT'});
  });
  it('reads the committed removed-model catalog after a refresh transaction wins the connection lock', async () => {
    await provisionRegistry();
    const call=await ledger().reserve(input()),lease=await ledger().claim(call.id,'worker',30_000);
    const paused=pausedTransaction('INSERT INTO admin_ai_provider_snapshots');
    const registry=createProviderRegistry({driver:paused.driver,crypto:providerCrypto});
    const refreshing=registry.testConnection('connection',{probe:async()=>['different-model']});
    await paused.entered;
    const dispatch=ledger().dispatch(call.id,lease.owner,lease.generation);
    let result:'blocked'|'completed';
    try { result=await awaitBlockedOrCompleted(dispatch,'admin_ai_provider_connections'); }
    finally {paused.release();}
    const outcomes=await Promise.allSettled([refreshing,dispatch]);
    expect(result).toBe('blocked');
    expect(outcomes[0]?.status).toBe('fulfilled');
    expect(outcomes[1]).toMatchObject({status:'fulfilled',value:{state:'RELEASED',maySend:false}});
  },30_000);
  it('holds the connection catalog lock until dispatch commits, so refresh waits', async () => {
    const registry=await provisionRegistry();
    const call=await ledger().reserve(input()),lease=await ledger().claim(call.id,'worker',30_000);
    const paused=pausedTransaction("UPDATE ai_calls SET state='DISPATCHED'");
    const dispatch=createAiUsageLedger({driver:paused.driver,secret,resolveRoute:route,validateDispatch,unclaimedReservationTtlMs:60_000}).dispatch(call.id,lease.owner,lease.generation);
    await paused.entered;
    const refreshing=registry.testConnection('connection',{probe:async()=>['different-model']});
    let result:'blocked'|'completed';
    try { result=await awaitBlockedOrCompleted(refreshing,'admin_ai_provider_connections'); }
    finally {paused.release();}
    const outcomes=await Promise.allSettled([dispatch,refreshing]);
    expect(result).toBe('blocked');
    expect(outcomes[0]).toMatchObject({status:'fulfilled',value:{state:'DISPATCHED',maySend:true}});
    expect(outcomes[1]).toMatchObject({status:'fulfilled',value:{models:['different-model']}});
  },30_000);
  it('serializes refresh and activation in registry-before-connection order without deadlock', async () => {
    const registry=await provisionRegistry();
    await pool.query('UPDATE ai_commerce_state SET enabled=false');
    await pool.query(`INSERT INTO admin_ai_provider_policies(id,connection_id,revision,allowed_models,default_model,model_settings)
      VALUES('policy','connection',1,'["upstream"]','upstream','{}');
      UPDATE admin_ai_provider_registry SET enabled=true,active_connection_id='connection',active_policy_id='policy',active_snapshot_id='catalog';
      UPDATE admin_ai_model_policy SET mode='managed',version=1,allowed_models='["upstream"]',default_model='upstream',config_identity='registry:connection'`);
    const holder=await pool.connect();await holder.query('BEGIN');
    let refreshing:Promise<unknown>|undefined,activating:Promise<unknown>|undefined;
    try {
      // Keep the FK KEY SHARE used by lease insertion compatible, so refresh
      // reaches its explicit connection lock while already holding registry.
      await holder.query("SELECT id FROM admin_ai_provider_connections WHERE id='connection' FOR NO KEY UPDATE");
      refreshing=registry.testConnection('connection',{probe:async()=>['upstream']});
      expect(await awaitBlockedOrCompleted(refreshing,'admin_ai_provider_connections')).toBe('blocked');
      activating=registry.activate({connectionId:'connection',policyId:'policy',snapshotId:'catalog',expectedGeneration:0,expectedPolicyVersion:1,reason:'Synthetic switch'},
        {userId:'admin',requestId:'request',idempotencyKey:'activate'});
      expect(await awaitBlockedOrCompleted(activating,'admin_ai_provider_registry')).toBe('blocked');
      await holder.query('COMMIT');
      const outcomes=await Promise.allSettled([refreshing,activating]);
      expect(outcomes[0]).toMatchObject({status:'fulfilled',value:{models:['upstream']}});
      expect(outcomes[1]).toMatchObject({status:'fulfilled',value:{connectionId:'connection',generation:1,policyVersion:2}});
    } finally {await holder.query('ROLLBACK');holder.release();await Promise.allSettled([refreshing,activating].filter((p):p is Promise<unknown>=>!!p));}
  },30_000);
  it('holds the connection catalog lock when an imported managed snapshot is adopted', async () => {
    const registry=createProviderRegistry({driver,crypto:providerCrypto});
    await pool.query('UPDATE ai_commerce_state SET enabled=false');
    const config={endpoint:'https://fixture-import.invalid/v1/chat/completions',apiKey:'synthetic-import-credential',label:'Imported fixture',model:'model-a',timeoutMs:1000,tokenField:'max_tokens' as const};
    await pool.query(`UPDATE admin_ai_model_policy SET mode='managed',version=7,allowed_models='["model-a"]',default_model='model-a',config_identity='old-fixture';
      INSERT INTO admin_ai_model_snapshot(singleton,revision,config_identity,provider_label,models,fetched_at,expires_at)
      VALUES(true,'imported-catalog','old-fixture','Imported fixture','["model-a"]',clock_timestamp(),clock_timestamp()+interval '60 seconds')`);
    const imported=await registry.importLegacy(config);
    const holder=await pool.connect();await holder.query('BEGIN');
    let adoption:Promise<unknown>|undefined;
    try {
      await holder.query('SELECT id FROM admin_ai_provider_connections WHERE id=$1 FOR SHARE',[imported.connectionId]);
      adoption=registry.adoptImported(config,7);
      expect(await awaitBlockedOrCompleted(adoption,'admin_ai_provider_connections')).toBe('blocked');
      await holder.query('COMMIT');
      await expect(adoption).resolves.toMatchObject({enabled:true,connectionId:imported.connectionId,alreadyEnabled:false});
      expect((await pool.query('SELECT connection_id,models FROM admin_ai_provider_snapshots WHERE id=$1',['imported-catalog'])).rows)
        .toEqual([{connection_id:imported.connectionId,models:['model-a']}]);
    } finally {await holder.query('ROLLBACK');holder.release();if(adoption)await Promise.allSettled([adoption]);}
  },30_000);
  it('replays only an automatic unavailable dispatch release without ever granting another send', async () => {
    const call=await ledger().reserve(input()),lease=await ledger().claim(call.id,'worker',30_000);
    await pool.query("UPDATE accounts SET status='DISABLED' WHERE id='user'");
    expect(await ledger().dispatch(call.id,lease.owner,lease.generation)).toMatchObject({state:'RELEASED',maySend:false});
    await pool.query("UPDATE ai_calls SET lease_until=clock_timestamp()-interval '1 second' WHERE id=$1",[call.id]);
    expect(await ledger().dispatch(call.id,lease.owner,lease.generation)).toMatchObject({state:'RELEASED',maySend:false});
    await expect(ledger().dispatch(call.id,'other',lease.generation)).rejects.toMatchObject({code:'CONFLICT'});
    await expect(ledger().dispatch(call.id,lease.owner,lease.generation+1)).rejects.toMatchObject({code:'CONFLICT'});
    await pool.query("UPDATE accounts SET status='ACTIVE' WHERE id='user'");
    const regular=await ledger().reserve(input()),r=await ledger().claim(regular.id,'worker',30_000);
    await ledger().release(regular.id,r.owner,r.generation);
    await expect(ledger().dispatch(regular.id,r.owner,r.generation)).rejects.toMatchObject({code:'CONFLICT'});
    const cancelled=await ledger().reserve(input()),c=await ledger().claim(cancelled.id,'worker',30_000);
    await ledger().cancelUnsent(cancelled.id,'user');
    await expect(ledger().dispatch(cancelled.id,c.owner,c.generation)).rejects.toMatchObject({code:'CONFLICT'});
    const recovered=await ledger().reserve(input()),e=await ledger().claim(recovered.id,'worker',30_000);
    await pool.query("UPDATE ai_calls SET lease_until=clock_timestamp()-interval '1 second' WHERE id=$1",[recovered.id]);
    await ledger().recoverExpired(recovered.id);
    await expect(ledger().dispatch(recovered.id,e.owner,e.generation)).rejects.toMatchObject({code:'CONFLICT'});
  });
  it('rejects unsupported transaction isolation before reservation side effects', async () => {
    for(const level of ['REPEATABLE READ','SERIALIZABLE']) {
      await driver.withTransaction(async tx=>{
        await tx.query({text:`SET TRANSACTION ISOLATION LEVEL ${level}`});
        await expect(ledger().reserveInTransaction(tx,input())).rejects.toMatchObject({code:'AI_NOT_CONFIGURED'});
      });
    }
    expect((await pool.query('SELECT (SELECT count(*) FROM ai_chat_daily_usage)::int AS counters,(SELECT count(*) FROM ai_benefit_daily_buckets)::int AS buckets,(SELECT count(*) FROM ai_calls)::int AS calls')).rows[0])
      .toEqual({counters:0,buckets:0,calls:0});
    let callId='';
    await driver.withTransaction(async tx=>{callId=(await ledger().reserveInTransaction(tx,input())).id;});
    const incompatible:PgTransactionalDriver={query:q=>driver.query(q),withTransaction:work=>driver.withTransaction(async tx=>{
      await tx.query({text:'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ'});return work(tx);
    })};
    const bad=createAiUsageLedger({driver:incompatible,secret,resolveRoute:route,validateDispatch,unclaimedReservationTtlMs:60_000});
    await expect(bad.reserve(input())).rejects.toMatchObject({code:'AI_NOT_CONFIGURED'});
    await expect(bad.claim(callId,'worker',30_000)).rejects.toMatchObject({code:'AI_NOT_CONFIGURED'});
    const lease=await ledger().claim(callId,'worker',30_000);
    await expect(bad.dispatch(callId,lease.owner,lease.generation)).rejects.toMatchObject({code:'AI_NOT_CONFIGURED'});
    expect((await pool.query('SELECT state FROM ai_calls WHERE id=$1',[callId])).rows[0].state).toBe('RESERVED');
  });
  it.each([
    ['connection fence','SELECT id FROM admin_ai_provider_connections WHERE id=\'connection\' FOR NO KEY UPDATE','admin_ai_provider_connections'],
    ['catalog insert','LOCK TABLE admin_ai_provider_snapshots IN SHARE MODE','INSERT INTO admin_ai_provider_snapshots'],
    ['active catalog write','LOCK TABLE admin_ai_model_snapshot IN SHARE MODE','INSERT INTO admin_ai_model_snapshot'],
  ])('rolls back catalog refresh when its lease expires waiting at %s',async (_label,hold,marker)=>{
    const registry=await seedActiveRegistry(),holder=await pool.connect();await holder.query('BEGIN');
    let pending:Promise<unknown>|undefined;
    try {
      await holder.query(hold);
      pending=registry.testConnection('connection',{probe:async()=>{
        await pool.query("UPDATE admin_ai_provider_leases SET lease_until=clock_timestamp()+interval '2 seconds' WHERE connection_id='connection'");
        return ['different-model'];
      }});
      expect(await awaitBlockedOrCompleted(pending,marker)).toBe('blocked');
      await waitForExpired("SELECT lease_until<=clock_timestamp() AS expired FROM admin_ai_provider_leases WHERE connection_id='connection'");
      await holder.query('COMMIT');
      await expect(pending).rejects.toThrow();
      expect((await pool.query("SELECT id,models FROM admin_ai_provider_snapshots ORDER BY id")).rows).toEqual([{id:'catalog',models:['upstream']}]);
      expect((await pool.query('SELECT active_snapshot_id FROM admin_ai_provider_registry')).rows[0].active_snapshot_id).toBe('catalog');
      expect((await pool.query('SELECT revision,models FROM admin_ai_model_snapshot')).rows[0]).toEqual({revision:'catalog',models:['upstream']});
    } finally {await holder.query('ROLLBACK');holder.release();if(pending)await Promise.allSettled([pending]);}
  },15_000);
  it('bounds real catalog lock waits and leaves no partial snapshot or active switch',async()=>{
    const registry=await seedActiveRegistry(),holder=await pool.connect();await holder.query('BEGIN');
    let pending:Promise<unknown>|undefined;
    try {
      await holder.query("SELECT id FROM admin_ai_provider_connections WHERE id='connection' FOR NO KEY UPDATE");
      pending=registry.testConnection('connection',{probe:async()=>['different-model']});
      expect(await awaitBlockedOrCompleted(pending,'admin_ai_provider_connections')).toBe('blocked');
      const outcome=await Promise.race([pending.then(()=> 'resolved',()=> 'rejected'),new Promise<string>(resolve=>setTimeout(()=>resolve('unbounded'),5000))]);
      expect(outcome).toBe('rejected');
      await holder.query('COMMIT');
      expect((await pool.query('SELECT id FROM admin_ai_provider_snapshots ORDER BY id')).rows).toEqual([{id:'catalog'}]);
      expect((await pool.query('SELECT active_snapshot_id FROM admin_ai_provider_registry')).rows[0].active_snapshot_id).toBe('catalog');
    } finally {await holder.query('ROLLBACK');holder.release();if(pending)await Promise.allSettled([pending]);}
  },15_000);
  it('bounds a blocked probe-lease acquisition without starting network I/O',async()=>{
    const registry=await seedActiveRegistry();
    await pool.query("INSERT INTO admin_ai_provider_leases(connection_id) VALUES('connection')");
    const holder=await pool.connect();await holder.query('BEGIN');
    let pending:Promise<unknown>|undefined,probes=0;
    try {
      await holder.query("SELECT connection_id FROM admin_ai_provider_leases WHERE connection_id='connection' FOR UPDATE");
      pending=registry.testConnection('connection',{probe:async()=>{probes++;return ['different-model'];}});
      expect(await awaitBlockedOrCompleted(pending,'admin_ai_provider_leases')).toBe('blocked');
      const outcome=await Promise.race([pending.then(()=> 'resolved',()=> 'rejected'),new Promise<string>(resolve=>setTimeout(()=>resolve('unbounded'),5000))]);
      expect(outcome).toBe('rejected');expect(probes).toBe(0);
      await holder.query('COMMIT');
      expect((await pool.query('SELECT id FROM admin_ai_provider_snapshots ORDER BY id')).rows).toEqual([{id:'catalog'}]);
      expect((await pool.query('SELECT active_snapshot_id FROM admin_ai_provider_registry')).rows[0].active_snapshot_id).toBe('catalog');
    } finally {await holder.query('ROLLBACK');holder.release();if(pending)await Promise.allSettled([pending]);}
  },15_000);
  it('records catalog freshness from the database probe start, including the active copy',async()=>{
    const registry=await seedActiveRegistry();
    const result=await registry.testConnection('connection',{probe:async()=>{await new Promise(resolve=>setTimeout(resolve,150));return ['upstream'];}});
    const rows=(await pool.query(`SELECT s.fetched_at=l.last_attempt_at AS starts_at_probe,
      s.expires_at=l.last_attempt_at+interval '60 seconds' AS expires_from_probe,
      m.fetched_at=s.fetched_at AND m.expires_at=s.expires_at AS active_copy_exact
      FROM admin_ai_provider_snapshots s JOIN admin_ai_provider_leases l ON l.connection_id=s.connection_id
      JOIN admin_ai_model_snapshot m ON m.revision=s.id WHERE s.id=$1`,[result.snapshotId])).rows;
    expect(rows).toEqual([{starts_at_probe:true,expires_from_probe:true,active_copy_exact:true}]);
  });
  it('probes the real catalog twice without extending an older cached result',async()=>{
    const registry=await seedActiveRegistry();let model='first',calls=0;
    const catalog=createModelCatalog(async()=>{calls++;return Response.json({data:[{id:model}]});});
    const first=await registry.testConnection('connection',catalog);
    model='second';
    await pool.query("UPDATE admin_ai_provider_leases SET last_attempt_at=clock_timestamp()-interval '6 seconds' WHERE connection_id='connection'");
    const next=await registry.testConnection('connection',catalog);
    expect(calls).toBe(2);expect(first.models).toEqual(['first']);expect(next.models).toEqual(['second']);
    expect((await pool.query('SELECT active_snapshot_id FROM admin_ai_provider_registry')).rows[0].active_snapshot_id).toBe(next.snapshotId);
    expect((await pool.query('SELECT models FROM admin_ai_model_snapshot')).rows[0].models).toEqual(['second']);
  });
  it('shares probe rate limits across instances after success and failure',async()=>{
    const first=await seedActiveRegistry(),second=createProviderRegistry({driver,crypto:providerCrypto});
    let release!:()=>void,started!:()=>void,calls=0;
    const gate=new Promise<void>(resolve=>{release=resolve;}),ready=new Promise<void>(resolve=>{started=resolve;});
    const probe={probe:async()=>{calls++;started();await gate;return ['fresh'];}};
    const pending=first.testConnection('connection',probe);await ready;
    try {
      await expect(second.testConnection('connection',probe)).rejects.toThrow();
      expect(calls).toBe(1);
    } finally {release();}
    const initial=await pending;
    await expect(second.testConnection('connection',probe)).rejects.toThrow();
    expect(calls).toBe(1);
    expect((await pool.query('SELECT id FROM admin_ai_provider_snapshots WHERE id=$1',[initial.snapshotId])).rows).toHaveLength(1);
    expect((await pool.query('SELECT active_snapshot_id FROM admin_ai_provider_registry')).rows[0].active_snapshot_id).toBe(initial.snapshotId);
    await pool.query("UPDATE admin_ai_provider_leases SET last_attempt_at=clock_timestamp()-interval '6 seconds' WHERE connection_id='connection'");
    const failed={probe:async()=>{calls++;throw new Error('synthetic upstream failure');}};
    await expect(second.testConnection('connection',failed)).rejects.toThrow();
    await expect(first.testConnection('connection',probe)).rejects.toThrow();
    expect(calls).toBe(2);
    expect((await pool.query('SELECT count(*)::int AS n FROM admin_ai_provider_snapshots')).rows[0].n).toBe(2);
    await pool.query("UPDATE admin_ai_provider_leases SET last_attempt_at=clock_timestamp()-interval '6 seconds' WHERE connection_id='connection'");
    const retry=await first.testConnection('connection',probe);
    expect(retry.models).toEqual(['fresh']);expect(calls).toBe(3);
  });
  it('starts the probe interval after waiting for the lease row lock',async()=>{
    const registry=await seedActiveRegistry(),holder=await pool.connect();await holder.query('BEGIN');
    await pool.query("INSERT INTO admin_ai_provider_leases(connection_id) VALUES('connection')");
    let pending:Promise<unknown>|undefined,calls=0;
    try {
      await holder.query("SELECT connection_id FROM admin_ai_provider_leases WHERE connection_id='connection' FOR UPDATE");
      pending=registry.testConnection('connection',{probe:async()=>{calls++;return ['fresh'];}});
      expect(await awaitBlockedOrCompleted(pending,'admin_ai_provider_leases')).toBe('blocked');
      await new Promise(resolve=>setTimeout(resolve,2200));
      await holder.query('COMMIT');
      const result=await pending;
      expect(result).toMatchObject({models:['fresh']});
      await new Promise(resolve=>setTimeout(resolve,3200));
      await expect(registry.testConnection('connection',{probe:async()=>{calls++;return ['wrong'];}})).rejects.toThrow();
      expect(calls).toBe(1);
      expect((await pool.query('SELECT models FROM admin_ai_model_snapshot')).rows[0].models).toEqual(['fresh']);
    } finally {await holder.query('ROLLBACK');holder.release();if(pending)await Promise.allSettled([pending]);}
  },15_000);
  it('does not import a managed catalog which expires while its audit write is blocked',async()=>{
    const registry=createProviderRegistry({driver,crypto:providerCrypto});
    await pool.query('UPDATE ai_commerce_state SET enabled=false');
    const config={endpoint:'https://fixture-import.invalid/v1/chat/completions',apiKey:'synthetic-import-credential',label:'Imported fixture',model:'model-a',timeoutMs:1000,tokenField:'max_tokens' as const};
    await pool.query(`UPDATE admin_ai_model_policy SET mode='managed',version=7,allowed_models='["model-a"]',default_model='model-a',config_identity='old-fixture';
      INSERT INTO admin_ai_model_snapshot(singleton,revision,config_identity,provider_label,models,fetched_at,expires_at)
      VALUES(true,'imported-catalog','old-fixture','Imported fixture','["model-a"]',clock_timestamp(),clock_timestamp()+interval '2 seconds')`);
    const imported=await registry.importLegacy(config),holder=await pool.connect();await holder.query('BEGIN');
    let pending:Promise<unknown>|undefined;
    try {
      await holder.query('LOCK TABLE admin_audit_events IN SHARE MODE');
      pending=registry.adoptImported(config,7);
      expect(await awaitBlockedOrCompleted(pending,'INSERT INTO admin_audit_events')).toBe('blocked');
      await waitForExpired("SELECT expires_at<=clock_timestamp() AS expired FROM admin_ai_model_snapshot WHERE singleton=true");
      await holder.query('COMMIT');
      await expect(pending).rejects.toThrow();
      expect((await pool.query('SELECT enabled,active_snapshot_id FROM admin_ai_provider_registry')).rows[0]).toEqual({enabled:false,active_snapshot_id:null});
      expect((await pool.query('SELECT mode,version,config_identity FROM admin_ai_model_policy')).rows[0]).toMatchObject({mode:'managed',version:'7',config_identity:'old-fixture'});
      expect((await pool.query('SELECT id FROM admin_ai_provider_snapshots WHERE connection_id=$1',[imported.connectionId])).rows).toEqual([]);
      expect((await pool.query("SELECT id FROM admin_audit_events WHERE action='AI_PROVIDER_IMPORTED'")).rows).toEqual([]);
    } finally {await holder.query('ROLLBACK');holder.release();if(pending)await Promise.allSettled([pending]);}
  },15_000);
  it.each(['expiry','timeout'] as const)('bounds import connection waits and rejects a catalog after %s',async mode=>{
    const registry=createProviderRegistry({driver,crypto:providerCrypto});
    await pool.query('UPDATE ai_commerce_state SET enabled=false');
    const config={endpoint:'https://fixture-import.invalid/v1/chat/completions',apiKey:'synthetic-import-credential',label:'Imported fixture',model:'model-a',timeoutMs:1000,tokenField:'max_tokens' as const};
    const ttl=mode==='expiry'?'2 seconds':'60 seconds';
    await pool.query(`UPDATE admin_ai_model_policy SET mode='managed',version=7,allowed_models='["model-a"]',default_model='model-a',config_identity='old-fixture'`);
    await pool.query(`INSERT INTO admin_ai_model_snapshot(singleton,revision,config_identity,provider_label,models,fetched_at,expires_at)
      VALUES(true,'imported-catalog','old-fixture','Imported fixture','["model-a"]',clock_timestamp(),clock_timestamp()+($1::text)::interval)`,[ttl]);
    const imported=await registry.importLegacy(config),holder=await pool.connect();await holder.query('BEGIN');
    let pending:Promise<unknown>|undefined;
    try {
      await holder.query('SELECT id FROM admin_ai_provider_connections WHERE id=$1 FOR SHARE',[imported.connectionId]);
      pending=registry.adoptImported(config,7);
      expect(await awaitBlockedOrCompleted(pending,'admin_ai_provider_connections')).toBe('blocked');
      if(mode==='expiry') {
        await waitForExpired("SELECT expires_at<=clock_timestamp() AS expired FROM admin_ai_model_snapshot WHERE singleton=true");
        await holder.query('COMMIT');
        await expect(pending).rejects.toThrow();
      } else {
        const outcome=await Promise.race([pending.then(()=> 'resolved',()=> 'rejected'),new Promise<string>(resolve=>setTimeout(()=>resolve('unbounded'),5000))]);
        expect(outcome).toBe('rejected');
        await holder.query('COMMIT');
      }
      expect((await pool.query('SELECT enabled,active_snapshot_id FROM admin_ai_provider_registry')).rows[0]).toEqual({enabled:false,active_snapshot_id:null});
      expect((await pool.query('SELECT id FROM admin_ai_provider_snapshots WHERE connection_id=$1',[imported.connectionId])).rows).toEqual([]);
    } finally {await holder.query('ROLLBACK');holder.release();if(pending)await Promise.allSettled([pending]);}
  },15_000);
});
