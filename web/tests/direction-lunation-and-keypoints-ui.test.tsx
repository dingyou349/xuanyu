import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import oracle from './fixtures/lunation-v313-oracle.json';
import { TestDirectionBoard } from './support/directionRadixFixture';
import { chooseSelectValue } from './helpers/select';
import * as lunation from '../src/ai/original/astro/lunationPhase';
import { buildLunationPhases, buildLunationPhaseSnapshotText, birthJdUtOfChart, progressedElongAtAge, phaseAtAge } from '../src/ai/original/astro/lunationPhase';
import { AstroLunationPhasePanel } from '../src/direction/AstroLunationPhasePanel';
import { AstroKeypointsOriginalPanel } from '../src/direction/AstroClassicalDerivedOriginalPanels';
import { ChartDisplayOptions } from '../src/renderers/astroSettings/ChartDisplayOptions';
import { __resetTechniqueSnapshots, loadTechniqueSnapshot, resolveTechniqueSnapshotForChart } from '../src/ai/techniqueSnapshots';
import { sourceSignature } from '../src/ai/sourceIdentity';

const stubMobile = () => vi.stubGlobal('matchMedia', (query: string) => ({
  media: query, matches: query === '(max-width: 767px)',
  addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(),
}));
const refreshModule = (module: string) => {
  const detail = { module, snapshotText: '' };
  act(() => window.dispatchEvent(new CustomEvent('xuanyu:refresh-module-snapshot', { detail })));
  return detail;
};
const lunationChart = { params: { birth: '2000-01-01 12:00:00' }, result: { chart: { objects: [{ id: 'Sun', lon: 15 }, { id: 'Moon', lon: 90 }] } } };
const keypointsChart = {
  params: { birth: '2000-01-01 12:00:00' },
  result: { chart: { objects: [['Sun', 15], ['Moon', 100], ['Mercury', 160], ['Venus', 330], ['Mars', 285], ['Jupiter', 95], ['Saturn', 200]].map(([id, lon]) => ({ id, lon })), angles: [{ id: 'Asc', lon: 180 }], isDiurnal: true } },
};

beforeEach(() => { localStorage.clear(); __resetTechniqueSnapshots(); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); __resetTechniqueSnapshots(); });

describe('月相推运移动端抽屉', () => {
  beforeEach(stubMobile);

  it('手机先展示本命、当前月相和时间轴，通过底部查看八相说明', () => {
    render(<AstroLunationPhasePanel chart={lunationChart} />);
    expect(screen.getByTestId('lunation-natal')).toHaveTextContent('娥眉月');
    expect(screen.getByTestId('lunation-current')).toBeVisible();
    expect(screen.getByRole('table', { name: '推运相位时间轴' })).toBeVisible();
    expect(screen.queryByRole('table', { name: '八相循环' })).toBeNull();
    expect(screen.queryByRole('button', { name: '月相推运参数' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '月相推运八相说明' }));
    const dialog = screen.getByRole('dialog', { name: '月相推运八相说明' });
    expect(within(dialog).getAllByTestId('lunation-phase')).toHaveLength(8);
    expect(within(dialog).getByText(/出生后第 N 天真实/)).toBeVisible();
    fireEvent.click(within(dialog).getByRole('button', { name: '关闭' }));
    expect(screen.getByRole('table', { name: '推运相位时间轴' })).toBeVisible();
  });

  it('缺日月数据时显示错误而不提供空说明', () => {
    render(<AstroLunationPhasePanel chart={{}} />);
    expect(screen.getByRole('status')).toHaveTextContent('缺日月黄经数据');
    expect(screen.queryByRole('button', { name: '月相推运八相说明' })).toBeNull();
  });
});

