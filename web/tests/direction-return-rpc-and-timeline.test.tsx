import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { chooseSelectValue, openSelect } from './helpers/select';
import { readReturnYear, setReturnYear } from './helpers/returnTimeV3132';
import { returnViewValue, waitForReturnView, changeReturnView } from './helpers/returnV3132';
import { AstroSolarLunarReturnOriginalPanel } from '../src/direction/AstroSolarLunarReturnOriginalPanel';
import { AstroReturnTimelineOriginalPanel } from '../src/direction/AstroReturnTimelineOriginalPanel';
import { TestDirectionBoard as AstroDirectBoard } from './support/directionRadixFixture';
import { ChartDisplayOptions } from '../src/renderers/astroSettings/ChartDisplayOptions';
import { AstroSettingsSidebar } from '../src/renderers/astro/AstroSettingsSidebar';
import { classicalGlobalValue, setClassicalChartGlobal } from '../src/renderers/astroClassical/classicalChartGlobals.js';
import { __resetTechniqueSnapshots, resolveTechniqueSnapshot } from '../src/ai/techniqueSnapshots';
import { __resetReturnSettingsSession } from '../src/renderers/astroSettings/returnSettingsSession';
import { TechniqueVisibility } from '../src/pages/technique/TechniqueVisibility';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc', () => ({ invokeAstroPredictiveNative: rpc }));

