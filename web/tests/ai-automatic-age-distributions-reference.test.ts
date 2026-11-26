import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTechniqueComputationCache, prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import { pairComputationSignature } from '../src/ai/pairContext';
import * as native from '../src/direction/astroPredictiveNativeRpc';
import { DIRECTED_FIGURES_SETTINGS_EVENT } from '../src/direction/directedFigureSettings';
import { loadAgePointSettings, saveAgePointSettings } from '../src/direction/agePointOptions';
import { loadDistSettings, saveDistSettings } from '../src/direction/distributionsOptions';
import { agepointV313, distributionsV313 } from './fixtures/v313-fixtures';

// These reference fixtures isolate formatter and routing behavior and omit
// complete natal metadata; source validation is exercised with real charts separately.
vi.mock('../src/ai/natalMountValidation', async importOriginal => ({
  ...await importOriginal<typeof import('../src/ai/natalMountValidation')>(), validateNatalMount: vi.fn(),
}));

const oldTimezone = process.env.TZ;
beforeEach(() => { process.env.TZ = 'Asia/Shanghai'; localStorage.clear(); vi.useFakeTimers(); });
afterEach(() => {
  vi.useRealTimers(); vi.restoreAllMocks();
  if (oldTimezone === undefined) delete process.env.TZ; else process.env.TZ = oldTimezone;
});

describe('命盘自动挂载的年龄点与界推运', () => {
  it.each(agepointV313.cases)('年龄点 $profile：本命点位、设置及全文与参考端一致', async item => {
    vi.setSystemTime(new Date(item.frozenNow));
    const source = { id: item.profile, params: item.chart.params, settings: { agepoint: item.opts }, result: {} };
    const calculate = vi.fn(async (kind: string) => ({ kind, params: item.chart.params,
      result: { chart: item.chart.chart, params: item.chart.params } }));
    const invoke = vi.spyOn(native, 'invokeAstroPredictiveNative').mockResolvedValue(item.agepoint);
    const result = await prepareSingleTechniqueResults(source, ['agepoint'], { calculate });
    expect(result.self.agepoint?.status).toBe('ready');
    expect(result.self.agepoint?.content).toBe(item.expected);
    expect(invoke).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({ method: 'agepoint',
      params: expect.objectContaining({ ...item.opts, natalAsc: item.chart.params.natalAsc, natalObjects: item.chart.chart.objects }) }));
  });

  it.each(distributionsV313.cases)('界推运 $profile：发放点、设置及全文与参考端一致', async item => {
    vi.setSystemTime(new Date(item.frozenNow));
    const source = { id: item.profile, params: item.chart.params, settings: { distributions: item.opts }, result: {} };
    const calculate = vi.fn(async (kind: string) => ({ kind, params: item.chart.params,
      result: { chart: item.chart.chart, params: item.chart.params, lots: item.chart.lots } }));
    const invoke = vi.spyOn(native, 'invokeAstroPredictiveNative').mockResolvedValue(item.result);
    const result = await prepareSingleTechniqueResults(source, ['distributions'], { calculate });
    expect(result.self.distributions?.status).toBe('ready');
    expect(result.self.distributions?.content).toBe(item.expected);
    expect(invoke).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({ method: 'term_distributions',
      params: expect.objectContaining({ ...item.opts, asc: expect.any(Number), objects: expect.any(Array) }) }));
  });

  it('页面默认设置变化后，缓存和当前结果签名都随之失效', async () => {
    const item = agepointV313.cases[0]!;
    vi.setSystemTime(new Date(item.frozenNow));
    const source = { id: item.profile, params: item.chart.params, result: {} };
    const calculate = vi.fn(async (kind: string) => ({ kind, params: item.chart.params,
      result: { chart: item.chart.chart, params: item.chart.params } }));
    const invoke = vi.spyOn(native, 'invokeAstroPredictiveNative').mockResolvedValue(item.agepoint);
    const cache = createTechniqueComputationCache();
    const first = await prepareSingleTechniqueResults(source, ['agepoint'], { calculate, cache });
    localStorage.setItem('horosa.direction.settings.v1', JSON.stringify({ v: 1, values: { apMethod: 'equal5' } }));
    expect(pairComputationSignature(source, null, ['agepoint'])).not.toBe(first.signature);
    const second = await prepareSingleTechniqueResults(source, ['agepoint'], { calculate, cache });
    expect(second.self.agepoint?.status).toBe('ready');
    expect(invoke).toHaveBeenCalledTimes(2);
    expect(invoke.mock.calls[1]?.[1].params.apMethod).toBe('equal5');
  });

  it.each(['agepoint', 'distributions'] as const)('%s 页面保存后通知 AI 使用新设置', key => {
    const source = { id: 'synthetic', params: { date: '1990-05-18', time: '10:00:00' }, result: {} };
    localStorage.setItem('horosa.direction.settings.v1', JSON.stringify({ v: 1, values: { unrelated: 'kept' } }));
    const before = pairComputationSignature(source, null, [key]);
    const changed = vi.fn();
    window.addEventListener(DIRECTED_FIGURES_SETTINGS_EVENT, changed);
    try {
      if (key === 'agepoint') saveAgePointSettings({ ...loadAgePointSettings(), apMethod: 'equal5' });
      else saveDistSettings({ ...loadDistSettings(), distMethod: 'qisma' });
      expect(changed).toHaveBeenCalledTimes(1);
      expect(pairComputationSignature(source, null, [key])).not.toBe(before);
      expect(JSON.parse(localStorage.getItem('horosa.direction.settings.v1')!).values.unrelated).toBe('kept');
    } finally {
      window.removeEventListener(DIRECTED_FIGURES_SETTINGS_EVENT, changed);
    }
  });
});
