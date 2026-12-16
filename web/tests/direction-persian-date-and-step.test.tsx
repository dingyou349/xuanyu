import { chooseSelectValue } from './helpers/select';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AstroPersianOriginalPanel } from '../src/direction/AstroPersianOriginalPanel';
import { setTimedMoment, setTimedPart, setTimedYear } from './helpers/timedPredictive';

const rpc = vi.hoisted(() => vi.fn());
const saveSnapshot = vi.hoisted(() => vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc', () => ({ invokeAstroPredictiveNative: rpc }));
vi.mock('../src/ai/original/astro/minorSnapshotPersist', () => ({ saveMinorSnapshot: saveSnapshot }));

function setMoment(year: string, month: string, day: string, hour: string, minute: string) {
  setTimedMoment('波斯向运', year, month, day, hour, minute);
}
async function expectTime(datetime: string) {
  await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ datetime }) })));
}

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-10-29T16:15:37Z'));
  saveSnapshot.mockReset();
  rpc.mockReset().mockResolvedValue({ ageYears: 26, rateKey: 'persian', chart: { objects: [{ id: 'Sun', lon: 36 }], aspects: [] }, natalChart: { chart: { objects: [{ id: 'Sun', lon: 10 }] } } });
});
afterEach(() => vi.useRealTimers());

