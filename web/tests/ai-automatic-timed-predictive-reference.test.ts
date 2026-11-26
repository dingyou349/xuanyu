import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { createTechniqueComputationCache, prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import { pairComputationSignature } from '../src/ai/pairContext';
import * as native from '../src/direction/astroPredictiveNativeRpc';
import { setClassicalChartGlobal } from '../src/renderers/astroClassical/classicalChartGlobals.js';
import { useProgressionDateRevision } from '../src/ai/useProgressionDateRevision';
import * as natalValidation from '../src/ai/natalMountValidation';
import { natalIdentityFixture } from './fixtures/natalIdentityFixture';
import oracle from './fixtures/ai-timed-predictive-automatic-v313-oracle.json';

const cases: Record<string, any> = oracle.cases;
const timezone = process.env.TZ;
beforeEach(() => {
  process.env.TZ = 'Asia/Shanghai';
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-10-18T04:00:00Z'));
  localStorage.clear();
  setClassicalChartGlobal('transitOrb', 1);
});
afterEach(() => {
  setClassicalChartGlobal('transitOrb', 1);
  vi.restoreAllMocks();
  vi.useRealTimers();
  if (timezone === undefined) delete process.env.TZ;
  else process.env.TZ = timezone;
});

function example(key: string, settings: Record<string, unknown> = {}) {
  // This legacy fixture deliberately omits natal planets and houses; it tests
  // routing and the reference formatter, not the natal identity boundary.
  vi.spyOn(natalValidation, 'validateNatalMount').mockImplementation(() => {});
  const fixture = cases[key];
  const source = { id: `synthetic-${key}`, params: fixture.natal.params, settings: { [key]: settings }, result: {} };
  const calculate = vi.fn(async (kind: string) => {
    if (kind !== 'astrology') throw Error('应使用本命星盘');
    return { kind, params: source.params, result: { ...fixture.natal, params: { ...fixture.natal.params, ...source.params } } };
  });
  const invoke = vi.spyOn(native, 'invokeAstroPredictiveNative').mockResolvedValue(fixture.result);
  return { source, calculate, invoke };
}

describe('小限与太阳弧命盘自动挂载', () => {
  it.each(['profection', 'solararc'])('%s 使用本盘和选项，全文等于参考端格式', async key => {
    const { source, calculate, invoke } = example(key, { datetime: '2026-10-18 12:00:00',
      asporb: 2, nodeRetrograde: true, ...(key === 'profection' ? { profGrain: 'm', profStart: 'moon' } : {}) });
    const result = await prepareSingleTechniqueResults(source, [key], { calculate });
    expect(result.self[key]?.status).toBe('ready');
    expect(result.self[key]?.content).toBe(cases[key].expected);
    expect(calculate).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({
      method: key === 'solararc' ? 'solar_arc' : 'profection',
      params: expect.objectContaining({ datetime: '2026-10-18 12:00:00', dirZone: '+08:00', asporb: 2, nodeRetrograde: true }),
    }));
    expect(invoke.mock.calls[0][1].params).not.toHaveProperty('profGrain');
    expect(invoke.mock.calls[0][1].params).not.toHaveProperty('profStart');
  });

  it('缺省时刻遵循本盘时区，跨分钟或全局容许度变化会重新计算', async () => {
    const { source, calculate, invoke } = example('solararc');
    source.params = { ...source.params, zone: '-08:00' };
    vi.setSystemTime(new Date('2026-01-01T00:30:59Z'));
    const cache = createTechniqueComputationCache();
    const first = await prepareSingleTechniqueResults(source, ['solararc'], { calculate, cache });
    expect(invoke.mock.calls[0][1].params).toMatchObject({ datetime: '2025-12-31 16:30', asporb: 1, dirZone: '-08:00' });
    vi.setSystemTime(new Date('2026-01-01T00:31:00Z'));
    expect(pairComputationSignature(source, null, ['solararc'])).not.toBe(first.signature);
    await prepareSingleTechniqueResults(source, ['solararc'], { calculate, cache });
    setClassicalChartGlobal('transitOrb', 3);
    await prepareSingleTechniqueResults(source, ['solararc'], { calculate, cache });
    expect(invoke.mock.calls.map(call => call[1].params.asporb)).toEqual([1, 1, 3]);
  });

  it('按参考端扫描时间并保留上限提示', async () => {
    const { source, calculate, invoke } = example('profection', { datetime: '2024-01-31 08:30',
      datetimeEnd: '2024-05-05 08:30', scanStep: 'm' });
    const result = await prepareSingleTechniqueResults(source, ['profection'], { calculate });
    expect(result.self.profection?.status).toBe('ready');
    expect(invoke.mock.calls.map(call => call[1].params.datetime)).toEqual([
      '2024-01-31 08:30', '2024-03-01 08:30', '2024-04-01 08:30', '2024-05-01 08:30',
    ]);
    expect(result.self.profection?.content).toContain('—— 时段 4/4 · 2024-05-01 08:30 ——');
    source.settings.profection = { datetime: '2026-01-01 12:00', datetimeEnd: '2026-03-01 12:00', scanStep: 'd' };
    invoke.mockClear();
    const capped = await prepareSingleTechniqueResults(source, ['profection'], { calculate });
    expect(invoke).toHaveBeenCalledTimes(30);
    expect(capped.self.profection?.content).toContain('区间扫描已达单次上限 30 段');
  });

  it('位置或相位结构缺失时不标为已载入', async () => {
    const { source, calculate, invoke } = example('solararc', { datetime: '2026-10-18 12:00' });
    invoke.mockResolvedValue({ chart: { objects: [], aspects: [] } });
    const result = await prepareSingleTechniqueResults(source, ['solararc'], { calculate });
    expect(result.self.solararc?.status).toBe('missing');
  });

  it('默认时间按分钟刷新，且监听全局容许度变化', () => {
    vi.setSystemTime(new Date('2026-01-01T00:30:59Z'));
    const { source } = example('profection');
    const { result, unmount } = renderHook(() => useProgressionDateRevision(source, null, ['profection']));
    act(() => { vi.advanceTimersByTime(1100); });
    expect(result.current).toBe(1);
    act(() => { setClassicalChartGlobal('transitOrb', 3); });
    expect(result.current).toBe(2);
    unmount();
  });

  it('小限允许单独设置推运时区', async () => {
    const { source, calculate, invoke } = example('profection', { datetime: '2026-10-18 12:00', dirZone: '-05:00' });
    const result = await prepareSingleTechniqueResults(source, ['profection'], { calculate });
    expect(result.self.profection?.status).toBe('ready');
    expect(invoke.mock.calls[0][1].params.dirZone).toBe('-05:00');
    expect(result.self.profection?.content).toContain('推运时区：-05:00');
  });
});

