import React, { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import audit from '../../docs/parity/2026-11-12-india-options-results.json';
import live from '../../rust/horosa-india/test-data/india-v312-kp-varga.json';
import moduleResults from './fixtures/module-results.json';
import { chooseSelectValue } from './helpers/select';
import { VedicSettingsSidebar } from '../src/renderers/vedic/VedicSettingsSidebar';
import { VedicStudio } from '../src/renderers/vedic/VedicStudio';
import { VedicDashaDeck } from '../src/renderers/vedic/VedicDashaDeck';
import { VedicVargaVariantsPanel } from '../src/renderers/vedic/VedicVargaVariantsPanel';
import { INDIA_DASHA_VARIANT_SPECS } from '../src/renderers/vedic/vedicConstants';
import { sanitizeCalculateBody } from '../src/platform/calculateContractParams';

// These values are the independently recorded reference/target calculation
// cases. Exercise the actual controls as well as the direct RPC comparison.
const options = (group: string) => audit.rows.filter(row => row.group === group).map(row => row.option);
const requestParams = (patch: Record<string, any>): any =>
  (sanitizeCalculateBody({ kind: 'india', params: patch }) as any).params;
function selectionOrder(label: string, values: string[]) {
  const current = screen.getByRole('combobox', { name: label }).getAttribute('data-value');
  return [...values.filter(value => value !== current), ...values.filter(value => value === current)];
}

function SidebarHarness({ changed }: { changed: (patch: Record<string, any>) => void }) {
  const [fields, setFields] = useState<Record<string, any>>({});
  return <VedicSettingsSidebar fields={fields} onFieldsChange={patch => {
    changed(patch);
    setFields(previous => ({ ...previous, ...patch }));
  }} />;
}

describe('印度占星逐值控件接线', () => {
  it('24 种分宫制、47 种岁差和两种交点均能从控件送出', () => {
    expect(Object.fromEntries(['house', 'ayanamsa', 'varga', 'dasha', 'seed', 'year', 'variant', 'node', 'varga_variant', 'karaka', 'yuddha']
      .map(group => [group, options(group).length]))).toEqual({
      house: 24, ayanamsa: 47, varga: 20, dasha: 18, seed: 21, year: 3,
      variant: 54, node: 2, varga_variant: 15, karaka: 2, yuddha: 2,
    });
    const changed = vi.fn();
    render(<SidebarHarness changed={changed} />);
    const cases = [
      ['分宫制', 'house', (value: string) => ({ hsys: Number(value), indiaHsys: Number(value) })],
      ['岁差制', 'ayanamsa', (value: string) => ({ indiaAyanamsa: value })],
      ['交点', 'node', (value: string) => ({ indiaNodeType: value })],
    ] as const;
    for (const [label, group, expected] of cases) {
      for (const value of selectionOrder(label, options(group))) {
        const previous = changed.mock.calls.length;
        chooseSelectValue(label, value);
        expect(changed).toHaveBeenCalledTimes(previous + 1);
        expect(changed).toHaveBeenLastCalledWith(expected(value));
        const request = requestParams(changed.mock.lastCall![0]);
        const key = group === 'house' ? 'indiaHsys' : group === 'ayanamsa' ? 'indiaAyanamsa' : 'indiaNodeType';
        expect(request.options[key]).toBe(group === 'house' ? Number(value) : value);
        if (group === 'house') expect(request.hsys).toBe(Number(value));
      }
    }
  }, 120_000);

  it('20 个默认分盘均触发相应分盘号的重算', () => {
    const recalculate = vi.fn();
    render(<VedicStudio chart={{ kind: 'india', params: { date: '1990-01-01', time: '12:00:00' } }}
      result={(moduleResults as any).india} onRecalculate={recalculate} />);
    const values = options('varga').map(value => value === '1' ? 'Natal' : `D${value}`);
    for (const value of selectionOrder('默认分盘', values)) {
      const previous = recalculate.mock.calls.length;
      chooseSelectValue('默认分盘', value);
      expect(recalculate).toHaveBeenCalledTimes(previous + 1);
      expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({ chartnum: value === 'Natal' ? 1 : Number(value.slice(1)) }));
      expect(requestParams(recalculate.mock.lastCall![0]).options.chartnum).toBe(value === 'Natal' ? 1 : Number(value.slice(1)));
    }
  }, 120_000);

  it('18 种大运、21 个起点和三种年长均触发相应重算', () => {
    const recalculate = vi.fn();
    render(<VedicDashaDeck chartObj={{}} onRecalculate={recalculate} />);
    const cases = [
      ['大运体系', 'dasha', 'dashaSystem'],
      ['起点', 'seed', 'dashaSeed'],
      ['年长', 'year', 'dashaYearLength'],
    ] as const;
    for (const [label, group, key] of cases) {
      for (const value of selectionOrder(label, options(group))) {
        const previous = recalculate.mock.calls.length;
        chooseSelectValue(label, value);
        expect(recalculate).toHaveBeenCalledTimes(previous + 1);
        expect(recalculate).toHaveBeenLastCalledWith({ [key]: group === 'year' ? Number(value) : value });
        expect(requestParams(recalculate.mock.lastCall![0]).options[key]).toBe(group === 'year' ? Number(value) : value);
      }
    }
  }, 120_000);

  it('23 项大运流派细项的 54 个值均能设置并恢复默认', () => {
    const changed = vi.fn();
    render(<SidebarHarness changed={changed} />);
    fireEvent.click(screen.getByRole('button', { name: /大运流派细项/ }));
    expect(INDIA_DASHA_VARIANT_SPECS.map(spec => spec.key)).toEqual(
      [...new Set(options('variant').map(option => option.split('=')[0]))],
    );
    for (const spec of INDIA_DASHA_VARIANT_SPECS) {
      const prefix = `${spec.key}=`;
      const values = options('variant').filter(option => option.startsWith(prefix)).map(option => option.slice(prefix.length));
      expect(values.length).toBeGreaterThan(1);
      for (const value of selectionOrder(spec.affects, values)) {
        const previous = changed.mock.calls.length;
        chooseSelectValue(spec.affects, value);
        expect(changed).toHaveBeenCalledTimes(previous + 1);
        const variants = changed.mock.lastCall![0].dashaVariants;
        if (value === spec.default) expect(variants).not.toHaveProperty(spec.key);
        else expect(variants).toHaveProperty(spec.key, value);
        expect(JSON.parse(requestParams(changed.mock.lastCall![0]).options.dashaVariants)).toEqual(variants);
      }
    }
  }, 120_000);

  it('六类分盘流派的 15 个值均能设置并恢复默认', () => {
    const recalculate = vi.fn();
    function VariantsHarness() {
      const [vargaVariant, setVargaVariant] = useState<Record<string, string>>({});
      return <VedicVargaVariantsPanel jyotish={live.expected} chartParams={{ vargaVariant }} onRecalculate={patch => {
        recalculate(patch);
        setVargaVariant(JSON.parse(patch.vargaVariant));
      }} />;
    }
    render(<VariantsHarness />);
    expect([...new Set(options('varga_variant').map(option => option.split('=')[0]))])
      .toEqual(['D2', 'D3', 'D5', 'D11', 'D24', 'D30']);
    for (const chartnum of ['2', '3', '5', '11', '24', '30']) {
      const prefix = `D${chartnum}=`;
      const values = options('varga_variant').filter(option => option.startsWith(prefix)).map(option => option.slice(prefix.length));
      for (const value of selectionOrder(`D${chartnum} 分盘流派`, values)) {
        const previous = recalculate.mock.calls.length;
        chooseSelectValue(`D${chartnum} 分盘流派`, value);
        expect(recalculate).toHaveBeenCalledTimes(previous + 1);
        const variants = JSON.parse(recalculate.mock.lastCall![0].vargaVariant);
        if (value === 'standard') expect(variants).not.toHaveProperty(chartnum);
        else expect(variants).toHaveProperty(chartnum, value);
        expect(JSON.parse(requestParams(recalculate.mock.lastCall![0]).options.vargaVariant)).toEqual(variants);
      }
    }
  }, 120_000);

  it('卡拉卡和星曜战两种判据均能从控件送出', () => {
    const changed = vi.fn();
    render(<SidebarHarness changed={changed} />);
    fireEvent.click(screen.getByRole('button', { name: /星盘与算法/ }));
    for (const [label, group, key] of [
      ['Chara Kāraka', 'karaka', 'karakaScheme'], ['星曜战判据', 'yuddha', 'yuddhaCriterion'],
    ]) {
      for (const value of selectionOrder(label, options(group))) {
        const previous = changed.mock.calls.length;
        chooseSelectValue(label, value);
        expect(changed).toHaveBeenCalledTimes(previous + 1);
        expect(changed).toHaveBeenLastCalledWith({ [key]: value });
        expect(requestParams(changed.mock.lastCall![0]).options[key]).toBe(value);
      }
    }
  });

  it('22 种第一宫参照均能从控件选中', () => {
    const changed = vi.fn();
    render(<SidebarHarness changed={changed} />);
    const values = [
      'asc', 'Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'North Node', 'South Node',
      ...Array.from({ length: 12 }, (_, index) => `house${index + 1}`),
    ];
    for (const value of selectionOrder('第1宫布盘', values)) {
      const previous = changed.mock.calls.length;
      chooseSelectValue('第1宫布盘', value);
      expect(changed).toHaveBeenCalledTimes(previous + 1);
      expect(changed).toHaveBeenLastCalledWith({ indiaLagnaRef: value });
    }
  }, 120_000);
});
