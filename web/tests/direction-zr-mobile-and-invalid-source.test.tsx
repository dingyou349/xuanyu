import React from 'react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AstroZodiacalReleaseOriginalPanel } from '../src/direction/AstroZodiacalReleaseOriginalPanel';
import { __resetTechniqueSnapshots, resolveTechniqueSnapshotForChart, setDirectionSnapshotSource } from '../src/ai/techniqueSnapshots';
import { chooseSelectValue } from './helpers/select';

const backend = vi.hoisted(() => ({ build: vi.fn(), calculate: vi.fn() }));
vi.mock('../src/ai/original/predictive/zrSnapshot', async importOriginal => {
  const original = await importOriginal<typeof import('../src/ai/original/predictive/zrSnapshot')>();
  return { ...original, buildZrL1List: backend.build, nativeZrLevelCaller: () => vi.fn() };
});
vi.mock('../src/platform/tauriBridge', () => ({
  isTauri: () => false,
  calculateChartNative: backend.calculate,
  invokeUniversalBackendRpc: vi.fn(async () => ({})),
}));
vi.mock('../src/renderers/astro/AstroWheel', () => ({
  AstroWheel: ({ settings }: any) => <div role="img" aria-label="星释星盘" data-highlight={settings.zodiacHighlightSign || ''} />,
}));
vi.mock('../src/direction/ReturnMobilePositions', () => ({ ReturnMobilePositions: () => null }));

const fixtures = JSON.parse(readFileSync(path.resolve(process.cwd(), 'tests/fixtures/ai-zr-fixtures.json'), 'utf8'));
const source = fixtures.chartObj;
const houses = Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: i * 30, signlon: 0 }));
const natal = { params: source.params, result: { chart: { ...source.chart, houses }, lots: source.lots } };
const leo = fixtures.lists['Leo/3'], aries = fixtures.lists['Aries/0'];

beforeEach(() => {
  localStorage.clear();
  __resetTechniqueSnapshots();
  backend.build.mockReset();
  backend.calculate.mockReset();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  __resetTechniqueSnapshots();
});

