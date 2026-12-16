import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AstroExtraReturnsOriginalPanel } from '../src/direction/AstroExtraReturnsOriginalPanel';
import { AstroReturnTimelineOriginalPanel } from '../src/direction/AstroReturnTimelineOriginalPanel';
import { __resetTechniqueSnapshots, loadTechniqueSnapshot, resolveTechniqueSnapshotForChart, setDirectionSnapshotSource } from '../src/ai/techniqueSnapshots';
import { sourceSignature } from '../src/ai/sourceIdentity';
import { collectMountedAiSnapshots } from '../src/ai/snapshotRegistry';
import { chooseOpenValue, chooseSelectValue, openSelect } from './helpers/select';

const native = vi.hoisted(() => ({ active: true, invoke: vi.fn() }));
vi.mock('../src/platform/tauriBridge', () => ({
  isTauri: () => native.active,
  invokeRustBackend: native.invoke,
  invokeUniversalBackendRpc: native.invoke,
  calculateChartNative: vi.fn(),
}));
const dispatchRefresh = (module: string) => {
  const detail: { module: string; snapshotText?: string } = { module };
  act(() => window.dispatchEvent(new CustomEvent('xuanyu:refresh-module-snapshot', { detail })));
  return detail;
};
const erChart = { params: { birth: '1990-01-01 12:00:00', date: '1990/01/01', time: '12:00:00', zone: '+08:00', lat: '30n00', lon: '120e00' }, result: { chart: { objects: [{ id: 'Sun', lon: 280 }, { id: 'Moon', lon: 90 }] } } };
const erMakeResult = (body: string) => ({
  body, natalLon: 52.123,
  returns: [
    { which: 1, date: '2020-03-04', time: '08:12:00', jd: 2450000, passes: [{ pass: 1, date: '2020-03-04', time: '08:12:00', retrograde: false, jd: 2450000 }, { pass: 2, date: '2020-07-11', time: '19:40:00', retrograde: true, jd: 2450120 }, { pass: 3, date: '2020-11-28', time: '02:05:00', retrograde: false, jd: 2450240 }] },
    { which: 2, date: '2049-06-10', time: '10:22:00', jd: 2460000, passes: [{ pass: 1, date: '2049-06-10', time: '10:22:00', retrograde: false, jd: 2460000 }] },
  ],
});

beforeEach(() => { localStorage.clear(); __resetTechniqueSnapshots(); native.active = false; native.invoke.mockReset(); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); __resetTechniqueSnapshots(); });

describe('多重回归移动端', () => {
  const chart = { params: { date: '1990/01/01', time: '12:00:00', zone: '+08:00', lat: '30n00', lon: '120e00' }, result: erChart.result };
  beforeEach(() => {
    native.invoke.mockImplementation(async (_cmd, args) => ({
      body: args.params.body, natalLon: args.params.body === 'Jupiter' ? 99 : 52,
      returns: [{ which: 1, date: args.params.body === 'Jupiter' ? '2032-05-06' : '2020-03-04', time: '08:12:00', passes: [{ pass: 1, date: '2020-03-04', time: '08:12:00', retrograde: false }, { pass: 2, date: '2020-07-11', time: '19:40:00', retrograde: true }, { pass: 3, date: '2020-11-28', time: '02:05:00', retrograde: false }] }],
    }));
    vi.stubGlobal('matchMedia', (query: string) => ({ media: query, matches: query === '(max-width: 767px)', addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn() }));
  });

  it('手机首屏展示选中返照和每次经过，参数更改后请求并显示新结果', async () => {
    render(<AstroExtraReturnsOriginalPanel chart={chart} />);
    expect(await screen.findByLabelText('多重回归结果')).toHaveTextContent('第 2 过（逆）');
    expect(screen.getByTestId('extra-returns-mobile-summary')).toHaveTextContent('土星返照');
    expect(screen.queryByRole('combobox', { name: '多重回归星体' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '多重回归参数' }));
    let settings = screen.getByRole('dialog', { name: '多重回归参数' });
    chooseSelectValue('多重回归星体', 'Jupiter');
    chooseSelectValue('多重回归返回次数', '2');
    fireEvent.click(within(settings).getByRole('button', { name: '关闭' }));
    expect(await screen.findByLabelText('多重回归结果')).toHaveTextContent('2032-05-06');
    expect(screen.getByTestId('extra-returns-mobile-summary')).toHaveTextContent('木星返照');
    expect(screen.getByTestId('extra-returns-mobile-summary')).toHaveTextContent('前 2 回');
    await waitFor(() => expect(native.invoke).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({ method: 'planetreturn', params: expect.objectContaining({ body: 'Jupiter', count: 2 }) })));
    fireEvent.click(screen.getByRole('button', { name: '多重回归参数' }));
    settings = screen.getByRole('dialog', { name: '多重回归参数' });
    expect(within(settings).getByRole('combobox', { name: '多重回归星体' })).toHaveAttribute('data-value', 'Jupiter');
    expect(within(settings).getByRole('combobox', { name: '多重回归返回次数' })).toHaveAttribute('data-value', '2');
  });

  it('没有本命数据时手机首屏提示原因而不显示虚构结果', () => {
    render(<AstroExtraReturnsOriginalPanel />);
    expect(screen.getByText(/需要真实本命星盘/)).toBeVisible();
    expect(screen.queryByLabelText('多重回归结果')).toBeNull();
  });
});

