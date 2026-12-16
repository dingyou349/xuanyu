import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { chooseSelectValue } from './helpers/select';
import { AstroSolarLunarReturnOriginalPanel, type ReturnPanelSession } from '../src/direction/AstroSolarLunarReturnOriginalPanel';
import { AstroReturnTimelineOriginalPanel } from '../src/direction/AstroReturnTimelineOriginalPanel';

const { rpc, invalidate } = vi.hoisted(() => ({ rpc: vi.fn(), invalidate: vi.fn() }));
vi.mock('../src/direction/astroPredictiveNativeRpc', () => ({ invokeAstroPredictiveNative: rpc }));
vi.mock('../src/ai/techniqueSnapshots', () => ({ saveTechniqueSnapshot: vi.fn(), invalidateTechniqueSnapshot: invalidate }));
vi.mock('../src/renderers/astro/AstroWheel', () => ({ AstroWheel: ({ chartData }: any) => <div role="img" aria-label="返照星盘" data-testid="return-wheel">{chartData?.result?.chart?.objects?.[0]?.lon}</div> }));
vi.mock('../src/direction/AstroReturnComparisonWheel', () => ({ AstroReturnComparisonWheel: () => <div role="img" aria-label="返照对比盘">返照对比盘</div>, returnComparisonSource: () => ({ objects: [] }) }));
vi.mock('../src/direction/ReturnMobilePositions', () => ({ ReturnMobilePositions: () => null }));

const BASE_PARAMS = { date: '1990/01/01', time: '12:00:00', zone: '+08:00', lat: '30n00', lon: '120e00' };
const natal = { kind: 'astrology', params: BASE_PARAMS, result: { chart: { objects: [{ id: 'Sun', lon: 280 }, { id: 'Moon', lon: 320 }], houses: [] } } };
const makeResult = (lon = 281, delta = 0.125) => ({
  date: '2026-01-01 12:00:00', pos: { lat: 30, lon: 120 },
  chart: { objects: [{ id: 'Sun', lon }], aspects: [{ directId: 'Sun', objects: [{ natalId: 'Moon', aspect: 90, delta }] }] },
  dirParams: { date: '2026-01-01', time: '12:00:00', zone: '+08:00' }, dirChart: { chart: { objects: [{ id: 'Sun', lon }], houses: [] }, lots: [] },
});
afterEach(() => vi.unstubAllGlobals());

describe('direction-return-mobile-v3132', () => {
  beforeEach(() => {
    localStorage.clear(); sessionStorage.clear();
    vi.stubGlobal('matchMedia', (q: string) => ({ media: q, matches: q === '(max-width: 767px)', addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn() }));
    rpc.mockReset().mockResolvedValue({ ...makeResult(), secLuneReturn: makeResult(282) });
  });

  it.each([['solar', '太阳返照'], ['lunar', '月亮返照']] as const)('%s 手机先显示星盘，参数与相位抽屉保留盘式', async (type, name) => {
    render(<AstroSolarLunarReturnOriginalPanel type={type} chart={natal} />);
    expect(await screen.findByRole('img', { name: '返照星盘' })).toHaveTextContent('281');
    expect(screen.queryByRole('combobox', { name: '返照显示' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: `${name}参数` }));
    const settings = screen.getByRole('dialog', { name: `${name}参数` });
    chooseSelectValue('返照显示', type === 'lunar' ? 'secsinglechart' : 'doublechart');
    fireEvent.click(within(settings).getByRole('button', { name: '关闭' }));
    if (type === 'lunar') expect(screen.getByRole('img', { name: '返照星盘' })).toHaveTextContent('282');
    else expect(screen.getByRole('img', { name: '返照对比盘' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: `${name}相位` }));
    const details = screen.getByRole('dialog', { name: `${name}相位` });
    expect(within(details).getByRole('table', { name: '真实返照本命相位' })).toHaveTextContent('0.125');
    expect(within(details).getByRole('table', { name: '原生返照星体黄经表' })).toBeVisible();
    fireEvent.click(within(details).getByRole('button', { name: '关闭' }));
    fireEvent.click(screen.getByRole('button', { name: `${name}参数` }));
    expect(screen.getByRole('combobox', { name: '返照显示' })).toHaveAttribute('data-value', type === 'lunar' ? 'secsinglechart' : 'doublechart');
  });
  it('手机重算失败时关闭抽屉仍显示错误和旧盘', async () => {
    let reject!: (reason: Error) => void;
    rpc.mockResolvedValueOnce(makeResult()).mockImplementationOnce(() => new Promise((_, fail) => { reject = fail; }));
    render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={natal} />);
    await screen.findByRole('img', { name: '返照星盘' });
    fireEvent.click(screen.getByRole('button', { name: '太阳返照参数' }));
    chooseSelectValue('返照相位容许度', '2');
    await act(async () => reject(new Error('返照计算失败')));
    fireEvent.click(within(screen.getByRole('dialog', { name: '太阳返照参数' })).getByRole('button', { name: '关闭' }));
    expect(screen.getByRole('alert')).toHaveTextContent('返照计算失败');
    expect(screen.getByRole('alert')).toHaveTextContent('上次结果');
    expect(screen.getByRole('img', { name: '返照星盘' })).toHaveTextContent('281');
  });
  it('重新进入同一命盘时保留选择的返照年份，不把该年份带给其他命盘', async () => {
    let saved: ReturnPanelSession | undefined;
    const view = render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={natal} onSessionChange={v => { saved = v; }} />);
    await screen.findByRole('img', { name: '返照星盘' });
    fireEvent.click(screen.getByRole('button', { name: '太阳返照参数' }));
    fireEvent.click(screen.getByRole('button', { name: '太阳返照时间选择' }));
    const year = within(screen.getByRole('dialog', { name: '太阳返照时间编辑器' })).getByLabelText('年份');
    fireEvent.change(year, { target: { value: '2030' } }); fireEvent.blur(year);
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ targetDate: expect.stringMatching(/^2030\//) }) })));
    view.unmount();
    const next = render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={natal} savedSession={saved} />);
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ targetDate: expect.stringMatching(/^2030\//) }) })));
    next.unmount();
    render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={{ ...natal, params: { ...BASE_PARAMS, date: '1991/02/03' } }} savedSession={saved} />);
    await waitFor(() => expect(rpc.mock.lastCall?.[1]?.params.targetDate).not.toMatch(/^2030\//));
  });
});

