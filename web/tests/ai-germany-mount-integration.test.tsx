import { readFileSync } from 'node:fs';
import path from 'node:path';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import React from 'react';
import { GermanyMountOptions } from '../src/ai/GermanyMountOptions';
import { referenceGermanyMountSnapshot } from './helpers/referenceGermanyMountSnapshot';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTechniqueComputationCache, prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import { pairComputationSignature } from '../src/ai/pairContext';
import { useProgressionDateRevision } from '../src/ai/useProgressionDateRevision';
import { saveUranianDisplay } from '../src/ai/original/astro/UranianDialStyle';
import { __resetClassicalGlobalsCacheForTest, setClassicalChartGlobal } from '../src/renderers/astroClassical/classicalChartGlobals';
import { calculateChartNative, invokeUniversalBackendRpc } from '../src/platform/tauriBridge';
import { persistGephemDisp } from '../src/platform/germany/graphicEphemeris';

vi.mock('../src/platform/tauriBridge', () => ({
  calculateChartNative: vi.fn(), invokeUniversalBackendRpc: vi.fn(), isTauri: vi.fn(), invokeRustBackend: vi.fn(),
}));
const cases: any[] = JSON.parse(readFileSync(path.resolve(process.cwd(), 'tests/fixtures/ai-germany-mount-v313-oracle.json'), 'utf8')).cases;
beforeEach(() => { localStorage.clear(); __resetClassicalGlobalsCacheForTest(); vi.resetAllMocks(); });
afterEach(() => { localStorage.clear(); __resetClassicalGlobalsCacheForTest(); });

