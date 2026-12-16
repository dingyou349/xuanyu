import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { balbillusV313, year129V313 } from './fixtures/v313-fixtures';
import snapshotOracle from './fixtures/ai-yearsystem129-v313-oracle.json';
import { chooseOpenValue, chooseSelectValue, openSelect } from './helpers/select';
import { AstroBalbillusOriginalPanel } from '../src/direction/AstroClassicalTimeLordsOriginalPanels';
import { AstroDecennialsOriginalPanel } from '../src/direction/AstroDecennialsOriginalPanel';
import { AstroTriplicityOriginalPanel } from '../src/direction/AstroTriplicityOriginalPanel';
import { AstroYearSystem129OriginalPanel } from '../src/direction/AstroYearSystem129OriginalPanel';
import { AstroLunationPhasePanel } from '../src/direction/AstroLunationPhasePanel';
import { ChartDisplayOptions } from '../src/renderers/astroSettings/ChartDisplayOptions';
import { buildMinorSnapshotText } from '../src/ai/original/astro/minorSnapshotPersist';
import { buildDecennialTimeline } from '../src/direction/decennialsOriginalSource';
import { FixedOffsetDecennialMoment } from '../src/direction/decennialMomentCompat';
import { buildCurrentMomentLines } from '../src/ai/original/astro/astroAiSnapshot';
import { buildTriplicityPeriods } from '../src/ai/original/astro/triplicityRulers';
import { computeYearSystem129, yearSystem129OptionsLine, buildYearSystem129SnapshotText } from '../src/ai/original/astro/yearSystem129';
import { sourceSignature } from '../src/ai/sourceIdentity';
import { extractChartTechniqueContext } from '../src/aiTechniqueContext';
import { __resetTechniqueSnapshots, loadTechniqueSnapshot, resolveTechniqueSnapshotForChart, saveTechniqueSnapshot, setDirectionSnapshotSource } from '../src/ai/techniqueSnapshots';

const sevenObjects = (extra: Record<string, any> = {}) =>
  [['Sun', 15, 1], ['Moon', 100, 2], ['Mercury', 25, 3], ['Venus', 220, 4], ['Mars', 65, 5], ['Jupiter', 180, 7], ['Saturn', 280, 12]]
    .map(([id, lon, house]) => ({ id, lon, house, ...(extra[id as string] || {}) }));
const baseChart = { params: { birth: '2000-01-01 12:00:00', zone: '+08:00' }, result: { chart: { isDiurnal: true, objects: sevenObjects({ Saturn: { lon: 290 } }) } } };
const settingsKey = 'horosa.direction.settings.v1';
const readSettings = () => JSON.parse(localStorage.getItem(settingsKey)!).values;
const balbillusTree = () => screen.getByRole('tree', { name: 'Balbillus 运期' });
const decennialsTree = () => screen.getByRole('tree', { name: '十年大运运期' });
const triplicityCards = () => screen.getAllByTestId('triplicity-period');
const refreshModule = (module: string) => {
  const detail: { module: string; snapshotText?: string } = { module };
  act(() => window.dispatchEvent(new CustomEvent('xuanyu:refresh-module-snapshot', { detail })));
  return detail;
};
const stubMobile = () => vi.stubGlobal('matchMedia', (query: string) => ({
  media: query, matches: query === '(max-width: 767px)',
  addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(),
}));
const expectSharedGlossary = (renderTree: () => HTMLElement) => {
  const tree = renderTree();
  expect(within(tree).queryByRole('button', { name: '太阳释义' })).toBeNull();
  fireEvent.click(screen.getByRole('checkbox', { name: '是否显示星 / 宫 / 座 / 相释义' }));
  fireEvent.focus(within(tree).getAllByRole('button', { name: '太阳释义' })[0]);
  expect(screen.getByRole('tooltip').textContent).toContain('只有我，没有对立');
};

beforeEach(() => { localStorage.clear(); __resetTechniqueSnapshots(); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); __resetTechniqueSnapshots(); });

describe('Balbillus 快照刷新', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-10-29T08:15:00Z')); });

  it('刷新事件返回参考端原始快照，持久化内容仍按参考端去除首尾空白', () => {
    const chart = balbillusV313.charts[0];
    render(<AstroBalbillusOriginalPanel chart={chart} />);
    const expected = buildMinorSnapshotText('balbillus', { params: chart.params, result: { chart: chart.chart } });
    expect(expected.endsWith('\n')).toBe(true);
    expect(refreshModule('balbillus').snapshotText).toBe(expected);
    expect(loadTechniqueSnapshot('balbillus')?.content).toBe(expected.trim());
  });

  it('旧来源不向刷新请求返回已被门禁拒绝的快照', () => {
    const old = { ...balbillusV313.charts[0], calculationId: 'old' };
    setDirectionSnapshotSource({ ...balbillusV313.charts[0], calculationId: 'current' });
    render(<AstroBalbillusOriginalPanel chart={old} />);
    expect(refreshModule('balbillus').snapshotText || '').toBe('');
    expect(loadTechniqueSnapshot('balbillus')).toBeNull();
  });
});

