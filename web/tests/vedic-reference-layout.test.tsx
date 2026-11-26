import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { VedicDashaDeck } from '../src/renderers/vedic/VedicDashaDeck';
import moduleResults from './fixtures/module-results.json';

const chart = (moduleResults as any).india;

describe('印度占星参考布局', () => {
  it('五支先显示本次参数及有来源的宫位，再显示五支数据', () => {
    render(<VedicDashaDeck chartObj={chart} />);
    fireEvent.click(screen.getByRole('tab', { name: '五支' }));
    const panel = screen.getByRole('tabpanel');
    const summary = within(panel).getByTestId('vedic-chart-summary');
    expect(summary).toHaveTextContent(chart.params.birth);
    expect(summary).toHaveTextContent(chart.params.ayanamsaLabel);
    expect(summary).toHaveTextContent('白羊');
    expect(summary.compareDocumentPosition(within(panel).getByTestId('vedic-panchanga-panel')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('缺少宫位或参数时明确显示缺失，不填入示例命盘', () => {
    render(<VedicDashaDeck chartObj={{ jyotish: {} }} />);
    fireEvent.click(screen.getByRole('tab', { name: '五支' }));
    const summary = screen.getByTestId('vedic-chart-summary');
    expect(summary).toHaveTextContent('未取数');
    expect(summary).not.toHaveTextContent(chart.params.birth);
    const houses = screen.getByTestId('vedic-houses-summary');
    const table = within(houses).getByRole('table', { name: '宫子表' });
    expect(within(table.querySelector('tbody')!).queryAllByRole('row')).toHaveLength(0);
    expect(within(houses).getByRole('status')).toHaveTextContent('本次排盘未返回宫位数据');
  });

  it('八分将十二座总分置于逐曜矩阵之前，并保留原生单元格', () => {
    render(<VedicDashaDeck chartObj={chart} />);
    fireEvent.click(screen.getByRole('tab', { name: '八分' }));
    const sav = screen.getByTestId('sav-section');
    const bav = screen.getByTestId('bav-section');
    expect(sav.compareDocumentPosition(bav) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByTestId('bav-Sun-Aries')).toHaveTextContent(String(chart.jyotish.ashtakavarga.bhinna.Sun.Aries));
  });

  it('KP 首屏列出星主与次主，完整六级数据仍可读取', () => {
    render(<VedicDashaDeck chartObj={chart} />);
    fireEvent.click(screen.getByRole('tab', { name: 'KP/详时' }));
    const summary = screen.getByTestId('kp-sublord-Sun');
    expect(summary).toHaveTextContent(chart.jyotish.kp.sublords.Sun.starLord.label);
    expect(summary).toHaveTextContent(chart.jyotish.kp.sublords.Sun.subLord.label);
    expect(screen.getByTestId('kp-level-Sun')).toHaveTextContent(chart.jyotish.kp.kpLevels.Sun.Deha);
  });
});