describe('月相推运回访性能', () => {
  it('月相推运回访保留时间轴，AI 快照使用同一计算，换本命盘后重新计算', async () => {
    const compute = vi.spyOn(lunation, 'buildLunationPhases');
    const snapshot = vi.spyOn(lunation, 'buildLunationPhaseSnapshotText');
    const chart: any = {
      calculationId: 'moon-first', kind: 'astrology',
      params: { date: '1990/01/01', time: '12:00:00', zone: '+08:00', lat: '30n00', lon: '120e00' },
      result: { chart: { objects: [{ id: 'Sun', lon: 280 }, { id: 'Moon', lon: 320 }] } },
    };
    const view = render(<TestDirectionBoard chart={chart} initialTechnique="lunationphase" />);
    await screen.findByRole('table', { name: '推运相位时间轴' });
    await waitFor(() => expect(snapshot).toHaveBeenCalled());
    expect(compute).toHaveBeenCalledTimes(1);
    expect(snapshot.mock.results[0].value).toContain('| 0.40 岁');
    fireEvent.click(screen.getByRole('tab', { name: '十年大运' }));
    await screen.findByRole('heading', { name: '十年大运' });
    expect(refreshModule('lunationphase').snapshotText).toBe('');
    fireEvent.click(screen.getByRole('tab', { name: '月相推运' }));
    await screen.findByRole('table', { name: '推运相位时间轴' });
    expect(compute).toHaveBeenCalledTimes(1);
    expect(refreshModule('lunationphase').snapshotText).toContain('| 0.40 岁');
    view.rerender(<TestDirectionBoard chart={{ ...chart, calculationId: 'moon-second', result: { chart: { objects: [{ id: 'Sun', lon: 280 }, { id: 'Moon', lon: 10 }] } } }} initialTechnique="lunationphase" />);
    await waitFor(() => expect(compute).toHaveBeenCalledTimes(2));
  });
});

describe('月相推运 v3.12', () => {
  it('固定 90 年展示本命、当前月相、八相和高亮时间轴', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 0, 1, 12, 0, 0));
    render(<AstroLunationPhasePanel chart={lunationChart} />);
    expect(screen.queryByLabelText('月相推运上限年龄')).toBeNull();
    expect(screen.getByTestId('lunation-natal').textContent).toContain('娥眉月');
    expect(screen.getByTestId('lunation-current').textContent).toContain('26.0 岁');
    expect(screen.getAllByTestId('lunation-phase')).toHaveLength(8);
    expect(screen.getAllByTestId('lunation-phase').filter(e => e.className.includes('is-current'))).toHaveLength(1);
    const rows = screen.getAllByTestId('lunation-timeline');
    expect(rows[0].textContent).toContain('0.00 岁·本命');
    expect(rows[0].textContent).toContain('2000-01-01');
    expect(rows.filter(e => e.className.includes('is-current'))).toHaveLength(1);
    expect(rows.at(-1)!.textContent).not.toContain('90.0 岁');
  });

  it('无日期仍展示本命与时间轴，有历史日期按民用历显示', () => {
    const dateLess = { params: {}, chart: { objects: lunationChart.result.chart.objects } };
    const view = render(<AstroLunationPhasePanel chart={dateLess} />);
    expect(screen.getByTestId('lunation-natal').textContent).toContain('75.0°');
    expect(screen.queryByTestId('lunation-current')).toBeNull();
    expect(screen.getAllByTestId('lunation-timeline')[0].textContent).toContain('-');
    view.rerender(<AstroLunationPhasePanel chart={{ ...dateLess, params: { birth: '-0044-03-15 12:00:00' } }} />);
    expect(screen.getAllByTestId('lunation-timeline')[0].textContent).toContain('-0044-03-15');
  });

  it('真实日月或座内度数可用，无效黄经不推定为零', () => {
    const view = render(<AstroLunationPhasePanel chart={{ params: {}, chart: { objects: [{ id: 'Sun', lon: 'bad', sign: 'Aries', signlon: 15 }, { id: 'Moon', sign: 'Cancer', signlon: 0 }] } }} />);
    expect(screen.getByTestId('lunation-natal').textContent).toContain('75.0°');
    view.rerender(<AstroLunationPhasePanel chart={{ params: {}, chart: { objects: [{ id: 'Sun', lon: '' }, { id: 'Moon', lon: 90 }] } }} />);
    expect(screen.queryByTestId('lunation-phase')).toBeNull();
    expect(screen.getByRole('status').textContent).toBe('缺日月黄经数据，无法推算。请确认本命盘已排出。');
  });

  it('AI 和 UI 使用相同日期运期，换盘及刷新快照使用新资料', () => {
    const view = render(<AstroLunationPhasePanel chart={lunationChart} />);
    const next = { params: { date: '2010-01-01', time: '12:00:00' }, chart: { objects: [{ id: 'Sun', lon: 10 }, { id: 'Moon', lon: 100 }] } };
    view.rerender(<AstroLunationPhasePanel chart={next} />);
    expect(refreshModule('lunationphase').snapshotText).toContain('2010-01-01');
    expect(loadTechniqueSnapshot('lunationphase')?.content).toContain('上弦月');
    expect(screen.getAllByTestId('lunation-timeline')[0].textContent).toContain('2010-01-01');
    expect(buildLunationPhases({ params: { birth: '-0044-03-15 12:00:00' }, chart: { objects: next.chart.objects } }, {}).timeline[0].date).toBe('-0044-03-15');
  });
});

