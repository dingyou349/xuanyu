import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTechniqueComputationCache, prepareSingleTechniqueResults, preparePairTechniqueResults, prepareSingleDirectedFigureResults } from '../src/ai/pairComputation';
import { buildSingleTechniqueContext, buildPairTechniqueContext, sourceSignature } from '../src/ai/pairContext';
import { huangjiCaseSourceKey } from '../src/platform/huangjiCase';
import { ApiError } from '../src/api';
import * as bridge from '../src/platform/tauriBridge';
import { syntheticAstrology } from './fixtures/syntheticNatalResponses';
import detailsReference from '../../rust/horosa-western/test-data/chart-details-v314.json';
import perfectionsReference from '../../rust/horosa-western/test-data/perfections-v314.json';

const chart = { id: 'one', name: '合成甲', kind: 'astrology',
  params: { date: '1990-05-18', time: '10:00:00', zone: '+08:00', latitude: 39.9, longitude: 116.4, gender: 'male' }, result: {} };
const { computeDirected } = vi.hoisted(() => ({ computeDirected: vi.fn() }));
vi.mock('../src/ai/directedFigureComputation', () => ({ computeDirectedFigureSnapshot: computeDirected }));
afterEach(() => vi.restoreAllMocks());

describe('技法实时计算', () => {
  it('慢技法未完成时，先发布其他技法的真实结果', async () => {
    let finishNatal!: (value: any) => void;
    let natalParams: any;
    const calculate = vi.fn((kind: string, params: any) => kind === 'astrology'
      ? new Promise(resolve => { natalParams = params; finishNatal = resolve; })
      : Promise.resolve({ kind, params, result: { marker: '较快结果' } }));
    const progress: any[] = [];
    const task = prepareSingleTechniqueResults(chart, ['natal', 'bazi'], { calculate, onProgress: result => progress.push(result) });
    await vi.waitFor(() => expect(progress.some(result => result.self.bazi?.status === 'ready')).toBe(true));
    expect(progress.at(-1).self.natal).toBeUndefined();
    expect(progress.at(-1).self.bazi.content).toContain('1990');
    finishNatal({ kind: 'astrology', params: natalParams, result: syntheticAstrology(natalParams) });
    const result = await task;
    expect(result.self.natal.status).toBe('ready');
    expect(result.self.bazi.status).toBe('ready');
    expect(progress[0].self.natal).toBeUndefined();
  });

  it('只复用同一盘同一技法的成功结果，参数变化后重新计算', async () => {
    const cache = createTechniqueComputationCache();
    vi.spyOn(bridge, 'invokeUniversalBackendRpc').mockImplementation(async (endpoint, body: any) => ({
      ResultCode: 0, Result: endpoint === 'astroextra/analysis' ? { almutem: { winner: 'Mars', totals: { Mars: 3 } } }
        : body.params.detailTable === 'perfections' ? { perfections: perfectionsReference.cases[0]!.expected }
        : detailsReference.cases[0]!.expected,
    }));
    const calculate = vi.fn(async (kind: string, params: any) => ({ kind, params, result: syntheticAstrology(params) }));
    const first = await prepareSingleTechniqueResults(chart, ['natal'], { calculate, cache });
    expect(first.self.natal?.status).toBe('ready');
    expect(first.self.natal?.partial).not.toBe(true);
    expect(first.self.natal?.content).toContain('Almuten 总主：火');
    const combined = await prepareSingleTechniqueResults(chart, ['natal', 'bazi'], { calculate, cache });
    expect(combined.self.natal?.content).toBe(first.self.natal?.content);
    expect(combined.self.bazi?.status).toBe('ready');
    expect(calculate.mock.calls.map(call => call[0])).toEqual(['astrology']);
    await prepareSingleTechniqueResults({ ...chart, params: { ...chart.params, date: '1991-05-18' } }, ['natal'], { calculate, cache });
    expect(calculate.mock.calls.map(call => call[0])).toEqual(['astrology', 'astrology']);
  });

  it('取消后的迟到结果既不发布也不进入缓存', async () => {
    const cache = createTechniqueComputationCache();
    const controller = new AbortController();
    let finish!: (value: any) => void;
    const calculate = vi.fn(() => new Promise(resolve => { finish = resolve; }));
    const progress = vi.fn();
    const task = prepareSingleTechniqueResults(chart, ['natal'], { calculate, cache, signal: controller.signal, onProgress: progress });
    await vi.waitFor(() => expect(finish).toBeTypeOf('function'));
    controller.abort();
    finish({ result: syntheticAstrology({ ...chart.params, lat: chart.params.latitude, lon: chart.params.longitude }) });
    await expect(task).rejects.toThrow('取消');
    expect(progress).not.toHaveBeenCalled();
    const retry = vi.fn(async (_kind, params) => ({ result: syntheticAstrology(params) }));
    await prepareSingleTechniqueResults(chart, ['natal'], { calculate: retry, cache });
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('未接自动重算的技法使用同源快照，拒绝其他盘和失效快照', async () => {
    const other = { ...chart, id: 'two', name: '合成乙', params: { ...chart.params, date: '1991-05-18' } };
    const saved = (source: typeof chart, content: string, invalidated = false) => ({
      module: 'wuzhao', version: 1 as const, content, createdAt: '',
      meta: { sourceSignature: sourceSignature(source) }, ...(invalidated ? { invalidated } : {}),
    });
    const snapshots = [saved(other, '乙的五兆盘'), saved(chart, '甲的五兆盘')];
    const computed = await prepareSingleTechniqueResults(chart, ['wuzhao']);
    expect(computed.self.wuzhao).toMatchObject({ status: 'missing', reason: 'unsupported' });
    const context = buildSingleTechniqueContext(chart, ['wuzhao'], { computed, snapshots });
    expect(context.layers[0]).toMatchObject({ status: 'ready' });
    expect(context.fullText).toContain('甲的五兆盘');
    expect(context.fullText).not.toContain('乙的五兆盘');
    const invalid = buildSingleTechniqueContext(chart, ['wuzhao'], { computed, snapshots: [saved(chart, '失效结果', true), saved(other, '乙的五兆盘')] });
    expect(invalid.layers[0]).toMatchObject({ status: 'missing' });
    expect(invalid.fullText).not.toContain('失效结果');
  });

  it('双盘仅在技法未接自动重算时分别取各自同源快照', async () => {
    const other = { ...chart, id: 'two', name: '合成乙', params: { ...chart.params, date: '1991-05-18' } };
    const saved = (source: typeof chart, content: string) => ({ module: 'wuzhao', version: 1 as const, content, createdAt: '',
      meta: { sourceSignature: sourceSignature(source) } });
    const computed = await preparePairTechniqueResults(chart, other, ['wuzhao']);
    const context = buildPairTechniqueContext(chart, other, ['wuzhao'], { computed, snapshots: [saved(other, '乙的五兆盘'), saved(chart, '甲的五兆盘')] });
    const mine = context.layers.find(layer => layer.key === 'technique:wuzhao')!;
    const theirs = context.layers.find(layer => layer.key === 'technique:wuzhao@partner')!;
    expect(mine).toMatchObject({ status: 'ready', content: '甲的五兆盘' });
    expect(theirs).toMatchObject({ status: 'ready', content: '乙的五兆盘' });
    const failed = { ...computed, self: { wuzhao: { status: 'missing' as const, content: '实际重算失败' } } };
    const failureContext = buildPairTechniqueContext(chart, other, ['wuzhao'], { computed: failed, snapshots: [saved(chart, '旧甲')] });
    expect(failureContext.layers.find(layer => layer.key === 'technique:wuzhao')).toMatchObject({ status: 'missing', content: '实际重算失败' });
  });

  it('后端明确返回未迁移时可以用同源快照，真实计算错误仍不能回退', async () => {
    const snapshots = [{ module: 'huangji', version: 1 as const, content: '同源皇极快照', createdAt: '',
      meta: { sourceSignature: sourceSignature(chart), huangjiSourceKey: huangjiCaseSourceKey(chart) } }];
    const unsupported = await prepareSingleTechniqueResults(chart, ['huangji'], {
      calculate: vi.fn().mockRejectedValue(new ApiError('尚未实现', 501, 'NOT_MIGRATED')),
    });
    expect(unsupported.self.huangji).toMatchObject({ status: 'missing', reason: 'unsupported' });
    expect(buildSingleTechniqueContext(chart, ['huangji'], { computed: unsupported, snapshots }).fullText).toContain('同源皇极快照');
    const failed = await prepareSingleTechniqueResults(chart, ['huangji'], {
      calculate: vi.fn().mockRejectedValue(new ApiError('计算失败', 500, 'ENGINE_ERROR')),
    });
    const context = buildSingleTechniqueContext(chart, ['huangji'], { computed: failed, snapshots });
    expect(context.layers[0]).toMatchObject({ status: 'missing' });
    expect(context.fullText).not.toContain('同源皇极快照');
  });

  it('星运技法也能逐项发布，慢结果不会阻挡快结果', async () => {
    let finish!: (value: string) => void;
    computeDirected.mockImplementation((_source, _params, key) => key === 'neroman'
      ? new Promise(resolve => { finish = resolve; }) : Promise.resolve('已完成的星运结果'));
    const progress: any[] = [];
    const task = prepareSingleDirectedFigureResults(chart, ['neroman', 'michon'], undefined, value => progress.push(value));
    await vi.waitFor(() => expect(progress.some(value => value.michon?.status === 'ready')).toBe(true));
    expect(progress.at(-1).neroman).toBeUndefined();
    finish('后完成的星运结果');
    const result = await task;
    expect(result.neroman.content).toBe('后完成的星运结果');
    expect(progress[0].neroman).toBeUndefined();
  });
});
