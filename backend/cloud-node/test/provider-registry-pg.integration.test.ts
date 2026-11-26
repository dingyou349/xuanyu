import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createProviderCrypto } from '../src/ai/providerCrypto.js';
import { createProviderRegistry } from '../src/ai/providerRegistry.js';
import { createProviderChatProbe } from '../src/ai/providerChatStream.js';
import { migrateConsoleDatabase } from '../src/console/cli.js';
import { resolveConsoleDatabaseConfig } from '../src/console/config.js';
import { createNodePgDriver } from '../src/repos/pg/nodeDriver.js';
import { createChatHandlers } from '../src/ai/chatRoutes.js';
import { createDomainApp, principalResolver, TEST_USER_ID, emptyChartRepository, seedChart } from './b8-4-fixtures.js';
import { createAiRuntime } from '../src/ai/runtime.js';
import { createMemoryAiJobRepository } from '../src/repositories/aiJobs.js';
import { createAiFacts } from '../src/services/aiFacts.js';
import type { AiConfig } from '../src/ai/config.js';
import { createConsoleServer } from '../src/console/server.js';
import { createPersistentAuthRuntime } from '../src/auth/persistent.js';
import { hashPassword } from '../src/auth/password.js';

// This suite is only allowed to run against a dedicated local synthetic database.
const address = process.env.HOROSA_PROVIDER_TEST_PG_URL;
if (address) {
  const url = new URL(address);
  if (url.hostname !== '127.0.0.1' || !/^\/horosa_test_provider(?:_[a-z0-9]+)?$/.test(url.pathname))
    throw new Error('Provider tests require a dedicated local synthetic database');
}
const suite = address ? describe : describe.skip;
const syntheticKey = 'synthetic-provider-fixture-only';
const crypto = createProviderCrypto({ currentEncryptionKeyId: 'enc1', encryptionKeys: { enc1: Buffer.alloc(32, 7) },
  currentCommandKeyId: 'cmd1', commandKeys: { cmd1: Buffer.alloc(32, 8) } });

