import { randomUUID } from 'node:crypto';
import type { CommandContext } from '../console/business.js';
import { ConsoleError, objectBody } from '../console/http.js';
import { query, type PgDriver, type PgTransactionalDriver } from '../repos/pg/driver.js';
import type { AiConfig, AiTokenField } from './config.js';
import type { createProviderCrypto, StoredProviderKey } from './providerCrypto.js';
import { normalizeProviderBase } from './providerNetwork.js';
import type { ProviderChatProbe } from './providerChatStream.js';
import { sanitizeProviderModelDetails, validServerModel, type ProviderCatalogProbe, type ProviderModelDetails } from './modelCatalog.js';
import { ApiError } from '../errors.js';
import { commerceEnabled } from './commerce.js';

const invalid = (message = '提供方配置参数无效'): never => { throw new ConsoleError(400, 'INVALID_INPUT', message); };
const conflict = (message = '提供方配置已变化，请刷新后重试'): never => { throw new ConsoleError(409, 'CONFLICT', message); };
const unavailable = () => new ConsoleError(503, 'PROVIDER_UNAVAILABLE', '提供方配置暂不可用');
const forbidden = () => new ConsoleError(403, 'FORBIDDEN', '管理员身份已失效');
const catalogTimeouts = (db: PgDriver) => db.query(query("SELECT set_config('lock_timeout','3s',true),set_config('statement_timeout','5s',true)"));
type Crypto = ReturnType<typeof createProviderCrypto>;

export interface ProviderConnectionView {
  providerId: string;
  connectionId: string;
  revision: number;
  name: string;
  baseUrl: string;
  tokenField: AiTokenField;
  timeoutMs: number;
  keyPresent: true;
  active: boolean;
}
export interface ProviderModelSettings {
  maxTokens: number;
  trialMaxTokens: number;
  temperature?: number;
  topP?: number;
}
export interface ProviderPolicyView {
  policyId: string;
  connectionId: string;
  revision: number;
  allowedModels: string[];
  defaultModel: string;
  modelSettings: Record<string, ProviderModelSettings>;
}
export interface ProviderSnapshotView {
  connectionId: string;
  snapshotId: string;
  models: string[];
  fetchedAt: string;
  expiresAt: string;
  modelDetails?: ProviderModelDetails[];
}
export interface ProviderVersionView extends ProviderConnectionView {
  providerRevision: number;
  latestPolicy: ProviderPolicyView | null;
  latestSnapshot: (ProviderSnapshotView & { fresh: boolean }) | null;
}

function modelSettings(value: unknown, models: string[]): Record<string, ProviderModelSettings> {
  const source = objectBody(value);
  if (Object.keys(source).some(model => !models.includes(model))) return invalid();
  const out: Record<string, ProviderModelSettings> = Object.create(null) as Record<string, ProviderModelSettings>;
  for (const model of models) {
    const setting = Object.hasOwn(source, model) && source[model] !== undefined ? objectBody(source[model]) : {};
    if (Object.keys(setting).some(key => !['maxTokens', 'trialMaxTokens', 'temperature', 'topP'].includes(key))) return invalid();
    const maxTokens = setting.maxTokens === undefined ? 2048 : integer(setting.maxTokens, 1, 8192);
    const trialMaxTokens = setting.trialMaxTokens === undefined ? Math.min(1024, maxTokens) : integer(setting.trialMaxTokens, 1, 1024);
    if (trialMaxTokens > maxTokens) return invalid();
    const result: ProviderModelSettings = { maxTokens, trialMaxTokens };
    for (const [key, maximum] of [['temperature', 2], ['topP', 1]] as const) {
      const number = setting[key];
      if (number !== undefined) {
        if (typeof number !== 'number' || !Number.isFinite(number) || number < 0 || number > maximum) return invalid();
        result[key] = number;
      }
    }
    out[model] = result;
  }
  return out;
}

function safeText(value: unknown, min: number, max: number): string {
  if (typeof value !== 'string') return invalid();
  const text = value.trim();
  if ([...text].length < min || [...text].length > max || /[\x00-\x1f\x7f]/.test(text)) return invalid();
  return text;
}
function auditReason(value: unknown, fallback: string): string {
  return value === undefined ? fallback : safeText(value, 3, 500);
}
function integer(value: unknown, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max) return invalid();
  return value;
}
function rowInteger(value: unknown): number {
  const result = Number(value);
  if (!Number.isSafeInteger(result) || result < 0) throw unavailable();
  return result;
}
function stored(row: Record<string, unknown>): StoredProviderKey {
  return { keyId: String(row.encryption_key_id), nonce: String(row.nonce), ciphertext: String(row.ciphertext), tag: String(row.tag) };
}
function parsedModels(value: unknown): string[] {
  try {
    const parsed: unknown = typeof value === 'string' ? JSON.parse(value) : value;
    if (!Array.isArray(parsed) || parsed.some(item => typeof item !== 'string')) throw unavailable();
    return parsed as string[];
  } catch { throw unavailable(); }
}
function protectFields(secret: string, ...fields: string[]): void {
  if (fields.some(field => field.includes(secret))) return invalid();
}
function commandValid(command: CommandContext): void {
  if (!command.userId || command.userId.length > 255 || !command.requestId || command.requestId.length > 255 ||
      !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,199}$/.test(command.idempotencyKey)) return invalid();
}
function toView(row: Record<string, unknown>): ProviderConnectionView {
  if ((row.token_field !== 'max_tokens' && row.token_field !== 'max_completion_tokens') || !row.id || !row.connection_id) throw unavailable();
  return { providerId: String(row.id), connectionId: String(row.connection_id), revision: rowInteger(row.revision),
    name: String(row.display_name), baseUrl: String(row.base_url), tokenField: row.token_field,
    timeoutMs: rowInteger(row.timeout_ms), keyPresent: true, active: row.active === true || row.active === 't' };
}
async function view(db: PgDriver, providerId: string): Promise<ProviderConnectionView> {
  const result = await db.query(query(`SELECT p.id,p.revision,c.id AS connection_id,c.display_name,c.base_url,c.token_field,c.timeout_ms,
    (r.enabled AND r.active_connection_id=c.id) AS active FROM admin_ai_providers p
    JOIN admin_ai_provider_connections c ON c.provider_id=p.id AND c.revision=p.revision
    CROSS JOIN admin_ai_provider_registry r WHERE p.id=$1 AND p.deleted_at IS NULL AND r.singleton=true`, [providerId]));
  if (!result.rows[0]) throw unavailable();
  return toView(result.rows[0]);
}
function rethrow(error: unknown): never {
  if (error instanceof ConsoleError) throw error;
  throw unavailable();
}