describe('多重回归参考页面', () => {
  beforeEach(() => { native.invoke.mockImplementation(async (_cmd, args) => erMakeResult(args.params.body)); });

  it('默认土返和五回，显示返照时刻和逆行三过', async () => {
    render(<AstroExtraReturnsOriginalPanel chart={erChart} />);
    expect(screen.getByRole('combobox', { name: '多重回归星体' })).toHaveAttribute('data-value', 'Saturn');
    expect(screen.getByRole('combobox', { name: '多重回归返回次数' })).toHaveAttribute('data-value', '5');
    openSelect('多重回归星体');
    expect(screen.getAllByRole('option').map(o => o.getAttribute('data-value'))).toEqual(['Saturn', 'Jupiter', 'Node', 'Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Uranus', 'Neptune', 'Pluto']);
    chooseOpenValue('Saturn');
    expect(await screen.findByText(/本命黄经 52\.12°/)).toBeTruthy();
    const rows = screen.getByLabelText('多重回归结果');
    expect(within(rows).getByText('（共 3 过 · 首过）')).toBeTruthy();
    expect(within(rows).getByText('第 2 过（逆）')).toBeTruthy();
    expect(within(rows).getAllByText('2020-03-04')).toHaveLength(2);
    expect(within(rows).getByText('2049-06-10')).toBeTruthy();
    await waitFor(() => expect(native.invoke).toHaveBeenCalledTimes(3));
    expect(native.invoke.mock.calls.every(([, p]) => p.method === 'planetreturn' && p.params.count === 5)).toBe(true);
  });

  it('快照采用实算盘的度分坐标，刷新事件保留原始正文的末尾换行', async () => {
    render(<AstroExtraReturnsOriginalPanel chart={{ ...erChart, params: { ...erChart.params, lat: 30.25, lon: 120.16666666666667 }, result: { ...erChart.result, params: { ...erChart.params, lat: '30n15', lon: '120e10' } } }} />);
    await waitFor(() => expect(loadTechniqueSnapshot('extrareturns')?.content).toContain('月交返照'));
    expect(loadTechniqueSnapshot('extrareturns')?.content).toContain('经纬度：120e10 30n15');
    const detail = dispatchRefresh('extrareturns');
    await waitFor(() => expect(detail.snapshotText).toContain('月交返照'));
    expect(detail.snapshotText).toBe(`${loadTechniqueSnapshot('extrareturns')?.content}\n`);
  });

  it('切换星体后显示对应真实结果，并即时刷新五回的三体 AI 快照', async () => {
    native.invoke.mockImplementation(async (_cmd, args) => ({ ...erMakeResult(args.params.body), natalLon: args.params.body === 'Node' ? 25.456 : 52.123 }));
    render(<AstroExtraReturnsOriginalPanel chart={erChart} />);
    await waitFor(() => expect(loadTechniqueSnapshot('extrareturns')?.content).toContain('月交返照'));
    chooseSelectValue('多重回归星体', 'Node');
    expect(await screen.findByText(/本命黄经 25\.46°/)).toBeTruthy();
    const detail = dispatchRefresh('extrareturns');
    await waitFor(() => expect(detail.snapshotText?.trim()).toBe(loadTechniqueSnapshot('extrareturns')?.content));
    expect(detail.snapshotText).toContain('第1回 2020-03-04/2020-07-11(逆)/2020-11-28');
  });

  it('刷新 AI 快照重新计算三体，失败的星体不沿用旧值', async () => {
    let refresh = false;
    native.invoke.mockImplementation(async (_cmd, args) => {
      if (refresh && args.params.body === 'Jupiter') throw new Error('temporary failure');
      const res = erMakeResult(args.params.body);
      if (refresh) res.returns[0].passes[0].date = '2033-01-02';
      return res;
    });
    render(<AstroExtraReturnsOriginalPanel chart={erChart} />);
    await waitFor(() => expect(loadTechniqueSnapshot('extrareturns')?.content).toContain('月交返照'));
    refresh = true;
    const detail = dispatchRefresh('extrareturns');
    await waitFor(() => expect(detail.snapshotText).toContain('2033-01-02'));
    expect(detail.snapshotText).toContain('土星返照');
    expect(detail.snapshotText).toContain('月交返照');
    expect(detail.snapshotText).not.toContain('木星返照');
    expect(detail.snapshotText?.trim()).toBe(loadTechniqueSnapshot('extrareturns')?.content);
  });

  it('换盘时丢弃旧盘仍在刷新的 AI 快照', async () => {
    let refresh = false, resolveOld!: (value: any) => void;
    native.invoke.mockImplementation((_cmd, args) => {
      if (refresh && args.params.date === '1990/01/01' && args.params.body === 'Saturn') return new Promise(resolve => { resolveOld = resolve; });
      return Promise.resolve({ ...erMakeResult(args.params.body), natalLon: args.params.date === '2000/01/01' ? 99.5 : 52.123 });
    });
    const { rerender } = render(<AstroExtraReturnsOriginalPanel chart={erChart} />);
    await waitFor(() => expect(loadTechniqueSnapshot('extrareturns')?.content).toContain('月交返照'));
    refresh = true;
    const detail = dispatchRefresh('extrareturns');
    await waitFor(() => expect(native.invoke).toHaveBeenCalledTimes(4));
    rerender(<AstroExtraReturnsOriginalPanel chart={{ ...erChart, params: { ...erChart.params, birth: '2000-01-01 12:00:00', date: '2000/01/01' } }} />);
    await waitFor(() => expect(loadTechniqueSnapshot('extrareturns')?.content).toContain('本命黄经 99.5°'));
    await act(async () => { resolveOld(erMakeResult('Saturn')); await Promise.resolve(); });
    expect(detail.snapshotText).toBeUndefined();
    expect(loadTechniqueSnapshot('extrareturns')?.content).toContain('本命黄经 99.5°');
  });

  it('切换星体时重新请求该星体并显示最新结果', async () => {
    let refreshed = false;
    native.invoke.mockImplementation(async (_cmd, args) => {
      const res = erMakeResult(args.params.body);
      if (refreshed && args.params.body === 'Jupiter') res.returns[0].date = '2032-05-06';
      return res;
    });
    render(<AstroExtraReturnsOriginalPanel chart={erChart} />);
    await waitFor(() => expect(loadTechniqueSnapshot('extrareturns')?.content).toContain('月交返照'));
    refreshed = true;
    chooseSelectValue('多重回归星体', 'Jupiter');
    expect(await screen.findByText(/2032-05-06/)).toBeTruthy();
    await waitFor(() => expect(native.invoke).toHaveBeenCalledTimes(4));
    expect(native.invoke.mock.calls[3][1].params.body).toBe('Jupiter');
  });

  it('当前星体请求失败后可以重试', async () => {
    let failSaturn = true;
    native.invoke.mockImplementation(async (_cmd, args) => { if (failSaturn && args.params.body === 'Saturn') throw new Error('network unavailable'); return erMakeResult(args.params.body); });
    render(<AstroExtraReturnsOriginalPanel chart={erChart} />);
    const retry = await screen.findByRole('button', { name: '重试' });
    expect(screen.queryByLabelText('多重回归结果')).toBeNull();
    failSaturn = false; fireEvent.click(retry);
    expect(await screen.findByText(/本命黄经 52\.12°/)).toBeTruthy();
  });

  it('切换星体后旧请求迟到不能覆盖新结果或快照', async () => {
    let resolveSaturn!: (value: any) => void, first = true;
    native.invoke.mockImplementation((_cmd, args) => {
      if (first && args.params.body === 'Saturn') { first = false; return new Promise(resolve => { resolveSaturn = resolve; }); }
      return Promise.resolve({ ...erMakeResult(args.params.body), natalLon: 99.5 });
    });
    render(<AstroExtraReturnsOriginalPanel chart={erChart} />);
    await waitFor(() => expect(native.invoke).toHaveBeenCalledTimes(1));
    chooseSelectValue('多重回归星体', 'Jupiter');
    expect(await screen.findByText(/本命黄经 99\.50°/)).toBeTruthy();
    await act(async () => { resolveSaturn(erMakeResult('Saturn')); await Promise.resolve(); });
    expect(screen.queryByText(/本命黄经 52\.12°/)).toBeNull();
    await waitFor(() => expect(loadTechniqueSnapshot('extrareturns')?.content).toContain('本命黄经 99.5°'));
  });

  it('换盘时不展示旧结果，旧请求迟到也不能覆盖新盘', async () => {
    let resolveOld!: (x: any) => void;
    native.invoke.mockImplementation((_cmd, args) => (args.params.date === '1990/01/01' ? new Promise(resolve => { resolveOld = resolve; }) : Promise.resolve({ ...erMakeResult(args.params.body), natalLon: 99.5 })));
    const { rerender } = render(<AstroExtraReturnsOriginalPanel chart={erChart} />);
    await waitFor(() => expect(native.invoke).toHaveBeenCalled());
    rerender(<AstroExtraReturnsOriginalPanel chart={{ ...erChart, params: { ...erChart.params, birth: '2000-01-01 12:00:00', date: '2000/01/01' } }} />);
    expect(await screen.findByText(/本命黄经 99\.50°/)).toBeTruthy();
    await act(async () => { resolveOld(erMakeResult('Saturn')); await Promise.resolve(); });
    expect(screen.queryByText(/本命黄经 52\.12°/)).toBeNull();
  });
});