describe('月相推运 3.13 原版源码与独立星历对照', () => {
  it.each(oracle.cases)('$name：儒略日、全部边界、年龄与相位', expected => {
    const chart = oracle.charts.find(item => item.name === expected.name)!;
    const jd = birthJdUtOfChart(chart);
    if (expected.jd === null) expect(jd).toBeNull(); else expect(jd).toBeCloseTo(expected.jd, 8);
    const actual = buildLunationPhases(chart, { maxAge: 90 });
    expect(actual.exact).toBe(expected.result.exact);
    expect(actual.natalElong).toBeCloseTo(expected.result.natalElong!, 9);
    expect(actual.natalPhase).toEqual(expected.result.natalPhase);
    expect(actual.timeline).toHaveLength(expected.result.timeline.length);
    actual.timeline.forEach((row: any, i: number) => {
      const reference = expected.result.timeline[i];
      expect(row.age).toBeCloseTo(reference.age, 7);
      expect(row.date).toBe(reference.date);
      expect(row.elong).toBeCloseTo(reference.elong, 8);
      expect(row.phase).toEqual(reference.phase);
    });
    expected.ages.forEach(({ age, elong, phase }) => {
      expect(progressedElongAtAge(chart, age)).toBeCloseTo(elong, 7);
      expect(phaseAtAge(chart, age)).toEqual(phase);
    });
  });

  it('1990 样本每个边界与 Swiss Ephemeris 独立值相差小于 0.002 年', () => {
    const swiss = [3.22741, 6.40773, 9.64278, 13.25742, 17.26097, 21.37578, 25.3817, 29.11646, 32.49922, 35.70456, 39.06759, 42.8385, 46.92078, 50.97466, 54.80805, 58.37762, 61.72677, 65.03767, 68.57748, 72.50097, 76.60255, 80.51349, 84.13697, 87.57942];
    const actual = buildLunationPhases(oracle.charts[0], { maxAge: 90 });
    expect(actual.timeline.slice(1)).toHaveLength(swiss.length);
    actual.timeline.slice(1).forEach((row: any, i: number) => expect(Math.abs(row.age - swiss[i])).toBeLessThan(0.002));
  });

  it('界面与 AI 使用精算结果；出生时刻不可用时注明平均速率', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-10-30T12:00:00Z'));
    const ref = oracle.charts[0];
    render(<AstroLunationPhasePanel chart={{ params: ref.params, result: { chart: ref.chart } }} />);
    expect(screen.getByText(/星历逐日精算/)).toBeTruthy();
    expect(within(screen.getByTestId('lunation-current')).getByText(/推运日月差/)).toBeTruthy();
    expect(screen.getAllByTestId('lunation-timeline')[1].textContent).toContain('3.23 岁');
    const exact = buildLunationPhaseSnapshotText(ref, {});
    expect(exact).toContain('按星历逐日精算');
    expect(exact).toContain('3.23 岁');
    expect(buildLunationPhaseSnapshotText(oracle.charts[6], {})).toContain('出生时刻读不出,按平均速率');
  });
});

