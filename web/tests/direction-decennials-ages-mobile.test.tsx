import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { AstroDecennialsOriginalPanel } from '../src/direction/AstroDecennialsOriginalPanel';
import { AstroPlanetaryAgesOriginalPanel } from '../src/direction/AstroPlanetaryAgesOriginalPanel';
import { TestDirectionBoard } from './support/directionRadixFixture';
import { chooseSelectValue } from './helpers/select';

vi.mock('../src/renderers/astro/AstroWheel', () => ({
  AstroWheel: () => (
    <>
      <div role="img" aria-label="十年大运星盘" />
      <div role="img" aria-label="行星年龄星盘" />
    </>
  ),
}));
vi.mock('../src/direction/ReturnMobilePositions', () => ({ ReturnMobilePositions: () => null }));

const objects = [['Moon', 100], ['Mercury', 25], ['Venus', 220], ['Sun', 15], ['Mars', 65], ['Jupiter', 180], ['Saturn', 280]].map(([id, lon]) => ({ id, lon }));
const houses = Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: i * 30 }));
const chart = { params: { birth: '2000-01-01 12:00:00', zone: '+08:00' }, result: { chart: { isDiurnal: true, objects, houses } } };

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('matchMedia', (query: string) => ({
    media: query, matches: query === '(max-width: 767px)',
    addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(),
  }));
});
afterEach(() => vi.unstubAllGlobals());

describe('十年大运移动端', () => {
  it('手机先显示星盘，通过底部入口调整设置并查看运期', () => {
    render(<AstroDecennialsOriginalPanel chart={chart} />);
    expect(screen.getByRole('img', { name: '十年大运星盘' })).toBeVisible();
    expect(screen.queryByRole('combobox', { name: '十年大运起始主星' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '十年大运参数' }));
    const settings = screen.getByRole('dialog', { name: '十年大运参数' });
    chooseSelectValue('十年大运起始主星', 'Moon');
    expect(within(settings).getByText(/当前实际起运：月亮/)).toBeVisible();
    fireEvent.click(within(settings).getByRole('button', { name: '关闭' }));
    fireEvent.click(screen.getByRole('button', { name: '十年大运运期' }));
    let details = screen.getByRole('dialog', { name: '十年大运运期' });
    let tree = within(details).getByRole('tree', { name: '十年大运运期' });
    expect(tree.querySelector('[data-decennial-level="1"]')).toHaveAttribute('data-decennial-planet', 'Moon');
    const second = tree.querySelector('[data-decennial-level="2"]') as HTMLElement;
    fireEvent.click(within(second).getByRole('button', { name: /展开 第2层 第1段/ }));
    expect(second.querySelectorAll('[data-decennial-level="3"]')).toHaveLength(7);
    fireEvent.click(within(details).getByRole('button', { name: '关闭' }));
    fireEvent.click(screen.getByRole('button', { name: '十年大运运期' }));
    details = screen.getByRole('dialog', { name: '十年大运运期' });
    tree = within(details).getByRole('tree', { name: '十年大运运期' });
    expect(tree.querySelectorAll('[data-decennial-level="3"]')).toHaveLength(7);
    fireEvent.click(within(details).getByRole('button', { name: '关闭' }));
    fireEvent.click(screen.getByRole('button', { name: '十年大运参数' }));
    expect(screen.getByRole('combobox', { name: '十年大运起始主星' })).toHaveAttribute('data-value', 'Moon');
  });

  it('切换推运技法时移除十年大运底部入口', async () => {
    render(<TestDirectionBoard chart={chart} initialTechnique="decennials" />);
    expect(await screen.findByRole('button', { name: '十年大运参数' })).toBeVisible();
    fireEvent.click(screen.getByTitle('波斯法达大限与子限轮值'));
    expect(screen.queryByRole('button', { name: '十年大运参数' })).toBeNull();
    expect(screen.queryByRole('button', { name: '十年大运运期' })).toBeNull();
  });
});

describe('行星年龄移动端', () => {
  it('手机先看星盘，通过阶段入口切换年数并保留表格高亮', () => {
    render(<AstroPlanetaryAgesOriginalPanel chart={chart} />);
    expect(screen.getByRole('img', { name: '行星年龄星盘' })).toBeVisible();
    expect(screen.queryByRole('table', { name: '行星年四档' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '行星年龄阶段' }));
    let panel = screen.getByRole('dialog', { name: '行星年龄阶段' });
    expect(within(panel).getAllByRole('listitem')).toHaveLength(7);
    fireEvent.click(within(panel).getByRole('radio', { name: '大年' }));
    expect(within(panel).getByRole('radio', { name: '大年' })).toHaveAttribute('aria-checked', 'true');
    expect(within(within(panel).getByRole('table', { name: '行星年四档' })).getAllByRole('cell').filter(x => x.getAttribute('data-active') === 'true')).toHaveLength(7);
    fireEvent.click(within(panel).getByRole('button', { name: '关闭' }));
    fireEvent.click(screen.getByRole('button', { name: '行星年龄阶段' }));
    panel = screen.getByRole('dialog', { name: '行星年龄阶段' });
    expect(within(panel).getByRole('radio', { name: '大年' })).toHaveAttribute('aria-checked', 'true');
    expect(JSON.parse(localStorage.getItem('horosa.direction.settings.v1')!).values.yearBand).toBe('greater');
  });

  it('离开技法时不保留行星年龄底部入口', async () => {
    render(<TestDirectionBoard chart={chart} initialTechnique="planetaryages" />);
    expect(await screen.findByRole('button', { name: '行星年龄阶段' })).toBeVisible();
    fireEvent.click(screen.getByTitle('波斯法达大限与子限轮值'));
    expect(screen.queryByRole('button', { name: '行星年龄阶段' })).toBeNull();
  });
});
