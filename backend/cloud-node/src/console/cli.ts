import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg, { type Pool, type PoolClient } from 'pg';
import { resolveConsoleDatabaseConfig } from './config.js';
import type { PgDriver, PgParam } from '../repos/pg/driver.js';
import { emailField } from '../auth/input.js';
import { registrationMailbox } from '../auth/registrationEmail.js';

class SetupError extends Error {}
const BASELINE_TABLES = ['accounts', 'sessions', 'saved_charts', 'products', 'purchase_orders', 'entitlements', 'audits'] as const;
const CONSOLE_TABLES = ['admin_console_sessions', 'admin_membership_grants', 'admin_audit_events', 'admin_commands'] as const;
const CONSOLE_EMAIL_MFA_TABLES = ['admin_console_email_factors', 'admin_console_email_challenges'] as const;
const CONSOLE_EMAIL_MFA_MIGRATION = 'console/009_console_email_mfa.sql';
const CONSOLE_PASSWORD_RECOVERY_MIGRATION = 'console/010_console_password_recovery.sql';
const CONSOLE_RECOVERY_TABLES = [...CONSOLE_EMAIL_MFA_TABLES, 'admin_console_password_recovery_grants'] as const;
const QUALITY_TABLES = ['workers', 'runs', 'attempts', 'artifacts', 'case_results'] as const;
const QUALITY_COMMAND_TABLES = ['commands', 'command_events', 'stop_confirmations'] as const;
const AUTH_THROTTLE_TABLES = ['auth_rate_usage'] as const;
const AI_COMMERCE_TABLES = ['ai_commerce_state','ai_platform_models','ai_platform_model_versions','ai_route_versions',
  'ai_model_heads','ai_route_mappings','ai_channel_price_versions','ai_product_rule_versions','ai_product_rules',
  'ai_order_snapshots','ai_grant_snapshots','ai_benefits','ai_order_commands','ai_benefit_daily_buckets','ai_calls','ai_call_events'] as const;
const AI_COMMERCE_SOURCE_TABLES = ['purchase_orders','admin_membership_grants','entitlements'] as const;
const AI_REQUEST_TABLES = ['ai_analysis_tasks','ai_analysis_admissions','ai_legacy_recipient_baseline'] as const;
const AI_AUTHORITY_TABLES = ['ai_legacy_capability_attestations'] as const;
const AI_AUTHORITY_GUARD_TABLES = ['admin_ai_provider_connections','admin_ai_provider_snapshots','ai_legacy_capability_attestations','admin_audit_events'] as const;
const migrationDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '../../migrations');
type Disposition = 'created' | 'completed-existing' | 'existing' | 'unchanged';
interface SchemaColumn { table_name: string; column_name: string; type: string; required: boolean; default_value: string | null; generated: string }
interface SchemaConstraint { table_name: string; type: string; definition: string }
interface SchemaSnapshot { columns: SchemaColumn[]; constraints: SchemaConstraint[] }