describe('Balbillus 原版选项与五级树', () => {
  const chart = { params: { birth: '2000-01-01 12:00:00' }, result: { chart: { objects: sevenObjects() } } };

  it('默认只显示一级运期，按节点逐层展开且可同时查看不同分支', () => {
    render(<AstroBalbillusOriginalPanel chart={chart} />);
    const tree = balbillusTree();
    expect(tree.querySelectorAll('[data-balbillus-level="1"]').length).toBeGreaterThan(7);
    expect(tree.querySelectorAll('[data-balbillus-level="2"]')).toHaveLength(0);
    const first = tree.querySelector('[data-balbillus-level="1"]') as HTMLElement;
    expect(first.textContent).toContain('2000-01-01'); expect(first.textContent).toContain('17.85 年');
    fireEvent.click(within(first).getByRole('button', { name: '展开 第1层 第1段 太阳' }));
    const second = first.querySelector('[data-balbillus-level="2"]') as HTMLElement;
    expect(second).toBeTruthy(); expect(second.textContent).toContain('1.49 年');
    for (let level = 2; level < 5; level++) {
      const item = first.querySelector(`[data-balbillus-level="${level}"]`) as HTMLElement;
      fireEvent.click(within(item).getAllByRole('button', { name: new RegExp(`展开 第${level}层`) })[0]);
    }
    const leaf = first.querySelector('[data-balbillus-level="5"]') as HTMLElement;
    expect(leaf).toBeTruthy(); expect(within(leaf).queryByRole('button', { name: /展开 第5层/ })).toBeNull();
    const other = tree.querySelectorAll('[data-balbillus-level="1"]')[1] as HTMLElement;
    fireEvent.click(within(other).getByRole('button', { name: /展开 第1层 第2段/ }));
    expect(first.querySelector('[data-balbillus-level="5"]')).toBeTruthy(); expect(other.querySelector('[data-balbillus-level="2"]')).toBeTruthy();
  });

  it('七个起始星、六种年制和两种距离口径参与计算并保存', () => {
    render(<AstroBalbillusOriginalPanel chart={chart} />);
    for (const [name, values, chosen] of [
      ['巴尔比卢斯起运星', ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'], 'Sun'],
      ['巴尔比卢斯年制', ['solar', 'sidereal', 'hellenistic', 'abumashar', 'mashaallah', 'bija'], 'solar'],
      ['巴尔比卢斯擢升距算法', ['nearest', 'forward'], 'nearest'],
    ] as const) {
      openSelect(name); expect(screen.getAllByRole('option').map(o => o.getAttribute('data-value'))).toEqual(values); chooseOpenValue(chosen);
    }
    expect(screen.queryByLabelText('巴尔比卢斯递归层数')).toBeNull(); expect(screen.queryByLabelText('巴尔比卢斯最大年限')).toBeNull();
    chooseSelectValue('巴尔比卢斯擢升距算法', 'forward');
    const tree = balbillusTree();
    expect((tree.querySelector('[data-balbillus-level="1"]') as HTMLElement).textContent).toContain('0.15 年');
    chooseSelectValue('巴尔比卢斯年制', 'hellenistic'); chooseSelectValue('巴尔比卢斯起运星', 'Moon');
    expect((tree.querySelector('[data-balbillus-level="1"]') as HTMLElement).textContent).toContain('月');
    expect(readSettings()).toMatchObject({ balbillusStartPlanet: 'Moon', balbillusYearType: 'hellenistic', balbillusMode: 'forward' });
    const snapshot = loadTechniqueSnapshot('balbillus')?.content || '';
    expect(snapshot).toContain('埃及 / 希腊化年（360 日）'); expect(snapshot).toContain('顺黄道距（forward）');
  });

  it('重新打开使用保存设置并保留其他技法选项', () => {
    localStorage.setItem(settingsKey, JSON.stringify({ v: 1, values: { yearBand: 'greatest', balbillusStartPlanet: 'Mars', balbillusYearType: 'hellenistic', balbillusMode: 'forward' } }));
    const view = render(<AstroBalbillusOriginalPanel chart={chart} />);
    expect(screen.getByRole('combobox', { name: '巴尔比卢斯起运星' })).toHaveAttribute('data-value', 'Mars');
    expect(screen.getByRole('combobox', { name: '巴尔比卢斯年制' })).toHaveAttribute('data-value', 'hellenistic');
    expect(screen.getByRole('combobox', { name: '巴尔比卢斯擢升距算法' })).toHaveAttribute('data-value', 'forward');
    chooseSelectValue('巴尔比卢斯起运星', 'Venus');
    expect(readSettings().yearBand).toBe('greatest');
    view.unmount(); render(<AstroBalbillusOriginalPanel chart={chart} />);
    expect(screen.getByRole('combobox', { name: '巴尔比卢斯起运星' })).toHaveAttribute('data-value', 'Venus');
  });

  it('部分真实星体也能计算，缺日期不虚构日期，完全无盘不造树', () => {
    const view = render(<AstroBalbillusOriginalPanel chart={{ params: {}, result: { chart: { objects: [{ id: 'Sun', lon: 15 }, { id: 'Moon', lon: 100 }] } } }} />);
    const tree = balbillusTree();
    expect(tree.querySelectorAll('[data-balbillus-level="1"]').length).toBeGreaterThan(1); expect(tree.textContent).toContain('-');
    view.rerender(<AstroBalbillusOriginalPanel chart={{}} />);
    expect(screen.queryByRole('tree')).toBeNull(); expect(screen.getByRole('status').textContent).toContain('本命');
  });

  it('黄经无效时使用真实落座度数，换盘后收起旧分支并刷新快照', () => {
    const view = render(<AstroBalbillusOriginalPanel chart={{ params: { date: '2000-01-01', time: '12:00:00' }, chart: { objects: [{ id: 'Sun', lon: '', sign: 'Aries', signlon: 15 }] } }} />);
    const first = screen.getByRole('tree').querySelector('[data-balbillus-level="1"]') as HTMLElement;
    expect(first.textContent).toContain('17.85 年');
    fireEvent.click(within(first).getByRole('button', { name: /展开 第1层/ }));
    expect(first.querySelector('[data-balbillus-level="2"]')).toBeTruthy();
    view.rerender(<AstroBalbillusOriginalPanel chart={{ params: { date: '2010-01-01', time: '12:00:00' }, chart: { objects: [{ id: 'Sun', lon: 19 }] } }} />);
    const tree = screen.getByRole('tree');
    expect(tree.querySelector('[data-balbillus-level="2"]')).toBeNull(); expect(tree.textContent).toContain('2010-01-01');
    const detail = refreshModule('balbillus');
    expect(detail.snapshotText).toContain('2010-01-01'); expect(detail.snapshotText).not.toContain('2000-01-01');
  });

  it('每级星体符号随共享释义开关显示说明', () => {
    render(<><ChartDisplayOptions /><AstroBalbillusOriginalPanel chart={chart} /></>);
    expectSharedGlossary(balbillusTree);
  });
});

describe('3.13.2 十年大运右栏', () => {
  it('将当前起运、算法和 AI 选择放在运期树之前，并能重算及展开树', () => {
    render(<AstroDecennialsOriginalPanel chart={baseChart} />);
    const workspace = screen.getByLabelText('瓦伦斯十年大运四级系统');
    expect(workspace).toHaveAttribute('data-workbench-columns', 'chart-side');
    const side = within(workspace).getByRole('region', { name: '十年大运参数区' });
    const results = within(workspace).getByRole('region', { name: '十年大运运期区' });
    expect(side.parentElement).toBe(results.parentElement);
    expect(side.parentElement?.parentElement).toBe(workspace);
    expect(workspace.children).toHaveLength(2);
    const title = within(side).getByRole('heading', { name: '十年大运' });
    const start = within(side).getByLabelText('十年大运起始主星') as HTMLSelectElement;
    const output = within(side).getByLabelText('十年大运 AI 输出范围');
    const tree = within(results).getByRole('tree', { name: '十年大运运期' });
    expect(title.compareDocumentPosition(start) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(start.compareDocumentPosition(output) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(output.compareDocumentPosition(tree) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(side).getByText(/当前实际起运：太阳/)).toBeTruthy();
    expect(within(side).getByText(/显示具体日期/)).toBeTruthy();
    chooseSelectValue('十年大运历法长度', 'calendar_365_25');
    expect(within(side).getByText(/显示：365.25天\/年/)).toBeTruthy();
    chooseSelectValue('十年大运起始主星', 'Moon');
    expect(within(side).getByText(/当前实际起运：月亮/)).toBeTruthy();
    expect(tree.querySelector('[data-decennial-level="1"]')?.getAttribute('data-decennial-planet')).toBe('Moon');
    const firstMonth = tree.querySelector('[data-decennial-level="2"]') as HTMLElement;
    fireEvent.click(within(firstMonth).getByRole('button', { name: /展开 第2层 第1段/ }));
    expect(firstMonth.querySelectorAll('[data-decennial-level="3"]')).toHaveLength(7);
  });

  it('缺少出生资料时仍能访问右栏设置，并给出缺失提示', () => {
    render(<AstroDecennialsOriginalPanel />);
    const workspace = screen.getByLabelText('瓦伦斯十年大运四级系统');
    expect(workspace).toHaveAttribute('data-workbench-columns', 'chart-side');
    const side = within(workspace).getByRole('region', { name: '十年大运参数区' });
    const results = within(workspace).getByRole('region', { name: '十年大运运期区' });
    expect(side.parentElement).toBe(results.parentElement);
    expect(side.parentElement?.parentElement).toBe(workspace);
    expect(within(side).getByLabelText('十年大运起始主星')).toBeTruthy();
    expect(within(results).getByText(/当前没有真实本命星盘及出生时间/)).toBeTruthy();
    expect(within(results).queryByRole('tree')).toBeNull();
  });
});

describe('十年大运原版树、设置及 AI 输出', () => {
  it('初始展开全部一级周期，各分支可独立展开至第四级', () => {
    render(<AstroDecennialsOriginalPanel chart={baseChart} />);
    const tree = decennialsTree(), roots = tree.querySelectorAll('[data-decennial-level="1"]');
    expect(roots.length).toBeGreaterThanOrEqual(7);
    expect(tree.querySelectorAll('[data-decennial-level="2"]')).toHaveLength(roots.length * 7);
    expect(tree.querySelectorAll('[data-decennial-level="3"]')).toHaveLength(0);
    const first = roots[0] as HTMLElement, month = first.querySelector('[data-decennial-level="2"]') as HTMLElement;
    fireEvent.click(within(month).getByRole('button', { name: /展开 第2层 第1段/ }));
    const day = month.querySelector('[data-decennial-level="3"]') as HTMLElement;
    fireEvent.click(within(day).getByRole('button', { name: /展开 第3层 第1段/ }));
    expect(day.querySelectorAll('[data-decennial-level="4"]')).toHaveLength(7);
    expect(day.textContent).toContain('2000-01-13 20:46');
    const other = roots[1].querySelector('[data-decennial-level="2"]') as HTMLElement;
    fireEvent.click(within(other).getByRole('button', { name: /展开 第2层 第1段/ }));
    expect(other.querySelector('[data-decennial-level="3"]')).toBeTruthy(); expect(first.querySelector('[data-decennial-level="4"]')).toBeTruthy();
    fireEvent.click(within(first).getByRole('button', { name: /收起 第1层 第1段/ }));
    expect(first.querySelector('[data-decennial-level="2"]')).toBeNull();
  });

  it('四个口径保存到共享设置，重新进入仍使用所选值并保留其他技法', () => {
    localStorage.setItem(settingsKey, JSON.stringify({ v: 1, values: { yearBand: 'greatest' } }));
    const view = render(<AstroDecennialsOriginalPanel chart={baseChart} />);
    openSelect('十年大运起始主星');
    expect(screen.getAllByRole('option').map(o => o.getAttribute('data-value'))).toEqual(['sect_light', 'Saturn', 'Jupiter', 'Mars', 'Sun', 'Venus', 'Mercury', 'Moon']);
    chooseOpenValue('Saturn'); chooseSelectValue('十年大运主星排列', 'chaldean');
    chooseSelectValue('十年大运日数算法', 'hephaistio'); chooseSelectValue('十年大运历法长度', 'calendar_365_25');
    expect(readSettings()).toMatchObject({ yearBand: 'greatest', decennialStartMode: 'Saturn', decennialOrderType: 'chaldean', decennialDayMethod: 'hephaistio', decennialCalendarType: 'calendar_365_25' });
    expect(screen.getByText('当前实际起运：土星')).toBeTruthy(); expect(screen.queryByText(/^名义：/)).toBeNull();
    view.unmount(); render(<AstroDecennialsOriginalPanel chart={baseChart} />);
    expect(screen.getByLabelText('十年大运起始主星')).toHaveAttribute('data-value', 'Saturn');
    expect(screen.getByLabelText('十年大运主星排列')).toHaveAttribute('data-value', 'chaldean');
    expect(screen.getByLabelText('十年大运日数算法')).toHaveAttribute('data-value', 'hephaistio');
    expect(screen.getByLabelText('十年大运历法长度')).toHaveAttribute('data-value', 'calendar_365_25');
  });

  it('四种 AI 输出范围和逐级选择实际改变快照，刷新返回当前选择', () => {
    render(<AstroDecennialsOriginalPanel chart={baseChart} />);
    openSelect('十年大运 AI 输出范围');
    expect(screen.getAllByRole('option').map(o => o.getAttribute('data-value'))).toEqual(['l1_all', 'l2_in_l1', 'l3_in_l2', 'l4_in_l3']);
    chooseOpenValue('l2_in_l1'); chooseSelectValue('十年大运 AI L1 选择', '1');
    expect(loadTechniqueSnapshot('decennials')?.content).toContain('L1-2：'); expect(loadTechniqueSnapshot('decennials')?.content).toContain('L2-7：');
    chooseSelectValue('十年大运 AI 输出范围', 'l3_in_l2'); chooseSelectValue('十年大运 AI L2 选择', '2');
    expect(loadTechniqueSnapshot('decennials')?.content).toContain('L2-3：'); expect(loadTechniqueSnapshot('decennials')?.content).toContain('L3-7：');
    chooseSelectValue('十年大运 AI 输出范围', 'l4_in_l3'); chooseSelectValue('十年大运 AI L1 选择', '1');
    chooseSelectValue('十年大运 AI L2 选择', '1'); chooseSelectValue('十年大运 AI L3 选择', '3');
    const detail = refreshModule('decennials');
    for (const s of ['L1-2：', 'L2-2：', 'L3-4：', 'L4-7：']) expect(detail.snapshotText).toContain(s);
    expect(loadTechniqueSnapshot('decennials')?.meta).toMatchObject({ mode: 'l4_in_l3', l1: 1, l2: 1, l3: 3 });
    chooseSelectValue('十年大运起始主星', 'Venus');
    for (const label of ['十年大运 AI L1 选择', '十年大运 AI L2 选择', '十年大运 AI L3 选择']) expect(screen.getByLabelText(label)).toHaveAttribute('data-value', '0');
  });

  it('换盘重建并刷新快照；部分星位提示回退，缺少昼夜时不推定得时光体', () => {
    const view = render(<AstroDecennialsOriginalPanel chart={baseChart} />);
    fireEvent.click(within(decennialsTree()).getAllByRole('button', { name: /展开 第2层 第1段/ })[0]);
    const next = { params: { birth: '2010-01-01 12:00:00', zone: '+08:00' }, chart: { isDiurnal: false, objects: baseChart.result.chart.objects.slice(0, 2) } };
    view.rerender(<AstroDecennialsOriginalPanel chart={next} />);
    expect(decennialsTree().querySelector('[data-decennial-level="3"]')).toBeNull();
    expect(screen.getByText('当前实际起运：月亮')).toBeTruthy(); expect(screen.getByText(/本命七行星黄经不完整/)).toBeTruthy();
    const detail = refreshModule('decennials');
    expect(detail.snapshotText).toContain('2010-01-01'); expect(detail.snapshotText).not.toContain('2000-01-01');
    view.rerender(<AstroDecennialsOriginalPanel chart={{ params: next.params, chart: { objects: baseChart.result.chart.objects } }} />);
    expect(screen.queryByRole('tree', { name: '十年大运运期' })).toBeNull(); expect(screen.getByText(/缺少真实昼夜盘判定/)).toBeTruthy();
    chooseSelectValue('十年大运起始主星', 'Sun');
    expect(decennialsTree()).toBeTruthy();
  });

  it('树中星体跟随共享释义选项', () => {
    render(<><ChartDisplayOptions /><AstroDecennialsOriginalPanel chart={baseChart} /></>);
    expectSharedGlossary(decennialsTree);
  });

  it('参考民用历处理儒略闰日、改历断日、公元前和时区输入', () => {
    vi.useFakeTimers();
    const run = (birth: string, zone: string | number, nowYear: number) => {
      const now = new Date(0); now.setUTCFullYear(nowYear, 8, 15); now.setUTCHours(12, 0, 0, 0); vi.setSystemTime(now);
      return buildDecennialTimeline({ params: { birth, zone }, chart: { isDiurnal: true, objects: baseChart.result.chart.objects } }).list;
    };
    expect(run('1500-02-29 23:45:00', '-05:30', 1510)[0]).toMatchObject({ startText: '1500-02-29', endText: '1510-10-04' });
    expect(run('1582-10-04 12:00:00', '+08:00', 1590)[0]).toMatchObject({ startText: '1582-10-04', endText: '1593-05-19' });
    expect(run('-0001-12-30 03:00:00', '+09:30', 8)[0]).toMatchObject({ startText: '-0001-12-30', endText: '0011-08-05' });
    expect(run('0044-03-15 12:00:00', 5.5, 54)[0].startText).toBe('0044-03-15');
    expect(run('2000/2-29 24:00:00', '-4', 2010)[0].startText).toBe('2000-03-01');
    expect(run('1582-10-10 12:00:00', '+08:00', 1590)).toHaveLength(0);
  });

  it('AI 当前年龄按命盘出生时区而非设备时区计算', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-18T04:00:00Z'));
    expect(buildCurrentMomentLines({ params: { birth: '2010-05-05 06:30:00', zone: '+00:00' } }, [])).toContain('盘主当前年龄：16.45 岁');
  });

  it('未知时区按设备本地钟面推进，跨夏令时仍显示当地时间', () => {
    const offset = vi.spyOn(Date.prototype, 'getTimezoneOffset').mockImplementation(function (this: Date) {
      return this.getUTCMonth() >= 2 && this.getUTCMonth() <= 9 ? 240 : 300;
    });
    try {
      const m = new FixedOffsetDecennialMoment(Date.parse('2020-01-15T12:00:00Z'), -300, true);
      expect(m.format('YYYY-MM-DD HH:mm')).toBe('2020-01-15 07:00');
      expect(m.clone().add(182 * 1440, 'minutes').format('YYYY-MM-DD HH:mm')).toBe('2020-07-15 08:00');
    } finally { offset.mockRestore(); }
  });
});

describe('三分主星移动端抽屉', () => {
  const chart = {
    params: { birth: '1990-01-01 12:00:00' },
    result: { chart: { objects: sevenObjects({ Mercury: { lon: 160 }, Venus: { lon: 330 }, Mars: { lon: 285 }, Jupiter: { lon: 95 }, Saturn: { lon: 200 } }), isDiurnal: true } },
  };
  beforeEach(stubMobile);

  it('手机优先展示阶段，参数修改更新结果，逐宫说明与选择保持', () => {
    render(<AstroTriplicityOriginalPanel chart={chart} />);
    expect(triplicityCards()).toHaveLength(3); expect(triplicityCards()[0]).toHaveTextContent('0–25 岁');
    expect(screen.queryByRole('spinbutton', { name: '三分主星年限' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '三分主星参数' }));
    let settings = screen.getByRole('dialog', { name: '三分主星参数' });
    fireEvent.change(within(settings).getByRole('spinbutton', { name: '三分主星年限' }), { target: { value: '90' } });
    fireEvent.click(within(settings).getByRole('button', { name: '关闭' }));
    expect(triplicityCards()[0]).toHaveTextContent('0–30 岁');
    fireEvent.click(screen.getByRole('button', { name: '三分主星逐宫说明' }));
    const details = screen.getByRole('dialog', { name: '三分主星逐宫说明' });
    expect(within(details).getAllByTestId('triplicity-house-signification')).toHaveLength(12);
    fireEvent.click(within(details).getByRole('button', { name: '关闭' }));
    fireEvent.click(screen.getByRole('button', { name: '三分主星参数' }));
    settings = screen.getByRole('dialog', { name: '三分主星参数' });
    expect(within(settings).getByRole('spinbutton', { name: '三分主星年限' })).toHaveValue(90);
    fireEvent.click(within(settings).getByRole('radio', { name: '托勒密二主（昼/夜）' }));
    fireEvent.click(within(settings).getByRole('button', { name: '关闭' }));
    expect(triplicityCards()).toHaveLength(2); expect(triplicityCards()[0]).toHaveTextContent('0–45 岁');
  });

  it('缺少昼夜判定时首屏显示真实缺失信息', () => {
    render(<AstroTriplicityOriginalPanel chart={{}} />);
    expect(screen.getByRole('status')).toHaveTextContent('缺少真实昼夜盘判定');
    expect(screen.queryByRole('button', { name: '三分主星逐宫说明' })).toBeNull();
  });
});

describe('三分主星 v3.12 选项与人生阶段', () => {
  const objects = sevenObjects({ Mercury: { lon: 160 }, Venus: { lon: 330 }, Mars: { lon: 285 }, Jupiter: { lon: 95 }, Saturn: { lon: 200, movedir: 'Retrograde' } });
  const chart = { params: { birth: '1990-01-01 12:00:00' }, result: { chart: { objects, isDiurnal: true } } };

  it('展示参考的三张阶段卡、品质与十二宫象征', () => {
    render(<AstroTriplicityOriginalPanel chart={chart} />);
    const header = screen.getByRole('heading', { name: '三分主星推运 区间光体三分主星 · 人生阶段' }).closest('header');
    expect(header?.contains(screen.getByLabelText('三分主星人生划分'))).toBe(true);
    expect(header?.contains(screen.getByRole('radio', { name: '多罗特三主（昼/夜/共同）' }))).toBe(true);
    const cards = triplicityCards();
    expect(cards).toHaveLength(3);
    for (const s of ['主三分主星', '0–25 岁', '1990-01-01 ~ 2015-01-01', '第1宫 · 角宫·旺', '入旺']) expect(cards[0].textContent).toContain(s);
    expect(cards[2].textContent).toContain('逆行');
    expect(screen.getAllByTestId('triplicity-house-signification')).toHaveLength(12);
    expect(screen.getByText(/欲求\/喜好·前1\/3生/)).toBeTruthy();
  });

  it('三分主星快照绑定本命来源，换盘后不继续提供旧正文', () => {
    render(<AstroTriplicityOriginalPanel chart={chart} />);
    expect(loadTechniqueSnapshot('triplicityrulers')?.meta?.sourceSignature).toBe(sourceSignature(chart));
    expect(resolveTechniqueSnapshotForChart('triplicityrulers', chart)).not.toBeNull();
    expect(resolveTechniqueSnapshotForChart('triplicityrulers', { ...chart, params: { ...chart.params, lon: '121e16' } })).toBeNull();
  });

  it('日夜、水象及全部体系和划分法按参考输出', () => {
    render(<AstroTriplicityOriginalPanel chart={{ ...chart, result: { chart: { objects, isDiurnal: false } } }} />);
    fireEvent.click(screen.getByRole('radio', { name: '托勒密二主（昼/夜）' }));
    expect(triplicityCards()).toHaveLength(1); expect(triplicityCards()[0].textContent).toContain('三分主星（贯穿）');
    fireEvent.click(screen.getByRole('radio', { name: '托勒密·水象变体' }));
    expect(triplicityCards()).toHaveLength(2); expect(triplicityCards()[1].textContent).toContain('月');
    fireEvent.click(screen.getByRole('radio', { name: '多罗特三主（昼/夜/共同）' }));
    chooseSelectValue('三分主星人生划分', 'halves');
    const cards = triplicityCards();
    expect(cards).toHaveLength(3); expect(cards[0].textContent).toContain('0–38 岁');
    expect(cards[2].textContent).toContain('协作主星（贯穿）'); expect(cards[2].textContent).toContain('0–75 岁');
  });

  it('读取本命体系，保存划分和小数寿命但不保存体系', () => {
    localStorage.setItem(settingsKey, JSON.stringify({ v: 1, values: { yearBand: 'greatest', triplicityDivision: 'halves', triplicityLifespan: 75.5 } }));
    const source = { ...chart, params: { ...chart.params, triplicity: 'Ptolemaic' } };
    const view = render(<AstroTriplicityOriginalPanel chart={source} />);
    expect(screen.getByRole('radio', { name: '托勒密二主（昼/夜）' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('combobox', { name: '三分主星人生划分' })).toHaveAttribute('data-value', 'halves');
    const life = screen.getByLabelText('三分主星年限') as HTMLInputElement;
    expect(life.value).toBe('75.5'); expect(life.min).toBe('30'); expect(life.max).toBe('120');
    fireEvent.change(life, { target: { value: '80.5' } });
    fireEvent.click(screen.getByRole('radio', { name: '多罗特三主（昼/夜/共同）' }));
    expect(readSettings()).toMatchObject({ yearBand: 'greatest', triplicityDivision: 'halves', triplicityLifespan: 80.5 });
    view.unmount(); render(<AstroTriplicityOriginalPanel chart={source} />);
    expect(screen.getByRole('radio', { name: '托勒密二主（昼/夜）' }).getAttribute('aria-checked')).toBe('true');
    expect((screen.getByLabelText('三分主星年限') as HTMLInputElement).value).toBe('80.5');
  });

  it('流派镜像补缺，本命体系变更时同步而用户临时选择可保留', () => {
    const view = render(<AstroTriplicityOriginalPanel chart={chart} tripSystem="Ptolemaic" />);
    const pressed = (name: string) => screen.getByRole('radio', { name }).getAttribute('aria-checked');
    expect(pressed('托勒密二主（昼/夜）')).toBe('true');
    fireEvent.click(screen.getByRole('radio', { name: '托勒密·水象变体' }));
    view.rerender(<AstroTriplicityOriginalPanel chart={{ ...chart }} tripSystem="Ptolemaic" />);
    expect(pressed('托勒密·水象变体')).toBe('true');
    view.rerender(<AstroTriplicityOriginalPanel chart={{ ...chart, params: { ...chart.params, triplicity: 'Dorothean' } }} tripSystem="Ptolemaic" />);
    expect(pressed('多罗特三主（昼/夜/共同）')).toBe('true');
    view.rerender(<AstroTriplicityOriginalPanel chart={{ ...chart, params: { ...chart.params, triplicity: 'PtolemaicWaterVariant' } }} tripSystem="Ptolemaic" />);
    expect(pressed('托勒密·水象变体')).toBe('true');
  });

  it('寿命无效输入不写入设置，失焦后约束到可用范围', () => {
    render(<AstroTriplicityOriginalPanel chart={chart} />);
    const input = screen.getByLabelText('三分主星年限') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '125' } });
    expect(JSON.parse(localStorage.getItem(settingsKey) || '{"values":{}}').values.triplicityLifespan).toBeUndefined();
    fireEvent.blur(input);
    expect(input.value).toBe('120'); expect(readSettings().triplicityLifespan).toBe(120);
  });

  it('出生日期缺失仍显示阶段，不推定昼夜；换盘与快照刷新使用新资料', () => {
    const view = render(<AstroTriplicityOriginalPanel chart={{ params: {}, chart: { objects, isDiurnal: true } }} />);
    expect(triplicityCards()).toHaveLength(3); expect(triplicityCards()[0].textContent).not.toContain('1990');
    view.rerender(<AstroTriplicityOriginalPanel chart={{ params: {}, chart: { objects } }} />);
    expect(screen.queryByTestId('triplicity-period')).toBeNull(); expect(screen.getByRole('status').textContent).toContain('昼夜');
    view.rerender(<AstroTriplicityOriginalPanel chart={{ params: { date: '2010-01-01', time: '12:00:00', triplicity: 'PtolemaicWaterVariant' }, chart: { objects, isDiurnal: false } }} />);
    expect(screen.getByRole('radio', { name: '托勒密·水象变体' }).getAttribute('aria-checked')).toBe('true');
    expect(refreshModule('triplicityrulers').snapshotText).toContain('2010-01-01');
    expect(loadTechniqueSnapshot('triplicityrulers')?.content).toContain('十二宫三分主星象征');
  });

  it('共享释义开关作用于阶段星体', () => {
    render(<><ChartDisplayOptions /><AstroTriplicityOriginalPanel chart={chart} /></>);
    fireEvent.click(screen.getByRole('checkbox', { name: '是否显示星 / 宫 / 座 / 相释义' }));
    fireEvent.focus(within(triplicityCards()[0]).getByRole('button', { name: '太阳释义' }));
    expect(screen.getByRole('tooltip').textContent).toContain('只有我，没有对立');
  });

  it('AI 与界面使用的同一引擎保留民用历历史日期', () => {
    const result = buildTriplicityPeriods({ params: { birth: '-0044-03-15 12:00:00' }, chart: { objects, isDiurnal: true } }, { system: 'Dorothean', division: 'thirds', lifespan: 75 }) as unknown as { periods: Array<{ fromDate: string }> } | null;
    expect(result?.periods[0].fromDate).toBe('-0044-03-15');
  });
});

describe('129 年系统快照刷新', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-10-29T08:15:00Z')); });

  it('刷新事件返回参考端原始快照，持久化内容仍按参考端去除首尾空白', () => {
    const chart = year129V313.charts[0];
    render(<AstroYearSystem129OriginalPanel chart={chart} />);
    const expected = buildYearSystem129SnapshotText(chart, {});
    expect(expected.endsWith('\n')).toBe(true);
    expect(refreshModule('yearsystem129').snapshotText).toBe(expected);
    expect(loadTechniqueSnapshot('yearsystem129')?.content).toBe(expected.trim());
  });
});

