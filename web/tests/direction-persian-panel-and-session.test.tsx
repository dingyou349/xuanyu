import { chooseSelectValue } from './helpers/select';
import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { __resetTechniqueSnapshots, resolveTechniqueSnapshotForChart, setDirectionSnapshotSource } from '../src/ai/techniqueSnapshots';
import { buildPersianDirectedSnapshotText, directedAgeYears } from '../src/ai/original/astro/persianDirectedSnapshot';
import { AstroPersianOriginalPanel } from '../src/direction/AstroPersianOriginalPanel';
import { buildPersianHits } from '../src/direction/persianSymbolicOriginal';
import { calculateChartNative } from '../src/platform/tauriBridge';
import { writeAstroMeaning } from '../src/renderers/astroSettings/astroMeaningStore';
import fixtures from './fixtures/ai-minor-fixtures.json';
import oracle from './fixtures/ai-persian-v313-oracle.json';
import { setTimedMoment } from './helpers/timedPredictive';
import { TestDirectionBoard as AstroDirectBoard } from './support/directionRadixFixture';

vi.mock('../src/platform/tauriBridge', () => ({ isTauri: () => false, invokeUniversalBackendRpc: vi.fn(async () => ({})), calculateChartNative: vi.fn() }));
const api = vi.hoisted(() => vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc', () => ({ invokeAstroPredictiveNative: api }));

const src = (fixtures as any).cases.balbillus.chartObj;
const baseResponse = { ageYears: 36, rateKey: 'persian', direction: 'direct', chart: { objects: [{ id: 'Sun', lon: 36 }], aspects: [] }, natalChart: { chart: { objects: [{ id: 'Sun', lon: 10 }], houses: [] } } };
const refreshSnapshot = () => {
  const detail = { module: 'persiandirected', snapshotText: '' };
  window.dispatchEvent(new CustomEvent('xuanyu:refresh-module-snapshot', { detail }));
  return detail;
};
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('波斯向运公元前目标年份请求与快照', () => {
  const chart = { params: { ...src.params, birth: '-300-04-09 10:00:00', date: '-0300/04/09', time: '10:00:00', ad: -1 }, result: { chart: src.chart } };
  const response = { ...baseResponse, ageYears: 10 };
  beforeEach(() => { __resetTechniqueSnapshots(); localStorage.clear(); vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-10-31T00:00:00Z')); api.mockReset().mockResolvedValue(response); });

  it.each([
    ['-1', '290', '4', '9', '12', '0', '-290-04-09 12:00'],
    ['-1', '1', '12', '31', '23', '59', '-1-12-31 23:59'],
    ['1', '1', '1', '1', '0', '0', '1-01-01 00:00'],
    ['1', '300', '4', '9', '12', '0', '300-04-09 12:00'],
    ['1', '1000', '4', '9', '12', '0', '1000-04-09 12:00'],
    ['1', '2024', '4', '9', '12', '0', '2024-04-09 12:00'],
  ])('目标年份 %s %s 与参考格式一致地请求和刷新快照', async (era, year, month, day, hour, minute, datetime) => {
    render(<AstroPersianOriginalPanel chart={chart} />);
    setTimedMoment('波斯向运', year, month, day, hour, minute, era);
    await waitFor(() => expect(api).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ datetime }) })));
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('persiandirected', chart)?.content).toContain(`按推运时间 ${datetime}:00`));
    const detail = { module: 'persiandirected', snapshotText: '' };
    act(() => window.dispatchEvent(new CustomEvent('xuanyu:refresh-module-snapshot', { detail })));
    expect(detail.snapshotText).toContain(`按推运时间 ${datetime}:00`);
    expect(resolveTechniqueSnapshotForChart('persiandirected', chart)?.content).toBe(detail.snapshotText.trim());
  });
});

