import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTechniqueComputationCache, prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import oracle from './fixtures/ai-planetary-ages-automatic-v3132-oracle.json';
import pcFixture from '../../pc-contract/fixtures/complete-natal.json';

afterEach(() => vi.useRealTimers());

// The reference timing oracle intentionally supplies only seven synthetic
// planets; add synthetic geometry so the real natal identity gate can run.
// Planetary Ages consumes those seven original positions, not these angles or
// house cusps, so its reference text and birth metadata remain unchanged.
function completeSyntheticChart(record: any) {
  const result = structuredClone(record);
  result.chart.geo = { lat: result.params.lat, lon: result.params.lon };
  result.chart.objects.push({ id: 'Asc', lon: 0 }, { id: 'MC', lon: 90 });
  result.chart.houses = Array.from({ length: 12 }, (_, index) => ({ id: `House${index + 1}`, lon: index * 30 }));
  return result;
}

describe('行星年龄自动挂载与星阙原版完整正文', () => {
  it.each(oracle.cases)('$id：本命、年龄界限、当前时点与四档年表', async ({ source, chart, frozenLocal, expected }) => {
    vi.useFakeTimers();
    const [year, month, day, hour, minute, second] = frozenLocal.split(/[- :]/).map(Number);
    const now = new Date(year, month - 1, day, hour, minute, second);
    vi.setSystemTime(now);
    // This original helper compares the frozen local clock to birth in its
    // declared zone, so the same wall time has a different absolute instant
    // on hosts in different zones. Adapt that one line only.
    const birthMs = Date.parse(`${source.params.date}T${source.params.time}${source.params.zone}`);
    const age = (now.getTime() - birthMs) / (365.2425 * 24 * 3600 * 1000);
    const localExpected = expected.replace(/^盘主当前年龄：.*$/m, `盘主当前年龄：${Math.round(age * 100) / 100} 岁`);
    const calculate = vi.fn(async () => ({ params: source.params, result: completeSyntheticChart(chart) }));
    const mounted = await prepareSingleTechniqueResults(source, ['planetaryages'], { calculate });
    expect(calculate).toHaveBeenCalledTimes(1);
    expect(mounted.self.planetaryages?.status).toBe('ready');
    expect(mounted.self.planetaryages?.content).toBe(localExpected);
  });

  it('跨分钟再次挂载时刷新当前时点', async () => {
    vi.useFakeTimers();
    const { source, chart } = oracle.cases[0];
    const calculate = vi.fn(async () => ({ params: source.params, result: completeSyntheticChart(chart) }));
    const cache = createTechniqueComputationCache();
    vi.setSystemTime(new Date(2026, 3, 1, 12, 0));
    const first = await prepareSingleTechniqueResults(source, ['planetaryages'], { calculate, cache });
    expect(first.self.planetaryages?.content).toContain('导出时刻：2026-04-01 12:00');
    vi.setSystemTime(new Date(2026, 3, 1, 12, 1));
    const second = await prepareSingleTechniqueResults(source, ['planetaryages'], { calculate, cache });
    expect(second.self.planetaryages?.content).toContain('导出时刻：2026-04-01 12:01');
  });

  it('缓存不能跨过生日沿用旧的主管星', async () => {
    vi.useFakeTimers();
    const { source, chart } = oracle.cases.find(item => item.id === 'at-forty-one')!;
    const calculate = vi.fn(async () => ({ params: source.params, result: completeSyntheticChart(chart) }));
    const cache = createTechniqueComputationCache();
    vi.setSystemTime(new Date(2026, 5, 15, 11, 59));
    const before = await prepareSingleTechniqueResults(source, ['planetaryages'], { calculate, cache });
    expect(before.self.planetaryages?.content).toContain('当前主政：日（22-41岁）');
    vi.setSystemTime(new Date(2026, 5, 15, 12, 0));
    const after = await prepareSingleTechniqueResults(source, ['planetaryages'], { calculate, cache });
    expect(after.self.planetaryages?.content).toContain('当前主政：火（41-56岁）');
  });

  it.each(['keypoints', 'balbillus', 'triplicityrulers', 'yearsystem129', 'decennials', 'lunationphase', 'persiandirected'])(
    '%s 的导出时刻跨分钟刷新', async key => {
      vi.useFakeTimers();
      const source = { id: 'clock-probe', params: { date: '2000-01-01', time: '12:34:56', zone: '+08:00', latitude: 26 + 4 / 60, longitude: 119 + 19 / 60 } };
      const calculate = vi.fn(async () => ({ params: source.params, result: structuredClone(pcFixture.result.primary.response.Result) }));
      const cache = createTechniqueComputationCache();
      vi.setSystemTime(new Date(2026, 3, 1, 12, 0));
      const first = await prepareSingleTechniqueResults(source, [key], { calculate, cache });
      expect(first.self[key]?.status).toBe('ready');
      expect(first.self[key]?.content).toContain('导出时刻：2026-04-01 12:00');
      vi.setSystemTime(new Date(2026, 3, 1, 12, 1));
      const second = await prepareSingleTechniqueResults(source, [key], { calculate, cache });
      expect(second.self[key]?.content).toContain('导出时刻：2026-04-01 12:01');
    },
  );
});