function sha256(value: string): string { return createHash('sha256').update(value).digest('hex'); }
function schemaIdentifier(value: string): string {
  if (!/^[a-z_][a-z0-9_]*$/.test(value)) throw new SetupError('Invalid verification schema');
  return `"${value}"`;
}
async function snapshot(client: PoolClient, schema: string, tables: readonly string[]): Promise<SchemaSnapshot> {
  const columns = await client.query<SchemaColumn>(`SELECT c.relname AS table_name,a.attname AS column_name,
    format_type(a.atttypid,a.atttypmod) AS type,a.attnotnull AS required,
    pg_get_expr(d.adbin,d.adrelid) AS default_value,a.attgenerated AS generated
    FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped
    LEFT JOIN pg_attrdef d ON d.adrelid=c.oid AND d.adnum=a.attnum
    WHERE n.nspname=$1 AND c.relname=ANY($2::text[]) AND c.relkind IN ('r','p')`, [schema, tables]);
  const constraints = await client.query<SchemaConstraint>(`SELECT c.relname AS table_name,k.contype AS type,
    pg_get_constraintdef(k.oid,true) AS definition FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid
    JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname=$1 AND c.relname=ANY($2::text[])
      AND k.contype IN ('p','u','f','c')`, [schema, tables]);
  return { columns: columns.rows, constraints: constraints.rows };
}
function compareSchema(expected: SchemaSnapshot, actual: SchemaSnapshot, expectedSchema: string, targetSchema: string, onlyExisting: boolean, exactColumns = false): void {
  const present = new Set(actual.columns.map(column => column.table_name));
  for (const column of expected.columns) {
    if (onlyExisting && !present.has(column.table_name)) continue;
    const current = actual.columns.find(item => item.table_name === column.table_name && item.column_name === column.column_name);
    if (!current || current.type !== column.type || (exactColumns ? current.required !== column.required : column.required && !current.required) ||
        ((exactColumns || column.default_value !== null) && current.default_value !== column.default_value) || column.generated !== current.generated) {
      throw new SetupError(`Incompatible existing column: ${targetSchema}.${column.table_name}.${column.column_name}`);
    }
  }
  // New unrelated nullable/defaulted columns are safe; a new mandatory column
  // without a default would make normal writes fail and is not adopted.
  for (const column of actual.columns) {
    if (!expected.columns.some(item => item.table_name === column.table_name && item.column_name === column.column_name) &&
        column.required && column.default_value === null && !column.generated)
      throw new SetupError(`Incompatible mandatory column in ${targetSchema}.${column.table_name}`);
  }
  const normalize = (text: string) => text.replaceAll(`"${expectedSchema}".`, '').replaceAll(`${expectedSchema}.`, '')
    .replaceAll(`"${targetSchema}".`, '').replaceAll(`${targetSchema}.`, '');
  for (const constraint of expected.constraints) {
    if (onlyExisting && !present.has(constraint.table_name)) continue;
    const wanted = normalize(constraint.definition);
    if (!actual.constraints.some(item => item.table_name === constraint.table_name && item.type === constraint.type && normalize(item.definition) === wanted))
      throw new SetupError(`Incompatible existing constraint: ${targetSchema}.${constraint.table_name}`);
  }
}
function ifMissing(sql: string): string {
  return sql.replace(/\bCREATE TABLE (?!IF NOT EXISTS)/g, 'CREATE TABLE IF NOT EXISTS ')
    .replace(/\bCREATE INDEX (?!IF NOT EXISTS)/g, 'CREATE INDEX IF NOT EXISTS ');
}
/** Immutable history depends on executable guards as well as table constraints. */
async function commerceGuards(client: PoolClient, schema: string) {
  const triggers = await client.query<{ table_name: string; name: string; enabled: string; definition: string }>(
    `SELECT c.relname AS table_name,t.tgname AS name,t.tgenabled AS enabled,pg_get_triggerdef(t.oid,true) AS definition
     FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace
     WHERE n.nspname=$1 AND c.relname=ANY($2::text[]) AND NOT t.tgisinternal`, [schema, AI_COMMERCE_TABLES]);
  const functions = await client.query<{ name: string; definition: string }>(
    `SELECT p.proname AS name,pg_get_functiondef(p.oid) AS definition FROM pg_proc p
     JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname=$1
     AND p.proname IN ('ai_commerce_valid_rule','ai_commerce_reject_mutation')`, [schema]);
  return { triggers: triggers.rows, functions: functions.rows };
}
async function authorityGuards(client:PoolClient,schema:string) {
  const triggers=await client.query<{table_name:string;name:string;enabled:string;definition:string}>(
    `SELECT c.relname AS table_name,t.tgname AS name,t.tgenabled AS enabled,pg_get_triggerdef(t.oid,true) AS definition
     FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace
     WHERE n.nspname=$1 AND c.relname=ANY($2::text[]) AND NOT t.tgisinternal AND t.tgname LIKE 'ai_authority_%'`,[schema,AI_AUTHORITY_GUARD_TABLES]);
  const functions=await client.query<{name:string;definition:string}>(
    `SELECT p.proname AS name,pg_get_functiondef(p.oid) AS definition FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
     WHERE n.nspname=$1 AND p.proname='ai_authority_reject_mutation'`,[schema]);
  return {triggers:triggers.rows,functions:functions.rows};
}
function compareCommerceGuards(expected: Awaited<ReturnType<typeof commerceGuards>>, actual: Awaited<ReturnType<typeof commerceGuards>>,
  expectedSchema: string, existingTables?: ReadonlySet<string>): void {
  const normalize = (value: string) => value.replaceAll(`"${expectedSchema}".`, '').replaceAll(`${expectedSchema}.`, '')
    .replaceAll('"public".', '').replaceAll('public.', '');
  for (const trigger of expected.triggers) {
    if (existingTables && !existingTables.has(trigger.table_name)) continue;
    if (!actual.triggers.some(item => item.table_name === trigger.table_name && item.name === trigger.name &&
      item.enabled === trigger.enabled && normalize(item.definition) === normalize(trigger.definition)))
      throw new SetupError(`Incompatible AI commerce trigger: ${trigger.table_name}.${trigger.name}`);
  }
  for (const fn of expected.functions) {
    const found = actual.functions.filter(item => item.name === fn.name);
    if (existingTables && found.length === 0 && existingTables.size === 0) continue;
    if (found.length !== 1 || normalize(found[0]!.definition) !== normalize(fn.definition))
      throw new SetupError(`Incompatible AI commerce function: ${fn.name}`);
  }
}
async function migrationSources(root: string) {
  try {
    const baseline = await readFile(resolve(root, '1700000000000_baseline.sql'), 'utf8');
    const consoleSql = await readFile(resolve(root, 'console/001_console.sql'), 'utf8');
    const quality = await readFile(resolve(root, 'quality/001_quality.sql'), 'utf8');
    const qualityCommands = await readFile(resolve(root, 'quality/002_commands.sql'), 'utf8');
    const authThrottle = await readFile(resolve(root, 'ai/202611100002_auth_throttle.sql'), 'utf8');
    const productVersion = await readFile(resolve(root, 'console/002_product_version.sql'), 'utf8');
    const modelPolicy = await readFile(resolve(root, 'console/003_model_policy.sql'), 'utf8');
    const aiProviders = await readFile(resolve(root, 'console/004_ai_providers.sql'), 'utf8');
    const aiCommerce = await readFile(resolve(root, 'console/005_ai_commerce.sql'), 'utf8');
    const aiGateway = await readFile(resolve(root, 'console/006_ai_gateway.sql'), 'utf8');
    const aiRequests = await readFile(resolve(root, 'console/007_ai_requests.sql'), 'utf8');
    const aiAuthority = await readFile(resolve(root, 'console/008_ai_capability_authority.sql'), 'utf8');
    const marker = '-- Down Migration';
    if (!baseline.includes(marker) || !authThrottle.includes(marker)) throw new SetupError('Migration has no explicit down boundary');
    return [
      { name: '1700000000000_baseline.sql', raw: baseline, up: baseline.slice(0, baseline.indexOf(marker)) },
      { name: 'console/001_console.sql', raw: consoleSql, up: consoleSql },
      { name: 'quality/001_quality.sql', raw: quality, up: quality },
      { name: 'quality/002_commands.sql', raw: qualityCommands, up: qualityCommands },
      { name: 'ai/202611100002_auth_throttle.sql', raw: authThrottle, up: authThrottle.slice(0, authThrottle.indexOf(marker)) },
      { name: 'console/002_product_version.sql', raw: productVersion, up: productVersion },
      { name: 'console/003_model_policy.sql', raw: modelPolicy, up: modelPolicy },
      { name: 'console/004_ai_providers.sql', raw: aiProviders, up: aiProviders },
      { name: 'console/005_ai_commerce.sql', raw: aiCommerce, up: aiCommerce },
      { name: 'console/006_ai_gateway.sql', raw: aiGateway, up: aiGateway },
      { name: 'console/007_ai_requests.sql', raw: aiRequests, up: aiRequests },
      { name: 'console/008_ai_capability_authority.sql', raw: aiAuthority, up: aiAuthority },
    ] as const;
  } catch (error) {
    if (error instanceof SetupError) throw error;
    throw new SetupError('Required migration files cannot be read');
  }
}

