import { normalizeProviderFormBase } from '../../../shared/ai/provider-setup';
import type { AiMode, CustomApiConfig, CustomApiProfile, CustomApiProfiles, CustomModelSelection } from '../aiModelService';
import { createAiWorkspaceId } from './aiWorkspaceStore';

/**
 * 自定义大模型配置双层离线持久化与便携备份模块（严格本机离线，禁止任何云端上传）
 * --------------------------------------------------------------------------
 * 1. 主层：localStorage（同步读写，兼容所有既有同步接口与跨标签 storage 事件）
 * 2. 持久镜像层：IndexedDB（异步本机防丢失备份，当 localStorage 被意外清空或损坏时可自动恢复 / 手动恢复）
 * 3. 便携备份层：支持「脱敏导出（不含密钥）」与「完整导出（含密钥）」及安全合并导入（纯本地文件，不经网络）
 */

const DURABLE_DB_NAME = 'xuanyu-ai-providers-durable-v1';
const DURABLE_STORE_NAME = 'kv';
const DURABLE_RECORD_KEY = 'providers-v2';

export const CUSTOM_PROVIDERS_BACKUP_SCHEMA = 'xuanyu.ai.providers.backup.v1';
export const CUSTOM_PROVIDERS_CHANGED_EVENT = 'xuanyu:ai-providers-changed';

export interface DurableProviderSnapshot {
  version: 2;
  updatedAt: number;
  mode: AiMode;
  state: CustomApiProfiles;
}

export interface CustomProvidersBackupFile {
  schema: typeof CUSTOM_PROVIDERS_BACKUP_SCHEMA;
  exportedAt: string;
  includeSecrets: boolean;
  selection: CustomModelSelection | null;
  profiles: CustomApiProfile[];
}

export function isDurableProviderStoreAvailable(): boolean {
  try {
    return typeof indexedDB !== 'undefined' && indexedDB !== null;
  } catch {
    return false;
  }
}

export function emitCustomProvidersChanged(): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(CUSTOM_PROVIDERS_CHANGED_EVENT));
  } catch {
    // Ignore dispatch errors in restricted environments.
  }
}

function openDurableDb(): Promise<IDBDatabase | null> {
  if (!isDurableProviderStoreAvailable()) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DURABLE_DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(DURABLE_STORE_NAME)) {
          db.createObjectStore(DURABLE_STORE_NAME);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function mirrorCustomProvidersToDurableStore(
  state: CustomApiProfiles,
  mode: AiMode,
): Promise<boolean> {
  const db = await openDurableDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(DURABLE_STORE_NAME, 'readwrite');
      const store = tx.objectStore(DURABLE_STORE_NAME);
      const snapshot: DurableProviderSnapshot = {
        version: 2,
        updatedAt: Date.now(),
        mode,
        state: {
          version: 2,
          selection: state.selection ? { ...state.selection } : null,
          profiles: state.profiles.map((profile) => ({
            id: profile.id,
            name: profile.name,
            models: [...profile.models],
            config: { ...profile.config },
          })),
        },
      };
      store.put(snapshot, DURABLE_RECORD_KEY);
      tx.oncomplete = () => { db.close(); resolve(true); };
      tx.onerror = () => { db.close(); resolve(false); };
      tx.onabort = () => { db.close(); resolve(false); };
    } catch {
      try { db.close(); } catch { /* ignore */ }
      resolve(false);
    }
  });
}

export async function readDurableCustomProviders(): Promise<DurableProviderSnapshot | null> {
  const db = await openDurableDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(DURABLE_STORE_NAME, 'readonly');
      const store = tx.objectStore(DURABLE_STORE_NAME);
      const request = store.get(DURABLE_RECORD_KEY);
      request.onsuccess = () => {
        const value = request.result as DurableProviderSnapshot | undefined;
        db.close();
        if (
          value &&
          value.version === 2 &&
          value.state &&
          value.state.version === 2 &&
          Array.isArray(value.state.profiles)
        ) {
          resolve(value);
        } else {
          resolve(null);
        }
      };
      request.onerror = () => { db.close(); resolve(null); };
      tx.onabort = () => { db.close(); resolve(null); };
    } catch {
      try { db.close(); } catch { /* ignore */ }
      resolve(null);
    }
  });
}

export function countStoredCustomProviderSecrets(profiles: CustomApiProfile[]): number {
  let count = 0;
  for (const profile of profiles) {
    if (profile.config.apiKey.trim() || (profile.config.extraHeadersJson ?? '').trim()) {
      count += 1;
    }
  }
  return count;
}

