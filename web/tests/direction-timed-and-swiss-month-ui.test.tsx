import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { chooseSelectValue, chooseSelectOption } from './helpers/select';
import { AstroProfectionOriginalPanel } from '../src/direction/AstroProfectionOriginalPanel';
import { AstroSolarArcOriginalPanel } from '../src/direction/AstroSolarArcOriginalPanel';
import { SwissEphemerisPanel } from '../src/direction/AstroSwissOriginalPanels';
import { TechniqueVisibility } from '../src/pages/technique/TechniqueVisibility';

const native = vi.hoisted(() => ({ rpc: vi.fn(), invalidate: vi.fn() }));
vi.mock('../src/direction/astroPredictiveNativeRpc', () => ({ invokeAstroPredictiveNative: native.rpc }));
vi.mock('../src/ai/techniqueSnapshots', () => ({ saveTechniqueSnapshot: vi.fn(), invalidateTechniqueSnapshot: native.invalidate }));
vi.mock('../src/direction/AstroReturnComparisonWheel', () => ({ AstroReturnComparisonWheel: () => <div>双盘</div> }));
vi.mock('../src/direction/ReturnMobilePositions', () => ({ ReturnMobilePositions: () => null }));
vi.mock('../src/direction/AstroSwissEventTimelinePanel', () => ({
  SwissEphemerisEvents: () => {
    const [open, setOpen] = useState(false);
    return <label><input type="checkbox" checked={open} onChange={e => setOpen(e.target.checked)} />计算星历事件</label>;
  },
}));
vi.mock('../src/direction/AstroSwissObservationPanel', () => ({ SwissObservationsPanel: () => <p>观测数据</p> }));
vi.mock('../src/direction/AstroOriginalCyclesAuditPanel', () => ({ AstroOriginalCyclesAuditPanel: () => <p>慢星周期</p> }));
vi.mock('../src/direction/AstroOriginalDerivedPanel', () => ({ AstroOriginalDerivedPanel: () => <p>派生盘</p> }));

