import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as bridge from '../src/platform/tauriBridge';
import { appendAstroChartDetails } from '../src/ai/astroChartDetailsMount';
import { createTechniqueComputationCache, prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import { pairComputationSignature } from '../src/ai/pairContext';
import { useProgressionDateRevision } from '../src/ai/useProgressionDateRevision';
import {
  CHART_DETAIL_SETTINGS_KEY, detailSettings, notifyChartDetailSettingsChanged,
} from '../src/renderers/deck/astroChartDetailSettings';
import natal from '../../pc-contract/fixtures/complete-natal.json';
import reference from '../../rust/horosa-western/test-data/chart-details-v314.json';
import perfectionReference from '../../rust/horosa-western/test-data/perfections-v314.json';

// Transport failures and invalidation are the subject of these tests. The
// independently recorded response bodies supply real, fully validated shapes.
const source = {
  id: 'details-completeness-synthetic',
  params: { date: '2000-01-01', time: '12:34:56', zone: '+08:00', latitude: 26 + 4 / 60, longitude: 119 + 19 / 60 },
};
const details = reference.cases[0]!.expected;
const perfections = perfectionReference.cases[0]!.expected;
const calculate = () => vi.fn(async (_kind: string, params: any) => ({ params, result: natal.result.primary.response.Result }));
function responses(failed: Set<string>) {
  return vi.spyOn(bridge, 'invokeUniversalBackendRpc').mockImplementation(async (endpoint, body: any) => {
    const key = endpoint === 'astroextra/analysis' ? 'classical' : body.params.detailTable === 'perfections' ? 'perfections' : 'details';
    if (failed.has(key)) throw Error('synthetic unavailable');
    return { ResultCode: 0, Result: key === 'classical' ? { almutem: { winner: 'Mars', totals: { Mars: 3 } } }
      : key === 'perfections' ? { perfections } : details };
  });
}

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('3.14 natal detail completeness and settings', () => {
  it('requests and includes all details for the numeric latitude/longitude fields used by saved charts', async () => {
    const rpc = responses(new Set());
    const result = (await prepareSingleTechniqueResults(source, ['astrochart'], { calculate: calculate() })).self.astrochart;
    expect(result?.partial).not.toBe(true);
    expect(result?.content).toContain('[盘面细节]');
    expect(result?.content).toContain('成相表:');
    expect(rpc).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({
      method: 'chartdetails', params: expect.objectContaining({ lat: source.params.latitude, lon: source.params.longitude }),
    }));
  });

  it('retains verified details when perfections fail, marks the mount partial, and retries before caching', async () => {
    const failed = new Set(['perfections']);
    responses(failed);
    const cache = createTechniqueComputationCache(), compute = calculate();
    const first = (await prepareSingleTechniqueResults(source, ['astrochart', 'aspects'], { cache, calculate: compute })).self;
    for (const key of ['astrochart', 'aspects']) {
      expect(first[key]?.partial, key).toBe(true);
      expect(first[key]?.content).toContain('[古典格局]');
      expect(first[key]?.content).toContain('[盘面细节]');
      expect(first[key]?.content).toContain('成相表暂不可用');
      expect(cache.get(source, key)).toBeUndefined();
    }
    failed.clear();
    const next = (await prepareSingleTechniqueResults(source, ['astrochart', 'aspects'], { cache, calculate: compute })).self;
    expect(next.astrochart?.partial).not.toBe(true);
    expect(next.astrochart?.content).toContain('成相表:');
    expect(compute).toHaveBeenCalledTimes(2);
    await prepareSingleTechniqueResults(source, ['astrochart', 'aspects'], { cache, calculate: compute });
    expect(compute).toHaveBeenCalledTimes(2);
  });

  it('keeps the natal and classical body with an explicit unavailable-details note instead of caching a complete result', async () => {
    responses(new Set(['details']));
    const cache = createTechniqueComputationCache();
    const result = (await prepareSingleTechniqueResults(source, ['astrochart'], { cache, calculate: calculate() })).self.astrochart;
    expect(result?.partial).toBe(true);
    expect(result?.content).toContain('[古典格局]');
    expect(result?.content).toContain('[盘面细节未提供]');
    expect(cache.get(source, 'astrochart')).toBeUndefined();
  });

  it('still includes successful details when the independent classical analysis fails', async () => {
    responses(new Set(['classical']));
    const result = (await prepareSingleTechniqueResults(source, ['astrochart'], { calculate: calculate() })).self.astrochart;
    expect(result?.partial).toBe(true);
    expect(result?.content).toContain('[古典格局未提供]');
    expect(result?.content).toContain('[盘面细节]');
    expect(result?.content).toContain('成相表:');
  });

  it('reuses the AI result when only the displayed detail table changes, but invalidates it for calculation choices', () => {
    const cache = createTechniqueComputationCache();
    cache.set(source, 'astrochart', 'verified');
    const before = pairComputationSignature(source, null, ['astrochart']);
    detailSettings.save({ detailTable: 'stats' });
    expect(cache.get(source, 'astrochart')).toBe('verified');
    expect(pairComputationSignature(source, null, ['astrochart'])).toBe(before);
    detailSettings.save({ detailFaces: 'element' });
    expect(cache.get(source, 'astrochart')).toBeUndefined();
    expect(pairComputationSignature(source, null, ['astrochart'])).not.toBe(before);
  });

  it('wakes selected natal AI layers for same-window and cross-window changes, and removes subscriptions on unmount', () => {
    const mounted = renderHook(() => useProgressionDateRevision(source, null, ['astrochart']));
    act(() => { detailSettings.save({ detailFaces: 'element' }); notifyChartDetailSettingsChanged(); });
    expect(mounted.result.current).toBe(1);
    act(() => { detailSettings.save({ detailLunar: 'tithi' }); window.dispatchEvent(new StorageEvent('storage', { key: CHART_DETAIL_SETTINGS_KEY })); });
    expect(mounted.result.current).toBe(2);
    mounted.unmount();
    act(() => notifyChartDetailSettingsChanged());
    expect(mounted.result.current).toBe(2);
    const unrelated = renderHook(() => useProgressionDateRevision(source, null, ['bazi']));
    act(() => notifyChartDetailSettingsChanged());
    expect(unrelated.result.current).toBe(0);
    unrelated.unmount();
  });

  it('rejects a late response after calculation choices change instead of publishing the old algorithm body', async () => {
    let finish!: (value: any) => void;
    const pending = new Promise(resolve => { finish = resolve; });
    vi.spyOn(bridge, 'invokeUniversalBackendRpc').mockReturnValue(pending);
    const result = appendAstroChartDetails('verified natal', { ...source.params, lat: source.params.latitude, lon: source.params.longitude });
    detailSettings.save({ detailFaces: 'element' });
    finish({ ResultCode: 0, Result: details });
    await expect(result).rejects.toThrow(/设置.*变化/);
  });
});