const BASE_PARAMS = { date: '1990/01/01', time: '12:00:00', zone: '+08:00', lat: '30n00', lon: '120e00' };
const makeChart = (date = '1990/01/01', overrides: Record<string, string> = {}) => ({
  kind: 'astrology', params: { ...BASE_PARAMS, date, ...overrides }, result: { chart: { objects: [{ id: 'Sun', lon: 280 }], houses: [] } },
}) as any;
const makeReturnResult = (date = '2026-01-01 12:00:00') => ({
  date, pos: { lat: 30, lon: 120 }, chart: { objects: [{ id: 'Sun', lon: 280 }], aspects: [] },
  dirParams: { date: '2026-01-01', time: '12:00:00', zone: '+08:00' }, dirChart: { chart: { objects: [{ id: 'Sun', lon: 280 }], houses: [] }, lots: [] },
});
const makeTimelineResponse = (year: number, count: number) => ({
  rows: Array.from({ length: count }, (_, i) => {
    const y = year + i;
    return { year: y, solarReturn: { datetime: `${y}-01-01 10:00:00` }, lunarReturn: { datetime: `${y}-01-15 10:00:00` }, solarAsc: { id: 'Asc', lon: 7.23 }, lunarAsc: { id: 'Asc', lon: 52.83 } };
  }),
});

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('direction-return-global-options', () => {
  const openDrawer = () => { fireEvent.click(screen.getByRole('button', { name: '星运工具（桌面）' })); fireEvent.click(screen.getByRole('button', { name: '显示与样式' })); };
  const radio = (name: string) => within(screen.getByRole('radiogroup', { name: '太阳返照法' })).getByRole('radio', { name });
  beforeEach(() => { localStorage.clear(); __resetTechniqueSnapshots(); setClassicalChartGlobal('solarReturnVariant', 'precise'); setClassicalChartGlobal('returnLatitudeMode', 'ecliptic'); __resetReturnSettingsSession(); rpc.mockReset().mockResolvedValue(makeReturnResult()); });
  afterEach(() => { __resetTechniqueSnapshots(); setClassicalChartGlobal('solarReturnVariant', 'precise'); setClassicalChartGlobal('returnLatitudeMode', 'ecliptic'); });

  it('共享设置实时重算太阳返照，加载及失败时旧快照失效，并同步页面选择与持久偏好', async () => {
    let finish!: (value: any) => void;
    rpc.mockResolvedValueOnce(makeReturnResult()).mockImplementationOnce(() => new Promise(r => { finish = r; })).mockResolvedValue(makeReturnResult('2026-01-02 12:00:00'));
    render(<><ChartDisplayOptions /><AstroSolarLunarReturnOriginalPanel type="solar" chart={makeChart()} /></>);
    await waitFor(() => expect(resolveTechniqueSnapshot('solarreturn')).not.toBeNull());
    fireEvent.click(radio('希腊式（月定上升）'));
    await waitFor(() => expect(finish).toBeTypeOf('function'));
    expect(classicalGlobalValue('solarReturnVariant')).toBe('hellenistic');
    fireEvent.click(screen.getByText('更多返照设置'));
    expect(screen.getByRole('combobox', { name: '太阳返照流派' })).toHaveAttribute('data-value', 'hellenistic');
    expect(resolveTechniqueSnapshot('solarreturn')).toBeNull();
    expect(rpc.mock.calls.at(-1)?.[1].params.solarReturnVariant).toBe('hellenistic');
    await act(async () => finish(makeReturnResult('2026-01-03 12:00:00')));
    await waitFor(() => expect(resolveTechniqueSnapshot('solarreturn')?.meta?.variant).toBe('hellenistic'));
    chooseSelectValue('返照落宫投影', 'withLatitude');
    await waitFor(() => expect(rpc.mock.calls.at(-1)?.[1].params.returnLatitudeMode).toBe('withLatitude'));
    expect(classicalGlobalValue('returnLatitudeMode')).toBe('withLatitude');
    expect(within(screen.getByRole('radiogroup', { name: '返照落宫投影' })).getByRole('radio', { name: '计入黄纬（Umar al-Tabari 法）' })).toBeChecked();
  });
  it('命盘显式返照参数优先于启动时的全局偏好；共享设置再次修改后立刻生效', async () => {
    setClassicalChartGlobal('solarReturnVariant', 'hellenistic');
    render(<><ChartDisplayOptions /><AstroSolarLunarReturnOriginalPanel type="solar" chart={{ ...makeChart(), params: { ...BASE_PARAMS, solarReturnVariant: 'precise', returnLatitudeMode: 'ecliptic' } }} /></>);
    await waitFor(() => expect(rpc).toHaveBeenCalled());
    expect(rpc.mock.calls.at(-1)?.[1].params.solarReturnVariant).toBe('precise');
    act(() => setClassicalChartGlobal('solarReturnVariant', 'precise'));
    fireEvent.click(radio('希腊式（月定上升）'));
    await waitFor(() => expect(rpc.mock.calls.at(-1)?.[1].params.solarReturnVariant).toBe('hellenistic'));
  });
  it('星运抽屉展示当前命盘设置，切换、关闭重开及技法往返均保持同一有效值', async () => {
    setClassicalChartGlobal('solarReturnVariant', 'hellenistic');
    render(<AstroDirectBoard chart={{ ...makeChart(), params: { ...BASE_PARAMS, solarReturnVariant: 'precise', returnLatitudeMode: 'ecliptic' } }} />);
    fireEvent.click(screen.getByTitle('太阳重返本命黄经返照盘'));
    await waitForReturnView('返照盘');
    openDrawer(); expect(radio('精确回归（现代）')).toBeChecked();
    fireEvent.click(radio('希腊式（月定上升）'));
    await waitFor(() => expect(rpc.mock.calls.at(-1)?.[1].params.solarReturnVariant).toBe('hellenistic'));
    fireEvent.click(screen.getByRole('button', { name: '关闭抽屉' }));
    fireEvent.click(screen.getByTitle('各大行星回归周期时间轴'));
    fireEvent.click(screen.getByTitle('太阳重返本命黄经返照盘'));
    await waitFor(() => expect(rpc.mock.calls.at(-1)?.[1].params.solarReturnVariant).toBe('hellenistic'));
    openDrawer(); expect(radio('希腊式（月定上升）')).toBeChecked();
  });
  it('星运离开并重新进入同一命盘后，刚修改的返照选项仍覆盖该盘原来的保存值', () => {
    const explicit = { ...makeChart(), params: { ...BASE_PARAMS, date: '1991/01/01', solarReturnVariant: 'precise', returnLatitudeMode: 'ecliptic' } };
    const first = render(<AstroDirectBoard chart={explicit} />);
    openDrawer(); fireEvent.click(radio('希腊式（月定上升）')); first.unmount();
    render(<AstroDirectBoard chart={explicit} />); openDrawer();
    expect(radio('希腊式（月定上升）')).toBeChecked();
  });
  it('本命设置先显示命盘保存的返照选项，修改后进入星运使用同一有效值', () => {
    setClassicalChartGlobal('solarReturnVariant', 'hellenistic');
    const explicit = { ...makeChart(), params: { ...BASE_PARAMS, date: '1992/01/01', solarReturnVariant: 'precise', returnLatitudeMode: 'ecliptic' } };
    const natal = render(<AstroSettingsSidebar chartData={explicit} />);
    fireEvent.click(screen.getByTitle('切换显示与样式'));
    expect(radio('精确回归（现代）')).toBeChecked();
    fireEvent.click(radio('希腊式（月定上升）')); natal.unmount();
    render(<AstroDirectBoard chart={explicit} />); openDrawer();
    expect(radio('希腊式（月定上升）')).toBeChecked();
  });
  it('同生辰的不同存档各自保留本次返照设置，切回原档仍恢复修改', () => {
    const a = { ...makeChart(), id: 'chart-a', params: { ...BASE_PARAMS, date: '1993/01/01', solarReturnVariant: 'precise' } };
    const view = render(<AstroDirectBoard chart={a} />);
    openDrawer(); fireEvent.click(radio('希腊式（月定上升）')); view.unmount();
    const second = render(<AstroDirectBoard chart={{ ...a, id: 'chart-b' }} />);
    openDrawer(); expect(radio('精确回归（现代）')).toBeChecked(); second.unmount();
    render(<AstroDirectBoard chart={a} />); openDrawer(); expect(radio('希腊式（月定上升）')).toBeChecked();
  });
  it('修改返照口径后重算本命盘，将当前修改写入新盘的顶层和选项', () => {
    const recalculate = vi.fn();
    const explicit = { ...makeChart(), id: 'chart-recalculate', params: { ...BASE_PARAMS, date: '1994/01/01', solarReturnVariant: 'precise', returnLatitudeMode: 'ecliptic' } };
    render(<AstroSettingsSidebar chartData={explicit} onRecalculate={recalculate} />);
    fireEvent.click(screen.getByTitle('切换显示与样式'));
    fireEvent.click(radio('希腊式（月定上升）'));
    fireEvent.click(screen.getByRole('button', { name: '关闭抽屉' }));
    fireEvent.click(screen.getByRole('button', { name: '重算盘面' }));
    expect(recalculate).toHaveBeenCalledTimes(1);
    expect(recalculate.mock.calls[0][0]).toMatchObject({ solarReturnVariant: 'hellenistic', options: { solarReturnVariant: 'hellenistic' } });
  });
});

