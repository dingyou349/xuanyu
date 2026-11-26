import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { predictiveMountClockFingerprint, usePredictiveMountClockRevision } from '../src/ai/predictiveMountClock';
import { pairComputationSignature } from '../src/ai/pairContext';

afterEach(() => vi.useRealTimers());

const keys = ['firdaria', 'planetaryages', 'keypoints', 'balbillus', 'triplicityrulers', 'yearsystem129',
  'decennials', 'lunationphase', 'persiandirected', 'zodialrelease', 'zodiacalrelease', 'agepoint',
  'distributions', 'ephemeris', 'prenatalsyzygy', 'returntimeline', 'extrareturns', 'planetaryarc',
  'prog', 'vedicprog', 'jaynesprog', 'primarydirect'];
const source = { id: 'test', params: { date: '1990-05-18', time: '16:30:00', zone: '+08:00', latitude: 39.9, longitude: 116.4,
  targetDate: '2028-01-01', targetDatetime: '2028-01-01 12:00:00' } };

describe('预测技法快照导出时钟', () => {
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
    const { result, rerender, unmount } = renderHook(({ selected }) => usePredictiveMountClockRevision(selected), {
      initialProps: { selected: ['planetaryages'] },
    });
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