describe('129 年系统 3.13 原版源码对照', () => {
  it('比较年制、顺序、子限铺法、起始星及三组历法边界的完整表格', () => {
    for (const expected of year129V313.cases) {
      const chart = year129V313.charts.find(c => c.name === expected.chart)!;
      const actual = computeYearSystem129(chart, expected.opts);
      const id = JSON.stringify({ chart: expected.chart, ...expected.opts });
      expect(actual.order, id).toEqual(expected.order);
      expect(actual.rows, id).toEqual(expected.rows);
      expect(yearSystem129OptionsLine(chart, expected.opts), id).toBe(expected.optionsLine);
    }
  });

  it('完整 AI 快照与新版源程序和冻结时间一致', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(snapshotOracle.frozenNow));
    expect(buildYearSystem129SnapshotText(snapshotOracle.chart, snapshotOracle.opts)).toBe(snapshotOracle.expected);
  });

  it('四组控件改变结果与快照并在重新打开后保留', () => {
    const chart = year129V313.charts[0];
    const view = render(<AstroYearSystem129OriginalPanel chart={chart} />);
    for (const [name, values, chosen] of [
      ['129年系统起始星', ['sect', 'Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'], 'sect'],
      ['129年系统次序', ['zodiacal', 'chaldean'], 'chaldean'],
      ['129年系统年制', ['solar', 'sidereal', 'hellenistic', 'abumashar', 'mashaallah', 'bija'], 'hellenistic'],
      ['129年系统子限铺法', ['days', 'proportional', 'equal'], 'equal'],
    ] as const) {
      openSelect(name);
      expect(screen.getAllByRole('option').map(o => o.getAttribute('data-value'))).toEqual(values);
      chooseOpenValue(chosen);
    }
    const root = screen.getByRole('tree').querySelector('[data-year129-level="1"]') as HTMLElement;
    expect(root.textContent).toContain('19.00 年');
    fireEvent.click(within(root).getByRole('button', { name: /展开 第1段 太阳/ }));
    expect(root.querySelectorAll('[data-year129-level="2"]')).toHaveLength(7);
    expect(loadTechniqueSnapshot('yearsystem129')?.content).toContain('七等分');
    expect(JSON.parse(localStorage.getItem('horosa.direction.settings.v1')!).values).toMatchObject({
      ys129StartPlanet: 'sect', ys129Order: 'chaldean', ys129YearType: 'hellenistic', ys129SubRule: 'equal',
    });
    view.unmount(); render(<AstroYearSystem129OriginalPanel chart={chart} />);
    expect(screen.getByRole('combobox', { name: '129年系统起始星' })).toHaveAttribute('data-value', 'sect');
    expect(screen.getByRole('combobox', { name: '129年系统子限铺法' })).toHaveAttribute('data-value', 'equal');
  });
});

