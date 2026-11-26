import { afterEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { createTechniqueComputationCache, prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import { pairComputationSignature } from '../src/ai/pairContext';
import { useProgressionDateRevision } from '../src/ai/useProgressionDateRevision';
import { GLOBAL_SETTINGS_EVENT } from '../src/shell/globalSettings';
import oracle from './fixtures/ai-zhengchuan-mount-v313-oracle.json';

afterEach(() => localStorage.removeItem('globalSetup'));

describe('神数正传自动挂载日界', () => {
  it('未保存日界时按全局设置生成参考四柱和全文', async () => {
    localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: 'after24', lateZiHourMode: 'today' }));
    const item = oracle.cases.find(candidate => candidate.params.time === '23:30:00' && candidate.settings.zcSchool === 'tieban')!;
    const { after23NewDay: _after23, lateZiHourUseNextDay: _lateZi, ...params } = item.params;
    const source = { id: 'reference', params, settings: { zhengchuan: item.settings }, result: {} };
    const result = await prepareSingleTechniqueResults(source, ['zhengchuan']);
    expect(result.self.zhengchuan?.status).toBe('ready');
    expect(item.pillars).toBeDefined();
    expect(result.self.zhengchuan?.content).toBe(item.expected);
    expect(result.self.zhengchuan?.sourceNote).toContain(`铁板实际计算使用的本命四柱：${item.pillars!.join(' ')}。`);
  });

  it.each([
    { dayBoundary: 'after24', lateZiHourMode: 'nextDay', after23NewDay: 0, lateZiHourUseNextDay: 1 },
    { dayBoundary: 'after23', lateZiHourMode: 'today', after23NewDay: 1, lateZiHourUseNextDay: 0 },
    { dayBoundary: 'after24', lateZiHourMode: 'today', after23NewDay: 0, lateZiHourUseNextDay: 0 },
  ])('分别改变日界或晚子时使缓存失效，随盘设置优先 %#', async rules => {
    const source = { id: 'synthetic', params: { date: '2026-01-15', time: '23:30:00', zone: '+08:00',
      latitude: 39.9, longitude: 116.4, gender: 'female', timeAlg: 1 }, result: {} };
    const cache = createTechniqueComputationCache();
    localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: 'after23', lateZiHourMode: 'nextDay' }));
    const before = await prepareSingleTechniqueResults(source, ['zhengchuan'], { cache });
    expect(before.self.zhengchuan?.status).toBe('ready');
    expect(cache.get(source, 'zhengchuan')).toBe(before.self.zhengchuan?.content);
    localStorage.setItem('globalSetup', JSON.stringify(rules));
    expect(pairComputationSignature(source, null, ['zhengchuan'])).not.toBe(before.signature);
    expect(cache.get(source, 'zhengchuan')).toBeUndefined();
    const after = await prepareSingleTechniqueResults(source, ['zhengchuan'], { cache });
    const explicit = await prepareSingleTechniqueResults({ ...source, settings: { bazi: {
      after23NewDay: rules.after23NewDay, lateZiHourUseNextDay: rules.lateZiHourUseNextDay,
    } } }, ['zhengchuan']);
    expect(after.self.zhengchuan?.status).toBe('ready');
    expect(after.self.zhengchuan?.content).toBe(explicit.self.zhengchuan?.content);
    const override = await prepareSingleTechniqueResults({ ...source, settings: { bazi: {
      after23NewDay: 1, lateZiHourUseNextDay: 1,
    } } }, ['zhengchuan']);
    expect(override.self.zhengchuan?.content).toBe(before.self.zhengchuan?.content);
  });

  it('同页和跨页设置事件都刷新当前挂载', () => {
    const { result, unmount } = renderHook(() => useProgressionDateRevision(null, null, ['zhengchuan']));
    act(() => window.dispatchEvent(new Event(GLOBAL_SETTINGS_EVENT)));
    expect(result.current).toBe(1);
    act(() => window.dispatchEvent(new StorageEvent('storage', { key: 'globalSetup' })));
    expect(result.current).toBe(2);
    unmount();
  });
});
