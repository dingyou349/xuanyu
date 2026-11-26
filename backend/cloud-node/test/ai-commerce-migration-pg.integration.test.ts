import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { migrateConsoleDatabase } from '../src/console/cli.js';

const address = process.env.HOROSA_TEST_PG_URL;
const suite = address ? describe : describe.skip;
const migrationName = 'console/005_ai_commerce.sql';
const oldMigrations = ['1700000000000_baseline.sql', 'console/001_console.sql', 'quality/001_quality.sql',
  'quality/002_commands.sql', 'ai/202611100002_auth_throttle.sql', 'console/002_product_version.sql',
  'console/003_model_policy.sql', 'console/004_ai_providers.sql'];

suite('additive AI commerce migration on isolated PostgreSQL', () => {
  // This suite destroys only this exact dedicated synthetic database's schemas.
  const url = new URL(address ?? 'postgresql://horosa_test@127.0.0.1:55435/horosa_test_ai_commerce');
  if (url.hostname !== '127.0.0.1' || url.port !== '55435' || url.pathname !== '/horosa_test_ai_commerce' || url.username !== 'horosa_test')
    throw new Error('Refusing migration fixture outside the dedicated local synthetic database');
  const pool = new pg.Pool({ connectionString: url.toString(), max: 2 });
  afterAll(() => pool.end());
  beforeEach(async () => {
    expect((await pool.query('SELECT current_database() AS name')).rows[0].name).toBe('horosa_test_ai_commerce');
    await pool.query('DROP SCHEMA IF EXISTS quality CASCADE; DROP SCHEMA public CASCADE; CREATE SCHEMA public');
    // Reproduce the eight pre-upgrade migrations and their exact ledger hashes.
    await pool.query('CREATE TABLE admin_schema_migrations(name text PRIMARY KEY,sha256 text NOT NULL,disposition text NOT NULL,applied_at timestamptz NOT NULL DEFAULT now())');
    for (const name of oldMigrations) {
      const raw = await readFile(new URL(`../migrations/${name}`, import.meta.url), 'utf8');
      await pool.query(raw.split('-- Down Migration')[0]!);
      await pool.query('INSERT INTO admin_schema_migrations(name,sha256,disposition) VALUES($1,$2,$3)',
        [name, createHash('sha256').update(raw).digest('hex'), 'applied-or-existing']);
    }
    const quota = await readFile(new URL('../migrations/ai/202611100001_chat_quota.sql', import.meta.url), 'utf8');
    await pool.query(quota.split('-- Down Migration')[0]!);
    await pool.query(`
      INSERT INTO accounts(id,created_at,email,role,status) VALUES('user','2026-11-13T00:00:00.123456Z','fixture@example.test','USER','ACTIVE');
      INSERT INTO products(id,created_at,name,amount_fen,duration_days,enabled) VALUES('product','2026-11-13T00:00:00.123456Z','Legacy',12345,30,true);
      INSERT INTO purchase_orders(id,created_at,user_id,product_id,product_name,amount_fen,duration_days,status,refund_requested,version)
        VALUES('order','2026-11-13T00:00:00.123456Z','user','product','Frozen legacy',999,20,'PAID',false,3);
      INSERT INTO entitlements(id,created_at,order_id,user_id,product_id,starts_at,expires_at,revoked)
        VALUES('entitlement','2026-11-13T00:00:00.123456Z','order','user','product','2026-11-13T00:00:00.123456Z','2026-12-03T00:00:00.123456Z',false);
      INSERT INTO admin_membership_grants(id,created_at,user_id,product_id,starts_at,expires_at,reason,actor_id)
        VALUES('grant',now(),'user','product','2026-11-13T00:00:00.123456Z','2026-12-03T00:00:00.123456Z','synthetic','user');
      INSERT INTO ai_chat_daily_usage(quota_day,owner_id,request_count) VALUES('2026-11-13','global',199),('2026-11-13','user',7);
    `);
  });
  async function legacyRows() {
    const result: Record<string, unknown> = {};
    for (const table of ['accounts','products','purchase_orders','entitlements','admin_membership_grants','ai_chat_daily_usage']) {
      result[table] = (await pool.query(`SELECT row_to_json(t)::text AS row FROM ${table} t ORDER BY row_to_json(t)::text`)).rows;
    }
    return result;
  }
  async function ledger() { return (await pool.query('SELECT name,sha256,disposition,applied_at::text FROM admin_schema_migrations ORDER BY name')).rows; }

  it('adds disabled storage exactly once without rewriting legacy commerce, microseconds or daily counters', async () => {
    const before = await legacyRows(), priorLedger = await ledger();
    const result = await migrateConsoleDatabase({ pool, allowBootstrap: false });
    expect(result).toEqual({ baseline: 'unchanged', applied: [migrationName] });
    expect((await pool.query('SELECT enabled,version::int FROM ai_commerce_state')).rows).toEqual([{ enabled: false, version: 0 }]);
    for (const table of ['ai_product_rules','ai_order_snapshots','ai_grant_snapshots','ai_benefits','ai_calls'])
      expect((await pool.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n).toBe(0);
    expect(await legacyRows()).toEqual(before);
    expect(JSON.stringify(before)).toContain('.123456');
    expect((await ledger()).filter(row => row.name !== migrationName)).toEqual(priorLedger);
    const once = await ledger();
    expect(await migrateConsoleDatabase({ pool, allowBootstrap: false })).toEqual({ baseline: 'unchanged', applied: [] });
    expect(await ledger()).toEqual(once);
    expect(await legacyRows()).toEqual(before);
  });

  it('rejects an incompatible preexisting table and rolls back all migration writes', async () => {
    await pool.query('CREATE TABLE ai_calls(id integer PRIMARY KEY)');
    const before = await legacyRows(), priorLedger = await ledger();
    await expect(migrateConsoleDatabase({ pool, allowBootstrap: false })).rejects.toThrow(/incompatible/i);
    expect(await ledger()).toEqual(priorLedger);
    expect(await legacyRows()).toEqual(before);
    expect((await pool.query("SELECT to_regclass('public.ai_commerce_state') AS state")).rows[0].state).toBeNull();
    expect((await pool.query("SELECT count(*)::int AS n FROM pg_namespace WHERE nspname LIKE 'admin_verify_%'")).rows[0].n).toBe(0);
  });

  it('rejects a changed migration hash without any partial writes', async () => {
    await pool.query('INSERT INTO admin_schema_migrations(name,sha256,disposition) VALUES($1,$2,$3)', [migrationName,'0'.repeat(64),'synthetic-drift']);
    const before = await legacyRows(), priorLedger = await ledger();
    await expect(migrateConsoleDatabase({ pool, allowBootstrap: false })).rejects.toThrow(/hash|drift/i);
    expect(await ledger()).toEqual(priorLedger);
    expect(await legacyRows()).toEqual(before);
    expect((await pool.query("SELECT to_regclass('public.ai_commerce_state') AS state")).rows[0].state).toBeNull();
  });

  const guardDrifts = [
    'DROP TRIGGER ai_commerce_immutable ON ai_order_snapshots',
    'ALTER TABLE ai_order_snapshots DISABLE TRIGGER ai_commerce_immutable',
    `CREATE OR REPLACE FUNCTION ai_commerce_reject_mutation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NULL; END $$`,
  ];
  it.each(guardDrifts.flatMap(sql => [true,false].map(hasLedger => ({ sql, hasLedger }))))('detects immutable guard drift, including before adoption: $hasLedger / $sql', async ({ sql, hasLedger }) => {
    await migrateConsoleDatabase({ pool, allowBootstrap: false });
    if (!hasLedger) await pool.query('DELETE FROM admin_schema_migrations WHERE name=$1', [migrationName]);
    const before = await legacyRows(), priorLedger = await ledger();
    await pool.query(sql);
    await expect(migrateConsoleDatabase({ pool, allowBootstrap: false })).rejects.toThrow(/incompatible.*(trigger|function)/i);
    expect(await ledger()).toEqual(priorLedger);
    expect(await legacyRows()).toEqual(before);
  });

  it('rejects recorded schema drift without recreating the missing constraint', async () => {
    await migrateConsoleDatabase({ pool, allowBootstrap: false });
    await pool.query('ALTER TABLE ai_benefit_daily_buckets DROP CONSTRAINT ai_benefit_daily_buckets_check');
    const priorLedger = await ledger();
    await expect(migrateConsoleDatabase({ pool, allowBootstrap: false })).rejects.toThrow(/incompatible.*constraint/i);
    expect(await ledger()).toEqual(priorLedger);
    expect((await pool.query("SELECT count(*)::int AS n FROM pg_constraint WHERE conrelid='ai_benefit_daily_buckets'::regclass AND conname='ai_benefit_daily_buckets_check'")).rows[0].n).toBe(0);
  });

  it('keeps a normal membership snapshot explicitly without AI rules', async () => {
    await migrateConsoleDatabase({ pool, allowBootstrap: false });
    await pool.query(`INSERT INTO ai_product_rule_versions(product_id,version,product_type,rule_json) VALUES('product',1,'MEMBERSHIP',NULL)`);
    await pool.query(`INSERT INTO ai_order_snapshots(order_id,user_id,product_id,product_type,product_name,amount_fen,duration_days)
      VALUES('order','user','product','MEMBERSHIP','Legacy compatible',999,20)`);
    expect((await pool.query('SELECT rule_json,rule_version FROM ai_order_snapshots')).rows).toEqual([{ rule_json: null, rule_version: null }]);
  });

  async function seedCommerce() {
    await migrateConsoleDatabase({ pool, allowBootstrap: false });
    await pool.query(`
      INSERT INTO ai_platform_models(id) VALUES('model');
      INSERT INTO ai_platform_model_versions(model_id,version,display_name,enabled,supports_chat,max_output_tokens) VALUES('model',1,'Fixture model',true,true,1000);
      INSERT INTO ai_route_versions(id,model_id,model_version,version) VALUES('route','model',1,1);
      INSERT INTO admin_ai_providers(id,name) VALUES('provider','Synthetic provider');
      INSERT INTO admin_ai_provider_connections(id,provider_id,revision,display_name,base_url,token_field,timeout_ms,encryption_key_id,nonce,ciphertext,tag)
        VALUES('connection','provider',1,'Synthetic connection','https://example.test','max_tokens',1000,'synthetic-key-id','synthetic','synthetic','synthetic');
      INSERT INTO ai_route_mappings(id,route_id,connection_id,upstream_model_id,enabled,priority,weight)
        VALUES('mapping','route','connection','upstream-model',true,1,1);
      INSERT INTO ai_channel_price_versions(id,mapping_id,version,effective_at,currency,input_per_million,output_per_million,source)
        VALUES('price','mapping',1,'2026-11-13T00:00:00.123456Z','USD',0.123456789012,NULL,'synthetic fixture');
      INSERT INTO ai_product_rule_versions(product_id,version,product_type,rule_json) VALUES('product',1,'AI_ONLY','{"dailyUnits":3,"modelUnits":{"model":2}}');
      INSERT INTO ai_product_rules(product_id,rule_version) VALUES('product',1);
      INSERT INTO ai_order_snapshots(order_id,user_id,product_id,rule_version,product_type,product_name,amount_fen,duration_days,rule_json)
        VALUES('order','user','product',1,'AI_ONLY','Frozen',999,20,'{"dailyUnits":3,"modelUnits":{"model":2}}');
      INSERT INTO ai_grant_snapshots(grant_id,user_id,product_id,rule_version,product_type,product_name,duration_days,rule_json)
        VALUES('grant','user','product',1,'AI_ONLY','Frozen grant',20,'{"dailyUnits":3,"modelUnits":{"model":2}}');
      INSERT INTO ai_benefits(id,user_id,product_id,entitlement_id,order_id) VALUES('paid','user','product','entitlement','order');
      INSERT INTO ai_benefits(id,user_id,product_id,grant_id) VALUES('manual','user','product','grant');
      INSERT INTO ai_benefit_daily_buckets(benefit_id,quota_day,daily_units,reserved_units) VALUES('paid','2026-11-13',3,2);
      INSERT INTO ai_order_commands(user_id,operation,idempotency_key,request_digest,product_id,order_id)
        VALUES('user','purchase','key',repeat('a',64),'product','order');
      INSERT INTO ai_calls(id,user_id,operation,idempotency_key,request_digest,model_id,route_id,benefit_id,quota_day,units,state,free_counted,created_at)
        VALUES('call','user','chat','key',repeat('b',64),'model','route','paid','2026-11-13',2,'RESERVED',false,'2026-11-13T00:00:00.123456Z');
      INSERT INTO ai_call_events(id,call_id,sequence,state,actor_id) VALUES('event','call',1,'RESERVED','user');
    `);
  }

  it('freezes published rules, order/grant snapshots and call events while preserving independent benefit sources', async () => {
    await seedCommerce();
    for (const table of ['ai_product_rule_versions','ai_order_snapshots','ai_grant_snapshots','ai_call_events']) {
      await expect(pool.query(`DELETE FROM ${table}`)).rejects.toMatchObject({ code: '23514' });
      await expect(pool.query(`TRUNCATE ${table} CASCADE`)).rejects.toMatchObject({ code: '23514' });
    }
    await expect(pool.query("UPDATE ai_order_snapshots SET amount_fen=1")).rejects.toMatchObject({ code: '23514' });
    await expect(pool.query("UPDATE ai_product_rule_versions SET rule_json='{}'")).rejects.toMatchObject({ code: '23514' });
    expect((await pool.query('SELECT id,entitlement_id,grant_id FROM ai_benefits ORDER BY id')).rows).toEqual([
      { id: 'manual', entitlement_id: null, grant_id: 'grant' }, { id: 'paid', entitlement_id: 'entitlement', grant_id: null },
    ]);
    expect((await pool.query('SELECT input_tokens,output_tokens,estimated_cost,created_at::text FROM ai_calls')).rows[0])
      .toMatchObject({ input_tokens: null, output_tokens: null, estimated_cost: null, created_at: '2026-11-13 00:00:00.123456+00' });
  });

  it('enforces idempotency, references, positive integral rules, bounded buckets and valid call states', async () => {
    await seedCommerce();
    await expect(pool.query('INSERT INTO ai_order_commands SELECT * FROM ai_order_commands')).rejects.toMatchObject({ code: '23505' });
    await expect(pool.query("INSERT INTO ai_calls SELECT 'duplicate',user_id,operation,idempotency_key,request_digest,model_id,route_id,mapping_id,price_version_id,benefit_id,quota_day,units,state,global_counted,free_counted,lease_owner,lease_generation,lease_until,dispatched_at,output_started_at,finalized_at,input_tokens,output_tokens,cached_input_tokens,usage_source,estimated_cost,cost_currency,error_category,created_at,updated_at FROM ai_calls")).rejects.toMatchObject({ code: '23505' });
    await expect(pool.query("INSERT INTO ai_product_rules VALUES('missing',1)")).rejects.toMatchObject({ code: '23503' });
    for (const rule of [{ dailyUnits: 0, modelUnits: { model: 1 } }, { dailyUnits: 3, modelUnits: { model: 4 } },
      { dailyUnits: 3, modelUnits: { model: 1.5 } }, { dailyUnits: 3, modelUnits: {} }, { dailyUnits: 3, modelUnits: { model: 1 }, secret: 'forbidden' }])
      await expect(pool.query("INSERT INTO ai_product_rule_versions(product_id,version,product_type,rule_json) VALUES('product',2,'AI_ONLY',$1)", [JSON.stringify(rule)])).rejects.toMatchObject({ code: '23514' });
    await expect(pool.query('UPDATE ai_benefit_daily_buckets SET reserved_units=4')).rejects.toMatchObject({ code: '23514' });
    await expect(pool.query('UPDATE ai_benefit_daily_buckets SET settled_units=2')).rejects.toMatchObject({ code: '23514' });
    await expect(pool.query("UPDATE ai_calls SET state='SUCCEEDED'")).rejects.toMatchObject({ code: '23514' });
    await expect(pool.query("UPDATE ai_calls SET state='DISPATCHED'")).rejects.toMatchObject({ code: '23514' });
    await expect(pool.query('UPDATE ai_calls SET estimated_cost=0')).rejects.toMatchObject({ code: '23514' });
    await expect(pool.query('INSERT INTO ai_commerce_state(singleton) VALUES(false)')).rejects.toMatchObject({ code: '23514' });
    expect((await pool.query('SELECT reserved_units::int,settled_units::int FROM ai_benefit_daily_buckets')).rows).toEqual([{ reserved_units: 2, settled_units: 0 }]);
  });

  it('keeps channel prices fixed, partial prices unknown, and rejects nonfinite prices', async () => {
    await seedCommerce();
    expect((await pool.query('SELECT input_per_million,output_per_million FROM ai_channel_price_versions')).rows)
      .toEqual([{ input_per_million: '0.123456789012', output_per_million: null }]);
    await expect(pool.query('UPDATE ai_channel_price_versions SET input_per_million=1')).rejects.toMatchObject({ code: '23514' });
    await expect(pool.query("DELETE FROM admin_ai_provider_connections WHERE id='connection'")).rejects.toMatchObject({ code: '23503' });
    await expect(pool.query(`INSERT INTO ai_channel_price_versions(id,mapping_id,version,effective_at,currency,input_per_million,source)
      VALUES('invalid','mapping',2,now(),'USD','NaN','synthetic fixture')`)).rejects.toMatchObject({ code: '23514' });
  });

  async function additionalSources() {
    await pool.query(`
      INSERT INTO accounts(id,email,role,status) VALUES('other-user','other@example.test','USER','ACTIVE');
      INSERT INTO products(id,name,amount_fen,duration_days,enabled) VALUES('other-product','Other',1,1,false);
      INSERT INTO purchase_orders(id,user_id,product_id,amount_fen,duration_days,refund_requested,version)
        VALUES('other-order','user','product',1,1,false,0);
    `);
  }

  it.each([
    { kind: 'order', userId: 'other-user', productId: 'product' },
    { kind: 'order', userId: 'user', productId: 'other-product' },
    { kind: 'grant', userId: 'other-user', productId: 'product' },
    { kind: 'grant', userId: 'user', productId: 'other-product' },
  ])('rejects source ownership mismatch for $kind: $userId / $productId', async ({ kind, userId, productId }) => {
    await additionalSources();
    await migrateConsoleDatabase({ pool, allowBootstrap: false });
    const before = await legacyRows();
    const sql = kind === 'order'
      ? `INSERT INTO ai_order_snapshots(order_id,user_id,product_id,product_type,product_name,amount_fen,duration_days)
          VALUES('order',$1,$2,'MEMBERSHIP','Fixture',999,20)`
      : `INSERT INTO ai_grant_snapshots(grant_id,user_id,product_id,product_type,product_name,duration_days)
          VALUES('grant',$1,$2,'MEMBERSHIP','Fixture',20)`;
    await expect(pool.query(sql, [userId, productId])).rejects.toMatchObject({ code: '23503' });
    expect(await legacyRows()).toEqual(before);
    expect((await pool.query(`SELECT count(*)::int AS n FROM ai_${kind}_snapshots`)).rows[0].n).toBe(0);
  });

  it.each([
    { column: 'user_id', value: 'other-user' },
    { column: 'product_id', value: 'other-product' },
    { column: 'order_id', value: 'other-order' },
  ])('rejects source ownership mismatch for entitlement $column', async ({ column, value }) => {
    await additionalSources();
    // Legacy schemas permit these synthetic inconsistencies. Migration must
    // preserve them, but must never attach them to a different AI snapshot.
    await pool.query(`UPDATE entitlements SET ${column}=$1 WHERE id='entitlement'`, [value]);
    const before = await legacyRows();
    await migrateConsoleDatabase({ pool, allowBootstrap: false });
    await pool.query(`INSERT INTO ai_order_snapshots(order_id,user_id,product_id,product_type,product_name,amount_fen,duration_days)
      VALUES('order','user','product','MEMBERSHIP','Fixture',999,20)`);
    await expect(pool.query(`INSERT INTO ai_benefits(id,user_id,product_id,entitlement_id,order_id)
      VALUES('invalid','user','product','entitlement','order')`)).rejects.toMatchObject({ code: '23503' });
    expect(await legacyRows()).toEqual(before);
    expect((await pool.query('SELECT count(*)::int AS n FROM ai_benefits')).rows[0].n).toBe(0);
  });

  it.each([
    'ALTER TABLE ai_calls ALTER COLUMN input_tokens SET NOT NULL',
    'ALTER TABLE ai_calls ALTER COLUMN input_tokens SET DEFAULT 0',
  ].flatMap(sql => [true,false].map(hasLedger => ({ sql, hasLedger }))))('rejects unknown-usage schema drift: $hasLedger / $sql', async ({ sql, hasLedger }) => {
    await migrateConsoleDatabase({ pool, allowBootstrap: false });
    if (!hasLedger) await pool.query('DELETE FROM admin_schema_migrations WHERE name=$1', [migrationName]);
    await pool.query(sql);
    const before = await legacyRows(), priorLedger = await ledger();
    const columnBefore = (await pool.query(`SELECT is_nullable,column_default FROM information_schema.columns
      WHERE table_schema='public' AND table_name='ai_calls' AND column_name='input_tokens'`)).rows;
    await expect(migrateConsoleDatabase({ pool, allowBootstrap: false })).rejects.toThrow(/incompatible.*column.*input_tokens/i);
    expect(await legacyRows()).toEqual(before);
    expect(await ledger()).toEqual(priorLedger);
    expect((await pool.query(`SELECT is_nullable,column_default FROM information_schema.columns
      WHERE table_schema='public' AND table_name='ai_calls' AND column_name='input_tokens'`)).rows).toEqual(columnBefore);
    expect((await pool.query("SELECT count(*)::int AS n FROM pg_namespace WHERE nspname LIKE 'admin_verify_%'")).rows[0].n).toBe(0);
  });

  it('blocks ownership changes to referenced source objects while allowing existing validity/revocation operations', async () => {
    await seedCommerce();
    await additionalSources();
    const before = await legacyRows();
    await expect(pool.query("UPDATE purchase_orders SET user_id='other-user' WHERE id='order'")).rejects.toMatchObject({ code: '23503' });
    await expect(pool.query("UPDATE admin_membership_grants SET product_id='other-product' WHERE id='grant'")).rejects.toMatchObject({ code: '23503' });
    await expect(pool.query("UPDATE entitlements SET order_id='other-order' WHERE id='entitlement'")).rejects.toMatchObject({ code: '23503' });
    expect(await legacyRows()).toEqual(before);
    await pool.query("UPDATE entitlements SET revoked=true WHERE id='entitlement'");
    await pool.query("UPDATE admin_membership_grants SET expires_at=expires_at + interval '24 hours' WHERE id='grant'");
    expect((await pool.query("SELECT revoked FROM entitlements WHERE id='entitlement'")).rows[0].revoked).toBe(true);
    expect((await pool.query("SELECT expires_at::text FROM admin_membership_grants WHERE id='grant'")).rows[0].expires_at).toBe('2026-12-04 00:00:00.123456+00');
  });

  it.each([true,false])('verifies added source-table identity constraints themselves, ledger=%s', async hasLedger => {
    await migrateConsoleDatabase({ pool, allowBootstrap: false });
    if (!hasLedger) await pool.query('DELETE FROM admin_schema_migrations WHERE name=$1', [migrationName]);
    // Preserve an equivalent FK using a bare index so AI-table-only verification
    // would pass. The source table's required UNIQUE constraint is still missing.
    await pool.query(`CREATE UNIQUE INDEX fixture_order_identity ON purchase_orders(id,user_id,product_id);
      ALTER TABLE purchase_orders DROP CONSTRAINT ai_commerce_order_identity CASCADE;
      ALTER TABLE ai_order_snapshots ADD FOREIGN KEY(order_id,user_id,product_id) REFERENCES purchase_orders(id,user_id,product_id)`);
    const before = await legacyRows(), priorLedger = await ledger();
    await expect(migrateConsoleDatabase({ pool, allowBootstrap: false })).rejects.toThrow(/incompatible.*constraint.*purchase_orders/i);
    expect(await legacyRows()).toEqual(before);
    expect(await ledger()).toEqual(priorLedger);
    expect((await pool.query("SELECT count(*)::int AS n FROM pg_constraint WHERE conrelid='purchase_orders'::regclass AND conname='ai_commerce_order_identity'")).rows[0].n).toBe(0);
  });

  it('preserves previously accepted legacy source-column nullability and defaults', async () => {
    await pool.query("ALTER TABLE purchase_orders ALTER COLUMN product_name SET NOT NULL, ALTER COLUMN product_name SET DEFAULT 'legacy-default'");
    const before = await legacyRows();
    expect((await migrateConsoleDatabase({ pool, allowBootstrap: false })).applied).toEqual([migrationName]);
    expect(await legacyRows()).toEqual(before);
    expect((await pool.query(`SELECT is_nullable,column_default FROM information_schema.columns
      WHERE table_schema='public' AND table_name='purchase_orders' AND column_name='product_name'`)).rows[0])
      .toEqual({ is_nullable: 'NO', column_default: "'legacy-default'::character varying" });
    expect((await migrateConsoleDatabase({ pool, allowBootstrap: false })).applied).toEqual([]);
  });
});