/** The service and console share one encrypted registry; plaintext never appears in views or command results. */
export function createProviderRegistry(options: { driver: PgTransactionalDriver; crypto: Crypto;
  catalog?: ProviderCatalogProbe;
  allowInitialActivation?: boolean;
  verifyCandidate?: (connectionId: string, snapshotId: string) => Promise<{ connectionId: string; snapshotId: string }> }) {
  const { driver, crypto } = options;

  function canActivateFirst(state: Record<string, unknown>): boolean {
    return options.allowInitialActivation === true && Boolean(options.verifyCandidate) &&
      (state.enabled === false || state.enabled === 'f') && rowInteger(state.generation) === 0 &&
      state.active_connection_id === null && state.active_policy_id === null && state.active_snapshot_id === null &&
      state.mode === 'legacy' && rowInteger(state.version) === 0 &&
      state.default_model === null && state.config_identity === null && parsedModels(state.allowed_models).length === 0;
  }

  async function runCommand<T>(operation: string, body: Record<string, unknown>, command: CommandContext, work: (db: PgDriver) => Promise<T>): Promise<T> {
    commandValid(command);
    const signed = crypto.signCommand(command.userId, operation, body);
    try {
      return await driver.withTransaction(async db => {
        const commerce=await commerceEnabled(db,true);
        if(commerce && operation==='provider-activate')return conflict();
        const actor = (await db.query(query('SELECT role,status FROM accounts WHERE id=$1 FOR UPDATE', [command.userId]))).rows[0];
        if (!actor || actor.role !== 'ADMIN' || actor.status !== 'ACTIVE') throw forbidden();
        const requestHash = `provider-hmac-v1:${signed.keyId}:${signed.digest}`;
        const inserted = await db.query(query(`INSERT INTO admin_commands(actor_id,idempotency_key,request_hash,created_at)
          VALUES($1,$2,$3,clock_timestamp()) ON CONFLICT(actor_id,idempotency_key) DO NOTHING RETURNING actor_id`,
          [command.userId, command.idempotencyKey, requestHash]));
        if (!inserted.rows.length) {
          const old = (await db.query(query('SELECT request_hash,response_json FROM admin_commands WHERE actor_id=$1 AND idempotency_key=$2', [command.userId, command.idempotencyKey]))).rows[0];
          const match = typeof old?.request_hash === 'string' ? /^provider-hmac-v1:([A-Za-z0-9_-]{1,80}):([a-f0-9]{64})$/.exec(old.request_hash) : null;
          if (!match || !old?.response_json || !crypto.verifyCommand(command.userId, operation, body, { keyId: match[1]!, digest: match[2]! })) return conflict();
          return (typeof old.response_json === 'string' ? JSON.parse(old.response_json) : old.response_json) as T;
        }
        const result = await work(db);
        await db.query(query('UPDATE admin_commands SET response_json=$3::jsonb WHERE actor_id=$1 AND idempotency_key=$2',
          [command.userId, command.idempotencyKey, JSON.stringify(result)]));
        return result;
      });
    } catch (error) { return rethrow(error); }
  }

  async function list(): Promise<ProviderConnectionView[]> {
    try {
      const rows = await driver.query(query(`SELECT p.id,p.revision,c.id AS connection_id,c.display_name,c.base_url,c.token_field,c.timeout_ms,
        (r.enabled AND r.active_connection_id=c.id) AS active FROM admin_ai_providers p
        JOIN admin_ai_provider_connections c ON c.provider_id=p.id AND c.revision=p.revision
        CROSS JOIN admin_ai_provider_registry r WHERE p.deleted_at IS NULL AND r.singleton=true ORDER BY p.created_at,p.id`));
      return rows.rows.map(toView);
    } catch (error) { return rethrow(error); }
  }

  async function binding(): Promise<{ enabled: boolean; connectionId: string | null; snapshotId: string | null; generation: number;
    firstActivationReady?: true;
    active: {connectionId:string;name:string;allowedModels:string[];defaultModel:string;modelSettings:Record<string,ProviderModelSettings>} | null }> {
    try {
      const row = (await driver.query(query(`SELECT r.enabled,r.generation,r.active_connection_id,r.active_policy_id,r.active_snapshot_id,
        c.display_name,p.allowed_models AS draft_allowed,p.default_model AS draft_default,p.model_settings,
        m.mode,m.version,m.allowed_models,m.default_model,m.config_identity
        FROM admin_ai_provider_registry r CROSS JOIN admin_ai_model_policy m
        LEFT JOIN admin_ai_provider_connections c ON c.id=r.active_connection_id
        LEFT JOIN admin_ai_provider_policies p ON p.id=r.active_policy_id AND p.connection_id=c.id
        WHERE r.singleton=true AND m.singleton=true`))).rows[0];
      if (!row) throw unavailable();
      const enabled=row.enabled === true || row.enabled === 't';
      let active:null | {connectionId:string;name:string;allowedModels:string[];defaultModel:string;modelSettings:Record<string,ProviderModelSettings>} = null;
      if(enabled) {
        if(!row.active_connection_id || !row.display_name || !row.draft_default) throw unavailable();
        const draft=parsedModels(row.draft_allowed),allowed=parsedModels(row.allowed_models);
        const raw=typeof row.model_settings==='string' ? JSON.parse(row.model_settings) as unknown : row.model_settings;
        const storedSettings=modelSettings(raw,draft);
        const defaults:ProviderModelSettings={maxTokens:2048,trialMaxTokens:1024};
        const currentDefault=row.mode==='legacy' ? String(row.draft_default) : (row.default_model ? String(row.default_model) : String(row.draft_default));
        const settings=Object.fromEntries([...new Set([...allowed,currentDefault])].map(id=>[id,storedSettings[id] ?? defaults]));
        active={connectionId:String(row.active_connection_id),name:String(row.display_name),allowedModels:allowed,defaultModel:currentDefault,modelSettings:settings};
      }
      const firstActivationReady = canActivateFirst(row) && !await commerceEnabled(driver);
      return { enabled, active, generation: rowInteger(row.generation),
        ...(firstActivationReady ? { firstActivationReady: true as const } : {}),
        connectionId: row.active_connection_id ? String(row.active_connection_id) : null,
        snapshotId: row.active_snapshot_id ? String(row.active_snapshot_id) : null };
    } catch (error) { return rethrow(error); }
  }

  async function versions(providerId: string): Promise<ProviderVersionView[]> {
    try {
      providerId = safeText(providerId, 1, 80);
      const rows = await driver.query(query(`SELECT p.id,p.revision AS provider_revision,c.revision,c.id AS connection_id,c.display_name,c.base_url,c.token_field,c.timeout_ms,
        (r.enabled AND r.active_connection_id=c.id) AS active,
        policy.id AS policy_id,policy.revision AS policy_revision,policy.allowed_models,policy.default_model,policy.model_settings,
        snap.id AS snapshot_id,snap.models AS snapshot_models,snap.fetched_at,snap.expires_at,(snap.expires_at>clock_timestamp()) AS fresh
        FROM admin_ai_providers p JOIN admin_ai_provider_connections c ON c.provider_id=p.id
        CROSS JOIN admin_ai_provider_registry r
        LEFT JOIN LATERAL (SELECT * FROM admin_ai_provider_policies WHERE connection_id=c.id ORDER BY revision DESC LIMIT 1) policy ON true
        LEFT JOIN LATERAL (SELECT * FROM admin_ai_provider_snapshots WHERE connection_id=c.id ORDER BY fetched_at DESC,id DESC LIMIT 1) snap ON true
        WHERE p.id=$1 AND p.deleted_at IS NULL AND r.singleton=true ORDER BY c.revision DESC`, [providerId]));
      return rows.rows.map(row => {
        const connection = toView(row);
        let latestPolicy: ProviderPolicyView | null = null;
        if (row.policy_id) {
          const allowed = parsedModels(row.allowed_models);
          const raw = typeof row.model_settings === 'string' ? JSON.parse(row.model_settings) as unknown : row.model_settings;
          latestPolicy = { policyId: String(row.policy_id), connectionId: connection.connectionId, revision: rowInteger(row.policy_revision),
            allowedModels: allowed, defaultModel: String(row.default_model ?? ''), modelSettings: modelSettings(raw, allowed) };
        }
        const latestSnapshot = row.snapshot_id ? { connectionId: connection.connectionId, snapshotId: String(row.snapshot_id),
          models: parsedModels(row.snapshot_models), fetchedAt: new Date(String(row.fetched_at)).toISOString(), expiresAt: new Date(String(row.expires_at)).toISOString(),
          fresh: row.fresh === true || row.fresh === 't' } : null;
        return { ...connection, providerRevision: rowInteger(row.provider_revision), latestPolicy, latestSnapshot };
      });
    } catch (error) { return rethrow(error); }
  }

  async function remove(providerId: string, value: unknown, command: CommandContext): Promise<{ providerId: string; deleted: true }> {
    providerId = safeText(providerId, 1, 80);
    const body = objectBody(value);
    if (Object.keys(body).some(key => !['expectedRevision','reason'].includes(key))) return invalid();
    const standardReason = '删除提供方';
    const expected = integer(body.expectedRevision, 1, Number.MAX_SAFE_INTEGER), why = auditReason(body.reason, standardReason);
    return await runCommand('provider-delete', { providerId, ...body }, command, async db => {
      const current = (await db.query(query('SELECT active_connection_id FROM admin_ai_provider_registry WHERE singleton=true FOR UPDATE'))).rows[0];
      const provider = (await db.query(query('SELECT revision,deleted_at FROM admin_ai_providers WHERE id=$1 FOR UPDATE', [providerId]))).rows[0];
      if (!current || !provider || provider.deleted_at || rowInteger(provider.revision) !== expected) return conflict();
      const active = await db.query(query('SELECT id FROM admin_ai_provider_connections WHERE id=$1 AND provider_id=$2',
        [current.active_connection_id ? String(current.active_connection_id) : '', providerId]));
      if (active.rows.length) return conflict('该提供方仍绑定到当前模型配置。请先切换到其他提供方，再删除。');
      const installed=(await db.query(query("SELECT to_regclass('public.ai_commerce_state') IS NOT NULL AS installed"))).rows[0];
      if (!installed) throw unavailable();
      if (installed.installed === true || installed.installed === 't') {
        const inUse=await db.query(query(`SELECT 1 FROM ai_model_heads h JOIN ai_route_mappings m ON m.route_id=h.route_id
          JOIN admin_ai_provider_connections c ON c.id=m.connection_id WHERE c.provider_id=$1 AND m.enabled LIMIT 1`,[providerId]));
        if(inUse.rows.length)return conflict('该提供方仍被平台模型渠道引用。请先在「多渠道与 AI 套餐」中调整渠道，再删除。');
      }
      const before = await view(db, providerId);
      if (why !== standardReason) {
        const existing = await privateConnection(db, before.connectionId);
        protectFields(existing.config.apiKey, why);
      }
      await db.query(query('UPDATE admin_ai_providers SET deleted_at=clock_timestamp() WHERE id=$1', [providerId]));
      const result = { providerId, deleted: true as const };
      await db.query(query(`INSERT INTO admin_audit_events(id,created_at,actor_id,action,target_id,reason,request_id,before_json,after_json)
        VALUES($1,clock_timestamp(),$2,'AI_PROVIDER_DELETED',$3,$4,$5,$6::jsonb,$7::jsonb)`,
        [randomUUID(), command.userId, providerId, why, command.requestId, JSON.stringify(before), JSON.stringify(result)]));
      return result;
    });
  }

  /** Run only inside the actual AI service with its existing config; this does not enable the registry. */
  async function importLegacy(config: AiConfig, options?: { skipIfCommerceEnabled?: boolean }): Promise<{ imported: boolean; connectionId: string }> {
    try {
      return await driver.withTransaction(async db => {
        if(await commerceEnabled(db,true)) {
          if(!options?.skipIfCommerceEnabled)return conflict();
          const registry=(await db.query(query('SELECT active_connection_id FROM admin_ai_provider_registry WHERE singleton=true FOR SHARE'))).rows[0];
          if(!registry?.active_connection_id)throw unavailable();
          return {imported:false,connectionId:String(registry.active_connection_id)};
        }
        const suffix = '/chat/completions';
        if (!config.endpoint.endsWith(suffix)) return invalid();
        const baseUrl = normalizeProviderBase(config.endpoint.slice(0, -suffix.length));
        protectFields(config.apiKey, baseUrl);
        const name = config.label.includes(config.apiKey) ? '服务端提供方' : safeText(config.label, 1, 120);
        const state = (await db.query(query('SELECT enabled,active_connection_id,active_policy_id FROM admin_ai_provider_registry WHERE singleton=true FOR UPDATE'))).rows[0];
        if (!state) throw unavailable();
        if (state.active_connection_id) {
          const connectionId = String(state.active_connection_id);
          if (!state.active_policy_id) throw unavailable();
          if (state.enabled !== 't' && state.enabled !== true) {
            const old = (await db.query(query('SELECT * FROM admin_ai_provider_connections WHERE id=$1', [connectionId]))).rows[0];
            if (!old) throw unavailable();
            const secret = crypto.open({ providerId: String(old.provider_id), connectionId, baseUrl: String(old.base_url) }, stored(old));
            if (old.base_url !== baseUrl || secret !== config.apiKey || old.display_name !== name || old.token_field !== config.tokenField || rowInteger(old.timeout_ms) !== config.timeoutMs) throw unavailable();
          }
          return { imported: false, connectionId };
        }
        if (state.enabled === 't' || state.enabled === true || state.active_policy_id) throw unavailable();
        const policy = (await db.query(query('SELECT mode,allowed_models,default_model FROM admin_ai_model_policy WHERE singleton=true FOR SHARE'))).rows[0];
        if (!policy || !['legacy', 'managed', 'paused'].includes(String(policy.mode))) throw unavailable();
        const allowed = parsedModels(policy.allowed_models);
        const defaultModel = policy.mode === 'legacy' ? config.model : String(policy.default_model ?? '');
        if (!defaultModel || (policy.mode !== 'legacy' && !allowed.includes(defaultModel))) throw unavailable();
        const providerId = randomUUID(), connectionId = randomUUID(), policyId = randomUUID();
        const sealed = crypto.seal({ providerId, connectionId, baseUrl }, config.apiKey);
        await db.query(query('INSERT INTO admin_ai_providers(id,name,revision) VALUES($1,$2,1)', [providerId, name]));
        await db.query(query(`INSERT INTO admin_ai_provider_connections(id,provider_id,revision,display_name,base_url,token_field,timeout_ms,encryption_key_id,nonce,ciphertext,tag)
          VALUES($1,$2,1,$3,$4,$5,$6,$7,$8,$9,$10)`, [connectionId, providerId, name, baseUrl, config.tokenField, config.timeoutMs,
          sealed.keyId, sealed.nonce, sealed.ciphertext, sealed.tag]));
        await db.query(query('INSERT INTO admin_ai_provider_policies(id,connection_id,revision,allowed_models,default_model) VALUES($1,$2,1,$3::jsonb,$4)',
          [policyId, connectionId, JSON.stringify(allowed), defaultModel]));
        await db.query(query('UPDATE admin_ai_provider_registry SET active_connection_id=$1,active_policy_id=$2 WHERE singleton=true', [connectionId, policyId]));
        return { imported: true, connectionId };
      });
    } catch (error) { return rethrow(error); }
  }

  /** Explicit maintenance handover, only after all serving AI processes support the registry. */
  async function adoptImported(config: AiConfig, expectedPolicyVersion: number): Promise<{ enabled: true; connectionId: string; alreadyEnabled: boolean }> {
    integer(expectedPolicyVersion, 0, Number.MAX_SAFE_INTEGER - 1);
    try {
      const suffix='/chat/completions';
      if(!config.endpoint.endsWith(suffix)) throw unavailable();
      const canonicalEndpoint=`${normalizeProviderBase(config.endpoint.slice(0,-suffix.length))}${suffix}`;
      return await driver.withTransaction(async db => {
        await catalogTimeouts(db);
        if(await commerceEnabled(db,true))return conflict();
        const registry = (await db.query(query('SELECT enabled,generation,active_connection_id,active_policy_id FROM admin_ai_provider_registry WHERE singleton=true FOR UPDATE'))).rows[0];
        const current = (await db.query(query('SELECT mode,version,allowed_models,default_model,config_identity FROM admin_ai_model_policy WHERE singleton=true FOR UPDATE'))).rows[0];
        if (!current || !registry || !registry.active_connection_id || !registry.active_policy_id || !['legacy','managed','paused'].includes(String(current.mode))) throw unavailable();
        const connectionId = String(registry.active_connection_id);
        const existing = await privateConnection(db, connectionId);
        const draft = (await db.query(query('SELECT allowed_models,default_model FROM admin_ai_provider_policies WHERE id=$1 AND connection_id=$2 FOR SHARE',
          [String(registry.active_policy_id), connectionId]))).rows[0];
        if (!draft || existing.config.endpoint !== canonicalEndpoint || existing.config.apiKey !== config.apiKey || existing.config.label !== config.label ||
          existing.config.tokenField !== config.tokenField || existing.config.timeoutMs !== config.timeoutMs) throw unavailable();
        if (registry.enabled === 't' || registry.enabled === true) return { enabled: true as const, connectionId, alreadyEnabled: true };
        if (rowInteger(current.version) !== expectedPolicyVersion) return conflict();
        const importedAllowed = parsedModels(draft.allowed_models), activeAllowed = parsedModels(current.allowed_models);
        if (current.mode === 'legacy') {
          if (draft.default_model !== config.model || importedAllowed.length) throw unavailable();
        } else if (draft.default_model !== current.default_model || JSON.stringify(importedAllowed) !== JSON.stringify(activeAllowed)) throw unavailable();
        let snapshotId: string | null = null;
        if (current.mode !== 'legacy') {
          // Registry was locked above; use the connection as the catalog fence
          // shared with usage admission/dispatch and all snapshot writers.
          const connection=await db.query(query('SELECT id FROM admin_ai_provider_connections WHERE id=$1 FOR UPDATE',[connectionId]));
          if(!connection.rows.length)throw unavailable();
          const snapshot = (await db.query(query(`SELECT revision,config_identity,models,fetched_at,expires_at FROM admin_ai_model_snapshot
            WHERE singleton=true AND fetched_at<=clock_timestamp() AND expires_at>clock_timestamp() FOR UPDATE`))).rows[0];
          if (!snapshot || snapshot.config_identity !== current.config_identity || !parsedModels(snapshot.models).includes(String(current.default_model))) throw unavailable();
          snapshotId = String(snapshot.revision);
          const copied=await db.query(query(`INSERT INTO admin_ai_provider_snapshots(id,connection_id,models,fetched_at,expires_at)
            SELECT revision,$2,models,fetched_at,expires_at FROM admin_ai_model_snapshot
            WHERE singleton=true AND revision=$1 AND fetched_at<=clock_timestamp() AND expires_at>clock_timestamp() RETURNING id`,
            [snapshotId,connectionId]));
          if(!copied.rows.length)throw unavailable();
          await db.query(query('UPDATE admin_ai_model_snapshot SET config_identity=$1 WHERE singleton=true', [`registry:${connectionId}`]));
        }
        await db.query(query('UPDATE admin_ai_model_policy SET version=version+1,config_identity=$1 WHERE singleton=true',
          [current.mode === 'legacy' ? null : `registry:${connectionId}`]));
        await db.query(query('UPDATE admin_ai_provider_registry SET enabled=true,generation=generation+1,active_snapshot_id=$1 WHERE singleton=true', [snapshotId]));
        await db.query(query(`INSERT INTO admin_audit_events(id,created_at,actor_id,action,target_id,reason,request_id,before_json,after_json)
          VALUES($1,clock_timestamp(),'maintenance:provider-import','AI_PROVIDER_IMPORTED',$2,'接管现有服务配置',$3,$4::jsonb,$5::jsonb)`,
          [randomUUID(), connectionId, randomUUID(), JSON.stringify({ mode: current.mode, policyVersion: expectedPolicyVersion }),
            JSON.stringify({ mode: current.mode, policyVersion: expectedPolicyVersion + 1, connectionId })]));
        if(snapshotId!==null) {
          const stillFresh=await db.query(query(`SELECT 1 FROM admin_ai_model_snapshot m
            JOIN admin_ai_provider_snapshots s ON s.id=m.revision AND s.connection_id=$2
            WHERE m.singleton=true AND m.revision=$1 AND m.config_identity=$3
              AND m.models=s.models AND m.fetched_at=s.fetched_at AND m.expires_at=s.expires_at
              AND m.fetched_at<=clock_timestamp() AND m.expires_at>clock_timestamp()`,
            [snapshotId,connectionId,`registry:${connectionId}`]));
          if(!stillFresh.rows.length)throw unavailable();
        }
        return { enabled: true as const, connectionId, alreadyEnabled: false };
      });
    } catch (error) { return rethrow(error); }
  }

  async function save(value: unknown, command: CommandContext): Promise<ProviderConnectionView> {
    commandValid(command);
    const body = objectBody(value);
    const permitted = ['providerId', 'expectedRevision', 'name', 'baseUrl', 'apiKey', 'tokenField', 'timeoutMs', 'reason'];
    if (Object.keys(body).some(key => !permitted.includes(key))) return invalid();
    const isEdit = body.providerId !== undefined;
    const providerId = isEdit ? safeText(body.providerId, 1, 80) : randomUUID();
    const expectedRevision = isEdit ? integer(body.expectedRevision, 1, Number.MAX_SAFE_INTEGER - 1) : 0;
    if (!isEdit && body.expectedRevision !== undefined) return invalid();
    const name = safeText(body.name, 1, 120), why = auditReason(body.reason, '保存提供方连接配置');
    let baseUrl: string;
    try { baseUrl = normalizeProviderBase(safeText(body.baseUrl, 1, 2048)); } catch { return invalid(); }
    const timeoutMs = integer(body.timeoutMs, 1, 60000);
    if (body.tokenField !== 'max_tokens' && body.tokenField !== 'max_completion_tokens') return invalid();
    const tokenField = body.tokenField;
    if (body.apiKey !== undefined && typeof body.apiKey !== 'string') return invalid();
    const suppliedKey = (body.apiKey ?? '') as string;
    if (suppliedKey && (Buffer.byteLength(suppliedKey) > 8192 || /[\x00-\x1f\x7f]/.test(suppliedKey))) return invalid();
    if (!isEdit && !suppliedKey) return invalid('新增提供方时请输入 API Key。');
    const visibleFields = body.reason === undefined ? [name, baseUrl] : [name, baseUrl, why];
    if (suppliedKey) protectFields(suppliedKey, ...visibleFields);
    return await runCommand('provider-save', body, command, async db => {
        let key = suppliedKey;
        let before: ProviderConnectionView | null = null;
        if (isEdit) {
          const current = (await db.query(query(`SELECT p.id,p.revision,p.deleted_at,c.id AS connection_id,c.display_name,c.base_url,c.token_field,c.timeout_ms,
            c.encryption_key_id,c.nonce,c.ciphertext,c.tag FROM admin_ai_providers p JOIN admin_ai_provider_connections c
            ON c.provider_id=p.id AND c.revision=p.revision WHERE p.id=$1 FOR UPDATE OF p`, [providerId]))).rows[0];
          if (!current || current.deleted_at || rowInteger(current.revision) !== expectedRevision) return conflict();
          before = await view(db, providerId);
          if (!key) {
            if (current.base_url !== baseUrl) return invalid('API 基地址已变更，请输入用于新地址的 API Key。');
            try { key = crypto.open({ providerId, connectionId: String(current.connection_id), baseUrl }, stored(current)); }
            catch { throw new ConsoleError(409, 'PROVIDER_KEY_UNAVAILABLE', '已保存的 API Key 无法读取，请选择更换 API Key 后重新保存。'); }
          }
          protectFields(key, ...visibleFields);
          await db.query(query('UPDATE admin_ai_providers SET name=$2,revision=revision+1 WHERE id=$1', [providerId, name]));
        } else {
          await db.query(query('INSERT INTO admin_ai_providers(id,name,revision) VALUES($1,$2,1)', [providerId, name]));
        }
        const connectionId = randomUUID();
        const sealed = crypto.seal({ providerId, connectionId, baseUrl }, key);
        await db.query(query(`INSERT INTO admin_ai_provider_connections(id,provider_id,revision,display_name,base_url,token_field,timeout_ms,encryption_key_id,nonce,ciphertext,tag)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`, [connectionId, providerId, expectedRevision + 1, name, baseUrl, tokenField, timeoutMs,
          sealed.keyId, sealed.nonce, sealed.ciphertext, sealed.tag]));
        const result = await view(db, providerId);
        await db.query(query(`INSERT INTO admin_audit_events(id,created_at,actor_id,action,target_id,reason,request_id,before_json,after_json)
          VALUES($1,clock_timestamp(),$2,'AI_PROVIDER_SAVED',$3,$4,$5,$6::jsonb,$7::jsonb)`, [randomUUID(), command.userId, providerId, why,
          command.requestId, before ? JSON.stringify(before) : null, JSON.stringify(result)]));
        return result;
    });
  }

  async function privateConnection(db: PgDriver, connectionId: string): Promise<{ providerId: string; config: AiConfig }> {
    const row = (await db.query(query(`SELECT c.*,p.deleted_at FROM admin_ai_provider_connections c
      JOIN admin_ai_providers p ON p.id=c.provider_id WHERE c.id=$1 AND p.deleted_at IS NULL`, [connectionId]))).rows[0];
    if (!row || (row.token_field !== 'max_tokens' && row.token_field !== 'max_completion_tokens')) throw unavailable();
    const providerId = String(row.provider_id), baseUrl = String(row.base_url);
    if (normalizeProviderBase(baseUrl) !== baseUrl) throw unavailable();
    const apiKey = crypto.open({ providerId, connectionId, baseUrl }, stored(row));
    return { providerId, config: { endpoint: `${baseUrl}/chat/completions`, apiKey, label: String(row.display_name),
      model: 'catalog-probe', tokenField: row.token_field, timeoutMs: rowInteger(row.timeout_ms) } };
  }

  /** Actual AI service only. A candidate has a separate lease and snapshot for every immutable connection. */
  async function testConnection(connectionId: string, catalog: ProviderCatalogProbe, includeModelDetails = false): Promise<ProviderSnapshotView> {
    connectionId = safeText(connectionId, 1, 80);
    const leaseId = randomUUID();
    let acquired = false;
    try {
      // All database waits are bounded. This transaction commits before the
      // network probe, and the database clock starts the freshness window.
      const {generation,config}=await driver.withTransaction(async db=>{
        await catalogTimeouts(db);
        const current = (await db.query(query('SELECT generation FROM admin_ai_provider_registry WHERE singleton=true'))).rows[0];
        if (!current) throw unavailable();
        const {config}=await privateConnection(db,connectionId);
        await db.query(query('INSERT INTO admin_ai_provider_leases(connection_id) VALUES($1) ON CONFLICT DO NOTHING',[connectionId]));
        const locked=await db.query(query('SELECT connection_id FROM admin_ai_provider_leases WHERE connection_id=$1 FOR UPDATE',[connectionId]));
        if(!locked.rows.length)throw unavailable();
        const lease=await db.query(query(`WITH probe AS MATERIALIZED (SELECT clock_timestamp() AS started_at)
          UPDATE admin_ai_provider_leases SET lease_id=$2,lease_until=probe.started_at+interval '10 seconds',last_attempt_at=probe.started_at
          FROM probe WHERE connection_id=$1 AND (lease_until IS NULL OR lease_until<=probe.started_at)
            AND (last_attempt_at IS NULL OR last_attempt_at<=probe.started_at-interval '5 seconds') RETURNING lease_id`,[connectionId,leaseId]));
        if(!lease.rows.length)throw unavailable();
        const live=await db.query(query(`SELECT 1 FROM admin_ai_provider_leases WHERE connection_id=$1 AND lease_id=$2
          AND last_attempt_at<=clock_timestamp() AND lease_until>clock_timestamp()`,[connectionId,leaseId]));
        if(!live.rows.length)throw unavailable();
        return {generation:rowInteger(current.generation),config};
      });
      acquired = true;
      let timer: ReturnType<typeof setTimeout> | undefined;
      let listing: { models: string[]; modelDetails?: ProviderModelDetails[] };
      try {
        const probe = includeModelDetails && catalog.probeWithDetails ? catalog.probeWithDetails(config) : catalog.probe(config).then(models => ({ models }));
        listing = await Promise.race([probe, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(unavailable()), 9500); })]);
      } finally { if (timer) clearTimeout(timer); }
      const raw = listing.models;
      if (!Array.isArray(raw) || raw.length > 2048) throw unavailable();
      const secret = config.apiKey.trim();
      const models = [...new Set(raw.filter(id => validServerModel(id) && !(secret && id.includes(secret))))];
      if (!models.length) throw unavailable();
      const modelIds = new Set(models);
      const modelDetails = sanitizeProviderModelDetails(listing.modelDetails, secret).filter(model => modelIds.has(model.id));
      const snapshotId = randomUUID();
      return await driver.withTransaction(async db => {
        await catalogTimeouts(db);
        // Match activate/adoptImported: registry first, connection later. Taking
        // UPDATE up front avoids a competing refresh deadlocking on an upgrade.
        const registry=await db.query(query('SELECT generation FROM admin_ai_provider_registry WHERE singleton=true FOR UPDATE'));
        if(!registry.rows.length)throw unavailable();
        const owner = await db.query(query('SELECT lease_id FROM admin_ai_provider_leases WHERE connection_id=$1 AND lease_id=$2 AND lease_until>clock_timestamp() FOR UPDATE', [connectionId, leaseId]));
        if (!owner.rows.length) throw unavailable();
        const connection=await db.query(query('SELECT id FROM admin_ai_provider_connections WHERE id=$1 FOR UPDATE',[connectionId]));
        if(!connection.rows.length)throw unavailable();
        await privateConnection(db, connectionId);
        const result = await db.query(query(`INSERT INTO admin_ai_provider_snapshots(id,connection_id,models,fetched_at,expires_at)
          SELECT $1,$2,$3::jsonb,last_attempt_at,last_attempt_at+interval '60 seconds'
          FROM admin_ai_provider_leases WHERE connection_id=$2 AND lease_id=$4
            AND lease_until>clock_timestamp() AND last_attempt_at<=clock_timestamp()
            AND last_attempt_at+interval '60 seconds'>clock_timestamp() RETURNING fetched_at,expires_at`,
          [snapshotId, connectionId, JSON.stringify(models),leaseId]));
        if(!result.rows.length)throw unavailable();
        // A refresh started on an older generation must never overwrite a switched provider.
        const active = await db.query(query(`UPDATE admin_ai_provider_registry SET active_snapshot_id=$1
          WHERE singleton=true AND enabled=true AND active_connection_id=$2 AND generation=$3 RETURNING active_connection_id`, [snapshotId, connectionId, generation]));
        const row = result.rows[0];
        if (!row) throw unavailable();
        if (active.rows.length) await db.query(query(`INSERT INTO admin_ai_model_snapshot(singleton,revision,config_identity,provider_label,models,fetched_at,expires_at)
          SELECT true,id,$2,$3,models,fetched_at,expires_at FROM admin_ai_provider_snapshots WHERE id=$1
          ON CONFLICT(singleton) DO UPDATE SET revision=EXCLUDED.revision,config_identity=EXCLUDED.config_identity,
          provider_label=EXCLUDED.provider_label,models=EXCLUDED.models,fetched_at=EXCLUDED.fetched_at,expires_at=EXCLUDED.expires_at`,
          [snapshotId, `registry:${connectionId}`, config.label]));
        // Any insert, active-copy write or prior lock can wait past the lease.
        // Recheck in a new statement after them all, or roll back every write.
        const valid=await db.query(query(`SELECT 1 FROM admin_ai_provider_leases l
          JOIN admin_ai_provider_snapshots s ON s.id=$3 AND s.connection_id=l.connection_id
          WHERE l.connection_id=$1 AND l.lease_id=$2 AND l.lease_until>clock_timestamp()
            AND s.fetched_at=l.last_attempt_at AND s.fetched_at<=clock_timestamp()
            AND s.expires_at=l.last_attempt_at+interval '60 seconds' AND s.expires_at>clock_timestamp()
            AND (NOT $4::boolean OR EXISTS(SELECT 1 FROM admin_ai_model_snapshot m
              WHERE m.singleton=true AND m.revision=s.id AND m.config_identity=$5
                AND m.models=s.models AND m.fetched_at=s.fetched_at AND m.expires_at=s.expires_at))`,
          [connectionId,leaseId,snapshotId,active.rows.length>0,`registry:${connectionId}`]));
        if(!valid.rows.length)throw unavailable();
        return { connectionId, snapshotId, models, fetchedAt: new Date(String(row.fetched_at)).toISOString(), expiresAt: new Date(String(row.expires_at)).toISOString(),
          ...(modelDetails.length ? { modelDetails } : {}) };
      });
    } catch (error) { return rethrow(error); }
    finally {
      if (acquired) await driver.withTransaction(async db=>{
        await catalogTimeouts(db);
        await db.query(query('UPDATE admin_ai_provider_leases SET lease_id=NULL,lease_until=NULL WHERE connection_id=$1 AND lease_id=$2',[connectionId,leaseId]));
      }).catch(() => undefined);
    }
  }

  async function savePolicy(value: unknown, command: CommandContext): Promise<ProviderPolicyView> {
    const body = objectBody(value);
    const fields = ['connectionId', 'snapshotId', 'expectedRevision', 'allowedModels', 'defaultModel', 'modelSettings', 'reason'];
    if (Object.keys(body).some(key => !fields.includes(key))) return invalid();
    const connectionId = safeText(body.connectionId, 1, 80), snapshotId = safeText(body.snapshotId, 1, 80);
    const expected = integer(body.expectedRevision, 0, Number.MAX_SAFE_INTEGER - 1), why = auditReason(body.reason, '保存提供方模型草稿');
    if (!Array.isArray(body.allowedModels) || !body.allowedModels.length || body.allowedModels.length > 2048 ||
      body.allowedModels.some(id => !validServerModel(id)) || new Set(body.allowedModels).size !== body.allowedModels.length ||
      !validServerModel(body.defaultModel) || !body.allowedModels.includes(body.defaultModel)) return invalid();
    const allowed = body.allowedModels as string[], defaultModel = body.defaultModel;
    const settings = modelSettings(body.modelSettings, allowed);
    return await runCommand('provider-policy', body, command, async db => {
      const locked = await db.query(query(`SELECT c.id FROM admin_ai_provider_connections c JOIN admin_ai_providers p ON p.id=c.provider_id
        WHERE c.id=$1 AND p.deleted_at IS NULL FOR UPDATE OF c`, [connectionId]));
      if (!locked.rows.length) return conflict();
      const { config } = await privateConnection(db, connectionId);
      protectFields(config.apiKey, ...allowed);
      if (body.reason !== undefined) protectFields(config.apiKey, why);
      const snap = (await db.query(query(`SELECT models FROM admin_ai_provider_snapshots
        WHERE id=$1 AND connection_id=$2 AND expires_at>clock_timestamp() FOR SHARE`, [snapshotId, connectionId]))).rows[0];
      if (!snap || !allowed.every(id => parsedModels(snap.models).includes(id))) return conflict();
      const previous = (await db.query(query('SELECT COALESCE(max(revision),0) AS revision FROM admin_ai_provider_policies WHERE connection_id=$1', [connectionId]))).rows[0];
      if (!previous || rowInteger(previous.revision) !== expected) return conflict();
      const result: ProviderPolicyView = { policyId: randomUUID(), connectionId, revision: expected + 1,
        allowedModels: allowed, defaultModel, modelSettings: settings };
      await db.query(query(`INSERT INTO admin_ai_provider_policies(id,connection_id,revision,allowed_models,default_model,model_settings)
        VALUES($1,$2,$3,$4::jsonb,$5,$6::jsonb)`, [result.policyId, connectionId, result.revision,
        JSON.stringify(allowed), defaultModel, JSON.stringify(settings)]));
      await db.query(query(`INSERT INTO admin_audit_events(id,created_at,actor_id,action,target_id,reason,request_id,after_json)
        VALUES($1,clock_timestamp(),$2,'AI_PROVIDER_POLICY_SAVED',$3,$4,$5,$6::jsonb)`,
        [randomUUID(), command.userId, connectionId, why, command.requestId, JSON.stringify(result)]));
      return result;
    });
  }

  async function activate(value: unknown, command: CommandContext): Promise<{ connectionId: string; policyId: string; generation: number; mode: 'managed'|'paused'; policyVersion: number }> {
    const body = objectBody(value);
    const fields = ['connectionId', 'policyId', 'snapshotId', 'expectedGeneration', 'expectedPolicyVersion', 'reason'];
    if (Object.keys(body).some(key => !fields.includes(key))) return invalid();
    const connectionId = safeText(body.connectionId, 1, 80), policyId = safeText(body.policyId, 1, 80), snapshotId = safeText(body.snapshotId, 1, 80);
    const generation = integer(body.expectedGeneration, 0, Number.MAX_SAFE_INTEGER - 1);
    const policyVersion = integer(body.expectedPolicyVersion, 0, Number.MAX_SAFE_INTEGER - 1);
    const why = auditReason(body.reason, generation === 0 ? '发布提供方模型' : '切换提供方模型');
    return await runCommand('provider-activate', body, command, async db => {
      if (!options.verifyCandidate) throw unavailable();
      let verified: { connectionId: string; snapshotId: string };
      try { verified = await options.verifyCandidate(connectionId, snapshotId); } catch { throw unavailable(); }
      if (verified.connectionId !== connectionId || verified.snapshotId !== snapshotId) throw unavailable();
      // Match import and snapshot writers: registry before legacy policy.
      const registry = (await db.query(query('SELECT enabled,generation,active_connection_id,active_policy_id,active_snapshot_id FROM admin_ai_provider_registry WHERE singleton=true FOR UPDATE'))).rows[0];
      const current = (await db.query(query('SELECT mode,version,allowed_models,default_model,config_identity FROM admin_ai_model_policy WHERE singleton=true FOR UPDATE'))).rows[0];
      if (!current || !registry || !['legacy', 'managed', 'paused'].includes(String(current.mode))) throw unavailable();
      // An imported configuration still requires operator handover. A fresh
      // installation can publish its first verified provider after explicit opt-in.
      if (registry.enabled !== true && registry.enabled !== 't' && !canActivateFirst({ ...registry, ...current })) throw unavailable();
      if (rowInteger(current.version) !== policyVersion || rowInteger(registry.generation) !== generation) return conflict();
      const { config } = await privateConnection(db, connectionId);
      if (body.reason !== undefined) protectFields(config.apiKey, why);
      // Serialize against savePolicy, which locks the connection before creating
      // a new policy revision. A preview must refer to the latest draft.
      const locked = await db.query(query('SELECT id FROM admin_ai_provider_connections WHERE id=$1 FOR UPDATE', [connectionId]));
      if (!locked.rows.length) return conflict();
      const policy = (await db.query(query(`SELECT allowed_models,default_model,model_settings FROM admin_ai_provider_policies
        WHERE id=$1 AND connection_id=$2 AND revision=(SELECT max(revision) FROM admin_ai_provider_policies WHERE connection_id=$2) FOR SHARE`, [policyId, connectionId]))).rows[0];
      const snapshot = (await db.query(query(`SELECT models,fetched_at,expires_at FROM admin_ai_provider_snapshots
        WHERE id=$1 AND connection_id=$2 AND expires_at>clock_timestamp() FOR SHARE`, [snapshotId, connectionId]))).rows[0];
      if (!policy || !snapshot) return conflict();
      const allowed = parsedModels(policy.allowed_models), models = parsedModels(snapshot.models), def = String(policy.default_model ?? '');
      if (!allowed.length || !allowed.includes(def) || !allowed.every(id => validServerModel(id) && models.includes(id))) return conflict();
      const policySettings = typeof policy.model_settings === 'string' ? JSON.parse(policy.model_settings) as unknown : policy.model_settings;
      modelSettings(policySettings, allowed);
      const mode = current.mode === 'paused' ? 'paused' : 'managed';
      const identity = `registry:${connectionId}`;
      await db.query(query(`UPDATE admin_ai_model_policy SET mode=$1,version=version+1,allowed_models=$2::jsonb,default_model=$3,config_identity=$4 WHERE singleton=true`,
        [mode, JSON.stringify(allowed), def, identity]));
      await db.query(query(`INSERT INTO admin_ai_model_snapshot(singleton,revision,config_identity,provider_label,models,fetched_at,expires_at)
        VALUES(true,$1,$2,$3,$4::jsonb,$5::timestamptz,$6::timestamptz)
        ON CONFLICT(singleton) DO UPDATE SET revision=EXCLUDED.revision,config_identity=EXCLUDED.config_identity,
        provider_label=EXCLUDED.provider_label,models=EXCLUDED.models,fetched_at=EXCLUDED.fetched_at,expires_at=EXCLUDED.expires_at`,
        [snapshotId, identity, config.label, JSON.stringify(models), String(snapshot.fetched_at), String(snapshot.expires_at)]));
      await db.query(query(`UPDATE admin_ai_provider_registry SET enabled=true,generation=generation+1,active_connection_id=$1,active_policy_id=$2,active_snapshot_id=$3 WHERE singleton=true`,
        [connectionId, policyId, snapshotId]));
      const result = { connectionId, policyId, generation: generation + 1, mode, policyVersion: policyVersion + 1 } as const;
      await db.query(query(`INSERT INTO admin_audit_events(id,created_at,actor_id,action,target_id,reason,request_id,before_json,after_json)
        VALUES($1,clock_timestamp(),$2,'AI_PROVIDER_ACTIVATED',$3,$4,$5,$6::jsonb,$7::jsonb)`,
        [randomUUID(), command.userId, connectionId, why, command.requestId, JSON.stringify({ connectionId: registry.active_connection_id, mode: current.mode,
          policyVersion, generation }), JSON.stringify({ ...result, allowedModels: allowed, defaultModel: def })]));
      return result;
    });
  }

  /** The actual AI service must be reachable and able to decrypt the exact candidate. */
  async function verifySnapshot(connectionId: string, snapshotId: string): Promise<{ connectionId: string; snapshotId: string }> {
    try {
      connectionId = safeText(connectionId, 1, 80); snapshotId = safeText(snapshotId, 1, 80);
      await privateConnection(driver, connectionId);
      const row = (await driver.query(query('SELECT id FROM admin_ai_provider_snapshots WHERE id=$1 AND connection_id=$2 AND expires_at>clock_timestamp()', [snapshotId, connectionId]))).rows[0];
      if (!row) throw unavailable();
      return { connectionId, snapshotId };
    } catch (error) { return rethrow(error); }
  }

  async function getSnapshot(connectionId: string, snapshotId: string): Promise<ProviderSnapshotView> {
    try {
      connectionId = safeText(connectionId, 1, 80); snapshotId = safeText(snapshotId, 1, 80);
      const row = (await driver.query(query('SELECT models,fetched_at,expires_at FROM admin_ai_provider_snapshots WHERE id=$1 AND connection_id=$2 AND expires_at>clock_timestamp()', [snapshotId, connectionId]))).rows[0];
      if (!row) throw unavailable();
      return { connectionId, snapshotId, models: parsedModels(row.models), fetchedAt: new Date(String(row.fetched_at)).toISOString(), expiresAt: new Date(String(row.expires_at)).toISOString() };
    } catch (error) { return rethrow(error); }
  }

  const activeProbes = new Set<string>();
  async function testModel(connectionId: string, snapshotId: string, model: string, probe: ProviderChatProbe) {
    connectionId = safeText(connectionId, 1, 80);
    if (!validServerModel(model)) return invalid();
    if (activeProbes.has(connectionId) || activeProbes.size >= 4) throw unavailable();
    activeProbes.add(connectionId);
    try {
      const { models, expiresAt } = await getSnapshot(connectionId, snapshotId);
      if (!models.includes(model)) return invalid('请选择上游目录中的模型。');
      const { config } = await privateConnection(driver, connectionId);
      if (Date.parse(expiresAt) <= Date.now()) throw unavailable();
      return await probe({ ...config, model, registered: true });
    } finally { activeProbes.delete(connectionId); }
  }

  const refreshes = new Map<string, Promise<void>>();
  async function refreshActive(connectionId: string, priorSnapshot: string | null): Promise<void> {
    const existing = refreshes.get(connectionId);
    if (existing) return await existing;
    const work = (async () => {
      if (!options.catalog) throw unavailable();
      try { await testConnection(connectionId, options.catalog); return; }
      catch {
        // A different instance may own the lease. Wait only for its committed,
        // fresh snapshot; never extend or accept the previous stale snapshot.
        const deadline = Date.now() + 9_500;
        while (Date.now() < deadline) {
          const row = (await driver.query(query(`SELECT r.active_connection_id,r.active_snapshot_id,
            (s.expires_at>clock_timestamp()) AS fresh,(l.lease_until>clock_timestamp()) AS held
            FROM admin_ai_provider_registry r LEFT JOIN admin_ai_provider_snapshots s ON s.id=r.active_snapshot_id
            LEFT JOIN admin_ai_provider_leases l ON l.connection_id=$1 WHERE r.singleton=true`, [connectionId]))).rows[0];
          if (!row || row.active_connection_id !== connectionId) return;
          if (row.active_snapshot_id && row.active_snapshot_id !== priorSnapshot && (row.fresh === 't' || row.fresh === true)) return;
          if (row.held !== 't' && row.held !== true) throw unavailable();
          await new Promise<void>(resolve => setTimeout(resolve, 120));
        }
        throw unavailable();
      }
    })();
    refreshes.set(connectionId, work);
    try { await work; } finally { if (refreshes.get(connectionId) === work) refreshes.delete(connectionId); }
  }

  /** Read registry, policy, connection and snapshot in one PostgreSQL statement for every accepted request. */
  async function resolve(request: { model?: string }, resolveSettings: { backgroundRefresh?: boolean } = {}): Promise<{ mode: 'legacy'|'managed'; config: AiConfig; models: string[] } | undefined> {
    const fail = () => new ApiError(503, 'AI_MODEL_CATALOG_UNAVAILABLE', '平台模型策略或目录暂不可用，请稍后重试');
    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        const row = (await driver.query(query(`SELECT r.enabled,r.generation,r.active_connection_id,r.active_policy_id,r.active_snapshot_id,
          m.mode,m.allowed_models AS active_allowed,m.default_model AS active_default,m.config_identity,
          c.provider_id,owner.deleted_at AS provider_deleted_at,c.display_name,c.base_url,c.token_field,c.timeout_ms,c.encryption_key_id,c.nonce,c.ciphertext,c.tag,
          p.connection_id AS policy_connection_id,p.allowed_models AS draft_allowed,p.default_model AS draft_default,p.model_settings,
          s.connection_id AS snapshot_connection_id,s.models,s.fetched_at,s.expires_at,clock_timestamp() AS db_now
          FROM admin_ai_provider_registry r CROSS JOIN admin_ai_model_policy m
          LEFT JOIN admin_ai_provider_connections c ON c.id=r.active_connection_id
          LEFT JOIN admin_ai_providers owner ON owner.id=c.provider_id
          LEFT JOIN admin_ai_provider_policies p ON p.id=r.active_policy_id
          LEFT JOIN admin_ai_provider_snapshots s ON s.id=r.active_snapshot_id
          WHERE r.singleton=true AND m.singleton=true`))).rows[0];
        if (!row) throw fail();
        if (row.enabled !== 't' && row.enabled !== true) return undefined;
        if (!row.active_connection_id || row.policy_connection_id !== row.active_connection_id || !row.provider_id || row.provider_deleted_at ||
          (row.token_field !== 'max_tokens' && row.token_field !== 'max_completion_tokens') || !['legacy', 'managed', 'paused'].includes(String(row.mode))) throw fail();
        if (row.mode === 'paused') throw new ApiError(503, 'AI_UNAVAILABLE', '平台模型当前已暂停');
        const connectionId = String(row.active_connection_id), baseUrl = String(row.base_url);
        if (normalizeProviderBase(baseUrl) !== baseUrl) throw fail();
        const apiKey = crypto.open({ providerId: String(row.provider_id), connectionId, baseUrl }, stored(row));
        const draftAllowed = parsedModels(row.draft_allowed);
        const rawSettings = typeof row.model_settings === 'string' ? JSON.parse(row.model_settings) as unknown : row.model_settings;
        const settings = modelSettings(rawSettings, draftAllowed);
        const config: AiConfig = { endpoint: `${baseUrl}/chat/completions`, apiKey, model: String(row.draft_default ?? ''),
          label: String(row.display_name), tokenField: row.token_field, timeoutMs: rowInteger(row.timeout_ms), registered: true };
        if (!validServerModel(config.model)) throw fail();
        if (row.mode === 'legacy') return { mode: 'legacy', config, models: [] };
        if (row.config_identity !== `registry:${connectionId}`) throw fail();
        const expires = Date.parse(String(row.expires_at)), now = Date.parse(String(row.db_now)), fetched = Date.parse(String(row.fetched_at));
        if (row.snapshot_connection_id !== connectionId || !Number.isFinite(expires) || !Number.isFinite(now) || expires <= now) {
          if (attempt !== 0) throw fail();
          await refreshActive(connectionId, row.active_snapshot_id ? String(row.active_snapshot_id) : null);
          continue;
        }
        if (resolveSettings.backgroundRefresh !== false && Number.isFinite(fetched) && now - fetched >= 45_000) void refreshActive(connectionId, String(row.active_snapshot_id)).catch(() => undefined);
        const available = parsedModels(row.models), allowed = parsedModels(row.active_allowed);
        const visible = allowed.filter(id => available.includes(id));
        const model = request.model ?? (row.active_default === null ? '' : String(row.active_default));
        if (!visible.includes(model)) {
          if (request.model) throw new ApiError(400, 'AI_MODEL_NOT_ALLOWED', '所选模型当前不可用，请刷新模型列表');
          throw fail();
        }
        return { mode: 'managed', config: { ...config, model,
          modelSettings: settings[model] ?? { maxTokens: 2048, trialMaxTokens: 1024 } }, models: visible };
      }
      throw fail();
    } catch (error) { if (error instanceof ApiError) throw error; throw fail(); }
  }

  return { list, binding, versions, remove, importLegacy, adoptImported, save, testConnection, testModel, savePolicy, activate, verifySnapshot, getSnapshot, resolve };
}
export type ProviderRegistry = ReturnType<typeof createProviderRegistry>;
