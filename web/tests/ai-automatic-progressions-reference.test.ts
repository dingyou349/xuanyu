import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTechniqueComputationCache, prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import { pairComputationSignature } from '../src/ai/pairContext';
import * as native from '../src/direction/astroPredictiveNativeRpc';
import { act, renderHook } from '@testing-library/react';
import { useProgressionDateRevision } from '../src/ai/useProgressionDateRevision';
import * as natalValidation from '../src/ai/natalMountValidation';
import { natalIdentityFixture } from './fixtures/natalIdentityFixture';
import oracle from './fixtures/ai-prog-oracle.json';

const originalTimezone = process.env.TZ;
beforeEach(() => {
  process.env.TZ = 'Asia/Shanghai';
  vi.useFakeTimers();
  vi.setSystemTime(new Date(oracle.meta.frozenNow));
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  if (originalTimezone === undefined) delete process.env.TZ;
  else process.env.TZ = originalTimezone;
});

function progressionResult(fixture: any) {
  // The native panel requires all three methods and separate date/time fields.
  // Empty extra methods do not change the reference formatter's text.
  const methods: any[] = fixture.progResult.methods.map((method: any) => ({ ...method,
    progressedDate: { ...method.progressedDate,
      date: method.progressedDate.datetime.split(' ')[0], timeFull: method.progressedDate.datetime.split(' ')[1] },
    aspectsToNatal: method.aspectsToNatal ?? [],
  }));
  for (const name of ['secondary', 'tertiary', 'minor']) if (!methods.some(method => method.method === name)) {
    methods.push({ method: name, progressedDate: { date: '2001-01-02', timeFull: '08:00:00' }, positions: [], aspectsToNatal: [] } as any);
  }
  return { methods };
}

function example(key: 'prog' | 'vedicprog', settings?: Record<string, unknown>) {
  // These reference-format fixtures contain incomplete synthetic natal charts.
  // Identity validation is exercised separately against a complete real chart.
  vi.spyOn(natalValidation, 'validateNatalMount').mockImplementation(() => {});
  const fixture = oracle.cases[key].fixture;
  const source = { id: `synthetic-${key}`, params: fixture.chartObj.params,
    settings: { [key]: settings ?? fixture.opts }, result: {} };
  const calculate = vi.fn(async (kind: string) => {
    if (kind !== 'astrology') throw Error('应使用本命星盘');
    return { kind, params: fixture.chartObj.params, result: { chart: fixture.chartObj.chart } };
  });
  const invoke = vi.spyOn(native, 'invokeAstroPredictiveNative').mockResolvedValue(progressionResult(fixture));
  return { fixture, source, calculate, invoke };
}

