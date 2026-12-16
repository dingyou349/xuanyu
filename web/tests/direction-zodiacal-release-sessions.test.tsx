import React from 'react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AstroZodiacalReleaseOriginalPanel } from '../src/direction/AstroZodiacalReleaseOriginalPanel';
import { TestDirectionBoard as AstroDirectBoard } from './support/directionRadixFixture';
import { __resetTechniqueSnapshots, resolveTechniqueSnapshotForChart } from '../src/ai/techniqueSnapshots';
import { chooseSelectValue, openSelect } from './helpers/select';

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
  backend.calculate.mockResolvedValue({ params: { ...natal.params, hsys: 0 }, result: { ...natal.result, params: { ...natal.params, hsys: 0 } } });
});
afterEach(() => {
  vi.restoreAllMocks();
  __resetTechniqueSnapshots();
});

describe('黄道星释 3.13.2 右栏与基点切换', () => {
  beforeEach(() => {
    backend.build.mockImplementation(async (_call: any, opts: any) => (opts.sign === 'Aries' ? aries : leo));
  });

  it('右栏集中基点、AI 输出与星释期，并提供全部分组基点', async () => {
    render(<AstroZodiacalReleaseOriginalPanel chart={natal} />);
    const workspace = screen.getByLabelText('黄道星释');
    expect(workspace).toHaveAttribute('data-workbench-columns', 'chart-side');
    const side = within(workspace).getByRole('region', { name: '黄道星释参数区' });
    const results = within(workspace).getByRole('region', { name: '黄道星释运期区' });
    expect(side.parentElement).toBe(results.parentElement);
    expect(side.parentElement?.parentElement).toBe(workspace);
    expect(workspace.children).toHaveLength(2);
    expect(within(side).getByRole('heading', { name: '黄道星释' })).toBeTruthy();
    expect(within(side).getByText('基于福点推运').parentElement).toHaveTextContent('整宫盘');
    const point = openSelect('黄道星释推运基点');
    expect(point).toHaveAttribute('data-value', 'Pars Fortuna');
    expect(screen.getByText('福点 / 行星 / 四轴')).toBeTruthy();
    expect(screen.getByText('十二星座')).toBeTruthy();
    expect(screen.getAllByRole('option')).toHaveLength(23);
    fireEvent.keyDown(point, { key: 'Escape' });
    expect(within(side).getByLabelText('黄道星释 AI 输出范围')).toBeTruthy();
    expect(await within(results).findByRole('tree', { name: '黄道星释运期' })).toBeTruthy();
    expect(within(results).getByText(/点一段.*高亮/)).toBeTruthy();
  });

  it('选择星座基点会重新计算并清除旧盘高亮', async () => {
    render(<AstroZodiacalReleaseOriginalPanel chart={natal} />);
    fireEvent.click(await screen.findByRole('button', { name: '选择 L1 狮子 1990-04-12' }));
    expect(screen.getByLabelText('黄道星释整宫盘').querySelector('[data-zr-highlight="primary"]')).toBeTruthy();
    chooseSelectValue('黄道星释推运基点', 'Aries');
    expect(screen.getByText('基于牡羊推运').parentElement).toHaveTextContent('整宫盘');
    await waitFor(() => expect(backend.build).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ sign: 'Aries' })));
    await waitFor(() => expect(screen.getByRole('tree', { name: '黄道星释运期' }).querySelector('[data-zr-level="1"]')).toHaveAttribute('data-zr-sign', 'Aries'));
    expect(screen.getByLabelText('黄道星释整宫盘').querySelector('[data-zr-highlight]')).toBeNull();
  });
});

