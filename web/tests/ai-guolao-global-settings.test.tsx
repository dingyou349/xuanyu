import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTechniqueComputationCache, prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import { pairComputationSignature } from '../src/ai/pairContext';
import { useProgressionDateRevision } from '../src/ai/useProgressionDateRevision';
import { CLASSICAL_GLOBALS_STORAGE_KEY, setClassicalChartGlobal } from '../src/renderers/astroClassical/classicalChartGlobals.js';
import { GLOBAL_SETUP_STORAGE_KEY, writeGlobalSettings } from '../src/shell/globalSettings';
import calculatedChart from './fixtures/ai-guolao-full-chart-synthetic.json';

const source = { id: 'guolao-global-settings', kind: 'astrology', params: {
  date: '1990-07-15', time: '12:00:00', zone: '+08:00', latitude: 39.9,
  longitude: 116.4, gender: 1, doubingSu28: 2, guolaoLifeMode: 'asc',
} };

function globals(sunrise: string, hour: string, dayBoundary: 'after23' | 'after24', lateZiHourMode: 'today' | 'nextDay') {
  setClassicalChartGlobal('sunriseMode', sunrise);
  setClassicalChartGlobal('planetaryHourMethod', hour);
  writeGlobalSettings({ dayBoundary, lateZiHourMode });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-10T04:00:10Z'));
  globals('center', 'sunrise', 'after23', 'nextDay');
});
afterEach(() => {
  globals('center', 'sunrise', 'after23', 'nextDay');
  localStorage.removeItem(CLASSICAL_GLOBALS_STORAGE_KEY);
  localStorage.removeItem(GLOBAL_SETUP_STORAGE_KEY);
  vi.useRealTimers();
});

describe('果老自动挂载继承页面全局口径', () => {
  it.each(['qizheng', 'guolao'])('%s 跟随日出、行星时和日界设置变化重新计算', async key => {
    const cache = createTechniqueComputationCache();
    const calculate = vi.fn(async () => ({ result: structuredClone(calculatedChart) }));
    globals('apparent', 'unequal', 'after24', 'today');
    const first = await prepareSingleTechniqueResults(source, [key], { calculate, cache });
    expect(first.self[key]?.status, first.self[key]?.content).toBe('ready');
    expect(calculate).toHaveBeenNthCalledWith(1, 'guolao-full', expect.objectContaining({
      sunriseMode: 'apparent', planetaryHourMethod: 'unequal', after23NewDay: 0, lateZiHourUseNextDay: 0,
    }), undefined);
    expect(first.self[key]?.content).toContain('日出口径：日面上缘');
    expect(first.self[key]?.content).toContain('行星时制式：昼夜不等时');
    globals('center', 'equal24', 'after23', 'nextDay');
    expect(pairComputationSignature(source, null, [key])).not.toBe(first.signature);
    const second = await prepareSingleTechniqueResults(source, [key], { calculate, cache });
    expect(second.self[key]?.status, second.self[key]?.content).toBe('ready');
    expect(calculate).toHaveBeenCalledTimes(4);
    expect(calculate).toHaveBeenNthCalledWith(3, 'guolao-full', expect.objectContaining({
      sunriseMode: 'center', planetaryHourMethod: 'equal24', after23NewDay: 1, lateZiHourUseNextDay: 1,
    }), undefined);
    expect(second.self[key]?.content).toContain('行星时制式：廿四时等分');
    expect(second.self[key]?.content).not.toContain('日出口径：日面上缘');
  });

  it('档案中的明确设置优先于全局值', async () => {
    globals('apparent', 'unequal', 'after24', 'today');
    const explicit = { ...source, settings: { qizhengkin: { sunriseMode: 'center', planetaryHourMethod: 'equal24',
      after23NewDay: 1, lateZiHourUseNextDay: 1 } } };
    const calculate = vi.fn(async () => ({ result: structuredClone(calculatedChart) }));
    const result = await prepareSingleTechniqueResults(explicit, ['guolao'], { calculate });
    expect(result.self.guolao?.status, result.self.guolao?.content).toBe('ready');
    expect(calculate).toHaveBeenNthCalledWith(1, 'guolao-full', expect.objectContaining({
      sunriseMode: 'center', planetaryHourMethod: 'equal24', after23NewDay: 1, lateZiHourUseNextDay: 1,
    }), undefined);
  });

  it('设置在计算中改变时，旧口径结果不能写进新口径的缓存', async () => {
    globals('apparent', 'unequal', 'after24', 'today');
    const cache = createTechniqueComputationCache();
    let release!: (value: { result: typeof calculatedChart }) => void;
    let notifyStarted!: () => void;
    const started = new Promise<void>(resolve => { notifyStarted = resolve; });
    const deferred = new Promise<{ result: typeof calculatedChart }>(resolve => { release = resolve; });
    const calculate = vi.fn()
      .mockImplementationOnce(() => { notifyStarted(); return deferred; })
      .mockImplementation(async () => ({ result: structuredClone(calculatedChart) }));
    const old = prepareSingleTechniqueResults(source, ['guolao'], { calculate, cache });
    await started;
    globals('center', 'equal24', 'after23', 'nextDay');
    release({ result: structuredClone(calculatedChart) });
    await old;
    expect(cache.get(source, 'guolao')).toBeUndefined();
    const fresh = await prepareSingleTechniqueResults(source, ['guolao'], { calculate, cache });
    expect(fresh.self.guolao?.status, fresh.self.guolao?.content).toBe('ready');
    expect(calculate).toHaveBeenCalledTimes(4);
    expect(calculate).toHaveBeenNthCalledWith(3, 'guolao-full', expect.objectContaining({
      sunriseMode: 'center', planetaryHourMethod: 'equal24', after23NewDay: 1, lateZiHourUseNextDay: 1,
    }), undefined);
  });

  it('全局设置变化及跨窗口写入会刷新已选果老', () => {
    const guolao = renderHook(() => useProgressionDateRevision(source, null, ['guolao']));
    const unrelated = renderHook(() => useProgressionDateRevision(source, null, ['tarot']));
    let revision = guolao.result.current;
    act(() => setClassicalChartGlobal('sunriseMode', 'apparent'));
    expect(guolao.result.current).toBeGreaterThan(revision);
    expect(unrelated.result.current).toBe(0);
    revision = guolao.result.current;
    act(() => writeGlobalSettings({ dayBoundary: 'after24' }));
    expect(guolao.result.current).toBeGreaterThan(revision);
    revision = guolao.result.current;
    act(() => window.dispatchEvent(new StorageEvent('storage', { key: GLOBAL_SETUP_STORAGE_KEY })));
    expect(guolao.result.current).toBeGreaterThan(revision);
    revision = guolao.result.current;
    const beforeExternalWrite = pairComputationSignature(source, null, ['guolao']);
    act(() => {
      localStorage.setItem(CLASSICAL_GLOBALS_STORAGE_KEY, JSON.stringify({ sunriseMode: 'center' }));
      window.dispatchEvent(new StorageEvent('storage', { key: CLASSICAL_GLOBALS_STORAGE_KEY }));
      vi.advanceTimersByTime(1100);
    });
    expect(guolao.result.current).toBeGreaterThan(revision);
    expect(pairComputationSignature(source, null, ['guolao'])).not.toBe(beforeExternalWrite);
    expect(unrelated.result.current).toBe(0);
    guolao.unmount();
    unrelated.unmount();
  });
});
