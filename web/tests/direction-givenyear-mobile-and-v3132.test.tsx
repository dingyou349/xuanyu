import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { chooseSelectValue } from './helpers/select';
import { AstroGivenYearOriginalPanel, type GivenYearSession } from '../src/direction/AstroGivenYearOriginalPanel';

const rpc = vi.hoisted(() => vi.fn());
const invalidate = vi.hoisted(() => vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc', () => ({ invokeAstroPredictiveNative: rpc }));
vi.mock('../src/ai/techniqueSnapshots', () => ({ saveTechniqueSnapshot: vi.fn(), invalidateTechniqueSnapshot: invalidate }));
vi.mock('../src/renderers/astro/AstroWheel', () => ({ AstroWheel: () => <div role="img" aria-label="流年单盘">单盘</div> }));
vi.mock('../src/direction/AstroReturnComparisonWheel', () => ({ AstroReturnComparisonWheel: () => <div role="img" aria-label="流年对比盘">对比轮盘</div> }));
vi.mock('../src/direction/ReturnMobilePositions', () => ({ ReturnMobilePositions: () => null }));

const chart = { kind: 'astrology', params: { date: '1990/01/01', time: '12:00:00', zone: '+08:00', lat: '30n00', lon: '120e00' }, result: { chart: { objects: [{ id: 'Sun', lon: 280 }, { id: 'Moon', lon: 320 }], houses: [] } } };
const makeResult = (delta = 0.125) => ({
  date: '2026-01-01 12:00:00', pos: { lat: 30, lon: 120 },
  chart: { objects: [{ id: 'Sun', lon: 281 }], aspects: [{ directId: 'Sun', objects: [{ natalId: 'Moon', aspect: 90, delta }] }] },
  dirParams: { zone: '+08:00' }, dirChart: { chart: { objects: [{ id: 'Sun', lon: 281 }], houses: [] }, lots: [] },
});

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  rpc.mockReset().mockResolvedValue(makeResult());
  invalidate.mockClear();
});
afterEach(() => vi.unstubAllGlobals());

describe('流年法移动端', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      media: query, matches: query === '(max-width: 767px)',
      addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(),
    }));
  });

  it('手机先显示对比盘，设置和相位抽屉保留所选盘式', async () => {
    render(<AstroGivenYearOriginalPanel chart={chart} />);
    expect(await screen.findByRole('img', { name: '流年对比盘' })).toBeVisible();
    expect(screen.queryByRole('combobox', { name: '流年显示' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '流年法参数' }));
    const settings = screen.getByRole('dialog', { name: '流年法参数' });
    chooseSelectValue('流年显示', 'singlechart');
    fireEvent.click(within(settings).getByRole('button', { name: '关闭' }));
    expect(screen.getByRole('img', { name: '流年单盘' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: '流年法相位' }));
    const details = screen.getByRole('dialog', { name: '流年法相位' });
    expect(within(details).getByRole('table', { name: '流年本命相位' })).toHaveTextContent('0.125');
    fireEvent.click(within(details).getByRole('button', { name: '关闭' }));
    fireEvent.click(screen.getByRole('button', { name: '流年法参数' }));
    expect(screen.getByRole('combobox', { name: '流年显示' })).toHaveAttribute('data-value', 'singlechart');
  });

  it('手机重算失败后关闭抽屉仍提示错误并保留旧盘', async () => {
    let reject!: (reason: Error) => void;
    rpc.mockResolvedValueOnce(makeResult()).mockImplementationOnce(() => new Promise((_, fail) => { reject = fail; }));
    render(<AstroGivenYearOriginalPanel chart={chart} />);
    await screen.findByRole('img', { name: '流年对比盘' });
    fireEvent.click(screen.getByRole('button', { name: '流年法参数' }));
    chooseSelectValue('流年相位容许度', '2');
    await act(async () => reject(new Error('流年计算失败')));
    fireEvent.click(within(screen.getByRole('dialog', { name: '流年法参数' })).getByRole('button', { name: '关闭' }));
    expect(screen.getByRole('alert')).toHaveTextContent('流年计算失败');
    expect(screen.getByRole('alert')).toHaveTextContent('上次结果');
    expect(screen.getByRole('img', { name: '流年对比盘' })).toBeVisible();
  });

  it('返回同一命盘恢复时间，不把时间带到另一命盘', async () => {
    let saved: GivenYearSession | undefined;
    const view = render(<AstroGivenYearOriginalPanel chart={chart} onSessionChange={value => { saved = value; }} />);
    await screen.findByRole('img', { name: '流年对比盘' });
    const timebar = screen.getByRole('region', { name: '流年时间条' });
    expect(screen.getByRole('img', { name: '流年对比盘' }).compareDocumentPosition(timebar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(timebar).getByText('时区 +08:00')).toBeVisible();
    fireEvent.click(within(timebar).getByRole('button', { name: '流年时间选择' }));
    const year = within(screen.getByRole('dialog', { name: '流年时间编辑器' })).getByLabelText('年份');
    fireEvent.change(year, { target: { value: '2030' } }); fireEvent.blur(year);
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ datetime: expect.stringMatching(/^2030-/) }) })));
    view.unmount();
    const next = render(<AstroGivenYearOriginalPanel chart={chart} savedSession={saved} />);
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ datetime: expect.stringMatching(/^2030-/) }) })));
    next.unmount();
    const other = { ...chart, params: { ...chart.params, date: '1991/02/03' } };
    render(<AstroGivenYearOriginalPanel chart={other} savedSession={saved} />);
    await waitFor(() => expect(rpc.mock.lastCall?.[1]?.params.datetime).not.toMatch(/^2030-/));
  });
});