suite('encrypted provider registry PostgreSQL behavior', () => {
  let pool: pg.Pool;
  let driver: ReturnType<typeof createNodePgDriver>;
  let registry: ReturnType<typeof createProviderRegistry>;
  const actorId = randomUUID();
  const command = (idempotencyKey: string) => ({ userId: actorId, requestId: randomUUID(), idempotencyKey });
  const handover = async () => {
    const config:AiConfig = {endpoint:'https://127.0.0.1:18092/v1/chat/completions',apiKey:syntheticKey,label:'旧提供方',model:'model-a',timeoutMs:60000,tokenField:'max_tokens'};
    await registry.importLegacy(config); await registry.adoptImported(config,0);
    return 1;
  };
  beforeAll(async () => {
    pool = new pg.Pool(resolveConsoleDatabaseConfig({ HOROSA_ADMIN_TEST_DATABASE_URL: address! }));
    driver = createNodePgDriver(pool);
    registry = createProviderRegistry({ driver, crypto, verifyCandidate: async (connectionId, snapshotId) => ({ connectionId, snapshotId }) });
    await migrateConsoleDatabase({ pool, allowBootstrap: true });
    await pool.query("INSERT INTO accounts(id,created_at,email,password_hash,display_name,role,status) VALUES($1,now(),$2,'fixture','fixture','ADMIN','ACTIVE')", [actorId, `${actorId}@example.test`]);
  });
  beforeEach(async () => {
    // CASCADE reaches the commerce history tables, where even an empty
    // TRUNCATE is deliberately rejected. Delete only these isolated fixtures
    // in dependency order; no immutable commerce rows are modified.
    await pool.query(`DELETE FROM admin_ai_provider_registry;
      DELETE FROM admin_ai_provider_leases;
      DELETE FROM admin_ai_provider_snapshots;
      DELETE FROM admin_ai_provider_policies;
      DELETE FROM admin_ai_provider_connections;
      DELETE FROM admin_ai_providers`);
    await pool.query('INSERT INTO admin_ai_provider_registry(singleton) VALUES(true)');
    await pool.query('DELETE FROM admin_commands WHERE actor_id=$1', [actorId]);
    await pool.query('DELETE FROM admin_audit_events WHERE actor_id=$1', [actorId]);
    await pool.query("UPDATE admin_ai_model_policy SET mode='legacy',version=0,allowed_models='[]'::jsonb,default_model=NULL,config_identity=NULL WHERE singleton=true");
  });
  afterAll(async () => { await pool.end(); });

  it.each(['legacy', 'managed', 'paused'] as const)('imports %s without changing the old policy and can repeat safely', async mode => {
    const allowed = mode === 'legacy' ? [] : ['model-a', 'model-b'];
    const defaultModel = mode === 'legacy' ? null : 'model-a';
    await pool.query('UPDATE admin_ai_model_policy SET mode=$1,version=7,allowed_models=$2::jsonb,default_model=$3,config_identity=$4 WHERE singleton=true',
      [mode, JSON.stringify(allowed), defaultModel, mode === 'legacy' ? null : 'old-config-identity']);
    const config = { endpoint: 'https://127.0.0.1:18092/v1/chat/completions', apiKey: syntheticKey,
      label: '现有提供方', model: 'model-a', timeoutMs: 60000, tokenField: 'max_tokens' as const };
    const first = await registry.importLegacy(config);
    expect(first.imported).toBe(true);
    expect((await registry.importLegacy(config)).imported).toBe(false);
    expect((await pool.query('SELECT mode,version,allowed_models,default_model,config_identity FROM admin_ai_model_policy')).rows[0])
      .toMatchObject({ mode, version: '7', allowed_models: allowed, default_model: defaultModel,
        config_identity: mode === 'legacy' ? null : 'old-config-identity' });
    const stored = await pool.query('SELECT * FROM admin_ai_provider_connections');
    expect(stored.rows).toHaveLength(1);
    expect(JSON.stringify(stored.rows)).not.toContain(syntheticKey);
    expect((await pool.query('SELECT enabled FROM admin_ai_provider_registry')).rows[0].enabled).toBe(false);
    expect(JSON.stringify(await registry.list())).not.toContain(syntheticKey);
  });

  it('only adopts an unchanged imported configuration and preserves the existing managed policy', async () => {
    const config = { endpoint: 'https://127.0.0.1:18092/v1/chat/completions', apiKey: syntheticKey,
      label: '现有提供方', model: 'model-a', timeoutMs: 60000, tokenField: 'max_tokens' as const };
    const oldSnapshot = randomUUID();
    await pool.query("UPDATE admin_ai_model_policy SET mode='managed',version=7,allowed_models='[\"model-a\"]'::jsonb,default_model='model-a',config_identity='old-config-identity' WHERE singleton=true");
    await pool.query(`INSERT INTO admin_ai_model_snapshot(singleton,revision,config_identity,provider_label,models,fetched_at,expires_at)
      VALUES(true,$1,'old-config-identity','现有提供方','["model-a"]'::jsonb,now(),now()+interval '60 seconds')
      ON CONFLICT(singleton) DO UPDATE SET revision=EXCLUDED.revision,config_identity=EXCLUDED.config_identity,provider_label=EXCLUDED.provider_label,
      models=EXCLUDED.models,fetched_at=EXCLUDED.fetched_at,expires_at=EXCLUDED.expires_at`, [oldSnapshot]);
    const imported = await registry.importLegacy(config);
    await expect(registry.adoptImported({ ...config, apiKey: 'different-synthetic-key' }, 7)).rejects.toThrow();
    await expect(registry.adoptImported(config, 6)).rejects.toThrow();
    expect((await pool.query('SELECT enabled FROM admin_ai_provider_registry')).rows[0].enabled).toBe(false);
    expect(await registry.adoptImported(config, 7)).toMatchObject({ enabled: true, connectionId: imported.connectionId });
    const state = (await pool.query('SELECT mode,version,allowed_models,default_model FROM admin_ai_model_policy')).rows[0];
    expect(state).toMatchObject({ mode: 'managed', version: '8', allowed_models: ['model-a'], default_model: 'model-a' });
    const service = createProviderRegistry({ driver, crypto, catalog: { probe: async () => ['model-a'] } });
    expect(await service.resolve({})).toMatchObject({ mode: 'managed', config: { model: 'model-a', apiKey: syntheticKey, registered: true } });
    expect(await registry.adoptImported(config, 7)).toMatchObject({ enabled: true, connectionId: imported.connectionId, alreadyEnabled: true });
  });

  it('adopts the same legacy endpoint after canonical URL normalization', async () => {
    const config:AiConfig={endpoint:'https://API.Example.com:443/v1/chat/completions',apiKey:syntheticKey,label:'原提供方',model:'model-a',timeoutMs:60000,tokenField:'max_tokens'};
    await registry.importLegacy(config);
    expect(await registry.adoptImported(config,0)).toMatchObject({enabled:true});
  });

  it('preserves explicit model selection when the imported configuration is in legacy mode', async () => {
    const config = { endpoint: 'https://127.0.0.1:18092/v1/chat/completions', apiKey: syntheticKey,
      label: '现有提供方', model: 'model-a', timeoutMs: 60000, tokenField: 'max_tokens' as const };
    await registry.importLegacy(config);
    await registry.adoptImported(config, 0);
    const catalog = { list: async () => ['model-a', 'model-b'], probe: async () => ['model-a', 'model-b'] };
    const service = createProviderRegistry({ driver, crypto, catalog });
    let sentModel = '';
    const upstream: typeof fetch = async (_input, init) => { sentModel = JSON.parse(String(init?.body)).model;
      return new Response('data: [DONE]\n\n', { headers: { 'content-type': 'text/event-stream' } }); };
    const app = await createDomainApp(createChatHandlers({ resolvePrincipal: principalResolver(TEST_USER_ID), configuration: () => null,
      providerRegistry: service, providerCatalog: catalog, providerFetch: upstream }));
    try {
      const response = await app.inject({ method: 'POST', url: '/api/v1/ai/chat/stream', headers: { authorization: 'Bearer synthetic' },
        payload: { model: 'model-b', messages: [{ role: 'user', content: 'fixture' }] } });
      expect(response.statusCode).toBe(200);
      expect(sentModel).toBe('model-b');
    } finally { await app.close(); }
  });

  it('retains a key only for the same canonical address, reseals it and rejects address changes without a replacement', async () => {
    const created = await registry.save({ name: '服务 A', baseUrl: 'https://API.example.com:443/v1/', apiKey: syntheticKey,
      timeoutMs: 60000, tokenField: 'max_tokens', reason: '新增测试服务' }, command('create-a'));
    const saved = await registry.save({ providerId: created.providerId, expectedRevision: created.revision, name: '服务 A 已更新',
      baseUrl: 'https://api.example.com/v1', timeoutMs: 30000, tokenField: 'max_tokens', reason: '调整超时' }, command('edit-a'));
    expect(saved).toMatchObject({ name: '服务 A 已更新', revision: 2, timeoutMs: 30000 });
    expect(saved.baseUrl).toBe(created.baseUrl);
    expect(saved.keyPresent).toBe(true);
    const rows = await pool.query('SELECT nonce,ciphertext FROM admin_ai_provider_connections WHERE provider_id=$1 ORDER BY revision', [created.providerId]);
    expect(rows.rows).toHaveLength(2);
    expect(rows.rows[0].nonce).not.toBe(rows.rows[1].nonce);
    for (const baseUrl of ['https://other.example.com/v1', 'https://api.example.com:444/v1', 'https://api.example.com/v2', 'http://api.example.com/v1']) {
      await expect(registry.save({ providerId: created.providerId, expectedRevision: saved.revision, name: '服务 A', baseUrl,
        apiKey: '', timeoutMs: 30000, tokenField: 'max_tokens', reason: '变更地址' }, command(`different-${randomUUID()}`)))
        .rejects.toMatchObject({ status: 400, message: expect.stringContaining('API Key') });
    }
    expect((await pool.query('SELECT count(*)::int AS n FROM admin_ai_provider_connections WHERE provider_id=$1', [created.providerId])).rows[0].n).toBe(2);
    expect((await registry.versions(created.providerId)).map(item => item.revision)).toEqual([2,1]);
  });

  it('deletes an unused provider with the standard audit reason even when its retired credential cannot be opened', async () => {
    const item = await registry.save({name:'旧密钥实例', baseUrl:'https://api.example.com/v1', apiKey:syntheticKey,
      timeoutMs:60000, tokenField:'max_tokens'}, command('retired-key-create'));
    const rotated = createProviderRegistry({driver, crypto:createProviderCrypto({currentEncryptionKeyId:'enc2', encryptionKeys:{enc2:Buffer.alloc(32,4)},
      currentCommandKeyId:'cmd1', commandKeys:{cmd1:Buffer.alloc(32,8)}})});
    const body = {expectedRevision:item.revision, reason:'删除提供方'};
    const deletion = {providerId:item.providerId, deleted:true};
    await expect(rotated.remove(item.providerId,body,command('retired-key-delete'))).resolves.toEqual(deletion);
    await expect(rotated.remove(item.providerId,body,command('retired-key-delete'))).resolves.toEqual(deletion);
    expect(await registry.list()).toEqual([]);
    expect((await pool.query("SELECT reason FROM admin_audit_events WHERE action='AI_PROVIDER_DELETED' AND target_id=$1", [item.providerId])).rows)
      .toEqual([{reason:'删除提供方'}]);
  });

  it('replays a committed command before version checks and rejects a different request under the same key', async () => {
    const body = { name: '服务 B', baseUrl: 'https://api.example.com/v1', apiKey: syntheticKey,
      timeoutMs: 60000, tokenField: 'max_tokens', reason: '新增测试服务' };
    const first = await registry.save(body, command('same-key'));
    expect(await registry.save(body, command('same-key'))).toEqual(first);
    await expect(registry.save({ ...body, apiKey: 'different-synthetic-key' }, command('same-key'))).rejects.toThrow();
    expect((await pool.query('SELECT count(*)::int AS n FROM admin_ai_providers')).rows[0].n).toBe(1);
    const events = await pool.query('SELECT * FROM admin_audit_events WHERE actor_id=$1', [actorId]);
    expect(events.rows).toHaveLength(1);
    expect(JSON.stringify(events.rows)).not.toContain(syntheticKey);
    const commands = await pool.query('SELECT * FROM admin_commands WHERE actor_id=$1', [actorId]);
    expect(JSON.stringify(commands.rows)).not.toContain(syntheticKey);
    expect(commands.rows[0].request_hash).toMatch(/^provider-hmac-v1:cmd1:[a-f0-9]{64}$/);
  });

  it('isolates candidate snapshots and atomically compares the current policy before switching', async () => {
    const create = (name: string) => registry.save({ name, baseUrl: `https://${name.toLowerCase()}.example.com/v1`, apiKey: syntheticKey,
      timeoutMs: 60000, tokenField: 'max_tokens', reason: '新增测试服务' }, command(`create-${name}`));
    const a = await create('ProviderA'), b = await create('ProviderB');
    const catalog = { probe: async () => ['model-a', 'model-b'] };
    const snapA = await registry.testConnection(a.connectionId, catalog);
    const draftA = await registry.savePolicy({ connectionId: a.connectionId, snapshotId: snapA.snapshotId, expectedRevision: 0,
      allowedModels: ['model-a'], defaultModel: 'model-a', modelSettings: {}, reason: '选择测试模型' }, command('policy-a'));
    await expect(registry.activate({ connectionId: a.connectionId, policyId: draftA.policyId, snapshotId: snapA.snapshotId,
      expectedGeneration: 0, expectedPolicyVersion: 0, reason: '切换测试服务' }, command('before-handover'))).rejects.toThrow();
    expect((await pool.query('SELECT enabled FROM admin_ai_provider_registry')).rows[0].enabled).toBe(false);
    // The remaining test starts after a real maintenance handover.
    await handover();
    const switchedA = await registry.activate({ connectionId: a.connectionId, policyId: draftA.policyId, snapshotId: snapA.snapshotId,
      expectedGeneration: 1, expectedPolicyVersion: 1, reason: '切换测试服务' }, command('activate-a'));
    expect(switchedA).toMatchObject({ connectionId: a.connectionId, generation: 2, mode: 'managed' });
    expect((await registry.binding()).active).toMatchObject({name:'ProviderA',connectionId:a.connectionId,allowedModels:['model-a'],defaultModel:'model-a',modelSettings:{'model-a':{maxTokens:2048,trialMaxTokens:1024}}});
    await expect(registry.remove(a.providerId, { expectedRevision: a.revision, reason: '删除测试服务' }, command('delete-active')))
      .rejects.toMatchObject({ code:'CONFLICT', message:expect.stringContaining('请先切换') });
    const snapB = await registry.testConnection(b.connectionId, catalog);
    const activeBefore = (await pool.query('SELECT * FROM admin_ai_provider_registry')).rows[0];
    expect(activeBefore.active_connection_id).toBe(a.connectionId);
    expect(activeBefore.active_snapshot_id).toBe(snapA.snapshotId);
    const draftB = await registry.savePolicy({ connectionId: b.connectionId, snapshotId: snapB.snapshotId, expectedRevision: 0,
      allowedModels: ['model-b'], defaultModel: 'model-b', modelSettings: { 'model-b': { maxTokens: 1500, trialMaxTokens: 700, temperature: 0.5 } },
      reason: '选择测试模型' }, command('policy-b'));
    // Another administrator pauses while the first administrator's preview is open.
    await pool.query("UPDATE admin_ai_model_policy SET mode='paused',version=version+1 WHERE singleton=true");
    const stale = { connectionId: b.connectionId, policyId: draftB.policyId, snapshotId: snapB.snapshotId,
      expectedGeneration: 2, expectedPolicyVersion: 2, reason: '切换测试服务' };
    await expect(registry.activate(stale, command('stale-switch'))).rejects.toThrow();
    expect((await pool.query('SELECT active_connection_id FROM admin_ai_provider_registry')).rows[0].active_connection_id).toBe(a.connectionId);
    const switchedB = await registry.activate({ ...stale, expectedPolicyVersion: 3 }, command('activate-b'));
    expect(switchedB).toMatchObject({ connectionId: b.connectionId, generation: 3, mode: 'paused' });
    expect(await registry.activate({ ...stale, expectedPolicyVersion: 3 }, command('activate-b'))).toEqual(switchedB);
    expect((await pool.query('SELECT mode,default_model,allowed_models FROM admin_ai_model_policy')).rows[0])
      .toMatchObject({ mode: 'paused', default_model: 'model-b', allowed_models: ['model-b'] });
    expect(await registry.remove(a.providerId, { expectedRevision: a.revision, reason: '删除测试服务' }, command('delete-inactive'))).toMatchObject({ deleted: true });
    expect((await registry.list()).map(item => item.providerId)).not.toContain(a.providerId);
  });

  it('rejects an expired or mismatched candidate snapshot and a missing trusted channel', async () => {
    await handover();
    const a = await registry.save({ name: '服务 A', baseUrl: 'https://a.example.com/v1', apiKey: syntheticKey,
      timeoutMs: 60000, tokenField: 'max_tokens', reason: '新增测试服务' }, command('create-a'));
    const b = await registry.save({ name: '服务 B', baseUrl: 'https://b.example.com/v1', apiKey: syntheticKey,
      timeoutMs: 60000, tokenField: 'max_tokens', reason: '新增测试服务' }, command('create-b'));
    const snap = await registry.testConnection(a.connectionId, { probe: async () => ['model-a'] });
    const draft = await registry.savePolicy({ connectionId: a.connectionId, snapshotId: snap.snapshotId, expectedRevision: 0,
      allowedModels: ['model-a'], defaultModel: 'model-a', modelSettings: {}, reason: '选择测试模型' }, command('policy-a'));
    const input = { connectionId: a.connectionId, policyId: draft.policyId, snapshotId: snap.snapshotId,
      expectedGeneration: 1, expectedPolicyVersion: 1, reason: '切换测试服务' };
    await expect(registry.activate({ ...input, connectionId: b.connectionId }, command('mismatched'))).rejects.toThrow();
    const noChannel = createProviderRegistry({ driver, crypto });
    await expect(noChannel.activate(input, command('no-channel'))).rejects.toThrow();
    await pool.query("UPDATE admin_ai_provider_snapshots SET fetched_at=now()-interval '2 minutes',expires_at=now()-interval '1 minute' WHERE id=$1", [snap.snapshotId]);
    await expect(registry.activate(input, command('expired'))).rejects.toThrow();
    expect((await pool.query('SELECT enabled FROM admin_ai_provider_registry')).rows[0].enabled).toBe(true);
  });

  it('rejects a switch preview when another administrator saves a newer policy on the same connection', async () => {
    await handover();
    const a=await registry.save({name:'服务 A',baseUrl:'https://a.example.com/v1',apiKey:syntheticKey,timeoutMs:60000,tokenField:'max_tokens',reason:'新增测试服务'},command('create-a'));
    const snapshot=await registry.testConnection(a.connectionId,{probe:async()=>['model-a','model-b']});
    const draft=await registry.savePolicy({connectionId:a.connectionId,snapshotId:snapshot.snapshotId,expectedRevision:0,allowedModels:['model-a'],defaultModel:'model-a',modelSettings:{},reason:'选择测试模型'},command('policy-a'));
    await registry.savePolicy({connectionId:a.connectionId,snapshotId:snapshot.snapshotId,expectedRevision:1,allowedModels:['model-b'],defaultModel:'model-b',modelSettings:{},reason:'更新测试模型'},command('policy-b'));
    await expect(registry.activate({connectionId:a.connectionId,policyId:draft.policyId,snapshotId:snapshot.snapshotId,expectedGeneration:1,expectedPolicyVersion:1,reason:'切换测试服务'},command('stale-draft'))).rejects.toThrow();
    expect((await registry.binding()).connectionId).not.toBe(a.connectionId);
  });

  it('prevents an expired lease owner from writing after a newer test has completed', async () => {
    const a = await registry.save({ name: '服务 A', baseUrl: 'https://a.example.com/v1', apiKey: syntheticKey,
      timeoutMs: 60000, tokenField: 'max_tokens', reason: '新增测试服务' }, command('create-a'));
    let resolveOld!: (items: string[]) => void;
    let started!: () => void;
    const ready = new Promise<void>(resolve => { started = resolve; });
    const pending = registry.testConnection(a.connectionId, { probe: async () => {
      started(); return await new Promise<string[]>(resolve => { resolveOld = resolve; });
    } });
    await ready;
    await pool.query("UPDATE admin_ai_provider_leases SET lease_until=now()-interval '1 second',last_attempt_at=clock_timestamp()-interval '6 seconds' WHERE connection_id=$1", [a.connectionId]);
    const latest = await registry.testConnection(a.connectionId, { probe: async () => ['new-model'] });
    resolveOld(['old-model']);
    await expect(pending).rejects.toThrow();
    const snapshots = await pool.query('SELECT id,models FROM admin_ai_provider_snapshots WHERE connection_id=$1', [a.connectionId]);
    expect(snapshots.rows).toEqual([{ id: latest.snapshotId, models: ['new-model'] }]);
  });

  it('uses one committed provider for each stream, applies model settings and fails closed when decryption fails', async () => {
    await handover();
    const catalog = { probe: async () => ['model-a', 'model-b'] };
    const activeRegistry = createProviderRegistry({ driver, crypto, catalog,
      verifyCandidate: async (connectionId, snapshotId) => ({ connectionId, snapshotId }) });
    const create = (name: string, apiKey: string) => registry.save({ name, baseUrl: `https://${name.toLowerCase()}.example.com/v1`, apiKey,
      timeoutMs: 60000, tokenField: 'max_tokens', reason: '新增测试服务' }, command(`create-${name}`));
    const a = await create('ProviderA', 'synthetic-key-a'), b = await create('ProviderB', 'synthetic-key-b');
    const snapA = await registry.testConnection(a.connectionId, catalog), snapB = await registry.testConnection(b.connectionId, catalog);
    const makePolicy = (connectionId: string, snapshotId: string, model: string, key: string) => registry.savePolicy({ connectionId, snapshotId, expectedRevision: 0,
      allowedModels: [model], defaultModel: model, modelSettings: { [model]: { maxTokens: 1500, trialMaxTokens: 700, temperature: 0.5, topP: 0.8 } },
      reason: '选择测试模型' }, command(key));
    const pa = await makePolicy(a.connectionId, snapA.snapshotId, 'model-a', 'policy-a');
    const pb = await makePolicy(b.connectionId, snapB.snapshotId, 'model-b', 'policy-b');
    await registry.activate({ connectionId: a.connectionId, policyId: pa.policyId, snapshotId: snapA.snapshotId,
      expectedGeneration: 1, expectedPolicyVersion: 1, reason: '切换测试服务' }, command('activate-a'));
    const calls: Array<{ url: string; body: Record<string, unknown>; authorization: string | null }> = [];
    let release!: () => void, started!: () => void;
    const ready = new Promise<void>(resolve => { started = resolve; });
    const gate = new Promise<void>(resolve => { release = resolve; });
    const upstream: typeof fetch = async (input, init) => {
      calls.push({ url: String(input), body: JSON.parse(String(init?.body)), authorization: new Headers(init?.headers).get('authorization') });
      if (calls.length === 1) { started(); await gate; }
      return new Response('data: [DONE]\n\n', { headers: { 'content-type': 'text/event-stream' } });
    };
    const app = await createDomainApp(createChatHandlers({ resolvePrincipal: principalResolver(TEST_USER_ID),
      configuration: () => null, providerRegistry: activeRegistry, providerFetch: upstream,
      trialGuard: { authorize: async () => undefined } }));
    try {
      const headers = { authorization: 'Bearer synthetic' }, payload = { messages: [{ role: 'user', content: 'fixture' }] };
      const first = Promise.resolve(app.inject({ method: 'POST', url: '/api/v1/ai/chat/stream', headers, payload }));
      await Promise.race([ready, first.then(response => { throw new Error(`stream ended before upstream: ${response.statusCode}`); })]);
      await registry.activate({ connectionId: b.connectionId, policyId: pb.policyId, snapshotId: snapB.snapshotId,
        expectedGeneration: 2, expectedPolicyVersion: 2, reason: '切换测试服务' }, command('activate-b'));
      release();
      expect((await first).statusCode).toBe(200);
      expect((await app.inject({ method: 'POST', url: '/api/v1/ai/chat/stream', headers, payload: { ...payload, temperature: 1.1 } })).statusCode).toBe(200);
      expect((await app.inject({ method: 'POST', url: '/api/v1/ai/chat/stream', payload: { ...payload, trial: { device: 'A'.repeat(43), token: 'synthetic' } } })).statusCode).toBe(200);
      expect(calls.map(call => [call.url, call.body.model, call.body.max_tokens])).toEqual([
        ['https://providera.example.com/v1/chat/completions', 'model-a', 1500],
        ['https://providerb.example.com/v1/chat/completions', 'model-b', 1500],
        ['https://providerb.example.com/v1/chat/completions', 'model-b', 700],
      ]);
      expect(calls[0]!.body).toMatchObject({ temperature: 0.5, top_p: 0.8 });
      expect(calls[1]!.body.temperature).toBe(1.1);
      expect(calls.map(call => call.authorization)).toEqual(['Bearer synthetic-key-a','Bearer synthetic-key-b','Bearer synthetic-key-b']);
      const wrongCrypto = createProviderCrypto({ currentEncryptionKeyId: 'enc1', encryptionKeys: { enc1: Buffer.alloc(32, 9) },
        currentCommandKeyId: 'cmd1', commandKeys: { cmd1: Buffer.alloc(32, 8) } });
      await expect(createProviderRegistry({ driver, crypto: wrongCrypto, catalog }).resolve({})).rejects.toThrow();
    } finally { release(); await app.close(); }
  });

  it('rejects a disappeared default while allowing other listed models and never revives an expired snapshot on failure', async () => {
    await handover();
    let online = true;
    const catalog = { probe: async () => { if (!online) throw new Error('synthetic offline'); return ['model-a', 'model-b']; } };
    const service = createProviderRegistry({ driver, crypto, catalog, verifyCandidate: async (connectionId, snapshotId) => ({ connectionId, snapshotId }) });
    const a = await registry.save({ name: '服务 A', baseUrl: 'https://a.example.com/v1', apiKey: syntheticKey,
      timeoutMs: 60000, tokenField: 'max_tokens', reason: '新增测试服务' }, command('create-a'));
    const snap = await registry.testConnection(a.connectionId, catalog);
    const draft = await registry.savePolicy({ connectionId: a.connectionId, snapshotId: snap.snapshotId, expectedRevision: 0,
      allowedModels: ['model-a', 'model-b'], defaultModel: 'model-a', modelSettings: {}, reason: '选择测试模型' }, command('policy-a'));
    await registry.activate({ connectionId: a.connectionId, policyId: draft.policyId, snapshotId: snap.snapshotId,
      expectedGeneration: 1, expectedPolicyVersion: 1, reason: '切换测试服务' }, command('activate-a'));
    await pool.query("UPDATE admin_ai_provider_snapshots SET models='[\"model-b\"]'::jsonb WHERE id=$1", [snap.snapshotId]);
    await expect(service.resolve({})).rejects.toMatchObject({ status: 503 });
    expect((await service.resolve({ model: 'model-b' }))?.config.model).toBe('model-b');
    online = false;
    await pool.query("UPDATE admin_ai_provider_snapshots SET fetched_at=now()-interval '2 minutes',expires_at=now()-interval '1 minute' WHERE id=$1", [snap.snapshotId]);
    await expect(service.resolve({})).rejects.toMatchObject({ status: 503 });
    expect((await pool.query('SELECT expires_at<now() AS expired FROM admin_ai_provider_snapshots WHERE id=$1', [snap.snapshotId])).rows[0].expired).toBe(true);
  });

  it('keeps the accepted provider and parameters for queued analyses and reflects later switches in status', async () => {
    await handover();
    const catalog = { probe: async () => ['model-a', 'model-b'] };
    const service = createProviderRegistry({ driver, crypto, catalog, verifyCandidate: async (connectionId, snapshotId) => ({ connectionId, snapshotId }) });
    const create = (name: string) => registry.save({ name, baseUrl: `https://${name.toLowerCase()}.example.com/v1`, apiKey: syntheticKey,
      timeoutMs: 60000, tokenField: 'max_tokens', reason: '新增测试服务' }, command(`create-${name}`));
    const a = await create('ProviderA'), b = await create('ProviderB');
    const sa = await registry.testConnection(a.connectionId, catalog), sb = await registry.testConnection(b.connectionId, catalog);
    const policy = (connectionId: string, snapshotId: string, model: string, key: string) => registry.savePolicy({ connectionId, snapshotId, expectedRevision: 0,
      allowedModels: [model], defaultModel: model, modelSettings: { [model]: { maxTokens: 1234 } }, reason: '选择测试模型' }, command(key));
    const pa = await policy(a.connectionId, sa.snapshotId, 'model-a', 'policy-a'), pb = await policy(b.connectionId, sb.snapshotId, 'model-b', 'policy-b');
    await registry.activate({ connectionId: a.connectionId, policyId: pa.policyId, snapshotId: sa.snapshotId,
      expectedGeneration: 1, expectedPolicyVersion: 1, reason: '切换测试服务' }, command('activate-a'));
    let release!: () => void, started!: () => void;
    const ready = new Promise<void>(resolve => { started = resolve; }), gate = new Promise<void>(resolve => { release = resolve; });
    const calls: AiConfig[] = [];
    const charts = emptyChartRepository(), chartId = '33333333-3333-4333-8333-333333333333';
    seedChart(charts, { id: chartId, userId: TEST_USER_ID, name: '合成命盘' });
    const runtime = createAiRuntime({ charts, jobs: createMemoryAiJobRepository(), facts: createAiFacts(),
      provider: { configuration: () => null, analyze: async config => { calls.push(config); if (calls.length === 1) { started(); await gate; } return '合成结果'; } },
      providerRegistry: service, resolvePrincipal: principalResolver(TEST_USER_ID), poolSize: 1 });
    const app = await createDomainApp(runtime.handlers);
    try {
      const statusA = await app.inject({ url: '/api/v1/ai/status?includeModels=1' });
      expect(statusA.json()).toMatchObject({ configured: true, model: 'model-a', models: ['model-a'] });
      const preview = await app.inject({ method: 'POST', url: '/api/v1/ai/preview', payload: { sourceChartIds: [chartId] } });
      const input = { sourceChartIds: [chartId], question: '合成问题', template: 'general', shareConfirmed: true, previewHash: preview.json().previewHash };
      expect((await app.inject({ method: 'POST', url: '/api/v1/ai/analyses', payload: input })).statusCode).toBe(202);
      await ready;
      expect((await app.inject({ method: 'POST', url: '/api/v1/ai/analyses', payload: input })).statusCode).toBe(202);
      await registry.activate({ connectionId: b.connectionId, policyId: pb.policyId, snapshotId: sb.snapshotId,
        expectedGeneration: 2, expectedPolicyVersion: 2, reason: '切换测试服务' }, command('activate-b'));
      expect((await app.inject({ url: '/api/v1/ai/status?includeModels=1' })).json()).toMatchObject({ model: 'model-b', models: ['model-b'] });
      release(); await runtime.whenIdle();
      expect(calls.map(config => [config.endpoint, config.model, config.modelSettings?.maxTokens])).toEqual([
        ['https://providera.example.com/v1/chat/completions','model-a',1234],
        ['https://providera.example.com/v1/chat/completions','model-a',1234],
      ]);
    } finally { release(); await runtime.whenIdle(); await app.close(); }
  });

  it.each(['switch', 'initial'] as const)('publishes a %s provider through authenticated management and exposes only its model catalogue', async mode => {
    const initial = mode === 'initial';
    const baseUrl = `${initial ? 'http' : 'https'}://api.example.com/v1`;
    const previousVersion = initial ? 0 : await handover();
    const auth = createPersistentAuthRuntime({ driver, env: { HOROSA_JWT_SECRET: 'synthetic-auth-secret-only-for-provider-tests', HOROSA_BCRYPT_COST: '4' } });
    const password = 'Synthetic-Provider-Password9';
    const account = await auth.users.insert({ email: `${randomUUID()}@example.test`, passwordHash: await hashPassword(password, 4),
      displayName: '管理员测试', role: 'ADMIN', status: 'ACTIVE' });
    const catalog = {
      probe: async () => ['model-a', 'unpublished-model'],
      probeWithDetails: async (config: AiConfig) => {
        expect(config.apiKey).toBe(syntheticKey);
        expect(config.endpoint).toBe(`${baseUrl}/chat/completions`);
        return { models: ['model-a', 'unpublished-model'], modelDetails: [
          { id: 'model-a', name: '真实模型名称', contextLength: 32768, maxOutputTokens: 1500 },
          { id: 'unpublished-model', name: syntheticKey }, { id: 'not-in-catalog', name: '无效模型' },
        ] };
      },
    };
    const service = createProviderRegistry({ driver, crypto, catalog });
    const admin = createProviderRegistry({ driver, crypto, allowInitialActivation: initial, verifyCandidate: service.verifySnapshot });
    const probedModels: string[] = [];
    const probe = createProviderChatProbe(async (input, init) => {
      const body = JSON.parse(String(init?.body));
      expect(String(input)).toBe(`${baseUrl}/chat/completions`);
      expect(new Headers(init?.headers).get('authorization')).toBe(`Bearer ${syntheticKey}`);
      expect(body).toMatchObject({stream:true,messages:[{role:'user',content:'Reply with OK.'}]});
      probedModels.push(body.model);
      return new Response('data: {"choices":[{"delta":{"content":"fixture response"}}]}\n\ndata: [DONE]\n\n',
        {headers:{'content-type':'text/event-stream'}});
    });
    const app = await createConsoleServer({ driver, auth, origins: ['http://127.0.0.1:5199'], providerRegistry: admin,
      providerTest: connectionId => service.testConnection(connectionId, catalog, true),
      providerModelTest: (connectionId,snapshotId,model) => service.testModel(connectionId,snapshotId,model,probe) });
    const resolvePrincipal = principalResolver(TEST_USER_ID);
    const runtime = createAiRuntime({ charts: emptyChartRepository(), jobs: createMemoryAiJobRepository(), facts: createAiFacts(),
      provider: { configuration: () => null, analyze: async () => 'unused' }, providerRegistry: service, resolvePrincipal });
    const upstream: typeof fetch = async (input, init) => {
      expect(String(input)).toBe(`${baseUrl}/chat/completions`);
      expect(init?.headers).toMatchObject({ Authorization: `Bearer ${syntheticKey}` });
      expect(JSON.parse(String(init?.body))).toMatchObject({ model:'model-a', max_tokens:1500, temperature:0.2 });
      return new Response('data: {"choices":[{"delta":{"content":"合成回答"},"finish_reason":null}]}\n\ndata: [DONE]\n\n',
        { headers: { 'content-type':'text/event-stream' } });
    };
    const userApp = await createDomainApp({ ...runtime.handlers, ...createChatHandlers({ configuration: () => null,
      resolvePrincipal, providerRegistry: service, providerFetch: upstream }) });
    try {
      expect((await app.inject({ url: '/api/v1/admin/console/providers' })).statusCode).toBe(401);
      if (initial) expect((await userApp.inject({ url:'/api/v1/ai/status?includeModels=1' })).json()).toEqual({configured:false});
      const login = await app.inject({ method: 'POST', url: '/api/v1/admin/console/session/login', payload: { email: account.email, password, platform: 'native' } });
      expect(login.statusCode).toBe(200);
      const headers = { authorization: `Bearer ${login.json().accessToken}`, 'idempotency-key': randomUUID() };
      const save = await app.inject({ method: 'POST', url: '/api/v1/admin/console/providers', headers, payload: { name: '服务 A',
        baseUrl, apiKey: syntheticKey, timeoutMs: 60000, tokenField: 'max_tokens' } });
      expect(save.statusCode).toBe(200);
      expect(save.body).not.toContain(syntheticKey);
      const created = save.json();
      expect(created.baseUrl).toBe(baseUrl);
      expect((await pool.query("SELECT reason FROM admin_audit_events WHERE action='AI_PROVIDER_SAVED' AND target_id=$1", [created.providerId])).rows)
        .toEqual([{ reason: '保存提供方连接配置' }]);
      const listed = await app.inject({ url: '/api/v1/admin/console/providers', headers });
      expect(listed.json().items).toHaveLength(initial ? 1 : 2);
      expect(listed.json().binding.firstActivationReady).toBe(initial ? true : undefined);
      expect(listed.json().items.some((item:{providerId:string})=>item.providerId===created.providerId)).toBe(true);
      expect(listed.body).not.toContain(syntheticKey);
      const tested = await app.inject({ method: 'POST', url: `/api/v1/admin/console/providers/connections/${created.connectionId}/test`, headers });
      expect(tested.json()).toMatchObject({ connectionId: created.connectionId, models: ['model-a', 'unpublished-model'],
        modelDetails: [{ id: 'model-a', name: '真实模型名称', contextLength: 32768, maxOutputTokens: 1500 }] });
      expect(tested.body).not.toContain(syntheticKey);
      const probePath = `/api/v1/admin/console/providers/connections/${created.connectionId}/test-model`;
      const probeInput = {snapshotId:tested.json().snapshotId,model:'model-a'};
      expect((await app.inject({method:'POST',url:probePath,payload:probeInput})).statusCode).toBe(401);
      expect((await app.inject({method:'POST',url:probePath,headers,payload:{...probeInput,model:'unknown-model'}})).statusCode).toBe(409);
      expect((await app.inject({method:'POST',url:probePath,headers,payload:{...probeInput,endpoint:'https://fixture.example.test'}})).statusCode).toBe(400);
      expect(probedModels).toEqual([]);
      const probed = await app.inject({method:'POST',url:probePath,headers,payload:probeInput});
      expect(probed.statusCode).toBe(200);
      expect(probed.json()).toEqual({status:'ok',upstreamStatus:200,elapsedMs:expect.any(Number)});
      expect(probedModels).toEqual(['model-a']);
      const savedPolicy = await app.inject({ method: 'POST', url: '/api/v1/admin/console/providers/policies', headers: { ...headers, 'idempotency-key': randomUUID() },
        payload: { connectionId: created.connectionId, snapshotId: tested.json().snapshotId, expectedRevision: 0,
          allowedModels: ['model-a'], defaultModel: 'model-a', modelSettings: { 'model-a': { maxTokens:1500, temperature:0.2 } } } });
      expect(savedPolicy.statusCode).toBe(200);
      const activation = { connectionId: created.connectionId, policyId: savedPolicy.json().policyId, snapshotId: tested.json().snapshotId,
        expectedGeneration: previousVersion, expectedPolicyVersion: previousVersion };
      if (initial) await expect(registry.activate(activation, command('initial-without-opt-in'))).rejects.toMatchObject({ status:503 });
      const activated = await app.inject({ method: 'POST', url: '/api/v1/admin/console/providers/activate', headers: { ...headers, 'idempotency-key': randomUUID() },
        payload: activation });
      expect(activated.json()).toMatchObject({ mode: 'managed', connectionId: created.connectionId });
      const versions = await app.inject({ url: `/api/v1/admin/console/providers/${created.providerId}/versions`, headers });
      expect(versions.json()[0]).toMatchObject({ active: true, latestPolicy: { defaultModel: 'model-a' } });
      expect(versions.body).not.toContain(syntheticKey);
      expect((await userApp.inject({ url: '/api/v1/ai/status?includeModels=1' })).json()).toEqual({
        configured:true, model:'model-a', models:['model-a'], providerLabel:'服务 A',
      });
      const chat = await userApp.inject({ method:'POST', url:'/api/v1/ai/chat/stream',
        payload:{ messages:[{ role:'user', content:'合成问题' }] } });
      expect(chat.statusCode).toBe(200);
      expect(chat.body).toContain('合成回答');
      expect(chat.body).not.toContain(syntheticKey);
    } finally { await Promise.all([app.close(), userApp.close()]); }
  });

  it('preserves the explicit handover for an imported legacy provider even with first-publication enabled', async () => {
    const config:AiConfig = { endpoint:'https://127.0.0.1:18092/v1/chat/completions', apiKey:syntheticKey,
      label:'原有提供方', model:'model-a', timeoutMs:60000, tokenField:'max_tokens' };
    const { connectionId } = await registry.importLegacy(config);
    const captured = await registry.testConnection(connectionId, { probe: async () => ['model-a'] });
    const admin = createProviderRegistry({ driver, crypto, allowInitialActivation:true, verifyCandidate:registry.verifySnapshot });
    const policy = await registry.savePolicy({ connectionId, snapshotId:captured.snapshotId, expectedRevision:1,
      allowedModels:['model-a'], defaultModel:'model-a', modelSettings:{}, reason:'维护已有配置' }, command('legacy-draft'));
    expect((await admin.binding()).firstActivationReady).toBeUndefined();
    await expect(admin.activate({ connectionId, policyId:policy.policyId, snapshotId:captured.snapshotId,
      expectedGeneration:0, expectedPolicyVersion:0, reason:'维护已有配置' }, command('must-adopt'))).rejects.toMatchObject({ status:503 });
    expect(await registry.adoptImported(config, 0)).toMatchObject({enabled:true});
  });
});