describe('3.13 多重回归', () => {
  const chart = { ...erChart, params: { ...erChart.params, zodiacal: 1, westNodeType: 'true' } };
  const result = (body: string, count: number) => ({
    body, natalLon: 52.123,
    returns: [
      { which: 1, found: true, date: `${body}-${count}`, time: '08:12:00', jd: 2450000, passes: [{ pass: 1, date: `${body}-${count}`, time: '08:12:00', retrograde: false, jd: 2450000 }, { pass: 2, date: '2020-07-11', time: '19:40:00', retrograde: true, jd: 2450120 }] },
      { which: 2, found: false },
    ],
  });
  beforeEach(() => { native.invoke.mockImplementation(async (_cmd, args) => result(args.params.body, args.params.count)); });

  it('提供全部星体和次数；页面与固定五回的三体快照互不混淆', async () => {
    render(<AstroExtraReturnsOriginalPanel chart={chart} />);
    expect(screen.getByRole('combobox', { name: '多重回归星体' })).toHaveAttribute('data-value', 'Saturn');
    expect(screen.getByRole('combobox', { name: '多重回归返回次数' })).toHaveAttribute('data-value', '5');
    openSelect('多重回归星体');
    expect(screen.getAllByRole('option').map(o => o.getAttribute('data-value'))).toEqual(['Saturn', 'Jupiter', 'Node', 'Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Uranus', 'Neptune', 'Pluto']);
    chooseOpenValue('Saturn');
    openSelect('多重回归返回次数');
    expect(screen.getAllByRole('option').map(o => Number(o.getAttribute('data-value')))).toEqual([1, 2, 3, 4, 5, 6, 8, 10, 12]);
    chooseOpenValue('5');
    expect(await screen.findByText('（共 2 过 · 首过）')).toBeTruthy();
    expect(within(screen.getByLabelText('多重回归结果')).getByText('范围内未找到（星历范围外）')).toBeTruthy();
    expect(screen.getByText(/恒星黄道/)).toBeTruthy();
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('extrareturns', chart)?.content).toContain('月交返照（真交点）'));
    chooseSelectValue('多重回归星体', 'Sun');
    chooseSelectValue('多重回归返回次数', '12');
    expect((await screen.findAllByText('Sun-12')).length).toBeGreaterThan(0);
    const snapshot = loadTechniqueSnapshot('extrareturns')?.content || '';
    expect(snapshot).toContain('范围内未找到');
    expect(snapshot).toContain('Saturn-5');
    expect(snapshot).not.toContain('Sun-12');
    expect(native.invoke.mock.calls.some(([, p]) => p.params.body === 'Sun' && p.params.count === 12)).toBe(true);
    expect(native.invoke.mock.calls.filter(([, p]) => ['Saturn', 'Jupiter', 'Node'].includes(p.params.body)).every(([, p]) => p.params.count === 5)).toBe(true);
  });

  it('换盘后旧快照不可挂载，等待新盘三体完成', async () => {
    let resolveNew!: (value: any) => void;
    native.invoke.mockImplementation((_cmd, args) => (args.params.date === '2000/01/01' && args.params.body === 'Saturn' ? new Promise(resolve => { resolveNew = resolve; }) : Promise.resolve(result(args.params.body, args.params.count))));
    const { rerender } = render(<AstroExtraReturnsOriginalPanel chart={chart} />);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('extrareturns', chart)).toBeTruthy());
    const next = { ...chart, params: { ...chart.params, birth: '2000-01-01 12:00:00', date: '2000/01/01' } };
    rerender(<AstroExtraReturnsOriginalPanel chart={next} />);
    expect(resolveTechniqueSnapshotForChart('extrareturns', next)).toBeNull();
    await waitFor(() => expect(resolveNew).toBeTypeOf('function'));
    await act(async () => { resolveNew(result('Saturn', 5)); });
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('extrareturns', next)).toBeTruthy());
    expect(resolveTechniqueSnapshotForChart('extrareturns', chart)).toBeNull();
  });

  it('嵌套的真交点设置贯穿原生计算、页脚和同一来源的快照', async () => {
    const nested = { ...chart, params: { ...chart.params, westNodeType: undefined, options: { westNodeType: 'true' } }, result: { ...chart.result, params: { westNodeType: 'mean' } } };
    render(<AstroExtraReturnsOriginalPanel chart={nested} />);
    await waitFor(() => expect(native.invoke).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ westNodeType: 'true' }) })));
    chooseSelectValue('多重回归星体', 'Node');
    expect(await screen.findByText(/恒星黄道，真交点/)).toBeTruthy();
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('extrareturns', nested)?.content).toContain('月交返照（真交点）'));
  });

  it('附加参数改变本命交点或黄道时停止计算并使旧快照失效', async () => {
    const base = { ...chart, params: { ...chart.params, westNodeType: undefined, zodiacal: undefined } };
    const { rerender } = render(<AstroExtraReturnsOriginalPanel chart={base} />);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('extrareturns', base)).toBeTruthy());
    native.invoke.mockClear();
    for (const override of [{ westNodeType: 'true' }, { zodiacal: 1 }, { options: { guolaoNodeType: 'true' } }]) {
      rerender(<AstroExtraReturnsOriginalPanel chart={base} chartParams={override} />);
      expect(screen.getByRole('status').textContent).toContain('与已排星盘不一致');
      expect(resolveTechniqueSnapshotForChart('extrareturns', base)).toBeNull();
      expect(native.invoke).not.toHaveBeenCalled();
    }
  });

  it('等价恒星岁差别名不会阻止多重回归', async () => {
    render(<AstroExtraReturnsOriginalPanel chart={chart} chartParams={{ siderealAyanamsa: 'chitrapaksha' }} />);
    expect(await screen.findByText('（共 2 过 · 首过）')).toBeTruthy();
    expect(native.invoke).toHaveBeenCalled();
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('extrareturns', chart)).toBeTruthy());
  });

  it('顶层空交点设置覆盖嵌套真交点，页面、请求和快照均使用平交点', async () => {
    const source = { ...chart, params: { ...chart.params, zodiacal: 0, westNodeType: null, options: { westNodeType: 'true' } } };
    render(<AstroExtraReturnsOriginalPanel chart={source} />);
    await screen.findByText('（共 2 过 · 首过）');
    chooseSelectValue('多重回归星体', 'Node');
    expect(await screen.findByText(/回归黄道，平交点/)).toBeTruthy();
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('extrareturns', source)?.content).toContain('月交返照（平交点）'));
    const calls = native.invoke.mock.calls.filter(([, p]) => p.params.body === 'Node');
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.every(([, p]) => p.params.westNodeType === null)).toBe(true);
  });

  it('顶层空岁差遮盖嵌套字段时沿用原生的 Lahiri 缺省值', async () => {
    render(<AstroExtraReturnsOriginalPanel chart={{ ...chart, params: { ...chart.params, siderealAyanamsa: null, ayanamsa: 'raman', options: { siderealAyanamsa: 'raman' } } }} />);
    await waitFor(() => expect(native.invoke).toHaveBeenCalled());
    expect(native.invoke.mock.calls[0][1].params.siderealAyanamsa).toBe('lahiri');
    expect(await screen.findByText('（共 2 过 · 首过）')).toBeTruthy();
  });

  it.each([{ ayanamsa: 'lahiri' }, { options: { ayanamsa: 'lahiri' } }])('旧字段覆盖改变本命岁差时拒绝计算：%j', override => {
    render(<AstroExtraReturnsOriginalPanel chart={{ ...chart, params: { ...chart.params, siderealAyanamsa: 'raman' } }} chartParams={override} />);
    expect(screen.getByRole('status').textContent).toContain('与已排星盘不一致');
    expect(native.invoke).not.toHaveBeenCalled();
  });

  it('只在 result.params 中保存输入的命盘也按来源隔离快照', async () => {
    const first = { result: { chart: chart.result.chart, params: chart.params } };
    const second = { result: { chart: chart.result.chart, params: { ...chart.params, birth: '2000-01-01 12:00:00', date: '2000/01/01' } } };
    render(<AstroExtraReturnsOriginalPanel chart={first} />);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('extrareturns', first)).toBeTruthy());
    expect(resolveTechniqueSnapshotForChart('extrareturns', second)).toBeNull();
  });

  it('刷新期间父组件传入等值新命盘对象，刷新仍能完成并恢复快照', async () => {
    let refreshing = false, resolveRefresh!: (value: any) => void;
    native.invoke.mockImplementation((_cmd, args) => (refreshing && args.params.body === 'Saturn' ? new Promise(resolve => { resolveRefresh = resolve; }) : Promise.resolve(result(args.params.body, args.params.count))));
    const { rerender } = render(<AstroExtraReturnsOriginalPanel chart={chart} />);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('extrareturns', chart)).toBeTruthy());
    refreshing = true;
    const detail = dispatchRefresh('extrareturns');
    await waitFor(() => expect(resolveRefresh).toBeTypeOf('function'));
    const equalChart = structuredClone(chart);
    rerender(<AstroExtraReturnsOriginalPanel chart={equalChart} />);
    await act(async () => { resolveRefresh(result('Saturn', 5)); });
    await waitFor(() => expect(detail.snapshotText).toContain('月交返照'));
    expect(resolveTechniqueSnapshotForChart('extrareturns', equalChart)?.content).toBe(detail.snapshotText?.trim());
  });
});

