import { chooseSelectValue } from './helpers/select';
import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { __resetTechniqueSnapshots, resolveTechniqueSnapshotForChart } from '../src/ai/techniqueSnapshots';
import { AstroPersianOriginalPanel } from '../src/direction/AstroPersianOriginalPanel';
import { AstroPlanetaryArcNativePanel } from '../src/direction/AstroPlanetaryArcNativePanel';
import { DIRECTED_FIGURES_SETTINGS_EVENT } from '../src/direction/directedFigureSettings';
import { TechniqueVisibility } from '../src/pages/technique/TechniqueVisibility';
import fixtures from './fixtures/ai-minor-fixtures.json';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc', () => ({ invokeAstroPredictiveNative: rpc }));
vi.mock('../src/direction/AstroReturnComparisonWheel', () => ({
  AstroReturnComparisonWheel: ({ natal, returned, chartInfo }: any) => (
    <div role="img" aria-label="波斯向运双盘" data-testid="persian-wheel">
      {natal?.chart?.objects?.[0] && returned?.result?.chart?.objects?.[0]
        ? `${natal.chart.objects[0].lon}/${returned.result.chart.objects[0].lon}/${chartInfo?.date ?? ''}`
        : '双盘'}
    </div>
  ),
}));
vi.mock('../src/direction/ReturnMobilePositions', () => ({
  ReturnMobilePositions: () => <details aria-label="手机星体位置"><summary>查看星体位置</summary></details>,
}));

const source = (fixtures as any).cases.balbillus.chartObj;
const persianChart = { params: { ...source.params, date: '1990/01/01', time: '12:00:00', zone: '+08:00' }, result: { chart: source.chart } };
const persianResponse = (natal: number, directed: number) => ({
  ageYears: 36, rateKey: 'persian', direction: 'direct',
  chart: { objects: [{ id: 'Sun', lon: directed }], aspects: [] },
  natalChart: { chart: { objects: [{ id: 'Sun', lon: natal }], houses: [] } },
});

