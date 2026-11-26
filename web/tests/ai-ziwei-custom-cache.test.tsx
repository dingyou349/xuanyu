import { afterEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { createTechniqueComputationCache, prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import { pairComputationSignature } from '../src/ai/pairContext';
import { useProgressionDateRevision } from '../src/ai/useProgressionDateRevision';
import { syntheticZiweiContract } from './fixtures/syntheticZiweiContract';
import { saveBrightnessCustomToStorage } from '../src/renderers/ziwei/ziweiDisplayOverrides';

const source = { id: 'ziwei-custom', params: { date: '1990-05-18', time: '10:00:00', zone: '+08:00',
  latitude: 31.2, longitude: 121.5, gender: 'male', timeAlg: 1 },
  settings: { ziwei: { sihuaSchool: 'custom', brightnessSource: 'custom' } } };
const table = (grade: string) => ({ 紫微: Object.fromEntries('子丑寅卯辰巳午未申酉戌亥'.split('').map(zhi => [zhi, grade])) });
afterEach(() => localStorage.clear());

describe('紫微本机自定义表的挂载缓存', () => {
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
