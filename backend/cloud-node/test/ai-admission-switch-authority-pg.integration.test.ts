import pg from 'pg';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { lockAiAdmissionSwitch } from '../src/ai/admissionSwitch.js';
import { migrateConsoleDatabase } from '../src/console/cli.js';
import { query } from '../src/repos/pg/driver.js';
import { createNodePgDriver } from '../src/repos/pg/nodeDriver.js';

const address = process.env.HOROSA_TEST_PG_URL;
if (!address) throw new Error('Explicit task-owned PostgreSQL URL required');
const url = new URL(address);
if (url.protocol !== 'postgresql:' || url.hostname !== '127.0.0.1' || url.port !== '55435' ||
    url.username !== 'horosa_test' || url.password || url.pathname !== '/horosa_test_ai_requests' || url.search || url.hash)
  throw new Error('Unsafe admission switch fixture address');
const pool = new pg.Pool({ connectionString: address, max: 8 });
const driver = createNodePgDriver(pool);
const name = 'console/008_ai_capability_authority.sql';
const readSwitch = () => driver.withTransaction(async tx => {
  await tx.query(query("SELECT set_config('lock_timeout','3s',true),set_config('statement_timeout','5s',true)"));
  return lockAiAdmissionSwitch(tx);
});

async function removeAuthority(): Promise<void> {
  await pool.query(`DROP TRIGGER ai_authority_connection_immutable ON admin_ai_provider_connections;
    DROP TRIGGER ai_authority_snapshot_immutable ON admin_ai_provider_snapshots;
    DROP TRIGGER ai_authority_audit_immutable ON admin_audit_events;
    DROP TABLE ai_legacy_capability_attestations;
    DROP FUNCTION ai_authority_reject_mutation();`);
  await pool.query('DELETE FROM admin_schema_migrations WHERE name=$1', [name]);
}

