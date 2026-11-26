import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// This formatter fixture is deliberately incomplete; real-chart tests cover the natal identity gate.
vi.mock('../src/ai/natalMountValidation', async importOriginal => ({
  ...await importOriginal<typeof import('../src/ai/natalMountValidation')>(), validateNatalMount: vi.fn(),
}));
import { createTechniqueComputationCache, prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import { pairComputationSignature } from '../src/ai/pairContext';
import * as native from '../src/direction/astroPredictiveNativeRpc';
import { setClassicalChartGlobal } from '../src/renderers/astroClassical/classicalChartGlobals.js';
import { act, renderHook } from '@testing-library/react';
import { useProgressionDateRevision } from '../src/ai/useProgressionDateRevision';
import fixtures from './fixtures/ai-minor-fixtures.json';
import oracle from './fixtures/ai-minor-oracle.json';

const fixture: any = fixtures.cases.planetaryarc;
const originalTimezone = process.env.TZ;
beforeEach(() => {
  process.env.TZ = 'Asia/Shanghai';
  vi.useFakeTimers();
  vi.setSystemTime(new Date(fixtures.frozenNow));
  localStorage.clear();
  setClassicalChartGlobal('transitOrb', 1);
});
afterEach(() => {
  setClassicalChartGlobal('transitOrb', 1);
  vi.useRealTimers();
  vi.restoreAllMocks();
  if (originalTimezone === undefined) delete process.env.TZ;
  else process.env.TZ = originalTimezone;
});

function example(settings: Record<string, unknown> = {}) {
  const source = { id: 'synthetic-planetaryarc', params: fixture.chartObj.params,
    settings: { planetaryarc: settings }, result: {} };
  const calculate = vi.fn(async (kind: string) => {
    if (kind !== 'astrology') throw Error('应使用本命星盘');
    return { kind, params: source.params, result: { chart: fixture.chartObj.chart } };
  });
  const invoke = vi.spyOn(native, 'invokeAstroPredictiveNative').mockResolvedValue(fixture.result);
  return { source, calculate, invoke };
}

describe('命盘自动挂载行星弧', () => {
  it('本命与各项设置传入计算，全文与参考端金标一致', async () => {
    const { source, calculate, invoke } = example({ targetDatetime: fixture.opts.datetime,
      arcSource: fixture.opts.arcSource, asporb: fixture.opts.asporb, nodeRetrograde: fixture.opts.nodeRetrograde });
    const result = await prepareSingleTechniqueResults(source, ['planetaryarc'], { calculate });
    expect(result.self.planetaryarc?.status).toBe('ready');
    expect(result.self.planetaryarc?.content).toBe(oracle.expected.planetaryarc);
    expect(calculate).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({
      method: 'planetary_arc', params: expect.objectContaining({ datetime: fixture.opts.datetime,
        targetDate: '2026-10-19', targetTime: '12:00:00', dirZone: '+08:00',
        arcSource: 'Moon', asporb: 1, nodeRetrograde: false }),
    }));
  });

  it('按本命时区的明天此刻计算，跨分钟后不复用旧结果', async () => {
    const { source, calculate, invoke } = example();
    source.params = { ...source.params, zone: '-08:00' };
    vi.setSystemTime(new Date('2026-01-01T00:30:59Z'));
    const cache = createTechniqueComputationCache();
    const first = await prepareSingleTechniqueResults(source, ['planetaryarc'], { calculate, cache });
    expect(invoke.mock.calls[0][1].params).toMatchObject({ datetime: '2026-01-01 16:30:59', targetTime: '16:30:59', dirZone: '-08:00' });
    vi.setSystemTime(new Date('2026-01-01T00:31:00Z'));
    expect(pairComputationSignature(source, null, ['planetaryarc'])).not.toBe(first.signature);
    await prepareSingleTechniqueResults(source, ['planetaryarc'], { calculate, cache });
    expect(invoke).toHaveBeenCalledTimes(2);
    expect(invoke.mock.calls[1][1].params.datetime).toBe('2026-01-01 16:31:00');
  });

  it('按参考端区间扫描逐个计算，并保留起止时段标记', async () => {
    const { source, calculate, invoke } = example({ targetDatetime: '2024-01-31 08:30',
      datetimeEnd: '2024-05-05 08:30', scanStep: 'm', arcSource: 'Mars', asporb: 2, nodeRetrograde: true });
    const result = await prepareSingleTechniqueResults(source, ['planetaryarc'], { calculate });
    expect(result.self.planetaryarc?.status).toBe('ready');
    expect(invoke.mock.calls.map(call => call[1].params.datetime)).toEqual([
      '2024-01-31 08:30', '2024-03-01 08:30', '2024-04-01 08:30', '2024-05-01 08:30',
    ]);
    expect(invoke.mock.calls[0][1].params).toMatchObject({ arcSource: 'Mars', asporb: 2, nodeRetrograde: true });
    expect(result.self.planetaryarc?.content).toContain('—— 时段 1/4 · 2024-01-31 08:30 ——');
    expect(result.self.planetaryarc?.content).toContain('—— 时段 4/4 · 2024-05-01 08:30 ——');
  });

  it('未取得真实行星弧位置时显示缺失', async () => {
    const { source, calculate, invoke } = example({ targetDatetime: '2026-10-19 12:00' });
    invoke.mockResolvedValue({ chart: { objects: [], aspects: [] } });
    const result = await prepareSingleTechniqueResults(source, ['planetaryarc'], { calculate });
    expect(result.self.planetaryarc?.status).toBe('missing');
  });

  it('全局容许度改变后重新计算，显式值仍优先', async () => {
    const { source, calculate, invoke } = example({ targetDatetime: '2026-10-19 12:00' });
    const cache = createTechniqueComputationCache();
    const first = await prepareSingleTechniqueResults(source, ['planetaryarc'], { calculate, cache });
    expect(invoke.mock.calls[0][1].params.asporb).toBe(1);
    setClassicalChartGlobal('transitOrb', 3);
    expect(pairComputationSignature(source, null, ['planetaryarc'])).not.toBe(first.signature);
    await prepareSingleTechniqueResults(source, ['planetaryarc'], { calculate, cache });
    expect(invoke.mock.calls[1][1].params.asporb).toBe(3);
    source.settings.planetaryarc.asporb = 2;
    await prepareSingleTechniqueResults(source, ['planetaryarc'], { calculate, cache });
    expect(invoke.mock.calls[2][1].params.asporb).toBe(2);
  });

  it('未指定时刻时跨分钟刷新，容许度变更也触发更新', () => {
    vi.setSystemTime(new Date('2026-01-01T00:30:59Z'));
    const { source } = example();
    const { result, unmount } = renderHook(() => useProgressionDateRevision(source, null, ['planetaryarc']));
    expect(result.current).toBe(0);
    act(() => { vi.advanceTimersByTime(1100); });
    expect(result.current).toBe(1);
    act(() => { setClassicalChartGlobal('transitOrb', 3); });
    expect(result.current).toBe(2);
    unmount();
  });

  it('区间超过 30 段时标注截断并停止请求', async () => {
    const { source, calculate, invoke } = example({ targetDatetime: '2026-01-01 12:00',
      datetimeEnd: '2026-03-01 12:00', scanStep: 'd' });
    const result = await prepareSingleTechniqueResults(source, ['planetaryarc'], { calculate });
    expect(result.self.planetaryarc?.status).toBe('ready');
    expect(invoke).toHaveBeenCalledTimes(30);
    expect(result.self.planetaryarc?.content).toContain('—— 时段 30/30 · 2026-01-30 12:00 ——');
    expect(result.self.planetaryarc?.content).toContain('区间扫描已达单次上限 30 段');
  });

  it.each(['2026-01-02 11:59', '2026-01-02 12:59'])('扫描至 %s 只有一个时点时保留原始秒值', async datetimeEnd => {
    const { source, calculate, invoke } = example({ targetDatetime: '2026-01-02 12:00:35',
      datetimeEnd, scanStep: 'd' });
    const result = await prepareSingleTechniqueResults(source, ['planetaryarc'], { calculate });
    expect(result.self.planetaryarc?.status).toBe('ready');
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke.mock.calls[0][1].params.datetime).toBe('2026-01-02 12:00:35');
  });
});
