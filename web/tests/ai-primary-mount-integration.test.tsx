import { readFileSync } from 'node:fs';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTechniqueComputationCache, preparePairTechniqueResults, prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import { pairComputationSignature } from '../src/ai/pairContext';
import { useProgressionDateRevision } from '../src/ai/useProgressionDateRevision';
import { savePdCustomTerms } from '../src/direction/pdOriginalCustomTerms';
import { invokeAstroPredictiveNative } from '../src/direction/astroPredictiveNativeRpc';

vi.mock('../src/direction/astroPredictiveNativeRpc', () => ({ invokeAstroPredictiveNative: vi.fn() }));

const directOracle = JSON.parse(readFileSync('tests/fixtures/ai-primary-mount-v313-oracle.json', 'utf8'));
const chartOracle = JSON.parse(readFileSync('tests/fixtures/ai-primary-chart-mount-v313-oracle.json', 'utf8'));
const direct = directOracle.cases[0];
const chart = chartOracle.cases[0];
function sourceFor(item: any, key: string, omitHouse = false) {
  const { hsys, ...rest } = item.chartObj.params;
  const [date, time] = rest.birth.split(' ');
  return { id: item.id, name: item.id, params: { ...rest, ...(omitHouse ? {} : { hsys }), date, time }, settings: { [key]: { ...item.options } } };
}
function calculatedNatal(item: any, params: any) {
  return { params, result: { ...structuredClone(item.chartObj), params: { ...item.chartObj.params, date: params.date, time: params.time } } };
}

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(directOracle.frozenNow));
  vi.resetAllMocks();
});
afterEach(() => { vi.useRealTimers(); localStorage.clear(); });