describe('波斯向运移动端布局与滚位保留', () => {
  beforeEach(() => {
    localStorage.clear(); sessionStorage.clear(); rpc.mockReset().mockResolvedValue(persianResponse(10, 36));
    vi.stubGlobal('matchMedia', (query: string) => ({
      media: query, matches: query === '(max-width: 767px)',
      addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(),
    }));
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('手机先显示双盘，参数和应期资料分开且保留设置', async () => {
    const view = render(<TechniqueVisibility.Provider value><AstroPersianOriginalPanel chart={persianChart} /></TechniqueVisibility.Provider>);
    expect(await screen.findByRole('img', { name: '波斯向运双盘' })).toBeVisible();
    expect(screen.queryByRole('combobox', { name: '波斯向运年弧口径' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '波斯向运参数' }));
    let settings = screen.getByRole('dialog', { name: '波斯向运参数' });
    const events = vi.fn(); window.addEventListener(DIRECTED_FIGURES_SETTINGS_EVENT, events);
    chooseSelectValue('波斯向运年弧口径', 'naibod');
    chooseSelectValue('波斯向运方向', 'converse');
    chooseSelectValue('波斯向运应期上限', '120');
    expect(events).toHaveBeenCalledTimes(3);
    window.removeEventListener(DIRECTED_FIGURES_SETTINGS_EVENT, events);
    expect(JSON.parse(localStorage.getItem('horosa.direction.settings.v1') || '{}').values).toMatchObject({ persianRateKey: 'naibod', persianDirection: 'converse', persianMaxYears: 120 });
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ method: 'persianchart', params: expect.objectContaining({ rateKey: 'naibod' }) })));
    fireEvent.click(within(settings).getByRole('button', { name: '关闭' }));
    fireEvent.click(screen.getByRole('button', { name: '波斯向运资料' }));
    const details = screen.getByRole('dialog', { name: '波斯向运资料' });
    expect(within(details).getByText('查看星体位置')).toBeVisible();
    expect(within(details).getByRole('table', { name: '波斯向运应期年表' })).toBeVisible();
    fireEvent.click(within(details).getByText('更多向运数据'));
    expect(within(details).getByRole('checkbox', { name: '交点反向移动' })).toBeVisible();
    fireEvent.click(within(details).getByRole('button', { name: '关闭' }));
    fireEvent.click(screen.getByRole('button', { name: '波斯向运参数' }));
    settings = screen.getByRole('dialog', { name: '波斯向运参数' });
    expect(within(settings).getByRole('combobox', { name: '波斯向运年弧口径' })).toHaveAttribute('data-value', 'naibod');
    view.rerender(<TechniqueVisibility.Provider value={false}><AstroPersianOriginalPanel chart={persianChart} /></TechniqueVisibility.Provider>);
    expect(screen.queryByRole('button', { name: '波斯向运参数' })).toBeNull();
  });

  it('手机年表首次打开定位到目标年龄，重开保留手动滚动位置', async () => {
    render(<TechniqueVisibility.Provider value><AstroPersianOriginalPanel chart={persianChart} /></TechniqueVisibility.Provider>);
    expect(await screen.findByRole('img', { name: '波斯向运双盘' })).toBeVisible();
    const box = document.querySelector('.persian-mobile-overlay .persian-full-table') as HTMLDivElement;
    expect(box).toBeTruthy();
    Object.defineProperty(box, 'clientHeight', { configurable: true, value: 200 });
    vi.spyOn(box, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);
    vi.spyOn(box, 'getBoundingClientRect').mockReturnValue({ top: 100 } as DOMRect);
    for (const row of box.querySelectorAll('tbody tr')) vi.spyOn(row, 'getBoundingClientRect').mockReturnValue({ top: 900 } as DOMRect);
    fireEvent.click(screen.getByRole('button', { name: '波斯向运资料' }));
    await waitFor(() => expect(box.scrollTop).toBe(700));
    box.scrollTop = 123;
    fireEvent.click(within(screen.getByRole('dialog', { name: '波斯向运资料' })).getByRole('button', { name: '关闭' }));
    fireEvent.click(screen.getByRole('button', { name: '波斯向运资料' }));
    await act(async () => { await new Promise<void>(resolve => requestAnimationFrame(() => resolve())); });
    expect(box.scrollTop).toBe(123);
  });

  it('周期律和年长切换后请求、年表及保存的设置保持一致', async () => {
    render(<TechniqueVisibility.Provider value><AstroPersianOriginalPanel chart={persianChart} /></TechniqueVisibility.Provider>);
    expect(await screen.findByRole('img', { name: '波斯向运双盘' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: '波斯向运参数' }));
    chooseSelectValue('波斯向运年弧口径', 'periodic');
    chooseSelectValue('波斯向运年长', 'hellenistic');
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ method: 'persianchart', params: expect.objectContaining({ rateKey: 'periodic', persianYear: 'hellenistic' }) })));
    expect(JSON.parse(localStorage.getItem('horosa.direction.settings.v1') || '{}').values).toMatchObject({ persianRateKey: 'periodic', persianYear: 'hellenistic' });
  });
});