describe('数字相位移动端抽屉', () => {
  beforeEach(stubMobile);

  it('手机年龄段切换覆盖全部 120 年，释放点和星位挂钩使用同一结果', () => {
    render(<AstroKeypointsOriginalPanel chart={keypointsChart} />);
    let rows = screen.getAllByTestId('keypoints-row');
    expect(rows).toHaveLength(30);
    expect(rows[0]).toHaveAttribute('data-age', '1');
    expect(rows[29]).toHaveAttribute('data-age', '30');
    fireEvent.click(screen.getByRole('radio', { name: '91–120岁' }));
    rows = screen.getAllByTestId('keypoints-row');
    expect(rows[0]).toHaveAttribute('data-age', '91');
    expect(rows[29]).toHaveAttribute('data-age', '120');
    expect(screen.queryByRole('combobox', { name: '数字相位释放点' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '数字相位参数' }));
    let settings = screen.getByRole('dialog', { name: '数字相位参数' });
    chooseSelectValue('数字相位释放点', 'body');
    fireEvent.click(within(settings).getByRole('button', { name: '关闭' }));
    expect(screen.getAllByTestId('keypoints-row')[0]).toHaveAttribute('data-age', '91');
    fireEvent.click(screen.getByRole('button', { name: '数字相位星位' }));
    const details = screen.getByRole('dialog', { name: '数字相位星位' });
    expect(within(details).getAllByTestId('keypoints-position')[0]).toHaveTextContent('第7座·小年18');
    fireEvent.click(within(details).getByRole('button', { name: '关闭' }));
    fireEvent.click(screen.getByRole('button', { name: '数字相位参数' }));
    settings = screen.getByRole('dialog', { name: '数字相位参数' });
    expect(within(settings).getByRole('combobox', { name: '数字相位释放点' })).toHaveAttribute('data-value', 'body');
  });
});

