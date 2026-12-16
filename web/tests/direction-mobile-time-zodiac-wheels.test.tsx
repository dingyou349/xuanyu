import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AstroSiderealProgressionPanel } from '../src/direction/AstroSiderealProgressionPanel';
import { SwissProgressionPanel } from '../src/direction/AstroSwissOriginalPanels';
import { setProgressionTime } from './helpers/progressionTime';
import { chooseSelectOption, chooseSelectValue, openSelect } from './helpers/select';

const native = vi.hoisted(() => ({ invoke: vi.fn(), chart: vi.fn() }));
vi.mock('../src/platform/tauriBridge', () => ({
  isTauri: () => true, invokeUniversalBackendRpc: native.invoke, calculateChartNative: native.chart,
}));
vi.mock('../src/direction/AstroReturnComparisonWheel', () => ({
  AstroReturnComparisonWheel: () => <div aria-label="推运双盘" />,
}));
vi.mock('../src/direction/ReturnMobilePositions', () => ({ ReturnMobilePositions: () => null }));

const calls = () => native.invoke.mock.calls.filter(([, args]) => args?.method === 'progressions');
const timeChart = { params: { date: '2000/01/01', time: '12:00:00', zone: '+08:00', lat: '30n00', lon: '120e00', hsys: 1 }, result: { chart: { objects: [{ id: 'Sun', lon: 280 }, { id: 'Moon', lon: 120 }] } } };
const wbChart = (id: string) => ({ calculationId: id, params: { date: '1990/01/01', time: '12:00:00', zone: '+08:00', lat: '30n00', lon: '120e00' }, result: { chart: { objects: [{ id: 'Sun', lon: 280 }] } } });
const stubMobile = () => vi.stubGlobal('matchMedia', (query: string) => ({
  media: query, matches: query === '(max-width: 767px)',
  addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(),
}));
const mkResponse = (extra: Record<string, unknown>, lonBase: number, sign: string, signlonOffset: number, withAspects = false) => ({
  ageDays: 100, ...extra,
  methods: ['secondary', 'tertiary', 'minor'].map((method, index) => ({
    method, label: method, jd: 2450000,
    progressedDate: { date: withAspects ? `1990-02-0${index + 1}` : '2000-02-01', time: '10:00:00' },
    positions: [{ id: 'Sun', lon: lonBase + (withAspects ? index : 0), sign, signlon: withAspects ? signlonOffset + index : 0, speed: 1 }],
    aspectsToNatal: withAspects ? [{ a: 'Sun', b: 'Moon', aspect: 90, orb: 0.5 }] : [],
  })),
});

