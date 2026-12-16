import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTechniqueComputationCache, prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import { pairComputationSignature } from '../src/ai/pairContext';
import { useProgressionDateRevision } from '../src/ai/useProgressionDateRevision';
import { CLASSICAL_GLOBALS_STORAGE_KEY, setClassicalChartGlobal } from '../src/renderers/astroClassical/classicalChartGlobals.js';
import { QIZHENG_DISPLAY_KEY, writeQizhengDisplay } from '../src/renderers/qizheng/qizhengDisplayStore';
import { GLOBAL_SETUP_STORAGE_KEY, writeGlobalSettings } from '../src/shell/globalSettings';
import calculatedChart from './fixtures/ai-guolao-full-chart-synthetic.json';

const makeSource = (id: string) => ({
  id, kind: 'astrology',
  params: {
    date: '1990-07-15', time: '12:00:00', zone: '+08:00', latitude: 39.9,
    longitude: 116.4, gender: 1, doubingSu28: 2, guolaoLifeMode: 'asc',
  },
});

const resetTimerEnv = () => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-10T04:00:10Z'));
};

describe('果老自动挂载时钟', () => {
  const source = makeSource('clock-synthetic');
  beforeEach(resetTimerEnv);
  afterEach(() => { vi.useRealTimers(); localStorage.clear(); });

  it.each(['qizheng', 'guolao'])('分钟变化后 %s 重新计算，不能复用旧的限法时刻', async key => {
    const cache = createTechniqueComputationCache();
    const calculate = vi.fn(async () => ({ result: structuredClone(calculatedChart) }));
    const first = await prepareSingleTechniqueResults(source, [key], { calculate, cache });
    expect(first.self[key]?.status, first.self[key]?.content).toBe('ready');
    expect(first.self[key]?.sourceNote).toContain('基准时刻：2026-11-10 12:00:10');
    expect(calculate).toHaveBeenNthCalledWith(2, 'guolao-full',
      expect.objectContaining({ date: '2026-11-10', time: '12:00:10', zone: '+08:00' }), undefined);
    const sameMinute = await prepareSingleTechniqueResults(source, [key], { calculate, cache });
    expect(sameMinute.self[key]?.content).toBe(first.self[key]?.content);
    expect(sameMinute.self[key]?.sourceNote).toBe(first.self[key]?.sourceNote);
    expect(calculate).toHaveBeenCalledTimes(2);
    vi.setSystemTime(new Date('2026-11-10T04:01:10Z'));
    expect(pairComputationSignature(source, null, [key])).not.toBe(first.signature);
    const next = await prepareSingleTechniqueResults(source, [key], { calculate, cache });
    expect(next.self[key]?.status, next.self[key]?.content).toBe('ready');
    expect(next.self[key]?.sourceNote).toContain('基准时刻：2026-11-10 12:01:10');
    expect(calculate).toHaveBeenCalledTimes(4);
    expect(calculate).toHaveBeenNthCalledWith(4, 'guolao-full',
      expect.objectContaining({ date: '2026-11-10', time: '12:01:10', zone: '+08:00' }), undefined);
  });

  it('界面在分钟到来和后台恢复时刷新，其他技法不随此时钟失效', () => {
    const { result, unmount } = renderHook(() => useProgressionDateRevision(source, null, ['qizheng']));
    const unrelated = pairComputationSignature(source, null, ['natal']);
    act(() => vi.advanceTimersByTime(50_100));
    expect(result.current).toBeGreaterThan(0);
    expect(pairComputationSignature(source, null, ['natal'])).toBe(unrelated);
    const revision = result.current;
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    expect(result.current).toBeGreaterThan(revision);
    unmount();
  });
});

