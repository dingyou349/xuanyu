import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WesternTimeLordsPanel } from '../src/renderers/astro/WesternTimeLordsPanel';
import { TechniqueVisibility } from '../src/pages/technique/TechniqueVisibility';
import { ChartDisplayOptions } from '../src/renderers/astroSettings/ChartDisplayOptions';
import type { Chart } from '../src/types';
import { __resetTechniqueSnapshots, loadTechniqueSnapshot, resolveTechniqueSnapshot, setDirectionSnapshotSource } from '../src/ai/techniqueSnapshots';
import { sourceSignature } from '../src/ai/sourceIdentity';
import { __resetAiSnapshots, collectMountedAiSnapshots } from '../src/ai/snapshotRegistry';
import { year129V313 as oracle } from './fixtures/v313-fixtures';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('../src/platform/tauriBridge', () => ({ invokeUniversalBackendRpc: rpc }));

const rulers = ['Sun', 'Venus', 'Mercury', 'Moon', 'Saturn', 'Jupiter', 'Mars', 'North Node', 'South Node'];
const firdariaChart: any = {
  kind: 'astrology',
  name: '甲',
  params: { date: '1990-01-01', time: '12:00:00', zone: '+08:00', lon: 120, lat: 30 },
  result: { chart: { date: { jd: 2447892, utcoffset: '+08:00' }, isDiurnal: true, objects: [{ id: 'Sun', lon: 280 }] } },
};
const firdariaReply = (result: any[]) => ({ ResultCode: 0, completeWesternTimingAvailable: false, Result: result });

beforeEach(() => {
  localStorage.clear();
  __resetTechniqueSnapshots();
  __resetAiSnapshots();
  rpc.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  __resetTechniqueSnapshots();
  __resetAiSnapshots();
});

