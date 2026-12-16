import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AstroPrenatalSyzygyOriginalPanel } from '../src/direction/AstroPredictiveOriginalPanels';
import { setDirectionCalculationCacheSource } from '../src/direction/directionCalculationCache';
import { __resetTechniqueSnapshots } from '../src/ai/techniqueSnapshots';

const backend = vi.hoisted(() => ({ event: vi.fn(), chart: vi.fn(), mobile: false }));
vi.mock('../src/direction/astroPredictiveNativeRpc', () => ({ invokeAstroPredictiveNative: backend.event }));
vi.mock('../src/platform/tauriBridge', () => ({
  isTauri: () => false,
  invokeUniversalBackendRpc: backend.event,
  calculateChartNative: backend.chart,
}));
vi.mock('../src/renderers/astro/AstroWheel', () => ({
  AstroWheel: () => <><div>朔望盘轮</div><div>产前完整盘</div></>,
}));
vi.mock('../src/direction/ReturnMobilePositions', () => ({
  ReturnMobilePositions: () => (backend.mobile ? <details aria-label="手机星体位置"><summary>查看星体位置</summary><p>显示盘面星体</p></details> : null),
}));

const houses = Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: i * 30 }));

beforeEach(() => {
  localStorage.clear();
  __resetTechniqueSnapshots();
  setDirectionCalculationCacheSource(null);
  backend.mobile = false;
  backend.event.mockReset();
  backend.chart.mockReset();
});
afterEach(() => {
  setDirectionCalculationCacheSource(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('产前朔望移动端抽屉', () => {
  const natal = { params: { date: '2000/01/01', time: '12:00:00', zone: '+08:00', lat: '30n00', lon: '120e00' }, result: { chart: { houses, objects: [{ id: 'Sun', lon: 280 }] } } };
  const syzygy = { type: 'new', jd: 2451535, datetime: '1999-12-07 12:00:00', date: '1999-12-07', time: '12:00:00', sunLon: 255, moonLon: 255, daysBeforeBirth: 25, hylegBody: 'Sun', hylegSign: 'Sagittarius', hylegSignlon: 15 };
  const derived = { result: { chart: { houses, objects: [{ id: 'Sun', lon: 255, sign: 'Sagittarius', signlon: 15, house: 'House1' }] } } };

  beforeEach(() => {
    backend.mobile = true;
    backend.event.mockResolvedValue(syzygy);
    backend.chart.mockResolvedValue(derived);
    vi.stubGlobal('matchMedia', (query: string) => ({
      media: query, matches: query === '(max-width: 767px)',
      addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(),
    }));
  });

  it('手机盘面优先，资料入口保留摘要、位置表和星体列表状态', async () => {
    render(<AstroPrenatalSyzygyOriginalPanel chart={natal} />);
    expect(await screen.findByLabelText('产前朔望完整星盘')).toHaveTextContent('朔望盘轮');
    expect(screen.getByTestId('prenatal-mobile-summary')).toHaveTextContent('1999-12-07 12:00:00');
    expect(screen.queryByRole('table', { name: '朔望盘位置' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '产前朔望资料' }));
    let details = screen.getByRole('dialog', { name: '产前朔望资料' });
    expect(within(details).getByLabelText('产前朔望摘要')).toHaveTextContent('1999-12-07 12:00:00');
    expect(within(details).getByRole('table', { name: '朔望盘位置' })).toHaveTextContent('射手 15.00°');
    fireEvent.click(within(details).getByText('查看星体位置'));
    expect(within(details).getByLabelText('手机星体位置')).toHaveAttribute('open');
    fireEvent.click(within(details).getByRole('button', { name: '关闭' }));
    fireEvent.click(screen.getByRole('button', { name: '产前朔望资料' }));
    details = screen.getByRole('dialog', { name: '产前朔望资料' });
    expect(within(details).getByLabelText('手机星体位置')).toHaveAttribute('open');
  });

  it('手机排盘失败可重试，并在成功后提供对应资料', async () => {
    backend.event.mockRejectedValueOnce(new Error('星历不可用'));
    render(<AstroPrenatalSyzygyOriginalPanel chart={natal} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('星历不可用');
    expect(screen.queryByRole('button', { name: '产前朔望资料' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '重试产前朔望' }));
    await waitFor(() => expect(screen.getByRole('button', { name: '产前朔望资料' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: '产前朔望资料' }));
    expect(within(screen.getByRole('dialog', { name: '产前朔望资料' })).getByLabelText('产前朔望取度')).toHaveTextContent('射手 15.00°');
  });

  it('朔望计算后仍等待完整盘，直到排盘完成才移除骨架', async () => {
    let finish!: (value: unknown) => void;
    backend.chart.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    render(<AstroPrenatalSyzygyOriginalPanel chart={natal} />);
    await waitFor(() => expect(backend.chart).toHaveBeenCalled());
    expect(screen.getByTestId('technique-skeleton')).toHaveTextContent('正在计算产前朔望');
    expect(screen.queryByLabelText('产前朔望完整星盘')).toBeNull();
    await act(async () => finish(derived));
    expect(await screen.findByLabelText('产前朔望完整星盘')).toBeVisible();
    expect(screen.queryByTestId('technique-skeleton')).toBeNull();
  });
});

describe('产前朔望回访缓存复用', () => {
  const source = 'prenatal-revisit';
  const objects = [{ id: 'Sun', lon: 278.1, sign: 'Capricorn', signlon: 8.1 }, { id: 'Moon', lon: 278.2, sign: 'Capricorn', signlon: 8.2 }];
  const chart: any = { calculationId: source, kind: 'astrology', params: { date: '2000/01/01', time: '12:00:00', zone: '+08:00', lat: '39n54', lon: '116e24' }, result: { chart: { objects, houses } } };
  const event = (date = '1999-12-30') => ({ type: 'new', jd: 2451543.1, datetime: `${date} 22:57:00`, date, time: '22:57:00', sunLon: 278.1, moonLon: 278.2, daysBeforeBirth: 1.23, hylegBody: 'Sun', hylegDegree: 278.1, hylegSign: 'Capricorn', hylegSignlon: 8.1 });
  const full = { result: { chart: { objects, houses } } };

  beforeEach(() => {
    setDirectionCalculationCacheSource(source);
    backend.event.mockResolvedValue(event());
    backend.chart.mockResolvedValue(full);
  });

  it('产前朔望回访复用时刻和完整盘，更换本命盘时重新计算', async () => {
    const first = render(<AstroPrenatalSyzygyOriginalPanel chart={chart} />);
    await screen.findByText('产前完整盘');
    first.unmount();
    const second = render(<AstroPrenatalSyzygyOriginalPanel chart={chart} />);
    await screen.findByText('产前完整盘');
    expect(backend.event).toHaveBeenCalledTimes(1);
    expect(backend.chart).toHaveBeenCalledTimes(1);
    const next = { ...chart, calculationId: 'another-natal' };
    setDirectionCalculationCacheSource(next.calculationId);
    second.rerender(<AstroPrenatalSyzygyOriginalPanel chart={next} />);
    await waitFor(() => expect(backend.chart).toHaveBeenCalledTimes(2));
    expect(backend.event).toHaveBeenCalledTimes(2);
  });

  it('AI 刷新重新计算两步，回访展示刷新后的时刻', async () => {
    const first = render(<AstroPrenatalSyzygyOriginalPanel chart={chart} />);
    await screen.findByText('产前完整盘');
    backend.event.mockResolvedValue(event('1999-12-29'));
    const detail = { module: 'prenatalsyzygy', snapshotText: '' };
    act(() => window.dispatchEvent(new CustomEvent('xuanyu:refresh-module-snapshot', { detail })));
    await waitFor(() => expect(detail.snapshotText).toContain('1999-12-29'));
    expect(backend.event).toHaveBeenCalledTimes(2);
    expect(backend.chart).toHaveBeenCalledTimes(2);
    first.unmount();
    render(<AstroPrenatalSyzygyOriginalPanel chart={chart} />);
    await screen.findByText('1999-12-29 22:57:00');
    await screen.findByText('产前完整盘');
    expect(backend.event).toHaveBeenCalledTimes(2);
    expect(backend.chart).toHaveBeenCalledTimes(2);
  });

  it('失败的朔望时刻不缓存，重试后得到完整盘', async () => {
    backend.event.mockResolvedValueOnce({ type: null }).mockResolvedValue(event());
    render(<AstroPrenatalSyzygyOriginalPanel chart={chart} />);
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: '重试产前朔望' }));
    await screen.findByText('产前完整盘');
    expect(backend.event).toHaveBeenCalledTimes(2);
    expect(backend.chart).toHaveBeenCalledTimes(1);
  });

  it('不完整的衍生盘不复用，回访时重试完整盘', async () => {
    backend.chart.mockResolvedValueOnce({ result: { chart: { objects, houses: [] } } }).mockResolvedValue(full);
    const first = render(<AstroPrenatalSyzygyOriginalPanel chart={chart} />);
    await screen.findByText('求得产前朔望后显示完整盘');
    first.unmount();
    render(<AstroPrenatalSyzygyOriginalPanel chart={chart} />);
    await screen.findByText('产前完整盘');
    expect(backend.event).toHaveBeenCalledTimes(1);
    expect(backend.chart).toHaveBeenCalledTimes(2);
  });
});
