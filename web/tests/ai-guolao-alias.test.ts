import { afterEach, describe, expect, it, vi } from 'vitest';
import { prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import calculatedChart from './fixtures/ai-guolao-full-chart-synthetic.json';

afterEach(() => vi.useRealTimers());

describe('果老挂载别名', () => {
  it('从两个有效键选择时都计算同一份本命果老上下文', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('1997-07-15T04:00:00Z'));
    const source = { id: 'synthetic', kind: 'astrology', params: {
      date: '1990-07-15', time: '12:00:00', zone: '+08:00',
      latitude: 39.9, longitude: 116.4, gender: 1, doubingSu28: 2, guolaoLifeMode: 'asc',
    } };
    const transitChart = structuredClone(calculatedChart);
    transitChart.params.birth = '1997-07-15 12:00:00';
    const calculate = vi.fn(async (_kind: string, input: Record<string, unknown>, _signal?: AbortSignal) =>
      ({ result: input.date === '1997-07-15' ? transitChart : calculatedChart }));
    const qizheng = await prepareSingleTechniqueResults(source, ['qizheng'], { calculate });
    const guolao = await prepareSingleTechniqueResults(source, ['guolao'], { calculate });
    expect(qizheng.self.qizheng?.status).toBe('ready');
    expect(guolao.self.guolao?.status).toBe('ready');
    expect(guolao.self.guolao?.content).toBe(qizheng.self.qizheng?.content);
    expect(calculate.mock.calls.map(([kind, input]) => [kind, input.date, input.time])).toEqual([
      ['guolao-full', '1990-07-15', '12:00:00'], ['guolao-full', '1997-07-15', '12:00:00'],
      ['guolao-full', '1990-07-15', '12:00:00'], ['guolao-full', '1997-07-15', '12:00:00'],
    ]);
  });
});
