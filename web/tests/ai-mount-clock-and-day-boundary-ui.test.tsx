import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTechniqueComputationCache, preparePairTechniqueResults, prepareSingleTechniqueResults, sourceParams } from '../src/ai/pairComputation';
import { pairComputationSignature } from '../src/ai/pairContext';
import { useProgressionDateRevision } from '../src/ai/useProgressionDateRevision';
import { predictiveMountClockFingerprint, usePredictiveMountClockRevision } from '../src/ai/predictiveMountClock';
import { GLOBAL_SETTINGS_EVENT } from '../src/shell/globalSettings';
import { saveBrightnessCustomToStorage } from '../src/renderers/ziwei/ziweiDisplayOverrides';
import canpingOracle from './fixtures/ai-canping-mount-v313-oracle.json';
import heluoOracle from './fixtures/ai-heluo-mount-v313-oracle.json';
import zhengchuanOracle from './fixtures/ai-zhengchuan-mount-v313-oracle.json';
import yizhangjingOracle from './fixtures/yizhangjing-oracle.json';
import { syntheticZiweiContract } from './fixtures/syntheticZiweiContract';

afterEach(() => {
  localStorage.clear();
  vi.useRealTimers();
});

const omitDayRules = (params: Record<string, unknown>) => {
  const { after23NewDay: _after23, lateZiHourUseNextDay: _lateZi, ...rest } = params;
  return rest;
};

