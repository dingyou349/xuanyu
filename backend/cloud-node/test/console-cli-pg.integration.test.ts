import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { migrateConsoleDatabase, promoteExistingAdministrator, createExplicitProduct } from '../src/console/cli.js';
import { resolveConsoleDatabaseConfig } from '../src/console/config.js';
import { createConsoleServer } from '../src/console/server.js';
import { createPersistentAuthRuntime } from '../src/auth/persistent.js';
import { hashPassword } from '../src/auth/password.js';
import { createNodePgDriver } from '../src/repos/pg/nodeDriver.js';

// These databases must be freshly provisioned synthetic databases dedicated to this suite.
const emptyAddress = process.env.HOROSA_CLI_EMPTY_PG_URL;
const partialAddress = process.env.HOROSA_CLI_PARTIAL_PG_URL;
function guardedAddress(value:string,name:string) {
  const parsed=new URL(value);
  if(parsed.protocol!=='postgresql:'||parsed.hostname!=='127.0.0.1'||parsed.port!=='55435'||parsed.username!=='horosa_test'||
    parsed.password||parsed.pathname!==`/${name}`||parsed.search||parsed.hash)throw new Error('Unsafe CLI fixture address');
}
if(emptyAddress&&partialAddress) {
  guardedAddress(emptyAddress,'horosa_test_ai_authority_cli_empty');
  guardedAddress(partialAddress,'horosa_test_ai_authority_cli_partial');
}
const suite = emptyAddress && partialAddress ? describe : describe.skip;