describe('波斯向运右栏设置与保底展示', () => {
  beforeEach(() => { localStorage.clear(); __resetTechniqueSnapshots(); vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-11-01T00:30:00Z')); rpc.mockReset().mockResolvedValue(persianResponse(10, 36)); });
  afterEach(() => vi.useRealTimers());

  it('时间和设置在右栏，日期分项只在弹层出现且沿用本命时区和分钟精度', async () => {
    render(<AstroPersianOriginalPanel chart={persianChart} />);
    const side = screen.getByRole('region', { name: '波斯向运设置与结果' });
    expect(within(side).getByText('口径说明')).toBeInTheDocument();
    expect(within(side).queryByLabelText('波斯向运目标年份')).toBeNull();
    expect(await within(side).findByRole('table', { name: '波斯向运邻近应期表' })).toBeInTheDocument();
    expect(within(side).getByRole('table', { name: '波斯向运应期年表' })).toBeInTheDocument();
    fireEvent.click(within(side).getByRole('button', { name: '波斯向运时间选择' }));
    const editor = screen.getByRole('dialog', { name: '波斯向运时间编辑器' });
    expect(within(editor).queryByLabelText('时区')).toBeNull();
    expect(within(editor).queryByLabelText('秒')).toBeNull();
    fireEvent.change(within(editor).getByLabelText('年份'), { target: { value: '2030' } });
    fireEvent.blur(within(editor).getByLabelText('年份'));
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ method: 'persianchart', params: expect.objectContaining({ datetime: expect.stringMatching(/^2030-.* \d\d:\d\d$/), dirZone: '+08:00' }) })));
  });

  it('同一本命重算保留上一对盘并停用旧快照，换人后隐藏旧结果并忽略迟到响应', async () => {
    let finish!: (value: unknown) => void;
    rpc.mockResolvedValueOnce(persianResponse(10, 36)).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })).mockImplementationOnce(() => new Promise(() => {}));
    const view = render(<AstroPersianOriginalPanel chart={persianChart} />);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('persiandirected', persianChart)).not.toBeNull());
    const oldText = screen.getByTestId('persian-wheel').textContent;
    chooseSelectValue('波斯向运方向', 'converse');
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('status')).toHaveTextContent('更新中');
    expect(screen.getByTestId('persian-wheel')).toHaveTextContent(oldText!);
    expect(resolveTechniqueSnapshotForChart('persiandirected', persianChart)).toBeNull();
    const other = { ...persianChart, params: { ...persianChart.params, date: '1991/02/03' } };
    view.rerender(<AstroPersianOriginalPanel chart={other} />);
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(3));
    expect(screen.queryByTestId('persian-wheel')).toBeNull();
    await act(async () => { finish(persianResponse(11, 37)); await Promise.resolve(); });
    expect(screen.queryByTestId('persian-wheel')).toBeNull();
    expect(resolveTechniqueSnapshotForChart('persiandirected', other)).toBeNull();
  });

  it('同一本命重算失败时保留旧盘并显示重试提示', async () => {
    rpc.mockResolvedValueOnce(persianResponse(10, 36)).mockRejectedValueOnce(new Error('暂时不可用'));
    render(<AstroPersianOriginalPanel chart={persianChart} />);
    await screen.findByTestId('persian-wheel');
    chooseSelectValue('波斯向运年弧口径', 'naibod');
    expect(await screen.findByRole('alert')).toHaveTextContent('显示上一次结果');
    expect(screen.getByTestId('persian-wheel')).toBeInTheDocument();
    expect(resolveTechniqueSnapshotForChart('persiandirected', persianChart)).toBeNull();
  });

  it('失败后切换参数再切回，新的请求显示加载状态而不是旧错误', async () => {
    rpc.mockRejectedValueOnce(new Error('上次失败')).mockImplementationOnce(() => new Promise(() => {})).mockImplementationOnce(() => new Promise(() => {}));
    render(<AstroPersianOriginalPanel chart={persianChart} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('上次失败');
    chooseSelectValue('波斯向运年弧口径', 'naibod');
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(2));
    chooseSelectValue('波斯向运年弧口径', 'persian');
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(3));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('正在计算波斯向运盘');
  });
});