describe('波斯向运推运会话与切页保留', () => {
  const natal = { calculationId: 'natal', params: { ...src.params, date: '1990/01/01', time: '12:00:00' }, result: { chart: src.chart } };
  const other = { ...natal, calculationId: 'other', params: { ...natal.params, birth: '1985-09-13 14:30:00', date: '1985/09/13', time: '14:30:00', zone: '-05:00', lat: '40n42', lon: '74w00' } };
  const response = { ageYears: 36, rateKey: 'persian', direction: 'direct', chart: { objects: [{ id: 'Sun', lon: 36 }], aspects: [] }, natalChart: { chart: src.chart } };
  const persianCalls = () => api.mock.calls.filter(([, payload]) => payload?.method === 'persianchart');
  const open = () => fireEvent.click(screen.getByTitle('中世纪波斯阿拉伯向运法'));
  const leave = () => fireEvent.click(screen.getByTitle('赤道与赤经半弧主限向运'));
  const change = (label: string, value: string) => label === '步长'
    ? chooseSelectValue('波斯向运步长', value)
    : label === '容许度' ? fireEvent.change(screen.getByLabelText(`波斯向运${label}`), { target: { value } })
      : chooseSelectValue(`波斯向运${label}`, value);
  const configure = () => {
    setTimedMoment('波斯向运', '2030', '6', '7', '12', '34');
    change('步长', '1y'); change('年弧口径', 'naibod'); change('方向', 'converse'); change('应期上限', '150');
    change('容许度', '3.5'); fireEvent.click(screen.getByRole('checkbox', { name: '交点反向移动' }));
  };
  const expectForm = () => {
    expect(screen.getByRole('button', { name: '波斯向运时间选择' })).toHaveTextContent('2030-06-07 12:34');
    expect(screen.getByRole('combobox', { name: '波斯向运步长' })).toHaveAttribute('data-value', '1y');
    for (const [name, value] of [['年弧口径', 'naibod'], ['方向', 'converse'], ['应期上限', '150']])
      expect(screen.getByRole('combobox', { name: `波斯向运${name}` })).toHaveAttribute('data-value', value);
    expect(screen.getByLabelText('波斯向运容许度')).toHaveValue(3.5);
    expect(screen.getByRole('checkbox', { name: '交点反向移动' })).toBeChecked();
  };
  beforeEach(() => {
    localStorage.clear(); __resetTechniqueSnapshots(); vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-11-01T00:30:00Z'));
    api.mockReset().mockResolvedValue(response); vi.mocked(calculateChartNative).mockReset();
  });

  it('先等待真实本命后按其时区初始化目标', async () => {
    const view = render(<AstroDirectBoard chart={null} />); open();
    expect(screen.queryByLabelText('波斯向运完整象征方向')).not.toBeInTheDocument();
    expect(screen.getByText('正在计算本命盘…')).toBeInTheDocument();
    view.rerender(<AstroDirectBoard chart={other} />);
    await waitFor(() => expect(persianCalls()).toHaveLength(1));
    expect(persianCalls()[0][1].params).toMatchObject({ date: '1985/09/13', zone: '-05:00', dirZone: '-05:00', datetime: '2026-11-01 19:30' });
    expect(screen.getByRole('button', { name: '波斯向运时间选择' })).toHaveTextContent('2026-11-01 19:30');
  });

  it('切页及隐藏期间换本命后保留表单，用新本命重新计算', async () => {
    const view = render(<AstroDirectBoard chart={natal} />); open();
    await waitFor(() => expect(persianCalls()).toHaveLength(1)); configure();
    await waitFor(() => expect(persianCalls().at(-1)?.[1].params).toMatchObject({ datetime: '2030-06-07 12:34', rateKey: 'naibod', direction: 'converse', asporb: 3.5, nodeRetrograde: true }));
    const panel = screen.getByLabelText('波斯向运完整象征方向');
    const extra = panel.querySelector('details.persian-extra') as HTMLDetailsElement; fireEvent.click(extra.querySelector('summary')!);
    const scroll = panel.querySelector('.persian-full-table') as HTMLElement; scroll.scrollTop = 70;
    const count = persianCalls().length; leave(); open(); expectForm();
    expect(screen.getByLabelText('波斯向运完整象征方向')).toBe(panel);
    expect(extra.open).toBe(true); expect(scroll.scrollTop).toBe(70); expect(persianCalls()).toHaveLength(count);
    await waitFor(() => expect(persianCalls().at(-1)?.[1].params).toMatchObject({ date: '1990/01/01', datetime: '2030-06-07 12:34', rateKey: 'naibod', direction: 'converse' }));
    leave(); view.rerender(<AstroDirectBoard chart={other} />); open(); expectForm();
    await waitFor(() => expect(persianCalls().at(-1)?.[1].params).toMatchObject({ date: '1985/09/13', zone: '-05:00', dirZone: '-05:00', datetime: '2030-06-07 12:34', rateKey: 'naibod', direction: 'converse', asporb: 3.5, nodeRetrograde: true }));
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('persiandirected', other)).not.toBeNull());
    expect(resolveTechniqueSnapshotForChart('persiandirected', natal)).toBeNull();
  });

  it('切走后在途结果完成，返回直接显示且不重新请求', async () => {
    let finish!: (value: any) => void;
    api.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    render(<AstroDirectBoard chart={natal} />); open(); await waitFor(() => expect(persianCalls()).toHaveLength(1));
    leave(); await act(async () => finish(response));
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('persiandirected', natal)).not.toBeNull()); open();
    expect(persianCalls()).toHaveLength(1);
    expect(await screen.findByRole('img', { name: '波斯向运双盘：内圈本命，外圈向运' })).toBeInTheDocument();
  });

  it('行星弧与波斯向运互切时，两张已访问的盘及输入都保留', async () => {
    api.mockImplementation((_command, payload) => Promise.resolve(payload?.method === 'planetary_arc'
      ? { date: '2026-11-01 08:30:00', arcSource: 'Moon', chart: { objects: [{ id: 'Sun', lon: 25 }], aspects: [] }, natalChart: { chart: src.chart }, lots: [] }
      : response));
    render(<AstroDirectBoard chart={natal} />);
    const openArc = () => fireEvent.click(screen.getByTitle('各大行星象征度数弧推进'));
    const arcCalls = () => api.mock.calls.filter(([, payload]) => payload?.method === 'planetary_arc');
    openArc(); await screen.findByRole('img', { name: '行星弧双盘：内圈本命，外圈行星弧' });
    chooseSelectValue('相位容许度', '2.5');
    const arcCount = arcCalls().length; open(); await waitFor(() => expect(persianCalls()).toHaveLength(1));
    change('步长', '1y'); const persianCount = persianCalls().length;
    openArc(); expect(screen.getByRole('combobox', { name: '相位容许度' })).toHaveAttribute('data-value', '2.5'); expect(arcCalls()).toHaveLength(arcCount);
    open(); expect(screen.getByRole('combobox', { name: '波斯向运步长' })).toHaveAttribute('data-value', '1y'); expect(persianCalls()).toHaveLength(persianCount);
  });

  it('面板可见时更换本命，保留输入并以新参数重算', async () => {
    const view = render(<AstroDirectBoard chart={natal} />); open(); await waitFor(() => expect(persianCalls()).toHaveLength(1));
    configure(); view.rerender(<AstroDirectBoard chart={other} />); expectForm();
    await waitFor(() => expect(persianCalls().at(-1)?.[1].params).toMatchObject({ date: '1985/09/13', zone: '-05:00', dirZone: '-05:00', datetime: '2030-06-07 12:34', rateKey: 'naibod', direction: 'converse', asporb: 3.5, nodeRetrograde: true }));
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('persiandirected', other)).not.toBeNull());
    expect(resolveTechniqueSnapshotForChart('persiandirected', natal)).toBeNull();
  });

  it('新本命计算中隐藏旧面板与快照，完成后恢复用户输入', async () => {
    setDirectionSnapshotSource(natal);
    const view = render(<AstroDirectBoard chart={natal} />); open();
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('persiandirected', natal)).not.toBeNull()); configure();
    setDirectionSnapshotSource(null);
    view.rerender(<AstroDirectBoard chart={null} />);
    expect(screen.getByLabelText('波斯向运完整象征方向')).not.toBeVisible();
    expect(screen.getByText('正在计算本命盘…')).toBeVisible();
    expect(resolveTechniqueSnapshotForChart('persiandirected', natal)).toBeNull();
    setDirectionSnapshotSource(other);
    view.rerender(<AstroDirectBoard chart={other} />); expectForm();
    await waitFor(() => expect(persianCalls().at(-1)?.[1].params).toMatchObject({ date: '1985/09/13', zone: '-05:00', datetime: '2030-06-07 12:34' }));
  });

  it('切走并换本命后旧请求迟到，不能覆盖新结果或快照', async () => {
    const pending: Array<(value: any) => void> = [];
    let delay = false;
    api.mockImplementation((_command, payload) => payload?.method === 'persianchart' && delay ? new Promise(resolve => pending.push(resolve)) : Promise.resolve(response));
    const view = render(<AstroDirectBoard chart={natal} />); open();
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('persiandirected', natal)).not.toBeNull());
    delay = true; change('年弧口径', 'naibod'); await waitFor(() => expect(pending).toHaveLength(1));
    leave(); view.rerender(<AstroDirectBoard chart={other} />); open(); await waitFor(() => expect(pending).toHaveLength(2));
    expect(resolveTechniqueSnapshotForChart('persiandirected', other)).toBeNull();
    await act(async () => pending[0]({ ...response, chart: { ...response.chart, objects: [{ id: 'Sun', lon: 111 }] } }));
    expect(resolveTechniqueSnapshotForChart('persiandirected', other)).toBeNull();
    await act(async () => pending[1]({ ...response, chart: { ...response.chart, objects: [{ id: 'Sun', lon: 222 }] } }));
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('persiandirected', other)).not.toBeNull());
    expect(document.querySelector('[data-chart="向运"][data-body="Sun"]')).toHaveAttribute('data-longitude', '222.000000');
    expect(resolveTechniqueSnapshotForChart('persiandirected', natal)).toBeNull();
  });

  it('手机切离波斯向运时隐藏其底部入口，返回时恢复', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      media: query, matches: ['(max-width: 767px)', '(max-width: 900px)'].includes(query),
      addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(),
    }));
    render(<AstroDirectBoard chart={natal} />);
    fireEvent.click(screen.getByRole('tab', { name: '波斯向运' }));
    expect(await screen.findByRole('button', { name: '波斯向运参数' })).toBeVisible();
    fireEvent.click(screen.getByRole('tab', { name: '法达星限' }));
    expect(screen.queryByRole('button', { name: '波斯向运参数' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '波斯向运资料' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: '波斯向运' }));
    expect(screen.getByRole('button', { name: '波斯向运参数' })).toBeVisible();
  });
});

