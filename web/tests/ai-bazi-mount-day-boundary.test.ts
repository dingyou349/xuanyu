import { afterEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { createTechniqueComputationCache, preparePairTechniqueResults, prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import { pairComputationSignature } from '../src/ai/pairContext';
import { useProgressionDateRevision } from '../src/ai/useProgressionDateRevision';
import { GLOBAL_SETTINGS_EVENT } from '../src/shell/globalSettings';
import canpingOracle from './fixtures/ai-canping-mount-v313-oracle.json';
import heluoOracle from './fixtures/ai-heluo-mount-v313-oracle.json';
import zhengchuanOracle from './fixtures/ai-zhengchuan-mount-v313-oracle.json';
import yizhangjingOracle from './fixtures/yizhangjing-oracle.json';
import { syntheticZiweiContract } from './fixtures/syntheticZiweiContract';

afterEach(() => localStorage.removeItem('globalSetup'));

function omitDayRules(params: Record<string, unknown>) {
  const { after23NewDay: _after23, lateZiHourUseNextDay: _lateZi, ...rest } = params;
  return rest;
}

describe('命盘八字及数术挂载的全局日界', () => {
  it.each([
    ['canping', canpingOracle.cases.find(item => item.params.date === '2026-01-15')!],
    ['heluo', heluoOracle.cases.find(item => item.params.date === '2026-01-15')!],
  ])('%s 未存日界时按全局设置生成参考端全文', async (key, item) => {
    localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: 'after24', lateZiHourMode: 'today' }));
    const source = { id: 'reference', params: omitDayRules(item.params), settings: { [key]: item.opts }, result: {} };
    const result = await prepareSingleTechniqueResults(source, [key]);
    expect(result.self[key]?.status).toBe('ready');
    expect(result.self[key]?.content).toBe(item.expected);
  });

  it('神数正传未存日界时使用全局设置，保持参考四柱和正文', async () => {
    localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: 'after24', lateZiHourMode: 'today' }));
    const item = zhengchuanOracle.cases.find(candidate => candidate.params.time === '23:30:00' && candidate.settings.zcSchool === 'tieban')!;
    const source = { id: 'reference', params: omitDayRules(item.params), settings: { zhengchuan: item.settings }, result: {} };
    const result = await prepareSingleTechniqueResults(source, ['zhengchuan']);
    expect(result.self.zhengchuan?.status).toBe('ready');
    expect(item.pillars).toBeDefined();
    expect(result.self.zhengchuan?.content).toBe(item.expected);
    expect(result.self.zhengchuan?.sourceNote).toContain(`铁板实际计算使用的本命四柱：${item.pillars!.join(' ')}。`);
  });

  it('一掌经未存日界时使用全局设置和参考结果', async () => {
    localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: 'after24', lateZiHourMode: 'nextDay' }));
    const item = yizhangjingOracle.cases.find(candidate => candidate.params.date === '1967-10-27')!;
    const source = { id: 'reference', params: { ...omitDayRules(item.params), lat: 30 }, settings: { yizhangjing: item.opts }, result: {} };
    const result = await prepareSingleTechniqueResults(source, ['yizhangjing']);
    expect(result.self.yizhangjing?.status).toBe('ready');
    expect(result.self.yizhangjing?.content).toContain(`农历${item.expect.model.input.lunarMonth}月${item.expect.model.input.day}日`);
  });

  it.each(['bazi', 'canping', 'heluo', 'yizhangjing', 'zhengchuan'])('%s 的日界修改使已有缓存失效，显式值优先', async key => {
    const source = { id: 'synthetic', params: { date: '2026-01-15', time: '23:30:00', zone: '+08:00', latitude: 39.9,
      longitude: 116.4, gender: 'female', timeAlg: 1 }, result: {} };
    const cache = createTechniqueComputationCache();
    localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: 'after23', lateZiHourMode: 'nextDay' }));
    const before = await prepareSingleTechniqueResults(source, [key], { cache });
    expect(before.self[key]?.status).toBe('ready');
    localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: 'after24', lateZiHourMode: 'today' }));
    expect(pairComputationSignature(source, null, [key])).not.toBe(before.signature);
    const after = await prepareSingleTechniqueResults(source, [key], { cache });
    const explicit = await prepareSingleTechniqueResults({ ...source, settings: { bazi: { after23NewDay: 0, lateZiHourUseNextDay: 0 } } }, [key]);
    expect(after.self[key]?.status).toBe('ready');
    expect(after.self[key]?.content).toBe(explicit.self[key]?.content);
    expect(after.self[key]?.content).not.toBe(before.self[key]?.content);

    const override = await prepareSingleTechniqueResults({ ...source, settings: { bazi: { after23NewDay: 1, lateZiHourUseNextDay: 1 } } }, [key]);
    expect(override.self[key]?.content).toBe(before.self[key]?.content);
  });

  it.each(['bazi', 'canping', 'heluo', 'yizhangjing', 'zhengchuan'])('%s 收到同页或跨页设置事件后刷新', key => {
    const { result, unmount } = renderHook(() => useProgressionDateRevision(null, null, [key]));
    act(() => window.dispatchEvent(new Event(GLOBAL_SETTINGS_EVENT)));
    expect(result.current).toBe(1);
    act(() => window.dispatchEvent(new StorageEvent('storage', { key: 'globalSetup' })));
    expect(result.current).toBe(2);
    unmount();
  });

  it.each([[0, 0], [0, 1], [1, 0], [1, 1]])('双盘八字合婚与各自命盘使用同一日界 %i/%i', async (after23NewDay, lateZiHourUseNextDay) => {
    localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: after23NewDay ? 'after23' : 'after24',
      lateZiHourMode: lateZiHourUseNextDay ? 'nextDay' : 'today' }));
    const self = { id: 'a', name: '合成甲', params: { date: '2026-01-15', time: '23:30:00', zone: '+08:00',
      latitude: 39.9, longitude: 116.4, gender: 'female', timeAlg: 1 }, result: {} };
    const partner = { ...self, id: 'b', name: '合成乙', params: { ...self.params, date: '1990-03-15', gender: 'male' } };
    const actual = await preparePairTechniqueResults(self, partner, ['bazi']);
    const withRules = (source: typeof self) => ({ ...source, settings: { bazi: { after23NewDay, lateZiHourUseNextDay } } });
    const expected = await preparePairTechniqueResults(withRules(self), withRules(partner), ['bazi']);
    expect(actual.self.bazi?.content).toBe(expected.self.bazi?.content);
    expect(actual.partner.bazi?.content).toBe(expected.partner.bazi?.content);
    expect(actual.relationships).toEqual(expected.relationships);
    expect(actual.relationships[0]?.status).toBe('ready');
  });

  it.each([[0, 0], [0, 1], [1, 0], [1, 1]])('紫微挂载遵循全局日界 %i/%i，随盘值优先', async (after23NewDay, lateZiHourUseNextDay) => {
    localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: after23NewDay ? 'after23' : 'after24',
      lateZiHourMode: lateZiHourUseNextDay ? 'nextDay' : 'today' }));
    const source = { id: 'ziwei', params: { date: '2026-01-15', time: '23:30:00', zone: '+08:00', latitude: 39.9,
      longitude: 116.4, gender: 'female', timeAlg: 1 }, result: {} };
    const actual = await prepareSingleTechniqueResults(source, ['ziwei'], { calculate: syntheticZiweiContract });
    const explicit = await prepareSingleTechniqueResults({ ...source, settings: { ziwei: { after23NewDay, lateZiHourUseNextDay } } }, ['ziwei'], { calculate: syntheticZiweiContract });
    expect(actual.self.ziwei?.status).toBe('ready');
    expect(actual.self.ziwei?.content).toBe(explicit.self.ziwei?.content);
  });

  it('紫微全局日界变化使缓存失效并触发界面刷新', async () => {
    const source = { id: 'ziwei', params: { date: '2026-01-15', time: '23:30:00', zone: '+08:00', latitude: 39.9,
      longitude: 116.4, gender: 'female', timeAlg: 1 }, result: {} };
    const cache = createTechniqueComputationCache();
    localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: 'after23', lateZiHourMode: 'nextDay' }));
    const before = await prepareSingleTechniqueResults(source, ['ziwei'], { cache, calculate: syntheticZiweiContract });
    localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: 'after24', lateZiHourMode: 'today' }));
    expect(pairComputationSignature(source, null, ['ziwei'])).not.toBe(before.signature);
    const after = await prepareSingleTechniqueResults(source, ['ziwei'], { cache, calculate: syntheticZiweiContract });
    expect(after.self.ziwei?.content).not.toBe(before.self.ziwei?.content);
    const { result, unmount } = renderHook(() => useProgressionDateRevision(null, null, ['ziwei']));
    act(() => window.dispatchEvent(new Event(GLOBAL_SETTINGS_EVENT)));
    expect(result.current).toBe(1);
    unmount();
  });
});