describe('黄道星释切页与代次会话隔离', () => {
  const other = {
    ...natal,
    params: { ...natal.params, birth: '1985-09-13 14:30:00', date: '1985-09-13', time: '14:30:00', zone: '-05:00', lat: '40n42', lon: '74w00' },
    result: { ...natal.result, chart: { ...natal.result.chart, date: { ...natal.result.chart.date, jd: 2446322.3125 } } },
  };
  const deep = leo, quick = fixtures.lists['Leo/0'];
  const open = () => fireEvent.click(screen.getByTitle('福点精神点释放大运高峰年'));
  const leave = () => fireEvent.click(screen.getByTitle('赤道与赤经半弧主限向运'));
  const row = (level: number) => document.querySelector<HTMLElement>(`[role="treeitem"][aria-level="${level}"]`)!;
  const refresh = () => {
    const detail: { module: string; snapshotText?: string } = { module: 'zodialrelease' };
    act(() => window.dispatchEvent(new CustomEvent('xuanyu:refresh-module-snapshot', { detail })));
    return detail.snapshotText;
  };
  const configure = async () => {
    await waitFor(() => expect(row(1)?.querySelector('.zr-toggle')).toBeTruthy());
    chooseSelectValue('黄道星释推运基点', 'Leo');
    await waitFor(() => expect(row(1)?.querySelector('.zr-toggle')).toBeTruthy());
    chooseSelectValue('黄道星释 AI 输出范围', 'l4_in_l3');
    await waitFor(() => expect(backend.build).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ stopLevelIdx: 3 })));
    chooseSelectValue('黄道星释 AI L1 选择', '1');
    chooseSelectValue('黄道星释 AI L2 选择', '2');
    chooseSelectValue('黄道星释 AI L3 选择', '3');
    for (let level = 1; level <= 2; level++) fireEvent.click(within(row(level)).getByRole('button', { name: new RegExp(`展开 第${level}层`) }));
    fireEvent.click(row(3).querySelector('.zr-node')!);
  };
  beforeEach(() => {
    backend.build.mockImplementation(async (_call: any, opts: any) => (opts.stopLevelIdx === 0 ? quick : deep));
  });

  it('切页返回时保留基点、AI 选择、运期树及高亮，且不重复取数', async () => {
    render(<AstroDirectBoard chart={natal} />); open(); await configure();
    const panel = within(screen.getByRole('tabpanel', { name: '黄道星释' })).getByLabelText('黄道星释'), calls = backend.build.mock.calls.length, snapshot = refresh();
    expect(snapshot).toContain('L3-4：'); expect(row(3)).toHaveAttribute('aria-selected', 'true');
    leave(); open();
    expect(within(screen.getByRole('tabpanel', { name: '黄道星释' })).getByLabelText('黄道星释')).toBe(panel);
    expect(screen.getByRole('combobox', { name: '黄道星释推运基点' })).toHaveAttribute('data-value', 'Leo');
    expect(screen.getByRole('combobox', { name: '黄道星释 AI 输出范围' })).toHaveAttribute('data-value', 'l4_in_l3');
    expect(screen.getByRole('combobox', { name: '黄道星释 AI L1 选择' })).toHaveAttribute('data-value', '1');
    expect(screen.getByRole('combobox', { name: '黄道星释 AI L2 选择' })).toHaveAttribute('data-value', '2');
    expect(screen.getByRole('combobox', { name: '黄道星释 AI L3 选择' })).toHaveAttribute('data-value', '3');
    expect(row(3)).toHaveAttribute('aria-selected', 'true');
    expect(panel.querySelectorAll('[data-zr-highlight]')).toHaveLength(4);
    expect(refresh()).toBe(snapshot); expect(backend.build).toHaveBeenCalledTimes(calls);
  });

  it('相同参数的新计算代次隐藏旧运期，保留基点和范围并清空数据路径', async () => {
    const first = { ...natal, calculationId: 'first-calculation' }, second = { ...natal, calculationId: 'second-calculation' };
    const view = render(<AstroDirectBoard chart={first} />); open(); await configure();
    const pending: Array<(value: any) => void> = [];
    backend.build.mockImplementation(() => new Promise(resolve => pending.push(resolve)));
    view.rerender(<AstroDirectBoard chart={second} />);
    expect(document.querySelector('.zr-tree')).toBeNull();
    expect(resolveTechniqueSnapshotForChart('zodialrelease', second)).toBeNull();
    await waitFor(() => expect(pending).toHaveLength(1));
    expect(screen.getByRole('combobox', { name: '黄道星释 AI 输出范围' })).toHaveAttribute('data-value', 'l4_in_l3');
    expect(screen.getByRole('combobox', { name: '黄道星释推运基点' })).toHaveAttribute('data-value', 'Leo');
    await act(async () => { pending[0](quick); await Promise.resolve(); });
    await waitFor(() => expect(pending).toHaveLength(2));
    expect(resolveTechniqueSnapshotForChart('zodialrelease', second)).toBeNull();
    await act(async () => { pending[1](deep); await Promise.resolve(); });
    await waitFor(() => expect(row(1)).toHaveAttribute('aria-expanded', 'false'));
    expect(row(3)).toBeNull();
    expect(screen.getByRole('combobox', { name: '黄道星释 AI L1 选择' })).toHaveAttribute('data-value', '0');
    expect(screen.getByRole('combobox', { name: '黄道星释 AI L2 选择' })).toHaveAttribute('data-value', '0');
    expect(screen.getByRole('combobox', { name: '黄道星释 AI L3 选择' })).toHaveAttribute('data-value', '0');
    expect(resolveTechniqueSnapshotForChart('zodialrelease', second)).not.toBeNull();
  });

  it('隐藏时更换本命先禁用旧快照，返回后保留基点和范围并重置运期路径', async () => {
    const view = render(<AstroDirectBoard chart={natal} />); open(); await configure();
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('zodialrelease', natal)).not.toBeNull());
    let complete!: (value: any) => void;
    backend.build.mockImplementation((_call: any, opts: any) => opts.jd === other.result.chart.date.jd
      ? new Promise(resolve => { complete = resolve; }) : Promise.resolve(opts.stopLevelIdx === 0 ? quick : deep));
    leave(); view.rerender(<AstroDirectBoard chart={other} />);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('zodialrelease', natal)).toBeNull());
    expect(refresh()).toBeUndefined(); open();
    await waitFor(() => expect(complete).toBeTypeOf('function'));
    expect(screen.getByRole('combobox', { name: '黄道星释 AI 输出范围' })).toHaveAttribute('data-value', 'l4_in_l3');
    expect(screen.getByRole('combobox', { name: '黄道星释推运基点' })).toHaveAttribute('data-value', 'Leo');
    expect(document.querySelector('.zr-tree')).toBeNull();
    expect(resolveTechniqueSnapshotForChart('zodialrelease', other)).toBeNull();
    await act(async () => { complete(quick); await Promise.resolve(); });
    await waitFor(() => expect(backend.build).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ jd: other.result.chart.date.jd, stopLevelIdx: 3 })));
    await act(async () => { complete(deep); await Promise.resolve(); });
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('zodialrelease', other)).not.toBeNull());
    expect(row(1)).toHaveAttribute('aria-expanded', 'false');
    expect(row(3)).toBeNull();
    expect(screen.getByRole('combobox', { name: '黄道星释 AI L3 选择' })).toHaveAttribute('data-value', '0');
    expect(refresh()).toContain('1985-09-13');
  });

  it('隐藏时仅通过经纬度别名更换地点，返回后等待新地点运期', async () => {
    const aliasParams = { ...natal.params, latitude: 30, longitude: 120 };
    delete aliasParams.lat; delete aliasParams.lon;
    const first = { ...natal, params: aliasParams };
    const second = { ...first, params: { ...aliasParams, latitude: 40.7, longitude: -74 }, result: { ...first.result, lots: first.result.lots.map((point: any) => (point.id === 'Pars Fortuna' ? { ...point, sign: 'Aries', lon: 5 } : point)) } };
    let complete!: (value: any) => void;
    backend.build.mockImplementation((_call: any, opts: any) => (opts.sign === 'Aries' ? new Promise(resolve => { complete = resolve; }) : Promise.resolve(opts.stopLevelIdx === 0 ? quick : deep)));
    const view = render(<AstroDirectBoard chart={first} />); open();
    await waitFor(() => expect(row(1)?.querySelector('.zr-toggle')).toBeTruthy());
    expect(row(1)).toHaveAttribute('data-zr-sign', 'Leo');
    leave(); view.rerender(<AstroDirectBoard chart={second} />); open();
    await waitFor(() => expect(complete).toBeTypeOf('function'));
    expect(document.querySelector('.zr-tree')).toBeNull();
    expect(resolveTechniqueSnapshotForChart('zodialrelease', second)).toBeNull();
    await act(async () => { complete(aries); await Promise.resolve(); });
    await waitFor(() => expect(row(1)).toHaveAttribute('data-zr-sign', 'Aries'));
    await act(async () => { complete(aries); await Promise.resolve(); });
  });

  it('切走后在途结果完成，返回时不再次取数', async () => {
    let complete!: (value: any) => void;
    backend.build.mockImplementation((_call: any, opts: any) => (opts.stopLevelIdx === 0 ? new Promise(resolve => { complete = resolve; }) : Promise.resolve(deep)));
    render(<AstroDirectBoard chart={natal} />); open();
    await waitFor(() => expect(complete).toBeTypeOf('function')); leave();
    await act(async () => { complete(quick); await Promise.resolve(); });
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('zodialrelease', natal)).not.toBeNull());
    const calls = backend.build.mock.calls.length; open();
    expect(backend.build).toHaveBeenCalledTimes(calls);
    expect(row(1)?.querySelector('.zr-toggle')).toBeTruthy();
  });

  it('换本命后旧的迟到结果不能写入新命盘快照', async () => {
    let oldComplete!: (value: any) => void, newComplete!: (value: any) => void;
    backend.build.mockImplementation((_call: any, opts: any) => new Promise(resolve => {
      if (opts.jd === other.result.chart.date.jd) newComplete = resolve; else oldComplete = resolve;
    }));
    const view = render(<AstroDirectBoard chart={natal} />); open();
    await waitFor(() => expect(oldComplete).toBeTypeOf('function')); leave();
    view.rerender(<AstroDirectBoard chart={other} />); open();
    await waitFor(() => expect(newComplete).toBeTypeOf('function'));
    await act(async () => { oldComplete(quick); await Promise.resolve(); });
    expect(document.querySelector('.zr-tree')).toBeNull();
    expect(resolveTechniqueSnapshotForChart('zodialrelease', other)).toBeNull();
    expect(refresh()).toBeUndefined();
    await act(async () => { newComplete(quick); await Promise.resolve(); });
    await waitFor(() => expect(backend.build).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ jd: other.result.chart.date.jd, stopLevelIdx: 3 })));
    await act(async () => { newComplete(deep); await Promise.resolve(); });
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('zodialrelease', other)).not.toBeNull());
    expect(resolveTechniqueSnapshotForChart('zodialrelease', natal)).toBeNull();
  });

  it('更换本命使福点换座后，清空旧路径并在重新选择后高亮新运期星座', async () => {
    const ariesNatal = { ...natal, params: { ...natal.params, lon: 120 }, result: { ...natal.result, lots: natal.result.lots.map((point: any) => (point.id === 'Pars Fortuna' ? { ...point, sign: 'Aries', lon: 5 } : point)) } };
    const ariesQuick = fixtures.lists['Aries/0'];
    const ariesDeep = ariesQuick.map((node: any, index: number) => (index ? node : { ...node, sublevel: [{ sign: 'Aries', date: '1990-04-12', days: 450, level: 2, sublevel: [{ sign: 'Aries', date: '1990-04-12', days: 37.5, level: 3 }] }] }));
    const pending: Array<(value: any) => void> = [];
    backend.build.mockImplementation((_call: any, opts: any) => (opts.sign === 'Aries' ? new Promise(resolve => pending.push(resolve)) : Promise.resolve(opts.stopLevelIdx === 0 ? quick : deep)));
    const view = render(<AstroDirectBoard chart={natal} />); open();
    await waitFor(() => expect(row(1)?.querySelector('.zr-toggle')).toBeTruthy());
    for (let level = 1; level <= 2; level++) fireEvent.click(within(row(level)).getByRole('button', { name: new RegExp(`展开 第${level}层`) }));
    fireEvent.click(row(3).querySelector('.zr-node')!);
    const primarySign = () => document.querySelector('[data-zr-highlight="primary"]')?.getAttribute('data-zr-sign') ?? null;
    expect(row(3)).toHaveAttribute('data-zr-sign', 'Leo'); expect(primarySign()).toBe('Leo');
    leave(); view.rerender(<AstroDirectBoard chart={ariesNatal} />); open();
    await waitFor(() => expect(pending).toHaveLength(1));
    expect(document.querySelector('.zr-tree')).toBeNull(); expect(primarySign()).toBeNull();
    await act(async () => { pending[0](ariesQuick); await Promise.resolve(); });
    await waitFor(() => expect(pending).toHaveLength(2));
    expect(row(3)).toBeNull(); expect(primarySign()).toBeNull();
    await act(async () => { pending[1](ariesDeep); await Promise.resolve(); });
    await waitFor(() => expect(row(1)).toHaveAttribute('aria-expanded', 'false'));
    expect(row(3)).toBeNull();
    expect(document.querySelector('[role="treeitem"][aria-selected="true"]')).toBeNull();
    for (let level = 1; level <= 2; level++) fireEvent.click(within(row(level)).getByRole('button', { name: new RegExp(`展开 第${level}层`) }));
    fireEvent.click(row(3).querySelector('.zr-node')!);
    expect(row(3)).toHaveAttribute('aria-selected', 'true');
    expect(row(3)).toHaveAttribute('data-zr-sign', 'Aries'); expect(primarySign()).toBe('Aries');
    fireEvent.click(row(3).querySelector('.zr-node')!);
    expect(row(3)).toHaveAttribute('aria-selected', 'true'); expect(primarySign()).toBe('Aries');
  });

  it('深层运期加载或失败时不导出不完整的 L4，L1 仍可用且重试后恢复', async () => {
    const view = render(<AstroDirectBoard chart={natal} />); open(); await configure();
    const pending: Array<{ resolve: (value: any) => void; reject: (error: Error) => void }> = [];
    backend.build.mockImplementation(() => new Promise((resolve, reject) => pending.push({ resolve, reject })));
    leave(); view.rerender(<AstroDirectBoard chart={other} />); open();
    await waitFor(() => expect(pending).toHaveLength(1));
    await act(async () => { pending[0].resolve(quick); await Promise.resolve(); });
    await waitFor(() => expect(pending).toHaveLength(2));
    expect(document.querySelector('.zr-tree')).not.toBeNull();
    expect(resolveTechniqueSnapshotForChart('zodialrelease', other)).toBeNull();
    expect(refresh()).toBeUndefined();
    await act(async () => { pending[1].reject(new Error('deep request failed')); await Promise.resolve(); });
    expect(await screen.findByRole('alert')).toHaveTextContent('deep request failed');
    expect(resolveTechniqueSnapshotForChart('zodialrelease', other)).toBeNull();
    chooseSelectValue('黄道星释 AI 输出范围', 'l1_all');
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('zodialrelease', other)).not.toBeNull());
    expect(refresh()).toContain('L1-1：');
    chooseSelectValue('黄道星释 AI 输出范围', 'l4_in_l3');
    expect(resolveTechniqueSnapshotForChart('zodialrelease', other)).toBeNull();
    expect(refresh()).toBeUndefined();
    fireEvent.click(screen.getByRole('button', { name: '重试计算' }));
    await waitFor(() => expect(pending).toHaveLength(3));
    await act(async () => { pending[2].resolve(quick); await Promise.resolve(); });
    await waitFor(() => expect(pending).toHaveLength(4));
    expect(resolveTechniqueSnapshotForChart('zodialrelease', other)).toBeNull();
    await act(async () => { pending[3].resolve(deep); await Promise.resolve(); });
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('zodialrelease', other)).not.toBeNull());
    expect(refresh()).toContain('L4-1：');
    expect(refresh()).not.toContain('未找到');
  });

  it.each(['', '   '])('深层运期失败且错误信息为空白时，不导出不完整的 L4', async message => {
    const view = render(<AstroDirectBoard chart={natal} />); open(); await configure();
    const pending: Array<{ resolve: (value: any) => void; reject: (error: Error) => void }> = [];
    backend.build.mockImplementation(() => new Promise((resolve, reject) => pending.push({ resolve, reject })));
    leave(); view.rerender(<AstroDirectBoard chart={other} />); open();
    await waitFor(() => expect(pending).toHaveLength(1));
    await act(async () => { pending[0].resolve(quick); await Promise.resolve(); });
    await waitFor(() => expect(pending).toHaveLength(2));
    await act(async () => { pending[1].reject(new Error(message)); await Promise.resolve(); });
    expect(resolveTechniqueSnapshotForChart('zodialrelease', other)).toBeNull();
    expect(refresh()).toBeUndefined();
    expect(screen.getByRole('alert')).toHaveTextContent('黄道星释计算失败');
    expect(screen.getByRole('button', { name: '重试计算' })).toBeEnabled();
  });
});