describe('波斯向运应期、释义与手机清单', () => {
  const chart = { params: src.params, result: { chart: src.chart } };
  beforeEach(() => { __resetTechniqueSnapshots(); localStorage.clear(); vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-10-31T00:00:00Z')); api.mockReset().mockResolvedValue(baseResponse); });

  it('应期日期按参考端四舍五入到民用整日，表格与快照共用', () => {
    const c = { params: { birth: '1990-05-18 00:00:00' }, chart: { objects: [{ id: 'Sun', lon: 0 }, { id: 'Moon', lon: 0.142 }], houses: [] } };
    const hit = buildPersianHits(c, { rateKey: 'persian', direction: 'direct' }).find(x => x.promittor === 'Sun' && x.significator === 'Moon' && x.aspect === 0);
    expect(hit?.date).toBe('1990-07-09');
    expect(buildPersianDirectedSnapshotText(c, { rateKey: 'persian', direction: 'direct', datetime: '2026-11-01 08:00:00' })).toContain('| 0.14 | 1990-07-09 |');
  });

  it('三种速率与顺逆在现代、改历日和跨纪元的日期与参考源一致', () => {
    for (const c of oracle.cases) {
      expect(buildPersianHits(c.chart, { rateKey: c.rate as any, direction: c.direction as any, maxYears: 5 })).toEqual(c.hits);
      expect(directedAgeYears(c.chart.params.birth, '0001-01-02 06:00:00')).toBeCloseTo(c.age, 9);
    }
  });

  it('独立公元前纪元的旧档案快照与有符号出生时刻一致', () => {
    const base = { chart: { objects: [{ id: 'Sun', lon: 0 }, { id: 'Moon', lon: 10 }], houses: [] } };
    const signed = { ...base, params: { birth: '-0300-04-09 12:00:00' } };
    const separate = { ...base, params: { birth: '0300-04-09 12:00:00', ad: -1 } };
    const dateTime = { ...base, params: { date: '0300/04/09', time: '12:00:00', options: { ad: -1 } } };
    const opts = { rateKey: 'persian', direction: 'direct', datetime: '-0290-04-09 12:00:00' };
    const expected = buildPersianDirectedSnapshotText(signed, opts);
    expect(expected).toContain('出生时间：-0300-04-09 12:00:00');
    expect(expected).toContain('当前向运年龄：');
    expect(buildPersianDirectedSnapshotText(separate, opts)).toBe(expected);
    expect(buildPersianDirectedSnapshotText(dateTime, opts)).toBe(expected);
  });

  it('旧公元前档案在面板切换年龄后刷新正确的快照', async () => {
    const old = { ...chart, params: { ...chart.params, date: '0300/04/09', time: '10:00:00', birth: '0300-04-09 10:00:00', ad: -1 } };
    render(<AstroPersianOriginalPanel chart={old} />);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('persiandirected', old)).not.toBeNull());
    fireEvent.change(screen.getByLabelText('波斯向运目标年龄'), { target: { value: '1' } });
    await waitFor(() => expect(refreshSnapshot().snapshotText).toContain('当前向运年龄：1 岁'));
    expect(refreshSnapshot().snapshotText).toContain('出生时间：-0300-04-09 10:00:00');
  });

  it('公元前年份不足四位时刷新及保存的目标时间采用参考端格式', async () => {
    const session = { date: '-0290-04-09', time: '12:00', step: '4m' as const, rate: 'persian' as const, direction: 'direct' as const, orb: 1, nodeRetrograde: false, maxYears: 90 };
    render(<AstroPersianOriginalPanel chart={chart} savedSession={session} />);
    await waitFor(() => expect(api).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ datetime: '-290-04-09 12:00' }) })));
    await waitFor(() => expect(refreshSnapshot().snapshotText).toContain('按推运时间 -290-04-09 12:00:00'));
    expect(resolveTechniqueSnapshotForChart('persiandirected', chart)?.content).toBe(refreshSnapshot().snapshotText.trim());
  });

  it('刷新返回当前完整快照，并对更改中的参数停用旧快照', async () => {
    render(<AstroPersianOriginalPanel chart={chart} />);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('persiandirected', chart)).not.toBeNull());
    const detail = refreshSnapshot();
    expect(detail.snapshotText).toContain('[波斯向运（Persian Directed）]');
    expect(detail.snapshotText).toContain('按推运时间 2026-11-01 08:00:00');
    expect(resolveTechniqueSnapshotForChart('persiandirected', chart)?.content).toBe(detail.snapshotText.trim());
    let finish!: (x: typeof baseResponse) => void;
    const pending = new Promise<typeof baseResponse>(resolve => { finish = resolve; });
    api.mockReturnValueOnce(pending);
    chooseSelectValue('波斯向运方向', 'converse');
    expect(resolveTechniqueSnapshotForChart('persiandirected', chart)).toBeNull();
    expect(refreshSnapshot().snapshotText).toBe('');
    await act(async () => { finish({ ...baseResponse, direction: 'converse' }); await pending; });
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('persiandirected', chart)?.content).toContain('逆向(Converse)'));
  });

  it('应期表中的星体释义受全局开关控制，支持聚焦查看', async () => {
    localStorage.setItem('globalSetup', JSON.stringify({ showAstroMeaning: 1 }));
    render(<AstroPersianOriginalPanel chart={chart} />);
    const table = await screen.findByRole('table', { name: '波斯向运应期年表' });
    fireEvent.focus(within(table).getAllByRole('button', { name: '太阳释义' })[0]);
    expect(screen.getByRole('tooltip').textContent).toContain('只有我，没有对立');
    act(() => writeAstroMeaning(false));
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(within(table).queryByRole('button', { name: '太阳释义' })).toBeNull();
  });

  it('手机星位清单分别显示实际本命和向运星体', async () => {
    render(<AstroPersianOriginalPanel chart={chart} />);
    await screen.findByRole('img', { name: '波斯向运双盘：内圈本命，外圈向运' });
    const list = screen.getByLabelText('手机星体位置');
    expect(list.querySelector('[aria-label="原命盘（内圈）"]')?.textContent).toContain('白羊 10º 0′');
    expect(list.querySelector('[aria-label="波斯向运盘（外圈）"]')?.textContent).toContain('金牛 6º 0′');
  });
});