describe('黄道星释移动端抽屉与加载状态', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      media: query, matches: query === '(max-width: 767px)',
      addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(),
    }));
    backend.build.mockImplementation(async (_call: any, opts: any) => (opts.sign === 'Aries' ? aries : leo));
    backend.calculate.mockResolvedValue({ params: { ...natal.params, hsys: 0 }, result: { ...natal.result, params: { ...natal.params, hsys: 0 } } });
  });

  it('手机选择运期后回到星盘并高亮，参数更新后运期同步', async () => {
    const view = render(<AstroZodiacalReleaseOriginalPanel chart={natal} />);
    expect(screen.getByRole('status')).toHaveTextContent('正在计算黄道星释');
    expect(await screen.findByRole('img', { name: '星释星盘' })).toBeVisible();
    expect(screen.queryByRole('combobox', { name: '黄道星释推运基点' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '黄道星释运期' }));
    const periods = screen.getByRole('dialog', { name: '黄道星释运期' });
    const first = await within(periods).findByRole('button', { name: '选择 L1 狮子 1990-04-12' });
    fireEvent.click(first);
    expect(screen.queryByRole('dialog', { name: '黄道星释运期' })).toBeNull();
    expect(screen.getByRole('img', { name: '星释星盘' })).toHaveAttribute('data-highlight', 'Leo');
    fireEvent.click(screen.getByRole('button', { name: '黄道星释运期' }));
    expect(screen.getByRole('treeitem', { selected: true })).toHaveAttribute('data-zr-sign', 'Leo');
    fireEvent.click(within(screen.getByRole('dialog', { name: '黄道星释运期' })).getByRole('button', { name: '关闭' }));
    fireEvent.click(screen.getByRole('button', { name: '黄道星释参数' }));
    chooseSelectValue('黄道星释推运基点', 'Aries');
    await waitFor(() => expect(backend.build).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ sign: 'Aries' })));
    fireEvent.click(within(screen.getByRole('dialog', { name: '黄道星释参数' })).getByRole('button', { name: '关闭' }));
    expect(screen.getByRole('img', { name: '星释星盘' })).toHaveAttribute('data-highlight', '');
    fireEvent.click(screen.getByRole('button', { name: '黄道星释运期' }));
    await waitFor(() => expect(screen.getByRole('tree', { name: '黄道星释运期' }).querySelector('[data-zr-level="1"]')).toHaveAttribute('data-zr-sign', 'Aries'));
    view.rerender(<AstroZodiacalReleaseOriginalPanel chart={natal} active={false} />);
    expect(screen.queryByRole('button', { name: '黄道星释参数' })).toBeNull();
    expect(screen.queryByRole('dialog', { name: '黄道星释运期' })).toBeNull();
  });

  it('手机保留完整运期路径，重复选择不会丢失选中状态，换盘后清除旧路径', async () => {
    const view = render(<AstroZodiacalReleaseOriginalPanel chart={natal} />);
    await screen.findByRole('img', { name: '星释星盘' });
    fireEvent.click(screen.getByRole('button', { name: '黄道星释运期' }));
    let periods = screen.getByRole('dialog', { name: '黄道星释运期' });
    fireEvent.click(await within(periods).findByRole('button', { name: '展开 第1层 第1段' }));
    fireEvent.click(within(periods).getByRole('button', { name: '展开 第2层 第1段' }));
    fireEvent.click(within(periods).getByRole('button', { name: '选择 L3 狮子 1990-04-12' }));
    const path = screen.getByLabelText('已选运期路径');
    expect(path).toHaveTextContent('基点：福点');
    expect(path).toHaveTextContent('L1 狮子 1990-04-12');
    expect(path).toHaveTextContent('L2 狮子 1990-04-12');
    expect(path).toHaveTextContent('L3 狮子 1990-04-12');
    expect(screen.getByRole('img', { name: '星释星盘' })).toHaveAttribute('data-highlight', 'Leo');
    fireEvent.click(screen.getByRole('button', { name: '黄道星释运期' }));
    periods = screen.getByRole('dialog', { name: '黄道星释运期' });
    expect(within(periods).getByRole('treeitem', { selected: true })).toHaveAttribute('data-zr-level', '3');
    fireEvent.click(within(periods).getByRole('button', { name: '选择 L3 狮子 1990-04-12' }));
    fireEvent.click(screen.getByRole('button', { name: '黄道星释运期' }));
    periods = screen.getByRole('dialog', { name: '黄道星释运期' });
    expect(within(periods).getByRole('treeitem', { selected: true })).toHaveAttribute('data-zr-level', '3');
    fireEvent.click(within(periods).getByRole('button', { name: '关闭' }));
    view.rerender(<AstroZodiacalReleaseOriginalPanel chart={{ ...natal, params: { ...natal.params, lon: 120.1 } }} />);
    await waitFor(() => expect(screen.queryByLabelText('已选运期路径')).toBeNull());
    await waitFor(() => expect(screen.getByRole('img', { name: '星释星盘' })).toHaveAttribute('data-highlight', ''));
  });

  it('手机盘面可见运期加载失败并允许重试', async () => {
    backend.build.mockRejectedValue(new Error('运期加载失败'));
    render(<AstroZodiacalReleaseOriginalPanel chart={natal} />);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('运期加载失败');
    backend.build.mockImplementation(async (_call: any, opts: any) => (opts.sign === 'Aries' ? aries : leo));
    fireEvent.click(within(alert).getByRole('button', { name: '重试计算' }));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });

  it('桌面首次加载时以骨架占据星盘区域，运期返回后显示星盘', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      media: query, matches: false,
      addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(),
    }));
    let finish!: (rows: typeof leo) => void;
    backend.build.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    render(<AstroZodiacalReleaseOriginalPanel chart={natal} />);
    expect(screen.getByTestId('technique-skeleton')).toBeVisible();
    expect(screen.queryByRole('img', { name: '星释星盘' })).toBeNull();
    expect(screen.getByRole('combobox', { name: '黄道星释推运基点' })).toBeVisible();
    finish(leo);
    expect(await screen.findByRole('img', { name: '星释星盘' })).toBeVisible();
    expect(screen.queryByTestId('technique-skeleton')).toBeNull();
  });
});