describe('direction-return-parity', () => {
  const response = (year: number, count: number) => ({ rows: Array.from({ length: count }, (_, i) => ({ year: year + i, solarReturn: { datetime: `${year + i}-01-01 10:00:00` }, lunarReturn: { datetime: `${year + i}-01-15 10:00:00` }, solarAsc: { id: 'Asc', lon: 7.23 }, lunarAsc: { id: 'Asc', lon: 52.83 } })) });
  beforeEach(() => { rpc.mockReset().mockImplementation(async (_ep, args) => response(args.params.startYear, args.params.count)); });

  it('按命盘时区的当前年份自动生成，格式为十进制度', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true }); vi.setSystemTime(new Date('2025-12-31T18:00:00Z'));
    try {
      render(<AstroReturnTimelineOriginalPanel chart={{ params: BASE_PARAMS }} />);
      await screen.findByRole('table', { name: '太阳月亮返照时间轴' });
      expect(rpc).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ startYear: 2026, count: 12 }) }));
      expect(screen.getAllByText('牡羊 7.23°').length).toBe(12);
      expect(screen.getByRole('heading', { name: /回归轴/ })).toBeTruthy();
      expect(screen.queryByRole('button', { name: '生成时间轴' })).toBeNull();
    } finally { vi.useRealTimers(); }
  });
  it('换盘和输入变更期间，旧请求晚回不能覆盖新结果', async () => {
    const pending: Array<{ year: number, resolve: (x: any) => void }> = [];
    rpc.mockImplementation((_ep, args) => new Promise(resolve => pending.push({ year: args.params.startYear, resolve })));
    render(<AstroReturnTimelineOriginalPanel chart={{ params: BASE_PARAMS }} />);
    await waitFor(() => expect(pending.length).toBe(1));
    fireEvent.change(screen.getByLabelText('回归轴起始年'), { target: { value: '2024' } });
    await waitFor(() => expect(pending.length).toBe(2));
    pending[1].resolve(response(2024, 12)); await screen.findByText('2024-01-01 10:00:00');
    pending[0].resolve(response(pending[0].year, 12));
    await waitFor(() => expect(screen.getByText('2024-01-01 10:00:00')).toBeTruthy());
  });
});