describe('命盘八字及数术挂载的全局日界', () => {
  it.each([
    ['canping', canpingOracle.cases.find(item => item.params.date === '2026-01-15')!],
    ['heluo', heluoOracle.cases.find(item => item.params.date === '2026-01-15')!],
  ])('%s 未存日界时按全局设置生成参考端全文', async (key, item) => {
    localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: 'after24', lateZiHourMode: 'today' }));
    const result = await prepareSingleTechniqueResults({ id: 'reference', params: omitDayRules(item.params), settings: { [key]: item.opts }, result: {} }, [key]);
    expect(result.self[key]?.status).toBe('ready');
    expect(result.self[key]?.content).toBe(item.expected);
  });

  it('神数正传未存日界时使用全局设置，保持参考四柱和正文', async () => {
    localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: 'after24', lateZiHourMode: 'today' }));
    const item = zhengchuanOracle.cases.find(candidate => candidate.params.time === '23:30:00' && candidate.settings.zcSchool === 'tieban')!;
    const result = await prepareSingleTechniqueResults({ id: 'reference', params: omitDayRules(item.params), settings: { zhengchuan: item.settings }, result: {} }, ['zhengchuan']);
    expect(result.self.zhengchuan?.status).toBe('ready');
    expect(item.pillars).toBeDefined();
    expect(result.self.zhengchuan?.content).toBe(item.expected);
    expect(result.self.zhengchuan?.sourceNote).toContain(`铁板实际计算使用的本命四柱：${item.pillars!.join(' ')}。`);
  });

  it('一掌经未存日界时使用全局设置和参考结果', async () => {
    localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: 'after24', lateZiHourMode: 'nextDay' }));
    const item = yizhangjingOracle.cases.find(candidate => candidate.params.date === '1967-10-27')!;
    const result = await prepareSingleTechniqueResults({ id: 'reference', params: { ...omitDayRules(item.params), lat: 30 }, settings: { yizhangjing: item.opts }, result: {} }, ['yizhangjing']);
    expect(result.self.yizhangjing?.status).toBe('ready');
    expect(result.self.yizhangjing?.content).toContain(`农历${item.expect.model.input.lunarMonth}月${item.expect.model.input.day}日`);
  });

  it.each(['bazi', 'canping', 'heluo', 'yizhangjing', 'zhengchuan'])('%s 的日界修改使已有缓存失效，显式值优先', async key => {
    const source = { id: 'synthetic', params: { date: '2026-01-15', time: '23:30:00', zone: '+08:00', latitude: 39.9, longitude: 116.4, gender: 'female', timeAlg: 1 }, result: {} };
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
    localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: after23NewDay ? 'after23' : 'after24', lateZiHourMode: lateZiHourUseNextDay ? 'nextDay' : 'today' }));
    const self = { id: 'a', name: '合成甲', params: { date: '2026-01-15', time: '23:30:00', zone: '+08:00', latitude: 39.9, longitude: 116.4, gender: 'female', timeAlg: 1 }, result: {} };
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
    localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: after23NewDay ? 'after23' : 'after24', lateZiHourMode: lateZiHourUseNextDay ? 'nextDay' : 'today' }));
    const source = { id: 'ziwei', params: { date: '2026-01-15', time: '23:30:00', zone: '+08:00', latitude: 39.9, longitude: 116.4, gender: 'female', timeAlg: 1 }, result: {} };
    const actual = await prepareSingleTechniqueResults(source, ['ziwei'], { calculate: syntheticZiweiContract });
    const explicit = await prepareSingleTechniqueResults({ ...source, settings: { ziwei: { after23NewDay, lateZiHourUseNextDay } } }, ['ziwei'], { calculate: syntheticZiweiContract });
    expect(actual.self.ziwei?.status).toBe('ready');
    expect(actual.self.ziwei?.content).toBe(explicit.self.ziwei?.content);
  });

  it('紫微全局日界变化使缓存失效并触发界面刷新', async () => {
    const source = { id: 'ziwei', params: { date: '2026-01-15', time: '23:30:00', zone: '+08:00', latitude: 39.9, longitude: 116.4, gender: 'female', timeAlg: 1 }, result: {} };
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

describe('神数正传自动挂载日界', () => {
  it('未保存日界时按全局设置生成参考四柱和全文', async () => {
    localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: 'after24', lateZiHourMode: 'today' }));
    const item = zhengchuanOracle.cases.find(candidate => candidate.params.time === '23:30:00' && candidate.settings.zcSchool === 'tieban')!;
    const result = await prepareSingleTechniqueResults({ id: 'reference', params: omitDayRules(item.params), settings: { zhengchuan: item.settings }, result: {} }, ['zhengchuan']);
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
    const source = { id: 'synthetic', params: { date: '2026-01-15', time: '23:30:00', zone: '+08:00', latitude: 39.9, longitude: 116.4, gender: 'female', timeAlg: 1 }, result: {} };
    const cache = createTechniqueComputationCache();
    localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: 'after23', lateZiHourMode: 'nextDay' }));
    const before = await prepareSingleTechniqueResults(source, ['zhengchuan'], { cache });
    expect(before.self.zhengchuan?.status).toBe('ready');
    expect(cache.get(source, 'zhengchuan')).toBe(before.self.zhengchuan?.content);
    localStorage.setItem('globalSetup', JSON.stringify(rules));
    expect(pairComputationSignature(source, null, ['zhengchuan'])).not.toBe(before.signature);
    expect(cache.get(source, 'zhengchuan')).toBeUndefined();
    const after = await prepareSingleTechniqueResults(source, ['zhengchuan'], { cache });
    const explicit = await prepareSingleTechniqueResults({ ...source, settings: { bazi: { after23NewDay: rules.after23NewDay, lateZiHourUseNextDay: rules.lateZiHourUseNextDay } } }, ['zhengchuan']);
    expect(after.self.zhengchuan?.status).toBe('ready');
    expect(after.self.zhengchuan?.content).toBe(explicit.self.zhengchuan?.content);
    const override = await prepareSingleTechniqueResults({ ...source, settings: { bazi: { after23NewDay: 1, lateZiHourUseNextDay: 1 } } }, ['zhengchuan']);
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

