import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { createTechniqueComputationCache, prepareSingleTechniqueResults, sourceParams } from '../src/ai/pairComputation';
import { pairComputationSignature } from '../src/ai/pairContext';
import { useProgressionDateRevision } from '../src/ai/useProgressionDateRevision';
import { GLOBAL_SETTINGS_EVENT } from '../src/shell/globalSettings';
import pcFixture from '../../pc-contract/fixtures/complete-natal.json';
import moduleResults from './fixtures/module-results.json';
import indiaNatal from './fixtures/ai-india-natal-synthetic.json';

// The regression concerns natal request and snapshot data, not the optional
// independent classical-analysis service.
vi.mock('../src/ai/astroMountAnalysis', () => ({
  appendAstroClassicalAnalysis: async (content: string) => ({ content, complete: true }),
}));

const western = { id: 'synthetic-western', params: { date: '2000-01-01', time: '12:34:56', zone: '+08:00', latitude: 26 + 4 / 60, longitude: 119 + 19 / 60 } };
const indian = { id: 'synthetic-indian', params: { date: '1990-01-01', time: '12:00:00', zone: '+08:00', latitude: 39.9, longitude: 116.4 } };
const westResult = pcFixture.result.primary.response.Result;
const indiaResult = { ...moduleResults.india, ...indiaNatal };

afterEach(() => localStorage.removeItem('globalSetup'));

describe('本命和印度盘时间基准', () => {
  it.each([
    ['astrochart', western, westResult],
    ['indiachart', indian, indiaResult],
  ])('%s 将有效日界用于请求与两处说明，随盘设置优先', async (key, source, result) => {
    localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: 'after23', lateZiHourMode: 'nextDay' }));
    let sent: Record<string, any> | undefined;
    const calculate = async (_kind: string, params: Record<string, any>) => {
      sent = params;
      return { params, result };
    };
    const automatic = await prepareSingleTechniqueResults(source, [key], { calculate });
    expect(sent).toMatchObject({ after23NewDay: 1, lateZiHourUseNextDay: 1 });
    expect(automatic.self[key]?.content).toContain('晚子时归次日：是；23 点换日：是');
    expect(automatic.self[key]?.content).toContain('23点算第二天(日柱进位次日)');

    const scoped = key === 'astrochart' ? 'astrology' : 'india';
    const chosen = { ...source, settings: { [scoped]: { after23NewDay: 0, lateZiHourUseNextDay: 0 } } };
    const explicit = await prepareSingleTechniqueResults(chosen, [key], { calculate });
    expect(sent).toMatchObject({ after23NewDay: 0, lateZiHourUseNextDay: 0 });
    expect(explicit.self[key]?.content).toContain('晚子时归次日：否；23 点换日：否');
    expect(explicit.self[key]?.content).toContain('24点算第二天(日柱守今、24点才换日柱)');
  });

  it.each(['astrochart', 'indiachart'])('%s 修改全局日界会使签名和缓存失效并刷新界面', key => {
    const source = key === 'astrochart' ? western : indian;
    localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: 'after23', lateZiHourMode: 'nextDay' }));
    const signature = pairComputationSignature(source, null, [key]);
    const cache = createTechniqueComputationCache();
    cache.set(source, key, 'old');
    localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: 'after24', lateZiHourMode: 'today' }));
    expect(pairComputationSignature(source, null, [key])).not.toBe(signature);
    expect(cache.get(source, key)).toBeUndefined();
    const { result, unmount } = renderHook(() => useProgressionDateRevision(null, null, [key]));
    act(() => window.dispatchEvent(new Event(GLOBAL_SETTINGS_EVENT)));
    expect(result.current).toBeGreaterThan(0);
    unmount();
  });

  it.each(['astrology', 'india'])('%s 空的分项设置不遮蔽随盘日界，false 是有效的关闭值', kind => {
    localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: 'after23', lateZiHourMode: 'nextDay' }));
    const source = { ...western, params: { ...western.params, options: { after23NewDay: 1 }, lateZiHourUseNextDay: 1 },
      settings: { after23NewDay: false, [kind]: { after23NewDay: '', lateZiHourUseNextDay: null } } };
    expect(sourceParams(source, kind)).toMatchObject({ after23NewDay: 0, lateZiHourUseNextDay: 1 });
    expect(sourceParams({ ...source, settings: { [kind]: { after23NewDay: false, lateZiHourUseNextDay: false } } }, kind))
      .toMatchObject({ after23NewDay: 0, lateZiHourUseNextDay: 0 });
  });

  it.each(['firdaria', 'primarydirect', 'relocation', 'astrochart_like', 'profection', 'relative'])(
    '%s 依赖本命星盘时全局日界变化会刷新计算', key => {
      localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: 'after23', lateZiHourMode: 'nextDay' }));
      const signature = pairComputationSignature(western, null, [key]);
      const cache = createTechniqueComputationCache();
      cache.set(western, key, 'old');
      localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: 'after24', lateZiHourMode: 'today' }));
      expect(pairComputationSignature(western, null, [key])).not.toBe(signature);
      expect(cache.get(western, key)).toBeUndefined();
      const { result, unmount } = renderHook(() => useProgressionDateRevision(null, null, [key]));
      act(() => window.dispatchEvent(new Event(GLOBAL_SETTINGS_EVENT)));
      expect(result.current).toBeGreaterThan(0);
      unmount();
    },
  );
});
