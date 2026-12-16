import { useSyncExternalStore } from 'react';
import type { PilotTechnique } from './protocol';
import { PILOT_ENGINE_PIN } from './protocol';

export interface TechniqueProviderSettings { provider: 'native' | 'horosa-skill'; serviceOrigin: string }
export const TECHNIQUE_PROVIDER_KEY = 'horosa.techniques.provider.v1';
export const TECHNIQUE_PROVIDER_EVENT = 'xuanyu:technique-provider-changed';
const DEFAULTS: TechniqueProviderSettings = { provider: 'native', serviceOrigin: '' };
function validate(value: unknown): TechniqueProviderSettings {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('技法计算来源设置无效');
  const rec = value as Record<string, unknown>;
  const provider = rec.provider;
  if ((provider !== 'native' && provider !== 'horosa-skill') || typeof rec.serviceOrigin !== 'string') throw Error('技法计算来源设置无效');
  const origin = rec.serviceOrigin.trim().replace(/\/$/, '');
  if (origin) {
    const url = new URL(origin);
    const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
    if (url.origin !== origin || url.username || url.password || url.pathname !== '/' || url.search || url.hash ||
        (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback))) throw Error('服务地址须为HTTPS或本机HTTP源地址');
  }
  return { provider, serviceOrigin: origin };
}
export function readTechniqueProvider(): TechniqueProviderSettings {
  if (typeof window === 'undefined') return { ...DEFAULTS };
  const raw = window.localStorage.getItem(TECHNIQUE_PROVIDER_KEY);
  return raw ? validate(JSON.parse(raw)) : { ...DEFAULTS };
}
export function writeTechniqueProvider(value: TechniqueProviderSettings): TechniqueProviderSettings {
  const validated = validate(value);
  if (typeof window === 'undefined') throw Error('当前环境不能保存计算来源');
  window.localStorage.setItem(TECHNIQUE_PROVIDER_KEY, JSON.stringify(validated));
  window.dispatchEvent(new Event(TECHNIQUE_PROVIDER_EVENT));
  return validated;
}
export function techniqueProviderFingerprint(): string {
  const settings = readTechniqueProvider();
  return JSON.stringify({ ...settings, ...(settings.provider === 'horosa-skill' ? { enginePin: PILOT_ENGINE_PIN } : {}) });
}
export function usesSkill(_technique: PilotTechnique): boolean { return readTechniqueProvider().provider === 'horosa-skill'; }
function subscribe(listener: () => void): () => void {
  window.addEventListener(TECHNIQUE_PROVIDER_EVENT, listener);
  window.addEventListener('storage', listener);
  return () => { window.removeEventListener(TECHNIQUE_PROVIDER_EVENT, listener); window.removeEventListener('storage', listener); };
}
export function useTechniqueProviderFingerprint(): string {
  return useSyncExternalStore(subscribe, techniqueProviderFingerprint, () => JSON.stringify(DEFAULTS));
}