export function stripCustomProviderSecrets(
  profiles: CustomApiProfile[],
): { profiles: CustomApiProfile[]; clearedCount: number } {
  let clearedCount = 0;
  const cleaned = profiles.map((profile) => {
    const hadSecret = Boolean(profile.config.apiKey.trim() || (profile.config.extraHeadersJson ?? '').trim());
    if (hadSecret) clearedCount += 1;
    const nextConfig: CustomApiConfig = { ...profile.config, apiKey: '' };
    delete nextConfig.extraHeadersJson;
    return {
      ...profile,
      models: [...profile.models],
      config: nextConfig,
    };
  });
  return { profiles: cleaned, clearedCount };
}

export function exportCustomProvidersBackup(
  state: CustomApiProfiles,
  options: { includeSecrets: boolean },
): string {
  const profiles: CustomApiProfile[] = state.profiles.map((profile) => ({
    id: profile.id,
    name: profile.name,
    models: [...profile.models],
    config: options.includeSecrets
      ? { ...profile.config }
      : {
          ...profile.config,
          apiKey: '',
          extraHeadersJson: '',
        },
  }));
  const payload: CustomProvidersBackupFile = {
    schema: CUSTOM_PROVIDERS_BACKUP_SCHEMA,
    exportedAt: new Date().toISOString(),
    includeSecrets: options.includeSecrets,
    selection: state.selection ? { ...state.selection } : null,
    profiles,
  };
  return JSON.stringify(payload, null, 2);
}

const VALID_PRESETS = new Set<CustomApiConfig['providerPreset']>([
  'deepseek',
  'siliconflow',
  'openai',
  'openai-responses',
  'anthropic',
  'gemini',
  'qwen',
  'moonshot',
  'ollama',
  'custom',
]);

const VALID_AUTH_STYLES = new Set(['x-api-key', 'bearer', 'both'] as const);