describe('流年法桌面与会话隔离', () => {
  it('流年盘下独立呈现时间，右栏保留盘式和真实返回的相位', async () => {
    render(<AstroGivenYearOriginalPanel chart={chart} />);
    const side = screen.getByRole('region', { name: '流年设置与相位' });
    expect(within(side).getByRole('heading', { name: '流年法' })).toBeInTheDocument();
    expect(screen.queryByLabelText('流年纪元年份')).toBeNull();
    const table = await within(side).findByRole('table', { name: '流年本命相位' });
    const timebar = screen.getByRole('region', { name: '流年时间条' });
    expect(screen.getByText('对比轮盘').compareDocumentPosition(timebar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(timebar).getByRole('button', { name: '流年时间选择' })).toBeVisible();
    expect(within(side).queryByRole('button', { name: '流年时间选择' })).toBeNull();
    expect(table).toHaveTextContent('太阳'); expect(table).toHaveTextContent('月亮'); expect(table).toHaveTextContent('0.125');
    const view = within(side).getByRole('combobox', { name: '流年显示' });
    const inverse = within(side).getByRole('combobox', { name: '流年双盘内外圈' });
    expect(view).toHaveAttribute('data-value', 'doublechart'); expect(inverse).toBeEnabled();
    chooseSelectValue('流年显示', 'singlechart');
    expect(inverse).toBeDisabled(); expect(screen.getByText('单盘')).toBeInTheDocument();
    chooseSelectValue('流年显示', 'doublechart');
    expect(inverse).toBeEnabled(); expect(screen.getByText('对比轮盘')).toBeInTheDocument();
  });

  it('时间弹层的年份修改按当前时区立即重新计算', async () => {
    render(<AstroGivenYearOriginalPanel chart={chart} />);
    await screen.findByRole('table', { name: '流年本命相位' });
    fireEvent.click(screen.getByRole('button', { name: '流年时间选择' }));
    const editor = screen.getByRole('dialog', { name: '流年时间编辑器' });
    const year = within(editor).getByLabelText('年份');
    fireEvent.change(year, { target: { value: '2030' } }); fireEvent.blur(year);
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({
      method: 'transits', params: expect.objectContaining({ datetime: expect.stringMatching(/^2030-/), dirZone: '+08:00' }),
    })));
  });

  it('同一命主换计算口径保留并标明旧盘，换命主立即隐藏并忽略迟到响应', async () => {
    let finish!: (value: ReturnType<typeof makeResult>) => void;
    rpc.mockResolvedValueOnce(makeResult()).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const view = render(<AstroGivenYearOriginalPanel chart={chart} />);
    await screen.findByRole('table', { name: '流年本命相位' });
    const revised = { ...chart, params: { ...chart.params, hsys: 1 } };
    view.rerender(<AstroGivenYearOriginalPanel chart={revised} />);
    expect(screen.getByRole('status')).toHaveTextContent('更新中');
    expect(screen.getByRole('table', { name: '流年本命相位' })).toHaveTextContent('0.125');
    expect(invalidate).toHaveBeenCalled();
    const other = { ...chart, params: { ...chart.params, date: '1991/02/03' } };
    rpc.mockResolvedValueOnce(makeResult(0.75));
    view.rerender(<AstroGivenYearOriginalPanel chart={other} />);
    expect(screen.queryByRole('table', { name: '流年本命相位' })).toBeNull();
    await waitFor(() => expect(screen.getByRole('table', { name: '流年本命相位' })).toHaveTextContent('0.750'));
    await act(async () => finish(makeResult()));
    expect(screen.getByRole('table', { name: '流年本命相位' })).toHaveTextContent('0.750');
  });
});
