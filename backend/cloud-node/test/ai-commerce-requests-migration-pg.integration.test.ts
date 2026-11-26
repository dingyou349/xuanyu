import pg from 'pg';
import { readFile } from 'node:fs/promises';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { migrateConsoleDatabase, verifyActivationStorage } from '../src/console/cli.js';
import { createNodePgDriver } from '../src/repos/pg/nodeDriver.js';

const address = process.env.HOROSA_TEST_PG_URL;
if (!address) throw new Error('Explicit task-owned PostgreSQL URL required');
const url = new URL(address);
if (url.protocol !== 'postgresql:' || url.hostname !== '127.0.0.1' || url.port !== '55435' ||
    url.username !== 'horosa_test' || url.password || url.pathname !== '/horosa_test_ai_requests' || url.search || url.hash)
  throw new Error('Unsafe AI request migration fixture address');
const pool = new pg.Pool({ connectionString: address, max: 4 });

describe('durable AI analysis migration on task-owned PostgreSQL', () => {
  beforeEach(async () => {
    // The URL and database identity are both checked before every destructive reset.
    const identity = await pool.query('SELECT current_database() AS db,current_user AS role,inet_server_port() AS port');
    expect(identity.rows).toEqual([{ db: 'horosa_test_ai_requests', role: 'horosa_test', port: 5432 }]);
    await pool.query('DROP SCHEMA IF EXISTS quality CASCADE; DROP SCHEMA public CASCADE; CREATE SCHEMA public');
  }, 30_000);
  afterAll(() => pool.end());

  it('registers durable task storage without assuming the separate legacy jobs migration', async () => {
    const result = await migrateConsoleDatabase({ pool, allowBootstrap: true });
    expect(result.applied).toContain('console/007_ai_requests.sql');
    const relations = await pool.query("SELECT to_regclass('public.ai_jobs') AS legacy,to_regclass('public.ai_analysis_tasks') AS tasks,to_regclass('public.ai_analysis_admissions') AS admissions");
    expect(relations.rows).toEqual([{ legacy: null, tasks: 'ai_analysis_tasks', admissions: 'ai_analysis_admissions' }]);
    expect(await migrateConsoleDatabase({ pool, allowBootstrap: false })).toEqual({ baseline: 'unchanged', applied: [] });
  }, 30_000);

  it('preserves separately installed legacy jobs and admissions byte for byte', async () => {
    const legacy = await readFile(new URL('../migrations/1700000000010_ai_jobs.sql', import.meta.url), 'utf8');
    await pool.query(legacy.split('-- Down Migration')[0]!);
    await pool.query("INSERT INTO ai_jobs(id,user_id,status,question,version) VALUES('old-job','old-owner','SUCCEEDED','old',7)");
    await pool.query("INSERT INTO ai_admissions(id,user_id,created_at) VALUES('old-admission','old-owner','2026-11-13T00:00:00.123456Z')");
    const before = (await pool.query("SELECT (SELECT row_to_json(j)::text FROM ai_jobs j WHERE id='old-job') AS job,(SELECT row_to_json(a)::text FROM ai_admissions a WHERE id='old-admission') AS admission")).rows;
    await migrateConsoleDatabase({ pool, allowBootstrap: true });
    const after = (await pool.query("SELECT (SELECT row_to_json(j)::text FROM ai_jobs j WHERE id='old-job') AS job,(SELECT row_to_json(a)::text FROM ai_admissions a WHERE id='old-admission') AS admission")).rows;
    expect(after).toEqual(before);
  }, 30_000);

  it('binds each analysis job to one analysis reservation and the same account', async () => {
    await migrateConsoleDatabase({ pool, allowBootstrap: true });
    const fields = (await pool.query("SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='ai_analysis_tasks' ORDER BY column_name")).rows.map(row => row.column_name);
    expect(fields).toEqual(expect.arrayContaining(['call_id','user_id','operation','status','generation','source_ids_json','summaries_json','question','template','prompt_version']));
    await pool.query(`
      INSERT INTO accounts(id,email,role,status) VALUES ('owner','owner@example.test','USER','ACTIVE'),('other','other@example.test','USER','ACTIVE');
      INSERT INTO ai_platform_models(id) VALUES('model');
      INSERT INTO ai_platform_model_versions(model_id,version,display_name,enabled,supports_chat,supports_analysis,max_output_tokens) VALUES('model',1,'Model',true,true,true,100);
      INSERT INTO ai_route_versions(id,model_id,model_version,version) VALUES('route','model',1,1);
      INSERT INTO ai_calls(id,user_id,operation,idempotency_key,request_digest,model_id,route_id,quota_day,units,state,free_counted)
        VALUES('analysis-call','owner','analysis','analysis-key',repeat('a',64),'model','route','2026-11-13',1,'RESERVED',true),
              ('other-analysis-call','owner','analysis','other-key',repeat('c',64),'model','route','2026-11-13',1,'RESERVED',true),
              ('chat-call','owner','chat','chat-key',repeat('b',64),'model','route','2026-11-13',1,'RESERVED',true);
    `);
    const insert = `INSERT INTO ai_analysis_tasks(id,call_id,user_id,source_ids_json,summaries_json,question,template,prompt_version)
      VALUES($1,$2,$3,'["chart"]'::jsonb,'[]'::jsonb,'question','general','v1')`;
    await pool.query(insert, ['job','analysis-call','owner']);
    expect((await pool.query("SELECT status,generation::int FROM ai_analysis_tasks WHERE id='job'")).rows).toEqual([{status:'QUEUED',generation:0}]);
    await expect(pool.query(insert, ['duplicate','analysis-call','owner'])).rejects.toMatchObject({code:'23505'});
    await expect(pool.query(insert, ['wrong-owner','other-analysis-call','other'])).rejects.toMatchObject({code:'23503'});
    await expect(pool.query(insert, ['chat-job','chat-call','owner'])).rejects.toMatchObject({code:'23503'});
    await expect(pool.query("UPDATE ai_analysis_tasks SET status='INVENTED' WHERE id='job'")).rejects.toMatchObject({code:'23514'});
  }, 30_000);

  it('retains a recent admission after its task is removed', async () => {
    await migrateConsoleDatabase({ pool, allowBootstrap: true });
    const fields = (await pool.query("SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='ai_analysis_admissions' ORDER BY column_name")).rows.map(row => row.column_name);
    expect(fields).toEqual(expect.arrayContaining(['task_id','user_id','created_at']));
    // The linked task is deleted only after its call is final; admission remains
    // for the existing 60-second throttle window.
    await pool.query(`
      INSERT INTO accounts(id,email,role,status) VALUES('owner','owner@example.test','USER','ACTIVE');
      INSERT INTO ai_platform_models(id) VALUES('model');
      INSERT INTO ai_platform_model_versions(model_id,version,display_name,enabled,supports_chat,supports_analysis,max_output_tokens) VALUES('model',1,'Model',true,true,true,100);
      INSERT INTO ai_route_versions(id,model_id,model_version,version) VALUES('route','model',1,1);
      INSERT INTO ai_calls(id,user_id,operation,idempotency_key,request_digest,model_id,route_id,quota_day,units,state,free_counted)
        VALUES('call','owner','analysis','key',repeat('a',64),'model','route','2026-11-13',1,'RELEASED',false);
      INSERT INTO ai_analysis_tasks(id,call_id,user_id,source_ids_json,summaries_json,question,template,prompt_version,status)
        VALUES('job','call','owner','["chart"]','[]','question','general','v1','CANCELLED');
      INSERT INTO ai_analysis_admissions(id,task_id,user_id) VALUES('admission','job','owner');
      DELETE FROM ai_analysis_tasks WHERE id='job';
    `);
    expect((await pool.query("SELECT task_id,user_id FROM ai_analysis_admissions WHERE id='admission'")).rows).toEqual([{task_id:null,user_id:'owner'}]);
  }, 30_000);

  it('blocks activation verification when durable task storage is missing', async () => {
    await migrateConsoleDatabase({ pool, allowBootstrap: true });
    const driver = createNodePgDriver(pool);
    expect(await driver.withTransaction(tx => verifyActivationStorage(tx))).toBe(true);
    await pool.query('DROP TABLE ai_analysis_admissions');
    expect(await driver.withTransaction(tx => verifyActivationStorage(tx))).toBe(false);
  }, 30_000);

  it('rejects task schema drift and leaves the prior migration ledger unchanged', async () => {
    await migrateConsoleDatabase({ pool, allowBootstrap: true });
    const before = (await pool.query('SELECT name,sha256,disposition FROM admin_schema_migrations ORDER BY name')).rows;
    await pool.query('ALTER TABLE ai_analysis_tasks ALTER COLUMN generation DROP NOT NULL');
    await expect(migrateConsoleDatabase({ pool, allowBootstrap: false })).rejects.toThrow(/incompatible/i);
    expect((await pool.query('SELECT name,sha256,disposition FROM admin_schema_migrations ORDER BY name')).rows).toEqual(before);
  }, 30_000);

  it('rejects a modified task migration hash without partially writing schema', async () => {
    await migrateConsoleDatabase({ pool, allowBootstrap: true });
    await pool.query("UPDATE admin_schema_migrations SET sha256=repeat('0',64) WHERE name='console/007_ai_requests.sql'");
    const before = (await pool.query('SELECT name,sha256,disposition FROM admin_schema_migrations ORDER BY name')).rows;
    await expect(migrateConsoleDatabase({ pool, allowBootstrap: false })).rejects.toThrow(/hash|drift/i);
    expect((await pool.query('SELECT name,sha256,disposition FROM admin_schema_migrations ORDER BY name')).rows).toEqual(before);
    expect((await pool.query("SELECT to_regclass('public.ai_analysis_tasks') AS tasks,to_regclass('public.ai_analysis_admissions') AS admissions")).rows)
      .toEqual([{tasks:'ai_analysis_tasks',admissions:'ai_analysis_admissions'}]);
  }, 30_000);
});
