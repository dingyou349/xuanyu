import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createTechniqueComputationCache, sourceParams } from '../src/ai/pairComputation';
import { pairComputationSignature } from '../src/ai/pairContext';
import { useProgressionDateRevision } from '../src/ai/useProgressionDateRevision';
import { GLOBAL_SETTINGS_EVENT } from '../src/shell/globalSettings';

const source = { id: 'synthetic', params: { date: '2000-01-01', time: '23:30:00', zone: '+08:00', latitude: 39.9, longitude: 116.4 } };
afterEach(() => localStorage.removeItem('globalSetup'));

describe('本命挂载换日设置', () => {
  it.each(['astrology', 'india'])('%s 按分项、档案、全局顺序选择设置，并保留显式关闭', kind => {
    localStorage.setItem('globalSetup', JSON.stringify({ dayBoundary: 'after23', lateZiHourMode: 'nextDay' }));
    expect(sourceParams(source, kind)).toMatchObject({ after23NewDay: 1, lateZiHourUseNextDay: 1 });
    const saved = { ...source, params: { ...source.params, lateZiHourUseNextDay: 1 },
      settings: { after23NewDay: false, [kind]: { after23NewDay: '', lateZiHourUseNextDay: null } } };
    expect(sourceParams(saved, kind)).toMatchObject({ after23NewDay: 0, lateZiHourUseNextDay: 1 });
    expect(sourceParams({ ...saved, settings: { [kind]: { after23NewDay: false, lateZiHourUseNextDay: false } } }, kind))
      .toMatchObject({ after23NewDay: 0, lateZiHourUseNextDay: 0 });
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