describe('主限法命盘挂载接线', () => {
  it('表格从当前命盘重新计算，正文与参考样本一致', async () => {
    const source = sourceFor(direct, 'primarydirect');
    const calculate = vi.fn(async (_kind: string, params: any) => calculatedNatal(direct, params));
    vi.mocked(invokeAstroPredictiveNative).mockResolvedValue({ pd: structuredClone(direct.rows) });
    const result = await prepareSingleTechniqueResults(source, ['primarydirect'], { calculate });
    expect(result.self.primarydirect?.status).toBe('ready');
    expect(result.self.primarydirect?.content).toBe(direct.expected);
    expect(calculate).toHaveBeenCalledTimes(1);
    expect(vi.mocked(invokeAstroPredictiveNative).mock.calls[0]?.[1]).toMatchObject({ method: 'primary_direction', params: { date: '1990/01/01', hsys: 0 } });
  });

  it('主限法盘沿用本命的默认宫制，不把本命盘充当外圈', async () => {
    const source = sourceFor(chart, 'primarydirchart', true);
    const calculate = vi.fn(async (_kind: string, params: any) => calculatedNatal(chart, params));
    vi.mocked(invokeAstroPredictiveNative).mockResolvedValue(structuredClone(chart.dirChart));
    const result = await prepareSingleTechniqueResults(source, ['primarydirchart'], { calculate });
    expect(result.self.primarydirchart?.status).toBe('ready');
    expect(result.self.primarydirchart?.content).toBe(chart.expected);
    expect(calculate.mock.calls[0]?.[1].hsys).toBe(1);
    expect(vi.mocked(invokeAstroPredictiveNative).mock.calls[0]?.[1]).toMatchObject({ method: 'primary_directed_chart', params: { hsys: 1, datetime: chart.referenceRequest.datetime } });
  });

  it('双盘分别传入各自的出生资料和技法设置', async () => {
    const self = sourceFor(direct, 'primarydirect');
    const partner = sourceFor(chart, 'primarydirect');
    self.settings.primarydirect.pdYears = 50;
    partner.settings.primarydirect.pdYears = 75;
    const calculate = vi.fn(async (_kind: string, params: any) => calculatedNatal(params.date.startsWith('1990') ? direct : chart, params));
    vi.mocked(invokeAstroPredictiveNative).mockResolvedValue({ pd: structuredClone(direct.rows) });
    const result = await preparePairTechniqueResults(self, partner, ['primarydirect'], { calculate });
    expect(result.self.primarydirect?.status).toBe('ready');
    expect(result.partner.primarydirect?.status).toBe('ready');
    expect(calculate).toHaveBeenCalledTimes(2);
    const requests = vi.mocked(invokeAstroPredictiveNative).mock.calls.map(call => (call[1] as any).params);
    expect(requests).toEqual(expect.arrayContaining([
      expect.objectContaining({ date: '1990/01/01', pdYears: 50 }),
      expect.objectContaining({ date: '2000/01/01', pdYears: 75 }),
    ]));
  });

  it('同一命主的主限表和外圈盘共用真实本命请求', async () => {
    const source = sourceFor(chart, 'primarydirchart');
    const calculate = vi.fn(async (_kind: string, params: any) => calculatedNatal(chart, params));
    vi.mocked(invokeAstroPredictiveNative).mockImplementation(async (_endpoint: string, request: any) =>
      request.method === 'primary_direction' ? { pd: [] } : structuredClone(chart.dirChart));
    const result = await prepareSingleTechniqueResults(source, ['primarydirect', 'primarydirchart'], { calculate });
    expect(result.self.primarydirect?.status).toBe('ready');
    expect(result.self.primarydirchart?.status).toBe('ready');
    expect(calculate).toHaveBeenCalledTimes(1);
    expect(vi.mocked(invokeAstroPredictiveNative)).toHaveBeenCalledTimes(2);
  });

  it('技法设置改变本命宫制时明确拒绝复用该本命盘', async () => {
    const source = sourceFor(chart, 'primarydirect');
    source.settings.primarydirect.hsys = 0;
    const calculate = vi.fn(async (_kind: string, params: any) => calculatedNatal(chart, params));
    const result = await prepareSingleTechniqueResults(source, ['primarydirect'], { calculate });
    expect(result.self.primarydirect?.status).toBe('missing');
    expect(result.self.primarydirect?.content).toMatch(/分宫制.*不一致/);
    expect(invokeAstroPredictiveNative).not.toHaveBeenCalled();
  });

  it('新设置和分钟变化使缓存失效；取消的结果不进入缓存', async () => {
    const source = sourceFor(direct, 'primarydirect');
    const cache = createTechniqueComputationCache();
    const calculate = vi.fn(async (_kind: string, params: any) => calculatedNatal(direct, params));
    vi.mocked(invokeAstroPredictiveNative).mockResolvedValue({ pd: structuredClone(direct.rows) });
    await prepareSingleTechniqueResults(source, ['primarydirect'], { calculate, cache });
    await prepareSingleTechniqueResults(source, ['primarydirect'], { calculate, cache });
    expect(calculate).toHaveBeenCalledTimes(1);
    source.settings.primarydirect.pdYears = 55;
    await prepareSingleTechniqueResults(source, ['primarydirect'], { calculate, cache });
    expect(calculate).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(60_000);
    await prepareSingleTechniqueResults(source, ['primarydirect'], { calculate, cache });
    expect(calculate).toHaveBeenCalledTimes(3);
    source.settings.primarydirect.pdYears = 56;
    let release!: (value: any) => void;
    vi.mocked(invokeAstroPredictiveNative).mockImplementationOnce(() => new Promise(resolve => { release = resolve; }));
    const controller = new AbortController();
    const pending = prepareSingleTechniqueResults(source, ['primarydirect'], { calculate, cache, signal: controller.signal });
    await vi.waitFor(() => expect(release).toBeTypeOf('function'));
    controller.abort();
    release({ pd: structuredClone(direct.rows) });
    await expect(pending).rejects.toThrow(/取消/);
    await prepareSingleTechniqueResults(source, ['primarydirect'], { calculate, cache });
    expect(calculate).toHaveBeenCalledTimes(5);
  });

  it('导出分钟及同页自定义界表修改通知界面并更新签名', () => {
    const source = sourceFor(direct, 'primarydirect');
    source.settings.primarydirect = { termsVariant: 4, pdFramework: 'bounds' };
    const day = Array.from({ length: 12 }, () => [['jupiter', 6], ['venus', 6], ['mercury', 6], ['mars', 6], ['saturn', 6]]);
    savePdCustomTerms({ day, night: null });
    const { result, unmount } = renderHook(() => useProgressionDateRevision(source, null, ['primarydirect']));
    const initial = pairComputationSignature(source, null, ['primarydirect']);
    day[0] = [['jupiter', 5], ['venus', 7], ['mercury', 6], ['mars', 6], ['saturn', 6]];
    act(() => savePdCustomTerms({ day, night: null }));
    expect(result.current).toBeGreaterThan(0);
    expect(pairComputationSignature(source, null, ['primarydirect'])).not.toBe(initial);
    const revision = result.current;
    act(() => vi.advanceTimersByTime(60_100));
    expect(result.current).toBeGreaterThan(revision);
    unmount();
  });
});