suite('management setup CLI PostgreSQL behavior', () => {
  const emptyPool = new pg.Pool(resolveConsoleDatabaseConfig({ HOROSA_ADMIN_TEST_DATABASE_URL: emptyAddress ?? 'postgresql://horosa_test@127.0.0.1/horosa_test_missing_empty' }));
  const partialPool = new pg.Pool(resolveConsoleDatabaseConfig({ HOROSA_ADMIN_TEST_DATABASE_URL: partialAddress ?? 'postgresql://horosa_test@127.0.0.1/horosa_test_missing_partial' }));
  beforeAll(async()=>{
    vi.setConfig({testTimeout:30_000});
    for(const [pool,name] of [[emptyPool,'horosa_test_ai_authority_cli_empty'],[partialPool,'horosa_test_ai_authority_cli_partial']] as const) {
      const identity=(await pool.query('SELECT current_database() AS db,current_user AS role,inet_server_port() AS port')).rows[0];
      expect(identity).toEqual({db:name,role:'horosa_test',port:5432});
    }
  },30_000);
  afterAll(async () => { await emptyPool.end(); await partialPool.end(); });

  it('requires explicit bootstrap on an empty database and records migration hashes once', async () => {
    const before = await emptyPool.query("SELECT to_regclass('public.accounts') AS accounts, to_regclass('public.admin_schema_migrations') AS ledger");
    expect(before.rows[0]).toEqual({ accounts: null, ledger: null });
    await expect(migrateConsoleDatabase({ pool: emptyPool, allowBootstrap: false })).rejects.toThrow(/bootstrap/i);
    expect((await emptyPool.query("SELECT to_regclass('public.admin_schema_migrations') AS ledger")).rows[0].ledger).toBeNull();
    expect(await migrateConsoleDatabase({ pool: emptyPool, allowBootstrap: true })).toMatchObject({ baseline: 'created' });
    const first = await emptyPool.query('SELECT name,sha256,disposition FROM admin_schema_migrations ORDER BY name');
    expect(first.rows).toHaveLength(14);
    expect(first.rows.map((row: {name:string}) => row.name)).toContain('quality/002_commands.sql');
    expect(first.rows.map((row: {name:string}) => row.name)).toContain('ai/202611100002_auth_throttle.sql');
    expect(first.rows.map((row: {name:string}) => row.name)).toContain('console/002_product_version.sql');
    expect(first.rows.map((row: {name:string}) => row.name)).toContain('console/003_model_policy.sql');
    expect(first.rows.map((row: {name:string}) => row.name)).toContain('console/004_ai_providers.sql');
    expect(first.rows.map((row: {name:string}) => row.name)).toContain('console/005_ai_commerce.sql');
    expect(first.rows.map((row: {name:string}) => row.name)).toContain('console/006_ai_gateway.sql');
    expect(first.rows.map((row: {name:string}) => row.name)).toContain('console/007_ai_requests.sql');
    expect(first.rows.map((row: {name:string}) => row.name)).toContain('console/008_ai_capability_authority.sql');
    expect(first.rows.map((row: {name:string}) => row.name)).toContain('console/009_console_email_mfa.sql');
    expect(first.rows.map((row: {name:string}) => row.name)).toContain('console/010_console_password_recovery.sql');
    expect(first.rows.every((row: {sha256:string}) => /^[a-f0-9]{64}$/.test(row.sha256))).toBe(true);
    expect(await migrateConsoleDatabase({ pool: emptyPool, allowBootstrap: false })).toMatchObject({ baseline: 'unchanged' });
    expect((await emptyPool.query('SELECT name,sha256,disposition FROM admin_schema_migrations ORDER BY name')).rows).toEqual(first.rows);
  });

  it('rejects incompatible existing columns before applying anything, then preserves compatible existing accounts', async () => {
    const id = randomUUID();
    await partialPool.query('CREATE TABLE accounts(id text PRIMARY KEY)');
    await partialPool.query('INSERT INTO accounts(id) VALUES($1)', [id]);
    await expect(migrateConsoleDatabase({ pool: partialPool, allowBootstrap: false })).rejects.toThrow(/incompatible/i);
    expect((await partialPool.query("SELECT to_regclass('public.products') AS products, to_regclass('public.admin_schema_migrations') AS ledger")).rows[0])
      .toEqual({ products: null, ledger: null });
    await partialPool.query(`ALTER TABLE accounts ALTER COLUMN id TYPE varchar(255),
      ADD COLUMN created_at timestamptz(6), ADD COLUMN email varchar(255), ADD COLUMN password_hash varchar(255),
      ADD COLUMN display_name varchar(255), ADD COLUMN role varchar(255), ADD COLUMN status varchar(255)`);
    await partialPool.query("UPDATE accounts SET email=$2,display_name='fixture',role='USER',status='ACTIVE' WHERE id=$1", [id, `${id}@example.test`]);
    await partialPool.query('ALTER TABLE accounts ALTER COLUMN email SET NOT NULL, ADD UNIQUE(email)');
    await partialPool.query('CREATE TABLE auth_rate_usage (scope text PRIMARY KEY)');
    try {
      await expect(migrateConsoleDatabase({ pool: partialPool, allowBootstrap: false })).rejects.toThrow(/incompatible/i);
      expect((await partialPool.query("SELECT to_regclass('public.admin_schema_migrations') AS ledger")).rows[0].ledger).toBeNull();
    } finally { await partialPool.query('DROP TABLE auth_rate_usage'); }
    const result = await migrateConsoleDatabase({ pool: partialPool, allowBootstrap: false });
    expect(result.baseline).toBe('completed-existing');
    expect((await partialPool.query('SELECT id,email FROM accounts WHERE id=$1', [id])).rows[0]).toEqual({ id, email: `${id}@example.test` });
  });

  it('adopts fully existing compatible schemas without rewriting existing records', async () => {
    const count = (await partialPool.query('SELECT count(*)::int AS n FROM accounts')).rows[0].n;
    // This isolated database models an already manually applied schema with no ledger.
    await partialPool.query('DELETE FROM admin_schema_migrations');
    const result = await migrateConsoleDatabase({ pool: partialPool, allowBootstrap: false });
    expect(result.baseline).toBe('existing');
    expect(result.applied).toHaveLength(14);
    expect((await partialPool.query('SELECT count(*)::int AS n FROM accounts')).rows[0].n).toBe(count);
    expect((await partialPool.query('SELECT count(*)::int AS n FROM admin_schema_migrations')).rows[0].n).toBe(14);
  });

  it('fails a changed migration hash without altering existing records or ledger', async () => {
    const prior = await emptyPool.query("SELECT sha256 FROM admin_schema_migrations WHERE name='quality/001_quality.sql'");
    await emptyPool.query("UPDATE admin_schema_migrations SET sha256=$1 WHERE name='quality/001_quality.sql'", ['0'.repeat(64)]);
    try {
      await expect(migrateConsoleDatabase({ pool: emptyPool, allowBootstrap: false })).rejects.toThrow(/hash|drift/i);
      expect((await emptyPool.query('SELECT count(*)::int AS n FROM admin_schema_migrations')).rows[0].n).toBe(14);
      expect((await emptyPool.query("SELECT sha256 FROM admin_schema_migrations WHERE name='quality/001_quality.sql'")).rows[0].sha256).toBe('0'.repeat(64));
    } finally { await emptyPool.query("UPDATE admin_schema_migrations SET sha256=$1 WHERE name='quality/001_quality.sql'", [prior.rows[0].sha256]); }
  });

  it('promotes an existing active account once and writes structured operator audit without credentials', async () => {
    const id = randomUUID(), email = `${id}@example.test`;
    await emptyPool.query("INSERT INTO accounts(id,created_at,email,password_hash,display_name,role,status) VALUES($1,now(),$2,'never-print-this-hash','fixture','USER','ACTIVE')", [id, email]);
    await expect(promoteExistingAdministrator({ pool: emptyPool, id: randomUUID(), operator: 'fixture', reason: '授权测试' })).rejects.toThrow(/not found/i);
    expect(await promoteExistingAdministrator({ pool: emptyPool, email, operator: 'fixture', reason: '授权测试' })).toMatchObject({ id, changed: true });
    expect(await promoteExistingAdministrator({ pool: emptyPool, id, operator: 'fixture', reason: '授权测试' })).toMatchObject({ id, changed: false });
    const events = await emptyPool.query('SELECT actor_id,action,target_id,reason,before_json,after_json FROM admin_audit_events WHERE target_id=$1', [id]);
    expect(events.rows).toHaveLength(1);
    expect(events.rows[0]).toMatchObject({ actor_id: 'maintenance:fixture', action: 'ADMIN_ROLE_GRANTED', target_id: id, reason: '授权测试', before_json: { role: 'USER' }, after_json: { role: 'ADMIN' } });
    expect(JSON.stringify(events.rows)).not.toContain('never-print-this-hash');
  });

  it('rolls back an administrator promotion if writing its audit fails', async () => {
    const id = randomUUID();
    await emptyPool.query("INSERT INTO accounts(id,created_at,email,password_hash,display_name,role,status) VALUES($1,now(),$2,'fixture','fixture','USER','ACTIVE')", [id, `${id}@example.test`]);
    await emptyPool.query("CREATE FUNCTION cli_fixture_audit_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic failure'; END $$");
    await emptyPool.query('CREATE TRIGGER cli_fixture_audit_failure BEFORE INSERT ON admin_audit_events FOR EACH ROW EXECUTE FUNCTION cli_fixture_audit_failure()');
    try {
      await expect(promoteExistingAdministrator({ pool: emptyPool, id, operator: 'fixture', reason: '回滚测试' })).rejects.toThrow(/operation failed/i);
      expect((await emptyPool.query('SELECT role,admin_version FROM accounts WHERE id=$1', [id])).rows[0]).toMatchObject({ role: 'USER', admin_version: '0' });
      expect((await emptyPool.query('SELECT count(*)::int AS n FROM admin_audit_events WHERE target_id=$1', [id])).rows[0].n).toBe(0);
    } finally {
      await emptyPool.query('DROP TRIGGER cli_fixture_audit_failure ON admin_audit_events');
      await emptyPool.query('DROP FUNCTION cli_fixture_audit_failure()');
    }
  });

  it('creates only an explicitly priced product and audits the exact values', async () => {
    const product = await createExplicitProduct({ pool: emptyPool, name: '测试套餐', description: '仅供测试', amountFen: 12345, durationDays: 45, operator: 'fixture', reason: '套餐测试', enabled: false });
    expect(product).toMatchObject({ name: '测试套餐', amountFen: 12345, durationDays: 45, enabled: false });
    const event = await emptyPool.query('SELECT action,after_json FROM admin_audit_events WHERE target_id=$1', [product.id]);
    expect(event.rows[0]).toMatchObject({ action: 'PRODUCT_CREATED', after_json: { amountFen: 12345, durationDays: 45, enabled: false } });
    await expect(createExplicitProduct({ pool: emptyPool, name: 'x', description: 'x', amountFen: 0, durationDays: 1, operator: 'fixture', reason: '测试原因', enabled: false })).rejects.toThrow();
  });

  it('allows a real console login after bootstrap with the persistent rate limiter', async () => {
    const driver = createNodePgDriver(emptyPool);
    const auth = createPersistentAuthRuntime({ driver, env: { HOROSA_JWT_SECRET: 'synthetic-fixture-secret-at-least-32-bytes', HOROSA_BCRYPT_COST: '4' } });
    const password = 'Synthetic-Login-Fixture-Only9';
    const user = await auth.users.insert({ email: `${randomUUID()}@example.test`, passwordHash: await hashPassword(password, 4), displayName: '测试账号', role: 'ADMIN', status: 'ACTIVE' });
    const app = await createConsoleServer({ driver, auth, origins: ['http://127.0.0.1:5199'] });
    try {
      const response = await app.inject({ method: 'POST', url: '/api/v1/admin/console/session/login', payload: { email: user.email, password, platform: 'native' } });
      expect(response.statusCode).toBe(200);
      expect(response.json().user.id).toBe(user.id);
      expect((await emptyPool.query("SELECT count(*)::int AS n FROM auth_rate_usage WHERE scope='login-global'")).rows[0].n).toBe(1);
    } finally { await app.close(); }
  });

});
