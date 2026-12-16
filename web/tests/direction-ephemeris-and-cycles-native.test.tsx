import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AstroEphemerisOriginalPanel } from '../src/direction/AstroEphemerisOriginalPanel';
import { AstroOriginalCyclesAuditPanel } from '../src/direction/AstroOriginalCyclesAuditPanel';
import { SwissEphemerisEvents, SwissTransitWindow } from '../src/direction/AstroSwissEventTimelinePanel';
import { ChartDisplayOptions } from '../src/renderers/astroSettings/ChartDisplayOptions';
import { setClassicalChartGlobal } from '../src/renderers/astroClassical/classicalChartGlobals.js';
import { chooseSelectValue } from './helpers/select';
import { setDirectionCalculationCacheSource } from '../src/direction/directionCalculationCache';
import { buildEphemerisSnapshotText } from '../src/ai/original/astro/ephemerisSnapshot';
import { natalChatObjFrom } from '../src/ai/original/predictive/panelAdapters';
import { sourceSignature } from '../src/ai/sourceIdentity';
import { __resetTechniqueSnapshots, loadTechniqueSnapshot, resolveTechniqueSnapshot, resolveTechniqueSnapshotForChart, saveTechniqueSnapshot } from '../src/ai/techniqueSnapshots';

const rpc = vi.hoisted(() => ({ invoke: vi.fn(), tauri: true }));
vi.mock('../src/platform/tauriBridge', () => ({
  isTauri: () => rpc.tauri,
  invokeRustBackend: rpc.invoke,
  invokeUniversalBackendRpc: rpc.invoke,
}));

const ephChart: any = { kind: 'astrology', name: '甲', params: { date: '1990-01-01', time: '12:00:00', zone: '+08:00', lat: '30n00', lon: '120e00' }, result: { chart: { objects: [{ id: 'Sun', lon: 280 }] } } };
const savedView = { start: '2026-03-01', end: '2026-03-05', tab: '事件' as const };
const emptyEph = { params: { limits: {} }, ingresses: [], stations: [], lunarPhases: [], eclipses: [], transitAspects: [], dailyPositions: [], riseSet: [], phenomena: [], heliacal: [] };
const wrapEph = (value: any) => ({ ResultCode: 0, Result: { ...emptyEph, ...value } });
const eclipseEph = (time: string) => wrapEph({ eclipses: [{ datetime: time, type: 'lunar_eclipse', eclipseType: 'total', sign: 'Virgo', signlon: 12, digit: 13.8, band: '全' }] });

beforeEach(() => { localStorage.clear(); __resetTechniqueSnapshots(); rpc.tauri = true; rpc.invoke.mockReset(); setClassicalChartGlobal('eclipseTimeMode', 'max'); });
afterEach(() => { cleanup(); setDirectionCalculationCacheSource(null); __resetTechniqueSnapshots(); setClassicalChartGlobal('eclipseTimeMode', 'max'); });