describe('3.13 时主运期的 AI 快照来源', () => {
  it.each([
    ['yearsystem129', AstroYearSystem129OriginalPanel],
    ['balbillus', AstroBalbillusOriginalPanel],
    ['lunationphase', AstroLunationPhasePanel],
  ] as const)('%s 仅把当前命盘的真实运期挂载到 AI', async (key, Panel) => {
    const chart = { ...year129V313.charts[0], kind: 'astrology' };
    const other = { ...chart, params: { ...chart.params, lon: 121 } };
    saveTechniqueSnapshot(key, '旧版无来源记录');
    expect(extractChartTechniqueContext(chart, [key]).fullText).not.toContain('旧版无来源记录');
    const view = render(<Panel chart={chart} />);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart(key, chart)?.meta?.sourceSignature).toBe(sourceSignature(chart)));
    const record = resolveTechniqueSnapshotForChart(key, chart)!;
    expect(extractChartTechniqueContext(chart, [key]).fullText).toContain(record.content);
    expect(resolveTechniqueSnapshotForChart(key, other)).toBeNull();
    expect(extractChartTechniqueContext(other, [key]).fullText).not.toContain(record.content);
    view.rerender(<Panel chart={{ ...other, chart: { objects: [] } }} />);
    await waitFor(() => expect(loadTechniqueSnapshot(key)?.invalidated).toBe(true));
    expect(resolveTechniqueSnapshotForChart(key, other)).toBeNull();
    view.rerender(<Panel chart={other} />);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart(key, other)?.meta?.sourceSignature).toBe(sourceSignature(other)));
    expect(resolveTechniqueSnapshotForChart(key, chart)).toBeNull();
  });
});
