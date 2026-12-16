import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NativeDirectionBoard } from './support/nativeDirectionHarness';
import { TestDirectionBoard } from './support/directionRadixFixture';
import { calculateChartNative } from '../src/platform/tauriBridge';
import { DEFAULT_PROFILES } from '../src/profile/profileManager';
import { chartZoneCurrentCivil } from '../src/renderers/astro/astroOriginalRadixParams';
import { __resetTechniqueSnapshots, resolveTechniqueSnapshotForChart } from '../src/ai/techniqueSnapshots';
import { clearDirectionCalculationCacheSource } from '../src/direction/directionCalculationCache';
import fixtures from './fixtures/ai-minor-fixtures.json';
import { chooseSelectValue } from './helpers/select';
import { setTimedPart } from './helpers/timedPredictive';

vi.mock('../src/platform/tauriBridge', () => ({
  isTauri: () => false, invokeUniversalBackendRpc: vi.fn(async () => ({})), calculateChartNative: vi.fn(),
}));
const rpc = vi.hoisted(() => vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc', () => ({ invokeAstroPredictiveNative: rpc }));

const profile = { ...DEFAULT_PROFILES[0], zone: '+08:00', date: '1990-01-01', time: '12:00:00', latitude: 30, longitude: 120 };
const profileChart = {
  kind: 'astrology', name: profile.name,
  params: { date: profile.date, time: profile.time, zone: profile.zone, lat: profile.latitude, lon: profile.longitude },
  result: { chart: { objects: [{ id: 'Sun', lon: 10 }], houses: [] } },
};

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); clearDirectionCalculationCacheSource(); __resetTechniqueSnapshots(); rpc.mockReset(); vi.mocked(calculateChartNative).mockReset(); });
afterEach(() => { cleanup(); clearDirectionCalculationCacheSource(); vi.useRealTimers(); vi.clearAllTimers(); });