describe('回归轴 · 太阳/月亮返照时间轴', () => {
  const chart = { params: { date: '1991/08/21', time: '14:30:00', zone: '+08:00', lat: '31n14', lon: '121e28', hsys: 10 } };
  const row = (year: number, solar: string, lunar: string, solarAsc: number, lunarAsc: number) => ({
    year, solarReturn: { datetime: solar, date: solar.slice(0, 10), time: solar.slice(11) }, lunarReturn: { datetime: lunar, date: lunar.slice(0, 10), time: lunar.slice(11) },
    solarAsc: { id: 'Asc', lon: solarAsc, sign: ['Aries', 'Taurus', 'Gemini', 'Cancer'][Math.floor(solarAsc / 30)], signlon: solarAsc % 30 },
    lunarAsc: { id: 'Asc', lon: lunarAsc, sign: ['Aries', 'Taurus', 'Gemini', 'Cancer'][Math.floor(lunarAsc / 30)], signlon: lunarAsc % 30 },
  });
  const rowsFor = (startYear: number, count: number) => ({
    rows: Array.from({ length: count }, (_, i) => row(startYear + i, `${startYear + i}-08-21 14:30:00`, `${startYear + i}-09-17 03:12:00`, 5.14, 95.22)),
  });
  const setRange = (start: string, count: string) => {
    fireEvent.change(screen.getByLabelText('回归轴起始年'), { target: { value: start } });
    fireEvent.change(screen.getByLabelText('回归轴年数'), { target: { value: count } });
  };
  beforeEach(() => {
    native.active = true;
    native.invoke.mockImplementation(async (_cmd: string, args: any) => rowsFor(Number(args.params.startYear), Number(args.params.count)));
  });

  it('支持公元前起始年并展示跨越公元前后、没有零年的真实回包', async () => {
    native.invoke.mockResolvedValue({ rows: [row(-1, '-0001-01-01 17:35:46', '-0001-01-18 14:38:55', 104.77, 79.70), row(1, '0002-01-01 05:16:45', '0001-01-07 13:03:23', 254.52, 42.14)] });
    render(<AstroReturnTimelineOriginalPanel chart={{ params: { ...chart.params, date: '-0002/01/01', ad: -1 } }} />);
    setRange('-1', '2');
    expect(await screen.findByText('-0001-01-01 17:35:46')).toBeTruthy();
    expect(screen.getByText('0001-01-07 13:03:23')).toBeTruthy();
    expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ startYear: -1, count: 2 }) }));
  });

  it('一次聚合调用取回逐年太阳/月亮返照时刻与两上升，全部来自原生求根', async () => {
    render(<AstroReturnTimelineOriginalPanel chart={chart} />);
    setRange('2024', '2');
    const table = await screen.findByRole('table', { name: '太阳月亮返照时间轴' });
    await waitFor(() => expect(table.querySelectorAll('tbody tr')).toHaveLength(2));
    expect(screen.getByText('2024-08-21 14:30:00')).toBeTruthy();
    expect(screen.getByText('2024-09-17 03:12:00')).toBeTruthy();
    expect(screen.getByText('2025-08-21 14:30:00')).toBeTruthy();
    expect(screen.getAllByText(/牡羊 5.14°/).length).toBe(2);
    expect(screen.getAllByText(/巨蟹 5.22°/).length).toBe(2);
    expect(native.invoke).toHaveBeenCalledWith('astro_predictive_native', { method: 'returns', params: expect.objectContaining({ startYear: 2024, count: 2 }) });
  });

  it('回归轴快照绑定本命来源，换盘后不继续提供旧正文', async () => {
    render(<AstroReturnTimelineOriginalPanel chart={chart} />);
    setRange('2024', '2');
    await screen.findByText('2024-08-21 14:30:00');
    await waitFor(() => expect(loadTechniqueSnapshot('returntimeline')?.meta).toMatchObject({ sourceSignature: sourceSignature(chart), startYear: 2024, count: 2 }));
    expect(resolveTechniqueSnapshotForChart('returntimeline', chart)).not.toBeNull();
    expect(resolveTechniqueSnapshotForChart('returntimeline', { ...chart, params: { ...chart.params, lon: '121e16' } })).toBeNull();
  });

  it('快照保留返照日期和上升点，刷新重新计算并返回原始正文', async () => {
    render(<AstroReturnTimelineOriginalPanel chart={chart} />);
    setRange('2024', '2');
    await waitFor(() => expect(loadTechniqueSnapshot('returntimeline')?.content).toContain('2024-08-21 14:30:00'));
    expect(loadTechniqueSnapshot('returntimeline')?.content).toContain('牡羊 5.14°');
    native.invoke.mockImplementation(async (_cmd: string, args: any) => ({ rows: rowsFor(Number(args.params.startYear), Number(args.params.count)).rows.map(r => ({ ...r, solarReturn: { ...r.solarReturn, datetime: r.solarReturn.datetime.replace('14:30:00', '16:45:00') } })) }));
    const detail = dispatchRefresh('returntimeline');
    await waitFor(() => expect(detail.snapshotText).toContain('2024-08-21 16:45:00'));
    expect(detail.snapshotText).toContain('牡羊 5.14°');
    expect(detail.snapshotText?.trim()).toBe(loadTechniqueSnapshot('returntimeline')?.content);
    expect(detail.snapshotText?.endsWith('\n')).toBe(true);
  });

  it('来源门禁改变后，完成的回归轴刷新不返回旧快照', async () => {
    const old = { ...chart, calculationId: 'old' }, next = { ...chart, calculationId: 'next' };
    setDirectionSnapshotSource(old);
    render(<AstroReturnTimelineOriginalPanel chart={old} />);
    setRange('2024', '2');
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('returntimeline', old)).not.toBeNull());
    const accepted = dispatchRefresh('returntimeline');
    await waitFor(() => expect(accepted.snapshotText).toBeTruthy());
    expect(accepted.snapshotText?.trim()).toBe(resolveTechniqueSnapshotForChart('returntimeline', old)?.content);
    act(() => setDirectionSnapshotSource(next));
    let finish!: (value: any) => void;
    native.invoke.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const rejected = dispatchRefresh('returntimeline');
    await waitFor(() => expect(finish).toBeTypeOf('function'));
    await act(async () => { finish(rowsFor(2024, 2)); await Promise.resolve(); });
    expect(rejected.snapshotText || '').toBe('');
  });

  it('旧区间的刷新迟到时不能覆盖新结果或返回旧快照', async () => {
    render(<AstroReturnTimelineOriginalPanel chart={chart} />);
    setRange('2024', '2');
    await waitFor(() => expect(loadTechniqueSnapshot('returntimeline')?.content).toContain('2024-08-21'));
    let resolveOld!: (value: any) => void;
    native.invoke.mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve; }));
    const detail = dispatchRefresh('returntimeline');
    await waitFor(() => expect(resolveOld).toBeTypeOf('function'));
    fireEvent.change(screen.getByLabelText('回归轴起始年'), { target: { value: '2025' } });
    await waitFor(() => expect(loadTechniqueSnapshot('returntimeline')?.content).toContain('区间：2025 年起 2 年'));
    await act(async () => { resolveOld(rowsFor(2024, 2)); await Promise.resolve(); });
    expect(detail.snapshotText).toBeUndefined();
    expect(loadTechniqueSnapshot('returntimeline')?.content).toContain('区间：2025 年起 2 年');
  });

  it('AI 刷新请求在途或失败时不向已挂载的快照提供旧结果', async () => {
    render(<AstroReturnTimelineOriginalPanel chart={chart} />);
    setRange('2024', '2');
    await waitFor(() => expect(collectMountedAiSnapshots().some(x => x.id === 'direction.returntimeline')).toBe(true));
    let rejectRefresh!: (error: Error) => void;
    native.invoke.mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectRefresh = reject; }));
    const detail = dispatchRefresh('returntimeline');
    await waitFor(() => expect(rejectRefresh).toBeTypeOf('function'));
    expect(resolveTechniqueSnapshotForChart('returntimeline', chart)).toBeNull();
    expect(collectMountedAiSnapshots().some(x => x.id === 'direction.returntimeline')).toBe(false);
    await act(async () => { rejectRefresh(Error('刷新失败')); await Promise.resolve(); });
    expect(detail.snapshotText).toBe('');
    expect(collectMountedAiSnapshots().some(x => x.id === 'direction.returntimeline')).toBe(false);
  });

  it('同一命盘改年数时保留旧表等待计算，但不能把旧表提供给 AI', async () => {
    render(<AstroReturnTimelineOriginalPanel chart={chart} />);
    setRange('2024', '2');
    await waitFor(() => expect(loadTechniqueSnapshot('returntimeline')?.content).toContain('2024-08-21'));
    let resolveNext!: (value: any) => void;
    native.invoke.mockImplementationOnce(() => new Promise(resolve => { resolveNext = resolve; }));
    fireEvent.change(screen.getByLabelText('回归轴年数'), { target: { value: '3' } });
    await waitFor(() => expect(resolveNext).toBeTypeOf('function'));
    expect(screen.getByRole('table', { name: '太阳月亮返照时间轴' }).querySelectorAll('tbody tr')).toHaveLength(2);
    expect(screen.getByLabelText('回归轴太阳月亮返照时间轴')).toHaveAttribute('aria-busy', 'true');
    expect(resolveTechniqueSnapshotForChart('returntimeline', chart)).toBeNull();
    expect(collectMountedAiSnapshots().some(x => x.id === 'direction.returntimeline')).toBe(false);
    await act(async () => { resolveNext(rowsFor(2024, 3)); await Promise.resolve(); });
    await waitFor(() => expect(screen.getByRole('table', { name: '太阳月亮返照时间轴' }).querySelectorAll('tbody tr')).toHaveLength(3));
    expect(loadTechniqueSnapshot('returntimeline')?.content).toContain('区间：2024 年起 3 年');
  });

  it('无效的数字草稿即使数值相同，也立即撤回旧 AI 快照', async () => {
    render(<AstroReturnTimelineOriginalPanel chart={chart} />);
    setRange('2024', '2');
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('returntimeline', chart)).not.toBeNull());
    fireEvent.change(screen.getByLabelText('回归轴起始年'), { target: { value: '2024.0' } });
    expect(resolveTechniqueSnapshotForChart('returntimeline', chart)).toBeNull();
    expect(collectMountedAiSnapshots().some(item => item.id === 'direction.returntimeline')).toBe(false);
    expect(screen.getByText(/区间无效.*上次结果/)).toBeTruthy();
  });

  it('换命盘时立即隐藏旧表，新的命盘请求失败也不能复用旧快照', async () => {
    const view = render(<AstroReturnTimelineOriginalPanel chart={chart} />);
    setRange('2024', '2');
    await waitFor(() => expect(loadTechniqueSnapshot('returntimeline')?.content).toContain('2024-08-21'));
    let rejectNext!: (error: Error) => void;
    native.invoke.mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectNext = reject; }));
    const changed = { ...chart, params: { ...chart.params, lon: '121e16' } };
    view.rerender(<AstroReturnTimelineOriginalPanel chart={changed} />);
    await waitFor(() => expect(rejectNext).toBeTypeOf('function'));
    expect(screen.queryByRole('table', { name: '太阳月亮返照时间轴' })).toBeNull();
    expect(resolveTechniqueSnapshotForChart('returntimeline', changed)).toBeNull();
    await act(async () => { rejectNext(Error('计算失败')); await Promise.resolve(); });
    expect(await screen.findByRole('alert')).toHaveTextContent('计算失败');
    expect(collectMountedAiSnapshots().some(x => x.id === 'direction.returntimeline')).toBe(false);
  });

  it('网页环境同样发起真实聚合请求，不使用模拟时间轴', async () => {
    native.active = false;
    render(<AstroReturnTimelineOriginalPanel chart={chart} />);
    const table = await screen.findByRole('table', { name: '太阳月亮返照时间轴' });
    await waitFor(() => expect(table.querySelectorAll('tbody tr').length).toBeGreaterThan(0));
    expect(native.invoke).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({ method: 'returns' }));
  });

  it('缺出生日期时拒绝；回包行数不足时报错且不写入任何行', async () => {
    render(<AstroReturnTimelineOriginalPanel chart={{ params: { zone: '+08:00' } }} />);
    expect(await screen.findByRole('status')).toHaveTextContent(/需要真实本命出生日期/);
    expect(native.invoke).not.toHaveBeenCalled();
    native.invoke.mockImplementation(async () => ({ rows: [row(2024, '2024-08-21 14:30:00', '2024-09-17 03:12:00', 5.14, 95.22)] }));
    render(<AstroReturnTimelineOriginalPanel chart={chart} />);
    fireEvent.change(screen.getAllByLabelText('回归轴起始年')[1], { target: { value: '2024' } });
    fireEvent.change(screen.getAllByLabelText('回归轴年数')[1], { target: { value: '3' } });
    expect(await screen.findByText(/未返回完整的 3 年/)).toBeTruthy();
    expect(screen.queryByRole('table', { name: '太阳月亮返照时间轴' })).toBeNull();
  });
});
