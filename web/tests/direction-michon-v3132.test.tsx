import React from 'react';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import {TestDirectionBoard} from './support/directionRadixFixture';
import fixture from '../../rust/horosa-western/test-data/directed-figures-v3132.json';
import {__resetTechniqueSnapshots, resolveTechniqueSnapshotForChart} from '../src/ai/techniqueSnapshots';
import {chooseSelectValue} from './helpers/select';

const api = vi.hoisted(() => ({invoke: vi.fn()}));
vi.mock('../src/platform/tauriBridge', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/platform/tauriBridge')>()),
  invokeUniversalBackendRpc: api.invoke,
}));
const reference = (name:string) => fixture.cases.find(item => item.name === name)!.expected;
const params = {date:'1990/01/01',time:'02:11:00',zone:'-05:00',lat:'40n43',lon:'73w45',hsys:1,zodiacal:0};
const chart = {calculationId:'synthetic-michon',kind:'astrology',params,
  result:{chart:{objects:[{id:'Sun',lon:280}],houses:[]},params}};
beforeEach(() => {
  localStorage.clear(); __resetTechniqueSnapshots(); api.invoke.mockReset();
  api.invoke.mockImplementation((_endpoint, request) => Promise.resolve(
    request.params.mzSwap ? reference('michon_swap') : reference('michon_default')));
});
afterEach(() => __resetTechniqueSnapshots());

it('双黄道在方向页显示参考计算，切换守护设置后更新图表和本命快照', async () => {
  render(<TestDirectionBoard chart={chart} initialTechnique="michon" />);
  expect(await screen.findByRole('img',{name:'双黄道图'})).toBeInTheDocument();
  const workspace=screen.getByLabelText('双黄道面板');
  expect(workspace).toHaveAttribute('data-workbench-columns','chart-side');
  const settings=within(workspace).getByRole('region',{name:'双黄道参数区'});
  const results=within(workspace).getByRole('region',{name:'双黄道结果区'});
  expect(settings.parentElement).toBe(results.parentElement);
  expect(settings.parentElement?.parentElement).toBe(workspace);
  expect(workspace.children).toHaveLength(2);
  const table = within(results).getByRole('table',{name:'双黄道叠合'});
  expect(within(table).getAllByRole('row')).toHaveLength(13);
  expect(within(table).getByText('金牛 / 白羊')).toBeInTheDocument();
  chooseSelectValue('双黄道守护','swap');
  await waitFor(() => expect(api.invoke).toHaveBeenLastCalledWith('astro_predictive_native',
    expect.objectContaining({method:'michon',params:expect.objectContaining({mzSwap:1})})));
  await waitFor(() => expect(resolveTechniqueSnapshotForChart('michon',chart)?.content).toContain('水金互换'));
  expect(resolveTechniqueSnapshotForChart('michon',chart)?.content).toContain('[叠合]');
  expect(resolveTechniqueSnapshotForChart('michon',chart)?.content).toContain('[互动]');
});

it('没有真实本命盘时不计算或生成快照', async () => {
  render(<TestDirectionBoard chart={{params,result:{chart:null}}} initialTechnique="michon" />);
  expect(await screen.findByText(/需要真实本命/)).toBeInTheDocument();
  expect(api.invoke).not.toHaveBeenCalled();
  expect(resolveTechniqueSnapshotForChart('michon',chart)).toBeNull();
});

it('相近守护星在图上错开，显示精确落点、座内度数及两轴', async () => {
  const crowded = reference('michon_default');
  api.invoke.mockResolvedValue({...crowded, planets: crowded.planets!.map((p, i) => ({...p, lon:10 + i * 0.001}))});
  render(<TestDirectionBoard chart={chart} initialTechnique="michon" />);
  const ring = await screen.findByRole('img', {name:'双黄道图'});
  const titles = Array.from(ring.querySelectorAll('title'));
  const sun = titles.find(title => title.textContent === '太阳 10.0°')!.closest('g')!;
  const moon = titles.find(title => title.textContent === '月亮 10.0°')!.closest('g')!;
  expect(sun.querySelector('circle')).not.toBeNull();
  expect(sun.textContent).toContain('10°');
  expect(sun.querySelector('text')?.getAttribute('x')).not.toBe(moon.querySelector('text')?.getAttribute('x'));
  expect(screen.getByText('ASC')).toBeInTheDocument();
  expect(screen.getByText('MC')).toBeInTheDocument();
});

it('设置重算时保留同一本命的图，快照只在新结果到达后恢复', async () => {
  let finish!:(value:unknown)=>void;
  api.invoke.mockResolvedValueOnce(reference('michon_default'))
    .mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
  render(<TestDirectionBoard chart={chart} initialTechnique="michon" />);
  await screen.findByRole('img',{name:'双黄道图'});
  chooseSelectValue('双黄道守护','swap');
  await waitFor(()=>expect(api.invoke).toHaveBeenCalledTimes(2));
  expect(screen.getByRole('img',{name:'双黄道图'})).toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('更新中');
  expect(resolveTechniqueSnapshotForChart('michon',chart)).toBeNull();
  await act(async()=>{finish(reference('michon_swap'));await Promise.resolve();});
  await waitFor(()=>expect(resolveTechniqueSnapshotForChart('michon',chart)?.content).toContain('水金互换'));
});

it('换本命时不显示旧图，直到新结果到达', async () => {
  api.invoke.mockResolvedValueOnce(reference('michon_default')).mockImplementationOnce(()=>new Promise(()=>{}));
  const view=render(<TestDirectionBoard chart={chart} initialTechnique="michon" />);
  await screen.findByRole('img',{name:'双黄道图'});
  const other={...chart,calculationId:'other-michon',params:{...params,date:'1991/02/03'}};
  view.rerender(<TestDirectionBoard chart={other} initialTechnique="michon" />);
  await waitFor(()=>expect(api.invoke).toHaveBeenCalledTimes(2));
  expect(screen.queryByRole('img',{name:'双黄道图'})).not.toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('正在计算');
  expect(resolveTechniqueSnapshotForChart('michon',other)).toBeNull();
});

it('同一本命重算失败保留图并标明旧结果，不复用旧快照', async () => {
  api.invoke.mockResolvedValueOnce(reference('michon_default'))
    .mockRejectedValueOnce(new Error('星历暂不可用'));
  render(<TestDirectionBoard chart={chart} initialTechnique="michon" />);
  await screen.findByRole('img',{name:'双黄道图'});
  chooseSelectValue('双黄道守护','swap');
  expect(await screen.findByRole('alert')).toHaveTextContent('显示上一次结果');
  expect(screen.getByRole('img',{name:'双黄道图'})).toBeInTheDocument();
  expect(resolveTechniqueSnapshotForChart('michon',chart)).toBeNull();
});

it('失败后等待窗口结束自动重试', async () => {
  vi.useFakeTimers();
  try {
    api.invoke.mockRejectedValueOnce(new Error('星历暂不可用')).mockResolvedValueOnce(reference('michon_default'));
    const view=render(<TestDirectionBoard chart={chart} initialTechnique="michon" />);
    await act(async()=>{await Promise.resolve();await Promise.resolve();});
    expect(screen.getByRole('alert')).toHaveTextContent('星历暂不可用');
    await act(async()=>{await vi.advanceTimersByTimeAsync(15499);});
    expect(api.invoke).toHaveBeenCalledTimes(1);
    await act(async()=>{await vi.advanceTimersByTimeAsync(1);});
    expect(api.invoke).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('img',{name:'双黄道图'})).toBeInTheDocument();
    view.unmount();
  } finally {vi.useRealTimers();}
});
