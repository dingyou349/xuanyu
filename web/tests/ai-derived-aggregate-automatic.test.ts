import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fakes = vi.hoisted(() => ({
  divisional: vi.fn(), transformed: vi.fn(), relocation: vi.fn(), auxiliary: vi.fn(),
}));
vi.mock('../src/ai/auxiliaryLabMountComputation', async importOriginal => ({
  ...await importOriginal<typeof import('../src/ai/auxiliaryLabMountComputation')>(),
  computeAuxiliaryLabMount: fakes.auxiliary,
}));
vi.mock('../src/ai/divisionalMountComputation', async importOriginal => ({
  ...await importOriginal<typeof import('../src/ai/divisionalMountComputation')>(),
  computeDivisionalMount: fakes.divisional,
}));
vi.mock('../src/ai/transformedMountComputation', async importOriginal => ({
  ...await importOriginal<typeof import('../src/ai/transformedMountComputation')>(),
  computeTransformedMount: fakes.transformed,
}));
vi.mock('../src/ai/relocationMountComputation', async importOriginal => ({
  ...await importOriginal<typeof import('../src/ai/relocationMountComputation')>(),
  computeRelocationMountResult: fakes.relocation,
}));

import { prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import { buildPairTechniqueContext, buildSingleTechniqueContext, pairComputationSignature } from '../src/ai/pairContext';
import { sourceSignature } from '../src/ai/sourceIdentity';
import { act, renderHook } from '@testing-library/react';
import { useProgressionDateRevision } from '../src/ai/useProgressionDateRevision';
import { saveDraconicHouseMode } from '../src/direction/draconicHouseSettings';
import { orchestrationCandidates } from '../src/ai/orchestrationContext';
import { relocationExtrasFingerprint } from '../src/ai/relocationSettings';
import { saveZodiacSettings } from '../src/renderers/auxiliary/zodiac/zodiacSettings';
import { buildAiSendContext } from '../src/ai/aiSendContext';
import { DEFAULT_ADVANCED_SETTINGS } from '../src/ai/aiWorkspaceStore';
import type { MountBudgetSource } from '../src/ai/mountBudget';

const source = { id: 'aggregate-a', name: '合成甲', kind: 'astrology', params: {
  date: '1990-05-18', time: '10:00:00', zone: '+08:00', latitude: 30, longitude: 120,
}, result: {} };
const partner = { ...source, id: 'aggregate-b', name: '合成乙', params: { ...source.params, date: '2001-02-03' } };
const calculate = vi.fn(async (kind: string, params: any) => ({ kind, params, result: { chart: {} } }));
const keys = ['astrochart_like', 'hellenastro', 'dwadasamsa', 'harmonic', 'draconic', 'relocation', 'transformchart', 'zodiacsystems'];

function sentSource(context: { fullText: string; budgetSource?: MountBudgetSource }) {
  return buildAiSendContext({
    userPrompt: '核对派生盘', techniqueText: context.fullText, techniqueSource: context.budgetSource,
    materials: [], conversationMessages: [], template: null, settings: DEFAULT_ADVANCED_SETTINGS,
  }).sourceText;
}

beforeEach(() => {
  localStorage.clear(); calculate.mockClear();
  fakes.divisional.mockReset().mockImplementation(async (_source, _params, key) => `真实计算：${key}`);
  fakes.transformed.mockReset().mockImplementation(async (_source, _params, key) => `真实计算：${key}`);
  fakes.auxiliary.mockReset().mockImplementation(async (_source, _params, key) => `真实计算：${key}`);
  fakes.relocation.mockReset().mockRejectedValue(Error('重置盘未提供完整有效目标地点经纬度'));
});
afterEach(() => vi.restoreAllMocks());

describe('派生盘汇总的自动挂载', () => {
  it('仅选择汇总时计算同源分盘，缺目标的重置盘明确标为未提供', async () => {
    const result = await prepareSingleTechniqueResults(source, ['astrochart_like'], { calculate });
    const aggregate = result.self.astrochart_like!;
    expect(aggregate.status).toBe('missing');
    for (const name of ['hellenastro', 'dwadasamsa', 'harmonic', 'draconic', 'transformchart', 'zodiacsystems']) expect(aggregate.content).toContain(`真实计算：${name}`);
    expect(aggregate.detail).toContain('已取得 6/7 项');
    expect(aggregate.detail).toContain('重置盘未提供完整有效目标地点经纬度');
    expect(Object.keys(result.self)).toEqual(['astrochart_like']);
  });

  it('同时选择汇总与单项时只计算一次，目标可用后汇总完整', async () => {
    fakes.relocation.mockResolvedValue({ content: '真实计算：relocation', complete: true });
    const result = await prepareSingleTechniqueResults(source, keys, { calculate });
    expect(result.self.astrochart_like?.status).toBe('ready');
    expect(result.self.astrochart_like?.content).toContain('真实计算：relocation');
    expect(fakes.divisional).toHaveBeenCalledTimes(2);
    expect(fakes.transformed).toHaveBeenCalledTimes(2);
    expect(fakes.auxiliary).toHaveBeenCalledTimes(2);
    expect(fakes.relocation).toHaveBeenCalledTimes(1);
  });

  it('部分汇总既保留可用结果给 AI，也明确提示尚有缺失', async () => {
    const selected = ['astrochart_like'];
    const computed = await prepareSingleTechniqueResults(source, selected, { calculate });
    const context = buildSingleTechniqueContext(source, selected, { computed, snapshots: [] });
    expect(context.layers[0]?.partial).toBe(true);
    expect(context.techniquesUsed).toHaveLength(1);
    expect(context.missingTechniques).toHaveLength(1);
    expect(context.fullText).toContain('真实计算：hellenastro');
    expect(context.layers[0]?.content).not.toContain('重置盘未提供完整有效目标地点经纬度');
    expect(context.layers[0]?.detail).toContain('重置盘未提供完整有效目标地点经纬度');
    expect(sentSource(context)).toContain('已取得 6/7 项。未提供：重置盘');
    const orchestrated = orchestrationCandidates({ chart: source, partner: null, keys: selected, computed: null,
      singleComputed: computed, singleKeys: selected, snapshots: [] });
    expect(orchestrated.candidates[0]?.context).toContain('真实计算：hellenastro');
    expect(orchestrated.unavailable).toEqual([]);

    const pairComputed = { ...computed, signature: pairComputationSignature(source, partner, selected), partner: computed.self };
    const pair = buildPairTechniqueContext(source, partner, selected, { computed: pairComputed, snapshots: [], budgetChars: 60000 });
    expect(pair.layers.filter(layer => layer.key.startsWith('technique:')).every(layer => layer.partial)).toBe(true);
    expect(pair.techniquesUsed).toHaveLength(2);
    expect(pair.missingTechniques).toHaveLength(2);
    expect(sentSource(pair).match(/已取得 6\/7 项。未提供：重置盘/g)).toHaveLength(2);
  });

  it('所有分盘都未取得时不作为可用上下文', async () => {
    fakes.divisional.mockRejectedValue(new Error('无结果'));
    fakes.transformed.mockRejectedValue(new Error('无结果'));
    fakes.auxiliary.mockRejectedValue(new Error('无结果'));
    const selected = ['astrochart_like'];
    const computed = await prepareSingleTechniqueResults(source, selected, { calculate });
    const context = buildSingleTechniqueContext(source, selected, { computed, snapshots: [] });
    expect(context.layers[0]?.partial).not.toBe(true);
    expect(context.techniquesUsed).toHaveLength(0);
    expect(context.missingTechniques).toHaveLength(1);
    expect(context.layers[0]?.content).toBe('');
    expect(sentSource(context)).toContain('已取得 0/7 项。未提供：十三分盘');
    const orchestrated = orchestrationCandidates({ chart: source, partner: null, keys: selected, computed: null,
      singleComputed: computed, singleKeys: selected, snapshots: [] });
    expect(orchestrated.candidates).toHaveLength(0);
    expect(orchestrated.unavailable).toHaveLength(1);
  });

  it('同源页面快照优先，其他案例快照不覆盖自动计算', () => {
    const keys = ['astrochart_like'];
    const computed = { signature: pairComputationSignature(source, null, keys), self: {
      astrochart_like: { status: 'ready' as const, content: '自动计算甲' },
    }, partner: {}, relationships: [] };
    const snapshot = { module: 'hellenastro', version: 1 as const, content: '甲的页面十三分盘',
      createdAt: '2026-11-10T00:00:00Z', meta: { sourceSignature: sourceSignature(source) } };
    const single = buildSingleTechniqueContext(source, keys, { computed, snapshots: [snapshot] });
    expect(single.layers[0]?.content).toContain('甲的页面十三分盘');
    expect(single.layers[0]?.content).not.toContain('自动计算甲');

    const pairComputed = { ...computed, signature: pairComputationSignature(source, partner, keys), partner: {
      astrochart_like: { status: 'ready' as const, content: '自动计算乙' },
    } };
    const pair = buildPairTechniqueContext(source, partner, keys, { computed: pairComputed, snapshots: [snapshot], budgetChars: 60000 });
    expect(pair.layers.find(item => item.key === 'technique:astrochart_like')?.content).toContain('甲的页面十三分盘');
    expect(pair.layers.find(item => item.key === 'technique:astrochart_like@partner')?.content).toContain('自动计算乙');
  });

  it('同源页面快照逐项优先，自动计算补齐其他分盘并保留缺项', async () => {
    const selected = ['astrochart_like'];
    const computed = await prepareSingleTechniqueResults(source, selected, { calculate });
    const snapshot = { module: 'hellenastro', version: 1 as const, content: '甲的页面十三分盘',
      createdAt: '2026-11-10T00:00:00Z', meta: { sourceSignature: sourceSignature(source) } };
    const other = { ...snapshot, module: 'draconic', content: '乙的页面龙盘',
      meta: { sourceSignature: sourceSignature(partner) } };
    const context = buildSingleTechniqueContext(source, selected, { computed, snapshots: [snapshot, other] });
    expect(context.layers[0]?.partial).toBe(true);
    expect(context.layers[0]?.content).toContain('甲的页面十三分盘');
    expect(context.layers[0]?.content).not.toContain('真实计算：hellenastro');
    expect(context.layers[0]?.content).toContain('真实计算：dwadasamsa');
    expect(context.layers[0]?.content).toContain('真实计算：harmonic');
    expect(context.layers[0]?.content).toContain('真实计算：draconic');
    expect(context.layers[0]?.content).not.toContain('乙的页面龙盘');
    expect(context.layers[0]?.detail).toContain('重置盘未提供完整有效目标地点经纬度');
    expect(context.missingTechniques).toHaveLength(1);
    expect(context.techniquesUsed).toHaveLength(1);
    const orchestrated = orchestrationCandidates({ chart: source, partner: null, keys: selected, computed: null,
      singleComputed: computed, singleKeys: selected, snapshots: [snapshot, other] });
    expect(orchestrated.candidates[0]?.context).toContain('甲的页面十三分盘');
    expect(orchestrated.candidates[0]?.context).toContain('真实计算：dwadasamsa');
    expect(orchestrated.candidates[0]?.context).toContain('真实计算：zodiacsystems');
  });

  it('同源重置盘快照可补齐缺项，失效快照不覆盖自动结果', async () => {
    const selected = ['astrochart_like'];
    const computed = await prepareSingleTechniqueResults(source, selected, { calculate });
    const meta = { sourceSignature: sourceSignature(source), relocationParams: source.params,
      relocationExtrasFingerprint: relocationExtrasFingerprint(source.params) };
    const snapshots = [
      { module: 'relocation', version: 1 as const, content: '甲的页面重置盘', createdAt: '2026-11-10T00:00:00Z', meta },
      { module: 'draconic', version: 1 as const, content: '失效的龙盘', createdAt: '2026-11-10T00:00:00Z', meta, invalidated: true },
    ];
    const context = buildSingleTechniqueContext(source, selected, { computed, snapshots });
    expect(context.layers[0]?.status).toBe('ready');
    expect(context.layers[0]?.partial).toBeUndefined();
    expect(context.layers[0]?.content).toContain('甲的页面重置盘');
    expect(context.layers[0]?.content).toContain('真实计算：draconic');
    expect(context.layers[0]?.content).not.toContain('失效的龙盘');
    expect(context.missingTechniques).toHaveLength(0);
  });

  it('双盘分别合并各自页面快照和自动结果', async () => {
    const selected = ['astrochart_like'];
    const a = await prepareSingleTechniqueResults(source, selected, { calculate });
    const b = await prepareSingleTechniqueResults(partner, selected, { calculate });
    const computed = { ...a, signature: pairComputationSignature(source, partner, selected), partner: b.self };
    const snapshots = [
      { module: 'hellenastro', version: 1 as const, content: '甲的页面十三分盘', createdAt: '2026-11-10T00:00:00Z', meta: { sourceSignature: sourceSignature(source) } },
      { module: 'draconic', version: 1 as const, content: '乙的页面龙盘', createdAt: '2026-11-10T00:00:00Z', meta: { sourceSignature: sourceSignature(partner) } },
    ];
    const context = buildPairTechniqueContext(source, partner, selected, { computed, snapshots, budgetChars: 60000 });
    const self = context.layers.find(item => item.key === 'technique:astrochart_like')!;
    const other = context.layers.find(item => item.key === 'technique:astrochart_like@partner')!;
    expect(self.partial).toBe(true);
    expect(self.content).toContain('甲的页面十三分盘');
    expect(self.content).toContain('真实计算：draconic');
    expect(self.content).not.toContain('乙的页面龙盘');
    expect(other.partial).toBe(true);
    expect(other.content).toContain('乙的页面龙盘');
    expect(other.content).toContain('真实计算：hellenastro');
    expect(other.content).not.toContain('甲的页面十三分盘');
    expect(context.missingTechniques).toHaveLength(2);
  });

  it('重置盘仅有部分资料时，自动和页面汇总都保留缺失标记', async () => {
    fakes.relocation.mockResolvedValue({ content: '重置盘部分资料\n[古典格局未提供]', complete: false });
    const selected = ['astrochart_like'];
    const computed = await prepareSingleTechniqueResults(source, selected, { calculate });
    expect(computed.self.astrochart_like).toMatchObject({ status: 'missing', partial: true });
    const context = buildSingleTechniqueContext(source, selected, { computed, snapshots: [{
      module: 'relocation', version: 1, content: '页面重置盘部分资料', createdAt: '2026-11-15T00:00:00Z',
      meta: { sourceSignature: sourceSignature(source), relocationParams: source.params,
        relocationExtrasFingerprint: relocationExtrasFingerprint(source.params), partial: true },
    }] });
    expect(context.layers[0]).toMatchObject({ status: 'missing', partial: true });
    expect(context.layers[0]?.content).toContain('页面重置盘部分资料');
    expect(context.missingTechniques).toHaveLength(1);
  });

  it('仅选择汇总时，龙盘宫位设置变化立即使计算签名失效', () => {
    const selected = ['astrochart_like'];
    const before = pairComputationSignature(source, null, selected);
    const { result } = renderHook(() => useProgressionDateRevision(source, null, selected));
    const revision = result.current;
    act(() => { saveDraconicHouseMode('shift'); });
    expect(result.current).toBeGreaterThan(revision);
    expect(pairComputationSignature(source, null, selected)).not.toBe(before);
  });

  it('仅选择汇总时，黄道制选项变化使签名与订阅同时刷新', () => {
    const selected = ['astrochart_like'];
    const before = pairComputationSignature(source, null, selected);
    const { result } = renderHook(() => useProgressionDateRevision(source, null, selected));
    const revision = result.current;
    act(() => { saveZodiacSettings({ version: 'z14' }); });
    expect(result.current).toBeGreaterThan(revision);
    expect(pairComputationSignature(source, null, selected)).not.toBe(before);
  });

  it('取消后迟到的分盘不会发布到当前案例', async () => {
    const releases: Array<(value: string) => void> = [];
    fakes.divisional.mockImplementation(() => new Promise<string>(resolve => { releases.push(resolve); }));
    const controller = new AbortController();
    const progress = vi.fn();
    const pending = prepareSingleTechniqueResults(source, ['astrochart_like'], { calculate, signal: controller.signal, onProgress: progress });
    controller.abort();
    releases.forEach(release => release('迟到的结果'));
    await expect(pending).rejects.toThrow('计算已取消');
    expect(progress).not.toHaveBeenCalled();
  });
});
