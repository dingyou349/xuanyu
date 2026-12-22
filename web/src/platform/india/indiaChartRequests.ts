import { publicApi } from '../../api';
import { sanitizeCalculateBody } from '../calculateContractParams';
import {
  getPersistentChart,
  getPersistentChartSync,
  setPersistentChart,
} from '../chartPersistentCache';
import { canonicalSourceValue } from '../../ai/sourceIdentity';
import { chartZoneCurrentCivil } from '../astro/astroOriginalRadixParams';
import { readIndiaTableSettings } from './indiaTableSettings';
import type { Chart } from '../../types';

type Data = Record<string, unknown>;

function asRecord(value: unknown): Data {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Data) : {};
}

// v3.16.1: Chara Dasha 天蝎/水瓶双主默认档改按 BPHS 46（一在本座一在外取在外者），旧客户端缓存作废。
export const INDIA_CHART_CACHE_REV = 'v3161-chara-dual-bphs46';

/** Both idle prewarm and first click use the same saved stage and native defaults. */
export function indiaWorkspaceDefaults(input: Data, now = new Date()): Data {
  const p: Data = { ...asRecord(input.options), ...input };
  const current = chartZoneCurrentCivil(now, String(p.zone || '+08:00'));
  return {
    ...input,
    chartnum: p.chartnum ?? 1,
    dashaSystem: p.dashaSystem ?? p.indiaDashaSystem ?? 'vimshottari',
    transitDate: p.transitDate ?? p.indiaTransitDate ?? current.date.replace(/-/g, '/'),
    tajakaYear: p.tajakaYear ?? p.indiaTajakaYear ?? Number(current.date.slice(0, 4)),
    ...(p.tripataki != null ? { tripataki: p.tripataki } : readIndiaTableSettings().indiaStageMode === 'tripataki' ? { tripataki: 1 } : {}),
  };
}

export function indiaChartRequestKey(params: Data): string {
  const body = sanitizeCalculateBody({ kind: 'india', params: indiaWorkspaceDefaults(params) }) as Data;
  const dayBucket = new Date().toISOString().slice(0, 10);
  return canonicalSourceValue([INDIA_CHART_CACHE_REV, body.params, dayBucket]);
}

export function createIndiaChartRequestCache() {
  const values = new Map<string, Chart>();
  const inflight = new Map<string, { promise: Promise<Chart>; controller: AbortController; claimed: boolean }>();
  return {
    peekSync(params: Data, name: string): Chart | null {
      const request = indiaWorkspaceDefaults(params);
      const key = indiaChartRequestKey(request);
      const hit = values.get(key) ?? getPersistentChartSync<Chart>('india', key);
      if (!hit) return null;
      values.set(key, hit);
      return { ...hit, name };
    },
    load(params: Data, name: string, options: { prewarm?: boolean; signal?: AbortSignal; force?: boolean } = {}): Promise<Chart> {
      if (options.signal?.aborted) return Promise.reject(Error('计算已取消'));
      const request = indiaWorkspaceDefaults(params);
      const key = indiaChartRequestKey(request);
      const active = inflight.get(key);
      if (active && (!options.force || !active.claimed)) {
        if (!options.prewarm) active.claimed = true;
        return active.promise.then((chart) => ({ ...chart, name }));
      }
      if (!options.force) {
        const hit = values.get(key) ?? getPersistentChartSync<Chart>('india', key);
        if (hit) {
          values.set(key, hit);
          return Promise.resolve({ ...hit, name });
        }
      } else {
        values.delete(key);
        active?.controller.abort();
      }
      const controller = new AbortController();
      const task = { promise: Promise.resolve(null as unknown as Chart), controller, claimed: !options.prewarm };
      const abort = () => { if (!task.claimed) controller.abort(); };
      options.signal?.addEventListener('abort', abort, { once: true });
      const priority = options.prewarm ? ('idle' as const) : ('high' as const);
      task.promise = Promise.resolve().then(() => {
        if (controller.signal.aborted) throw Error('计算已取消');
        if (!options.force && typeof indexedDB !== 'undefined') {
          return getPersistentChart<Chart>('india', key).then((l2) => {
            if (l2) return l2;
            if (controller.signal.aborted) throw Error('计算已取消');
            return publicApi<Chart>('/charts/calculate', 'POST', { kind: 'india', name, params: request }, controller.signal, { priority });
          });
        }
        return publicApi<Chart>('/charts/calculate', 'POST', { kind: 'india', name, params: request }, controller.signal, { priority });
      }).then((chart) => {
        if (controller.signal.aborted || (!task.claimed && options.signal?.aborted)) throw Error('计算已取消');
        const result = asRecord(chart?.result);
        if (!result.chart || !result.jyotish) throw Error('印占结果未返回真实盘面');
        if (inflight.get(key) === task) {
          values.delete(key);
          values.set(key, chart);
          while (values.size > 24) values.delete(values.keys().next().value!);
          setPersistentChart('india', key, chart);
        }
        return chart;
      }).finally(() => {
        options.signal?.removeEventListener('abort', abort);
        if (inflight.get(key) === task) inflight.delete(key);
      });
      inflight.set(key, task);
      return task.promise.then((chart) => ({ ...chart, name }));
    },
    clear() {
      values.clear();
      for (const task of inflight.values()) task.controller.abort();
      inflight.clear();
    },
  };
}

export type IndiaChartRequestCache = ReturnType<typeof createIndiaChartRequestCache>;
