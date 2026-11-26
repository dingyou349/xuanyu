import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// This formatter fixture is deliberately incomplete; real-chart tests cover the natal identity gate.
vi.mock('../src/ai/natalMountValidation', async importOriginal => ({
  ...await importOriginal<typeof import('../src/ai/natalMountValidation')>(), validateNatalMount: vi.fn(),
}));
import { createTechniqueComputationCache, prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import * as bridge from '../src/platform/tauriBridge';
import { setClassicalChartGlobal } from '../src/renderers/astroClassical/classicalChartGlobals.js';
import oracle from './fixtures/ai-ephemeris-automatic-v313-oracle.json';
import { v315EphemerisExpected } from './support/westernSnapshotReference';

const initialTimezone = process.env.TZ;
beforeEach(() => {
  process.env.TZ = 'Asia/Shanghai';
  vi.useFakeTimers();
  vi.setSystemTime(new Date(oracle.frozenNow));
  setClassicalChartGlobal('eclipseTimeMode', 'max');
});
afterEach(() => {
  setClassicalChartGlobal('eclipseTimeMode', 'max');
  vi.useRealTimers();
  vi.restoreAllMocks();
  if (initialTimezone === undefined) delete process.env.TZ;
  else process.env.TZ = initialTimezone;
});
function example(zone = '+08:00') {
  const source = { id: 'synthetic-ephemeris', params: { ...oracle.chartObj.params, zone },
    settings: { ephemeris: { startDate: '2000-01-01', includeTransits: false } }, result: {} };
  const calculate = vi.fn(async (kind: string, params: any) => {
    if (kind !== 'astrology') throw Error('应使用本命星盘');
    return { kind, params: { ...params, birth: oracle.chartObj.params.birth },
      result: { chart: { ...oracle.chartObj.chart, objects: [{ id: 'Sun', lon: 22 }] } } };
  });
  const invoke = vi.spyOn(bridge, 'invokeUniversalBackendRpc').mockResolvedValue({ Result: oracle.ephemerisResult, ResultCode: 0 });
  return { source, calculate, invoke };
}
describe('命盘自动挂载星历', () => {
  it('请求本盘时区今日起 90 天的五类事件，并与参考正文一致', async () => {
    const { source, calculate, invoke } = example();
    const result = await prepareSingleTechniqueResults(source, ['ephemeris'], { calculate });
    expect(result.self.ephemeris?.status).toBe('ready');
    expect(result.self.ephemeris?.content).toBe(v315EphemerisExpected(oracle.expected));
    expect(invoke).toHaveBeenCalledWith('astroextra/ephemeris', expect.objectContaining({
      date: '1990/04/12', zone: '+08:00', startDate: '2026-10-19', endDate: '2027-01-17', includeTransits: true,
    }));
    expect(invoke.mock.calls[0][1]).not.toHaveProperty('eclipseTimeMode');
    expect(result.self.ephemeris?.content).toContain('食相：\n| 时间 | 类型 |');
    expect(result.self.ephemeris?.content).toContain('截断说明：');
  });
  it('本盘跨日以及食时刻设置变化时不复用旧缓存', async () => {
    vi.setSystemTime(new Date('2026-01-01T04:59:59Z'));
    const { source, calculate, invoke } = example('-05:00');
    const cache = createTechniqueComputationCache();
    const first = await prepareSingleTechniqueResults(source, ['ephemeris'], { calculate, cache });
    vi.setSystemTime(new Date('2026-01-01T05:00:01Z'));
    const second = await prepareSingleTechniqueResults(source, ['ephemeris'], { calculate, cache });
    setClassicalChartGlobal('eclipseTimeMode', 'syzygy');
    const third = await prepareSingleTechniqueResults(source, ['ephemeris'], { calculate, cache });
    expect([first.self.ephemeris?.status, second.self.ephemeris?.status, third.self.ephemeris?.status]).toEqual(['ready', 'ready', 'ready']);
    expect(invoke.mock.calls.map(call => call[1].startDate)).toEqual(['2025-12-31', '2026-01-01', '2026-01-01']);
    expect(invoke.mock.calls[2][1]).toMatchObject({ eclipseTimeMode: 'syzygy' });
  });
  it('缺少食相数组或服务器失败时不将未查询当成没有食相', async () => {
    const { source, calculate, invoke } = example();
    const incomplete: any = { ...oracle.ephemerisResult };
    delete incomplete.eclipses;
    invoke.mockResolvedValueOnce({ ResultCode: 0, Result: incomplete });
    expect((await prepareSingleTechniqueResults(source, ['ephemeris'], { calculate })).self.ephemeris?.status).toBe('missing');
    invoke.mockResolvedValueOnce({ ResultCode: 1, Result: oracle.ephemerisResult });
    expect((await prepareSingleTechniqueResults(source, ['ephemeris'], { calculate })).self.ephemeris?.status).toBe('missing');
  });
});