describe('波斯向运目标时间与历法边界', () => {
  const chart = { params: { date: '2000-02-29', time: '06:34:56', zone: '-05:00', lat: '40n43', lon: '74w00' }, result: { chart: { objects: [{ id: 'Sun', lon: 10 }, { id: 'Moon', lon: 70 }], houses: [], angles: [] } } };

  describe('波斯向运目标时间', () => {
    it('双盘内圈使用向运响应内的本命盘和相位，不混入外层本命盘', async () => {
      rpc.mockResolvedValue({ ageYears: 26, rateKey: 'persian', chart: { objects: [{ id: 'Sun', lon: 36 }], aspects: [] }, natalChart: { chart: { objects: [{ id: 'Sun', lon: 15 }], houses: [] }, aspects: { normalAsp: {} } } });
      render(<AstroPersianOriginalPanel chart={chart} />);
      const wheel = await screen.findByRole('img', { name: '波斯向运双盘：内圈本命，外圈向运' });
      expect(wheel.querySelector('[data-chart="本命"][data-body="Sun"]')?.getAttribute('data-longitude')).toBe('15.000000');
      expect(wheel.querySelector('[data-chart="向运"][data-body="Sun"]')?.getAttribute('data-longitude')).toBe('36.000000');
    });
    it('按本命时区默认明天此刻，并按编辑的日期和分钟重算', async () => {
      render(<AstroPersianOriginalPanel chart={chart} />);
      await expectTime('2026-10-30 11:15');
      setMoment('2030', '2', '28', '14', '42');
      await expectTime('2030-02-28 14:42');
    });
    it('大量应期按参考上限展示 800 条并提示截断', async () => {
      const many = { ...chart, result: { chart: { ...chart.result.chart, objects: ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto'].map((id, i) => ({ id, lon: i * 33.3 })), houses: Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: i * 30 + 12 })) } } };
      render(<AstroPersianOriginalPanel chart={many} />);
      chooseSelectValue('波斯向运年弧口径', 'prophected');
      chooseSelectValue('波斯向运应期上限', '200');
      const table = await screen.findByRole('table', { name: '波斯向运应期年表' });
      expect(table.querySelectorAll('tbody tr')).toHaveLength(800);
      expect(screen.getByText(/仅显示前 800 条/)).toBeTruthy();
    });
    it('保存速率、方向和应期年数，重新进入后恢复', async () => {
      const view = render(<AstroPersianOriginalPanel chart={chart} />);
      chooseSelectValue('波斯向运年弧口径', 'naibod');
      chooseSelectValue('波斯向运方向', 'converse');
      chooseSelectValue('波斯向运应期上限', '120');
      view.unmount();
      render(<AstroPersianOriginalPanel chart={chart} />);
      expect(screen.getByRole('combobox', { name: '波斯向运年弧口径' })).toHaveAttribute('data-value', 'naibod');
      expect(screen.getByRole('combobox', { name: '波斯向运方向' })).toHaveAttribute('data-value', 'converse');
      expect(screen.getByRole('combobox', { name: '波斯向运应期上限' })).toHaveAttribute('data-value', '120');
    });
    it('新请求未完成时不把旧结果用于新参数快照', async () => {
      render(<AstroPersianOriginalPanel chart={chart} />);
      await waitFor(() => expect(saveSnapshot).toHaveBeenCalled());
      saveSnapshot.mockClear();
      rpc.mockReturnValueOnce(new Promise(() => {}));
      chooseSelectValue('波斯向运年弧口径', 'naibod');
      expect(saveSnapshot).not.toHaveBeenCalled();
    });
    it('反向推运显示负的象征弧', async () => {
      rpc.mockResolvedValue({ ageYears: 26, rateKey: 'persian', direction: 'converse', chart: { objects: [{ id: 'Sun', lon: 344 }], aspects: [] }, natalChart: { chart: { objects: [{ id: 'Sun', lon: 10 }] } } });
      render(<AstroPersianOriginalPanel chart={chart} />);
      chooseSelectValue('波斯向运方向', 'converse');
      await waitFor(() => expect(screen.getByText('-26.000000°')).toBeTruthy());
    });
    it('请求失败后可用确定重新计算同一时刻', async () => {
      rpc.mockRejectedValueOnce(new Error('临时错误'));
      render(<AstroPersianOriginalPanel chart={chart} />);
      await screen.findByText(/临时错误/);
      fireEvent.click(screen.getByRole('button', { name: '确定' }));
      await waitFor(() => expect(screen.getByRole('table', { name: '波斯向运位置相位表' })).toBeTruthy());
    });
    it('邻近应期在向运盘加载时仍显示，并给出距当前推运年龄的差值', async () => {
      rpc.mockReturnValue(new Promise(() => {}));
      render(<AstroPersianOriginalPanel chart={chart} />);
      setMoment('2001', '2', '28', '6', '34');
      const table = screen.getByRole('table', { name: '波斯向运邻近应期表' });
      expect(Array.from(table.querySelectorAll('thead th')).map(x => x.textContent)).toEqual(['年龄', '距今', '向运', '相位', '本命']);
      const row = Array.from(table.querySelectorAll<HTMLTableRowElement>('tbody tr')).find(x => x.cells[0].textContent === '60');
      expect(row?.cells[1].textContent).toBe('+59');
    });
    it('出生资料改变但本命盘尚未重排时隐藏旧应期，待新盘到达后恢复', async () => {
      rpc.mockReturnValue(new Promise(() => {}));
      const view = render(<AstroPersianOriginalPanel chart={chart} chartParams={chart.params} />);
      expect(screen.getByRole('table', { name: '波斯向运应期年表' }).querySelectorAll('tbody tr').length).toBeGreaterThan(0);
      view.rerender(<AstroPersianOriginalPanel chart={chart} chartParams={{ ...chart.params, date: '2001-02-28' }} />);
      expect(screen.getByRole('table', { name: '波斯向运应期年表' }).querySelectorAll('tbody tr')).toHaveLength(0);
      expect(screen.queryByRole('table', { name: '波斯向运邻近应期表' })).toBeNull();
      const updated = { ...chart, params: { ...chart.params, date: '2001-02-28' } };
      view.rerender(<AstroPersianOriginalPanel chart={updated} chartParams={updated.params} />);
      expect(screen.getByRole('table', { name: '波斯向运应期年表' }).querySelectorAll('tbody tr').length).toBeGreaterThan(0);
    });
    it('分栏编辑支持公元前，并在切换月份时按实际月末截取日期', async () => {
      render(<AstroPersianOriginalPanel chart={chart} />);
      setMoment('2024', '1', '31', '12', '0');
      setTimedPart('波斯向运', '月份', 2);
      await expectTime('2024-02-29 12:00');
      setTimedPart('波斯向运', '纪元', -1);
      setTimedYear('波斯向运', 300);
      await expectTime('-300-02-28 12:00');
    });
    it('以独立纪元保存的公元前本命输入目标年龄时，从公元前出生日期推进', async () => {
      const bce = { ...chart, params: { ...chart.params, date: '0300/04/09', ad: -1 } };
      render(<AstroPersianOriginalPanel chart={bce} />);
      fireEvent.change(screen.getByLabelText('波斯向运目标年龄'), { target: { value: '1' } });
      expect(screen.getByRole('button', { name: '波斯向运时间选择' })).toHaveTextContent('-0299-04-09 06:34');
      await expectTime('-299-04-09 06:34');
    });
    it.each([
      ['-0001-12-31', '-1-12-31 23:59'], ['0001-01-01', '1-01-01 23:59'],
      ['0300-04-09', '300-04-09 23:59'], ['1000-04-09', '1000-04-09 23:59'],
    ])('历史目标 %s 保留内部日期并以参考格式传给后端', async (date, expected) => {
      const session = { date, time: '23:59', step: '4m' as const, rate: 'persian' as const, direction: 'direct' as const, orb: 1, nodeRetrograde: false, maxYears: 90 };
      render(<AstroPersianOriginalPanel chart={chart} savedSession={session} />);
      await expectTime(expected);
      expect(screen.getByRole('button', { name: '波斯向运时间选择' })).toHaveTextContent(`${date} 23:59`);
    });
    it.each([
      ['1y', '2025-01-31 12:00'], ['1mo', '2024-03-01 12:00'], ['1d', '2024-02-01 12:00'],
      ['1h', '2024-01-31 13:00'], ['4m', '2024-01-31 12:04'],
    ])('步长 %s 向后并向前恢复原时刻', async (step, expected) => {
      render(<AstroPersianOriginalPanel chart={chart} />);
      setMoment('2024', '1', '31', '12', '0');
      chooseSelectValue('波斯向运步长', step);
      fireEvent.click(screen.getByLabelText('波斯向运向后一步'));
      await expectTime(expected);
      fireEvent.click(screen.getByLabelText('波斯向运向前一步'));
      await expectTime(step === '1mo' ? '2024-02-01 12:00' : '2024-01-31 12:00');
    });
    it.each([
      ['+08:00', '2000', '2', '29', '6', '39', '2000-02-29 06:35'],
      ['-05:00', '2000', '2', '28', '17', '39', '2000-02-28 17:35'],
    ])('按参考端出生边界限制 %s 的负向步进，直接编辑仍可早于出生', async (zone, year, month, day, hour, minute, allowed) => {
      const natal = { ...chart, params: { ...chart.params, zone } };
      render(<AstroPersianOriginalPanel chart={natal} />);
      setMoment(year, month, day, hour, minute);
      chooseSelectValue('波斯向运步长', '4m');
      fireEvent.click(screen.getByLabelText('波斯向运向前一步'));
      await expectTime(allowed);
      const count = rpc.mock.calls.length;
      fireEvent.click(screen.getByLabelText('波斯向运向前一步'));
      expect(rpc.mock.calls.length).toBe(count);
      expect(screen.getByRole('button', { name: '波斯向运时间选择' })).toHaveTextContent(allowed);
      setTimedPart('波斯向运', '分钟', 30);
      await expectTime(allowed.replace(':35', ':30'));
    });
    it('年份向前跨入改历缺失日时按参考端落在十月二十日', async () => {
      const natal = { ...chart, params: { ...chart.params, date: '1500-01-01', time: '12:00:00', zone: '+08:00' } };
      render(<AstroPersianOriginalPanel chart={natal} />);
      setMoment('1583', '10', '10', '23', '59');
      chooseSelectValue('波斯向运步长', '1y');
      fireEvent.click(screen.getByLabelText('波斯向运向前一步'));
      await expectTime('1582-10-20 23:59');
    });
    it('切换共享盘面选项时，内圈星体、宫头标记与角线即时更新', async () => {
      const axes = ['Asc', 'Desc', 'MC', 'IC'].map((id, i) => ({ id, lon: i * 90 }));
      rpc.mockResolvedValue({ ageYears: 26, chart: { objects: [{ id: 'Sun', lon: 36 }], aspects: [] }, natalChart: { chart: { objects: [{ id: 'Sun', lon: 10 }, ...axes], houses: Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: i * 30 })) }, aspects: { normalAsp: {} } } });
      const natalFrame = { ...chart, result: { chart: { ...chart.result.chart, objects: [{ id: 'Sun', lon: 10 }, ...axes], houses: Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: i * 30 })) } } };
      render(<AstroPersianOriginalPanel chart={natalFrame} />);
      const wheel = await screen.findByRole('img', { name: '波斯向运双盘：内圈本命，外圈向运' });
      expect(wheel.querySelectorAll('[data-cusp-label]')).toHaveLength(12);
      expect(wheel.querySelectorAll('[data-angle-line]')).toHaveLength(4);
      localStorage.setItem('xuanyu.astro.chartDisplay', JSON.stringify([2]));
      fireEvent(window, new Event('xuanyu:astro-chart-display-changed'));
      await waitFor(() => expect(wheel.querySelectorAll('[data-cusp-label]')).toHaveLength(0));
      expect(wheel.querySelectorAll('[data-angle-line]')).toHaveLength(0);
      expect(wheel.querySelectorAll('[data-chart="本命"][data-body]')).toHaveLength(0);
      expect(wheel.querySelectorAll('[data-chart="向运"][data-body]')).toHaveLength(1);
    });
  });
});