describe('direction-return-tab-persistence', () => {
  beforeEach(() => { localStorage.clear(); __resetReturnSettingsSession(); rpc.mockReset().mockResolvedValue(makeReturnResult()); });

  it.each([['太阳', '太阳重返本命黄经返照盘', 'solar', '35n00', '139e00', '3'], ['月亮', '月亮重返本命月运返照盘', 'lunar', '40s00', '74w00', '4']])('%s返照切换技法后按参考保留地点、容许度、视图与目标年份', async (_label, title, kind, lat, lon, orb) => {
    render(<AstroDirectBoard chart={makeChart()} />);
    const open = () => fireEvent.click(screen.getByTitle(title));
    open(); await waitForReturnView('返照盘');
    const orbTrigger = openSelect('返照相位容许度');
    expect(screen.getByRole('option', { name: '5度' })).toBeInTheDocument();
    fireEvent.keyDown(orbTrigger, { key: 'Escape' });
    setReturnYear(2031);
    if (kind === 'lunar') chooseSelectValue('返照步长', '1y');
    chooseSelectValue('返照相位容许度', orb);
    fireEvent.click(screen.getByRole('checkbox', { name: '返照地点不同于本命地' }));
    fireEvent.change(screen.getByLabelText('返照地点纬度'), { target: { value: lat } });
    fireEvent.change(screen.getByLabelText('返照地点经度'), { target: { value: lon } });
    fireEvent.click(screen.getByRole('button', { name: '提交返照设置' }));
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ returnType: kind, asporb: Number(orb), returnLat: lat, returnLon: lon }) })));
    changeReturnView('对比盘');
    fireEvent.click(screen.getByTitle('各大行星象征度数弧推进'));
    await screen.findByLabelText('行星弧向运');
    rpc.mockClear(); open(); await waitForReturnView('对比盘');
    expect(readReturnYear()).toBe('2031');
    expect(screen.getByRole('combobox', { name: '返照显示' })).toHaveAttribute('data-value', returnViewValue('对比盘'));
    if (kind === 'lunar') expect(screen.getByRole('combobox', { name: '返照步长' })).toHaveAttribute('data-value', '1y');
    expect(screen.getByRole('combobox', { name: '返照相位容许度' })).toHaveAttribute('data-value', orb);
    expect(screen.getByLabelText('返照地点纬度')).toHaveValue(lat);
    expect(screen.getByLabelText('返照地点经度')).toHaveValue(lon);
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ returnType: kind, targetDate: expect.stringMatching(/^2031\//), asporb: Number(orb), returnLat: lat, returnLon: lon }) })));
  });
  it.each([['太阳', '太阳重返本命黄经返照盘', 'solar', true], ['月亮', '月亮重返本命月运返照盘', 'lunar', false]])('%s返照换出生地与时区时保留返照坐标，并用新本命重新请求', async (_label, title, kind, custom) => {
    const board = render(<AstroDirectBoard chart={makeChart()} />);
    fireEvent.click(screen.getByTitle(title)); await waitForReturnView('返照盘');
    if (custom) {
      fireEvent.click(screen.getByRole('checkbox', { name: '返照地点不同于本命地' }));
      fireEvent.change(screen.getByLabelText('返照地点纬度'), { target: { value: '35n00' } });
      fireEvent.change(screen.getByLabelText('返照地点经度'), { target: { value: '139e00' } });
    }
    chooseSelectValue('返照相位容许度', '3');
    fireEvent.click(screen.getByRole('button', { name: '提交返照设置' }));
    changeReturnView('对比盘');
    const lat = custom ? '35n00' : '30n00', lon = custom ? '139e00' : '120e00';
    board.rerender(<AstroDirectBoard chart={makeChart('1991/01/01', { lat: '39n54', lon: '116e24', zone: '+05:30' })} />);
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ date: '1991/01/01', lat: '39n54', lon: '116e24', returnType: kind, asporb: 3, returnLat: lat, returnLon: lon, returnZone: '+05:30' }) })));
    expect(screen.getByRole('checkbox', { name: '返照地点不同于本命地' })).toBeChecked();
    expect(screen.getByLabelText('返照地点纬度')).toHaveValue(lat);
    expect(screen.getByLabelText('返照地点经度')).toHaveValue(lon);
    expect(screen.getByRole('combobox', { name: '返照显示' })).toHaveAttribute('data-value', returnViewValue('对比盘'));
  });
  it.each([['太阳', '太阳重返本命黄经返照盘', 'solar'], ['月亮', '月亮重返本命月运返照盘', 'lunar']])('%s返照换本命后保留地点、容许度和视图，但结果从新本命重算', async (_label, title, kind) => {
    const board = render(<AstroDirectBoard chart={makeChart()} />);
    fireEvent.click(screen.getByTitle(title)); await waitForReturnView('返照盘');
    const originalYear = readReturnYear();
    setReturnYear(2031); chooseSelectValue('返照相位容许度', '3');
    fireEvent.click(screen.getByRole('checkbox', { name: '返照地点不同于本命地' }));
    fireEvent.change(screen.getByLabelText('返照地点纬度'), { target: { value: '35n00' } });
    fireEvent.change(screen.getByLabelText('返照地点经度'), { target: { value: '139e00' } });
    fireEvent.click(screen.getByRole('button', { name: '提交返照设置' }));
    changeReturnView('对比盘');
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ returnType: kind, asporb: 3, returnLat: '35n00', returnLon: '139e00' }) })));
    board.rerender(<AstroDirectBoard chart={makeChart('1991/01/01')} />);
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ date: '1991/01/01', returnType: kind, asporb: 3, returnLat: '35n00', returnLon: '139e00' }) })));
    expect(readReturnYear()).toBe(originalYear);
    expect(screen.getByRole('combobox', { name: '返照相位容许度' })).toHaveAttribute('data-value', '3');
    expect(screen.getByRole('checkbox', { name: '返照地点不同于本命地' })).toBeChecked();
    expect(screen.getByRole('combobox', { name: '返照显示' })).toHaveAttribute('data-value', returnViewValue('对比盘'));
  });
});

