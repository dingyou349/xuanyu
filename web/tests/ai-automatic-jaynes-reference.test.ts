import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTechniqueComputationCache, prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import { pairComputationSignature } from '../src/ai/pairContext';
import * as native from '../src/direction/astroPredictiveNativeRpc';
import * as natalValidation from '../src/ai/natalMountValidation';
import { natalIdentityFixture } from './fixtures/natalIdentityFixture';
import fixtures from './fixtures/ai-minor-fixtures.json';
import oracle from './fixtures/ai-minor-oracle.json';

const fixture: any = fixtures.cases.jaynesprog;
const originalTimezone = process.env.TZ;
beforeEach(() => {
  process.env.TZ = 'Asia/Shanghai';
  vi.useFakeTimers();
  vi.setSystemTime(new Date(fixtures.frozenNow));
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  if (originalTimezone === undefined) delete process.env.TZ;
  else process.env.TZ = originalTimezone;
});
function example(settings: Record<string, unknown> = fixture.opts) {
  // This incomplete synthetic natal chart checks formatting and routing only.
  // The identity guard is tested below using an independently captured chart.
  vi.spyOn(natalValidation, 'validateNatalMount').mockImplementation(() => {});
  const source = { id: 'synthetic-jaynes', params: fixture.chartObj.params,
    settings: { jaynesprog: settings }, result: {} };
  const calculate = vi.fn(async (kind: string) => {
    if (kind !== 'astrology') throw Error('应使用本命星盘');
    return { kind, params: source.params, result: { chart: fixture.chartObj.chart } };
  });
  const invoke = vi.spyOn(native, 'invokeAstroPredictiveNative').mockResolvedValue(fixture.result);
  return { source, calculate, invoke };
}
describe('命盘自动挂载赤纬推运', () => {
  it('合成本命和目标设置传入引擎，正文与参考端金标一致', async () => {
    const { source, calculate, invoke } = example();
    const result = await prepareSingleTechniqueResults(source, ['jaynesprog'], { calculate });
    expect(result.self.jaynesprog?.status).toBe('ready');
    expect(result.self.jaynesprog?.content).toBe(oracle.expected.jaynesprog);
    expect(invoke).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({
      method: 'jaynesprog', params: expect.objectContaining({ ...fixture.opts, orb: 1, zone: '+08:00' }),
    }));
  });
  it('按本命时区取默认日期，跨日不复用缓存', async () => {
    const { source, calculate, invoke } = example({});
    source.params = { ...source.params, zone: '-08:00' };
    vi.setSystemTime(new Date('2026-01-01T00:30:00Z'));
    const cache = createTechniqueComputationCache();
    const first = await prepareSingleTechniqueResults(source, ['jaynesprog'], { calculate, cache });
    expect(invoke.mock.calls[0][1].params).toMatchObject({ targetDate: '2025-12-31', targetTime: '12:00:00', minorVariant: 'synodic' });
    vi.setSystemTime(new Date('2026-01-01T08:30:00Z'));
    expect(pairComputationSignature(source, null, ['jaynesprog'])).not.toBe(first.signature);
    await prepareSingleTechniqueResults(source, ['jaynesprog'], { calculate, cache });
    expect(invoke.mock.calls[1][1].params.targetDate).toBe('2026-01-01');
  });
  it('按参考端日期区间扫描，保留三种推运的时段标签', async () => {
    const { source, calculate, invoke } = example({ targetDate: '2024-01-31', targetTime: '06:30:00',
      minorVariant: 'sidereal', datetimeEnd: '2024-05-05', scanStep: 'm' });
    const result = await prepareSingleTechniqueResults(source, ['jaynesprog'], { calculate });
    expect(result.self.jaynesprog?.status).toBe('ready');
    expect(invoke.mock.calls.map(call => call[1].params.targetDate)).toEqual(['2024-01-31', '2024-03-01', '2024-04-01', '2024-05-01']);
    expect(result.self.jaynesprog?.content).toContain('—— 时段 4/4 · 2024-05-01 ——');
    expect(result.self.jaynesprog?.content).toContain('目标日期：2024-05-01 06:30:00');
    expect(result.self.jaynesprog?.content).toContain('月长算法：恒星月每年');
  });
  it('没有二次推运平行数据时不报告已就绪', async () => {
    const { source, calculate, invoke } = example();
    invoke.mockResolvedValue({ methods: [{ method: 'secondary', declinations: [], parallels: [] }] });
    const result = await prepareSingleTechniqueResults(source, ['jaynesprog'], { calculate });
    expect(result.self.jaynesprog?.status).toBe('missing');
  });
});

describe('赤纬推运的本命来源校验', () => {
  it('接受真实同源盘，拒绝错误来源且不请求推运', async () => {
    const { natal, source, wrong } = natalIdentityFixture();
    const input = { ...source, settings:{ jaynesprog:fixture.opts } };
    let current = natal;
    const calculate = vi.fn(async (kind:string, params:any) => ({ kind, params, result:current }));
    const invoke = vi.spyOn(native, 'invokeAstroPredictiveNative').mockResolvedValue(fixture.result);
    const good = await prepareSingleTechniqueResults(input, ['jaynesprog'], { calculate });
    expect(good.self.jaynesprog?.status, good.self.jaynesprog?.content).toBe('ready');
    expect(invoke).toHaveBeenCalled();
    for (const invalid of wrong) {
      current = invalid;
      invoke.mockClear();
      const rejected = await prepareSingleTechniqueResults(input, ['jaynesprog'], { calculate });
      expect(rejected.self.jaynesprog?.status).toBe('missing');
      expect(invoke).not.toHaveBeenCalled();
    }
  });
});
