import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTechniqueComputationCache, prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import { pairComputationSignature } from '../src/ai/pairContext';
import { useProgressionDateRevision } from '../src/ai/useProgressionDateRevision';
import { QIZHENG_DISPLAY_KEY, writeQizhengDisplay } from '../src/renderers/qizheng/qizhengDisplayStore';
import calculatedChart from './fixtures/ai-guolao-full-chart-synthetic.json';

const source = { id: 'display-synthetic', kind: 'astrology', params: {
  date: '1990-07-15', time: '12:00:00', zone: '+08:00', latitude: 39.9,
  longitude: 116.4, gender: 1, doubingSu28: 2, guolaoLifeMode: 'asc',
} };

function chart() {
  const result = structuredClone(calculatedChart);
  for (const [id, position] of [['Sun', 0], ['Moon', 89]] as const) {
    const object = result.chart.objects.find(item => item.id === id)!;
    object.lon = position;
    object.ra = position;
  }
  return result;
}

function aspectSection(text: string) {
  return text.split('[相位]\n')[1]?.split('\n\n[')[0] || '';
}

beforeEach(() => {
  localStorage.removeItem(QIZHENG_DISPLAY_KEY);
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-10T04:00:10Z'));
});
afterEach(() => {
  vi.useRealTimers();
  localStorage.removeItem(QIZHENG_DISPLAY_KEY);
});

describe('果老自动挂载继承七政显示偏好', () => {
  it('沿用相位、容许度和隐藏星，设置变化后同一分钟不能复用旧正文', async () => {
    const cache = createTechniqueComputationCache();
    const calculate = vi.fn(async () => ({ result: chart() }));
    writeQizhengDisplay({ aspects: ['刑'], aspectOrbs: { 刑: 2 }, hiddenPlanets: [] });
    const first = await prepareSingleTechniqueResults(source, ['qizheng'], { calculate, cache });
    expect(first.self.qizheng?.status).toBe('ready');
    expect(aspectSection(first.self.qizheng!.content)).toContain('| 日 | 刑 90° | 月 |');
    expect(aspectSection(first.self.qizheng!.content)).not.toMatch(/\| (?:會|衝|合|半合) /);

    writeQizhengDisplay({ aspects: ['刑'], aspectOrbs: { 刑: 0 }, hiddenPlanets: [] });
    expect(pairComputationSignature(source, null, ['qizheng'])).not.toBe(first.signature);
    const second = await prepareSingleTechniqueResults(source, ['qizheng'], { calculate, cache });
    expect(aspectSection(second.self.qizheng!.content)).not.toContain('| 日 | 刑 90° | 月 |');
    expect(calculate).toHaveBeenCalledTimes(4);

    writeQizhengDisplay({ aspects: ['刑'], aspectOrbs: { 刑: 2 }, hiddenPlanets: ['月'] });
    const hidden = await prepareSingleTechniqueResults(source, ['qizheng'], { calculate, cache });
    expect(aspectSection(hidden.self.qizheng!.content)).not.toMatch(/\| 月 \|/);

    writeQizhengDisplay({ aspects: [], aspectOrbs: {}, hiddenPlanets: [] });
    const none = await prepareSingleTechniqueResults(source, ['qizheng'], { calculate, cache });
    expect(aspectSection(none.self.qizheng!.content)).toBe('无');

    const explicit = { ...source, settings: { qizhengkin: { aspects: ['刑'], aspectOrbs: { 刑: 2 } } } };
    const fromRecord = await prepareSingleTechniqueResults(explicit, ['qizheng'], { calculate, cache });
    expect(aspectSection(fromRecord.self.qizheng!.content)).toContain('| 日 | 刑 90° | 月 |');
  });

  it('七政设置变化通知仅刷新选中果老的预览，跨窗口存储变化亦可触发', () => {
    const guolao = renderHook(() => useProgressionDateRevision(source, null, ['guolao']));
    const unrelated = renderHook(() => useProgressionDateRevision(source, null, ['natal']));
    const before = guolao.result.current;
    act(() => writeQizhengDisplay({ aspects: ['刑'], aspectOrbs: {}, hiddenPlanets: ['月'] }));
    expect(guolao.result.current).toBeGreaterThan(before);
    expect(unrelated.result.current).toBe(0);
    const after = guolao.result.current;
    act(() => window.dispatchEvent(new StorageEvent('storage', { key: QIZHENG_DISPLAY_KEY })));
    expect(guolao.result.current).toBeGreaterThan(after);
    expect(unrelated.result.current).toBe(0);
    guolao.unmount();
    unrelated.unmount();
  });
});
