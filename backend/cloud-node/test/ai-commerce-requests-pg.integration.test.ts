import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createPgChatQuota } from '../src/ai/chatQuota.js';
import { createPgTrialQuota } from '../src/ai/trial.js';
import { migrateConsoleDatabase } from '../src/console/cli.js';
import { createNodePgDriver } from '../src/repos/pg/nodeDriver.js';
import type { PgDriver, PgTransactionalDriver } from '../src/repos/pg/driver.js';
import { createAiRuntime } from '../src/ai/runtime.js';
import { createAnalysisSources } from '../src/ai/analysisSources.js';
import { createPgChartRepository } from '../src/repos/pg/charts.js';
import { createAiFacts } from '../src/services/aiFacts.js';
import { createMemoryAiJobRepository } from '../src/repositories/aiJobs.js';
import { createDomainApp, createStubProvider, emptyChartRepository, principalResolver, seedChart, testAiConfig } from './b8-4-fixtures.js';

const address = process.env.HOROSA_TEST_PG_URL;
if (!address) throw new Error('Explicit task-owned PostgreSQL URL required');
const url = new URL(address);
if (url.protocol !== 'postgresql:' || url.hostname !== '127.0.0.1' || url.port !== '55435' ||
    url.username !== 'horosa_test' || url.password || url.pathname !== '/horosa_test_ai_requests' || url.search || url.hash)
  throw new Error('Unsafe AI request fixture address');
const pool = new pg.Pool({ connectionString: address, max: 20 });
const driver = createNodePgDriver(pool);
const secret = 'synthetic-trial-hmac-secret-at-least-32-bytes';
const device = () => randomBytes(32).toString('base64url');
const limits = { globalDailyLimit: 200, globalTrialLimit: 500, identityLimit: 5 };
const route = { model: 'model', routeId: 'route', mappingId: 'mapping' };
// This callback represents the trusted server route selector. It is never a request-body field.
const selector = async (_tx: PgDriver) => route;
const trial = (db = driver, enabledSelector: typeof selector | null = selector) =>
  (createPgTrialQuota as unknown as (d: PgTransactionalDriver, s: string, l: typeof limits,
    o: { selectEnabled?: typeof selector }) => ReturnType<typeof createPgTrialQuota>)(db, secret, limits,
    enabledSelector ? { selectEnabled: enabledSelector } : {});
const daily = async () => Number((await pool.query("SELECT COALESCE((SELECT request_count FROM ai_chat_daily_usage WHERE owner_id=''),0) AS n")).rows[0].n);