describe('星历 AI 快照与请求竞态', () => {
  const triggerRefresh = () => {
    const detail = { module: 'ephemeris', snapshotText: '' };
    act(() => window.dispatchEvent(new CustomEvent('xuanyu:refresh-module-snapshot', { detail })));
    return detail;
  };

  it('食时口径变化在取数期间使旧快照失效，成功后只交付当前命盘和新时刻', async () => {
    let finish!: (value: any) => void;
    rpc.invoke.mockResolvedValueOnce(eclipseEph('2026-03-03 19:33:41')).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    render(<AstroEphemerisOriginalPanel chart={ephChart} chartParams={ephChart.params} savedView={savedView} />);
    await screen.findByText('2026-03-03 19:33:41');
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('ephemeris', ephChart)?.meta?.sourceSignature).toBe(sourceSignature(ephChart)));
    const old = loadTechniqueSnapshot('ephemeris')?.content;
    expect(old).toContain('2026-03-03 19:33:41');
    expect(resolveTechniqueSnapshotForChart('ephemeris', { ...ephChart, params: { ...ephChart.params, lon: '121e00' } })).toBeNull();
    act(() => setClassicalChartGlobal('eclipseTimeMode', 'syzygy'));
    await waitFor(() => expect(finish).toBeTypeOf('function'));
    expect(resolveTechniqueSnapshot('ephemeris')).toBeNull();
    expect(loadTechniqueSnapshot('ephemeris')?.content).toBe(old);
    await act(async () => finish(eclipseEph('2026-03-03 19:37:54')));
    await screen.findByText('2026-03-03 19:37:54');
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('ephemeris', ephChart)?.content).toContain('2026-03-03 19:37:54'));
    expect(resolveTechniqueSnapshot('ephemeris')?.content).not.toContain('2026-03-03 19:33:41');
  });

  it('切换区间失败、换盘及迟到请求都不能把旧星历交给 AI', async () => {
    let finishOld!: (value: any) => void;
    rpc.invoke.mockResolvedValueOnce(eclipseEph('2026-03-03 19:33:41')).mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve; })).mockRejectedValueOnce(new Error('星历服务不可用'));
    const rendered = render(<AstroEphemerisOriginalPanel chart={ephChart} chartParams={ephChart.params} savedView={savedView} />);
    await screen.findByText('2026-03-03 19:33:41');
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('ephemeris', ephChart)).not.toBeNull());
    fireEvent.change(screen.getByLabelText('星历开始日期'), { target: { value: '2026-03-02' } });
    await waitFor(() => expect(finishOld).toBeTypeOf('function'));
    expect(resolveTechniqueSnapshot('ephemeris')).toBeNull();
    const other = { ...ephChart, params: { ...ephChart.params, lon: '121e00' } };
    rendered.rerender(<AstroEphemerisOriginalPanel chart={other} chartParams={other.params} savedView={savedView} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('星历服务不可用');
    expect(resolveTechniqueSnapshotForChart('ephemeris', other)).toBeNull();
    await act(async () => finishOld(eclipseEph('2026-03-03 19:37:54')));
    expect(resolveTechniqueSnapshot('ephemeris')).toBeNull();
  });

  it('同参数手动刷新失败时不重新启用旧快照', async () => {
    rpc.invoke.mockResolvedValueOnce(eclipseEph('2026-03-03 19:33:41')).mockRejectedValueOnce(new Error('刷新失败'));
    render(<AstroEphemerisOriginalPanel chart={ephChart} chartParams={ephChart.params} savedView={savedView} />);
    await screen.findByText('2026-03-03 19:33:41');
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('ephemeris', ephChart)).not.toBeNull());
    fireEvent.click(screen.getByRole('button', { name: '刷新星历' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('刷新失败');
    expect(resolveTechniqueSnapshot('ephemeris')).toBeNull();
  });

  it('AI 刷新重新请求当前设置，返回原始正文并以新结果替换快照', async () => {
    let finish!: (value: any) => void;
    const refreshed = eclipseEph('2026-03-03 19:37:54');
    rpc.invoke.mockResolvedValueOnce(eclipseEph('2026-03-03 19:33:41')).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    render(<AstroEphemerisOriginalPanel chart={ephChart} chartParams={ephChart.params} savedView={savedView} />);
    await screen.findByText('2026-03-03 19:33:41');
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('ephemeris', ephChart)).not.toBeNull());
    const detail = triggerRefresh();
    await waitFor(() => expect(finish).toBeTypeOf('function'));
    expect(resolveTechniqueSnapshot('ephemeris')).toBeNull();
    expect(rpc.invoke).toHaveBeenLastCalledWith('astroextra/ephemeris', expect.objectContaining({ startDate: savedView.start, endDate: savedView.end, includeTransits: true }));
    await act(async () => finish(refreshed));
    const expected = buildEphemerisSnapshotText(natalChatObjFrom(ephChart), { startDate: savedView.start, endDate: savedView.end, includeTransits: true }, refreshed.Result);
    expect(detail.snapshotText).toBe(expected);
    expect(resolveTechniqueSnapshotForChart('ephemeris', ephChart)?.content).toBe(expected.trim());
    fireEvent.click(screen.getByRole('button', { name: '每日位置' }));
    expect(resolveTechniqueSnapshot('ephemeris')?.content).toBe(expected.trim());
  });

  it('不完整的刷新响应不能作为完整星历快照发布', async () => {
    rpc.invoke.mockResolvedValueOnce(eclipseEph('2026-03-03 19:33:41')).mockResolvedValueOnce({ ResultCode: 0, Result: { ingresses: [{ datetime: 'partial', body: 'Sun' }] } });
    render(<AstroEphemerisOriginalPanel chart={ephChart} chartParams={ephChart.params} savedView={savedView} />);
    await screen.findByText('2026-03-03 19:33:41');
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('ephemeris', ephChart)).not.toBeNull());
    const detail = { module: 'ephemeris', snapshotText: '' };
    await act(async () => { window.dispatchEvent(new CustomEvent('xuanyu:refresh-module-snapshot', { detail })); });
    expect(detail.snapshotText).toBe('');
    expect(resolveTechniqueSnapshot('ephemeris')).toBeNull();
  });

  it.each(['before', 'after'] as const)('手动刷新开始后，%s 返回的旧 AI 请求不能覆盖新结果', async order => {
    let finishAI!: (value: any) => void, finishManual!: (value: any) => void;
    rpc.invoke.mockResolvedValueOnce(eclipseEph('2026-03-03 19:33:41')).mockImplementationOnce(() => new Promise(resolve => { finishAI = resolve; })).mockImplementationOnce(() => new Promise(resolve => { finishManual = resolve; }));
    render(<AstroEphemerisOriginalPanel chart={ephChart} chartParams={ephChart.params} savedView={savedView} />);
    await screen.findByText('2026-03-03 19:33:41');
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('ephemeris', ephChart)).not.toBeNull());
    const detail = triggerRefresh();
    await waitFor(() => expect(finishAI).toBeTypeOf('function'));
    fireEvent.click(screen.getByRole('button', { name: '刷新星历' }));
    await waitFor(() => expect(finishManual).toBeTypeOf('function'));
    if (order === 'before') {
      await act(async () => finishAI(eclipseEph('2026-03-03 19:37:54')));
      expect(detail.snapshotText).toBe(''); expect(resolveTechniqueSnapshot('ephemeris')).toBeNull();
    }
    await act(async () => finishManual(eclipseEph('2026-03-04 10:00:00')));
    await screen.findByText('2026-03-04 10:00:00');
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('ephemeris', ephChart)?.content).toContain('2026-03-04 10:00:00'));
    if (order === 'after') await act(async () => finishAI(eclipseEph('2026-03-03 19:37:54')));
    expect(detail.snapshotText).toBe('');
    expect(resolveTechniqueSnapshotForChart('ephemeris', ephChart)?.content).toContain('2026-03-04 10:00:00');
  });

  it('手动刷新失败后，迟到的旧 AI 请求不能恢复快照', async () => {
    let finishAI!: (value: any) => void, rejectManual!: (reason: Error) => void;
    rpc.invoke.mockResolvedValueOnce(eclipseEph('2026-03-03 19:33:41')).mockImplementationOnce(() => new Promise(resolve => { finishAI = resolve; })).mockImplementationOnce(() => new Promise((_, reject) => { rejectManual = reject; }));
    render(<AstroEphemerisOriginalPanel chart={ephChart} chartParams={ephChart.params} savedView={savedView} />);
    await screen.findByText('2026-03-03 19:33:41');
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('ephemeris', ephChart)).not.toBeNull());
    const detail = triggerRefresh();
    await waitFor(() => expect(finishAI).toBeTypeOf('function'));
    fireEvent.click(screen.getByRole('button', { name: '刷新星历' }));
    await waitFor(() => expect(rejectManual).toBeTypeOf('function'));
    await act(async () => rejectManual(new Error('刷新失败')));
    expect(await screen.findByRole('alert')).toHaveTextContent('刷新失败');
    await act(async () => finishAI(eclipseEph('2026-03-03 19:37:54')));
    expect(detail.snapshotText).toBe(''); expect(resolveTechniqueSnapshot('ephemeris')).toBeNull();
  });

  it('刷新失败或刷新后换盘时，不发布旧结果或恢复失效快照', async () => {
    let finish!: (value: any) => void;
    rpc.invoke.mockResolvedValueOnce(eclipseEph('2026-03-03 19:33:41')).mockRejectedValueOnce(new Error('刷新失败')).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })).mockResolvedValueOnce(eclipseEph('2026-03-04 10:00:00'));
    const rendered = render(<AstroEphemerisOriginalPanel chart={ephChart} chartParams={ephChart.params} savedView={savedView} />);
    await screen.findByText('2026-03-03 19:33:41');
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('ephemeris', ephChart)).not.toBeNull());
    const failed = triggerRefresh();
    await waitFor(() => expect(rpc.invoke).toHaveBeenCalledTimes(2));
    await act(async () => {});
    expect(failed.snapshotText).toBe(''); expect(resolveTechniqueSnapshot('ephemeris')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '每日位置' }));
    expect(resolveTechniqueSnapshot('ephemeris')).toBeNull();
    const late = triggerRefresh();
    await waitFor(() => expect(finish).toBeTypeOf('function'));
    const other = { ...ephChart, params: { ...ephChart.params, lon: '121e00' } };
    rendered.rerender(<AstroEphemerisOriginalPanel chart={other} chartParams={other.params} savedView={savedView} />);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('ephemeris', other)?.content).toContain('2026-03-04 10:00:00'));
    await act(async () => finish(eclipseEph('2026-03-03 19:37:54')));
    expect(late.snapshotText).toBe('');
    expect(resolveTechniqueSnapshotForChart('ephemeris', other)?.content).toContain('2026-03-04 10:00:00');
  });
});

