import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildServer } from '../src/app.js';
import { createAiRuntime } from '../src/ai/runtime.js';
import { createManagedModelPolicy } from '../src/ai/managedModelPolicy.js';
import { createModelCatalog } from '../src/ai/modelCatalog.js';
import { createProviderCrypto } from '../src/ai/providerCrypto.js';
import { createProviderRegistry } from '../src/ai/providerRegistry.js';
import { migrateConsoleDatabase } from '../src/console/cli.js';
import { createNodePgDriver } from '../src/repos/pg/nodeDriver.js';
import type { PgTransactionalDriver } from '../src/repos/pg/driver.js';
import { createMemoryAiJobRepository } from '../src/repositories/aiJobs.js';
import { createAiFacts } from '../src/services/aiFacts.js';
import { createDomainApp, createStubProvider, emptyChartRepository, principalResolver } from './b8-4-fixtures.js';
import type { AiConfig } from '../src/ai/config.js';

const address = process.env.HOROSA_TEST_PG_URL;
if (!address) throw new Error('Explicit task-owned PostgreSQL URL required');
const url = new URL(address);
if (url.protocol !== 'postgresql:' || url.hostname !== '127.0.0.1' || url.port !== '55435' ||
    url.username !== 'horosa_test' || url.password || url.pathname !== '/horosa_test_ai_requests' || url.search || url.hash)
  throw new Error('Unsafe AI status fixture address');
const pool = new pg.Pool({ connectionString: address, max: 10 });
const driver = createNodePgDriver(pool);
const config: AiConfig = { endpoint: 'https://provider.example.test/v1/chat/completions', apiKey: randomBytes(24).toString('hex'),
  model: 'legacy-model', label: 'Legacy fixture', tokenField: 'max_tokens', timeoutMs: 5000 };
const identitySecret = randomBytes(32).toString('hex');

function runtime(extra: Partial<Parameters<typeof createAiRuntime>[0]> = {}) {
  return createAiRuntime({ charts: emptyChartRepository(), jobs: createMemoryAiJobRepository(), facts: createAiFacts(),
    provider: createStubProvider({ configuration: config }), resolvePrincipal: principalResolver('owner'), admissionDriver: driver, ...extra });
}

async function installManagedPolicy() {
  const identity = createHmac('sha256', identitySecret).update('horosa-managed-ai-provider-v1\0')
    .update(JSON.stringify([config.endpoint, config.label, config.apiKey, config.tokenField])).digest('hex');
  await pool.query(`UPDATE admin_ai_model_policy SET mode='managed',allowed_models='["legacy-model"]'::jsonb,
    default_model='legacy-model',config_identity=$1 WHERE singleton=true`, [identity]);
  await pool.query(`INSERT INTO admin_ai_model_snapshot(singleton,revision,config_identity,provider_label,models,fetched_at,expires_at)
    VALUES(true,$1,$2,'Legacy fixture','["legacy-model"]'::jsonb,clock_timestamp()-interval '46 seconds',clock_timestamp()+interval '14 seconds')`,
    [randomUUID(), identity]);
}