async function waitForLock(marker: string): Promise<void> {
  for (let i = 0; i < 100; i++) {
    const result = await pool.query("SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND position($1 in query)>0", [marker]);
    if (result.rows[0].n > 0) return;
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  throw new Error('Expected lock wait was not observed');
}

describe('legacy AI admission switch on task-owned PostgreSQL', () => {
  beforeEach(async () => {
    const identity = await pool.query('SELECT current_database() AS db,current_user AS role,inet_server_port() AS port');
    expect(identity.rows).toEqual([{ db: 'horosa_test_ai_requests', role: 'horosa_test', port: 5432 }]);
    await pool.query('DROP SCHEMA IF EXISTS quality CASCADE; DROP SCHEMA public CASCADE; CREATE SCHEMA public');
    await migrateConsoleDatabase({ pool, allowBootstrap: true });
    for (const name of ['202611100001_chat_quota.sql', '202611110001_trial.sql']) {
      await pool.query((await readFile(new URL(`../migrations/ai/${name}`, import.meta.url), 'utf8')).split('-- Down Migration')[0]!);
    }
  }, 30_000);
  afterAll(() => pool.end());

  it('uses the live enabled global limit for simultaneous trial admissions', async () => {
    await pool.query('UPDATE ai_commerce_state SET enabled=true,global_daily_limit=2');
    const results = await Promise.allSettled(Array.from({ length: 8 }, (_, i) => trial().reserve(device(), `192.0.2.${i + 1}`)));
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(2);
    expect(results.filter(r => r.status === 'rejected' && r.reason?.code === 'AI_DAILY_QUOTA_EXCEEDED')).toHaveLength(6);
    expect(await daily()).toBe(2);
  }, 30_000);

  it('observes a limit update which holds the switch before trial admission', async () => {
    await pool.query('UPDATE ai_commerce_state SET enabled=true,global_daily_limit=20');
    const writer = await pool.connect();
    try {
      await writer.query('BEGIN');
      await writer.query('UPDATE ai_commerce_state SET global_daily_limit=1 WHERE singleton=true');
      const results = Promise.allSettled(Array.from({ length: 4 }, (_, i) => trial().reserve(device(), `198.51.100.${i + 1}`)));
      await waitForLock('ai_commerce_state');
      await writer.query('COMMIT');
      const settled = await results;
      expect(settled.filter(r => r.status === 'fulfilled')).toHaveLength(1);
      expect(settled.filter(r => r.status === 'rejected' && r.reason?.code === 'AI_DAILY_QUOTA_EXCEEDED')).toHaveLength(3);
      expect(await daily()).toBe(1);
    } finally { await writer.query('ROLLBACK').catch(() => undefined); writer.release(); }
  }, 30_000);

  it('keeps a disabled admission on the old path and blocks activation until it commits', async () => {
    let resume!: () => void, entered!: () => void;
    const gate = new Promise<void>(resolve => { resume = resolve; });
    const reserved = new Promise<void>(resolve => { entered = resolve; });
    const delayed: PgTransactionalDriver = { query: q => driver.query(q), withTransaction: work => driver.withTransaction(tx => work({
      query: async q => { const result = await tx.query(q); if (q.text.includes('INSERT INTO ai_chat_daily_usage')) { entered(); await gate; } return result; },
    })) };
    const old = trial(delayed).reserve(device(), '203.0.113.1');
    await reserved;
    const update = pool.query('UPDATE ai_commerce_state SET enabled=true WHERE singleton=true');
    try { await waitForLock('UPDATE ai_commerce_state'); } finally { resume(); }
    await old;
    await update;
    await expect(trial(driver, null).reserve(device(), '203.0.113.2')).rejects.toMatchObject({ code: 'AI_TRIAL_UNAVAILABLE' });
    expect(await daily()).toBe(1);
  }, 30_000);

  it('fails closed on an enabled legacy chat or trial without a trusted upgraded route', async () => {
    await pool.query('UPDATE ai_commerce_state SET enabled=true');
    await expect(trial(driver, null).reserve(device(), '192.0.2.1')).rejects.toMatchObject({ code: 'AI_TRIAL_UNAVAILABLE' });
    await expect(createPgChatQuota(driver, { userDailyLimit: 10, globalDailyLimit: 200 }).reserve('owner')).rejects.toMatchObject({ code: 'AI_QUOTA_UNAVAILABLE' });
    expect(await daily()).toBe(0);
  }, 30_000);

  it('can fence non-production legacy chat without introducing a legacy daily quota', async () => {
    const makeQuota = createPgChatQuota as unknown as (d: PgTransactionalDriver, limits: { userDailyLimit:number;globalDailyLimit:number },
      options: { enforceLegacyDaily: boolean }) => ReturnType<typeof createPgChatQuota>;
    const q = makeQuota(driver, { userDailyLimit: 10, globalDailyLimit: 200 }, { enforceLegacyDaily: false });
    await q.reserve('owner');
    expect(await daily()).toBe(0);
    await pool.query('UPDATE ai_commerce_state SET enabled=true');
    await expect(q.reserve('owner')).rejects.toMatchObject({ code: 'AI_QUOTA_UNAVAILABLE' });
  }, 30_000);

  it('does not enqueue a v1 analysis through the legacy provider after activation', async () => {
    const chartId='33333333-3333-4333-8333-333333333333', charts=emptyChartRepository(),jobs=createMemoryAiJobRepository();
    seedChart(charts,{id:chartId,userId:'owner',name:'synthetic'});
    const provider=createStubProvider({configuration:testAiConfig()});
    const create=createAiRuntime as unknown as (options: Parameters<typeof createAiRuntime>[0]&{admissionDriver:PgTransactionalDriver})=>ReturnType<typeof createAiRuntime>;
    const runtime=create({charts,jobs,facts:createAiFacts(),provider,resolvePrincipal:principalResolver('owner'),admissionDriver:driver});
    const app=await createDomainApp(runtime.handlers);
    try {
      const preview=await app.inject({method:'POST',url:'/api/v1/ai/preview',headers:{'content-type':'application/json'},payload:JSON.stringify({sourceChartIds:[chartId]})});
      expect(preview.statusCode).toBe(200);
      await pool.query('UPDATE ai_commerce_state SET enabled=true');
      const result=await app.inject({method:'POST',url:'/api/v1/ai/analyses',headers:{'content-type':'application/json'},payload:JSON.stringify({
        sourceChartIds:[chartId],question:'synthetic',template:'general',shareConfirmed:true,previewHash:preview.json().previewHash,
      })});
      expect(result.statusCode).toBe(503);
      expect(jobs.all()).toEqual([]);
    } finally { await app.close(); }
  }, 30_000);

  it('finishes a disabled v1 analysis admission before activation obtains the switch', async () => {
    const chartId='33333333-3333-4333-8333-333333333333', charts=emptyChartRepository(),jobs=createMemoryAiJobRepository();
    seedChart(charts,{id:chartId,userId:'owner',name:'synthetic'});
    let resume!:()=>void,entered!:()=>void;
    const gate=new Promise<void>(resolve=>{resume=resolve;}),locked=new Promise<void>(resolve=>{entered=resolve;});
    const delayed: PgTransactionalDriver={query:q=>driver.query(q),withTransaction:work=>driver.withTransaction(tx=>work({query:async q=>{
      const result=await tx.query(q);if(q.text.includes('SELECT enabled,paused,global_daily_limit FROM ai_commerce_state')){entered();await gate;}return result;
    }}))};
    const create=createAiRuntime as unknown as (options: Parameters<typeof createAiRuntime>[0]&{admissionDriver:PgTransactionalDriver})=>ReturnType<typeof createAiRuntime>;
    const runtime=create({charts,jobs,facts:createAiFacts(),provider:createStubProvider({configuration:testAiConfig()}),resolvePrincipal:principalResolver('owner'),admissionDriver:delayed});
    const app=await createDomainApp(runtime.handlers);
    try {
      const preview=await app.inject({method:'POST',url:'/api/v1/ai/preview',headers:{'content-type':'application/json'},payload:JSON.stringify({sourceChartIds:[chartId]})});
      const submit=app.inject({method:'POST',url:'/api/v1/ai/analyses',headers:{'content-type':'application/json'},payload:JSON.stringify({
        sourceChartIds:[chartId],question:'synthetic',template:'general',shareConfirmed:true,previewHash:preview.json().previewHash,
      })});
      await locked;
      const enable=pool.query('UPDATE ai_commerce_state SET enabled=true WHERE singleton=true');
      try { await waitForLock('UPDATE ai_commerce_state'); } finally { resume(); }
      expect((await submit).statusCode).toBe(202);
      await enable;
      await runtime.whenIdle();
      expect(jobs.all()).toHaveLength(1);
    } finally { resume(); await app.close(); }
  }, 30_000);

  it('does not send a legacy analysis if its fenced admission transaction rolls back', async () => {
    const chartId='33333333-3333-4333-8333-333333333333', charts=emptyChartRepository(),jobs=createMemoryAiJobRepository();
    seedChart(charts,{id:chartId,userId:'owner',name:'synthetic'});
    const provider=createStubProvider({configuration:testAiConfig()});
    const rollback:PgTransactionalDriver={query:q=>driver.query(q),withTransaction:work=>driver.withTransaction(async tx=>{
      await work(tx);throw new Error('synthetic transaction rollback');
    })};
    const runtime=createAiRuntime({charts,jobs,facts:createAiFacts(),provider,resolvePrincipal:principalResolver('owner'),admissionDriver:rollback});
    const app=await createDomainApp(runtime.handlers);
    try {
      const preview=await app.inject({method:'POST',url:'/api/v1/ai/preview',headers:{'content-type':'application/json'},payload:JSON.stringify({sourceChartIds:[chartId]})});
      const result=await app.inject({method:'POST',url:'/api/v1/ai/analyses',headers:{'content-type':'application/json'},payload:JSON.stringify({
        sourceChartIds:[chartId],question:'synthetic',template:'general',shareConfirmed:true,previewHash:preview.json().previewHash,
      })});
      expect(result.statusCode).toBeGreaterThanOrEqual(500);
      await runtime.whenIdle();
      expect(provider.calls).toEqual([]);
      expect(jobs.all()).toEqual([]);
    } finally {await app.close();}
  },30_000);

  it('fails closed on missing singleton or partially missing migrated state', async () => {
    await pool.query('DELETE FROM ai_commerce_state');
    await expect(trial().reserve(device(), '192.0.2.1')).rejects.toMatchObject({ code: 'AI_TRIAL_UNAVAILABLE' });
    await pool.query('DROP TABLE ai_commerce_state CASCADE');
    await expect(trial().reserve(device(), '192.0.2.2')).rejects.toMatchObject({ code: 'AI_TRIAL_UNAVAILABLE' });
    expect(await daily()).toBe(0);
  }, 30_000);

  it('reads current owner-scoped saved facts and locks source rows through verification',async()=>{
    const chartId='33333333-3333-4333-8333-333333333333';
    const memory=emptyChartRepository();
    const chart=seedChart(memory,{id:chartId,userId:'owner',name:'synthetic',resultJson:'{"kind":"bazi","value":1}'});
    await pool.query("INSERT INTO accounts(id,email,role,status) VALUES('owner','owner@example.test','USER','ACTIVE'),('other','other@example.test','USER','ACTIVE')");
    await createPgChartRepository(driver).insert(chart);
    const sources=createAnalysisSources({driver});
    const preview=await sources.preview('owner',[chartId]);
    expect(preview.sourceSummaries).toHaveLength(1);
    expect(preview.previewHash).toMatch(/^[a-f0-9]{64}$/);
    await expect(sources.preview('other',[chartId])).rejects.toMatchObject({code:'NOT_FOUND'});
    await pool.query('UPDATE saved_charts SET result_json=$2::json WHERE id=$1',[chartId,'{"kind":"bazi","value":2}']);
    await expect(driver.withTransaction(tx=>sources.verifyInTransaction(tx,'owner',[chartId],preview.previewHash))).rejects.toMatchObject({code:'AI_PREVIEW_CHANGED'});
    const current=await sources.preview('owner',[chartId]);
    let verified!:()=>void,resume!:()=>void;
    const locked=new Promise<void>(resolve=>{verified=resolve;}),gate=new Promise<void>(resolve=>{resume=resolve;});
    const admission=driver.withTransaction(async tx=>{await sources.verifyInTransaction(tx,'owner',[chartId],current.previewHash);verified();await gate;});
    await locked;
    const edit=pool.query("UPDATE saved_charts SET result_json='{}'::json WHERE id=$1",[chartId]);
    try{await waitForLock('UPDATE saved_charts');}finally{resume();}
    await admission;await edit;
    await pool.query('DROP TABLE saved_charts');
    await expect(sources.preview('owner',[chartId])).rejects.toMatchObject({code:'AI_UNAVAILABLE'});
  },30_000);

  it('rejects altered migration evidence instead of treating it as legacy mode', async () => {
    await pool.query("UPDATE admin_schema_migrations SET sha256=repeat('0',64) WHERE name='console/007_ai_requests.sql'");
    await expect(trial().reserve(device(), '192.0.2.1')).rejects.toMatchObject({ code: 'AI_TRIAL_UNAVAILABLE' });
    expect(await daily()).toBe(0);
  }, 30_000);

  it('allows the genuine pre-migration legacy mode and fences an installing CLI', async () => {
    await pool.query('DROP SCHEMA IF EXISTS quality CASCADE; DROP SCHEMA public CASCADE; CREATE SCHEMA public');
    for (const name of ['202611100001_chat_quota.sql', '202611110001_trial.sql'])
      await pool.query((await readFile(new URL(`../migrations/ai/${name}`, import.meta.url), 'utf8')).split('-- Down Migration')[0]!);
    let resume!: () => void, entered!: () => void;
    const gate = new Promise<void>(resolve => { resume = resolve; });
    const reserved = new Promise<void>(resolve => { entered = resolve; });
    const delayed: PgTransactionalDriver = { query: q => driver.query(q), withTransaction: work => driver.withTransaction(tx => work({
      query: async q => { const result = await tx.query(q); if (q.text.includes('INSERT INTO ai_chat_daily_usage')) { entered(); await gate; } return result; },
    })) };
    const old = trial(delayed).reserve(device(), '192.0.2.1');
    await reserved;
    const migration = migrateConsoleDatabase({ pool, allowBootstrap: true });
    try { await waitForLock('pg_advisory_xact_lock'); } finally { resume(); }
    expect(await old).toEqual({ mode: 'legacy' });
    expect((await migration).applied).toContain('console/007_ai_requests.sql');
    expect(await daily()).toBe(1);
  }, 30_000);
});