describe('008 installation detection at the admission switch', () => {
  beforeEach(async () => {
    const identity = await pool.query('SELECT current_database() AS db,current_user AS role,inet_server_port() AS port');
    expect(identity.rows).toEqual([{db:'horosa_test_ai_requests',role:'horosa_test',port:5432}]);
    await pool.query('DROP SCHEMA IF EXISTS quality CASCADE; DROP SCHEMA public CASCADE; CREATE SCHEMA public');
    await migrateConsoleDatabase({pool,allowBootstrap:true});
  },30_000);
  afterAll(() => pool.end());

  it('retains legacy mode when 008 is completely absent and the switch is disabled', async () => {
    await removeAuthority();
    await expect(readSwitch()).resolves.toMatchObject({enabled:false,paused:false});
  });
  it('allows a real complete installation in either switch mode', async () => {
    await expect(readSwitch()).resolves.toMatchObject({enabled:false});
    await pool.query('UPDATE ai_commerce_state SET enabled=true');
    await expect(readSwitch()).resolves.toMatchObject({enabled:true});
  });
  it('reads the enabled public switch instead of a disabled session-local shadow', async () => {
    await pool.query('UPDATE public.ai_commerce_state SET enabled=true');
    const result=await driver.withTransaction(async tx=>{
      await tx.query(query(`CREATE TEMP TABLE ai_commerce_state
        (singleton boolean,enabled boolean,paused boolean,global_daily_limit integer) ON COMMIT DROP`));
      await tx.query(query('INSERT INTO pg_temp.ai_commerce_state VALUES(true,false,false,200)'));
      return lockAiAdmissionSwitch(tx);
    });
    expect(result).toMatchObject({enabled:true});
  });
  it('rejects drift in the public migration ledger even if a temporary shadow has valid hashes', async () => {
    await expect(driver.withTransaction(async tx=>{
      await tx.query(query('CREATE TEMP TABLE admin_schema_migrations ON COMMIT DROP AS SELECT * FROM public.admin_schema_migrations'));
      await tx.query(query("UPDATE public.admin_schema_migrations SET sha256=repeat('0',64) WHERE name='console/008_ai_capability_authority.sql'"));
      return lockAiAdmissionSwitch(tx);
    })).rejects.toMatchObject({status:503,code:'AI_NOT_CONFIGURED'});
  });
  it('cannot use a temporary shadow when a required public relation is missing', async () => {
    await expect(driver.withTransaction(async tx=>{
      await tx.query(query('DROP TABLE public.ai_calls CASCADE'));
      await tx.query(query('CREATE TEMP TABLE ai_calls(id text) ON COMMIT DROP'));
      return lockAiAdmissionSwitch(tx);
    })).rejects.toMatchObject({status:503,code:'AI_NOT_CONFIGURED'});
  });
  it.each([false,true])('blocks absent 008 evidence while enabled=%s',async enabled => {
    await removeAuthority();
    await pool.query('UPDATE ai_commerce_state SET enabled=$1',[enabled]);
    if(enabled) await expect(readSwitch()).rejects.toMatchObject({status:503,code:'AI_NOT_CONFIGURED'});
    else await expect(readSwitch()).resolves.toMatchObject({enabled:false});
  });
  it.each([false,true])('blocks missing 008 migration row while enabled=%s',async enabled => {
    await pool.query('DELETE FROM admin_schema_migrations WHERE name=$1',[name]);
    await pool.query('UPDATE ai_commerce_state SET enabled=$1',[enabled]);
    await expect(readSwitch()).rejects.toMatchObject({status:503,code:'AI_NOT_CONFIGURED'});
  });
  it.each([false,true])('blocks missing 008 table while enabled=%s',async enabled => {
    await pool.query('DROP TABLE ai_legacy_capability_attestations');
    await pool.query('UPDATE ai_commerce_state SET enabled=$1',[enabled]);
    await expect(readSwitch()).rejects.toMatchObject({status:503,code:'AI_NOT_CONFIGURED'});
  });
  it.each([false,true])('blocks an altered 008 migration hash while enabled=%s',async enabled => {
    await pool.query("UPDATE admin_schema_migrations SET sha256=repeat('0',64) WHERE name=$1",[name]);
    await pool.query('UPDATE ai_commerce_state SET enabled=$1',[enabled]);
    await expect(readSwitch()).rejects.toMatchObject({status:503,code:'AI_NOT_CONFIGURED'});
  });
  it.each([false,true])('blocks a missing authority trigger while enabled=%s',async enabled => {
    await pool.query('DROP TRIGGER ai_authority_connection_immutable ON admin_ai_provider_connections');
    await pool.query('UPDATE ai_commerce_state SET enabled=$1',[enabled]);
    await expect(readSwitch()).rejects.toMatchObject({status:503,code:'AI_NOT_CONFIGURED'});
  });
  it.each([false,true])('blocks a disabled authority trigger while enabled=%s',async enabled => {
    await pool.query('ALTER TABLE admin_ai_provider_snapshots DISABLE TRIGGER ai_authority_snapshot_immutable');
    await pool.query('UPDATE ai_commerce_state SET enabled=$1',[enabled]);
    await expect(readSwitch()).rejects.toMatchObject({status:503,code:'AI_NOT_CONFIGURED'});
  });
  it('rejects residual authority guards when both table and migration row are gone',async()=>{
    await pool.query('DROP TABLE ai_legacy_capability_attestations');
    await pool.query('DELETE FROM admin_schema_migrations WHERE name=$1',[name]);
    await expect(readSwitch()).rejects.toMatchObject({status:503,code:'AI_NOT_CONFIGURED'});
  });
  it('fails closed if a relation lock cannot be acquired before deciding',async()=>{
    const holder=await pool.connect();
    try {
      await holder.query('BEGIN');
      await holder.query('LOCK TABLE ai_legacy_capability_attestations IN ACCESS EXCLUSIVE MODE');
      const work=readSwitch();
      await expect(work).rejects.toThrow();
    } finally {await holder.query('ROLLBACK').catch(()=>undefined);holder.release();}
  },15_000);
});