describe('direction-return-timeline-mobile-v3132', () => {
  const Supplement = () => { const [count, setCount] = useState(5); return <label>行星返照次数<input aria-label="行星返照次数" value={count} onChange={e => setCount(Number(e.target.value))} /></label>; };
  beforeEach(() => {
    rpc.mockReset().mockImplementation(async (_ep, args) => makeTimelineResponse(args.params.startYear, args.params.count));
    vi.stubGlobal('matchMedia', (q: string) => ({ media: q, matches: q === '(max-width: 767px)' || q === '(max-width: 1023px)', addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn() }));
  });

  it('手机先显示日月返照，区间与其他行星返照放入各自面板且保留状态', async () => {
    const page = render(<TechniqueVisibility.Provider value><AstroReturnTimelineOriginalPanel chart={{ params: BASE_PARAMS }} supplement={<Supplement />} /></TechniqueVisibility.Provider>);
    expect(await screen.findByRole('region', { name: '逐年返照结果' })).toBeVisible();
    expect(screen.getByLabelText('回归轴起始年')).not.toBeVisible();
    expect(screen.getByLabelText('行星返照次数')).not.toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: '回归轴参数' }));
    const settings = screen.getByRole('dialog', { name: '回归轴参数' });
    fireEvent.change(within(settings).getByLabelText('回归轴起始年'), { target: { value: '2024' } });
    fireEvent.change(within(settings).getByLabelText('回归轴年数'), { target: { value: '2' } });
    fireEvent.click(within(settings).getByRole('button', { name: '关闭' }));
    await waitFor(() => expect(screen.getByRole('region', { name: '逐年返照结果' })).toHaveTextContent('2024-01-15 10:00:00'));
    expect(screen.getByRole('region', { name: '逐年返照结果' }).querySelectorAll('article')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: '回归轴其他返照' }));
    fireEvent.change(within(screen.getByRole('dialog', { name: '回归轴其他返照' })).getByLabelText('行星返照次数'), { target: { value: '3' } });
    fireEvent.click(within(screen.getByRole('dialog', { name: '回归轴其他返照' })).getByRole('button', { name: '关闭' }));
    fireEvent.click(screen.getByRole('button', { name: '回归轴其他返照' }));
    expect(within(screen.getByRole('dialog', { name: '回归轴其他返照' })).getByLabelText('行星返照次数')).toHaveValue('3');
    page.rerender(<TechniqueVisibility.Provider value={false}><AstroReturnTimelineOriginalPanel chart={{ params: BASE_PARAMS }} supplement={<Supplement />} /></TechniqueVisibility.Provider>);
    expect(screen.queryByRole('button', { name: '回归轴参数' })).toBeNull();
  });
});