describe('星运法达 AI 快照边界', () => {
  const periods = (year: number) => rulers.map(id => ({ mainDirect: id, subDirect: [{ subDirect: id, date: `${year}-01-01` }] }));

  it('星运法达挂载快照只属于当前计算，旧来源失效不能清除新记录', async () => {
    const old = { ...firdariaChart, calculationId: 'old' }, current = { ...firdariaChart, calculationId: 'current' };
    setDirectionSnapshotSource(current);
    rpc.mockResolvedValueOnce(firdariaReply(periods(2000)));
    render(<WesternTimeLordsPanel chart={current} initialMethod="firdaria" autoCalculate />);
    await waitFor(() => expect(resolveTechniqueSnapshot('firdaria')?.meta?.sourceSignature).toBe(sourceSignature(current)));
    expect(collectMountedAiSnapshots(sourceSignature(current)).some(snapshot => snapshot.id === 'western.timelords')).toBe(true);
    rpc.mockReturnValueOnce(new Promise(() => {}));
    render(<WesternTimeLordsPanel chart={old} initialMethod="firdaria" autoCalculate />);
    expect(resolveTechniqueSnapshot('firdaria')?.meta?.sourceSignature).toBe(sourceSignature(current));
  });

  it('法达快照以实际排盘回包中的度分坐标和出生时间为准', async () => {
    rpc.mockResolvedValueOnce(firdariaReply(periods(1990)));
    const actual = { ...firdariaChart, result: { ...firdariaChart.result, params: { birth: '1990-01-01 12:00:00', zone: '+08:00', lon: '120e00', lat: '30n00' } } };
    render(<WesternTimeLordsPanel chart={actual} initialMethod="firdaria" autoCalculate />);
    await screen.findAllByText('1990-01-01');
    await waitFor(() => expect(resolveTechniqueSnapshot('firdaria')?.content).toContain('经纬度：120e00 30n00'));
    expect(resolveTechniqueSnapshot('firdaria')?.content).toContain('出生时间：1990-01-01 12:00:00');
  });

  it('同一时刻换地点也会隐藏旧法达并重算，旧快照不能冒充新命盘', async () => {
    let finish!: (value: any) => void;
    rpc.mockResolvedValueOnce(firdariaReply(periods(1990))).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const view = render(<WesternTimeLordsPanel chart={firdariaChart} initialMethod="firdaria" autoCalculate />);
    await screen.findAllByText('1990-01-01');
    await waitFor(() => expect(resolveTechniqueSnapshot('firdaria')?.meta?.sourceSignature).toBe(sourceSignature(firdariaChart)));
    const previous = loadTechniqueSnapshot('firdaria')?.content;
    const other = { ...firdariaChart, name: '乙', params: { ...firdariaChart.params, lon: 121 } };
    view.rerender(<WesternTimeLordsPanel chart={other} initialMethod="firdaria" autoCalculate />);
    await waitFor(() => expect(finish).toBeTypeOf('function'));
    expect(screen.queryAllByText('1990-01-01')).toHaveLength(0);
    expect(loadTechniqueSnapshot('firdaria')?.content).toBe(previous);
    expect(resolveTechniqueSnapshot('firdaria')).toBeNull();
    await act(async () => finish(firdariaReply(periods(2000))));
    await screen.findAllByText('2000-01-01');
    await waitFor(() => expect(resolveTechniqueSnapshot('firdaria')?.meta?.sourceSignature).toBe(sourceSignature(other)));
  });

  it('换盘失败时保留旧记录但不让 AI 使用', async () => {
    rpc.mockResolvedValueOnce(firdariaReply(periods(1990))).mockRejectedValueOnce(new Error('法达服务失败'));
    const view = render(<WesternTimeLordsPanel chart={firdariaChart} initialMethod="firdaria" autoCalculate />);
    await screen.findAllByText('1990-01-01');
    await waitFor(() => expect(resolveTechniqueSnapshot('firdaria')).not.toBeNull());
    const previous = loadTechniqueSnapshot('firdaria')?.content;
    const other = { ...firdariaChart, params: { ...firdariaChart.params, lon: 121 } };
    view.rerender(<WesternTimeLordsPanel chart={other} initialMethod="firdaria" autoCalculate />);
    expect(await screen.findByText(/法达服务失败/)).toBeTruthy();
    expect(screen.queryAllByText('1990-01-01')).toHaveLength(0);
    expect(loadTechniqueSnapshot('firdaria')?.content).toBe(previous);
    expect(resolveTechniqueSnapshot('firdaria')).toBeNull();
  });

  it('旧命盘请求迟到不会覆盖新命盘的法达结果和快照', async () => {
    let finishOld!: (value: any) => void;
    rpc.mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve; })).mockResolvedValueOnce(firdariaReply(periods(2000)));
    const view = render(<WesternTimeLordsPanel chart={firdariaChart} initialMethod="firdaria" autoCalculate />);
    await waitFor(() => expect(finishOld).toBeTypeOf('function'));
    const other = { ...firdariaChart, params: { ...firdariaChart.params, lon: 121 } };
    view.rerender(<WesternTimeLordsPanel chart={other} initialMethod="firdaria" autoCalculate />);
    await screen.findAllByText('2000-01-01');
    await act(async () => finishOld(firdariaReply(periods(1990))));
    expect(screen.queryAllByText('1990-01-01')).toHaveLength(0);
    expect(resolveTechniqueSnapshot('firdaria')?.meta?.sourceSignature).toBe(sourceSignature(other));
  });
});