describe('黄道星释来源门禁与整宫盘重试', () => {
  const first = { params: source.params, result: { chart: { ...source.chart, houses }, lots: source.lots }, calculationId: 'first' };
  const second = { ...first, calculationId: 'second' };
  beforeEach(() => { backend.calculate.mockResolvedValue(first); });

  it('独立黄道星释通过共享按钮重试整宫盘', async () => {
    backend.calculate.mockRejectedValueOnce(new Error('整宫盘计算失败'));
    const standalone = { kind: 'zodiacalrelease', params: { ...first.params, options: { startSign: 'Aries', stopLevelIdx: 0 } }, result: { zr: fixtures.lists['Aries/0'] } };
    render(<AstroZodiacalReleaseOriginalPanel chart={standalone} standalone />);
    const retry = await screen.findByRole('button', { name: '重试整宫盘' });
    expect(retry).toHaveAttribute('data-solid-glass', 'button');
    expect(screen.getByText('缺少完整星体或宫位资料，无法显示星盘。').closest('[role="status"]')).toBeVisible();
    fireEvent.click(retry);
    expect(await screen.findByLabelText('黄道星释整宫盘')).toBeVisible();
    expect(screen.queryByRole('button', { name: '重试整宫盘' })).not.toBeInTheDocument();
    expect(backend.calculate).toHaveBeenCalledTimes(2);
    expect(backend.calculate).toHaveBeenLastCalledWith(backend.calculate.mock.calls[0][0]);
    expect(backend.calculate).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'astrology', params: expect.objectContaining({ hsys: 0 }) }));
  });

  it('源失效时中止旧运期后续请求，恢复后只计算新代次', async () => {
    const pending: Array<(value: any) => void> = [];
    backend.build.mockImplementation(() => new Promise(resolve => pending.push(resolve)));
    const view = render(<AstroZodiacalReleaseOriginalPanel chart={first} chartParams={first.params} />);
    await waitFor(() => expect(pending).toHaveLength(1));
    expect(backend.calculate).toHaveBeenCalledTimes(1);
    view.rerender(<AstroZodiacalReleaseOriginalPanel chart={first} chartParams={first.params} sourceValid={false} />);
    await act(async () => { pending[0](fixtures.lists['Leo/0']); await Promise.resolve(); });
    expect(backend.build).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('tree')).toBeNull();
    expect(resolveTechniqueSnapshotForChart('zodialrelease', first)).toBeNull();
    view.rerender(<AstroZodiacalReleaseOriginalPanel chart={second} chartParams={second.params} />);
    await waitFor(() => expect(pending).toHaveLength(2));
    expect(backend.calculate).toHaveBeenCalledTimes(2);
    await act(async () => { pending[1](fixtures.lists['Leo/0']); await Promise.resolve(); });
    await waitFor(() => expect(pending).toHaveLength(3));
    await act(async () => { pending[2](fixtures.lists['Leo/3']); await Promise.resolve(); });
    await waitFor(() => expect(screen.getByRole('tree')).toBeInTheDocument());
    expect(resolveTechniqueSnapshotForChart('zodialrelease', second)).not.toBeNull();
  });

  it('来源门禁改变后刷新不返回旧黄道星释快照', async () => {
    backend.build.mockImplementation(async (_call: any, opts: any) => fixtures.lists[opts.stopLevelIdx === 0 ? 'Leo/0' : 'Leo/3']);
    setDirectionSnapshotSource(first);
    render(<AstroZodiacalReleaseOriginalPanel chart={first} chartParams={first.params} />);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('zodialrelease', first)).not.toBeNull());
    const detail = { module: 'zodialrelease', snapshotText: '' };
    act(() => window.dispatchEvent(new CustomEvent('xuanyu:refresh-module-snapshot', { detail })));
    expect(detail.snapshotText.trim()).toBe(resolveTechniqueSnapshotForChart('zodialrelease', first)?.content);
    expect(detail.snapshotText).not.toBe('');
    act(() => setDirectionSnapshotSource(second));
    detail.snapshotText = '';
    act(() => window.dispatchEvent(new CustomEvent('xuanyu:refresh-module-snapshot', { detail })));
    expect(detail.snapshotText).toBe('');
  });
});
