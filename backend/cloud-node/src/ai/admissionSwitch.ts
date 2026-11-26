import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { ApiError } from '../errors.js';
import { booleanColumn, numberColumn, query, type PgDriver } from '../repos/pg/driver.js';

const names = ['console/005_ai_commerce.sql', 'console/006_ai_gateway.sql', 'console/007_ai_requests.sql'] as const;
const authorityName = 'console/008_ai_capability_authority.sql';
const unavailable = () => new ApiError(503, 'AI_NOT_CONFIGURED', 'AI 准入存储不完整，暂不可用');
let expectedHashes: Promise<Map<string, string>> | undefined;
let authorityHash: Promise<string> | undefined;

function hashes(): Promise<Map<string, string>> {
  // Cache only the shipped migration sources, never database state. Missing
  // sources are an unavailable installation, not evidence of legacy mode.
  expectedHashes ??= Promise.all(names.map(async name => {
    const raw = await readFile(new URL(`../../migrations/${name}`, import.meta.url));
    return [name, createHash('sha256').update(raw).digest('hex')] as const;
  })).then(rows => new Map(rows));
  return expectedHashes;
}

function expectedAuthorityHash(): Promise<string> {
  authorityHash ??= readFile(new URL(`../../migrations/${authorityName}`, import.meta.url))
    .then(raw => createHash('sha256').update(raw).digest('hex'));
  return authorityHash;
}

export interface AiAdmissionSwitch { readonly enabled: boolean; readonly paused: boolean; readonly globalDailyLimit: number }

/**
 * The caller keeps this transaction open through its entire admission. The
 * migration CLI takes the matching exclusive advisory lock, protecting an
 * absent-to-installed transition; activation takes the switch row exclusively.
 * Migration rows are held before the switch, matching activation's lock order.
 */
export async function lockAiAdmissionSwitch(tx: PgDriver): Promise<AiAdmissionSwitch | null> {
  await tx.query(query('SELECT pg_catalog.pg_advisory_xact_lock_shared($1,$2)', [0x484f524f, 0x5341434f]));
  const metadata = (await tx.query(query(`SELECT pg_catalog.to_regclass('public.ai_commerce_state') IS NOT NULL AS state,
    pg_catalog.to_regclass('public.ai_calls') IS NOT NULL AS calls,pg_catalog.to_regclass('public.ai_model_heads') IS NOT NULL AS heads,
    pg_catalog.to_regclass('public.ai_analysis_tasks') IS NOT NULL AS tasks,pg_catalog.to_regclass('public.ai_analysis_admissions') IS NOT NULL AS admissions,
    pg_catalog.to_regclass('public.ai_legacy_recipient_baseline') IS NOT NULL AS baseline,
    pg_catalog.to_regclass('public.ai_legacy_capability_attestations')::oid::text AS authority_oid,
    pg_catalog.to_regprocedure('public.ai_authority_reject_mutation()') IS NOT NULL AS authority_function,
    EXISTS (SELECT 1 FROM pg_catalog.pg_trigger t JOIN pg_catalog.pg_class c ON c.oid=t.tgrelid JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND NOT t.tgisinternal AND t.tgname IN ('ai_authority_connection_immutable',
      'ai_authority_snapshot_immutable','ai_authority_attestation_immutable','ai_authority_audit_immutable')) AS authority_trigger,
    pg_catalog.to_regclass('public.admin_schema_migrations') IS NOT NULL AS migrations`))).rows[0];
  if (!metadata) throw unavailable();
  const exists = (key: string) => booleanColumn(metadata[key], `AI admission ${key}`);
  const state = exists('state'), migrations = exists('migrations');
  let rows: readonly Record<string, unknown>[] = [];
  if (migrations) rows = (await tx.query(query(`SELECT name,sha256 FROM public.admin_schema_migrations
    WHERE name IN ('console/005_ai_commerce.sql','console/006_ai_gateway.sql','console/007_ai_requests.sql',
      'console/008_ai_capability_authority.sql') ORDER BY name FOR SHARE`))).rows;
  const authorityRow = rows.find(row => row.name === authorityName);
  const baseRows = rows.filter(row => row.name !== authorityName);
  const authorityPresent = !!authorityRow || metadata.authority_oid !== null || exists('authority_function') || exists('authority_trigger');
  if (!state) {
    if (rows.length || authorityPresent || ['calls', 'heads', 'tasks', 'admissions', 'baseline'].some(exists)) throw unavailable();
    return null;
  }
  if (!migrations || ['calls', 'heads', 'tasks', 'admissions', 'baseline'].some(key => !exists(key)) || baseRows.length !== names.length) throw unavailable();
  let expected: Map<string, string>;
  try { expected = await hashes(); } catch { throw unavailable(); }
  if (baseRows.some(row => typeof row.name !== 'string' || row.sha256 !== expected.get(row.name))) throw unavailable();
  if (authorityPresent) {
    if (!authorityRow || typeof metadata.authority_oid !== 'string' || !exists('authority_function')) throw unavailable();
    let hash: string;
    try { hash = await expectedAuthorityHash(); } catch { throw unavailable(); }
    if (authorityRow.sha256 !== hash) throw unavailable();
    // Fence table DDL during this admission, following the migration/activation
    // advisory lock. This verifies presence and ALWAYS mode, not function body,
    // table schema, data integrity, or the safety of a later upstream dispatch.
    const targets = ['admin_ai_provider_connections','admin_ai_provider_snapshots','ai_legacy_capability_attestations','admin_audit_events'].sort();
    for (const target of targets) await tx.query(query(`LOCK TABLE public.${target} IN ACCESS SHARE MODE`));
    const locked = (await tx.query(query("SELECT pg_catalog.to_regclass('public.ai_legacy_capability_attestations')::oid::text AS oid"))).rows[0];
    if (!locked || locked.oid !== metadata.authority_oid) throw unavailable();
    const guards = (await tx.query(query(`SELECT c.relname,t.tgname,t.tgenabled,
      t.tgfoid=pg_catalog.to_regprocedure('public.ai_authority_reject_mutation()') AS expected_function
      FROM pg_catalog.pg_trigger t JOIN pg_catalog.pg_class c ON c.oid=t.tgrelid JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND NOT t.tgisinternal AND t.tgname IN ('ai_authority_connection_immutable',
      'ai_authority_snapshot_immutable','ai_authority_attestation_immutable','ai_authority_audit_immutable')`))).rows;
    const required = [['admin_ai_provider_connections','ai_authority_connection_immutable'],
      ['admin_ai_provider_snapshots','ai_authority_snapshot_immutable'],
      ['ai_legacy_capability_attestations','ai_authority_attestation_immutable'],
      ['admin_audit_events','ai_authority_audit_immutable']];
    if (guards.length !== required.length || required.some(([table, trigger]) => !guards.some(row =>
      row.relname === table && row.tgname === trigger && row.tgenabled === 'A' && booleanColumn(row.expected_function, 'authority trigger function')))) throw unavailable();
  }
  const states = (await tx.query(query('SELECT enabled,paused,global_daily_limit FROM public.ai_commerce_state WHERE singleton=true FOR SHARE'))).rows;
  if (states.length !== 1) throw unavailable();
  const row = states[0]!;
  const globalDailyLimit = numberColumn(row.global_daily_limit, 'global_daily_limit');
  if (!Number.isSafeInteger(globalDailyLimit) || globalDailyLimit < 0) throw unavailable();
  const enabled = booleanColumn(row.enabled, 'enabled');
  if (enabled && !authorityPresent) throw unavailable();
  return { enabled, paused: booleanColumn(row.paused, 'paused'), globalDailyLimit };
}