describe('direction-return-side-v3132', () => {
  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); rpc.mockReset().mockResolvedValue({ ...makeResult(), secLuneReturn: makeResult(282, 0.25) }); invalidate.mockClear(); });

  it.each([['solar', '太阳返照'], ['lunar', '月亮返照']] as const)('%s 返照右栏显示真实相位和对应盘式', async (type, name) => {
    render(<AstroSolarLunarReturnOriginalPanel type={type} chart={natal} />);
    const side = screen.getByRole('region', { name: `${name}设置与相位` });
    expect(within(side).getByRole('heading', { name })).toBeInTheDocument();
    expect(screen.queryByLabelText('返照分项日期')).toBeNull();
    expect(within(side).getByRole('button', { name: `${name}时间选择` }).textContent).toMatch(type === 'solar' ? /\d{4} 年/ : /\d{4}-\d{2}/);
    const table = await within(side).findByRole('table', { name: '真实返照本命相位' });
    expect(table).toHaveTextContent('太阳'); expect(table).toHaveTextContent('月亮'); expect(table).toHaveTextContent('0.125');
    const view = within(side).getByRole('combobox', { name: '返照显示' }), inverse = within(side).getByLabelText('双盘内外圈');
    expect(view).toHaveAttribute('data-value', 'singlechart'); expect(inverse).toBeDisabled();
    chooseSelectValue('返照显示', 'doublechart');
    expect(inverse).toBeEnabled(); expect(screen.getByText('返照对比盘')).toBeInTheDocument();
    if (type === 'lunar') {
      chooseSelectValue('返照显示', 'secdoublechart');
      expect(inverse).toBeEnabled(); expect(screen.getByText('返照对比盘')).toBeInTheDocument();
      chooseSelectValue('返照显示', 'secsinglechart');
      expect(inverse).toBeDisabled(); expect(screen.getByTestId('return-wheel')).toHaveTextContent('282');
    }
  });
  it.each([['solar', '太阳返照'], ['lunar', '月亮返照']] as const)('%s 返照时间弹层保留时区与所需日期精度', async (type, name) => {
    render(<AstroSolarLunarReturnOriginalPanel type={type} chart={natal} />);
    await screen.findByRole('table', { name: '真实返照本命相位' });
    fireEvent.click(screen.getByRole('button', { name: `${name}时间选择` }));
    const editor = screen.getByRole('dialog', { name: `${name}时间编辑器` });
    expect(within(editor).getByRole('combobox', { name: '时区' })).toBeInTheDocument();
    expect(within(editor).queryByRole('combobox', { name: '日期' })).toBeNull();
    expect(within(editor).queryByRole('combobox', { name: '小时' })).toBeNull();
    if (type === 'solar') expect(within(editor).queryByRole('combobox', { name: '月份' })).toBeNull();
    else expect(within(editor).getByRole('combobox', { name: '月份' })).toBeInTheDocument();
    const year = within(editor).getByLabelText('年份');
    fireEvent.change(year, { target: { value: '2030' } }); fireEvent.blur(year);
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ method: 'solar_lunar_return', params: expect.objectContaining({ returnType: type, targetDate: expect.stringMatching(/^2030\//), returnZone: '+08:00' }) })));
  });
  it('同一命主设置重算保留并标明旧返照，换命主时隐藏且忽略迟到结果', async () => {
    let finish!: (value: ReturnType<typeof makeResult>) => void;
    rpc.mockResolvedValueOnce(makeResult()).mockImplementationOnce(() => new Promise(r => { finish = r; }));
    const view = render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={natal} />);
    await screen.findByRole('table', { name: '真实返照本命相位' });
    view.rerender(<AstroSolarLunarReturnOriginalPanel type="solar" chart={{ ...natal, params: { ...BASE_PARAMS, hsys: 1 } }} />);
    expect(screen.getByRole('status')).toHaveTextContent('更新中');
    expect(screen.getByRole('table', { name: '真实返照本命相位' })).toHaveTextContent('0.125');
    expect(invalidate).toHaveBeenCalled();
    rpc.mockResolvedValueOnce(makeResult(290, 0.75));
    view.rerender(<AstroSolarLunarReturnOriginalPanel type="solar" chart={{ ...natal, params: { ...BASE_PARAMS, date: '1991/02/03' } }} />);
    expect(screen.queryByRole('table', { name: '真实返照本命相位' })).toBeNull();
    await waitFor(() => expect(screen.getByRole('table', { name: '真实返照本命相位' })).toHaveTextContent('0.750'));
    await act(async () => finish(makeResult()));
    expect(screen.getByRole('table', { name: '真实返照本命相位' })).toHaveTextContent('0.750');
  });
});