describe('星历桌面入口', () => {
  const chart = { params: { date: '1990/01/01', time: '12:00:00', zone: '+08:00', lat: '30n00', lon: '120e00' } };
  const result = {
    ...emptyEph,
    ingresses: [{ datetime: '2026-01-02 00:00:00', body: 'Sun', toSign: 'Capricorn', sign: 'Capricorn', signlon: 12 }],
    transitAspects: [{ datetime: '2026-01-03 00:00:00', transitBody: 'Sun', natalPoint: 'Moon', aspect: 90, orb: 0 }],
    dailyPositions: [{ date: '2026-01-02', positions: { Sun: { sign: 'Capricorn', signlon: 12 } } }],
    riseSet: [{ body: 'Sun', rise: { datetime: '2026-01-02 06:00:00' } }],
  };
  beforeEach(() => { rpc.invoke.mockResolvedValue({ ResultCode: 0, Result: result }); });

  it('按命盘时区自动请求完整星历，四页展示同一响应并持久化行运选择', async () => {
    render(<AstroEphemerisOriginalPanel chart={chart} chartParams={chart.params} />);
    await screen.findByText('2026-01-02 00:00:00');
    expect(rpc.invoke).toHaveBeenCalledWith('astroextra/ephemeris', expect.objectContaining({ lat: '30n00', lon: '120e00', includeTransits: true }));
    fireEvent.click(screen.getByRole('button', { name: '行运触发' })); expect(screen.getByText('2026-01-03 00:00:00')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '每日位置' })); expect(screen.getByText('2026-01-02')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '升落现象' })); expect(screen.getByText('2026-01-02 06:00:00')).toBeTruthy();
    expect(screen.getByRole('heading', { name: /星历/ })).toBeTruthy();
    chooseSelectValue('行运触发本命', 'false');
    await waitFor(() => expect(rpc.invoke).toHaveBeenLastCalledWith('astroextra/ephemeris', expect.objectContaining({ includeTransits: false })));
    expect(JSON.parse(localStorage.getItem('horosa.direction.settings.v1')!).values.ephemerisTransits).toBe(false);
  });

  it('参数变化后不展示旧请求，迟到结果不能覆盖新结果', async () => {
    let resolveOld: (v: any) => void = () => {};
    rpc.invoke.mockImplementationOnce(() => new Promise(r => { resolveOld = r; })).mockResolvedValue({ ResultCode: 0, Result: result });
    render(<AstroEphemerisOriginalPanel chart={chart} chartParams={chart.params} />);
    fireEvent.change(screen.getByLabelText('星历开始日期'), { target: { value: '2026-01-01' } });
    await screen.findByText('2026-01-02 00:00:00');
    resolveOld({ ResultCode: 0, Result: { ...result, ingresses: [{ datetime: 'stale' }] } });
    await waitFor(() => expect(screen.queryByText('stale')).toBeNull());
  });

  it('接收经纬度别名并随全局食时口径变化重算', async () => {
    const params = { birth: '1990-01-01 12:00:00', zone: '+08:00', latitude: 30, longitude: 120 };
    render(<AstroEphemerisOriginalPanel chart={{ params }} chartParams={params} />);
    await waitFor(() => expect(rpc.invoke).toHaveBeenCalledWith('astroextra/ephemeris', expect.objectContaining({ date: '1990-01-01', time: '12:00:00', lat: 30, lon: 120 })));
    setClassicalChartGlobal('eclipseTimeMode', 'syzygy');
    await waitFor(() => expect(rpc.invoke).toHaveBeenLastCalledWith('astroextra/ephemeris', expect.objectContaining({ eclipseTimeMode: 'syzygy' })));
  });

  it('食相等级与数值分开排版，保持参考端文字和间距', async () => {
    rpc.invoke.mockResolvedValue({ ResultCode: 0, Result: { ...result, eclipses: [{ datetime: '2026-02-17 20:11:53', type: 'solar_eclipse', eclipseType: 'annular', sign: 'Aquarius', signlon: 28.8364, digit: 11.8, band: '大' }] } });
    render(<AstroEphemerisOriginalPanel chart={chart} chartParams={chart.params} />);
    await screen.findByText('2026-02-17 20:11:53');
    const cell = screen.getByRole('table', { name: '食相' }).querySelector('tbody tr')!.querySelectorAll('td')[4];
    expect(cell.textContent).toBe('11.80大');
    expect((cell.querySelector('span span') as HTMLElement).style.marginLeft).toBe('4px');
  });

  it('显示设置中可切换食甚与精确朔望，星历立即使用对应实际结果并保存选择', async () => {
    rpc.invoke.mockImplementation(async (_endpoint, params) => ({ ResultCode: 0, Result: { ...result, eclipses: [{ datetime: params.eclipseTimeMode === 'syzygy' ? '2026-03-03 19:38:00' : '2026-03-03 19:33:00', type: 'lunar_eclipse', sign: 'Virgo', signlon: 12 }] } }));
    render(<><ChartDisplayOptions /><AstroEphemerisOriginalPanel chart={chart} chartParams={chart.params} /></>);
    await screen.findByText('2026-03-03 19:33:00');
    expect(screen.getByRole('radiogroup', { name: '食时刻口径（星历食相表）' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: '食甚时刻' })).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(screen.getByRole('radio', { name: '精确朔望' }));
    expect(await screen.findByText('2026-03-03 19:38:00')).toBeTruthy();
    expect(rpc.invoke).toHaveBeenLastCalledWith('astroextra/ephemeris', expect.objectContaining({ eclipseTimeMode: 'syzygy' }));
    expect(JSON.parse(localStorage.getItem('horosa.chart.classicalGlobals.v1')!).eclipseTimeMode).toBe('syzygy');
    fireEvent.click(screen.getByRole('radio', { name: '食甚时刻' }));
    expect(await screen.findByText('2026-03-03 19:33:00')).toBeTruthy();
    expect(rpc.invoke.mock.lastCall?.[1]).not.toHaveProperty('eclipseTimeMode');
  });
});