describe('果老自动挂载继承七政显示偏好', () => {
  const source = makeSource('display-synthetic');
  const aspectSection = (text: string) => text.split('[相位]\n')[1]?.split('\n\n[')[0] || '';
  function chart() {
    const result = structuredClone(calculatedChart);
    for (const [id, position] of [['Sun', 0], ['Moon', 89]] as const) {
      const object = result.chart.objects.find(item => item.id === id)!;
      object.lon = position;
      object.ra = position;
    }
    return result;
  }

  beforeEach(() => {
    localStorage.removeItem(QIZHENG_DISPLAY_KEY);
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-10T04:00:10Z'));
  });
  afterEach(() => { vi.useRealTimers(); localStorage.removeItem(QIZHENG_DISPLAY_KEY); });

  it('沿用相位、容许度和隐藏星，设置变化后同一分钟不能复用旧正文', async () => {
    const cache = createTechniqueComputationCache();
    const calculate = vi.fn(async () => ({ result: chart() }));
    writeQizhengDisplay({ aspects: ['刑'], aspectOrbs: { 刑: 2 }, hiddenPlanets: [] });
    const first = await prepareSingleTechniqueResults(source, ['qizheng'], { calculate, cache });
    expect(first.self.qizheng?.status).toBe('ready');
    expect(aspectSection(first.self.qizheng!.content)).toContain('| 日 | 刑 90° | 月 |');
    expect(aspectSection(first.self.qizheng!.content)).not.toMatch(/\| (?:會|衝|合|半合) /);

    writeQizhengDisplay({ aspects: ['刑'], aspectOrbs: { 刑: 0 }, hiddenPlanets: [] });
    expect(pairComputationSignature(source, null, ['qizheng'])).not.toBe(first.signature);
    const second = await prepareSingleTechniqueResults(source, ['qizheng'], { calculate, cache });
    expect(aspectSection(second.self.qizheng!.content)).not.toContain('| 日 | 刑 90° | 月 |');
    expect(calculate).toHaveBeenCalledTimes(4);

    writeQizhengDisplay({ aspects: ['刑'], aspectOrbs: { 刑: 2 }, hiddenPlanets: ['月'] });
    const hidden = await prepareSingleTechniqueResults(source, ['qizheng'], { calculate, cache });
    expect(aspectSection(hidden.self.qizheng!.content)).not.toMatch(/\| 月 \|/);

    writeQizhengDisplay({ aspects: [], aspectOrbs: {}, hiddenPlanets: [] });
    const none = await prepareSingleTechniqueResults(source, ['qizheng'], { calculate, cache });
    expect(aspectSection(none.self.qizheng!.content)).toBe('无');

    const explicit = { ...source, settings: { qizhengkin: { aspects: ['刑'], aspectOrbs: { 刑: 2 } } } };
    const fromRecord = await prepareSingleTechniqueResults(explicit, ['qizheng'], { calculate, cache });
    expect(aspectSection(fromRecord.self.qizheng!.content)).toContain('| 日 | 刑 90° | 月 |');
  });

  it('七政设置变化通知仅刷新选中果老的预览，跨窗口存储变化亦可触发', () => {
    const guolao = renderHook(() => useProgressionDateRevision(source, null, ['guolao']));
    const unrelated = renderHook(() => useProgressionDateRevision(source, null, ['natal']));
    const before = guolao.result.current;
    act(() => writeQizhengDisplay({ aspects: ['刑'], aspectOrbs: {}, hiddenPlanets: ['月'] }));
    expect(guolao.result.current).toBeGreaterThan(before);
    expect(unrelated.result.current).toBe(0);
    const after = guolao.result.current;
    act(() => window.dispatchEvent(new StorageEvent('storage', { key: QIZHENG_DISPLAY_KEY })));
    expect(guolao.result.current).toBeGreaterThan(after);
    expect(unrelated.result.current).toBe(0);
    guolao.unmount();
    unrelated.unmount();
  });
});

describe('果老自动挂载继承页面全局口径', () => {
  const source = makeSource('guolao-global-settings');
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
    const explicit = {
      ...source,
      settings: { qizhengkin: { sunriseMode: 'center', planetaryHourMethod: 'equal24', after23NewDay: 1, lateZiHourUseNextDay: 1 } },
    };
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