/**
 * Verifies, but never applies, every registered management schema. The caller
 * must hold the commerce switch lock; target relation locks fence concurrent
 * DDL until commit. Shadow objects exist only within this transaction.
 */
export async function verifyActivationStorage(db:PgDriver,options:{duringProbe?:boolean}={}):Promise<boolean> {
  const client={query:(text:string,values?:unknown[])=>db.query({text,values:values as PgParam[]|undefined})} as unknown as PoolClient;
  const stem=`activation_verify_${randomUUID().replaceAll('-','')}`,qualitySchema=`${stem}_q`;
  const modelTables=['admin_ai_model_policy','admin_ai_model_snapshot','admin_ai_model_lease'] as const;
  const providerTables=['admin_ai_providers','admin_ai_provider_connections','admin_ai_provider_policies',
    'admin_ai_provider_snapshots','admin_ai_provider_leases','admin_ai_provider_registry'] as const;
  const targets=[...BASELINE_TABLES,...CONSOLE_TABLES,...modelTables,...providerTables,...AI_COMMERCE_TABLES,...AI_REQUEST_TABLES,...AI_AUTHORITY_TABLES,
    ...AUTH_THROTTLE_TABLES,'admin_schema_migrations'].map(name=>`public.${name}`)
    .concat([...QUALITY_TABLES,...QUALITY_COMMAND_TABLES].map(name=>`quality.${name}`)).sort();
  await client.query('SAVEPOINT ai_activation_schema_verification');
  try {
    const sources=await migrationSources(migrationDirectory);
    for(const name of targets) {
      const exists=await client.query<{id:string|null}>('SELECT to_regclass($1)::text AS id',[name]);
      if(!exists.rows[0]?.id)throw new SetupError('Required relation is missing');
      // SHARE blocks changes even if a privileged client replaces the trigger
      // function. During the network probe the registry still needs to INSERT
      // its snapshot, so that relation is upgraded after the probe completes.
      const mode=name==='public.admin_ai_provider_connections'?'SHARE':name==='public.admin_ai_provider_snapshots'?
        (options.duringProbe?'ROW EXCLUSIVE':'SHARE'):
        (name==='public.ai_legacy_capability_attestations'||name==='public.admin_audit_events'?'ROW EXCLUSIVE':'ACCESS SHARE');
      await client.query(`LOCK TABLE ${name} IN ${mode} MODE`);
    }
    await client.query(`CREATE SCHEMA ${schemaIdentifier(stem)}`);
    await client.query(`SET LOCAL search_path TO ${schemaIdentifier(stem)}, public`);
    await client.query(sources[0].up);
    const expectedBaseline=await snapshot(client,stem,BASELINE_TABLES);
    await client.query(sources[1].up);
    const expectedConsole=await snapshot(client,stem,[...BASELINE_TABLES,...CONSOLE_TABLES]);
    await client.query(sources[5].up);
    const expectedProducts=await snapshot(client,stem,[...BASELINE_TABLES,...CONSOLE_TABLES]);
    await client.query(sources[6].up);
    const expectedPolicy=await snapshot(client,stem,modelTables);
    await client.query(sources[7].up);
    const expectedProviders=await snapshot(client,stem,providerTables);
    await client.query(sources[8].up);
    const expectedSources=await snapshot(client,stem,AI_COMMERCE_SOURCE_TABLES);
    const expectedGuards=await commerceGuards(client,stem);
    await client.query(sources[9].up);
    await client.query(sources[10].up);
    await client.query(sources[11].up);
    const expectedAuthority=await snapshot(client,stem,AI_AUTHORITY_TABLES);
    const expectedAuthorityGuards=await authorityGuards(client,stem);
    const expectedCommerce=await snapshot(client,stem,AI_COMMERCE_TABLES);
    const expectedRequests=await snapshot(client,stem,AI_REQUEST_TABLES);
    await client.query(sources[4].up);
    const expectedThrottle=await snapshot(client,stem,AUTH_THROTTLE_TABLES);
    const qualitySql=(sql:string)=>sql.replace(/\bCREATE SCHEMA IF NOT EXISTS quality\b/g,`CREATE SCHEMA IF NOT EXISTS ${schemaIdentifier(qualitySchema)}`)
      .replace(/\bquality\./g,`${schemaIdentifier(qualitySchema)}.`);
    await client.query(qualitySql(sources[2].up));
    const expectedQuality=await snapshot(client,qualitySchema,QUALITY_TABLES);
    await client.query(qualitySql(sources[3].up));
    const expectedQualityCommands=await snapshot(client,qualitySchema,[...QUALITY_TABLES,...QUALITY_COMMAND_TABLES]);
    await client.query('SET LOCAL search_path TO public');
    compareSchema(expectedBaseline,await snapshot(client,'public',BASELINE_TABLES),stem,'public',false);
    compareSchema(expectedConsole,await snapshot(client,'public',[...BASELINE_TABLES,...CONSOLE_TABLES]),stem,'public',false);
    compareSchema(expectedProducts,await snapshot(client,'public',[...BASELINE_TABLES,...CONSOLE_TABLES]),stem,'public',false);
    compareSchema(expectedPolicy,await snapshot(client,'public',modelTables),stem,'public',false);
    compareSchema(expectedProviders,await snapshot(client,'public',providerTables),stem,'public',false);
    compareSchema(expectedCommerce,await snapshot(client,'public',AI_COMMERCE_TABLES),stem,'public',false,true);
    compareSchema(expectedRequests,await snapshot(client,'public',AI_REQUEST_TABLES),stem,'public',false,true);
    compareSchema(expectedAuthority,await snapshot(client,'public',AI_AUTHORITY_TABLES),stem,'public',false,true);
    compareSchema(expectedSources,await snapshot(client,'public',AI_COMMERCE_SOURCE_TABLES),stem,'public',false);
    compareSchema(expectedThrottle,await snapshot(client,'public',AUTH_THROTTLE_TABLES),stem,'public',false);
    compareSchema(expectedQuality,await snapshot(client,'quality',QUALITY_TABLES),qualitySchema,'quality',false);
    compareSchema(expectedQualityCommands,await snapshot(client,'quality',[...QUALITY_TABLES,...QUALITY_COMMAND_TABLES]),qualitySchema,'quality',false);
    compareCommerceGuards(expectedGuards,await commerceGuards(client,'public'),stem);
    compareCommerceGuards(expectedAuthorityGuards,await authorityGuards(client,'public'),stem);
    await client.query(`DROP SCHEMA ${schemaIdentifier(qualitySchema)} CASCADE`);
    await client.query(`DROP SCHEMA ${schemaIdentifier(stem)} CASCADE`);
    await client.query('RELEASE SAVEPOINT ai_activation_schema_verification');
    return true;
  } catch {
    await client.query('ROLLBACK TO SAVEPOINT ai_activation_schema_verification');
    await client.query('RELEASE SAVEPOINT ai_activation_schema_verification');
    return false;
  }
}
async function tx<T>(pool: Pool, work: (client: PoolClient) => Promise<T>): Promise<T> {
  let client: PoolClient;
  try { client = await pool.connect(); } catch { throw new SetupError('PostgreSQL connection failed'); }
  let discard = false;
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch { discard = true; }
    if (error instanceof SetupError) throw error;
    throw new SetupError('PostgreSQL operation failed; verify schema and permissions');
  } finally { client.release(discard); }
}

