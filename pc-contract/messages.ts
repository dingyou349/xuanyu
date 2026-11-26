import type { JsonObject, PcChart } from './types';
import { validatePcChart } from './validate';
export type PcHostInit = { mode: 'new' } | { mode: 'restore'; chart: PcChart } | { mode: 'legacy-input'; record: JsonObject };
export type PcFailure = 'unreachable'|'invalid-data'|'upstream'|'timeout'|'cancelled'|'unexpected';
export const PC_NAVIGATION_TARGETS = ['direction','auxchart','relativechart','jieqichart','aianalysis'] as const;
export const PC_DIRECTION_TARGETS = ['primarydirect','firdaria','zodialrelease','profection','solarreturn','prenatalsyzygy'] as const;
export type PcNavigationTarget = typeof PC_NAVIGATION_TARGETS[number];
export type PcDirectionTarget = typeof PC_DIRECTION_TARGETS[number];
export type PcView = { canGoBack: boolean; overlay: string|null; activeRegion: 'input'|'chart'|'details'; successfulEpoch: number|null };
export interface PcHostHandle { snapshotForSave(epoch: number): Promise<PcChart>; back(): void; dispose(): void }
const fail = (): never => { throw new Error('PC 消息无效'); };
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || ![Object.prototype,null].includes(Object.getPrototypeOf(value)) || Object.getOwnPropertySymbols(value).length) fail();
  const descriptors = Object.getOwnPropertyDescriptors(value);
  for (const descriptor of Object.values(descriptors)) if (!('value' in descriptor) || !descriptor.enumerable) fail();
  return Object.fromEntries(Object.entries(descriptors).map(([key, descriptor]) => [key, descriptor.value]));
}
function exact(value: unknown, keys: string[], optional: string[] = []): Record<string, unknown> {
  const result = object(value), actual = Object.keys(result);
  if (keys.some(key => !actual.includes(key)) || actual.some(key => !keys.includes(key) && !optional.includes(key))) fail();
  return result;
}
function legacyRecord(value: unknown): void {
  object(value); let nodes = 0; const active = new Set<object>();
  const visit = (v: unknown, depth: number) => {
    if (++nodes > 100000 || depth > 32) fail();
    if (v === null || typeof v === 'string' || typeof v === 'boolean' || typeof v === 'number' && Number.isFinite(v)) return;
    if (!v || typeof v !== 'object') return fail();
    if (active.has(v)) fail(); active.add(v);
    if (Array.isArray(v)) {
      if (Object.getPrototypeOf(v) !== Array.prototype || Object.getOwnPropertySymbols(v).length) fail();
      const ds = Object.getOwnPropertyDescriptors(v); if (Object.keys(ds).length !== v.length + 1 || v.length > 100000) fail();
      for (let i = 0; i < v.length; i++) { const d = ds[String(i)]; if (!d || !('value' in d) || !d.enumerable) fail(); visit(d.value, depth + 1); }
    } else Object.values(object(v)).forEach(item => visit(item, depth + 1));
    active.delete(v);
  };
  visit(value, 0); if (new TextEncoder().encode(JSON.stringify(value)).length > 512 * 1024) fail();
}
export function validatePcHostInit(value: unknown): asserts value is PcHostInit {
  const input = object(value);
  if (input.mode === 'new') exact(value, ['mode']);
  else if (input.mode === 'restore') { exact(value, ['mode','chart']); validatePcChart(input.chart); }
  else if (input.mode === 'legacy-input') { exact(value, ['mode','record']); legacyRecord(input.record); }
  else fail();
}