beforeEach(() => { localStorage.clear(); native.invoke.mockReset(); native.chart.mockReset(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('手机恒星推运快捷时间', () => {
  beforeEach(() => {
    native.invoke.mockResolvedValue(mkResponse({ zodiacal: 'Sidereal', siderealAyanamsa: 'lahiri', ayanamsaValue: 23 }, 300, 'Aquarius', 0));
    native.chart.mockResolvedValue(timeChart);
  });

  it('快捷输入和步进按本盘时区更新目标时刻，并保留相位与岁差选项', async () => {
    render(<AstroSiderealProgressionPanel chart={timeChart} />);
    await waitFor(() => expect(calls()).toHaveLength(1));
    expect(screen.getByRole('combobox', { name: '恒星推运时间步长' })).toHaveTextContent('四分钟');
    openSelect('恒星推运时间步长');
    expect(screen.getAllByRole('option').map(o => o.getAttribute('data-value'))).toEqual(['1y', '1mo', '1d', '1h', '4m']);
    fireEvent.keyDown(screen.getByRole('combobox', { name: '恒星推运时间步长' }), { key: 'Escape' });
    expect(screen.getByLabelText('恒星推运相位容许度')).toHaveValue(1.5);
    expect(screen.getByRole('combobox', { name: '岁差制式' })).toHaveAttribute('data-value', 'lahiri');
    setProgressionTime('恒星推运', '2030-12-31', '23:58:00');
    await waitFor(() => expect(calls().at(-1)?.[1].params).toMatchObject({ targetDate: '2030-12-31', targetTime: '23:58:00', zone: '+08:00', zodiacal: 1 }));
    const previous = calls().length;
    fireEvent.click(screen.getByRole('button', { name: '恒星推运时间向后' }));
    await waitFor(() => expect(calls()).toHaveLength(previous + 1));
    expect(calls().at(-1)?.[1].params).toMatchObject({ targetDate: '2031-01-01', targetTime: '00:02:00', zone: '+08:00', zodiacal: 1 });
  });

  it('切换月长和岁差后重新计算，并保留月长设置', async () => {
    const view = render(<AstroSiderealProgressionPanel chart={timeChart} />);
    await waitFor(() => expect(calls()).toHaveLength(1));
    expect(screen.getByRole('combobox', { name: '小推运月长算法' })).toHaveAttribute('data-slot', 'select-trigger');
    expect(screen.getByRole('combobox', { name: '岁差制式' })).toHaveAttribute('data-slot', 'select-trigger');
    chooseSelectValue('小推运月长算法', 'sidereal');
    await waitFor(() => expect(calls().at(-1)?.[1].params).toMatchObject({ minorVariant: 'sidereal' }));
    chooseSelectValue('岁差制式', 'raman');
    await waitFor(() => expect(calls().at(-1)?.[1].params).toMatchObject({ minorVariant: 'sidereal', siderealAyanamsa: 'raman' }));
    view.unmount(); render(<AstroSiderealProgressionPanel chart={timeChart} />);
    expect(screen.getByRole('combobox', { name: '小推运月长算法' })).toHaveAttribute('data-value', 'sidereal');
  });
});

describe('手机恒星推运工作台抽屉', () => {
  beforeEach(() => {
    stubMobile();
    const chart = wbChart('sidereal-phone-workbench');
    native.invoke.mockResolvedValue(mkResponse({ zodiacal: 'Sidereal', siderealAyanamsa: 'lahiri', ayanamsaValue: 23 }, 300, 'Aquarius', 0, true));
    native.chart.mockResolvedValue(chart);
  });

  it('手机先展示双盘，方法与岁差设置和结果表在抽屉中保持联动', async () => {
    render(<AstroSiderealProgressionPanel chart={wbChart('sidereal-phone-workbench')} />);
    expect(await screen.findByLabelText('推运双盘')).toBeVisible();
    expect(screen.queryByRole('combobox', { name: '岁差制式' })).toBeNull();
    expect(screen.queryByRole('table', { name: '恒星制推运位置' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '恒星推运参数' }));
    let settings = screen.getByRole('dialog', { name: '恒星推运参数' });
    expect(within(settings).getByRole('radiogroup', { name: '推运流派' })).toBeVisible();
    fireEvent.click(within(settings).getByRole('radio', { name: /三次推运/ }));
    chooseSelectValue('岁差制式', 'raman');
    await waitFor(() => expect(native.invoke.mock.calls.at(-1)?.[1].params.siderealAyanamsa).toBe('raman'));
    fireEvent.click(within(settings).getByRole('button', { name: '关闭' }));
    await waitFor(() => expect(screen.getByRole('region', { name: '恒星制推运盘' })).toHaveTextContent('1990-02-02'));
    fireEvent.click(screen.getByRole('button', { name: '恒星推运结果' }));
    const details = screen.getByRole('dialog', { name: '恒星推运结果' });
    expect(within(details).getByRole('table', { name: '恒星制推运位置' })).toHaveTextContent('301.000000°');
    expect(within(details).getByRole('table', { name: '恒星制推运对本命相位' })).toHaveTextContent('月亮');
    fireEvent.click(within(details).getByRole('button', { name: '关闭' }));
    fireEvent.click(screen.getByRole('button', { name: '恒星推运参数' }));
    settings = screen.getByRole('dialog', { name: '恒星推运参数' });
    expect(within(settings).getByRole('radio', { name: /三次推运/ })).toBeChecked();
    expect(within(settings).getByRole('combobox', { name: '岁差制式' })).toHaveAttribute('data-value', 'raman');
  });
});

describe('手机普通推运快捷时间', () => {
  beforeEach(() => {
    native.invoke.mockResolvedValue(mkResponse({}, 300, 'Aquarius', 0));
    native.chart.mockResolvedValue(timeChart);
  });

  it('按本盘时区快捷输入并跨年步进，同时保留年龄定位与推运设置', async () => {
    render(<SwissProgressionPanel chart={timeChart} chartParams={timeChart.params} initialTargetMode="date" />);
    await waitFor(() => expect(calls()).toHaveLength(1));
    expect(screen.getByRole('combobox', { name: '推运时间步长' })).toHaveTextContent('四分钟');
    expect(screen.getByLabelText('次限相位容许度')).toHaveValue(1.5);
    setProgressionTime('推运', '2030-12-31', '23:58:00');
    await waitFor(() => expect(calls().at(-1)?.[1].params).toMatchObject({ targetDate: '2030-12-31', targetTime: '23:58:00', zone: '+08:00' }));
    const previous = calls().length;
    fireEvent.click(screen.getByRole('button', { name: '推运时间向后' }));
    await waitFor(() => expect(calls()).toHaveLength(previous + 1));
    expect(calls().at(-1)?.[1].params).toMatchObject({ targetDate: '2031-01-01', targetTime: '00:02:00', zone: '+08:00' });
    const beforeRetry = calls().length;
    fireEvent.click(screen.getByRole('button', { name: '重算' }));
    await waitFor(() => expect(calls()).toHaveLength(beforeRetry + 1));
    expect(screen.queryByText(/本页重算操作/)).toBeNull();
    chooseSelectOption('推运目标定位方式', '按整数目标年龄');
    fireEvent.change(screen.getByLabelText('次限目标年龄'), { target: { value: '33' } });
    await waitFor(() => expect(calls().at(-1)?.[1].params).toMatchObject({ targetAge: 33 }));
    expect(screen.queryByRole('button', { name: '推运目标时间' })).toBeNull();
    chooseSelectOption('推运目标定位方式', '按目标日期时间');
    await waitFor(() => expect(calls().at(-1)?.[1].params).toMatchObject({ targetDate: '2031-01-01', targetTime: '00:02:00', zone: '+08:00' }));
  });
});

describe('手机普通推运工作台抽屉', () => {
  beforeEach(() => {
    stubMobile();
    const chart = wbChart('tropical-phone-workbench');
    native.invoke.mockResolvedValue(mkResponse({}, 200, 'Libra', 20, true));
    native.chart.mockResolvedValue(chart);
  });

  it('手机先展示双盘，参数、结果和导出工具可在抽屉中使用', async () => {
    const chart = wbChart('tropical-phone-workbench');
    render(<SwissProgressionPanel chart={chart} chartParams={chart.params} initialTargetMode="date" />);
    expect(await screen.findByLabelText('推运双盘')).toBeVisible();
    expect(screen.queryByRole('combobox', { name: '推运方法' })).toBeNull();
    expect(screen.queryByRole('table', { name: '瑞士星历推进行星表' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '推运参数' }));
    let settings = screen.getByRole('dialog', { name: '推运参数' });
    chooseSelectValue('推运方法', 'tertiary');
    fireEvent.click(within(settings).getByRole('button', { name: '关闭' }));
    await waitFor(() => expect(screen.getByRole('region', { name: '瑞士星历三种次限推运' })).toHaveTextContent('1990-02-02'));
    fireEvent.click(screen.getByRole('button', { name: '推运结果' }));
    const details = screen.getByRole('dialog', { name: '推运结果' });
    expect(within(details).getByRole('table', { name: '瑞士星历推进行星表' })).toHaveTextContent('天秤 21°00′');
    expect(within(details).getByRole('table', { name: '瑞士星历推进行星表' })).toHaveTextContent('月亮 90°');
    expect(within(details).getByRole('button', { name: '导出 TXT' })).toBeEnabled();
    fireEvent.click(within(details).getByRole('button', { name: '关闭' }));
    fireEvent.click(screen.getByRole('button', { name: '推运参数' }));
    settings = screen.getByRole('dialog', { name: '推运参数' });
    expect(within(settings).getByRole('combobox', { name: '推运方法' })).toHaveAttribute('data-value', 'tertiary');
  });
});
