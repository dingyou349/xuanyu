import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { chooseSelectOption } from './helpers/select';
import { VedicStudio } from '../src/renderers/vedic/VedicStudio';
import live from '../../rust/horosa-india/test-data/india-v312-kp-varga.json';

function renderStudio() {
  const recalculate = vi.fn();
  const result = { ...live.display, jyotish: {
    ...live.expected, nadi: { bhriguBindu: { signIndex: 3, signLabel: '巨蟹', signlon: 5 } },
    panchanga: { nakshatra: { index: 23, name: 'Dhanishta', number28: 24, isAbhijit: false, detail: { labelCn: '虚' } } },
  } };
  render(<VedicStudio chart={{ kind: 'india', params: { date: '1990-01-01', time: '12:00:00' } }} result={result} onRecalculate={recalculate} />);
  fireEvent.click(screen.getByText('星盘与算法'));
  return recalculate;
}

describe('印度占星算法与显示选项', () => {
  it('27/28 宿是五支显示口径，使用结果中的真实编号', () => {
    const recalculate = renderStudio();
    fireEvent.click(screen.getByRole('tab', { name: '五支' }));
    expect(screen.queryByText('28 宿口径')).toBeNull();
    chooseSelectOption('二十七/二十八宿口径', '28 宿 Abhijit');
    expect(screen.getByText('28 宿口径').parentElement).toHaveTextContent('第 24 宿');
    expect(recalculate).not.toHaveBeenCalled();
  });

  it('卡拉卡和星曜战判据传入后端重算，并保留前一项', () => {
    const recalculate = renderStudio();
    chooseSelectOption('Chara Kāraka', '7 卡拉卡（古典·无罗睺）');
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({ karakaScheme: '7' }));
    chooseSelectOption('星曜战判据', '黄经较小者胜');
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({ karakaScheme: '7', yuddhaCriterion: 'longitude' }));
  });

  it('盘面叠加读取真实福德点，并可关闭', () => {
    const recalculate = renderStudio();
    chooseSelectOption('盘面叠加', 'Bhrigu Bindu 福德点');
    expect(screen.getByTitle('Bhrigu Bindu 巨蟹 5.0°')).toHaveTextContent('BB');
    expect(recalculate).not.toHaveBeenCalled();
    chooseSelectOption('盘面叠加', '无（默认）');
    expect(screen.queryByTitle('Bhrigu Bindu 巨蟹 5.0°')).toBeNull();
  });
});
