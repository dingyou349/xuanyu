import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { VedicStudio } from '../src/renderers/vedic/VedicStudio';
import { chooseSelectValue } from './helpers/select';
import moduleResults from './fixtures/module-results.json';

const chart = { kind: 'india', params: { date: '1990-01-01', time: '12:00:00', zone: '+08:00', hsys: 0 } };
const result = (moduleResults as any).india;

async function selectSchool(name: RegExp) {
  fireEvent.click(screen.getByRole('combobox', { name: '流派' }));
  const option = await screen.findByRole('option', { name });
  fireEvent.pointerDown(option, { pointerType: 'mouse' });
  fireEvent.click(option);
}

describe('印度流派预设', () => {
  it.each([
    [/Jaimini 贾米尼/, 'jaimini', 'lahiri', 0, 'chara', '映象', ['分盘', '五支', '大运', '星曜', 'Yoga', '映象', '敌友', '校时']],
    [/Tājika 塔吉卡/, 'tajika', 'lahiri', 0, 'vimshottari', '年度', ['分盘', '五支', '大运', '年度', '问事', '校时']],
    [/KP 系统/, 'kp', 'krishnamurti', 3, 'vimshottari', 'KP/详时', ['分盘', '大运', '八分', 'KP/详时', '行运', '问事', '校时']],
    [/Nāḍī 纳迪/, 'nadi', 'lahiri', 0, 'vimshottari', '纳迪', ['分盘', '大运', '星曜', '副星', '校时', '纳迪']],
    [/Western Sidereal 西方恒星/, 'western_sidereal', 'fagan_bradley', 3, 'vimshottari', '分盘', ['分盘', '五支', '大运', '星曜', '敌友', '校时']],
  ])('切换 %s 同步计算口径与分析页', async (label, school, ayanamsa, hsys, dasha, primary, visible) => {
    const recalculate = vi.fn();
    render(<VedicStudio chart={chart} result={result} onRecalculate={recalculate} />);
    await selectSchool(label);
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({
      indiaSchool: school, indiaAyanamsa: ayanamsa, hsys, indiaHsys: hsys, dashaSystem: dasha,
    }));
    const tabs = screen.getByRole('tablist', { name: '印占分析页' });
    await waitFor(() => expect(within(tabs).getByRole('tab', { name: primary, selected: true })).toBeVisible());
    expect(within(tabs).getAllByRole('tab').map(tab => tab.textContent)).toEqual(visible);
  });

  it('换派后可以单独覆盖宫制，返回默认派恢复全部分析页', async () => {
    const recalculate = vi.fn();
    render(<VedicStudio chart={chart} result={result} onRecalculate={recalculate} />);
    await selectSchool(/KP 系统/);
    fireEvent.click(screen.getByRole('combobox', { name: '分宫制' }));
    const equal2 = await screen.findByRole('option', { name: /Equal 2/ });
    fireEvent.pointerDown(equal2, { pointerType: 'mouse' });
    fireEvent.click(equal2);
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({ indiaSchool: 'kp', hsys: 24, indiaHsys: 24 }));
    await selectSchool(/Parāśarī 帕拉萨拉/);
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({ indiaSchool: 'parashari', hsys: 0, indiaHsys: 0 }));
    expect(within(screen.getByRole('tablist', { name: '印占分析页' })).getByRole('tab', { name: '大运', selected: true })).toBeVisible();
  });

  it('择日嵌入切派时不改变当前分宫口径', async () => {
    const recalculate = vi.fn();
    render(<VedicStudio chart={{ ...chart, params: { ...chart.params, indiaHsys: 0 } }} result={result} zeriMode onRecalculate={recalculate} />);
    await selectSchool(/KP 系统/);
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({ indiaSchool: 'kp', hsys: 0, indiaHsys: 0 }));
  });

  it('分盘重算尚未返回时切回原分盘，仍发送最新选择', () => {
    const recalculate = vi.fn();
    render(<VedicStudio chart={chart} result={result} onRecalculate={recalculate} />);
    chooseSelectValue('默认分盘', 'D9');
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({ chartnum: 9 }));
    chooseSelectValue('默认分盘', 'Natal');
    expect(recalculate).toHaveBeenCalledTimes(2);
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({ chartnum: 1 }));
  });

  it('重算期间修改显示参照，结果返回后保留最新选择', async () => {
    const recalculate = vi.fn();
    const shortTimeChart = { ...chart, params: { ...chart.params, time: '12:00' } };
    const { rerender } = render(<VedicStudio chart={shortTimeChart} result={result} onRecalculate={recalculate} />);
    await selectSchool(/KP 系统/);
    const requested = recalculate.mock.calls[0][0];
    chooseSelectValue('第1宫布盘', 'Mercury');
    chooseSelectValue('显示方向', 'clockwise');
    fireEvent.click(screen.getByRole('button', { name: /星盘与算法/ }));
    chooseSelectValue('二十七/二十八宿口径', '28');
    expect(recalculate).toHaveBeenCalledTimes(1);
    rerender(<VedicStudio chart={{ ...shortTimeChart, params: { ...shortTimeChart.params, ...requested, time: '12:00:00' } }}
      result={result} onRecalculate={recalculate} />);
    expect(screen.getByRole('combobox', { name: '第1宫布盘' })).toHaveTextContent('水星');
    expect(screen.getByRole('combobox', { name: '显示方向' })).toHaveTextContent('顺时针');
    expect(screen.getByRole('combobox', { name: '二十七/二十八宿口径' })).toHaveTextContent('28 宿');
  });

  it('切换到其他命例时使用新命例的显示设置', async () => {
    const recalculate = vi.fn();
    const { rerender } = render(<VedicStudio chart={chart} result={result} onRecalculate={recalculate} />);
    await selectSchool(/KP 系统/);
    chooseSelectValue('第1宫布盘', 'Mercury');
    rerender(<VedicStudio chart={{ ...chart, params: { ...chart.params, date: '1995-05-06', indiaLagnaRef: 'Moon' } }}
      result={result} onRecalculate={recalculate} />);
    expect(screen.getByRole('combobox', { name: '第1宫布盘' })).toHaveTextContent('月亮');
  });

  it('择日工作台先更新参数、后返回结果时保留期间修改的显示参照', async () => {
    const recalculate = vi.fn();
    const { rerender } = render(<VedicStudio chart={chart} result={result} zeriMode onRecalculate={recalculate} />);
    await selectSchool(/KP 系统/);
    const requestedChart = { ...chart, params: { ...chart.params, ...recalculate.mock.calls[0][0] } };
    rerender(<VedicStudio chart={requestedChart} result={null} zeriMode loading onRecalculate={recalculate} />);
    chooseSelectValue('第1宫布盘', 'Mercury');
    rerender(<VedicStudio chart={requestedChart} result={{ ...result, params: { ...result.params } }} zeriMode
      onRecalculate={recalculate} />);
    expect(screen.getByRole('combobox', { name: '第1宫布盘' })).toHaveTextContent('水星');
  });
});