describe('数字相位 v3.12', () => {
  it('显示七星位置数及完整 120 年位置／小年激活和因数', () => {
    render(<AstroKeypointsOriginalPanel chart={keypointsChart} />);
    const header = screen.getByRole('heading', { name: '数字相位推运 120 年关键点 · 小年因数激活' }).closest('header');
    expect(header?.contains(screen.getByLabelText('数字相位释放点'))).toBe(true);
    const positions = screen.getAllByTestId('keypoints-position');
    expect(positions).toHaveLength(7);
    expect(positions[0].textContent).toContain('第10座·小年18');
    expect(positions[1].textContent).toContain('第1座·小年13');
    const rows = screen.getAllByTestId('keypoints-row');
    expect(rows).toHaveLength(120);
    expect(rows[0].textContent).toContain('质');
    expect(rows[9].textContent).toContain('2×5');
    expect(rows[119].textContent).toContain('120');
    expect(screen.queryByLabelText('数字相位扫描年限')).toBeNull();
  });

  it('数字相位快照绑定本命来源，换盘后不继续提供旧正文', () => {
    render(<AstroKeypointsOriginalPanel chart={keypointsChart} />);
    expect(loadTechniqueSnapshot('keypoints')?.meta?.sourceSignature).toBe(sourceSignature(keypointsChart));
    expect(resolveTechniqueSnapshotForChart('keypoints', keypointsChart)).not.toBeNull();
    expect(resolveTechniqueSnapshotForChart('keypoints', { ...keypointsChart, params: { ...keypointsChart.params, lon: '121e16' } })).toBeNull();
  });

  it('身／命起点切换并保存，同时保留其他技法设置', () => {
    localStorage.setItem('horosa.direction.settings.v1', JSON.stringify({ v: 1, values: { yearBand: 'mean' } }));
    const view = render(<AstroKeypointsOriginalPanel chart={keypointsChart} />);
    chooseSelectValue('数字相位释放点', 'body');
    expect(screen.getAllByTestId('keypoints-position')[0].textContent).toContain('第7座·小年18');
    expect(JSON.parse(localStorage.getItem('horosa.direction.settings.v1')!).values).toMatchObject({ yearBand: 'mean', keypointsMode: 'body' });
    view.unmount(); render(<AstroKeypointsOriginalPanel chart={keypointsChart} />);
    expect(screen.getByRole('combobox', { name: '数字相位释放点' })).toHaveAttribute('data-value', 'body');
  });

  it('无出生日期或只有部分星位仍以真实数据计算；缺释放点不生成', () => {
    const sparse = { params: {}, chart: { objects: [{ id: 'Moon', lon: 100 }, { id: 'Sun', lon: 15 }] } };
    const view = render(<AstroKeypointsOriginalPanel chart={sparse} />);
    expect(screen.getAllByTestId('keypoints-position')).toHaveLength(2);
    expect(screen.getAllByTestId('keypoints-row')).toHaveLength(120);
    chooseSelectValue('数字相位释放点', 'body');
    expect(screen.queryByTestId('keypoints-row')).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('释放点');
    view.rerender(<AstroKeypointsOriginalPanel chart={{ params: {}, chart: { objects: sparse.chart.objects, houseMap: { House1: { lon: 180 } } } }} />);
    expect(screen.getAllByTestId('keypoints-position')).toHaveLength(2);
  });

  it('无效黄经不变成零度，仍可使用有效落座度数或上升宫头', () => {
    render(<AstroKeypointsOriginalPanel chart={{ params: {}, chart: { objects: [{ id: 'Moon', lon: 'bad', sign: 'Cancer', signlon: 10 }, { id: 'Sun', lon: '' }, { id: 'Asc', lon: 'bad' }], houseMap: { House1: { lon: 180 } } } }} />);
    expect(screen.getAllByTestId('keypoints-position')).toHaveLength(1);
    expect(screen.getAllByTestId('keypoints-position')[0].textContent).toContain('第1座·小年13');
    chooseSelectValue('数字相位释放点', 'body');
    expect(screen.getAllByTestId('keypoints-position')[0].textContent).toContain('第10座·小年13');
  });

  it('当前年龄只高亮真实出生资料，换盘和刷新快照使用当前起点', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 0, 1, 11, 0, 0));
    const view = render(<AstroKeypointsOriginalPanel chart={keypointsChart} />);
    const row = (age: string) => screen.getAllByTestId('keypoints-row').find(e => e.dataset.age === age)!;
    expect(row('25').className).toContain('is-current');
    expect(row('26').className).not.toContain('is-current');
    chooseSelectValue('数字相位释放点', 'body');
    expect(refreshModule('keypoints').snapshotText).toContain('释放点=命（上升起）');
    expect(loadTechniqueSnapshot('keypoints')?.content).toContain('| 120 |');
    view.rerender(<AstroKeypointsOriginalPanel chart={{ ...keypointsChart, params: {} }} />);
    expect(screen.getAllByTestId('keypoints-row').some(e => e.className.includes('is-current'))).toBe(false);
  });

  it('星位挂钩使用共享释义设置', () => {
    render(<><ChartDisplayOptions /><AstroKeypointsOriginalPanel chart={keypointsChart} /></>);
    fireEvent.click(screen.getByRole('checkbox', { name: '是否显示星 / 宫 / 座 / 相释义' }));
    fireEvent.focus(within(screen.getAllByTestId('keypoints-position')[0]).getByRole('button', { name: '太阳释义' }));
    expect(screen.getByRole('tooltip').textContent).toContain('只有我，没有对立');
  });
});