describe('legacy AI status during commerce cutover', () => {
  beforeEach(async () => {
    const identity = await pool.query('SELECT current_database() AS db,current_user AS role,inet_server_port() AS port');
    expect(identity.rows).toEqual([{ db: 'horosa_test_ai_requests', role: 'horosa_test', port: 5432 }]);
    await pool.query('DROP SCHEMA IF EXISTS quality CASCADE; DROP SCHEMA public CASCADE; CREATE SCHEMA public');
    await migrateConsoleDatabase({ pool, allowBootstrap: true });
  }, 30_000);
  afterAll(async () => pool.end());

  it('does not expose or probe the legacy provider once commerce is enabled on the public listener', async () => {
    await pool.query('UPDATE ai_commerce_state SET enabled=true WHERE singleton=true');
    const configuration = vi.fn(() => config);
    const upstream = vi.fn(async () => Response.json({ data: [{ id: 'legacy-model' }] }));
    const app = await buildServer({ publicApi: true, chatConfig: configuration, chatFetch: upstream,
      chatQuota: { reserve: async () => {} }, authThrottle: { check: async () => {} }, modelPolicyStore: { driver, secret: identitySecret } });
    try {
      expect((await app.inject({ url: '/api/v1/ai/status?includeModels=1' })).statusCode).toBe(401);
      const registration = await app.inject({ method: 'POST', url: '/api/v1/auth/register', payload:
        { email: 'status-fixture@example.test', password: `Test42!${randomBytes(12).toString('hex')}`, displayName: 'Fixture' } });
      expect(registration.statusCode).toBe(200);
      const headers = { authorization: `Bearer ${registration.json().accessToken}` };
      configuration.mockClear();
      for (const suffix of ['', '?includeModels=1&refresh=1']) {
        const response = await app.inject({ url: `/api/v1/ai/status${suffix}`, headers });
        expect(response.statusCode).toBe(503);
        expect(response.headers['cache-control']).toBe('no-store');
        expect(response.body).not.toContain('legacy-model');
        expect(response.body).not.toContain('Legacy fixture');
        expect(response.body).not.toContain(config.apiKey);
      }
      expect(configuration).not.toHaveBeenCalled();
      expect(upstream).not.toHaveBeenCalled();
    } finally { await app.close(); }
  }, 30_000);

  it('keeps the old status and model list when commerce is disabled or genuinely absent', async () => {
    let requests = 0;
    const catalog = createModelCatalog(async () => { requests++; return Response.json({ data: [{ id: 'legacy-model' }, { id: 'other-model' }] }); });
    const app = await createDomainApp(runtime({ modelCatalog: catalog }).handlers);
    try {
      for (const absent of [false, true]) {
        if (absent) await pool.query('DROP SCHEMA IF EXISTS quality CASCADE; DROP SCHEMA public CASCADE; CREATE SCHEMA public');
        const status = await app.inject({ url: '/api/v1/ai/status' });
        expect(status.statusCode).toBe(200);
        expect(status.headers['cache-control']).toBe('no-store');
        expect(status.json()).toEqual({ configured: true, providerLabel: 'Legacy fixture', model: 'legacy-model' });
        const list = await app.inject({ url: '/api/v1/ai/status?includeModels=1' });
        expect(list.statusCode).toBe(200);
        expect(list.json()).toEqual({ configured: true, providerLabel: 'Legacy fixture', model: 'legacy-model', models: ['legacy-model', 'other-model'] });
      }
      expect(requests).toBe(1);
    } finally { await app.close(); }
  }, 30_000);

  it('does not use the old provider when migration evidence is corrupt', async () => {
    await pool.query("UPDATE admin_schema_migrations SET sha256=repeat('0',64) WHERE name='console/007_ai_requests.sql'");
    const configuration = vi.fn(() => config);
    const app = await createDomainApp(runtime({ provider: { configuration, analyze: async () => '' } }).handlers);
    try {
      const response = await app.inject({ url: '/api/v1/ai/status?includeModels=1' });
      expect(response.statusCode).toBe(503);
      expect(response.body).not.toContain('legacy-model');
      expect(configuration).not.toHaveBeenCalled();
    } finally { await app.close(); }
  }, 30_000);

  it('discards a legacy directory fetched while activation commits', async () => {
    let release!: () => void, started!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const entered = new Promise<void>(resolve => { started = resolve; });
    let probes = 0;
    const catalog = createModelCatalog(async () => { probes++; started(); await gate; return Response.json({ data: [{ id: 'legacy-model' }] }); });
    const app = await createDomainApp(runtime({ modelCatalog: catalog }).handlers);
    try {
      const pending = app.inject({ url: '/api/v1/ai/status?includeModels=1&refresh=1' });
      await entered;
      await pool.query('UPDATE ai_commerce_state SET enabled=true WHERE singleton=true');
      release();
      const response = await pending;
      expect(response.statusCode).toBe(503);
      expect(response.body).not.toContain('legacy-model');
      expect(response.body).not.toContain('Legacy fixture');
      expect(probes).toBe(1);
      expect((await app.inject({ url: '/api/v1/ai/status?includeModels=1&refresh=1' })).statusCode).toBe(503);
      expect(probes).toBe(1);
    } finally { release(); await app.close(); }
  }, 30_000);

  it('documents a late legacy directory probe after the first check, while withholding its result', async () => {
    let release!: () => void, checked!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const firstCheckCommitted = new Promise<void>(resolve => { checked = resolve; });
    let checks = 0;
    const delayed: PgTransactionalDriver = { query: statement => driver.query(statement),
      withTransaction: async work => {
        const result = await driver.withTransaction(work);
        if (++checks === 1) { checked(); await gate; }
        return result;
      } };
    const observedEnabled: boolean[] = [];
    const catalog = createModelCatalog(async () => {
      observedEnabled.push((await pool.query('SELECT enabled FROM ai_commerce_state WHERE singleton=true')).rows[0].enabled);
      return Response.json({ data: [{ id: 'legacy-model' }] });
    });
    const app = await createDomainApp(runtime({ admissionDriver: delayed, modelCatalog: catalog }).handlers);
    try {
      const pending = app.inject({ url: '/api/v1/ai/status?includeModels=1&refresh=1' });
      await Promise.race([firstCheckCommitted, pending.then(() => { throw new Error('Status returned without its first switch check'); })]);
      await pool.query('UPDATE ai_commerce_state SET enabled=true WHERE singleton=true');
      release();
      const response = await pending;
      expect(observedEnabled).toEqual([true]);
      expect(response.statusCode).toBe(503);
      expect(response.body).not.toContain('legacy-model');
    } finally { release(); await app.close(); }
  }, 30_000);

  it('orders the final status validation before a competing activation using the switch lock', async () => {
    let release!: () => void, checked!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const finalCheck = new Promise<void>(resolve => { checked = resolve; });
    let switchReads = 0;
    const observed: PgTransactionalDriver = { query: statement => driver.query(statement),
      withTransaction: work => driver.withTransaction(tx => work({ query: async statement => {
        const result = await tx.query(statement);
        if (statement.text.includes('SELECT enabled,paused,global_daily_limit FROM') && statement.text.includes('ai_commerce_state') && ++switchReads === 2) {
          checked();
          await gate;
        }
        return result;
      } })) };
    const app = await createDomainApp(runtime({ admissionDriver: observed }).handlers);
    let activation: Promise<unknown> | undefined;
    try {
      const pending = app.inject({ url: '/api/v1/ai/status' });
      await Promise.race([finalCheck, pending.then(() => { throw new Error('Status returned without validating the switch'); })]);
      activation = pool.query('UPDATE ai_commerce_state SET enabled=true WHERE singleton=true');
      let blocked = false;
      for (let n = 0; n < 100; n++) {
        const state = await pool.query("SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND position('UPDATE ai_commerce_state SET enabled=true' in query)>0");
        if (state.rows[0].n > 0) { blocked = true; break; }
        await new Promise(resolve => setTimeout(resolve, 20));
      }
      expect(blocked).toBe(true);
      release();
      const before = await pending;
      await activation;
      expect(before.statusCode).toBe(200);
      expect(before.json()).toMatchObject({ configured: true, model: 'legacy-model' });
      expect((await app.inject({ url: '/api/v1/ai/status' })).statusCode).toBe(503);
    } finally { release(); await activation?.catch(() => undefined); await app.close(); }
  }, 30_000);

  it('uses a still-fresh managed snapshot without starting an untracked background refresh for status', async () => {
    await installManagedPolicy();
    const list = vi.fn(async () => ['legacy-model']);
    const background: Promise<unknown>[] = [];
    const observe = vi.fn((work: Promise<unknown>) => { background.push(work); });
    const policy = createManagedModelPolicy({ driver, configuration: () => config, catalog: { list }, secret: identitySecret,
      onBackgroundRefresh: observe });
    const app = await createDomainApp(runtime({ modelPolicy: policy }).handlers);
    try {
      const response = await app.inject({ url: '/api/v1/ai/status?includeModels=1' });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({ configured: true, model: 'legacy-model', models: ['legacy-model'] });
      expect(observe).not.toHaveBeenCalled();
      expect(list).not.toHaveBeenCalled();
    } finally { await Promise.allSettled(background); await app.close(); }
  }, 30_000);

  it('waits for a fresh managed directory when its existing snapshot has expired', async () => {
    await installManagedPolicy();
    await pool.query("UPDATE admin_ai_model_snapshot SET fetched_at=clock_timestamp()-interval '61 seconds',expires_at=clock_timestamp()-interval '1 second'");
    const list = vi.fn(async () => ['legacy-model', 'new-model']);
    const policy = createManagedModelPolicy({ driver, configuration: () => config, catalog: { list }, secret: identitySecret });
    const app = await createDomainApp(runtime({ modelPolicy: policy }).handlers);
    try {
      const response = await app.inject({ url: '/api/v1/ai/status?includeModels=1' });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({ configured: true, model: 'legacy-model', models: ['legacy-model'] });
      expect(list).toHaveBeenCalledTimes(1);
      const snapshot = await pool.query('SELECT models,expires_at>clock_timestamp() AS fresh FROM admin_ai_model_snapshot WHERE singleton=true');
      expect(snapshot.rows).toEqual([{ models: ['legacy-model', 'new-model'], fresh: true }]);
    } finally { await app.close(); }
  }, 30_000);

  it('does not start a registry background refresh when status can use a still-fresh snapshot', async () => {
    await installManagedPolicy();
    const crypto = createProviderCrypto({ currentEncryptionKeyId: 'enc1', encryptionKeys: { enc1: randomBytes(32) },
      currentCommandKeyId: 'cmd1', commandKeys: { cmd1: randomBytes(32) } });
    const setup = createProviderRegistry({ driver, crypto });
    const imported = await setup.importLegacy(config);
    await setup.adoptImported(config, 0);
    let refreshTransactions = 0;
    const observed: PgTransactionalDriver = { query: statement => driver.query(statement),
      withTransaction: work => { refreshTransactions++; return driver.withTransaction(work); } };
    const probe = vi.fn(async () => ['legacy-model']);
    const registry = createProviderRegistry({ driver: observed, crypto, catalog: { probe } });
    const app = await createDomainApp(runtime({ providerRegistry: registry }).handlers);
    try {
      const response = await app.inject({ url: '/api/v1/ai/status?includeModels=1' });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({ configured: true, model: 'legacy-model', models: ['legacy-model'] });
      expect(refreshTransactions).toBe(0);
      expect(probe).not.toHaveBeenCalled();
    } finally {
      if (refreshTransactions) {
        await vi.waitFor(() => expect(probe).toHaveBeenCalled(), { timeout: 10_000 });
        await vi.waitFor(async () => {
          const state = await pool.query('SELECT lease_id FROM admin_ai_provider_leases WHERE connection_id=$1', [imported.connectionId]);
          expect(state.rows).toEqual([{ lease_id: null }]);
        }, { timeout: 10_000 });
      }
      await app.close();
    }
  }, 30_000);
});