/** Explicit, transaction-bound migration; it never executes the down section. */
export async function migrateConsoleDatabase(options: { pool: Pool; allowBootstrap: boolean; migrationRoot?: string }): Promise<{ baseline: Disposition; applied: string[] }> {
  const root=options.migrationRoot??migrationDirectory;
  const sources=await migrationSources(root);
  const emailMfa=await readFile(resolve(root,CONSOLE_EMAIL_MFA_MIGRATION),'utf8')
    .catch(()=>{throw new SetupError('Required console email verification migration cannot be read');});
  const recovery=await readFile(resolve(root,CONSOLE_PASSWORD_RECOVERY_MIGRATION),'utf8')
    .catch(()=>{throw new SetupError('Required console password recovery migration cannot be read');});
  return tx(options.pool, async client => {
    await client.query('SELECT pg_advisory_xact_lock($1,$2)', [0x484f524f, 0x5341434f]);
    await client.query('SET LOCAL search_path TO public');
    const actualBefore = await snapshot(client, 'public', BASELINE_TABLES);
    const existing = new Set(actualBefore.columns.map(column => column.table_name));
    if (existing.size === 0 && !options.allowBootstrap) throw new SetupError('Empty database requires explicit --allow-bootstrap');
    const stem = `admin_verify_${randomUUID().replaceAll('-', '')}`;
    const qualitySchema = `${stem}_q`;
    await client.query(`CREATE SCHEMA ${schemaIdentifier(stem)}`);
    await client.query(`SET LOCAL search_path TO ${schemaIdentifier(stem)}, public`);
    await client.query(sources[0].up);
    const expectedBaseline = await snapshot(client, stem, BASELINE_TABLES);
    compareSchema(expectedBaseline, actualBefore, stem, 'public', true);
    await client.query(sources[1].up);
    const expectedConsole = await snapshot(client, stem, [...BASELINE_TABLES, ...CONSOLE_TABLES]);
    await client.query(sources[5].up);
    const expectedProductVersion = await snapshot(client, stem, [...BASELINE_TABLES, ...CONSOLE_TABLES]);
    await client.query(sources[6].up);
    const modelTables = ['admin_ai_model_policy','admin_ai_model_snapshot','admin_ai_model_lease'] as const;
    const expectedModelPolicy = await snapshot(client, stem, modelTables);
    await client.query(sources[7].up);
    const providerTables = ['admin_ai_providers','admin_ai_provider_connections','admin_ai_provider_policies',
      'admin_ai_provider_snapshots','admin_ai_provider_leases','admin_ai_provider_registry'] as const;
    const expectedProviders = await snapshot(client, stem, providerTables);
    await client.query(sources[8].up);
    const expectedCommerce = await snapshot(client, stem, AI_COMMERCE_TABLES);
    const expectedCommerceSources = await snapshot(client, stem, AI_COMMERCE_SOURCE_TABLES);
    const expectedCommerceGuards = await commerceGuards(client, stem);
    await client.query(sources[9].up);
    const expectedGateway = await snapshot(client, stem, AI_COMMERCE_TABLES);
    await client.query(sources[10].up);
    const expectedRequests = await snapshot(client, stem, AI_REQUEST_TABLES);
    const expectedRequestCalls = await snapshot(client, stem, ['ai_calls']);
    await client.query(sources[11].up);
    const expectedAuthority=await snapshot(client,stem,AI_AUTHORITY_TABLES);
    const expectedAuthorityGuards=await authorityGuards(client,stem);
    await client.query(emailMfa);
    const expectedEmailMfa=await snapshot(client,stem,CONSOLE_EMAIL_MFA_TABLES);
    await client.query(recovery);
    const expectedRecovery=await snapshot(client,stem,CONSOLE_RECOVERY_TABLES);
    await client.query(sources[4].up);
    const expectedThrottle = await snapshot(client, stem, AUTH_THROTTLE_TABLES);
    const qualityShadowSql = (sql: string) => sql.replace(/\bCREATE SCHEMA IF NOT EXISTS quality\b/g, `CREATE SCHEMA IF NOT EXISTS ${schemaIdentifier(qualitySchema)}`)
      .replace(/\bquality\./g, `${schemaIdentifier(qualitySchema)}.`);
    await client.query(qualityShadowSql(sources[2].up));
    const expectedQuality = await snapshot(client, qualitySchema, QUALITY_TABLES);
    await client.query(qualityShadowSql(sources[3].up));
    const expectedQualityCommands = await snapshot(client, qualitySchema, [...QUALITY_TABLES, ...QUALITY_COMMAND_TABLES]);
    await client.query('SET LOCAL search_path TO public');
    await client.query(`CREATE TABLE IF NOT EXISTS admin_schema_migrations (
      name text PRIMARY KEY, sha256 text NOT NULL, disposition text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())`);
    const ledger = await client.query<{ name: string; sha256: string }>('SELECT name,sha256 FROM admin_schema_migrations');
    const hashes = new Map(ledger.rows.map(row => [row.name, row.sha256]));
    for (const source of sources) if (hashes.has(source.name) && hashes.get(source.name) !== sha256(source.raw))
      throw new SetupError(`Migration hash drift: ${source.name}`);
    const emailMfaHash=sha256(emailMfa);
    if(hashes.has(CONSOLE_EMAIL_MFA_MIGRATION)&&hashes.get(CONSOLE_EMAIL_MFA_MIGRATION)!==emailMfaHash)
      throw new SetupError(`Migration hash drift: ${CONSOLE_EMAIL_MFA_MIGRATION}`);
    const recoveryHash=sha256(recovery);
    if(hashes.has(CONSOLE_PASSWORD_RECOVERY_MIGRATION) && hashes.get(CONSOLE_PASSWORD_RECOVERY_MIGRATION)!==recoveryHash)
      throw new SetupError(`Migration hash drift: ${CONSOLE_PASSWORD_RECOVERY_MIGRATION}`);
    let baseline: Disposition = 'unchanged';
    const applied: string[] = [];
    if (!hashes.has(sources[0].name)) {
      baseline = existing.size === 0 ? 'created' : existing.size === BASELINE_TABLES.length ? 'existing' : 'completed-existing';
      if (existing.size < BASELINE_TABLES.length) await client.query(ifMissing(sources[0].up));
      await client.query('INSERT INTO admin_schema_migrations(name,sha256,disposition) VALUES($1,$2,$3)', [sources[0].name, sha256(sources[0].raw), baseline]);
      applied.push(sources[0].name);
    }
    compareSchema(expectedBaseline, await snapshot(client, 'public', BASELINE_TABLES), stem, 'public', false);
    if (!hashes.has(sources[1].name)) {
      await client.query(sources[1].up);
      await client.query('INSERT INTO admin_schema_migrations(name,sha256,disposition) VALUES($1,$2,$3)', [sources[1].name, sha256(sources[1].raw), 'applied-or-existing']);
      applied.push(sources[1].name);
    }
    compareSchema(expectedConsole, await snapshot(client, 'public', [...BASELINE_TABLES, ...CONSOLE_TABLES]), stem, 'public', false);
    if (!hashes.has(sources[2].name)) {
      await client.query(ifMissing(sources[2].up));
      await client.query('INSERT INTO admin_schema_migrations(name,sha256,disposition) VALUES($1,$2,$3)', [sources[2].name, sha256(sources[2].raw), 'applied-or-existing']);
      applied.push(sources[2].name);
    }
    compareSchema(expectedQuality, await snapshot(client, 'quality', QUALITY_TABLES), qualitySchema, 'quality', false);
    if (!hashes.has(sources[3].name)) {
      await client.query(ifMissing(sources[3].up));
      await client.query('INSERT INTO admin_schema_migrations(name,sha256,disposition) VALUES($1,$2,$3)', [sources[3].name, sha256(sources[3].raw), 'applied-or-existing']);
      applied.push(sources[3].name);
    }
    compareSchema(expectedQualityCommands, await snapshot(client, 'quality', [...QUALITY_TABLES, ...QUALITY_COMMAND_TABLES]), qualitySchema, 'quality', false);
    if (!hashes.has(sources[4].name)) {
      await client.query(sources[4].up);
      await client.query('INSERT INTO admin_schema_migrations(name,sha256,disposition) VALUES($1,$2,$3)', [sources[4].name, sha256(sources[4].raw), 'applied-or-existing']);
      applied.push(sources[4].name);
    }
    compareSchema(expectedThrottle, await snapshot(client, 'public', AUTH_THROTTLE_TABLES), stem, 'public', false);
    if (!hashes.has(sources[5].name)) {
      await client.query(sources[5].up);
      await client.query('INSERT INTO admin_schema_migrations(name,sha256,disposition) VALUES($1,$2,$3)', [sources[5].name, sha256(sources[5].raw), 'applied-or-existing']);
      applied.push(sources[5].name);
    }
    compareSchema(expectedProductVersion, await snapshot(client, 'public', [...BASELINE_TABLES, ...CONSOLE_TABLES]), stem, 'public', false);
    if (!hashes.has(sources[6].name)) {
      await client.query(sources[6].up);
      await client.query('INSERT INTO admin_schema_migrations(name,sha256,disposition) VALUES($1,$2,$3)', [sources[6].name, sha256(sources[6].raw), 'applied-or-existing']);
      applied.push(sources[6].name);
    }
    compareSchema(expectedModelPolicy, await snapshot(client, 'public', modelTables), stem, 'public', false);
    if (!hashes.has(sources[7].name)) {
      await client.query(sources[7].up);
      await client.query('INSERT INTO admin_schema_migrations(name,sha256,disposition) VALUES($1,$2,$3)', [sources[7].name, sha256(sources[7].raw), 'applied-or-existing']);
      applied.push(sources[7].name);
    }
    compareSchema(expectedProviders, await snapshot(client, 'public', providerTables), stem, 'public', false);
    const commerceBefore = await snapshot(client, 'public', AI_COMMERCE_TABLES);
    // Only the new tables require exact nullability/defaults: NULL usage must
    // remain unknown. Preserve the older tables' established compatibility rules.
    compareSchema(expectedCommerce, commerceBefore, stem, 'public', true, true);
    if (hashes.has(sources[8].name) || commerceBefore.columns.length > 0)
      compareSchema(expectedCommerceSources, await snapshot(client, 'public', AI_COMMERCE_SOURCE_TABLES), stem, 'public', false);
    compareCommerceGuards(expectedCommerceGuards, await commerceGuards(client, 'public'), stem,
      hashes.has(sources[8].name) ? undefined : new Set(commerceBefore.columns.map(column => column.table_name)));
    if (!hashes.has(sources[8].name)) {
      await client.query(sources[8].up);
      await client.query('INSERT INTO admin_schema_migrations(name,sha256,disposition) VALUES($1,$2,$3)', [sources[8].name, sha256(sources[8].raw), 'applied-or-existing']);
      applied.push(sources[8].name);
    }
    compareSchema(expectedCommerce, await snapshot(client, 'public', AI_COMMERCE_TABLES), stem, 'public', false, true);
    compareSchema(expectedCommerceSources, await snapshot(client, 'public', AI_COMMERCE_SOURCE_TABLES), stem, 'public', false);
    compareCommerceGuards(expectedCommerceGuards, await commerceGuards(client, 'public'), stem);
    const gatewayBefore = await snapshot(client, 'public', AI_COMMERCE_TABLES);
    const gatewayColumns = gatewayBefore.columns.filter(column =>
      (column.table_name === 'ai_commerce_state' && column.column_name === 'default_model_id') ||
      (column.table_name === 'ai_calls' && column.column_name === 'consent_provider_ids'));
    if (hashes.has(sources[9].name) || gatewayColumns.length > 0)
      compareSchema(expectedGateway, gatewayBefore, stem, 'public', false, true);
    if (!hashes.has(sources[9].name)) {
      await client.query(sources[9].up);
      await client.query('INSERT INTO admin_schema_migrations(name,sha256,disposition) VALUES($1,$2,$3)', [sources[9].name, sha256(sources[9].raw), 'applied-or-existing']);
      applied.push(sources[9].name);
    }
    compareSchema(expectedGateway, await snapshot(client, 'public', AI_COMMERCE_TABLES), stem, 'public', false, true);
    const requestsBefore = await snapshot(client, 'public', AI_REQUEST_TABLES);
    compareSchema(expectedRequests, requestsBefore, stem, 'public', true, true);
    const requestCallsBefore = await snapshot(client, 'public', ['ai_calls']);
    if (hashes.has(sources[10].name) || requestsBefore.columns.length > 0 ||
        requestCallsBefore.columns.some(column => column.column_name === 'admission_mode'))
      compareSchema(expectedRequestCalls, requestCallsBefore, stem, 'public', false, true);
    if (!hashes.has(sources[10].name)) {
      await client.query(sources[10].up);
      await client.query('INSERT INTO admin_schema_migrations(name,sha256,disposition) VALUES($1,$2,$3)', [sources[10].name, sha256(sources[10].raw), 'applied-or-existing']);
      applied.push(sources[10].name);
    }
    compareSchema(expectedRequests, await snapshot(client, 'public', AI_REQUEST_TABLES), stem, 'public', false, true);
    compareSchema(expectedRequestCalls, await snapshot(client, 'public', ['ai_calls']), stem, 'public', false, true);
    const authorityBefore=await snapshot(client,'public',AI_AUTHORITY_TABLES);
    const guardsBefore=await authorityGuards(client,'public');
    if(hashes.has(sources[11].name)||authorityBefore.columns.length||guardsBefore.triggers.length||guardsBefore.functions.length) {
      compareSchema(expectedAuthority,authorityBefore,stem,'public',false,true);
      compareCommerceGuards(expectedAuthorityGuards,guardsBefore,stem);
    }
    if(!hashes.has(sources[11].name)) {
      if(!authorityBefore.columns.length)await client.query(sources[11].up);
      await client.query('INSERT INTO admin_schema_migrations(name,sha256,disposition) VALUES($1,$2,$3)',[sources[11].name,sha256(sources[11].raw),'applied-or-existing']);
      applied.push(sources[11].name);
    }
    compareSchema(expectedAuthority,await snapshot(client,'public',AI_AUTHORITY_TABLES),stem,'public',false,true);
    compareCommerceGuards(expectedAuthorityGuards,await authorityGuards(client,'public'),stem);
    const existingRecovery=await snapshot(client,'public',CONSOLE_RECOVERY_TABLES);
    const recoveryPresent=existingRecovery.columns.some(column=>column.table_name==='admin_console_password_recovery_grants');
    if(recoveryPresent || hashes.has(CONSOLE_PASSWORD_RECOVERY_MIGRATION)) {
      compareSchema(expectedRecovery,existingRecovery,stem,'public',false,true);
    } else {
      if(!hashes.has(CONSOLE_EMAIL_MFA_MIGRATION)) {
        compareSchema(expectedEmailMfa,existingRecovery,stem,'public',true,true);
        await client.query(emailMfa);
      }
      compareSchema(expectedEmailMfa,await snapshot(client,'public',CONSOLE_EMAIL_MFA_TABLES),stem,'public',false,true);
      await client.query(recovery);
      compareSchema(expectedRecovery,await snapshot(client,'public',CONSOLE_RECOVERY_TABLES),stem,'public',false,true);
    }
    if(!hashes.has(CONSOLE_EMAIL_MFA_MIGRATION)) {
      await client.query('INSERT INTO admin_schema_migrations(name,sha256,disposition) VALUES($1,$2,$3)',
        [CONSOLE_EMAIL_MFA_MIGRATION,emailMfaHash,'applied-or-existing']);
      applied.push(CONSOLE_EMAIL_MFA_MIGRATION);
    }
    if(!hashes.has(CONSOLE_PASSWORD_RECOVERY_MIGRATION)) {
      await client.query('INSERT INTO admin_schema_migrations(name,sha256,disposition) VALUES($1,$2,$3)',
        [CONSOLE_PASSWORD_RECOVERY_MIGRATION,recoveryHash,'applied-or-existing']);
      applied.push(CONSOLE_PASSWORD_RECOVERY_MIGRATION);
    }
    await client.query(`DROP SCHEMA ${schemaIdentifier(qualitySchema)} CASCADE`);
    await client.query(`DROP SCHEMA ${schemaIdentifier(stem)} CASCADE`);
    return { baseline, applied };
  });
}