describe('direction-return-timeline-v3132', () => {
  beforeEach(() => { rpc.mockReset().mockImplementation(async (_ep, args) => makeTimelineResponse(args.params.startYear, args.params.count)); });

  it('头卡包含范围、说明与两个字段，修改即重算，不需要生成按钮', async () => {
    render(<AstroReturnTimelineOriginalPanel chart={{ params: BASE_PARAMS }} />);
    const header = screen.getByRole('heading', { name: /回归轴/ }).closest('header')!;
    expect(within(header).getByText(/逐年列出太阳返照/)).toBeTruthy();
    expect(within(header).getByLabelText('回归轴起始年')).toBeTruthy();
    expect(within(header).getByLabelText('回归轴年数')).toBeTruthy();
    expect(screen.queryByRole('button', { name: '生成时间轴' })).toBeNull();
    await screen.findByRole('table', { name: '太阳月亮返照时间轴' });
    fireEvent.change(screen.getByLabelText('回归轴年数'), { target: { value: '2' } });
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ count: 2 }) })));
    await waitFor(() => expect(screen.getByRole('table', { name: '太阳月亮返照时间轴' }).querySelectorAll('tbody tr')).toHaveLength(2));
  });
  it('同盘更新保留旧表并标明状态，失败后可重试', async () => {
    render(<AstroReturnTimelineOriginalPanel chart={{ params: BASE_PARAMS }} />);
    const table = await screen.findByRole('table', { name: '太阳月亮返照时间轴' });
    expect(table.querySelectorAll('tbody tr')).toHaveLength(12);
    let reject!: (error: Error) => void;
    rpc.mockImplementationOnce(() => new Promise((_r, fail) => { reject = fail; }));
    fireEvent.change(screen.getByLabelText('回归轴年数'), { target: { value: '2' } });
    await waitFor(() => expect(reject).toBeTypeOf('function'));
    expect(screen.getByText(/更新中.*上次结果/)).toBeTruthy();
    expect(table.querySelectorAll('tbody tr')).toHaveLength(12);
    await act(async () => { reject(Error('计算失败')); await Promise.resolve(); });
    expect(await screen.findByRole('alert')).toHaveTextContent('计算失败');
    expect(screen.getByText(/更新失败.*上次结果/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '重试计算' }));
    await waitFor(() => expect(screen.getByRole('table', { name: '太阳月亮返照时间轴' }).querySelectorAll('tbody tr')).toHaveLength(2));
    expect(screen.queryByText(/更新失败.*上次结果/)).toBeNull();
  });
  it('清空与未完成的年份输入不请求零年，恢复有效输入后重新计算', async () => {
    render(<AstroReturnTimelineOriginalPanel chart={{ params: BASE_PARAMS }} />);
    await screen.findByRole('table', { name: '太阳月亮返照时间轴' });
    const input = screen.getByLabelText('回归轴起始年') as HTMLInputElement;
    const calls = rpc.mock.calls.length;
    fireEvent.change(input, { target: { value: '' } });
    expect(input.value).toBe('');
    expect(screen.getByText(/区间无效.*上次结果/)).toBeTruthy();
    expect(rpc).toHaveBeenCalledTimes(calls);
    fireEvent.change(input, { target: { value: '2024' } });
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ startYear: 2024 }) })));
    expect(await screen.findByText('2024-01-01 10:00:00')).toBeTruthy();
  });
});
