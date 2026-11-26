import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTechniqueComputationCache, preparePairTechniqueResults, prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import { pairComputationSignature } from '../src/ai/pairContext';
import { computeRelocationMountResult } from '../src/ai/relocationMountComputation';
import { useProgressionDateRevision } from '../src/ai/useProgressionDateRevision';
import { writeOnlyRulerExaltReception } from '../src/renderers/astroSettings/astroInfoDisplayStore';
import { __resetClassicalGlobalsCacheForTest } from '../src/renderers/astroClassical/classicalChartGlobals';
import { withRelocationSessionTarget } from '../src/ai/relocationSessionTarget';
import { buildPairTechniqueContext, buildSingleTechniqueContext } from '../src/ai/pairContext';
import { sourceSignature } from '../src/ai/sourceIdentity';
import { orchestrationCandidates } from '../src/ai/orchestrationContext';

vi.mock('../src/ai/relocationMountComputation', async importOriginal => ({
  ...(await importOriginal<typeof import('../src/ai/relocationMountComputation')>()),
  computeRelocationMountResult: vi.fn(async (natal: any, raw: any) => {
    if (raw.relocLat == null || raw.relocLon == null) throw Error('重置盘未提供完整有效目标地点经纬度');
    return { content: `${natal.params.date} / ${raw.zone} → ${raw.relocLat}, ${raw.relocLon}`, complete: true };
  }),
}));

const source = (name: string, date: string, target: Record<string, unknown>) => ({
  id: name, name, params: { date, time: '12:34:56', zone: '+08:00', latitude: 26.0764, longitude: 119.3152 },
  settings: { astrology: { hsys: 3 }, relocation: target },
});
const calculate = vi.fn(async (kind: string, params: any) => ({ kind, params, result: { source: params.date } }));
beforeEach(() => { localStorage.clear(); __resetClassicalGlobalsCacheForTest(); vi.clearAllMocks(); });
afterEach(() => { localStorage.clear(); __resetClassicalGlobalsCacheForTest(); });

describe('重置盘挂载接线', () => {
  it('分别按两张命盘计算，并只把重置地点覆盖到各自本命参数', async () => {
    const self = source('甲', '2000-01-01', { relocLat: 0, relocLon: 0, zone: '+00:00' });
    const partner = source('乙', '1990-03-10', { relocLat: '33s52', relocLon: '151e12' });
    const result = await preparePairTechniqueResults(self, partner, ['relocation'], { calculate });
    expect(result.self.relocation).toMatchObject({ status: 'ready', content: '2000-01-01 / +08:00 → 0, 0' });
    expect(result.partner.relocation).toMatchObject({ status: 'ready', content: '1990-03-10 / +08:00 → 33s52, 151e12' });
    expect(calculate).toHaveBeenCalledTimes(2);
    expect(computeRelocationMountResult).toHaveBeenCalledWith(expect.objectContaining({ params: expect.objectContaining({ date: '2000-01-01', hsys: 3 }) }),
      expect.objectContaining({ date: '2000-01-01', zone: '+08:00', hsys: 3, relocLat: 0, relocLon: 0 }), expect.anything());
  });

  it('缺目标地点时明确未提供，不把出生地点当成目标', async () => {
    const result = await prepareSingleTechniqueResults(source('甲', '2000-01-01', {}), ['relocation'], { calculate });
    expect(result.self.relocation).toMatchObject({ status: 'missing', content: expect.stringContaining('目标地点') });
  });

  it('目标和全局格式设置变化使缓存及页面重新计算', async () => {
    const self = source('甲', '2000-01-01', { relocLat: 0, relocLon: 0 });
    const cache = createTechniqueComputationCache();
    const { result: revision, unmount } = renderHook(() => useProgressionDateRevision(self, null, ['relocation']));
    const first = await prepareSingleTechniqueResults(self, ['relocation'], { calculate, cache });
    await prepareSingleTechniqueResults(self, ['relocation'], { calculate, cache });
    expect(computeRelocationMountResult).toHaveBeenCalledTimes(1);
    self.settings.relocation.relocLon = 1;
    expect(pairComputationSignature(self, null, ['relocation'])).not.toBe(first.signature);
    await prepareSingleTechniqueResults(self, ['relocation'], { calculate, cache });
    expect(computeRelocationMountResult).toHaveBeenCalledTimes(2);
    const before = revision.current;
    act(() => writeOnlyRulerExaltReception(true));
    expect(revision.current).toBeGreaterThan(before);
    await prepareSingleTechniqueResults(self, ['relocation'], { calculate, cache });
    expect(computeRelocationMountResult).toHaveBeenCalledTimes(3);
    unmount();
  });

  it('本轮目标分别作用于两人，保留原始档案和快照身份，并可显式清除已存目标', async () => {
    const self = source('甲', '2000-01-01', { relocLat: 20, relocLon: 30 });
    const partner = source('乙', '1990-03-10', { relocLat: 40, relocLon: 50 });
    const a = withRelocationSessionTarget(self, { relocLat: 0, relocLon: 0 });
    const b = withRelocationSessionTarget(partner, { relocLat: '33s52', relocLon: '151e12' });
    expect(sourceSignature(a)).toBe(sourceSignature(self));
    expect(self.settings.relocation).toEqual({ relocLat: 20, relocLon: 30 });
    const computed = await preparePairTechniqueResults(a, b, ['relocation'], { calculate });
    expect(computed.self.relocation?.content).toContain('→ 0, 0');
    expect(computed.partner.relocation?.content).toContain('→ 33s52, 151e12');
    expect(buildPairTechniqueContext(a, b, ['relocation'], { computed }).techniquesUsed).toHaveLength(2);
    const cache = createTechniqueComputationCache();
    const single = await prepareSingleTechniqueResults(a, ['relocation'], { calculate, cache });
    expect(buildSingleTechniqueContext(a, ['relocation'], { computed: single }).techniquesUsed).toHaveLength(1);
    const orchestration = orchestrationCandidates({ chart: a, partner: null, keys: ['relocation'], computed: null,
      singleComputed: single, singleKeys: ['relocation'] });
    expect(orchestration.candidates[0]?.context).toContain('→ 0, 0');
    const cleared = withRelocationSessionTarget(self, null);
    expect(pairComputationSignature(cleared, null, ['relocation'])).not.toBe(single.signature);
    const missing = await prepareSingleTechniqueResults(cleared, ['relocation'], { calculate, cache });
    expect(missing.self.relocation).toMatchObject({ status: 'missing', content: expect.stringContaining('目标地点') });
    expect(self.settings.relocation).toEqual({ relocLat: 20, relocLon: 30 });
  });
});