describe('推运回访与切页时区精度恢复', () => {
  const source = (fixtures as any).cases.balbillus.chartObj;
  const natal = { params: { ...source.params, date: '1990/01/01', time: '12:00:00' }, result: { chart: source.chart } };
  const other = { ...natal, params: { ...natal.params, birth: '1985-09-13 14:30:00', date: '1985/09/13', time: '14:30:00', zone: '-05:00', lat: '40n42', lon: '74w00' } };
  const response = { date: '2026-10-31 08:30:00', chart: { objects: [{ id: 'Sun', lon: 36 }], aspects: [] }, natalChart: { chart: source.chart }, lots: [] };
  const techniques = [
    { name: '小限', title: '希腊化一年一宫十二命限', method: 'profection', orb: '小限相位容许度', snapshot: 'profection' },
    { name: '太阳弧', title: '太阳每日赤经弧统领群星', method: 'solar_arc', orb: '太阳弧相位容许度', snapshot: 'solararc' },
  ] as const;
  const calls = (method: string) => rpc.mock.calls.filter(([, payload]) => payload?.method === method);
  const leave = () => fireEvent.click(screen.getByTitle('赤道与赤经半弧主限向运'));
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-11-01T00:30:00Z')); rpc.mockResolvedValue(response); });

  it.each(techniques)('$name 切页及换本命时保留表单，并以当前本命重新计算', async t => {
    const view = render(<TestDirectionBoard chart={natal} />);
    const open = () => fireEvent.click(screen.getByTitle(t.title));
    open(); await waitFor(() => expect(calls(t.method).length).toBeGreaterThan(0));
    setTimedPart(t.name, '月份', 3); setTimedPart(t.name, '日期', 15); chooseSelectValue(`${t.name}步长`, '1d');
    await waitFor(() => expect(calls(t.method).at(-1)?.[1].params.datetime).toContain('-03-15'));
    chooseSelectValue(t.orb, '2.5'); const before = calls(t.method).length;
    leave(); open();
    expect(screen.getByRole('button', { name: `${t.name}时间选择` })).toHaveTextContent('-03-15');
    expect(screen.getByRole('combobox', { name: `${t.name}步长` })).toHaveAttribute('data-value', '1d');
    expect(screen.getByRole('combobox', { name: t.orb })).toHaveAttribute('data-value', '2.5');
    await waitFor(() => expect(calls(t.method).length).toBe(before + 1));
    expect(calls(t.method).at(-1)?.[1].params).toMatchObject({ date: '1990/01/01', dirZone: '+08:00', asporb: 2.5 });
    chooseSelectValue(t.orb, '4'); leave(); view.rerender(<TestDirectionBoard chart={other} />); open();
    expect(screen.getByRole('combobox', { name: t.orb })).toHaveAttribute('data-value', '4');
    expect(screen.getByRole('button', { name: `${t.name}时间选择` })).toHaveTextContent('-03-15');
    await waitFor(() => expect(calls(t.method).at(-1)?.[1].params).toMatchObject({ date: '1985/09/13', dirZone: '-05:00', asporb: 4 }));
  });

  it.each(techniques)('$name 等待真实本命后按其时区初始化', async t => {
    const view = render(<TestDirectionBoard chart={null} />);
    fireEvent.click(screen.getByTitle(t.title));
    expect(screen.getByText('正在计算本命盘…')).toBeVisible();
    expect(screen.queryByLabelText(t.orb)).not.toBeInTheDocument();
    expect(calls(t.method)).toHaveLength(0);
    view.rerender(<TestDirectionBoard chart={other} />);
    await waitFor(() => expect(calls(t.method).at(-1)?.[1].params).toMatchObject({ date: '1985/09/13', dirZone: '-05:00', datetime: '2026-10-31 19:30' }));
  });

  it.each(techniques)('$name 切走后旧本命的迟到结果不能覆盖新本命快照', async t => {
    const pending: Array<(value: any) => void> = [];
    rpc.mockImplementation((_c, payload) => (payload?.method === t.method ? new Promise(resolve => pending.push(resolve)) : Promise.resolve(response)));
    const view = render(<TestDirectionBoard chart={natal} />);
    const open = () => fireEvent.click(screen.getByTitle(t.title));
    open(); await waitFor(() => expect(pending).toHaveLength(1));
    chooseSelectValue(t.orb, '2.5');
    await waitFor(() => expect(pending.length).toBeGreaterThan(1));
    const previousCount = pending.length;
    leave(); view.rerender(<TestDirectionBoard chart={other} />); open();
    await waitFor(() => expect(pending.length).toBeGreaterThan(previousCount));
    await act(async () => { for (const resolve of pending.slice(0, previousCount)) resolve({ ...response, chart: { ...response.chart, objects: [{ id: 'Sun', lon: 111 }] } }); });
    expect(resolveTechniqueSnapshotForChart(t.snapshot, other)).toBeNull();
    await act(async () => pending.at(-1)!(response));
    await waitFor(() => expect(resolveTechniqueSnapshotForChart(t.snapshot, other)).not.toBeNull());
    expect(resolveTechniqueSnapshotForChart(t.snapshot, natal)).toBeNull();
  });

  it.each(techniques)('$name 切回重算成功后，秒数与按分钟请求的参考盘一致', async t => {
    let hold = false, finish!: (value: any) => void;
    rpc.mockImplementation((_c, payload) => (hold && payload?.method === t.method ? new Promise(resolve => { finish = resolve; }) : Promise.resolve(response)));
    render(<TestDirectionBoard chart={natal} />);
    const open = () => fireEvent.click(screen.getByTitle(t.title));
    open(); await waitFor(() => expect(calls(t.method).length).toBeGreaterThan(0));
    setTimedPart(t.name, '秒', 37);
    await waitFor(() => expect(calls(t.method).at(-1)?.[1].params.datetime).toMatch(/:37$/));
    hold = true; leave(); open();
    await waitFor(() => expect(typeof finish).toBe('function'));
    expect(screen.getByRole('button', { name: `${t.name}时间选择` })).toHaveTextContent(':37');
    expect(calls(t.method).at(-1)?.[1].params.datetime).toMatch(/\d\d:\d\d$/);
    await act(async () => finish(response));
    await waitFor(() => expect(screen.getByRole('button', { name: `${t.name}时间选择` })).toHaveTextContent(':00'));
  });

  it.each(techniques)('$name 旧的按分钟重算结果不能覆盖用户随后编辑的秒数', async t => {
    let holdNext = false, finishOld!: (value: any) => void;
    rpc.mockImplementation((_c, payload) => {
      if (holdNext && payload?.method === t.method) { holdNext = false; return new Promise(resolve => { finishOld = resolve; }); }
      return Promise.resolve(response);
    });
    render(<TestDirectionBoard chart={natal} />);
    const open = () => fireEvent.click(screen.getByTitle(t.title));
    open(); await waitFor(() => expect(calls(t.method).length).toBeGreaterThan(0));
    setTimedPart(t.name, '秒', 37);
    await waitFor(() => expect(calls(t.method).at(-1)?.[1].params.datetime).toMatch(/:37$/));
    holdNext = true; leave(); open(); await waitFor(() => expect(typeof finishOld).toBe('function'));
    setTimedPart(t.name, '秒', 48);
    await waitFor(() => expect(calls(t.method).at(-1)?.[1].params.datetime).toMatch(/:48$/));
    await act(async () => finishOld(response));
    expect(screen.getByRole('button', { name: `${t.name}时间选择` })).toHaveTextContent(':48');
  });

  it.each(techniques)('$name 切回时保留目标 BCE 日期并按参考本命纪元请求', async t => {
    render(<TestDirectionBoard chart={natal} />);
    const open = () => fireEvent.click(screen.getByTitle(t.title));
    open(); await waitFor(() => expect(calls(t.method).length).toBeGreaterThan(0));
    setTimedPart(t.name, '纪元', '-1');
    await waitFor(() => expect(calls(t.method).at(-1)?.[1].params.ad).toBe(-1));
    const before = calls(t.method).length; leave(); open();
    await waitFor(() => expect(calls(t.method).length).toBe(before + 1));
    expect(screen.getByRole('button', { name: `${t.name}时间选择` })).toHaveTextContent('-');
    expect(calls(t.method).at(-1)?.[1].params).toMatchObject({ ad: 1 });
    expect(calls(t.method).at(-1)?.[1].params.datetime).toMatch(/^-/);
  });
});