function text(value: unknown, min: number, max: number): string {
  if (typeof value !== 'string') throw new SetupError('Required command argument is invalid');
  const trimmed = value.trim();
  if ([...trimmed].length < min || [...trimmed].length > max || /[\x00-\x1f]/.test(trimmed)) throw new SetupError('Required command argument is invalid');
  return trimmed;
}
function operator(value: string): string {
  if (!/^[A-Za-z0-9][A-Za-z0-9_.@-]{0,99}$/.test(value)) throw new SetupError('Operator must be an explicit short identifier');
  return `maintenance:${value}`;
}
async function maintenanceAudit(client: PoolClient, actor: string, action: string, target: string, reason: string, before: object | null, after: object): Promise<void> {
  await client.query(`INSERT INTO admin_audit_events(id,created_at,actor_id,action,target_id,reason,request_id,before_json,after_json)
    VALUES($1,now(),$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb)`, [randomUUID(), actor, action, target, reason, randomUUID(), before === null ? null : JSON.stringify(before), JSON.stringify(after)]);
}
export async function promoteExistingAdministrator(options: { pool: Pool; id?: string; email?: string; operator: string; reason: string }) {
  const actor = operator(options.operator), why = text(options.reason, 3, 500);
  if ((!options.id && !options.email) || (options.id && options.email)) throw new SetupError('Provide exactly one existing account id or email');
  const value = text(options.id ?? options.email, 1, 255);
  return tx(options.pool, async client => {
    const result = await client.query<{id:string;role:string;status:string;admin_version:string}>(
      `SELECT id,role,status,admin_version FROM accounts WHERE ${options.id ? 'id' : 'email'}=$1 FOR UPDATE`, [value]);
    const account = result.rows[0];
    if (!account) throw new SetupError('Existing account not found');
    if (account.status !== 'ACTIVE') throw new SetupError('Existing account must be active');
    if (account.role === 'ADMIN') return { id: account.id, changed: false };
    if (!account.role || BigInt(account.admin_version) >= BigInt(Number.MAX_SAFE_INTEGER)) throw new SetupError('Existing account data is incompatible');
    await client.query("UPDATE accounts SET role='ADMIN',admin_version=admin_version+1 WHERE id=$1", [account.id]);
    await maintenanceAudit(client, actor, 'ADMIN_ROLE_GRANTED', account.id, why, { role: account.role }, { role: 'ADMIN' });
    return { id: account.id, changed: true };
  });
}
export async function authorizeConsolePasswordRecovery(options: { pool: Pool; accountId: string; email: string; operator: string; reason: string }) {
  const actor = operator(options.operator), reason = text(options.reason, 3, 500), userId = text(options.accountId, 1, 255);
  let email: string;
  try { email = emailField({ email: options.email }); registrationMailbox(email); }
  catch { throw new SetupError('Recovery email is invalid'); }
  return tx(options.pool, async client => {
    const { rows: [account] } = await client.query<{ admin_version: string }>(
      "SELECT admin_version FROM accounts WHERE id=$1 AND role='ADMIN' AND status='ACTIVE' FOR UPDATE", [userId]);
    if (!account) throw new SetupError('An active administrator is required');
    if ((await client.query('SELECT 1 FROM admin_console_email_factors WHERE user_id=$1', [userId])).rowCount)
      throw new SetupError('Use the already verified mailbox for recovery');
    const { rows: [grant] } = await client.query<{ expires_at: Date }>(`INSERT INTO admin_console_password_recovery_grants
      (user_id,email,account_version,created_at,expires_at) VALUES($1,$2,$3,now(),now()+interval '2 hours')
      ON CONFLICT (user_id) DO UPDATE SET email=excluded.email,account_version=excluded.account_version,
        created_at=excluded.created_at,expires_at=excluded.expires_at RETURNING expires_at`, [userId, email, account.admin_version]);
    await client.query("DELETE FROM admin_console_email_challenges WHERE user_id=$1 AND purpose='reset'", [userId]);
    const expiresAt = grant!.expires_at.toISOString();
    await maintenanceAudit(client, actor, 'CONSOLE_PASSWORD_RECOVERY_AUTHORIZED', userId, reason, null, { expiresAt });
    return { expiresAt };
  });
}
export async function createExplicitProduct(options: { pool: Pool; name: string; description: string; amountFen: number; durationDays: number; enabled: boolean; operator: string; reason: string }) {
  const name = text(options.name, 1, 100), description = text(options.description, 0, 2000), why = text(options.reason, 3, 500), actor = operator(options.operator);
  if (!Number.isSafeInteger(options.amountFen) || options.amountFen < 1 || options.amountFen > 1_000_000 ||
      !Number.isSafeInteger(options.durationDays) || options.durationDays < 1 || options.durationDays > 3660 || typeof options.enabled !== 'boolean')
    throw new SetupError('Explicit price, duration or enabled value is invalid');
  return tx(options.pool, async client => {
    const product = { id: randomUUID(), name, description, amountFen: options.amountFen, durationDays: options.durationDays, enabled: options.enabled };
    await client.query('INSERT INTO products(id,created_at,name,description,amount_fen,duration_days,enabled) VALUES($1,now(),$2,$3,$4,$5,$6)',
      [product.id, name, description, product.amountFen, product.durationDays, product.enabled]);
    await maintenanceAudit(client, actor, 'PRODUCT_CREATED', product.id, why, null, product);
    return product;
  });
}