describe('太阳弧与小限侧栏面板', () => {
  const chart = {
    params: { date: '1990/01/01', time: '12:00:00', zone: '+08:00', lat: '30n00', lon: '120e00' },
    result: { chart: { objects: [{ id: 'Sun', lon: 280 }, { id: 'Moon', lon: 320 }, { id: 'Asc', lon: 15 }], houses: [] }, lots: [] },
  };
  const result = {
    date: '2026-01-01 12:00:00',
    chart: { objects: [{ id: 'Sun', lon: 305 }], aspects: [{ directId: 'Sun', objects: [{ natalId: 'Moon', aspect: 90, delta: 0.125 }] }] },
    lots: [],
  };
  const panels = [
    { name: '太阳弧', method: 'solar_arc', label: '太阳弧对本命相位', Component: AstroSolarArcOriginalPanel },
    { name: '小限', method: 'profection', label: '小限对本命相位', Component: AstroProfectionOriginalPanel },
  ] as const;

  beforeEach(() => { localStorage.clear(); native.rpc.mockReset().mockResolvedValue(result); native.invalidate.mockClear(); });

  it.each(panels)('$name 使用紧凑时间选择与真实相位表', async ({ name, method, label, Component }) => {
    render(<Component chart={chart} />);
    const side = screen.getByRole('region', { name: `${name}设置` });
    expect(within(side).getByRole('heading', { name: name === '小限' ? '小限法' : name })).toBeInTheDocument();
    expect(within(side).getByText('口径说明')).toBeInTheDocument();
    expect(screen.queryByLabelText(`${name}目标年份`)).toBeNull();
    const table = await screen.findByRole('table', { name: label });
    const layout = side.closest('.timed-workbench');
    expect(layout).toHaveAttribute('data-workbench-columns', 'chart-side-stacked');
    const [settings, wheel, results] = Array.from(layout!.children) as HTMLElement[];
    expect(settings).toContainElement(side);
    expect(within(wheel).getByText('双盘')).toBeInTheDocument();
    expect(results).toContainElement(table);
    expect(settings).toHaveClass('xy-chart-side-settings');
    expect(wheel.querySelector('.xy-chart-side-stage')).toBeTruthy();
    expect(results).toHaveClass('xy-chart-side-results');
    expect(table).toHaveTextContent('太阳');
    expect(table).toHaveTextContent('月亮');
    expect(table).toHaveTextContent('0.125');
    fireEvent.click(within(side).getByRole('button', { name: `${name}时间选择` }));
    const year = within(screen.getByRole('dialog', { name: `${name}时间编辑器` })).getByLabelText('年份');
    fireEvent.change(year, { target: { value: '2030' } });
    fireEvent.blur(year);
    await waitFor(() => expect(native.rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ method, params: expect.objectContaining({ datetime: expect.stringMatching(/^2030-/) }) })));
  });

  it.each(panels)('$name 同一本命重算保留并标明旧结果，换本命立即清除旧表', async ({ name, label, Component }) => {
    let finish!: (value: typeof result) => void;
    native.rpc.mockResolvedValueOnce(result).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const view = render(<Component chart={chart} />);
    await screen.findByRole('table', { name: label });
    chooseSelectValue(`${name}相位容许度`, '2');
    expect(screen.getByRole('status')).toHaveTextContent('更新中');
    expect(screen.getByRole('table', { name: label })).toHaveTextContent('0.125');
    expect(native.invalidate).toHaveBeenCalled();
    const next = { ...chart, params: { ...chart.params, date: '1991/01/01' } };
    native.rpc.mockResolvedValueOnce({ ...result, chart: { ...result.chart, aspects: [{ directId: 'Sun', objects: [{ natalId: 'Moon', aspect: 90, delta: 0.75 }] }] } });
    view.rerender(<Component chart={next} />);
    expect(screen.queryByRole('table', { name: label })).toBeNull();
    await waitFor(() => expect(screen.getByRole('table', { name: label })).toHaveTextContent('0.750'));
    await act(async () => finish(result));
    expect(screen.getByRole('table', { name: label })).toHaveTextContent('0.750');
  });

  it('小限摘要按年、月、日切换并保留可选起算点', async () => {
    render(<AstroProfectionOriginalPanel chart={chart} />);
    await screen.findByRole('table', { name: '小限对本命相位' });
    const tabs = screen.getByRole('tablist', { name: '小限推进粒度' });
    const year = within(tabs).getByRole('tab', { name: '年' });
    expect(year).toHaveAttribute('aria-selected', 'true');
    year.focus();
    fireEvent.keyDown(year, { key: 'ArrowRight' });
    const month = within(tabs).getByRole('tab', { name: '月' });
    await waitFor(() => expect(month).toHaveFocus());
    expect(month).toHaveAttribute('aria-selected', 'true');
    const summary = screen.getByRole('tabpanel', { name: /小限摘要/ });
    expect(month.getAttribute('aria-controls')).toBe(summary.id);
    expect(summary.getAttribute('aria-labelledby')?.split(' ')).toContain(month.id);
    expect(summary).toHaveTextContent('月小限');
    chooseSelectValue('小限起算点', 'moon');
    expect(screen.getByRole('tabpanel', { name: /小限摘要/ })).toHaveTextContent('自月亮');
  });

  it.each(panels)('$name 同一命主换计算口径时保留旧结果并提示，失败后可重试', async ({ name, label, Component }) => {
    let reject!: (reason: Error) => void;
    native.rpc.mockResolvedValueOnce(result).mockImplementationOnce(() => new Promise((_, fail) => { reject = fail; }));
    const view = render(<Component chart={chart} />);
    await screen.findByRole('table', { name: label });
    view.rerender(<Component chart={{ ...chart, params: { ...chart.params, hsys: 1 } }} />);
    expect(screen.getByRole('status')).toHaveTextContent('更新中');
    expect(screen.getByRole('table', { name: label })).toHaveTextContent('0.125');
    await act(async () => reject(new Error('网络中断')));
    expect(screen.getByRole('alert')).toHaveTextContent('网络中断');
    expect(screen.getByRole('alert')).toHaveTextContent('上次结果');
    native.rpc.mockResolvedValueOnce({ ...result, chart: { ...result.chart, aspects: [{ directId: 'Sun', objects: [{ natalId: 'Moon', aspect: 90, delta: 0.5 }] }] } });
    fireEvent.click(screen.getByRole('button', { name: '确定' }));
    await waitFor(() => expect(screen.getByRole('table', { name: label })).toHaveTextContent('0.500'));
  });

  it.each(panels)('$name 拒绝不完整响应并允许重新计算', async ({ Component }) => {
    native.rpc.mockResolvedValueOnce({ chart: {} });
    render(<Component chart={chart} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('缺少星体位置');
    expect(screen.queryByText('双盘')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '确定' }));
    expect(await screen.findByText('双盘')).toBeInTheDocument();
  });

  it('小限粒度支持方向键切换，且不重复请求本命推算', async () => {
    render(<AstroProfectionOriginalPanel chart={chart} />);
    await screen.findByRole('table', { name: '小限对本命相位' });
    const annual = screen.getByRole('tab', { name: '年' });
    annual.focus();
    fireEvent.keyDown(annual, { key: 'ArrowRight' });
    await waitFor(() => expect(screen.getByRole('tab', { name: '月' })).toHaveFocus());
    expect(screen.getByRole('tab', { name: '月' })).toHaveAttribute('aria-selected', 'true');
    expect(native.rpc).toHaveBeenCalledTimes(1);
  });

  it('无效相位数值不会显示为零', async () => {
    native.rpc.mockResolvedValueOnce({ ...result, chart: { ...result.chart, aspects: [{ directId: 'Sun', objects: [{ natalId: 'Moon', aspect: null, delta: null }] }] } });
    render(<AstroSolarArcOriginalPanel chart={chart} />);
    const table = await screen.findByRole('table', { name: '太阳弧对本命相位' });
    expect(within(table).getAllByText('—')).toHaveLength(2);
    expect(table).not.toHaveTextContent('0.000');
  });
});

