/** Capability suite; original regression sections are tracked in scripts/test-maintenance/suite-migrations.json. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { createTechniqueComputationCache, prepareSingleTechniqueResults } from "../src/ai/pairComputation";
import pcFixture from "../../pc-contract/fixtures/complete-natal.json";
import oracle from "./fixtures/ai-firdaria-mount-v3132-oracle.json";

describe("ai-automatic-firdaria-quality", () => {
const source = {
  id: 'firdaria-source',
  params: { date: '2000-01-01', time: '12:34:56', zone: '+08:00', latitude: 26 + 4 / 60, longitude: 119 + 19 / 60 },
};
const astro = pcFixture.result.primary.response.Result;
const calculate = (result: unknown) => async () => ({ result });

afterEach(() => vi.useRealTimers());

describe('法达自动挂载结果质量', () => {
  it('完整法达来自本命回包，缺期、缺子期或错误时期不能作为真实结果', async () => {
    expect((await prepareSingleTechniqueResults(source, ['firdaria'], { calculate: calculate(astro) })).self.firdaria?.status).toBe('ready');
    const noPeriods = structuredClone(astro) as any;
    noPeriods.predictives.firdaria = [{}];
    const missingSubs = structuredClone(astro) as any;
    missingSubs.predictives.firdaria[0].subDirect = [];
    const wrongBirth = structuredClone(astro) as any;
    wrongBirth.predictives.firdaria[0].subDirect[0].date = '1990-01-01';
    const wrongDuration = structuredClone(astro) as any;
    wrongDuration.predictives.firdaria[0].subDirect[2].date = '2002-11-24';
    for (const result of [noPeriods, missingSubs, wrongBirth, wrongDuration]) {
      const actual = await prepareSingleTechniqueResults(source, ['firdaria'], { calculate: calculate(result) });
      expect(actual.self.firdaria?.status).toBe('missing');
    }
  });

  it('跨分钟再次挂载时，当前时点不能沿用缓存中的旧时刻', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 3, 1, 12, 0, 0));
    const cache = createTechniqueComputationCache();
    const first = await prepareSingleTechniqueResults(source, ['firdaria'], { calculate: calculate(astro), cache });
    expect(first.self.firdaria?.content).toContain('导出时刻：2026-04-01 12:00');
    vi.setSystemTime(new Date(2026, 3, 1, 12, 2, 0));
    const second = await prepareSingleTechniqueResults(source, ['firdaria'], { calculate: calculate(astro), cache });
    expect(second.self.firdaria?.content).toContain('导出时刻：2026-04-01 12:02');
  });
});
});

describe("ai-firdaria-automatic-original", () => {
afterEach(() => vi.useRealTimers());

describe('法达自动挂载与星阙原版完整正文', () => {
  it.each(oracle.cases)('$id：原版昼夜、时期日期与当前时点', async ({ source, chart, frozenNow, expected }) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(frozenNow));
    // The source prints the host's local clock. Only that line needs adapting
    // from the UTC-generated golden; the frozen instant and age stay fixed.
    const now = new Date(frozenNow);
    const pad = (value: number) => String(value).padStart(2, '0');
    const localClock = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
    const localExpected = expected.replace(/^导出时刻：.*$/m, `导出时刻：${localClock}`);
    const calculate = vi.fn(async () => ({ result: structuredClone(chart) }));
    const mounted = await prepareSingleTechniqueResults(source, ['firdaria'], { calculate });
    expect(calculate).toHaveBeenCalledTimes(1);
    expect(mounted.self.firdaria?.status).toBe('ready');
    expect(mounted.self.firdaria?.content).toBe(localExpected);
  });
});
});