describe('小限、太阳弧、返照与流年的本命来源校验', () => {
  it.each(['profection', 'solararc', 'solarreturn', 'lunarreturn', 'givenyear'])(
    '%s：接受真实同源盘，拒绝错误来源且不请求推运', async key => {
      const { natal, source, wrong } = natalIdentityFixture();
      let current = natal;
      const calculate = vi.fn(async (kind:string, params:any) => ({ kind, params, result:current }));
      const invoke = vi.spyOn(native, 'invokeAstroPredictiveNative').mockResolvedValue(cases[key].result);
      const good = await prepareSingleTechniqueResults(source, [key], { calculate });
      expect(good.self[key]?.status, good.self[key]?.content).toBe('ready');
      expect(invoke).toHaveBeenCalled();
      for (const invalid of wrong) {
        current = invalid;
        invoke.mockClear();
        const rejected = await prepareSingleTechniqueResults(source, [key], { calculate });
        expect(rejected.self[key]?.status).toBe('missing');
        expect(invoke).not.toHaveBeenCalled();
      }
    },
  );
});

describe('返照与流年命盘自动挂载', () => {
  it.each(['solarreturn', 'lunarreturn', 'givenyear'])('%s 使用选定时刻和异地参数，全文等于参考端格式', async key => {
    const { source, calculate, invoke } = example(key, { datetime: '2026-10-18 12:00:00', asporb: 2,
      nodeRetrograde: true, dirLat: '34n03', dirLon: '118w15', dirZone: '-08:00' });
    const result = await prepareSingleTechniqueResults(source, [key], { calculate });
    expect(result.self[key]?.status).toBe('ready');
    expect(result.self[key]?.content).toBe(cases[key].expected);
    expect(invoke).toHaveBeenCalledTimes(1);
    const request = invoke.mock.calls[0][1];
    if (key === 'givenyear') {
      expect(request.method).toBe('transits');
      expect(request.params).toMatchObject({ datetime: '2026-10-18 12:00:00', dirZone: '-08:00',
        dirLat: '34n03', dirLon: '118w15', asporb: 2 });
    } else {
      expect(request.method).toBe('solar_lunar_return');
      expect(request.params).toMatchObject({ returnType: key === 'solarreturn' ? 'solar' : 'lunar',
        targetDate: '2026-10-18', targetTime: '12:00:00', returnZone: '-08:00',
        returnLat: '34n03', returnLon: '118w15', asporb: 2 });
    }
  });

  it('默认使用本盘时区的今年生辰，闰日顺延并跨年刷新', async () => {
    const { source, calculate, invoke } = example('solarreturn');
    source.params = { ...source.params, birth: '2000-02-29 23:45:50', zone: '-08:00' };
    vi.setSystemTime(new Date('2026-01-01T02:00:00Z'));
    const cache = createTechniqueComputationCache();
    const first = await prepareSingleTechniqueResults(source, ['solarreturn'], { calculate, cache });
    expect(first.self.solarreturn?.status).toBe('ready');
    expect(invoke.mock.calls[0][1].params).toMatchObject({ targetDate: '2025-03-01', targetTime: '23:45' });
    vi.setSystemTime(new Date('2026-01-01T08:01:00Z'));
    expect(pairComputationSignature(source, null, ['solarreturn'])).not.toBe(first.signature);
    await prepareSingleTechniqueResults(source, ['solarreturn'], { calculate, cache });
    expect(invoke.mock.calls[1][1].params).toMatchObject({ targetDate: '2026-03-01', targetTime: '23:45' });
  });

  it('返照缺少独立盘或相位结构时不标为已载入', async () => {
    const { source, calculate, invoke } = example('solarreturn', { datetime: '2026-10-18 12:00' });
    invoke.mockResolvedValue({ date: '2026-10-18 12:00:00', chart: { objects: [{ id: 'Sun' }], aspects: [] } });
    const result = await prepareSingleTechniqueResults(source, ['solarreturn'], { calculate });
    expect(result.self.solarreturn?.status).toBe('missing');
  });

  it('年初或全局容许度变化时触发重新核验', () => {
    vi.setSystemTime(new Date('2025-12-31T15:59:59Z'));
    const { source } = example('lunarreturn');
    const { result, unmount } = renderHook(() => useProgressionDateRevision(source, null, ['lunarreturn']));
    act(() => { vi.advanceTimersByTime(1100); });
    expect(result.current).toBe(1);
    act(() => { setClassicalChartGlobal('transitOrb', 3); });
    expect(result.current).toBe(2);
    unmount();
  });
});