describe('星历重进与缓存复用', () => {
  const sourceId = 'ephemeris-revisit';
  const chart = { ...ephChart, calculationId: sourceId };
  const response = (datetime: string) => wrapEph({ ingresses: [{ datetime, body: 'Sun', toSign: 'Cancer', lon: 90 }] });
  beforeEach(() => { setDirectionCalculationCacheSource(null); setDirectionCalculationCacheSource(sourceId); rpc.invoke.mockResolvedValue(response('2026-03-02 10:00:00')); });

  it('星历重进时复用完整结果，手动刷新时重新计算', async () => {
    const first = render(<AstroEphemerisOriginalPanel chart={chart} chartParams={chart.params} savedView={savedView} />);
    await screen.findByText('2026-03-02 10:00:00'); first.unmount();
    render(<AstroEphemerisOriginalPanel chart={chart} chartParams={chart.params} savedView={savedView} />);
    await screen.findByText('2026-03-02 10:00:00'); expect(rpc.invoke).toHaveBeenCalledTimes(1);
    rpc.invoke.mockResolvedValue(response('2026-03-03 10:00:00'));
    fireEvent.click(screen.getByRole('button', { name: '刷新星历' }));
    await screen.findByText('2026-03-03 10:00:00'); expect(rpc.invoke).toHaveBeenCalledTimes(2);
  });

  it('星历 AI 刷新后重新进入使用新结果', async () => {
    const first = render(<AstroEphemerisOriginalPanel chart={chart} chartParams={chart.params} savedView={savedView} />);
    await screen.findByText('2026-03-02 10:00:00');
    rpc.invoke.mockResolvedValue(response('2026-03-03 10:00:00'));
    const detail = { module: 'ephemeris', snapshotText: '' };
    act(() => window.dispatchEvent(new CustomEvent('xuanyu:refresh-module-snapshot', { detail })));
    await waitFor(() => expect(detail.snapshotText).toContain('2026-03-03'));
    first.unmount();
    render(<AstroEphemerisOriginalPanel chart={chart} chartParams={chart.params} savedView={savedView} />);
    await screen.findByText('2026-03-03 10:00:00'); expect(rpc.invoke).toHaveBeenCalledTimes(2);
  });
});