const HELP = `Horosa management maintenance (explicit commands only)
  help
  migrate [--allow-bootstrap]
  grant-admin (--id ACCOUNT_ID | --email EMAIL) --operator NAME --reason TEXT
  authorize-password-recovery --id ACCOUNT_ID --recovery-email EMAIL --operator NAME --reason TEXT
  create-product --name NAME --description TEXT --amount-fen INTEGER --duration-days INTEGER --enabled true|false --operator NAME --reason TEXT
Database configuration comes from the shared HOROSA_AI_DATABASE_* environment variables.
The HOROSA_ADMIN_TEST_DATABASE_URL override is restricted to non-production loopback test databases.`;
function flags(args: string[], allowed: string[]): Record<string, string | boolean> {
  const output: Record<string, string | boolean> = {};
  for (let index = 0; index < args.length; index++) {
    const name = args[index];
    if (!name?.startsWith('--') || !allowed.includes(name) || name in output) throw new SetupError('Invalid command arguments');
    if (name === '--allow-bootstrap') { output[name] = true; continue; }
    const value = args[++index];
    if (value === undefined || value.startsWith('--')) throw new SetupError('Missing command argument');
    output[name] = value;
  }
  return output;
}
function requiredFlag(input: Record<string, string | boolean>, name: string): string {
  const value = input[name];
  if (typeof value !== 'string') throw new SetupError('Missing command argument');
  return value;
}
function integerFlag(input: Record<string, string | boolean>, name: string): number {
  const value = requiredFlag(input, name);
  if (!/^[1-9][0-9]*$/.test(value)) throw new SetupError('Invalid integer command argument');
  return Number(value);
}
async function main(args: string[]): Promise<void> {
  const [command = 'help', ...rest] = args;
  if (command === 'help' || command === '--help') { if (rest.length) throw new SetupError('Invalid command arguments'); console.log(HELP); return; }
  const allowed = command === 'migrate' ? ['--allow-bootstrap'] : command === 'grant-admin' ? ['--id','--email','--operator','--reason'] :
    command === 'authorize-password-recovery' ? ['--id','--recovery-email','--operator','--reason'] :
    command === 'create-product' ? ['--name','--description','--amount-fen','--duration-days','--enabled','--operator','--reason'] : null;
  if (!allowed) throw new SetupError('Unknown command; use help');
  const input = flags(rest, allowed);
  let pool: Pool | undefined;
  try {
    pool = new pg.Pool(resolveConsoleDatabaseConfig(process.env));
    if (command === 'migrate') console.log(JSON.stringify(await migrateConsoleDatabase({ pool, allowBootstrap: input['--allow-bootstrap'] === true })));
    else if (command === 'grant-admin') console.log(JSON.stringify(await promoteExistingAdministrator({ pool,
      ...(typeof input['--id'] === 'string' ? { id: input['--id'] } : {}), ...(typeof input['--email'] === 'string' ? { email: input['--email'] } : {}),
      operator: requiredFlag(input, '--operator'), reason: requiredFlag(input, '--reason') })));
    else if (command === 'authorize-password-recovery') console.log(JSON.stringify(await authorizeConsolePasswordRecovery({ pool,
      accountId: requiredFlag(input, '--id'), email: requiredFlag(input, '--recovery-email'), operator: requiredFlag(input, '--operator'), reason: requiredFlag(input, '--reason') })));
    else {
      const enabled = requiredFlag(input, '--enabled');
      if (enabled !== 'true' && enabled !== 'false') throw new SetupError('Enabled must be true or false');
      console.log(JSON.stringify(await createExplicitProduct({ pool, name: requiredFlag(input, '--name'), description: requiredFlag(input, '--description'),
        amountFen: integerFlag(input, '--amount-fen'), durationDays: integerFlag(input, '--duration-days'), enabled: enabled === 'true',
        operator: requiredFlag(input, '--operator'), reason: requiredFlag(input, '--reason') })));
    }
  } finally { if (pool) await pool.end(); }
}
if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2)).catch(error => {
    console.error(error instanceof SetupError ? error.message : 'Management maintenance failed; verify configuration and database access');
    process.exitCode = 1;
  });
}
