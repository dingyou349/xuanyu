import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// This formatter fixture is deliberately incomplete; real-chart tests cover the natal identity gate.
vi.mock('../src/ai/natalMountValidation', async importOriginal => ({
  ...await importOriginal<typeof import('../src/ai/natalMountValidation')>(), validateNatalMount: vi.fn(),
}));
import { prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import * as native from '../src/direction/astroPredictiveNativeRpc';
import oracle from './fixtures/ai-extrareturns-v313-oracle.json';

const fixture: any = oracle.edge;
const originalTimezone = process.env.TZ;
beforeEach(() => {
  process.env.TZ = 'Asia/Shanghai';
  vi.useFakeTimers();
  vi.setSystemTime(new Date(oracle.frozenNow));
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  if (originalTimezone === undefined) delete process.env.TZ;
  else process.env.TZ = originalTimezone;
});
function example() {
  const source = { id: 'synthetic-extra-returns', params: fixture.chart.params, result: {} };
  const calculate = vi.fn(async (kind: string) => {
    if (kind !== 'astrology') throw Error('应使用本命星盘');
    return { kind, params: source.params, result: { chart: fixture.chart.chart } };
  });
  const invoke = vi.spyOn(native, 'invokeAstroPredictiveNative').mockImplementation(async (_endpoint, payload) => fixture.results[payload.params.body]);
  return { source, calculate, invoke };
}
describe('命盘自动挂载多重回归', () => {
  it('三体各取五回并保留真交点、逆行三过和未找到的回次', async () => {
    const { source, calculate, invoke } = example();
    const result = await prepareSingleTechniqueResults(source, ['extrareturns'], { calculate });
    expect(result.self.extrareturns?.status).toBe('ready');
    expect(result.self.extrareturns?.content).toBe(fixture.expected);
    expect(invoke.mock.calls.map(call => call[1].params.body)).toEqual(['Saturn', 'Jupiter', 'Node']);
    for (const call of invoke.mock.calls) expect(call[1]).toMatchObject({ method: 'planetreturn', params: {
      count: 5, westNodeType: 'true', zone: '+08:00',
    } });
  });
  it('任一体的真实返照结果缺失时不把不完整结果标为就绪', async () => {
    const { source, calculate, invoke } = example();
    invoke.mockImplementation(async (_endpoint, payload) => payload.params.body === 'Node' ? null : fixture.results[payload.params.body]);
    const result = await prepareSingleTechniqueResults(source, ['extrareturns'], { calculate });
    expect(result.self.extrareturns?.status).toBe('missing');
  });
});