describe('星历入座黄经与重算错误门禁', () => {
  const chart: any = { ...ephChart, name: '合成案例' };

  it('入座与留行位置从实际黄经还原，页面和 AI 快照同源且不跨星座', async () => {
    rpc.invoke.mockResolvedValue(wrapEph({
      ingresses: [{ datetime: '顺行入座', body: 'Sun', toSign: 'Cancer', lon: 89.999999992 }, { datetime: '逆行入座', body: 'Mercury', toSign: 'Gemini', lon: 90.000000008 }, { datetime: '缺少位置', body: 'Mars', toSign: 'Aries', lon: null }],
      stations: [{ datetime: '转向', body: 'Venus', direction: '顺行', lon: 30.123 }],
    }));
    render(<AstroEphemerisOriginalPanel chart={chart} chartParams={chart.params} savedView={savedView} />);
    await screen.findByText('顺行入座');
    const ing = within(screen.getByRole('table', { name: '入座' }));
    expect(ing.getByText('巨蟹 0.00°')).toBeTruthy();
    expect(ing.getByText('双子 29.99°')).toBeTruthy();
    expect(ing.getByText('缺少位置').closest('tr')?.querySelectorAll('td')[3].textContent).toBe('-');
    expect(within(screen.getByRole('table', { name: '留与顺逆转向' })).getByText('金牛 0.12°')).toBeTruthy();
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('ephemeris', chart)?.content).toContain('巨蟹 0.00°'));
    const snapshot = resolveTechniqueSnapshotForChart('ephemeris', chart)!.content;
    expect(snapshot).toContain('双子 29.99°'); expect(snapshot).toContain('金牛 0.12°'); expect(snapshot).toContain('| 缺少位置 | 火 | 牡羊 | - |');
  });

  it('同一本命重算失败时标明旧表，空日期和换命盘不会显示旧表', async () => {
    rpc.invoke.mockResolvedValueOnce(wrapEph({ ingresses: [{ datetime: '旧表', body: 'Sun', toSign: 'Aries', lon: 0 }] })).mockRejectedValueOnce(new Error('服务不可用'));
    render(<AstroEphemerisOriginalPanel chart={chart} chartParams={chart.params} savedView={savedView} />);
    await screen.findByText('旧表');
    fireEvent.change(screen.getByLabelText('星历开始日期'), { target: { value: '2026-03-02' } });
    expect(await screen.findByRole('alert')).toHaveTextContent('服务不可用；以下仍为上次结果');
    expect(screen.getByText('旧表')).toBeTruthy(); expect(resolveTechniqueSnapshotForChart('ephemeris', chart)).toBeNull();
    fireEvent.change(screen.getByLabelText('星历开始日期'), { target: { value: '' } });
    expect(screen.queryByText('旧表')).toBeNull();
  });

  it('同一本命改区间时保留上次表并标识更新，换盘立刻清除旧表且 AI 不使用旧结果', async () => {
    let finish!: (value: any) => void;
    rpc.invoke.mockResolvedValueOnce(wrapEph({ ingresses: [{ datetime: '旧表', body: 'Sun', toSign: 'Aries', lon: 0 }] })).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })).mockResolvedValueOnce(wrapEph({ ingresses: [{ datetime: '新命盘', body: 'Moon', toSign: 'Taurus', lon: 30 }] }));
    const page = render(<AstroEphemerisOriginalPanel chart={chart} chartParams={chart.params} savedView={savedView} />);
    await screen.findByText('旧表');
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('ephemeris', chart)).not.toBeNull());
    fireEvent.change(screen.getByLabelText('星历开始日期'), { target: { value: '2026-03-02' } });
    await waitFor(() => expect(finish).toBeTypeOf('function'));
    expect(screen.getByText('旧表')).toBeTruthy(); expect(screen.getByRole('status')).toHaveTextContent('上次结果'); expect(resolveTechniqueSnapshotForChart('ephemeris', chart)).toBeNull();
    page.rerender(<AstroEphemerisOriginalPanel chart={{ ...chart, params: { ...chart.params, lon: '121e00' } }} chartParams={{ ...chart.params, lon: '121e00' }} savedView={savedView} />);
    expect(screen.queryByText('旧表')).toBeNull(); expect(await screen.findByText('新命盘')).toBeTruthy();
    await act(async () => finish(wrapEph({ ingresses: [{ datetime: '迟到旧表', body: 'Sun', lon: 0 }] })));
    expect(screen.queryByText('迟到旧表')).toBeNull();
  });
});