describe('紫微本机自定义表的挂载缓存', () => {
  const source = { id: 'ziwei-custom', params: { date: '1990-05-18', time: '10:00:00', zone: '+08:00', latitude: 31.2, longitude: 121.5, gender: 'male', timeAlg: 1 }, settings: { ziwei: { sihuaSchool: 'custom', brightnessSource: 'custom' } } };
  const table = (grade: string) => ({ 紫微: Object.fromEntries('子丑寅卯辰巳午未申酉戌亥'.split('').map(zhi => [zhi, grade])) });

  it('四化与亮度更改后签名和正文都更新，不复用旧结果', async () => {
    localStorage.setItem('ziweiSihuaCustom', JSON.stringify({ 庚: ['紫微', '武曲', '天府', '天同'] }));
    localStorage.setItem('ziweiBrightnessCustom', JSON.stringify(table('陷')));
    const cache = createTechniqueComputationCache();
    const before = await prepareSingleTechniqueResults(source, ['ziwei'], { calculate: syntheticZiweiContract, cache });
    expect(before.self.ziwei?.status).toBe('ready');
    expect(before.self.ziwei?.content).toMatch(/紫微(?:（[^）]*）)?·陷/);
    localStorage.setItem('ziweiSihuaCustom', JSON.stringify({ 庚: ['太阳', '武曲', '太阴', '天同'] }));
    localStorage.setItem('ziweiBrightnessCustom', JSON.stringify(table('旺')));
    expect(pairComputationSignature(source, null, ['ziwei'])).not.toBe(before.signature);
    const after = await prepareSingleTechniqueResults(source, ['ziwei'], { calculate: syntheticZiweiContract, cache });
    expect(after.self.ziwei?.status).toBe('ready');
    expect(after.self.ziwei?.content).toMatch(/紫微(?:（[^）]*）)?·旺/);
    expect(after.self.ziwei?.content).not.toBe(before.self.ziwei?.content);
  });

  it('跨页面及同页面更改自定义表时刷新挂载', () => {
    const { result, unmount } = renderHook(() => useProgressionDateRevision(source, null, ['ziwei']));
    act(() => window.dispatchEvent(new StorageEvent('storage', { key: 'ziweiSihuaCustom' })));
    expect(result.current).toBe(1);
    act(() => { expect(saveBrightnessCustomToStorage(table('旺'))).toBe(true); });
    expect(result.current).toBe(2);
    unmount();
  });
});

describe('本命挂载换日设置', () => {
  const source = { id: 'synthetic', params: { date: '2000-01-01', time: '23:30:00', zone: '+08:00', latitude: 39.9, longitude: 116.4 } };

  it.each(['astrology', 'india'])('%s 按分项、档案、全局顺序选择设置，并保留显式关闭', kind => {
    localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: 'after23', lateZiHourMode: 'nextDay' }));
    expect(sourceParams(source, kind)).toMatchObject({ after23NewDay: 1, lateZiHourUseNextDay: 1 });
    const saved = { ...source, params: { ...source.params, lateZiHourUseNextDay: 1 }, settings: { after23NewDay: false, [kind]: { after23NewDay: '', lateZiHourUseNextDay: null } } };
    expect(sourceParams(saved, kind)).toMatchObject({ after23NewDay: 0, lateZiHourUseNextDay: 1 });
    expect(sourceParams({ ...saved, settings: { [kind]: { after23NewDay: false, lateZiHourUseNextDay: false } } }, kind)).toMatchObject({ after23NewDay: 0, lateZiHourUseNextDay: 0 });
  });

  it.each(['astrochart', 'indiachart', 'firdaria', 'relocation', 'profection', 'relative'])('%s 在日界变化后不复用旧结果', key => {
    localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: 'after23', lateZiHourMode: 'nextDay' }));
    const signature = pairComputationSignature(source, null, [key]);
    const cache = createTechniqueComputationCache();
    cache.set(source, key, '旧结果');
    localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: 'after24', lateZiHourMode: 'today' }));
    expect(pairComputationSignature(source, null, [key])).not.toBe(signature);
    expect(cache.get(source, key)).toBeUndefined();
    const { result, unmount } = renderHook(() => useProgressionDateRevision(null, null, [key]));
    act(() => window.dispatchEvent(new Event(GLOBAL_SETTINGS_EVENT)));
    expect(result.current).toBeGreaterThan(0);
    unmount();
  });
});

