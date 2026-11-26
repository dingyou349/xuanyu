import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// This formatter fixture is deliberately incomplete; real-chart tests cover the natal identity gate.
vi.mock('../src/ai/natalMountValidation', async importOriginal => ({
  ...await importOriginal<typeof import('../src/ai/natalMountValidation')>(), validateNatalMount: vi.fn(),
}));
import { createTechniqueComputationCache, prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import * as native from '../src/direction/astroPredictiveNativeRpc';
import oracle from './fixtures/ai-returntimeline-automatic-v313-oracle.json';

const initialTimezone = process.env.TZ;
beforeEach(() => {
  process.env.TZ = 'Asia/Shanghai';
  vi.useFakeTimers();
  vi.setSystemTime(new Date(oracle.frozenNow));
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  if (initialTimezone === undefined) delete process.env.TZ;
  else process.env.TZ = initialTimezone;
});
function example(zone = '+08:00') {
  const source = { id: 'synthetic-returntimeline', params: { ...oracle.chart.params, zone },
    settings: { returntimeline: { startYear: 2000, count: 3 } }, result: {} };
  const calculate = vi.fn(async (kind: string, params: any) => {
    if (kind !== 'astrology') throw Error('应使用本命星盘');
    return { kind, params: { ...params, birth: oracle.chart.params.birth },
      result: { chart: { ...oracle.chart.chart, objects: [{ id: 'Sun', lon: 22 }] } } };
  });
  const invoke = vi.spyOn(native, 'invokeAstroPredictiveNative').mockImplementation(async (_endpoint, payload) => {
    const start = Number(payload.params.startYear);
    return { rows: oracle.rows.map((row, index) => ({ ...row, year: start + index,
      solarReturn: { datetime: `${start + index}${row.solarReturn.datetime.slice(4)}` },
      lunarReturn: { datetime: `${start + index}${row.lunarReturn.datetime.slice(4)}` } })) };
  });
  return { source, calculate, invoke };
}
describe('命盘自动挂载太阳/月亮返照时间轴', () => {
  it('与参考端完整正文一致，并从本盘时区的今年开始计算 12 年', async () => {
    const { source, calculate, invoke } = example();
    const result = await prepareSingleTechniqueResults(source, ['returntimeline'], { calculate });
    expect(result.self.returntimeline?.status).toBe('ready');
    expect(result.self.returntimeline?.content).toBe(oracle.expected);
    expect(invoke).toHaveBeenCalledOnce();
    expect(invoke.mock.calls[0][1]).toMatchObject({ method: 'returns', params: {
      date: '1990/04/12', zone: '+08:00', startYear: 2026, count: 12, hsys: 1,
    } });
  });
  it('以本盘时区而非运行设备时区确定跨年默认年份', async () => {
    vi.setSystemTime(new Date('2026-01-01T01:00:00Z'));
    const { source, calculate, invoke } = example('-05:00');
    const result = await prepareSingleTechniqueResults(source, ['returntimeline'], { calculate });
    expect(result.self.returntimeline?.status).toBe('ready');
    expect(invoke.mock.calls[0][1].params.startYear).toBe(2025);
    expect(result.self.returntimeline?.content).toContain('区间：2025 年起 12 年');
  });
  it('真实返回缺年、错序或缺返照时刻时不报告已就绪', async () => {
    const { source, calculate, invoke } = example();
    for (const rows of [oracle.rows.slice(0, 11),
      oracle.rows.map((row, i) => i === 3 ? { ...row, year: 2099 } : row),
      oracle.rows.map((row, i) => i === 3 ? { ...row, lunarReturn: {} } : row)]) {
      invoke.mockResolvedValueOnce({ rows });
      const result = await prepareSingleTechniqueResults(source, ['returntimeline'], { calculate });
      expect(result.self.returntimeline?.status).toBe('missing');
    }
  });
  it('跨本盘时区新年不会复用上一年缓存', async () => {
    vi.setSystemTime(new Date('2026-01-01T04:59:59Z'));
    const { source, calculate, invoke } = example('-05:00');
    const cache = createTechniqueComputationCache();
    const first = await prepareSingleTechniqueResults(source, ['returntimeline'], { calculate, cache });
    vi.setSystemTime(new Date('2026-01-01T05:00:01Z'));
    const second = await prepareSingleTechniqueResults(source, ['returntimeline'], { calculate, cache });
    expect(first.self.returntimeline?.status).toBe('ready');
    expect(second.self.returntimeline?.status).toBe('ready');
    expect(invoke.mock.calls.map(call => call[1].params.startYear)).toEqual([2025, 2026]);
  });
});