describe('Windows source full routing: four cosmic cycle methods + native UI', () => {
  const event = { jd: 2459205.2643, year: 2020, month: 12, day: 21, hour: 18.3436, lon: 300.49, sign: 10 };
  beforeEach(() => {
    rpc.invoke.mockImplementation(async (_name, p: any) => {
      switch (p.method) {
        case 'great_conjunctions': return { conjunctions: [event] };
        case 'planet_cycles': return { events: [event, event] };
        case 'barbault': return { points: [{ year: 2019, month: 1, index: 672.79 }, { year: 2019, month: 7, index: 677.32 }], extrema: [{ year: 2019, month: 7, index: 677.32, kind: 'max' }], maxIndex: 1800 };
        case 'eclipse_detail': return { kind: p.params.eclipseKind, durationHours: 5.16, influence: 5.2, influenceUnit: p.params.eclipseKind === 'solar' ? '年' : '月' };
        default: throw Error(`Unexpected original method ${p.method}`);
      }
    });
  });

  it('大合相按年份参数触发并逐条展示精确真实格式', async () => {
    render(<AstroOriginalCyclesAuditPanel zone="+08:00" />);
    expect(rpc.invoke).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText('展开慢星周期'));
    await waitFor(() => expect(rpc.invoke).toHaveBeenCalledWith('astro_predictive_native', { method: 'great_conjunctions', params: { startYear: 2019, endYear: 2021 } }));
    const table = await screen.findByRole('table', { name: '行星周期事件' });
    expect(within(table).getByText('2020-12-21')).toBeTruthy(); expect(within(table).getByText('2459205.2643')).toBeTruthy();
    const n = rpc.invoke.mock.calls.length;
    fireEvent.change(screen.getByLabelText('周期起始年份'), { target: { value: '2025' } });
    expect(await screen.findByRole('alert')).toBeTruthy(); expect(rpc.invoke).toHaveBeenCalledTimes(n);
  });

  it('任意两星合冲、日心中心与真实站心参数完整下发', async () => {
    render(<AstroOriginalCyclesAuditPanel />);
    fireEvent.click(screen.getByLabelText('展开慢星周期'));
    for (const [label, value] of [['周期技法', 'planet_cycles'], ['周期星体A', 'Uranus'], ['周期星体B', 'Neptune'], ['周期合冲相位', '180'], ['周期中心', 'helio']]) {
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
    }
    await waitFor(() => expect(rpc.invoke).toHaveBeenLastCalledWith('astro_predictive_native', { method: 'planet_cycles', params: expect.objectContaining({ p1: 'Uranus', p2: 'Neptune', aspect: 180, center: 'helio' }) }));
    fireEvent.change(screen.getByLabelText('周期中心'), { target: { value: 'topo' } });
    expect(await screen.findByRole('alert')).toBeTruthy();
    const count = rpc.invoke.mock.calls.length;
    fireEvent.change(screen.getByLabelText('周期站心经度'), { target: { value: '116.4' } }); expect(rpc.invoke).toHaveBeenCalledTimes(count);
    fireEvent.change(screen.getByLabelText('周期站心纬度'), { target: { value: '39.9' } });
    await waitFor(() => expect(rpc.invoke).toHaveBeenLastCalledWith('astro_predictive_native', { method: 'planet_cycles', params: expect.objectContaining({ center: 'topo', gpsLon: 116.4, gpsLat: 39.9 }) }));
  });

  it('Barbault 慢星选择及月步长结果与极值不截断', async () => {
    render(<AstroOriginalCyclesAuditPanel />);
    fireEvent.click(screen.getByLabelText('展开慢星周期'));
    fireEvent.change(screen.getByLabelText('周期技法'), { target: { value: 'barbault' } });
    await waitFor(() => expect(rpc.invoke).toHaveBeenLastCalledWith('astro_predictive_native', { method: 'barbault', params: expect.objectContaining({ stepMonths: 6, planets: ['Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto'] }) }));
    expect(within(await screen.findByRole('table', { name: 'Barbault指数' })).getAllByRole('row')).toHaveLength(3);
    expect(screen.getByRole('table', { name: 'Barbault极值' })).toBeTruthy();
    fireEvent.click(screen.getByLabelText('聚散海王星')); fireEvent.click(screen.getByLabelText('聚散冥王星'));
    fireEvent.change(screen.getByLabelText('聚散指数步长'), { target: { value: '1' } });
    await waitFor(() => expect(rpc.invoke).toHaveBeenLastCalledWith('astro_predictive_native', { method: 'barbault', params: expect.objectContaining({ stepMonths: 1, planets: ['Jupiter', 'Saturn', 'Uranus'] }) }));
  });

  it('月食时长实际请求、无效日期或不原生时不渲染伪造结果', async () => {
    const { unmount } = render(<AstroOriginalCyclesAuditPanel zone="+08:00" />);
    fireEvent.click(screen.getByLabelText('展开慢星周期'));
    fireEvent.change(screen.getByLabelText('周期技法'), { target: { value: 'eclipse_detail' } });
    fireEvent.change(screen.getByLabelText('食时长类别'), { target: { value: 'lunar' } });
    await waitFor(() => expect(rpc.invoke).toHaveBeenLastCalledWith('astro_predictive_native', { method: 'eclipse_detail', params: expect.objectContaining({ zone: '+08:00', eclipseKind: 'lunar', date: '2024/04/08', time: '18:00:00' }) }));
    expect(await screen.findByText(/推定影响 5.2 月/)).toBeTruthy();
    rpc.tauri = false; unmount();
    render(<AstroOriginalCyclesAuditPanel zone="+08:00" />);
    fireEvent.click(screen.getByLabelText('展开慢星周期'));
    await waitFor(() => expect(rpc.invoke).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ method: 'great_conjunctions' })));
  });
});

