import { chooseSelectOption } from "./helpers/select";
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { VedicDashaDeck } from '../src/renderers/vedic/VedicDashaDeck';
import { VedicMuhurtaPanel } from '../src/renderers/vedic/VedicMuhurtaPanel';
import { VedicKpTimingPanel } from '../src/renderers/vedic/VedicKpTimingPanel';
import { VedicAnnualPanel, VedicTransitPanel } from '../src/renderers/vedic/VedicExtraPanels';
import { VedicChartSummary } from '../src/renderers/vedic/VedicChartSummary';
import { VedicStudio } from '../src/renderers/vedic/VedicStudio';
import { INDIA_DASHA_VARIANT_SPECS } from '../src/renderers/vedic/vedicConstants';
import { normalizeIndiaDashaVariants } from '../src/ai/original/eastern/AstroConst';
import live from '../../rust/horosa-india/test-data/india-v312-kp-varga.json';

describe('v3.12 印占规则依据与流派设置', () => {
  it('印占摘要使用共享 Card 与 Table 外壳，保留原生列内容', () => {
    render(<VedicChartSummary chartObj={{ params: { birth: '1990-01-01 12:34:56', zone: '+08:00' }, chart: { houses: [] } }} />);
    expect(screen.getByTestId('vedic-chart-summary').querySelectorAll('[data-slot="card"]').length).toBe(3);
    expect(screen.getByTestId('vedic-chart-summary').querySelectorAll('[data-slot="table"]').length).toBe(2);
  });
  it('归档重开读取 options 中的分盘、岁差、大运体系和 JSON 流派设置', () => {
    const recalculate = vi.fn();
    render(<VedicStudio chart={{ kind: 'india', params: {
      date: '1990-01-01', time: '12:34:56', options: {
        chartnum: 9, indiaAyanamsa: 'raman', dashaSystem: 'yogini',
        dashaVariants: '{"deeptadiKhala":"debilitation"}', vargaVariant: '{"5":"parashara"}',
      },
    }, result: { ...live.display, params: { ...live.display.params, chartnum: 9 }, jyotish: live.expected } }} onRecalculate={recalculate} />);
    expect(screen.getByRole('combobox', { name: '默认分盘' })).toHaveTextContent('D9 合作');
    expect(screen.getByRole('combobox', { name: '岁差制' })).toHaveTextContent('B.V. Raman');
    expect(screen.getByRole('combobox', { name: '大运体系' })).toHaveTextContent('Yogini');
    fireEvent.click(screen.getByText(/大运流派细项/));
    const rule = INDIA_DASHA_VARIANT_SPECS.find(spec => spec.key === 'deeptadiKhala');
    expect(rule).toBeDefined();
    expect(screen.getByRole('combobox', { name: rule!.affects })).toHaveTextContent('debilitation');
    fireEvent.click(screen.getByRole('tab', { name: /^分盘$/ }));
    expect(screen.getByRole('combobox', { name: 'D5 分盘流派' })).toHaveTextContent('Parāśara 主星序');
    chooseSelectOption('D11 分盘流派', '连续循环');
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({
      date: '1990-01-01', time: '12:34:56', chartnum: 9, indiaAyanamsa: 'raman', dashaSystem: 'yogini',
      dashaVariants: { deeptadiKhala: 'debilitation' },
    }));
    expect(JSON.parse(recalculate.mock.lastCall![0].vargaVariant)).toEqual({ '5': 'parashara', '11': 'cyclic' });
  });

  it('切换另盘时同步设置与出生时间，后续修改保留该盘的分盘与流派', () => {
    const recalculate = vi.fn();
    const makeChart = (date: string, chartnum: number, system: string, ayanamsa: string, variants: any) => ({
      kind: 'india', params: { date, time: '08:09:10', options: {
        chartnum, dashaSystem: system, indiaAyanamsa: ayanamsa, dashaVariants: variants, vargaVariant: { '11': 'cyclic' },
      } }, result: { ...live.display, params: { ...live.display.params, chartnum }, jyotish: live.expected },
    });
    const { rerender } = render(<VedicStudio chart={makeChart('1990-01-01', 9, 'yogini', 'raman', {})} onRecalculate={recalculate} />);
    rerender(<VedicStudio chart={makeChart('2001-02-03', 5, 'chara', 'krishnamurti', { deeptadiKhala: 'debilitation' })} onRecalculate={recalculate} />);
    expect(screen.getByRole('combobox', { name: '默认分盘' })).toHaveTextContent('D5 世俗');
    expect(screen.getByRole('combobox', { name: '岁差制' })).toHaveTextContent('Krishnamurti (KP)');
    expect(screen.getByRole('combobox', { name: '大运体系' })).toHaveTextContent('Jaimini Chara');
    expect(screen.getByRole('button', { name: '时间' })).toHaveTextContent('2001-02-03 08:09:10');
    chooseSelectOption('交点', '真交点');
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({
      date: '2001-02-03', time: '08:09:10', chartnum: 5, dashaSystem: 'chara',
      dashaVariants: { deeptadiKhala: 'debilitation' }, vargaVariant: { '11': 'cyclic' },
    }));
  });

  it('第二十三条凶恶/困弱细则进入 AI 原版规范化', () => {
    expect(normalizeIndiaDashaVariants('{"deeptadiKhala":"debilitation"}')).toEqual({ deeptadiKhala: 'debilitation' });
    expect(normalizeIndiaDashaVariants({ deeptadiKhala: 'malefic_sign' })).toEqual({});
  });

  it('六组原生分盘对照可切换 D5/D11，保留其他分盘偏好', () => {
    const recalculate = vi.fn();
    const { rerender } = render(<VedicDashaDeck chartObj={{ jyotish: live.expected }}
      chartParams={{ vargaVariant: '{"3":"somanatha"}' }} onRecalculate={recalculate} />);
    fireEvent.click(screen.getByRole('tab', { name: /^分盘$/ }));
    expect(screen.getByText('D5 Pañcāṃśa 五分盘')).toBeInTheDocument();
    expect(screen.getByText('D11 Rudrāṃśa 十一分盘')).toBeInTheDocument();
    expect(screen.getByTestId('varga-variant-d5-Sun')).toHaveTextContent('双子');
    expect(screen.getByTestId('varga-variant-d5-Sun')).toHaveTextContent('射手');
    chooseSelectOption('D5 分盘流派', 'Parāśara 主星序');
    expect(JSON.parse(recalculate.mock.calls[0][0].vargaVariant)).toEqual({ '3': 'somanatha', '5': 'parashara' });
    rerender(<VedicDashaDeck chartObj={{ jyotish: live.expected }}
      chartParams={{ vargaVariant: { '3': 'somanatha', '5': 'parashara' } }} onRecalculate={recalculate} />);
    chooseSelectOption('D5 分盘流派', '标准 奇白羊偶天秤');
    expect(JSON.parse(recalculate.mock.calls[1][0].vargaVariant)).toEqual({ '3': 'somanatha' });
  });

  it('择时显示出生吠陀日，并尊重周三 Abhijit 不取吉', () => {
    const muhurta = { ...live.expected.muhurta, vedicDate: '2026-10-28', vedicWeekday: 3,
      birthMuhurta: { ...live.expected.muhurta.birthMuhurta, isAbhijit: true, abhijitAuspicious: false, nature: 'mixed' } };
    render(<VedicMuhurtaPanel jyotish={{ muhurta }} />);
    expect(screen.getByTestId('muhurta-vedic-day')).toHaveTextContent('2026-10-28');
    expect(screen.getByTestId('muhurta-vedic-day')).toHaveTextContent('星期三');
    expect(screen.getByTestId('muhurta-birth-abhijit')).toHaveTextContent('周三不取吉');
  });

  it('KP 显示 D1 宫头依据及罗计节点代理宫', () => {
    render(<VedicKpTimingPanel jyotish={live.expected} />);
    expect(screen.getByTestId('kp-basis')).toHaveTextContent('D1');
    expect(screen.getByTestId('kp-basis')).toHaveTextContent('Placidus');
    expect(screen.getByTestId('kp-node-proxy-Rahu')).toHaveTextContent('3 / 4 / 7 / 8 / 10 / 11');
    expect(screen.getByTestId('kp-node-proxy-Ketu')).toHaveTextContent('5 / 12');
  });

  it('全吉盘保留牛宿、行运曜落宿和上游占位格位标注', () => {
    render(<VedicTransitPanel jyotish={{ ...live.expected, gochara: { available: true } }} />);
    expect(screen.getByTestId('sbc-nak28-22')).toHaveTextContent('牛');
    expect(screen.getByTestId('sbc-transit-North Node')).toHaveTextContent('罗');
    expect(screen.getByTestId('sbc-layout-note')).toHaveTextContent('非经典格位');
    expect(screen.getByTestId('sbc-layout-note')).toHaveTextContent('Vedha');
  });

  it('年度相位显示依据真实逆行得到的入相方向', () => {
    render(<VedicAnnualPanel jyotish={live.expected} />);
    expect(screen.getByTestId('tajaka-pair-Jupiter-Saturn')).toHaveTextContent('趋近');
    expect(screen.getByTestId('tajaka-pair-Jupiter-Saturn')).toHaveTextContent('未入容许度');
  });
});