export function parseCustomProvidersBackup(rawText: string): {
  profiles: CustomApiProfile[];
  selection: CustomModelSelection | null;
  includeSecrets: boolean;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText.trim());
  } catch {
    throw new Error('备份内容不是有效的 JSON 格式');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('备份文件格式无效');
  }
  const data = parsed as Record<string, unknown>;
  const rawProfiles = Array.isArray(data.profiles) ? data.profiles : null;
  if (!rawProfiles || rawProfiles.length === 0 || rawProfiles.length > 50) {
    throw new Error('备份中未包含有效的供应商配置列表');
  }

  const seenIds = new Set<string>();
  const profiles: CustomApiProfile[] = rawProfiles.map((item, index) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`第 ${index + 1} 项供应商数据格式无效`);
    }
    const row = item as Record<string, unknown>;
    const name = typeof row.name === 'string' ? row.name.trim().slice(0, 80) : '';
    if (!name) throw new Error(`第 ${index + 1} 项缺少供应商名称`);
    const rawCfg = row.config;
    if (!rawCfg || typeof rawCfg !== 'object' || Array.isArray(rawCfg)) {
      throw new Error(`「${name}」缺少模型服务连接配置`);
    }
    const cfg = rawCfg as Record<string, unknown>;
    const presetRaw = typeof cfg.providerPreset === 'string' ? cfg.providerPreset : 'custom';
    const providerPreset = VALID_PRESETS.has(presetRaw as CustomApiConfig['providerPreset'])
      ? (presetRaw as CustomApiConfig['providerPreset'])
      : 'custom';
    const endpointRaw = typeof cfg.endpoint === 'string' ? cfg.endpoint.trim() : '';
    const endpoint = normalizeProviderFormBase(endpointRaw);
    if (!endpoint) throw new Error(`「${name}」服务地址无效`);

    const rawModels = Array.isArray(row.models) ? row.models : [];
    const models = [...new Set(
      rawModels
        .filter((m): m is string => typeof m === 'string')
        .map((m) => m.trim())
        .filter(
          (m) =>
            m.length > 0 &&
            m.length <= 160 &&
            !/[\u0000-\u001f\u007f\t\r\n\v\f\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]|:\/\//.test(m),
        ),
    )];
    const cfgModel = typeof cfg.model === 'string' ? cfg.model.trim() : '';
    if (cfgModel && !models.includes(cfgModel)) models.unshift(cfgModel);
    const defaultModel = cfgModel && models.includes(cfgModel) ? cfgModel : models[0] ?? '';

    const temperature = typeof cfg.temperature === 'number' && Number.isFinite(cfg.temperature) && cfg.temperature >= 0 && cfg.temperature <= 2
      ? cfg.temperature : 0.7;
    const maxTokens = typeof cfg.maxTokens === 'number' && Number.isInteger(cfg.maxTokens) && cfg.maxTokens >= 0 && cfg.maxTokens <= 10_000_000
      ? cfg.maxTokens : 0;

    const baseId = typeof row.id === 'string' && row.id.trim() ? row.id.trim() : createAiWorkspaceId('api-profile');
    const id = seenIds.has(baseId) ? createAiWorkspaceId('api-profile') : baseId;
    seenIds.add(id);

    const authStyleRaw = typeof cfg.authStyle === 'string' ? cfg.authStyle.trim() : '';
    const authStyle = VALID_AUTH_STYLES.has(authStyleRaw as 'x-api-key' | 'bearer' | 'both')
      ? (authStyleRaw as 'x-api-key' | 'bearer' | 'both')
      : undefined;

    const config: CustomApiConfig = {
      providerPreset,
      endpoint,
      apiKey: typeof cfg.apiKey === 'string' ? cfg.apiKey : '',
      model: defaultModel,
      temperature,
      maxTokens,
      ...(authStyle ? { authStyle } : {}),
      ...(typeof cfg.extraHeadersJson === 'string' && cfg.extraHeadersJson ? { extraHeadersJson: cfg.extraHeadersJson } : {}),
      ...(typeof cfg.extraBodyJson === 'string' && cfg.extraBodyJson ? { extraBodyJson: cfg.extraBodyJson } : {}),
      ...(typeof cfg.requestTimeoutMs === 'number' && Number.isInteger(cfg.requestTimeoutMs) && cfg.requestTimeoutMs >= 1000 && cfg.requestTimeoutMs <= 3600000
        ? { requestTimeoutMs: cfg.requestTimeoutMs } : {}),
      ...(typeof cfg.streamStallMs === 'number' && Number.isInteger(cfg.streamStallMs) && cfg.streamStallMs >= 1000 && cfg.streamStallMs <= 3600000
        ? { streamStallMs: cfg.streamStallMs } : {}),
      ...(typeof cfg.streamMaxMs === 'number' && Number.isInteger(cfg.streamMaxMs) && cfg.streamMaxMs >= 1000 && cfg.streamMaxMs <= 3600000
        ? { streamMaxMs: cfg.streamMaxMs } : {}),
    };
    return { id, name, models, config };
  });

  const rawSelection = data.selection as CustomModelSelection | null | undefined;
  const matchedSelection = rawSelection &&
    typeof rawSelection.providerId === 'string' &&
    typeof rawSelection.modelId === 'string' &&
    profiles.some((p) => p.id === rawSelection.providerId && p.models.includes(rawSelection.modelId))
    ? { providerId: rawSelection.providerId, modelId: rawSelection.modelId }
    : null;

  return {
    profiles,
    selection: matchedSelection,
    includeSecrets: Boolean(data.includeSecrets),
  };
}

export function mergeImportedCustomProviders(
  existing: CustomApiProfile[],
  imported: CustomApiProfile[],
): { profiles: CustomApiProfile[]; added: number; updated: number } {
  const result = existing.map((item) => ({
    ...item,
    models: [...item.models],
    config: { ...item.config },
  }));
  let added = 0;
  let updated = 0;

  for (const incoming of imported) {
    const incomingBase = normalizeProviderFormBase(incoming.config.endpoint);
    const matchIndex = result.findIndex(
      (item) =>
        item.id === incoming.id ||
        (item.name === incoming.name &&
          normalizeProviderFormBase(item.config.endpoint) === incomingBase &&
          item.config.providerPreset === incoming.config.providerPreset),
    );
    if (matchIndex >= 0) {
      const target = result[matchIndex]!;
      const mergedModels = [...new Set([...target.models, ...incoming.models])];
      result[matchIndex] = {
        ...target,
        name: incoming.name,
        models: mergedModels,
        config: {
          ...target.config,
          ...incoming.config,
          // 脱敏备份不覆盖本机已有密钥
          apiKey: incoming.config.apiKey || target.config.apiKey,
          extraHeadersJson: incoming.config.extraHeadersJson || target.config.extraHeadersJson,
          model: target.config.model || incoming.config.model || mergedModels[0] || '',
        },
      };
      updated++;
    } else if (result.length < 50) {
      const uniqueId = result.some((item) => item.id === incoming.id)
        ? createAiWorkspaceId('api-profile')
        : incoming.id;
      result.push({
        ...incoming,
        id: uniqueId,
      });
      added++;
    }
  }

  return { profiles: result, added, updated };
}