function configure(item: any) {
  if (item.stored) localStorage.setItem('horosa.uranian.dial.v1', JSON.stringify(item.stored));
  const source = { id: `synthetic-${item.id}`, params: { ...item.params, date: item.params.date.replace(/\//g, '-') }, settings: { germany: item.options } };
  vi.mocked(calculateChartNative).mockImplementation(async (request: any) => {
    if (request.kind === 'astrology') return { result: structuredClone(item.chart) } as any;
    const result = structuredClone(item.midpoint);
    result.aspects = Object.fromEntries(Object.entries(result.aspects).reverse());
    return { result } as any;
  });
  return source;
}

describe('量化盘命盘自动挂载接线', () => {
  it.each(cases.filter((item: any) => !item.partner))('$id 两次真实计算结果生成参考全文', async (item: any) => {
    const source = configure(item);
    const result = await prepareSingleTechniqueResults(source, ['germany']);
    expect(result.self.germany?.status).toBe('ready');
    expect(result.self.germany?.content).toBe(referenceGermanyMountSnapshot(item.id, item.expected));
    expect(calculateChartNative).toHaveBeenCalledTimes(2);
    expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({ kind: 'astrology', chartDefaults: 'derived' }));
    expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({ kind: 'germany', fullGermany: true }));
  });

  it('量化显示和古典设置变化通知界面并使签名及缓存失效', async () => {
    const source = configure(cases[0]);
    const cache = createTechniqueComputationCache();
    const { result: revision, unmount } = renderHook(() => useProgressionDateRevision(source, null, ['germany']));
    const first = await prepareSingleTechniqueResults(source, ['germany'], { cache });
    expect(first.self.germany?.status).toBe('ready');
    act(() => saveUranianDisplay({ formula: 'Sun+Moon-Mars' }));
    expect(revision.current).toBeGreaterThan(0);
    expect(pairComputationSignature(source, null, ['germany'])).not.toBe(first.signature);
    const beforeClassical = pairComputationSignature(source, null, ['germany']);
    act(() => setClassicalChartGlobal('westNodeType', 'true'));
    expect(pairComputationSignature(source, null, ['germany'])).not.toBe(beforeClassical);
    await prepareSingleTechniqueResults(source, ['germany'], { cache });
    expect(calculateChartNative).toHaveBeenCalledTimes(4);
    unmount();
  });

  it('挂载时间层选项刷新正文，并跟随各自的命盘来源', async () => {
    const source = { ...configure(cases.find(item => item.id === 'cosmo')), id: 'germany-time-options' };
    const other = { ...source, id: 'germany-time-options-other' };
    const cache = createTechniqueComputationCache();
    const before = pairComputationSignature(source, null, ['germany']);
    const otherBefore = pairComputationSignature(other, null, ['germany']);
    await prepareSingleTechniqueResults(source, ['germany'], { cache });
    render(<GermanyMountOptions source={source} label="本人" disabled={false} />);
    fireEvent.change(screen.getByRole('combobox', { name: '差值表（太阳弧到期）' }), { target: { value: '1' } });
    fireEvent.change(screen.getByRole('spinbutton', { name: '差值表目标年龄' }), { target: { value: '0' } });
    fireEvent.change(screen.getByRole('combobox', { name: '太阳弧换算' }), { target: { value: 'oneDeg' } });
    fireEvent.change(screen.getByRole('combobox', { name: '盘基' }), { target: { value: '45' } });
    expect(pairComputationSignature(source, null, ['germany'])).not.toBe(before);
    expect(pairComputationSignature(other, null, ['germany'])).toBe(otherBefore);
    const result = await prepareSingleTechniqueResults(source, ['germany'], { cache });
    expect(result.self.germany?.status).toBe('ready');
    expect(result.self.germany?.content).toContain('差值表(太阳弧到期·1°/年·45°盘，目标年龄0岁)');
    expect(calculateChartNative).toHaveBeenCalledTimes(4);
  });

  it('图形星历输入从起始日期展开，保存区间后更新缓存与当次挂载', async () => {
    const source = { ...configure(cases.find(item => item.id === 'cosmo')), id: 'germany-graph-ui' };
    const rpc = vi.mocked(invokeUniversalBackendRpc);
    const cache = createTechniqueComputationCache();
    const before = await prepareSingleTechniqueResults(source, ['germany'], { cache });
    const { result: revision } = renderHook(() => useProgressionDateRevision(source, null, ['germany']));
    render(<GermanyMountOptions source={source} label="本人" disabled={false} />);
    expect(screen.queryByLabelText('图形星历结束日期')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('图形星历起始日期'), { target: { value: '2026-01-02' } });
    expect(screen.getByRole('combobox', { name: '盘基' })).toBeEnabled();
    fireEvent.change(screen.getByLabelText('图形星历结束日期'), { target: { value: '2026-01-01' } });
    expect(screen.getByLabelText('图形星历结束日期')).toHaveAttribute('aria-invalid', 'true');
    fireEvent.change(screen.getByLabelText('图形星历结束日期'), { target: { value: '2026-01-02' } });
    expect(screen.getByLabelText('图形星历结束日期')).not.toHaveAttribute('aria-invalid');
    const revisionBeforeDisplay = revision.current;
    act(() => persistGephemDisp({ base: 45, includeMoon: false }));
    expect(revision.current).toBeGreaterThan(revisionBeforeDisplay);
    rpc.mockResolvedValue({ ResultCode: 0, Result: { dailyPositions: [
      { date: '2026-01-02', positions: { Sun: { lon: 18 } } },
    ] } });
    const after = await prepareSingleTechniqueResults(source, ['germany'], { cache });
    expect(after.signature).not.toBe(before.signature);
    expect(after.self.germany?.content).toContain('[图形星历]');
    expect(after.self.germany?.content).toContain('区间内行运折叠线与本命参考线无交点');
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it('启用叠盘对象后不复用只绑定本人来源的计算缓存', () => {
    const source = configure(cases.find((item: any) => item.partner));
    const cache = createTechniqueComputationCache();
    cache.set(source, 'germany', '已过期的另一人命盘');
    expect(cache.get(source, 'germany')).toBeUndefined();
  });
});
