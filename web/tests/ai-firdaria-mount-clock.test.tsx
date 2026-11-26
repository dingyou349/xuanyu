import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { firdariaMountClockFingerprint, useFirdariaMountClockRevision } from '../src/ai/firdariaMountClock';

afterEach(() => vi.useRealTimers());

describe('法达挂载时钟', () => {
  it('仅法达包含当前导出分钟，并在分钟变化时使缓存身份失效', () => {
    const start = new Date(2026, 3, 1, 12, 0, 1).getTime();
    expect(firdariaMountClockFingerprint(['bazi'], start)).toBe('');
    expect(firdariaMountClockFingerprint(['firdaria'], start)).toBe(firdariaMountClockFingerprint(['firdaria'], start + 30_000));
    expect(firdariaMountClockFingerprint(['firdaria'], start)).not.toBe(firdariaMountClockFingerprint(['firdaria'], start + 60_000));
  });

  it('只有选中法达时每分钟唤醒挂载，并在取消选择后停止', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 3, 1, 12, 0, 10));
    const { result, rerender, unmount } = renderHook(({ keys }) => useFirdariaMountClockRevision(keys), {
      initialProps: { keys: ['firdaria'] },
    });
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