describe('命盘自动挂载的二次及恒星推运', () => {
  it.each(['prog', 'vedicprog'] as const)('%s：合成本命、目标和月长传给引擎，正文与参考端格式金标一致', async key => {
    const { source, calculate, invoke, fixture } = example(key);
    const result = await prepareSingleTechniqueResults(source, [key], { calculate });
    expect(result.self[key]?.status).toBe('ready');
    expect(result.self[key]?.content).toBe(oracle.cases[key].expected);
    expect(calculate).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({
      method: 'progressions', params: expect.objectContaining({
        ...fixture.opts, zone: fixture.chartObj.params.zone, lat: fixture.chartObj.params.lat,
        lon: fixture.chartObj.params.lon, zodiacal: key === 'vedicprog' ? 1 : fixture.chartObj.params.zodiacal,
        orb: 1.5,
      }),
    }));
  });

  it('按所挂命盘时区取默认日期，日期变化后不复用昨日缓存', async () => {
    const { source, calculate, invoke, fixture } = example('prog', {});
    source.params = { ...source.params, zone: '-08:00' };
    calculate.mockImplementation(async kind => ({ kind, params: source.params, result: { chart: fixture.chartObj.chart } }));
    vi.setSystemTime(new Date('2026-01-01T00:30:00Z'));
    const cache = createTechniqueComputationCache();
    const first = await prepareSingleTechniqueResults(source, ['prog'], { calculate, cache });
    expect(first.self.prog?.content).toContain('目标日期：2025-12-31 12:00:00');
    vi.setSystemTime(new Date('2026-01-01T08:30:00Z'));
    expect(pairComputationSignature(source, null, ['prog'])).not.toBe(first.signature);
    const second = await prepareSingleTechniqueResults(source, ['prog'], { calculate, cache });
    expect(second.self.prog?.content).toContain('目标日期：2026-01-01 12:00:00');
    expect(invoke).toHaveBeenCalledTimes(2);
  });

  it('按参考端月步进扫描，保留每个时段的标记与请求', async () => {
    const { source, calculate, invoke } = example('prog', {
      targetDate: '2024-01-31', targetTime: '06:30:00', minorVariant: 'sidereal',
      datetimeEnd: '2024-05-05', scanStep: 'm',
    });
    const result = await prepareSingleTechniqueResults(source, ['prog'], { calculate });
    expect(result.self.prog?.status).toBe('ready');
    expect(invoke.mock.calls.map(call => call[1].params.targetDate)).toEqual([
      '2024-01-31', '2024-03-01', '2024-04-01', '2024-05-01',
    ]);
    expect(result.self.prog?.content).toContain('—— 时段 1/4 · 2024-01-31 ——');
    expect(result.self.prog?.content).toContain('—— 时段 4/4 · 2024-05-01 ——');
    expect(result.self.prog?.content).toContain('目标日期：2024-05-01 06:30:00');
  });

  it('结果缺少真实推运位置时显示缺失', async () => {
    const { source, calculate, invoke } = example('prog');
    invoke.mockResolvedValue({ methods: [{ method: 'secondary', positions: [] }] });
    const result = await prepareSingleTechniqueResults(source, ['prog'], { calculate });
    expect(result.self.prog?.status).toBe('missing');
  });

  it('区间超过 30 段时明确标注截断，不继续请求', async () => {
    const { source, calculate, invoke } = example('prog', {
      targetDate: '2026-01-01', datetimeEnd: '2026-03-01', scanStep: 'd',
    });
    const result = await prepareSingleTechniqueResults(source, ['prog'], { calculate });
    expect(result.self.prog?.status).toBe('ready');
    expect(invoke).toHaveBeenCalledTimes(30);
    expect(result.self.prog?.content).toContain('—— 时段 30/30 · 2026-01-30 ——');
    expect(result.self.prog?.content).toContain('区间扫描已达单次上限 30 段');
  });

  it('挂载页面跨过命盘所在时区午夜时触发更新', () => {
    vi.setSystemTime(new Date('2026-01-01T15:59:59Z'));
    const source = { params: { zone: '+08:00' } };
    const { result, unmount } = renderHook(() => useProgressionDateRevision(source, null, ['prog']));
    expect(result.current).toBe(0);
    act(() => { vi.advanceTimersByTime(1100); });
    expect(result.current).toBe(1);
    unmount();
  });
});

describe('二次及恒星推运的本命来源校验', () => {
  it.each(['prog', 'vedicprog'] as const)(
    '%s：接受真实同源盘，拒绝错误来源且不请求推运', async key => {
      const { natal, source, wrong } = natalIdentityFixture();
      const input = { ...source, settings:{ [key]:oracle.cases[key].fixture.opts } };
      let current = natal;
      const calculate = vi.fn(async (kind:string, params:any) => ({ kind, params, result:current }));
      const invoke = vi.spyOn(native, 'invokeAstroPredictiveNative').mockResolvedValue(progressionResult(oracle.cases[key].fixture));
      const good = await prepareSingleTechniqueResults(input, [key], { calculate });
      expect(good.self[key]?.status, good.self[key]?.content).toBe('ready');
      expect(invoke).toHaveBeenCalled();
      for (const invalid of wrong) {
        current = invalid;
        invoke.mockClear();
        const rejected = await prepareSingleTechniqueResults(input, [key], { calculate });
        expect(rejected.self[key]?.status).toBe('missing');
        expect(invoke).not.toHaveBeenCalled();
      }
    },
  );
});