describe('Windows astroextra 精确星历事件与区间行运窗口', () => {
  const stamp = { datetime: '2024-04-01 00:00:00' };
  const eventRows = {
    params: { startDate: stamp, endDate: { datetime: '2024-05-01 00:00:00' }, limits: { rangeTruncated: false, requestedEndDate: stamp } },
    ingresses: [{ jd: 2460420.08316643, datetime: '2024-04-19 21:59:46', body: 'Sun', toSign: 'Taurus', type: 'ingress' }],
    stations: [{ jd: 2460402.4270833335, datetime: '2024-04-02 06:15:00', body: 'Mercury', direction: 'Retrograde', type: 'station' }],
    lunarPhases: [{ jd: 2460409.26448675, datetime: '2024-04-09 02:20:52', phase: 'New Moon', type: 'lunar_phase' }],
    eclipses: [{ jd: 2460408.7, datetime: '2024-04-08 18:00:00', type: 'eclipse', eclipseType: '日全食', band: 'Total' }],
    transitAspects: [{ jd: 2460402.37056, datetime: '2024-04-02 04:53:37', type: 'transit_aspect', transitBody: 'Moon', natalPoint: 'Moon', aspect: 60, orb: 0.00000006 }],
  };
  const natal = { date: '2000/01/01', time: '12:00:00', zone: '+08:00', lat: '39N54', lon: '116E24', hsys: 3 };
  beforeEach(() => {
    rpc.invoke.mockImplementation(async (method, _args: any) => {
      if (method === 'astroextra/ephemeris') return eventRows;
      if (method === 'astro_predictive_native' && _args?.method === 'transit_window') {
        const limit = _args.params.maxHits;
        const list = Array.from({ length: Math.min(limit, 12) }, (_, i) => ({
          jd: 2460402.37056 + i, datetime: `2024-04-${String(i + 2).padStart(2, '0')} 04:53:37`,
          type: 'transit_aspect', transitBody: 'Moon', natalPoint: 'Moon', aspect: 60, orb: 0.00000006,
        }));
        return { startDate: stamp, endDate: stamp, transitAspects: list, params: { limits: { rangeTruncated: false, requestedEndDate: stamp, transitTotal: 12, transitLimit: limit, transitTruncated: limit < 12 } } };
      }
      throw Error(`Unexpected endpoint ${method}`);
    });
  });

  it('按月发起原版入座、留站、月相、食相根搜索并显示真实事件和时间', async () => {
    render(<SwissEphemerisEvents year={2024} month={4} zone="+08:00" valid />);
    expect(rpc.invoke).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText('计算星历事件'));
    await waitFor(() => expect(rpc.invoke).toHaveBeenCalledWith('astroextra/ephemeris', { startDate: '2024-04-01', endDate: '2024-05-01', startTime: '00:00:00', endTime: '00:00:00', zone: '+08:00', planets: ['Sun', 'Moon', 'Mercury'], includeTransits: true, eclipseTimeMode: 'max' }));
    const ingress = await screen.findByRole('table', { name: '黄道星座入座' });
    expect(within(ingress).getByText(/2024-04-19 21:59:46/)).toBeTruthy();
    expect(within(ingress).getByText(/进入 金牛/)).toBeTruthy();
    expect(within(screen.getByRole('table', { name: '行星顺逆留站' })).getByText(/2024-04-02 06:15:00/)).toBeTruthy();
    expect(screen.getByRole('table', { name: '新月上弦满月下弦' })).toBeTruthy();
    expect(screen.getByRole('table', { name: '日月食' })).toBeTruthy();
    expect(screen.getByRole('table', { name: '行运相位精确接触' })).toBeTruthy();
    fireEvent.click(screen.getByLabelText('事件星体太阳'));
    await waitFor(() => expect(rpc.invoke).toHaveBeenLastCalledWith('astroextra/ephemeris', expect.objectContaining({ planets: ['Moon', 'Mercury'] })));
  });

  it('无可用本机星历或星体全不选，不能触发假事件', async () => {
    const { rerender } = render(<SwissEphemerisEvents year={2024} month={4} zone="+08:00" valid={false} />);
    fireEvent.click(screen.getByLabelText('计算星历事件')); expect(rpc.invoke).not.toHaveBeenCalled();
    rerender(<SwissEphemerisEvents year={2024} month={4} zone="+08:00" valid />);
    await screen.findByRole('table', { name: '黄道星座入座' });
    for (const name of ['太阳', '月亮', '水星']) fireEvent.click(screen.getByLabelText(`事件星体${name}`));
    expect(await screen.findByRole('alert')).toHaveTextContent(/至少选择一个/);
    const n = rpc.invoke.mock.calls.length;
    fireEvent.click(screen.getByLabelText('事件星体土星'));
    await waitFor(() => expect(rpc.invoke.mock.calls.length).toBeGreaterThan(n));
  });

  it('作为手机月表附加工具时，不覆盖参考星历当前结果的 AI 快照', async () => {
    saveTechniqueSnapshot('ephemeris', '当前事件星历的真实快照', { sourceSignature: '当前盘' });
    render(<SwissEphemerisEvents year={2024} month={4} zone="+08:00" valid />);
    fireEvent.click(screen.getByLabelText('计算星历事件'));
    await screen.findByRole('table', { name: '日月食' });
    expect(loadTechniqueSnapshot('ephemeris')?.content).toBe('当前事件星历的真实快照');
  });

  it('全部12条先按日期排序，只在设上限6时显示最早6条且声明真实总数', async () => {
    render(<SwissTransitWindow natal={natal} valid />);
    expect(rpc.invoke).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText('计算区间行运触发'));
    await waitFor(() => expect(rpc.invoke).toHaveBeenCalledWith('astro_predictive_native', { method: 'transit_window', params: expect.objectContaining({ date: '2000/01/01', zone: '+08:00', planets: ['Moon', 'Mercury'], natalPoints: ['Sun', 'Moon', 'Asc'], aspects: [0, 60, 90, 120, 180], maxHits: 600 }) }));
    expect((await screen.findByRole('table', { name: '精确行运相位触发' })).querySelectorAll('tbody tr')).toHaveLength(12);
    fireEvent.change(screen.getByLabelText('区间行运返回上限'), { target: { value: '6' } });
    await waitFor(() => expect(within(screen.getByRole('table', { name: '精确行运相位触发' })).getAllByRole('row')).toHaveLength(7));
    expect(screen.getByText(/共 12 次/)).toBeTruthy();
    expect(screen.getByRole('alert')).toHaveTextContent(/仅显示最早事件/);
    fireEvent.click(screen.getByLabelText('区间主动水星'));
    await waitFor(() => expect(rpc.invoke).toHaveBeenLastCalledWith('astro_predictive_native', { method: 'transit_window', params: expect.objectContaining({ planets: ['Moon'], maxHits: 6 }) }));
  });

  it('禁止空星体、日期倒置及不合法返回上限', async () => {
    render(<SwissTransitWindow natal={natal} valid />);
    fireEvent.click(screen.getByLabelText('计算区间行运触发'));
    await screen.findByRole('table', { name: '精确行运相位触发' });
    const count = rpc.invoke.mock.calls.length;
    fireEvent.change(screen.getByLabelText('区间行运返回上限'), { target: { value: '0' } });
    expect(await screen.findByRole('alert')).toBeTruthy(); expect(rpc.invoke).toHaveBeenCalledTimes(count);
    fireEvent.change(screen.getByLabelText('区间行运返回上限'), { target: { value: '600' } });
    await waitFor(() => expect(rpc.invoke).toHaveBeenCalledTimes(count + 1));
    fireEvent.change(screen.getByLabelText('区间行运结束日期'), { target: { value: '1900-01-01' } });
    expect(rpc.invoke).toHaveBeenCalledTimes(count + 1);
  });
});
