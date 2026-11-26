import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QiZhengPickSearch } from '../src/renderers/qizheng/QiZhengPickSearch';
import { invokeUniversalBackendRpc, isTauri } from '../src/platform/tauriBridge';

vi.mock('../src/platform/tauriBridge', () => ({
  isTauri: vi.fn(), invokeRustBackend: vi.fn(), invokeUniversalBackendRpc: vi.fn(),
}));
const transitParams = { date: '2026-11-20', time: '14:05:00', zone: '+08:00' };
const props = { transitParams, latitude: '39n54', longitude: '116e24', onAdopt: vi.fn() };
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(isTauri).mockReturnValue(false);
});

describe('天星择日搜索', () => {
  it('按选星、方位、天数与盘面真实时地搜索并采用结果', async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: [
      { jd: 2461365.8, date: '2026-11-20', time: '15:10:00', azimuth: 90.5 },
      { jd: 2461366.1, date: '2026-11-20', time: '22:10:00', azimuth: 270.5 },
    ] });
    render(<QiZhengPickSearch {...props} />);
    fireEvent.change(screen.getByLabelText('星曜'), { target: { value: '月' } });
    fireEvent.change(screen.getByLabelText('目标方位°'), { target: { value: '90.5' } });
    fireEvent.change(screen.getByLabelText('未来天数'), { target: { value: '7' } });
    fireEvent.click(screen.getByRole('button', { name: '方位搜索' }));
    await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenCalledWith('qizhengelection/azimuthsearch', {
      date: '2026-11-20', time: '14:05:00', zone: '+08:00', gpsLat: 39.9, gpsLon: 116.4,
      body: '月', targetAz: 90.5, days: 7,
    }));
    expect(await screen.findByText('90.5°')).toBeTruthy();
    expect(screen.getByText(/偏差 180.0°/)).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: '设为择时' })[0]);
    expect(props.onAdopt).toHaveBeenCalledWith({ date: '2026-11-20', time: '15:10:00' });
  });

  it('日食、月食各按参考参数搜索，不要求地理坐标', async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: [
      { jd: 2461400, date: '2027-02-06', time: '11:59:00', kindFlag: 4 },
    ] });
    render(<QiZhengPickSearch {...props} latitude={null} longitude={null} />);
    fireEvent.click(screen.getByRole('button', { name: '日食' }));
    await screen.findByText('2027-02-06');
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith('qizhengelection/eclipses',
      { date: '2026-11-20', zone: '+08:00', kind: 'solar', count: 8 });
    fireEvent.click(screen.getByRole('button', { name: '月食' }));
    await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenCalledWith('qizhengelection/eclipses',
      { date: '2026-11-20', zone: '+08:00', kind: 'lunar', count: 8 }));
  });

  it('无有效坐标、超范围与后端错误显示原因，不伪造结果', async () => {
    const { rerender } = render(<QiZhengPickSearch {...props} latitude="" />);
    fireEvent.click(screen.getByRole('button', { name: '方位搜索' }));
    expect(screen.getByRole('alert').textContent).toContain('经纬度');
    expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
    rerender(<QiZhengPickSearch {...props} />);
    fireEvent.change(screen.getByLabelText('未来天数'), { target: { value: '31' } });
    fireEvent.click(screen.getByRole('button', { name: '方位搜索' }));
    expect(screen.getByRole('alert').textContent).toContain('1–30');
    fireEvent.change(screen.getByLabelText('未来天数'), { target: { value: '3' } });
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: -1, Result: 'azimuth search failed' });
    fireEvent.click(screen.getByRole('button', { name: '方位搜索' }));
    expect((await screen.findByRole('alert')).textContent).toContain('azimuth search failed');
    expect(screen.queryByRole('button', { name: '设为择时' })).toBeNull();
  });

  it('动盘时刻更改后忽略旧查询的迟到结果', async () => {
    let finish!: (value: unknown) => void;
    vi.mocked(invokeUniversalBackendRpc).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const { rerender } = render(<QiZhengPickSearch {...props} />);
    fireEvent.click(screen.getByRole('button', { name: '日食' }));
    await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenCalledTimes(1));
    rerender(<QiZhengPickSearch {...props} transitParams={{ ...transitParams, date: '2026-11-21' }} />);
    await act(async () => finish({ ResultCode: 0, Result: [{ date: '2027-02-06', time: '11:59:00' }] }));
    expect(screen.queryByText('2027-02-06')).toBeNull();
  });
});