describe('星运法达星限显示', () => {
  const periods = rulers.map((id, i) => ({
    mainDirect: id,
    subDirect: [{ subDirect: id, date: `200${i}-01-01` }, { subDirect: 'Moon', date: `200${i}-07-01` }],
  }));
  const chart = {
    kind: 'astrology',
    params: { zone: '+08:00' },
    result: {
      chart: {
        date: { jd: 2447892, utcoffset: '+08:00' },
        isDiurnal: true,
        objects: [{ id: 'Sun', house: 'House1', ruleHouses: ['House5'] }, { id: 'Moon', house: 'House4', ruleHouses: ['House3', 'House10'] }],
      },
    },
  } as unknown as Chart;

  beforeEach(() => { rpc.mockResolvedValue(firdariaReply(periods)); });

  it('计算前显示加载状态，失败时保留标题说明，取得周期后才显示段数', async () => {
    let fail!: (error: Error) => void;
    rpc.mockImplementationOnce(() => new Promise((_resolve, reject) => { fail = reject; }));
    render(<WesternTimeLordsPanel chart={chart} initialMethod="firdaria" autoCalculate />);
    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('正在计算法达星限…');
    expect(screen.queryByRole('table')).toBeNull();
    fail(new Error('测试计算失败'));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('heading', { name: /法达星限/ })).not.toHaveTextContent('段主限');
    expect(screen.getByText(/按昼夜生定起始星/)).toBeTruthy();
  });

  it('按九个主限分别展示原版主题与子限，保留每条真实日期', async () => {
    render(<WesternTimeLordsPanel chart={chart} initialMethod="firdaria" autoCalculate />);
    const sun = await screen.findByRole('table', { name: '太阳主限周期' });
    const heading = screen.getByRole('heading', { name: /法达星限/ });
    expect(heading.textContent).toContain('共 9 段主限');
    expect(screen.getByText(/按昼夜生定起始星/)).toBeTruthy();
    expect(heading.compareDocumentPosition(sun) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getAllByRole('table')).toHaveLength(9);
    expect(within(sun).getAllByRole('row')).toHaveLength(3);
    expect(within(sun).getByText('2000-01-01')).toBeTruthy();
    expect(within(sun).getByText('2000-07-01')).toBeTruthy();
    expect(sun.closest('section')?.textContent).toContain('日主限 · 名誉/权威/事业显达');
    const south = screen.getByRole('table', { name: '南交点主限周期' });
    expect(south.closest('section')?.textContent).toContain('龙尾主限 · 消减离散');
    expect(within(south).getByText('2008-07-01')).toBeTruthy();
  });

  it('后天宫与释义跟随共享设置立即启闭，主限和子限各使用本命星体', async () => {
    render(<><ChartDisplayOptions /><WesternTimeLordsPanel chart={chart} initialMethod="firdaria" autoCalculate /></>);
    const table = await screen.findByRole('table', { name: '太阳主限周期' });
    expect(within(table).queryByText('(1th; 5R)')).toBeNull();
    expect(within(table).queryByRole('button', { name: '太阳释义' })).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: '星曜附带后天宫信息' }));
    expect(within(table).getAllByText('(1th; 5R)')).toHaveLength(3);
    expect(within(table).getByText('(4th; 3R10R)')).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: '是否显示星 / 宫 / 座 / 相释义' }));
    fireEvent.focus(within(table).getAllByRole('button', { name: '太阳释义' })[0]);
    expect(screen.getByRole('tooltip').textContent).toContain('只有我，没有对立');
    fireEvent.focus(within(table).getByRole('button', { name: '月亮释义' }));
    expect(screen.getByRole('tooltip').textContent).toContain('月亮');
    fireEvent.click(screen.getByRole('checkbox', { name: '是否显示星 / 宫 / 座 / 相释义' }));
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(within(table).queryByRole('button', { name: '月亮释义' })).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: '星曜附带后天宫信息' }));
    expect(within(table).queryByText('(1th; 5R)')).toBeNull();
  });

  it('换本命并开始重算时关闭旧释义，新的周期数据到达后仍可打开', async () => {
    localStorage.setItem('globalSetup', JSON.stringify({ showAstroMeaning: 1 }));
    let finish!: (value: unknown) => void;
    rpc.mockResolvedValueOnce(firdariaReply(periods)).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const view = render(<WesternTimeLordsPanel chart={chart} initialMethod="firdaria" autoCalculate />);
    const table = await screen.findByRole('table', { name: '太阳主限周期' });
    fireEvent.focus(within(table).getAllByRole('button', { name: '太阳释义' })[0]);
    expect(screen.getByRole('tooltip').textContent).toContain('只有我，没有对立');
    const next = { ...chart, result: { chart: { date: { jd: 2451545, utcoffset: '+08:00' }, isDiurnal: true } } } as Chart;
    view.rerender(<WesternTimeLordsPanel chart={next} initialMethod="firdaria" autoCalculate />);
    expect(screen.queryByRole('tooltip')).toBeNull();
    finish(firdariaReply(periods));
    const newTable = await screen.findByRole('table', { name: '太阳主限周期' });
    fireEvent.focus(within(newTable).getAllByRole('button', { name: '太阳释义' })[0]);
    expect(screen.getByRole('tooltip').textContent).toContain('只有我，没有对立');
  });
});

