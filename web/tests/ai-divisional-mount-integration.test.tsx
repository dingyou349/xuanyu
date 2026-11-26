import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTechniqueComputationCache, preparePairTechniqueResults, prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import { pairComputationSignature } from '../src/ai/pairContext';
import { useProgressionDateRevision } from '../src/ai/useProgressionDateRevision';
import { computeDivisionalMount } from '../src/ai/divisionalMountComputation';
import { savePdCustomTerms } from '../src/direction/pdOriginalCustomTerms';
import { writeOnlyRulerExaltReception } from '../src/renderers/astroSettings/astroInfoDisplayStore';
import { __resetClassicalGlobalsCacheForTest, setClassicalChartGlobal } from '../src/renderers/astroClassical/classicalChartGlobals';

vi.mock('../src/ai/divisionalMountComputation', async importOriginal => ({
  ...(await importOriginal<typeof import('../src/ai/divisionalMountComputation')>()),
  computeDivisionalMount: vi.fn(async (source: any, _params: any, key: string) => `${source.name}：${key}真实派生盘`),
}));

const makeSource = (name: string, date: string) => ({
  id: name, name, params: { date, time: '12:34:56', zone: '+08:00', latitude: 26.0764, longitude: 119.3152 },
  settings: { hellenastro: { strongRecption: 1 }, dwadasamsa: {} },
});
beforeEach(() => { localStorage.clear(); __resetClassicalGlobalsCacheForTest(); vi.clearAllMocks(); });
afterEach(() => { localStorage.clear(); __resetClassicalGlobalsCacheForTest(); });

describe('十二和十三分盘挂载接线', () => {
  it('各自选择对应派生盘，沿用本命默认宫制与随盘设置', async () => {
    const source = makeSource('合成甲', '2000-01-01');
    const result = await prepareSingleTechniqueResults(source, ['hellenastro', 'dwadasamsa']);
    expect(result.self.hellenastro).toMatchObject({ status: 'ready', content: '合成甲：hellenastro真实派生盘' });
    expect(result.self.dwadasamsa).toMatchObject({ status: 'ready', content: '合成甲：dwadasamsa真实派生盘' });
    expect(computeDivisionalMount).toHaveBeenCalledWith(source, expect.objectContaining({ hsys: 1, strongRecption: 1 }), 'hellenastro', expect.anything());
    expect(computeDivisionalMount).toHaveBeenCalledWith(source, expect.objectContaining({ hsys: 1 }), 'dwadasamsa', expect.anything());
  });

  it('双盘保持各自出生资料，技法范围内显式宫制覆盖默认值', async () => {
    const self = makeSource('合成甲', '2000-01-01');
    const partner = makeSource('合成乙', '1990-03-10');
    Object.assign(partner.settings.hellenastro, { hsys: 3 });
    const result = await preparePairTechniqueResults(self, partner, ['hellenastro']);
    expect(result.self.hellenastro?.content).toContain('合成甲');
    expect(result.partner.hellenastro?.content).toContain('合成乙');
    expect(computeDivisionalMount).toHaveBeenCalledWith(partner, expect.objectContaining({ date: '1990-03-10', hsys: 3 }), 'hellenastro', expect.anything());
  });

  it('全局日界、古典、显示和界表变动通知页面并使结果与缓存失效', async () => {
    const source = makeSource('合成甲', '2000-01-01');
    const cache = createTechniqueComputationCache();
    const { result: revision, unmount } = renderHook(() => useProgressionDateRevision(source, null, ['hellenastro']));
    const first = await prepareSingleTechniqueResults(source, ['hellenastro'], { cache });
    await prepareSingleTechniqueResults(source, ['hellenastro'], { cache });
    expect(computeDivisionalMount).toHaveBeenCalledTimes(1);
    act(() => writeOnlyRulerExaltReception(true));
    expect(revision.current).toBeGreaterThan(0);
    expect(pairComputationSignature(source, null, ['hellenastro'])).not.toBe(first.signature);
    await prepareSingleTechniqueResults(source, ['hellenastro'], { cache });
    expect(computeDivisionalMount).toHaveBeenCalledTimes(2);
    let prior = revision.current;
    act(() => setClassicalChartGlobal('westNodeType', 'true'));
    expect(revision.current).toBeGreaterThan(prior);
    prior = revision.current;
    const day = Array.from({ length: 12 }, () => [['jupiter', 6], ['venus', 6], ['mercury', 6], ['mars', 6], ['saturn', 6]]);
    act(() => savePdCustomTerms({ day, night: null }));
    expect(revision.current).toBeGreaterThan(prior);
    prior = revision.current;
    act(() => {
      localStorage.setItem('horosa.lifespan.method', 'dorotheus');
      window.dispatchEvent(new StorageEvent('storage', { key: 'horosa.lifespan.method', newValue: 'dorotheus' }));
    });
    expect(revision.current).toBeGreaterThan(prior);
    unmount();
  });
});
