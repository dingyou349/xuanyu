import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// This formatter fixture is deliberately incomplete; real-chart tests cover the natal identity gate.
vi.mock('../src/ai/natalMountValidation', async importOriginal => ({
  ...await importOriginal<typeof import('../src/ai/natalMountValidation')>(), validateNatalMount: vi.fn(),
}));
import { prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import * as native from '../src/direction/astroPredictiveNativeRpc';
import * as bridge from '../src/platform/tauriBridge';
import oracle from './fixtures/ai-prenatal-automatic-v313-oracle.json';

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
function example(extra: Record<string, any> = {}) {
  const source = { id: 'synthetic-prenatal', params: { ...oracle.chartObj.params, ...extra }, result: {} };
  const calculate = vi.fn(async (kind: string, params: any) => {
    if (kind !== 'astrology') throw Error('应使用本命星盘');
    return { kind, params: { ...params, birth: oracle.chartObj.params.birth },
      result: { chart: { ...oracle.chartObj.chart, objects: [{ id: 'Sun', lon: 22 }] } } };
  });
  const invoke = vi.spyOn(native, 'invokeAstroPredictiveNative').mockResolvedValue(oracle.syzygy);
  const derived = vi.spyOn(bridge, 'calculateChartNative').mockResolvedValue({ result: oracle.syzygyChart });
  return { source, calculate, invoke, derived };
}
describe('命盘自动挂载产前朔望', () => {
  it('以真实朔望时刻、出生地重新排盘，完整正文与参考一致', async () => {
    const { source, calculate, invoke, derived } = example();
    const result = await prepareSingleTechniqueResults(source, ['prenatalsyzygy'], { calculate });
    expect(result.self.prenatalsyzygy?.status).toBe('ready');
    expect(result.self.prenatalsyzygy?.content).toBe(oracle.expected);
    expect(invoke.mock.calls[0][1]).toMatchObject({ method: 'prenatal_syzygy', params: {
      date: '1990/04/12', time: '08:30:00', zone: '+08:00', lat: 39.9, lon: 116.4,
    } });
    expect(derived.mock.calls[0][0]).toMatchObject({ kind: 'astrology', fullAstrology: true, chartDefaults: 'derived', params: {
      date: '1990/03/27', time: '05:12:00', zone: '+08:00', lat: 39.9, lon: 116.4, hsys: 1,
    } });
  });
  it('保留恒星黄道和古典参数给朔望盘，且不携带本命寿度模式', async () => {
    const { source, calculate, derived } = example({ zodiacal: 1, siderealAyanamsa: 'lahiri',
      westNodeType: 'true', triplicity: 'Ptolemy', guolaoLifeMode: 'sun' });
    const result = await prepareSingleTechniqueResults(source, ['prenatalsyzygy'], { calculate });
    expect(result.self.prenatalsyzygy?.status).toBe('ready');
    const params = derived.mock.calls[0][0].params;
    expect(params).toMatchObject({ zodiacal: 1, siderealAyanamsa: 'lahiri', westNodeType: 'true', triplicity: 'Ptolemy' });
    expect(params).not.toHaveProperty('guolaoLifeMode');
  });
  it('朔望时间无效或重排缺少真实星体时标为缺失', async () => {
    const { source, calculate, invoke, derived } = example();
    invoke.mockResolvedValueOnce({ ...oracle.syzygy, datetime: 'not-a-date' });
    expect((await prepareSingleTechniqueResults(source, ['prenatalsyzygy'], { calculate })).self.prenatalsyzygy?.status).toBe('missing');
    expect(derived).not.toHaveBeenCalled();
    derived.mockResolvedValueOnce({ result: { chart: { objects: [] } } });
    expect((await prepareSingleTechniqueResults(source, ['prenatalsyzygy'], { calculate })).self.prenatalsyzygy?.status).toBe('missing');
  });
});
