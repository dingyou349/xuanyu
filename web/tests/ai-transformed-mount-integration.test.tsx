import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTechniqueComputationCache, preparePairTechniqueResults, prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import { pairComputationSignature } from '../src/ai/pairContext';
import { computeTransformedMount } from '../src/ai/transformedMountComputation';
import { useProgressionDateRevision } from '../src/ai/useProgressionDateRevision';
import { saveDraconicHouseMode } from '../src/direction/draconicHouseSettings';
import { __resetClassicalGlobalsCacheForTest } from '../src/renderers/astroClassical/classicalChartGlobals';

vi.mock('../src/ai/transformedMountComputation', async importOriginal => ({
  ...(await importOriginal<typeof import('../src/ai/transformedMountComputation')>()),
  computeTransformedMount: vi.fn(async (source: any, params: any, key: string) => `${source.name}：${key} / ${params.date}`),
}));

const source = (name: string, date: string) => ({
  id: name, name, params: { date, time: '12:34:56', zone: '+08:00', latitude: 26.0764, longitude: 119.3152 },
  settings: { astrology: { hsys: 3 }, harmonic: { harmonic: 12 }, draconic: { draconicHouses: 'shift' } },
});
beforeEach(() => { localStorage.clear(); __resetClassicalGlobalsCacheForTest(); vi.clearAllMocks(); });
afterEach(() => { localStorage.clear(); __resetClassicalGlobalsCacheForTest(); });

describe('调波盘与龙盘挂载接线', () => {
  it('各自使用本命设置和技法口径，双盘不串用来源', async () => {
    const self = source('甲', '2000-01-01'), partner = source('乙', '1990-03-10');
    const result = await preparePairTechniqueResults(self, partner, ['harmonic', 'draconic']);
    expect(result.self.harmonic).toMatchObject({ status: 'ready', content: '甲：harmonic / 2000-01-01' });
    expect(result.partner.draconic).toMatchObject({ status: 'ready', content: '乙：draconic / 1990-03-10' });
    expect(computeTransformedMount).toHaveBeenCalledWith(self,
      expect.objectContaining({ hsys: 3, harmonic: 12 }), 'harmonic', expect.anything());
    expect(computeTransformedMount).toHaveBeenCalledWith(partner,
      expect.objectContaining({ hsys: 3, draconicHouses: 'shift' }), 'draconic', expect.anything());
  });

  it('龙盘全局宫位口径改变后页面与缓存都刷新', async () => {
    const self = source('甲', '2000-01-01');
    self.settings.draconic = {} as any;
    const cache = createTechniqueComputationCache();
    const { result: revision, unmount } = renderHook(() => useProgressionDateRevision(self, null, ['draconic']));
    const first = await prepareSingleTechniqueResults(self, ['draconic'], { cache });
    await prepareSingleTechniqueResults(self, ['draconic'], { cache });
    expect(computeTransformedMount).toHaveBeenCalledTimes(1);
    const before = revision.current;
    act(() => saveDraconicHouseMode('shift'));
    expect(revision.current).toBeGreaterThan(before);
    expect(pairComputationSignature(self, null, ['draconic'])).not.toBe(first.signature);
    await prepareSingleTechniqueResults(self, ['draconic'], { cache });
    expect(computeTransformedMount).toHaveBeenCalledTimes(2);
    unmount();
  });

  it('命盘参数中直接保存的调波阶数不被空的技法配置覆盖', async () => {
    const self: any = source('甲', '2000-01-01');
    self.params.harmonic = 12;
    self.settings.harmonic = {};
    await prepareSingleTechniqueResults(self, ['harmonic']);
    expect(computeTransformedMount).toHaveBeenCalledWith(self,
      expect.objectContaining({ harmonic: 12 }), 'harmonic', expect.anything());
  });
});