describe('行星弧桌面交互与保底展示', () => {
  const houses = Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: i * 30 }));
  const chart = {
    params: { date: '1990/01/01', time: '12:00:00', zone: '+08:00', lat: '30n00', lon: '120e00' },
    result: { chart: { objects: [{ id: 'Sun', lon: 10 }, { id: 'Moon', lon: 70 }], houses }, lots: [] },
  };
  const result = {
    date: '2026-01-01 12:00:00', arcSource: 'Moon',
    chart: { objects: [{ id: 'Sun', lon: 20 }, { id: 'Moon', lon: 80 }], aspects: [{ directId: 'Sun', objects: [{ natalId: 'Moon', aspect: 90, delta: 0.125 }] }] },
    natalChart: { chart: chart.result.chart }, lots: [],
  };
  beforeEach(() => { localStorage.clear(); rpc.mockReset().mockResolvedValue(result); });

  it('桌面显示时间、设置和真实相位表，分项日期在时间弹层内即时生效', async () => {
    render(<AstroPlanetaryArcNativePanel chart={chart} />);
    const side = screen.getByLabelText('行星弧向运');
    expect(within(side).getByRole('heading', { name: '行星弧' })).toBeInTheDocument();
    expect(screen.queryByLabelText('行星弧目标年份')).toBeNull();
    const table = await within(side).findByRole('table', { name: '行星弧向运对本命相位' });
    expect(table).toHaveTextContent('太阳');
    expect(table).toHaveTextContent('月亮');
    expect(table).toHaveTextContent('0.125');
    fireEvent.click(within(side).getByRole('button', { name: '行星弧时间选择' }));
    const year = within(screen.getByRole('dialog', { name: '行星弧时间编辑器' })).getByLabelText('年份');
    fireEvent.change(year, { target: { value: '2030' } }); fireEvent.blur(year);
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ method: 'planetary_arc', params: expect.objectContaining({ targetDate: expect.stringMatching(/^2030-/) }) })));
  });

  it('同一本命重算或失败时标明旧结果，重试成功后显示新相位', async () => {
    let reject!: (reason: Error) => void;
    rpc.mockResolvedValueOnce(result).mockImplementationOnce(() => new Promise((_, fail) => { reject = fail; }));
    render(<AstroPlanetaryArcNativePanel chart={chart} />);
    await screen.findByRole('table', { name: '行星弧向运对本命相位' });
    chooseSelectValue('弧源天体', 'Mars');
    expect(screen.getByRole('status')).toHaveTextContent('更新中');
    expect(screen.getByRole('table', { name: '行星弧向运对本命相位' })).toHaveTextContent('0.125');
    await act(async () => reject(new Error('请求失败')));
    expect(screen.getByRole('alert')).toHaveTextContent('请求失败');
    expect(screen.getByRole('alert')).toHaveTextContent('上次结果');
    rpc.mockResolvedValueOnce({ ...result, arcSource: 'Mars', chart: { ...result.chart, aspects: [{ directId: 'Sun', objects: [{ natalId: 'Moon', aspect: 90, delta: 0.5 }] }] } });
    fireEvent.click(screen.getByRole('button', { name: '确定' }));
    expect(screen.queryByRole('alert')).toBeNull();
    await waitFor(() => expect(screen.getByRole('table', { name: '行星弧向运对本命相位' })).toHaveTextContent('0.500'));
  });

  it('切换本命立即隐藏旧盘与旧相位，迟到请求不能覆盖新结果', async () => {
    let finishOld!: (value: typeof result) => void;
    rpc.mockResolvedValueOnce(result).mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve; }));
    const view = render(<AstroPlanetaryArcNativePanel chart={chart} />);
    await screen.findByRole('table', { name: '行星弧向运对本命相位' });
    chooseSelectValue('弧源天体', 'Mars');
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(2));
    const next = { ...chart, params: { ...chart.params, date: '1991/01/01' } };
    rpc.mockResolvedValueOnce({ ...result, chart: { ...result.chart, aspects: [{ directId: 'Sun', objects: [{ natalId: 'Moon', aspect: 90, delta: 0.75 }] }] } });
    view.rerender(<AstroPlanetaryArcNativePanel chart={next} />);
    expect(screen.queryByRole('table', { name: '行星弧向运对本命相位' })).toBeNull();
    await waitFor(() => expect(screen.getByRole('table', { name: '行星弧向运对本命相位' })).toHaveTextContent('0.750'));
    await act(async () => finishOld(result));
    expect(screen.getByRole('table', { name: '行星弧向运对本命相位' })).toHaveTextContent('0.750');
  });

  it('触发按钮保留焦点时可用 Escape 关闭时间弹层', () => {
    render(<AstroPlanetaryArcNativePanel chart={chart} />);
    const trigger = screen.getByRole('button', { name: '行星弧时间选择' });
    trigger.focus(); fireEvent.click(trigger);
    expect(screen.getByRole('dialog', { name: '行星弧时间编辑器' })).toBeInTheDocument();
    fireEvent.keyDown(trigger, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: '行星弧时间编辑器' })).toBeNull();
    expect(trigger).toHaveFocus();
  });
});
