import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AstroEphemerisOriginalPanel } from '../src/direction/AstroEphemerisOriginalPanel';
import { AstroPrenatalSyzygyOriginalPanel } from '../src/direction/AstroPredictiveOriginalPanels';
import { AstroGivenYearOriginalPanel } from '../src/direction/AstroGivenYearOriginalPanel';
import { AstroSolarLunarReturnOriginalPanel } from '../src/direction/AstroSolarLunarReturnOriginalPanel';
import { setDirectionCalculationCacheSource } from '../src/direction/directionCalculationCache';

const backend = vi.hoisted(() => ({ ephemeris: vi.fn(), predict: vi.fn(), calculate: vi.fn() }));
vi.mock('../src/platform/tauriBridge', () => ({
  isTauri: () => false,
  invokeUniversalBackendRpc: backend.ephemeris,
  calculateChartNative: backend.calculate,
}));
vi.mock('../src/direction/astroPredictiveNativeRpc', () => ({ invokeAstroPredictiveNative: backend.predict }));
vi.mock('../src/renderers/astro/AstroWheel', () => ({ AstroWheel: () => <div role="img" aria-label="真实天象盘" /> }));
vi.mock('../src/direction/AstroReturnComparisonWheel', () => ({ AstroReturnComparisonWheel: () => null }));
vi.mock('../src/direction/ReturnMobilePositions', () => ({ ReturnMobilePositions: () => null }));

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  setDirectionCalculationCacheSource(null);
  backend.ephemeris.mockReset();
  backend.predict.mockReset();
  backend.calculate.mockReset();
});
afterEach(() => { setDirectionCalculationCacheSource(null); });

