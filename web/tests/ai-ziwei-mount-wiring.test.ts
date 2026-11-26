import { describe, expect, it, vi } from 'vitest';
import { calcZiwei } from '../src/platform/zeri/ZiweiCalc.js';
import { createTechniqueComputationCache, preparePairTechniqueResults, prepareSingleTechniqueResults } from '../src/ai/pairComputation';

const pairSpy = vi.hoisted(() => vi.fn());
vi.mock('../src/ai/pairChineseData', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/ai/pairChineseData')>()),
  buildZiweiPairText: pairSpy,
}));

const source = (id: string, date: string) => ({ id, name: id, params: {
  date, time: '10:00:00', zone: '+08:00', latitude: 31.2, longitude: 121.5, gender: 'male', timeAlg: 1,
} });

describe('紫微 AI 挂载接线', () => {
  it('服务失败时显示缺失，不悄悄换成本地计算的另一张盘', async () => {
    const calculate = vi.fn(async (_kind: string, _payload: any) => { throw Error('紫微服务离线'); });
    const result = await prepareSingleTechniqueResults(source('甲', '1990-05-18'), ['ziwei'], { calculate });
    expect(calculate).toHaveBeenCalledOnce();
    expect(calculate.mock.calls[0]?.[0]).toBe('ziwei-contract');
    expect(result.self.ziwei?.status).toBe('missing');
    expect(result.self.ziwei?.content).toContain('紫微服务离线');
  });

  it('双人合盘使用两张已实际计算的盘，已有文本缓存时也不重新按本地默认盘猜测', async () => {
    pairSpy.mockReset();
    pairSpy.mockImplementation((a, b) => `本人 ${a.chart.referenceMarker} / 对方 ${b.chart.referenceMarker}`);
    const a = source('甲', '1990-05-18');
    const b = source('乙', '1992-03-07');
    const calculate = vi.fn(async (kind: string, payload: any) => {
      expect(kind).toBe('ziwei-contract');
      const p = payload.params;
      const birth = { ...p, lat: p.latitude, lon: p.longitude, gender: p.gender === 'female' ? 0 : 1 };
      const chart = calcZiwei(birth, { ...p.options, lateZi: 'global', yearBoundary: 'lunar_1_1', includeBazi: true });
      return { result: { chart: { ...chart, birth: `${p.date} ${p.time}`, referenceMarker: p.date }, patterns: [] } };
    });
    const cache = createTechniqueComputationCache();
    await prepareSingleTechniqueResults(a, ['ziwei'], { calculate, cache });
    await prepareSingleTechniqueResults(b, ['ziwei'], { calculate, cache });
    const result = await preparePairTechniqueResults(a, b, ['ziwei'], { calculate, cache });
    expect(result.self.ziwei?.status).toBe('ready');
    expect(result.partner.ziwei?.status).toBe('ready');
    expect(result.relationships.find(item => item.key === 'relationship:ziwei')?.content)
      .toContain('本人 1990-05-18 / 对方 1992-03-07');
    expect(pairSpy.mock.calls[0]?.[0].chart.referenceMarker).toBe('1990-05-18');
    expect(pairSpy.mock.calls[0]?.[1].chart.referenceMarker).toBe('1992-03-07');
  });
});