describe('法达挂载时钟', () => {
  it('仅法达包含当前导出分钟，并在分钟变化时使缓存身份失效', () => {
    const start = new Date(2026, 3, 1, 12, 0, 1).getTime();
    expect(predictiveMountClockFingerprint(['bazi'], start)).toBe('');
    expect(predictiveMountClockFingerprint(['firdaria'], start)).toBe(predictiveMountClockFingerprint(['firdaria'], start + 30_000));
    expect(predictiveMountClockFingerprint(['firdaria'], start)).not.toBe(predictiveMountClockFingerprint(['firdaria'], start + 60_000));
  });

  it('只有选中法达时每分钟唤醒挂载，并在取消选择后停止', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 3, 1, 12, 0, 10));
    const { result, rerender, unmount } = renderHook(({ keys }) => usePredictiveMountClockRevision(keys), { initialProps: { keys: ['firdaria'] } });
    expect(result.current).toBe(0);
    act(() => { vi.advanceTimersByTime(50_100); });
    expect(result.current).toBe(1);
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(result.current).toBe(2);
    rerender({ keys: ['bazi'] });
    act(() => { vi.advanceTimersByTime(120_000); });
    expect(result.current).toBe(2);
    unmount();
  });
});

describe('预测技法快照导出时钟', () => {
  const keys = ['firdaria', 'planetaryages', 'keypoints', 'balbillus', 'triplicityrulers', 'yearsystem129', 'decennials', 'lunationphase', 'persiandirected', 'zodialrelease', 'zodiacalrelease', 'agepoint', 'distributions', 'ephemeris', 'prenatalsyzygy', 'returntimeline', 'extrareturns', 'planetaryarc', 'prog', 'vedicprog', 'jaynesprog', 'primarydirect'];
  const source = { id: 'test', params: { date: '1990-05-18', time: '16:30:00', zone: '+08:00', latitude: 39.9, longitude: 116.4, targetDate: '2028-01-01', targetDatetime: '2028-01-01 12:00:00' } };

  it.each(keys)('%s 的缓存指纹和结果签名在导出分钟变化', key => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 3, 1, 12, 0, 10));
    const first = pairComputationSignature(source, null, [key]);
    const firstClock = predictiveMountClockFingerprint([key]);
    vi.setSystemTime(new Date(2026, 3, 1, 12, 1, 10));
    expect(predictiveMountClockFingerprint([key])).not.toBe(firstClock);
    expect(pairComputationSignature(source, null, [key])).not.toBe(first);
  });

  it('与当前导出时刻无关的技法不按分钟改变身份', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 3, 1, 12, 0, 10));
    const first = pairComputationSignature(source, null, ['bazi']);
    vi.setSystemTime(new Date(2026, 3, 1, 12, 1, 10));
    expect(predictiveMountClockFingerprint(['bazi'])).toBe('');
    expect(pairComputationSignature(source, null, ['bazi'])).toBe(first);
  });

  it('选中相关技法时每分钟刷新，取消选择后停止', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 3, 1, 12, 0, 10));
    const { result, rerender, unmount } = renderHook(({ selected }) => usePredictiveMountClockRevision(selected), { initialProps: { selected: ['planetaryages'] } });
    act(() => { vi.advanceTimersByTime(50_100); });
    expect(result.current).toBe(1);
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(result.current).toBe(2);
    rerender({ selected: ['bazi'] });
    act(() => { vi.advanceTimersByTime(120_000); });
    expect(result.current).toBe(2);
    unmount();
  });
});