describe('星运法达移动端', () => {
  const periods = rulers.map((id, i) => ({
    mainDirect: id,
    subDirect: [{ subDirect: id, date: `${2000 + i * 10}-01-01` }, { subDirect: 'Moon', date: `${2001 + i * 10}-07-01` }],
  }));
  const chart = { kind: 'astrology', params: { zone: '+08:00' }, result: { chart: { date: { jd: 2447892, utcoffset: '+08:00' }, isDiurnal: true, objects: [] } } } as unknown as Chart;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-07T12:00:00Z'));
    vi.stubGlobal('matchMedia', (query: string) => ({
      media: query, matches: query === '(max-width: 767px)',
      addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(),
    }));
    rpc.mockResolvedValue(firdariaReply(periods));
  });

  it('手机列出主限并定位当前阶段，选中后查看完整子限并保留选择', async () => {
    const view = render(<TechniqueVisibility.Provider value><WesternTimeLordsPanel chart={chart} initialMethod="firdaria" autoCalculate /></TechniqueVisibility.Provider>);
    const list = await screen.findByRole('list', { name: '法达主限列表' });
    expect(within(list).getAllByRole('button')).toHaveLength(9);
    expect(within(list).getByRole('button', { name: /水星主限/ })).toHaveTextContent('当前');
    expect(screen.getByRole('button', { name: /当前主限.*水星/ })).toBeVisible();
    expect(screen.queryByRole('table', { name: '太阳主限周期' })).toBeNull();
    fireEvent.click(within(list).getByRole('button', { name: /金星主限/ }));
    let details = screen.getByRole('dialog', { name: '法达星限详情' });
    const table = within(details).getByRole('table', { name: '金星主限周期' });
    expect(within(table).getByText('2010-01-01')).toBeVisible();
    expect(within(table).getByText('2011-07-01')).toBeVisible();
    expect(within(details).getByText(/情感婚恋/)).toBeVisible();
    fireEvent.click(within(details).getByRole('button', { name: '关闭' }));
    fireEvent.click(screen.getByRole('button', { name: '法达星限详情' }));
    details = screen.getByRole('dialog', { name: '法达星限详情' });
    expect(within(details).getByRole('table', { name: '金星主限周期' })).toBeVisible();
    view.rerender(<TechniqueVisibility.Provider value={false}><WesternTimeLordsPanel chart={chart} initialMethod="firdaria" autoCalculate /></TechniqueVisibility.Provider>);
    expect(screen.queryByRole('button', { name: '法达星限详情' })).toBeNull();
  });

  it('没有已知结束边界的末段不会被标为当前阶段', async () => {
    vi.setSystemTime(new Date('2200-01-01T12:00:00Z'));
    render(<WesternTimeLordsPanel chart={chart} initialMethod="firdaria" autoCalculate />);
    const list = await screen.findByRole('list', { name: '法达主限列表' });
    expect(within(list).queryByText('当前')).toBeNull();
  });

  it('日期交界日没有精确时刻时不猜测当前阶段', async () => {
    vi.setSystemTime(new Date('2019-12-31T16:01:00Z'));
    render(<WesternTimeLordsPanel chart={chart} initialMethod="firdaria" autoCalculate />);
    const list = await screen.findByRole('list', { name: '法达主限列表' });
    expect(within(list).queryByText('当前')).toBeNull();
  });
});

