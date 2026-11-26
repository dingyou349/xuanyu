import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTechniqueComputationCache, prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import { pairComputationSignature } from '../src/ai/pairContext';
import { useProgressionDateRevision } from '../src/ai/useProgressionDateRevision';
import calculatedChart from './fixtures/ai-guolao-full-chart-synthetic.json';

const source = { id: 'clock-synthetic', kind: 'astrology', params: {
  date: '1990-07-15', time: '12:00:00', zone: '+08:00', latitude: 39.9,
  longitude: 116.4, gender: 1, doubingSu28: 2, guolaoLifeMode: 'asc',
} };

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-10T04:00:10Z'));
});
afterEach(() => { vi.useRealTimers(); localStorage.clear(); });

describe('果老自动挂载时钟', () => {
  it.each(['qizheng', 'guolao'])('分钟变化后 %s 重新计算，不能复用旧的限法时刻', async key => {
    const cache = createTechniqueComputationCache();
    const calculate = vi.fn(async () => ({ result: structuredClone(calculatedChart) }));
    const first = await prepareSingleTechniqueResults(source, [key], { calculate, cache });
    expect(first.self[key]?.status, first.self[key]?.content).toBe('ready');
    expect(first.self[key]?.sourceNote).toContain('基准时刻：2026-11-10 12:00:10');
    expect(calculate).toHaveBeenNthCalledWith(2, 'guolao-full',
      expect.objectContaining({ date: '2026-11-10', time: '12:00:10', zone: '+08:00' }), undefined);
    const sameMinute = await prepareSingleTechniqueResults(source, [key], { calculate, cache });
    expect(sameMinute.self[key]?.content).toBe(first.self[key]?.content);
    expect(sameMinute.self[key]?.sourceNote).toBe(first.self[key]?.sourceNote);
    // Each fresh snapshot calculates one natal chart and one current transit chart.
    expect(calculate).toHaveBeenCalledTimes(2);
    vi.setSystemTime(new Date('2026-11-10T04:01:10Z'));
    expect(pairComputationSignature(source, null, [key])).not.toBe(first.signature);
    const next = await prepareSingleTechniqueResults(source, [key], { calculate, cache });
    expect(next.self[key]?.status, next.self[key]?.content).toBe('ready');
    expect(next.self[key]?.sourceNote).toContain('基准时刻：2026-11-10 12:01:10');
    expect(calculate).toHaveBeenCalledTimes(4);
    expect(calculate).toHaveBeenNthCalledWith(4, 'guolao-full',
      expect.objectContaining({ date: '2026-11-10', time: '12:01:10', zone: '+08:00' }), undefined);
  });

  it('界面在分钟到来和后台恢复时刷新，其他技法不随此时钟失效', () => {
    const { result, unmount } = renderHook(() => useProgressionDateRevision(source, null, ['qizheng']));
    const unrelated = pairComputationSignature(source, null, ['natal']);
    act(() => vi.advanceTimersByTime(50_100));
    expect(result.current).toBeGreaterThan(0);
    expect(pairComputationSignature(source, null, ['natal'])).toBe(unrelated);
    const revision = result.current;
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    expect(result.current).toBeGreaterThan(revision);
    unmount();
  });
});