describe('波斯向运步进边界', () => {
  const chart = { params: { birth: '2000-02-29 06:34:00', date: '2000-02-29', time: '06:34:00', zone: '+08:00', lat: '40n43', lon: '74w00' }, result: { chart: { objects: [{ id: 'Sun', lon: 10 }, { id: 'Moon', lon: 70 }], houses: [], angles: [] } } };

  it.each([
    ['+08:00', '2000', '2', '29', '6', '38', '2000-02-29 06:34', '6', '28', '2000-02-29 06:32'],
    ['-05:00', '2000', '2', '28', '17', '38', '2000-02-28 17:34', '17', '28', '2000-02-28 17:32'],
    ['+05:30', '2000', '2', '29', '4', '8', '2000-02-29 04:04', '3', '58', '2000-02-29 04:02'],
  ])('%s 的减号允许到达出生边界但不能再退；更早时刻仍可编辑并向后推进', async (zone, year, month, day, hour, minute, boundary, earlyHour, earlyMinute, forward) => {
    render(<AstroPersianOriginalPanel chart={{ ...chart, params: { ...chart.params, zone } }} />);
    setMoment(year, month, day, hour, minute);
    chooseSelectValue('波斯向运步长', '4m');
    fireEvent.click(screen.getByLabelText('波斯向运向前一步'));
    await expectTime(boundary);
    const count = rpc.mock.calls.length;
    fireEvent.click(screen.getByLabelText('波斯向运向前一步'));
    expect(rpc.mock.calls.length).toBe(count);
    expect(screen.getByRole('button', { name: '波斯向运时间选择' })).toHaveTextContent(boundary);
    setMoment(year, month, day, earlyHour, earlyMinute);
    await expectTime(`${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')} ${earlyHour.padStart(2, '0')}:${earlyMinute.padStart(2, '0')}`);
    fireEvent.click(screen.getByLabelText('波斯向运向后一步'));
    await expectTime(forward);
  });
  it('从 1583 年按年后退进入改历缺失日时落在十月二十日', async () => {
    const natal = { ...chart, params: { ...chart.params, birth: '1500-01-01 12:00:00', date: '1500-01-01', time: '12:00:00' } };
    render(<AstroPersianOriginalPanel chart={natal} />);
    setMoment('1583', '10', '10', '23', '59');
    chooseSelectValue('波斯向运步长', '1y');
    fireEvent.click(screen.getByLabelText('波斯向运向前一步'));
    await expectTime('1582-10-20 23:59');
  });
});