describe('星运 129 年系统显示（3.13）', () => {
  const source = oracle.charts[0];
  const chart = {
    kind: 'astrology',
    params: source.params,
    result: {
      chart: {
        ...source.chart,
        objects: source.chart.objects.map(o =>
          o.id === 'Sun' ? { ...o, house: 'House1', ruleHouses: ['House5'] }
            : o.id === 'Moon' ? { ...o, house: 'House4', ruleHouses: ['House3', 'House10'] } : o),
      },
    },
  } as unknown as Chart;
  const root = () => screen.getByRole('tree').querySelector('[data-year129-level="1"]') as HTMLElement;
  const expand = () => fireEvent.click(within(root()).getByRole('button', { name: /展开 第1段 太阳/ }));

  it('自动从真实本命位置生成参考主限，不显示旧的手动计算入口', () => {
    render(<WesternTimeLordsPanel chart={chart} initialMethod="year129" autoCalculate />);
    expect(screen.getByRole('tree', { name: '129 年系统运期' }).querySelectorAll('[data-year129-level="1"]')).toHaveLength(oracle.cases[0].rows.length);
    expect(screen.queryByLabelText('传统时限技法')).toBeNull();
    expect(screen.queryByRole('button', { name: '计算传统时限' })).toBeNull();
    expect(rpc).not.toHaveBeenCalled();
  });

  it('缺少本命位置时说明原因，补全后自动生成', () => {
    const incomplete = { ...chart, result: { chart: {} } } as Chart;
    const view = render(<WesternTimeLordsPanel chart={incomplete} initialMethod="year129" autoCalculate />);
    expect(screen.getByRole('status').textContent).toContain('缺少真实本命行星位置');
    view.rerender(<WesternTimeLordsPanel chart={chart} initialMethod="year129" autoCalculate />);
    expect(screen.getByRole('tree', { name: '129 年系统运期' })).toBeTruthy();
    expect(rpc).not.toHaveBeenCalled();
  });

  it('展开主限后逐行显示新版参考的子限日期与时长', () => {
    render(<WesternTimeLordsPanel chart={chart} initialMethod="year129" autoCalculate />);
    expect(root().textContent).toContain('2000-02-29');
    expect(root().textContent).toContain('19.00 年');
    expand();
    const rows = [...root().querySelectorAll('[data-year129-level="2"]')];
    const expected = oracle.cases[0].rows[0].subDirect;
    expect(rows).toHaveLength(7);
    rows.forEach((row, i) => {
      expect(row.textContent).toContain(expected[i].date);
      expect(row.textContent).toContain(`${expected[i].durYears.toFixed(2)} 年`);
    });
  });

  it('后天宫和释义开关联动主限和子限', () => {
    render(<><ChartDisplayOptions /><WesternTimeLordsPanel chart={chart} initialMethod="year129" autoCalculate /></>);
    expand();
    expect(root().textContent).not.toContain('(1th; 5R)');
    fireEvent.click(screen.getByRole('checkbox', { name: '星曜附带后天宫信息' }));
    expect(root().textContent?.match(/\(1th; 5R\)/g)).toHaveLength(2);
    expect(root().textContent).toContain('(4th; 3R10R)');
    fireEvent.click(screen.getByRole('checkbox', { name: '是否显示星 / 宫 / 座 / 相释义' }));
    fireEvent.focus(within(root()).getAllByRole('button', { name: '太阳释义' })[0]);
    expect(screen.getByRole('tooltip').textContent).toContain('只有我，没有对立');
    fireEvent.focus(within(root()).getByRole('button', { name: '月亮释义' }));
    expect(screen.getByRole('tooltip').textContent).toContain('月亮');
    fireEvent.click(screen.getByRole('checkbox', { name: '是否显示星 / 宫 / 座 / 相释义' }));
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('换盘关闭旧释义，并显示新盘主限', () => {
    localStorage.setItem('globalSetup', JSON.stringify({ showAstroMeaning: 1 }));
    const view = render(<WesternTimeLordsPanel chart={chart} initialMethod="year129" autoCalculate />);
    fireEvent.focus(within(root()).getByRole('button', { name: '太阳释义' }));
    expect(screen.getByRole('tooltip')).toBeTruthy();
    const next = { ...chart, params: { ...chart.params, birth: '2010-01-01 12:00:00' } } as Chart;
    view.rerender(<WesternTimeLordsPanel chart={next} initialMethod="year129" autoCalculate />);
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(root().textContent).toContain('2010-01-01');
    fireEvent.focus(within(root()).getByRole('button', { name: '太阳释义' }));
    expect(screen.getByRole('tooltip').textContent).toContain('只有我，没有对立');
  });
});

describe('星运法达星限自动取数', () => {
  const chart = (jd: number) => ({ kind: 'astrology', params: { zone: '+08:00' }, result: { chart: { date: { jd, utcoffset: '+08:00' }, isDiurnal: true } } }) as unknown as Chart;
  const result = (date: string) => firdariaReply(Array.from({ length: 9 }, () => ({ mainDirect: 'Sun', subDirect: [{ subDirect: 'Sun', date }] })));

  it('进入即以真实本命参数计算，换盘时丢弃过期响应', async () => {
    let finishOld!: (v: unknown) => void;
    rpc.mockReset().mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve; })).mockResolvedValueOnce(result('2000-01-01'));
    const view = render(<WesternTimeLordsPanel chart={chart(2447892)} initialMethod="firdaria" autoCalculate />);
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('western/timing/compute', expect.objectContaining({ method: 'firdaria', jd: 2447892 })));
    view.rerender(<WesternTimeLordsPanel chart={chart(2451545)} initialMethod="firdaria" autoCalculate />);
    expect((await screen.findByLabelText('西占传统时限真实结果')).textContent).toContain('2000-01-01');
    await act(async () => { finishOld(result('1990-01-01')); });
    expect(screen.getByLabelText('西占传统时限真实结果').textContent).not.toContain('1990-01-01');
  });
});