describe('星运加载态与本命等待初始化', () => {
  it.each([
    ['波斯向运', '中世纪波斯阿拉伯向运法', 'persianchart', 1],
    ['行星弧', '各大行星象征度数弧推进', 'planetary_arc', 1],
    ['小限', '希腊化一年一宫十二命限', 'profection', 0],
    ['太阳弧', '太阳每日赤经弧统领群星', 'solar_arc', 0],
  ])('先打开%s再等待本命排盘时，以真实本命时区初始化目标时刻', async (name, title, method, days) => {
    let finish!: (chart: any) => void;
    vi.mocked(calculateChartNative).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    rpc.mockReturnValue(new Promise(() => {}));
    render(<NativeDirectionBoard chart={null} activeProfile={profile} />);
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalled());
    fireEvent.click(screen.getByTitle(title));
    expect(screen.queryByLabelText(`${name}目标小时`)).toBeNull();
    await act(async () => finish(profileChart));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({ method })));
    const params = rpc.mock.calls.filter(call => call[1].method === method).at(-1)?.[1].params;
    expect(params.dirZone).toBe('+08:00');
    const expected = chartZoneCurrentCivil(new Date(Date.now() + days * 86400000), '+08:00');
    expect(Math.abs(Date.parse(`${params.datetime.replace(' ', 'T')}:00Z`) - Date.parse(`${expected.date}T${expected.time}Z`))).toBeLessThan(120000);
    if (name !== '波斯向运') {
      fireEvent.click(screen.getByRole('button', { name: `${name}时间选择` }));
      const dialog = screen.getByRole('dialog', { name: `${name}时间编辑器` });
      expect(within(dialog).getByRole('combobox', { name: '时区' })).toHaveAttribute('data-value', '+08:00');
      fireEvent.keyDown(dialog, { key: 'Escape' });
    }
  });

  it.each([
    ['太阳返照', '太阳重返本命黄经返照盘', '返照地点选择', 'solar_lunar_return'],
    ['月亮返照', '月亮重返本命月运返照盘', '返照地点选择', 'solar_lunar_return'],
    ['流年法', '指定年份实时行运盘与本命', '流年地点选择', 'transits'],
  ])('先打开%s时等待本命地点，避免确认空盘的零坐标', async (_name, title, pickerLabel, method) => {
    let finish!: (chart: any) => void;
    vi.mocked(calculateChartNative).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    rpc.mockReturnValue(new Promise(() => {}));
    render(<NativeDirectionBoard chart={null} activeProfile={profile} />);
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalled());
    fireEvent.click(screen.getByTitle(title));
    expect(screen.queryByLabelText(pickerLabel)).toBeNull();
    expect(screen.getByText('正在计算本命盘…')).toBeInTheDocument();
    await act(async () => finish(profileChart));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({ method })));
    fireEvent.click(screen.getByLabelText(pickerLabel));
    expect((screen.getByLabelText('手输纬度') as HTMLInputElement).value).toBe('30');
    expect((screen.getByLabelText('手输经度') as HTMLInputElement).value).toBe('120');
  });
});

describe('返照与流年空盘地点等待', () => {
  it.each([
    ['太阳返照', '太阳重返本命黄经返照盘', '返照地点选择', 'solar_lunar_return'],
    ['月亮返照', '月亮重返本命月运返照盘', '返照地点选择', 'solar_lunar_return'],
    ['流年法', '指定年份实时行运盘与本命', '流年地点选择', 'transits'],
  ])('先打开%s时等待本命地点，避免确认空盘的零坐标', async (_name, title, pickerLabel, method) => {
    rpc.mockReturnValue(new Promise(() => {}));
    const view = render(<TestDirectionBoard chart={null} />);
    fireEvent.click(screen.getByTitle(title));
    expect(screen.queryByLabelText(pickerLabel)).toBeNull();
    expect(screen.getByText('正在计算本命盘…')).toBeInTheDocument();
    view.rerender(<TestDirectionBoard chart={profileChart} />);
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({ method })));
    fireEvent.click(screen.getByLabelText(pickerLabel));
    expect((screen.getByLabelText('手输纬度') as HTMLInputElement).value).toBe('30');
    expect((screen.getByLabelText('手输经度') as HTMLInputElement).value).toBe('120');
  });
});