describe('星历事件跳盘与筛选保留', () => {
  const view = { start: '2026-03-01', end: '2026-03-05', tab: '事件' as const };
  const chart = { calculationId: 'ephemeris-event-test', kind: 'astrology', params: { date: '1990-01-01', time: '12:00:00', zone: '-05:30', lat: '33s52', lon: '70w40' }, result: { chart: { objects: [{ id: 'Sun', lon: 280 }], houses: [] } } };
  const response = (datetime: string) => ({ ResultCode: 0, Result: { params: { limits: {} }, ingresses: [{ datetime, body: 'Sun', toSign: 'Cancer', lon: 90 }], stations: [], lunarPhases: [], eclipses: [], transitAspects: [], dailyPositions: [], riseSet: [], phenomena: [], heliacal: [] } });

  beforeEach(() => {
    setDirectionCalculationCacheSource(chart.calculationId);
    backend.ephemeris.mockResolvedValue(response('2026-03-02 10:15:42'));
    backend.predict.mockImplementation(async (_name, request) => ({
      date: request.params.datetime, dirParams: { zone: request.params.dirZone }, pos: { lat: -33.8667, lon: -70.6667 },
      dirChart: { chart: { objects: [{ id: 'Sun', lon: 280 }], houses: [] }, lots: [] },
    }));
  });

  it('事件打开该时刻和本命地点的天象盘，返回原列表并恢复焦点', async () => {
    render(<AstroEphemerisOriginalPanel chart={chart} chartParams={chart.params} savedView={view} />);
    const open = await screen.findByRole('button', { name: '查看 2026-03-02 10:15:42 的天象盘' });
    fireEvent.click(open);
    await waitFor(() => expect(backend.predict).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({
      method: 'transits', params: expect.objectContaining({ datetime: '2026-03-02 10:15:42', dirZone: '-05:30', dirLat: '33s52', dirLon: '70w40' }),
    })));
    expect(await screen.findByRole('img', { name: '真实天象盘' })).toBeVisible();
    expect(screen.getByText(/天象时间：2026-03-02 10:15:42/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '返回星历事件' }));
    await waitFor(() => expect(open).toHaveFocus());
    expect(screen.getByText('2026-03-02 10:15:42')).toBeVisible();
    expect(backend.ephemeris).toHaveBeenCalledTimes(1);
  });

  it('无效事件时间不提供跳盘入口', async () => {
    backend.ephemeris.mockResolvedValue(response('无效时间'));
    render(<AstroEphemerisOriginalPanel chart={chart} chartParams={chart.params} savedView={view} />);
    expect(await screen.findByText('无效时间')).toBeVisible();
    expect(screen.queryByRole('button', { name: /天象盘/ })).not.toBeInTheDocument();
    expect(backend.predict).not.toHaveBeenCalled();
  });

  it('跨年事件保留正时区和当地时间', async () => {
    const eastern = { ...chart, params: { ...chart.params, zone: '+05:45' } };
    backend.ephemeris.mockResolvedValue(response('2027-01-01 00:02:03'));
    render(<AstroEphemerisOriginalPanel chart={eastern} chartParams={eastern.params} savedView={view} />);
    fireEvent.click(await screen.findByRole('button', { name: '查看 2027-01-01 00:02:03 的天象盘' }));
    await waitFor(() => expect(backend.predict).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({
      method: 'transits', params: expect.objectContaining({ datetime: '2027-01-01 00:02:03', dirZone: '+05:45' }),
    })));
    expect(await screen.findByRole('img', { name: '真实天象盘' })).toBeVisible();
  });

  it('事件盘计算失败时显示错误并允许返回列表', async () => {
    backend.predict.mockRejectedValueOnce(new Error('计算服务不可用'));
    render(<AstroEphemerisOriginalPanel chart={chart} chartParams={chart.params} savedView={view} />);
    const open = await screen.findByRole('button', { name: '查看 2026-03-02 10:15:42 的天象盘' });
    fireEvent.click(open);
    expect(await screen.findByRole('alert')).toHaveTextContent('计算服务不可用');
    expect(screen.queryByRole('img', { name: '真实天象盘' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '返回星历事件' }));
    await waitFor(() => expect(open).toHaveFocus());
  });

  it('事件盘更新失败时标明仍在显示上次结果', async () => {
    render(<AstroEphemerisOriginalPanel chart={chart} chartParams={chart.params} savedView={view} />);
    fireEvent.click(await screen.findByRole('button', { name: '查看 2026-03-02 10:15:42 的天象盘' }));
    expect(await screen.findByRole('img', { name: '真实天象盘' })).toBeVisible();
    backend.predict.mockRejectedValueOnce(new Error('更新失败'));
    fireEvent.click(screen.getByRole('button', { name: '流年向后一步' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('更新失败，当前显示上次结果');
    expect(screen.getByRole('img', { name: '真实天象盘' })).toBeVisible();
  });

  it('可按事件类别和星体筛选真实留站，并在跳盘返回后保留筛选', async () => {
    const result = response('2026-03-02 10:15:42');
    result.Result.params = { limits: {}, planets: ['Sun', 'Moon', 'Mercury', 'Venus'] } as any;
    result.Result.stations = [
      { datetime: '2026-03-03 01:20:00', body: 'Mercury', direction: 'Retrograde', lon: 42 },
      { datetime: '2026-03-04 03:40:00', body: 'Venus', direction: 'Direct', lon: 53 },
    ] as any;
    backend.ephemeris.mockResolvedValue(result);
    render(<AstroEphemerisOriginalPanel chart={chart} chartParams={chart.params} savedView={view} />);
    expect(await screen.findByText('2026-03-02 10:15:42')).toBeVisible();
    fireEvent.click(screen.getByRole('combobox', { name: '事件类别' }));
    const stationOption = await screen.findByRole('option', { name: '留与顺逆转向' });
    fireEvent.pointerDown(stationOption, { pointerType: 'mouse' }); fireEvent.click(stationOption);
    await waitFor(() => expect(screen.queryByText('2026-03-02 10:15:42')).not.toBeInTheDocument());
    expect(screen.getByText('转逆')).toBeVisible();
    expect(screen.getByText('转顺')).toBeVisible();
    fireEvent.click(screen.getByRole('combobox', { name: '留站星体' }));
    const mercuryOption = await screen.findByRole('option', { name: '水星' });
    fireEvent.pointerDown(mercuryOption, { pointerType: 'mouse' }); fireEvent.click(mercuryOption);
    const open = screen.getByRole('button', { name: '查看 2026-03-03 01:20:00 的天象盘' });
    await waitFor(() => expect(screen.queryByText('2026-03-04 03:40:00')).not.toBeInTheDocument());
    fireEvent.click(open);
    expect(await screen.findByRole('img', { name: '真实天象盘' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: '返回星历事件' }));
    await waitFor(() => expect(open).toHaveFocus());
    expect(screen.getByRole('combobox', { name: '留站星体' })).toHaveTextContent('水星');
    expect(screen.queryByText('2026-03-04 03:40:00')).not.toBeInTheDocument();
    expect(backend.ephemeris).toHaveBeenCalledTimes(1);
  });

  it('食相按日食和月食筛选，展示中文类型并保留跳盘上下文', async () => {
    const result = response('2026-03-02 10:15:42');
    result.Result.eclipses = [
      { datetime: '2026-03-03 08:00:00', type: 'solar_eclipse', eclipseType: 'annular', lon: 42 },
      { datetime: '2026-03-04 09:00:00', type: 'lunar_eclipse', eclipseType: 'total', lon: 53 },
    ] as any;
    backend.ephemeris.mockResolvedValue(result);
    render(<AstroEphemerisOriginalPanel chart={chart} chartParams={chart.params} savedView={view} />);
    expect(await screen.findByText('2026-03-02 10:15:42')).toBeVisible();
    fireEvent.click(screen.getByRole('combobox', { name: '事件类别' }));
    const eclipseOption = await screen.findByRole('option', { name: '日月食' });
    fireEvent.pointerDown(eclipseOption, { pointerType: 'mouse' }); fireEvent.click(eclipseOption);
    const table = screen.getByRole('table', { name: '食相' });
    expect(within(table).getByText('日食')).toBeVisible();
    expect(within(table).getByText('环食')).toBeVisible();
    expect(within(table).getByText('月食')).toBeVisible();
    expect(within(table).getByText('全食')).toBeVisible();
    expect(screen.getByText(/不表示当地可见/)).toBeVisible();
    fireEvent.click(screen.getByRole('combobox', { name: '食相类型' }));
    const solarOption = await screen.findByRole('option', { name: '日食' });
    fireEvent.pointerDown(solarOption, { pointerType: 'mouse' }); fireEvent.click(solarOption);
    expect(within(table).queryByText('月食')).not.toBeInTheDocument();
    const open = within(table).getByRole('button', { name: '查看 2026-03-03 08:00:00 的天象盘' });
    fireEvent.click(open);
    expect(await screen.findByRole('img', { name: '真实天象盘' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: '返回星历事件' }));
    await waitFor(() => expect(open).toHaveFocus());
    expect(screen.getByRole('combobox', { name: '食相类型' })).toHaveTextContent('日食');
    expect(backend.ephemeris).toHaveBeenCalledTimes(1);
  });
});

describe('星运旧档案古典设置来源', () => {
  const houses = Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: i * 30 }));
  const natal = {
    kind: 'astrology',
    params: { date: '1990/05/18', time: '10:00:00', zone: '+08:00', lat: '30n15', lon: '120e10', hsys: 1, zodiacal: 0 },
    result: { chart: { objects: [{ id: 'Sun', lon: 57 }, { id: 'Moon', lon: 180 }], houses } },
  };
  const syzygy = { type: 'new', jd: 2448022, datetime: '1990-04-25 12:00:00', date: '1990-04-25', time: '12:00:00', sunLon: 35, moonLon: 35, daysBeforeBirth: 23, hylegBody: 'Sun', hylegDegree: 35, hylegSign: 'Taurus', hylegSignlon: 5 };
  const result = { date: '2026-05-18 10:00:00', pos: { lat: 30.25, lon: 120.166667 }, chart: { objects: [{ id: 'Sun', lon: 57 }], aspects: [] }, dirParams: { zone: '+08:00' }, dirChart: { chart: { objects: [{ id: 'Sun', lon: 57 }], houses }, lots: [] } };

  beforeEach(() => {
    backend.predict.mockImplementation(async (_endpoint, args) => (args.method === 'prenatal_syzygy' ? syzygy : result));
    backend.calculate.mockResolvedValue({ result: { chart: { objects: [{ id: 'Sun', lon: 35 }], houses } } });
  });

  it.each(['solar', 'lunar', 'transits'] as const)('%s 顶层空交点覆盖嵌套真交点', async method => {
    const source = { ...natal, params: { ...natal.params, westNodeType: null, options: { westNodeType: 'true' } } };
    render(method === 'transits'
      ? <AstroGivenYearOriginalPanel chart={source} chartParams={source.params} />
      : <AstroSolarLunarReturnOriginalPanel type={method} chart={source} chartParams={source.params} />);
    await waitFor(() => expect(backend.predict).toHaveBeenCalled());
    expect(backend.predict.mock.calls.at(-1)?.[1].params.westNodeType).toBeNull();
  });

  it.each(['solar', 'lunar', 'transits'] as const)('%s 无顶层交点时继承嵌套设置', async method => {
    const source = { ...natal, params: { ...natal.params, options: { westNodeType: 'true' } } };
    render(method === 'transits'
      ? <AstroGivenYearOriginalPanel chart={source} chartParams={source.params} />
      : <AstroSolarLunarReturnOriginalPanel type={method} chart={source} chartParams={source.params} />);
    await waitFor(() => expect(backend.predict).toHaveBeenCalled());
    expect(backend.predict.mock.calls.at(-1)?.[1].params.westNodeType).toBe('true');
  });

  it('产前朔望完整盘与刷新快照继承顶层空交点的默认值', async () => {
    const source = { ...natal, params: { ...natal.params, westNodeType: null, options: { westNodeType: 'true' } } };
    render(<AstroPrenatalSyzygyOriginalPanel chart={source} />);
    await waitFor(() => expect(backend.calculate).toHaveBeenCalledTimes(1));
    expect(backend.calculate.mock.calls[0][0].params).not.toHaveProperty('westNodeType');
    const detail: { module: string; snapshotText?: string } = { module: 'prenatalsyzygy' };
    act(() => window.dispatchEvent(new CustomEvent('xuanyu:refresh-module-snapshot', { detail })));
    await waitFor(() => expect(backend.calculate).toHaveBeenCalledTimes(2));
    expect(backend.calculate.mock.calls[1][0].params).not.toHaveProperty('westNodeType');
  });

  it('产前朔望缺少顶层交点时继承嵌套设置', async () => {
    const source = { ...natal, params: { ...natal.params, options: { westNodeType: 'true' } } };
    render(<AstroPrenatalSyzygyOriginalPanel chart={source} />);
    await waitFor(() => expect(backend.calculate).toHaveBeenCalled());
    expect(backend.calculate.mock.calls[0][0].params.westNodeType).toBe('true');
  });
});