describe('瑞士星历月表手机扩展与骨架状态', () => {
  beforeEach(() => {
    native.rpc.mockReset().mockImplementation(async (_name, payload) => ({
      year: payload.params.year, month: payload.params.month,
      rows: [{ date: `${payload.params.year}-${String(payload.params.month).padStart(2, '0')}-01`, positions: [{ id: 'Sun', lon: 15, sign: 'Aries', signlon: 15, speed: 1 }] }],
    }));
    vi.stubGlobal('matchMedia', (query: string) => ({
      media: query, matches: query === '(max-width: 767px)' || query === '(max-width: 1023px)',
      addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(),
    }));
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('手机月表首屏显示真实数据，参数和扩展面板保持各自状态', async () => {
    const page = render(<TechniqueVisibility.Provider value><SwissEphemerisPanel chartParams={{ zone: '+08:00' }} /></TechniqueVisibility.Provider>);
    expect(await screen.findByRole('table', { name: '瑞士星历抽样日期表' })).toBeVisible();
    expect(screen.getByLabelText('星历年份')).not.toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: '月表参数' }));
    const settings = screen.getByRole('dialog', { name: '月表参数' });
    fireEvent.change(within(settings).getByLabelText('星历年份'), { target: { value: '2024' } });
    chooseSelectOption('星历月份', '4月');
    fireEvent.click(within(settings).getByRole('button', { name: '关闭' }));
    await waitFor(() => expect(screen.getByRole('table', { name: '瑞士星历抽样日期表' })).toHaveTextContent('2024-04-01'));
    expect(native.rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ year: 2024, month: 4 }) }));
    fireEvent.click(screen.getByRole('button', { name: '月表扩展' }));
    let extras = screen.getByRole('dialog', { name: '月表扩展' });
    fireEvent.click(within(extras).getByRole('checkbox', { name: '计算星历事件' }));
    fireEvent.click(within(extras).getByRole('button', { name: '关闭' }));
    fireEvent.click(screen.getByRole('button', { name: '月表扩展' }));
    extras = screen.getByRole('dialog', { name: '月表扩展' });
    expect(within(extras).getByRole('checkbox', { name: '计算星历事件' })).toBeChecked();
    page.rerender(<TechniqueVisibility.Provider value><SwissEphemerisPanel chartParams={{ zone: '+08:00' }} active={false} /></TechniqueVisibility.Provider>);
    expect(screen.queryByRole('button', { name: '月表参数' })).toBeNull();
  });

  it('首次计算月表时显示骨架，结果返回后显示表格', async () => {
    let finish!: (value: unknown) => void;
    native.rpc.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    render(<SwissEphemerisPanel chartParams={{ zone: '+08:00' }} />);
    expect(screen.getByTestId('technique-skeleton')).toHaveTextContent('正在计算星历月表');
    expect(screen.queryByRole('table', { name: '瑞士星历抽样日期表' })).toBeNull();
    await act(async () => finish({ year: 2026, month: 11, rows: [{ date: '2026-11-01', positions: [{ id: 'Sun', lon: 15 }] }] }));
    expect(await screen.findByRole('table', { name: '瑞士星历抽样日期表' })).toBeVisible();
    expect(screen.queryByTestId('technique-skeleton')).toBeNull();
  });
});
