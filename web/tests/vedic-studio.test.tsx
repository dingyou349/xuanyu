import { describe, it, expect, vi } from 'vitest';
import { TechniqueQuickFunctionsProvider } from "../src/components/result/TechniqueQuickFunctions";
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { VedicSouthChart } from '../src/renderers/vedic/VedicSouthChart';
import { VedicNorthChart } from '../src/renderers/vedic/VedicNorthChart';
import { VedicEastChart } from '../src/renderers/vedic/VedicEastChart';
import { VedicSettingsSidebar } from '../src/renderers/vedic/VedicSettingsSidebar';
import { VedicDashaDeck } from '../src/renderers/vedic/VedicDashaDeck';
import { VedicStudio } from '../src/renderers/vedic/VedicStudio';
import { calculateVimshottariDasha } from '../src/renderers/vedic/vedicDashaHelper';
import { computeIndiaFull } from '../src/platform/offlineCalculationEngine';
import moduleResults from './fixtures/module-results.json';

describe('Indian Astrology (Jyotish / Vedic) 1:1 Studio Alignment', () => {
  const fixture = (moduleResults as any).india;

  it('1. 不再以固定月亮黄经/固定出生时间回填 Vimshottari（真值由 Rust jyotish.dasha 提供）', () => {
    // 无任何真实月亮黄经来源（既无原生 dasha，也无 Moon 对象）时必须显式报错，
    // 而不是用写死的 282.5° 冒充月亮黄经。
    expect(() =>
      calculateVimshottariDasha({ chart: { objects: [] } }, '2003-11-28 16:30:25', 365.25)
    ).toThrowError(/月亮黄经|月宿|moon/i);

    // 缺少出生时间时必须显式报错，而不是回退到写死日期 2003-11-28T16:30:25。
    expect(() => calculateVimshottariDasha({ chart: { objects: [{ id: 'Moon', lon: 12.5 }] } }))
      .toThrowError(/出生时间|birth/i);

    // fixture 自带原生 moonLongitude：结果必须采用原生黄经，而不是任何固定回退值。
    const res = calculateVimshottariDasha(fixture, '2003-11-28 16:30:25', 365.25);
    expect(res).not.toBeNull();
    expect(res!.moonLon).toBeCloseTo(305.0679269781619, 6);
    expect(res!.nakshatra.name).toBeDefined();
    expect(res!.nakshatra.lord).toBeDefined();
    expect(res!.items.length).toBe(10);
    expect(res!.items[0].years).toBeGreaterThan(0);
    expect(res!.items[1].lord.key).toBeDefined();
  });

  it('1b. 无活跃运期时 currentLord 如实为空，不回退 items[2].lord', () => {
    const res = calculateVimshottariDasha(
      { chart: { objects: [{ id: 'Moon', lon: 12.5 }] } },
      '2050-01-01 12:00:00',
      365.25
    );
    expect(res).not.toBeNull();
    expect(res!.items.length).toBe(10);
    expect(res!.items.every((it) => it.active === false)).toBe(true);
    expect(res!.currentLord).toBeNull();
  });

  it('2. renders South Indian 4x4 Grid with planets, houses, and central D1 badge', () => {
    const { container } = render(
      <VedicSouthChart
        chartObj={fixture}
        chartnum={1}
        label="命盘"
        lagnaRef="asc"
        degreeDisplayMode="degree"
      />
    );

    // Center badge exists
    expect(screen.getByText('D1')).toBeDefined();
    expect(screen.getByText('命盘')).toBeDefined();
    // The fixture has no house cusps, so the chart must not invent 0° values.
    expect(container.querySelectorAll('.horosa-india-square-cusp')).toHaveLength(12);
    expect([...container.querySelectorAll('.horosa-india-square-cusp')].every(item => !item.textContent)).toBe(true);
  });

  it('3. renders North Indian Diamond Chart with house geometries', () => {
    const { container } = render(
      <VedicNorthChart
        chartObj={fixture}
        chartnum={1}
        label="命盘"
        lagnaRef="asc"
      />
    );

    expect(screen.getByText('D1')).toBeDefined();
    expect(screen.getByText('命盘')).toBeDefined();
    expect(container.querySelectorAll('.horosa-india-outer-house-tag')).toHaveLength(12);
    expect([...container.querySelectorAll('.horosa-india-outer-house-tag')].every(item => !item.children[1]?.textContent)).toBe(true);
  });

  it('4. renders East Indian (Purva / Bengali) 3x3 Grid Chart', () => {
    const { container } = render(
      <VedicEastChart
        chartObj={fixture}
        chartnum={1}
        label="命盘"
        lagnaRef="asc"
      />
    );

    expect(screen.getByText('D1')).toBeDefined();
    expect(screen.getByText('命盘')).toBeDefined();
    expect(container.querySelectorAll('.horosa-india-outer-house-tag')).toHaveLength(12);
    expect([...container.querySelectorAll('.horosa-india-outer-house-tag')].every(item => !item.children[1]?.textContent)).toBe(true);
  });

  it('5. renders Settings Sidebar with time stepping, location, and direction selector', () => {
    const onFieldsChange = () => {};
    render(
      <VedicSettingsSidebar
        fields={{
          date: '2003-11-28',
          time: '16:30:25',
          cityName: '黄浦区',
          indiaSchool: 'parashari',
          indiaDirection: 'anticlockwise',
        }}
        onFieldsChange={onFieldsChange}
      />
    );

    expect(screen.getByText('印占设置')).toBeDefined();
    expect(screen.getByText('时间与地点')).toBeDefined();
    expect(screen.getByText('黄浦区')).toBeDefined();
    expect(screen.getByRole('combobox',{name:'微调时间'})).toHaveTextContent('四分钟');
    expect(screen.getByText('显示方向')).toBeDefined();
    expect(screen.getAllByText('逆时针').length).toBeGreaterThan(0);

    // Verify school trigger uses shortLabel and opens complete descriptions (1:1 with Image 4)
    expect(screen.getAllByText('Parāśarī 帕拉萨拉').length).toBeGreaterThan(0);
    // Clicking the school trigger opens the portaled popover
    fireEvent.click(screen.getByText('Parāśarī 帕拉萨拉'));
    expect(screen.getAllByText(/全局本命·性格·事业·财富·整体人生/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Jaimini 贾米尼/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Western Sidereal 西方恒星/).length).toBeGreaterThan(0);
  });

  it('6. renders Analysis Deck with Dasha overview, 20 Vargas, and D60 assessment card', () => {
    render(
      <VedicDashaDeck
        chartObj={fixture}
        birthDate="2003-11-28"
        birthTime="16:30:25"
      />
    );

    expect(screen.getAllByText('大运').length).toBeGreaterThan(0);
    // The fixture has a Rust-shaped dasha block: the panel must consume it,
    // retaining the actual native-derived period list and revised heading.
    expect(screen.getByText(/Vimshottari 原生大运/)).toBeDefined();
    expect(screen.getAllByText('罗睺').length).toBeGreaterThan(0);

    // Switch to Vargas tab
    fireEvent.click(screen.getByText('分盘'));
    expect(screen.getByText('D1')).toBeDefined();
    expect(screen.getByText('D60')).toBeDefined();
    expect(screen.getByText(/D60 Ṣaṣṭyaṁśa 六十分盘吉凶/)).toBeDefined();
    expect(screen.getByText(/统计/)).toBeDefined();
  });

  it('7. renders the East Indian chart in the VedicStudio workbench', () => {
    render(
      <TechniqueQuickFunctionsProvider kind="india">
      <VedicStudio
        chart={{ kind: 'india', params: { date: '2003-11-28', time: '16:30:25', indiaChartStyle: 'east' } }}
        result={fixture}
      /></TechniqueQuickFunctionsProvider>
    );

    expect(screen.getByRole('region', { name: '印度星盘' }).querySelector('.horosa-india-east-board')).toBeInTheDocument();
  });

  it('8. 离线印度占星不再以近似星位冒充排盘（真值由原生 Rust india_*.rs 与 22 份 oracle 保证）', () => {
    // 历史上这里断言的是离线近似引擎的"基准位置"，与真实瑞士星历不符；
    // 现已 fail-closed：离线/浏览器环境拒绝计算印度占星，必须走原生通道。
    expect(() =>
      computeIndiaFull({
        date: '2003-11-28',
        time: '16:30:25',
        zone: '+08:00',
        lat: '20n39',
        lon: '121e15',
        indiaAyanamsa: 'lahiri',
      })
    ).toThrowError(/暂不支持|尚未移植|not yet ported/i);
  });
});
