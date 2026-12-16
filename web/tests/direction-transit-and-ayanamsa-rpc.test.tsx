import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { distributionsV313 as oracle } from './fixtures/v313-fixtures';
import { TestDirectionBoard as AstroDirectBoard } from './support/directionRadixFixture';
import { chooseSelectOption, chooseSelectValue } from './helpers/select';
import { openTimedEditor, closeTimedEditor, setTimedPart } from './helpers/timedPredictive';
import { buildVerifiedAstroRadix } from '../src/renderers/astro/astroOriginalRadixParams';
import { AstroTermDistributionsPanel } from '../src/direction/AstroTermDistributionsPanel';
import { AstroPrimaryDirectionTable } from '../src/direction/AstroPrimaryDirectionTable';
import { AstroProfectionOriginalPanel } from '../src/direction/AstroProfectionOriginalPanel';
import { AstroPersianOriginalPanel } from '../src/direction/AstroPersianOriginalPanel';
import { ChartDisplayOptions } from '../src/renderers/astroSettings/ChartDisplayOptions';
import { classicalGlobalValue, setClassicalChartGlobal } from '../src/renderers/astroClassical/classicalChartGlobals.js';
import { __resetTechniqueSnapshots, resolveTechniqueSnapshotForChart } from '../src/ai/techniqueSnapshots';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc', () => ({ invokeAstroPredictiveNative: rpc }));

const houses = Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: i * 30 }));
const objects = [{ id: 'Sun', lon: 10 }, { id: 'Moon', lon: 70 }];
const timedChart = { params: { date: '1990/01/01', time: '12:00:00', zone: '+08:00', lat: '30n00', lon: '120e00' }, result: { chart: { objects, houses }, lots: [] } };
const requestedParams = (method: string) => rpc.mock.calls.filter(call => call[1].method === method).at(-1)?.[1].params;

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); __resetTechniqueSnapshots(); rpc.mockReset(); });
afterEach(() => {
  cleanup();
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1024 });
  setClassicalChartGlobal('transitOrb', 1);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('legacy natal ayanamsa source', () => {
  const birth = { date: '1990/05/18', time: '10:00:00', zone: '+08:00', lat: '30n15', lon: '120e10', hsys: 1, zodiacal: 1 };
  const legacy = (extra: Record<string, any> = {}) => ({
    params: { ...birth, ...extra },
    result: {
      params: { zodiacal: 1, siderealAyanamsa: 'raman' },
      chart: { objects: [{ id: 'Asc', lon: 102.64863236224981 }, { id: 'Sun', lon: 34.60624697611036 }, { id: 'Moon', lon: 307.77757225273507 }] },
    },
  });
  beforeEach(() => {
    rpc.mockImplementation(async (_endpoint, payload) => ({ ...oracle.cases[0].result, distSettings: { ...oracle.cases[0].result.distSettings, ...payload.params } }));
  });

  it.each([
    ['source alias, canonical override', { ayanamsa: 'raman' }, { siderealAyanamsa: 'lahiri' }],
    ['source alias, alias override', { ayanamsa: 'raman' }, { ayanamsa: 'lahiri' }],
    ['nested source and override', { options: { ayanamsa: 'raman' } }, { options: { ayanamsa: 'lahiri' } }],
    ['canonical source, alias override', { siderealAyanamsa: 'raman' }, { ayanamsa: 'lahiri' }],
    ['omitted source defaults to Lahiri', {}, { siderealAyanamsa: 'raman' }],
  ])('rejects changed sidereal source: %s', (_name, source, override) => {
    const out = buildVerifiedAstroRadix(legacy(source), override);
    expect(out.hasBirth).toBe(false);
    expect(out.reason).toContain('岁差制');
  });

  it('passes the saved alias through as the effective native setting', () => {
    const out = buildVerifiedAstroRadix(legacy({ ayanamsa: 'raman' }));
    expect(out.hasBirth).toBe(true);
    expect(out.params.siderealAyanamsa).toBe('raman');
  });

  it('accepts equivalent names and respects canonical field precedence', () => {
    expect(buildVerifiedAstroRadix(legacy({ ayanamsa: 'chitrapaksha' }), { siderealAyanamsa: 'lahiri' }).hasBirth).toBe(true);
    const priority = buildVerifiedAstroRadix(legacy({ ayanamsa: 'raman', options: { siderealAyanamsa: 'lahiri' } }));
    expect(priority.hasBirth).toBe(true);
    expect(priority.params.siderealAyanamsa).toBe('lahiri');
  });

  it('uses the legacy field when an explicitly empty canonical field masks its nested value', () => {
    const chart = legacy({ siderealAyanamsa: '', ayanamsa: 'raman', options: { siderealAyanamsa: 'lahiri' } });
    const out = buildVerifiedAstroRadix(chart);
    expect(out.hasBirth).toBe(true);
    expect(out.params.siderealAyanamsa).toBe('raman');
    expect(buildVerifiedAstroRadix(chart, { ayanamsa: 'lahiri' }).hasBirth).toBe(false);
  });

  it('requires complete custom settings and rejects a nested custom-angle change', () => {
    expect(buildVerifiedAstroRadix(legacy({ ayanamsa: 'user' })).hasBirth).toBe(false);
    const source = { options: { ayanamsa: 'user', userAyanT0: 2451545, userAyanDeg: 24.5 } };
    const same = buildVerifiedAstroRadix(legacy(source));
    expect(same.hasBirth).toBe(true);
    expect(same.params).toMatchObject({ siderealAyanamsa: 'user', userAyanT0: 2451545, userAyanDeg: 24.5 });
    expect(buildVerifiedAstroRadix(legacy(source), { options: { userAyanDeg: 25 } }).hasBirth).toBe(false);
  });

  it('blocks an initially conflicting distribution request before calling the backend', () => {
    render(<AstroTermDistributionsPanel chart={legacy({ ayanamsa: 'raman' })} chartParams={{ siderealAyanamsa: 'lahiri' }} />);
    expect(rpc).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent('本命岁差制');
  });

  it('compares result metadata with the native default when a null field masks nested settings', async () => {
    const source = legacy({ siderealAyanamsa: null, ayanamsa: 'raman', options: { siderealAyanamsa: 'raman' } });
    render(<AstroTermDistributionsPanel chart={{
      ...source,
      result: { params: { zodiacal: 1, siderealAyanamsa: 'lahiri' }, chart: { objects: [{ id: 'Asc', lon: 101.20233103699796 }, { id: 'Sun', lon: 33.15994565085852 }, { id: 'Moon', lon: 306.3312709274832 }] } },
    }} />);
    await screen.findByRole('table', { name: '界推运分配表' });
    expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ siderealAyanamsa: 'lahiri' }) }));
  });

  it('a changed request never mixes old natal positions with a new ayanamsa or retains its snapshot', async () => {
    const chart = legacy({ ayanamsa: 'raman' });
    const view = render(<AstroTermDistributionsPanel chart={chart} />);
    await screen.findByRole('table', { name: '界推运分配表' });
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('distributions', chart)?.content).toBeTruthy());
    expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ siderealAyanamsa: 'raman', asc: 102.64863236224981 }) }));
    const count = rpc.mock.calls.length;
    view.rerender(<AstroTermDistributionsPanel chart={chart} chartParams={{ siderealAyanamsa: 'lahiri' }} />);
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('本命岁差制'));
    expect(rpc).toHaveBeenCalledTimes(count);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('distributions', chart)).toBeNull());
  });
});

describe('主限法 3 档响应式纯表格重构（大屏/平板/手机）', () => {
  const params = { date: '1990/01/01', time: '12:00:00', zone: '+08:00', lat: '30n00', lon: '120e00' };
  const chart = { kind: 'astrology', params, result: { params: { ...params, birth: '1990-01-01 12:00:00' }, chart: { objects: [{ id: 'Sun', lon: 280, sign: 'Capricorn', signlon: 10 }], houses } } };
  const pdResponse = { pd: [[8.4, 'N_Sun_0', 'N_Mercury_0', 'Z', '1998-05-29 12:00:00'], [36.4, 'N_Venus_60', 'N_MC_0', 'Z', '2026-05-29 12:00:00']] };
  const setViewport = (width: number) => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: width });
    vi.stubGlobal('matchMedia', (query: string) => {
      const min = /\(min-width:\s*(\d+)px\)/.exec(query), max = /\(max-width:\s*(\d+)px\)/.exec(query);
      const matches = min && max ? width >= +min[1] && width <= +max[1] : min ? width >= +min[1] : max ? width <= +max[1] : false;
      return { media: query, matches, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn() };
    });
  };
  beforeEach(() => { rpc.mockImplementation(async (_e, args) => (args?.method === 'primary_direction' ? pdResponse : {})); });

  it('桌面宽屏 >=1440px：仅显示纯主限参数、快捷筛选与数据表格，不冗余嵌入时间轴或事件法盘', async () => {
    setViewport(1440);
    render(<AstroPrimaryDirectionTable chart={chart} chartParams={params} />);
    const tableRegion = await screen.findByRole('region', { name: '主限推运数据表格' });
    await within(tableRegion).findByText('1998-05-29 12:00:00');
    const workspace = tableRegion.closest('.xuanyu-pd-workspace') as HTMLElement;
    expect(workspace.classList.contains('is-wide-desktop')).toBe(true);
    expect(screen.queryByRole('region', { name: '主限真实事件生命时间轴' })).toBeNull();
    expect(screen.queryByRole('region', { name: '原生主限事件推进法盘' })).toBeNull();
    expect(screen.queryByLabelText('主限事件推进法盘分栏')).toBeNull();
    expect(within(tableRegion).queryByRole('button', { name: /查看第\d+条主限事件法盘/ })).toBeNull();
    const currentAgeBtn = workspace.querySelector('.age-jump-btn.is-current-age') as HTMLButtonElement;
    expect(currentAgeBtn).not.toBeNull();
    expect(currentAgeBtn.textContent).toMatch(/^今 \d+岁$/);
    expect(within(tableRegion).getByText('近今')).toBeInTheDocument();
  });

  it('平板 768-1023px：混合工具条无空白断层，默认数据表并可切换双列卡片流，无事件抽屉', async () => {
    setViewport(820);
    render(<AstroPrimaryDirectionTable chart={chart} chartParams={params} />);
    const tableRegion = await screen.findByRole('region', { name: '主限推运数据表格' });
    await within(tableRegion).findByText('1998-05-29 12:00:00');
    const workspace = tableRegion.closest('.xuanyu-pd-workspace') as HTMLElement;
    expect(workspace.classList.contains('is-tablet')).toBe(true);
    expect(workspace.querySelector('.mobile-pd-compact-ribbon.is-tablet')).not.toBeNull();
    expect(screen.queryByRole('region', { name: '主限真实事件生命时间轴' })).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: '卡片流' }));
    const cardsRegion = await screen.findByRole('region', { name: '主限推运事件流卡片' });
    expect(cardsRegion.classList.contains('is-two-col')).toBe(true);
    expect(within(cardsRegion).getAllByRole('article')).toHaveLength(2);
    expect(within(cardsRegion).queryByRole('button', { name: /选择第\d+条主限事件法盘/ })).toBeNull();
    expect(screen.queryByRole('dialog', { name: '主限事件推进法盘' })).toBeNull();
  });

  it('手机 <=767px：精简卡片去除占位杂讯与底部 Dock，支持直接切换粘滞数据表', async () => {
    setViewport(390);
    render(<AstroPrimaryDirectionTable chart={chart} chartParams={params} />);
    const cardsRegion = await screen.findByRole('region', { name: '主限推运事件流卡片' });
    await within(cardsRegion).findByText('1998-05-29 12:00:00');
    expect(within(cardsRegion).getAllByRole('article')).toHaveLength(2);
    expect(cardsRegion.textContent).not.toContain('行未给出坐标');
    expect(within(cardsRegion).queryByRole('button', { name: /选择第\d+条主限事件法盘/ })).toBeNull();
    expect(screen.queryByRole('button', { name: '主限法时间轴' })).toBeNull();
    expect(screen.queryByRole('button', { name: '主限法事件盘' })).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: '数据表' }));
    expect((await screen.findByRole('region', { name: '主限推运数据表格' })).classList.contains('mobile-visible')).toBe(true);
  });
});

describe('推运切页步长与容许度恢复', () => {
  const open = (title: string) => fireEvent.click(screen.getByTitle(title));
  const month = (name: string) => { openTimedEditor(name); const t = screen.getByRole('combobox', { name: '月份' }).textContent; closeTimedEditor(name); return t; };
  beforeEach(() => { rpc.mockReturnValue(new Promise(() => {})); setClassicalChartGlobal('transitOrb', 3); });

  it('恢复旧小限步长时继续按旧值推进，并在换成参考步长后只显示参考选项', async () => {
    const applied = { date: '2024-01-01', time: '12:00:00', zone: '+08:00', ad: 1, orb: 3, node: false, revision: 0 };
    render(<AstroProfectionOriginalPanel chart={timedChart} savedSession={{ ...applied, step: '5m' as const, applied, chart: timedChart, grain: 'y' as const, start: 'asc' as const }} />);
    expect(screen.getByRole('combobox', { name: '小限步长' })).toHaveAttribute('data-value', '5m');
    fireEvent.click(screen.getByRole('combobox', { name: '小限步长' }));
    expect(screen.getAllByRole('option').map(o => o.getAttribute('data-value'))).toEqual(['1y', '1mo', '1d', '1h', '4m', '5m']);
    fireEvent.keyDown(screen.getByRole('combobox', { name: '小限步长' }), { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: '小限向后一步' }));
    await waitFor(() => expect(requestedParams('profection')).toEqual(expect.objectContaining({ datetime: '2024-01-01 12:05:00' })));
    chooseSelectValue('小限步长', '4m');
    fireEvent.click(screen.getByRole('combobox', { name: '小限步长' }));
    expect(screen.getAllByRole('option').map(o => o.getAttribute('data-value'))).toEqual(['1y', '1mo', '1d', '1h', '4m']);
  });

  it('小限与太阳弧切页往返保留目标、步长及各自容许度，不受全局初值变化覆盖', async () => {
    render(<AstroDirectBoard chart={timedChart} />);
    open('希腊化一年一宫十二命限'); await screen.findByRole('button', { name: '小限时间选择' });
    setTimedPart('小限', '月份', 4); chooseSelectValue('小限步长', '1d'); chooseSelectValue('小限相位容许度', '2.5');
    open('太阳每日赤经弧统领群星'); await screen.findByRole('button', { name: '太阳弧时间选择' });
    setTimedPart('太阳弧', '月份', 5); chooseSelectValue('太阳弧步长', '1mo'); chooseSelectValue('太阳弧相位容许度', '4');
    act(() => setClassicalChartGlobal('transitOrb', 5));
    open('希腊化一年一宫十二命限');
    expect(month('小限')).toContain('4月'); expect(screen.getByRole('combobox', { name: '小限步长' })).toHaveAttribute('data-value', '1d');
    expect(screen.getByRole('combobox', { name: '小限相位容许度' })).toHaveAttribute('data-value', '2.5'); expect(requestedParams('profection').asporb).toBe(2.5);
    open('太阳每日赤经弧统领群星');
    expect(month('太阳弧')).toContain('5月'); expect(screen.getByRole('combobox', { name: '太阳弧步长' })).toHaveAttribute('data-value', '1mo');
    expect(screen.getByRole('combobox', { name: '太阳弧相位容许度' })).toHaveAttribute('data-value', '4'); expect(requestedParams('solar_arc').asporb).toBe(4);
  });

  it.each([['小限', '希腊化一年一宫十二命限', 'profection'], ['太阳弧', '太阳每日赤经弧统领群星', 'solar_arc']])('%s 切回页面时按本命时区重算并保留手动容许度', async (name, title, method) => {
    render(<AstroDirectBoard chart={timedChart} />); open(title);
    await screen.findByRole('button', { name: `${name}时间选择` });
    setTimedPart(name, '时区', '-05:00'); chooseSelectValue(`${name}相位容许度`, '2.5');
    expect(requestedParams(method).dirZone).toBe('-05:00');
    open('赤道与赤经半弧主限向运');
    await waitFor(() => expect(screen.queryByRole('button', { name: `${name}时间选择` })).not.toBeInTheDocument());
    open(title); await screen.findByRole('button', { name: `${name}时间选择` });
    openTimedEditor(name); expect(screen.getByRole('combobox', { name: '时区' })).toHaveTextContent('+08:00'); closeTimedEditor(name);
    expect(screen.getByRole('combobox', { name: `${name}相位容许度` })).toHaveAttribute('data-value', '2.5');
    expect(requestedParams(method)).toMatchObject({ dirZone: '+08:00', asporb: 2.5 });
  });
});

describe('推运共享行运容许度初值', () => {
  beforeEach(() => {
    setClassicalChartGlobal('transitOrb', 1);
    rpc.mockResolvedValue({ ageYears: 36, chart: { objects, aspects: [] }, natalChart: { chart: { objects, houses } }, rateKey: 'persian', direction: 'direct' });
  });

  it('四档共享初值可选择持久化，新开的波斯向运按所选值请求', async () => {
    const settings = render(<ChartDisplayOptions />);
    const group = screen.getByRole('radiogroup', { name: '行运相位容许度（推运族初值）' });
    for (const value of [1, 2, 3, 5]) {
      fireEvent.click(within(group).getByRole('radio', { name: `${value}°` }));
      expect(classicalGlobalValue('transitOrb')).toBe(value);
      const panel = render(<AstroPersianOriginalPanel chart={timedChart} />);
      expect(screen.getByLabelText('波斯向运容许度')).toHaveValue(value);
      await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ method: 'persianchart', params: expect.objectContaining({ asporb: value }) })));
      panel.unmount();
    }
    settings.unmount(); render(<ChartDisplayOptions />);
    expect(within(screen.getByRole('radiogroup', { name: '行运相位容许度（推运族初值）' })).getByRole('radio', { name: '5°' })).toBeChecked();
  });

  it('全局初值变化不覆盖已打开的波斯向运容许度', async () => {
    render(<><ChartDisplayOptions /><AstroPersianOriginalPanel chart={timedChart} /></>);
    const input = screen.getByLabelText('波斯向运容许度'); fireEvent.change(input, { target: { value: '2.5' } });
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ asporb: 2.5 }) })));
    fireEvent.click(within(screen.getByRole('radiogroup', { name: '行运相位容许度（推运族初值）' })).getByRole('radio', { name: '5°' }));
    expect(input).toHaveValue(2.5);
    expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ asporb: 2.5 }) }));
  });

  it('已存非档位值时设置不假装选中 1 度，新面板仍使用保存的值', async () => {
    setClassicalChartGlobal('transitOrb', 4);
    render(<><ChartDisplayOptions /><AstroPersianOriginalPanel chart={timedChart} /></>);
    expect(within(screen.getByRole('radiogroup', { name: '行运相位容许度（推运族初值）' })).getAllByRole('radio').every(i => !(i as HTMLInputElement).checked)).toBe(true);
    expect(screen.getByLabelText('波斯向运容许度')).toHaveValue(4);
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ asporb: 4 }) })));
  });

  it.each([0, -1])('无效全局初值 %s 在新开的波斯向运回退 1 度', async value => {
    setClassicalChartGlobal('transitOrb', value);
    render(<AstroPersianOriginalPanel chart={timedChart} />);
    expect(screen.getByLabelText('波斯向运容许度')).toHaveValue(1);
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ asporb: 1 }) })));
  });

  it('小限支持 5 度初值及手动选择并提交 5 度', async () => {
    setClassicalChartGlobal('transitOrb', 5); const panel = render(<AstroProfectionOriginalPanel chart={timedChart} />);
    expect(screen.getByRole('combobox', { name: '小限相位容许度' })).toHaveAttribute('data-value', '5');
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ method: 'profection', params: expect.objectContaining({ asporb: 5 }) })));
    panel.unmount(); setClassicalChartGlobal('transitOrb', 1); render(<AstroProfectionOriginalPanel chart={timedChart} />);
    chooseSelectValue('小限相位容许度', '5');
    expect(screen.getByRole('combobox', { name: '小限相位容许度' })).toHaveAttribute('data-value', '5');
    fireEvent.click(screen.getByRole('button', { name: '确定' }));
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ method: 'profection', params: expect.objectContaining({ asporb: 5 }) })));
  });
});

describe('推运共享行运容许度交互与跨页保持', () => {
  beforeEach(() => {
    setClassicalChartGlobal('transitOrb', 1);
    rpc.mockResolvedValue({ ageYears: 36, chart: { objects, aspects: [] }, natalChart: { chart: { objects, houses } }, rateKey: 'persian', direction: 'direct' });
  });

  it('共享设置的四档容许度可操作、保存，并被新开的波斯向运用作请求初值', async () => {
    const settings = render(<ChartDisplayOptions />);
    const group = screen.getByRole('radiogroup', { name: '行运相位容许度（推运族初值）' });
    for (const value of [1, 2, 3, 5]) {
      fireEvent.click(within(group).getByRole('radio', { name: `${value}°` }));
      expect(classicalGlobalValue('transitOrb')).toBe(value);
      const panel = render(<AstroPersianOriginalPanel chart={timedChart} />);
      expect((screen.getByLabelText('波斯向运容许度') as HTMLInputElement).value).toBe(String(value));
      await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ method: 'persianchart', params: expect.objectContaining({ asporb: value }) })));
      panel.unmount();
    }
    settings.unmount(); render(<ChartDisplayOptions />);
    expect(within(screen.getByRole('radiogroup', { name: '行运相位容许度（推运族初值）' })).getByRole('radio', { name: '5°' })).toBeChecked();
  });

  it('更改全局初值不覆盖已打开页面中手动设定的容许度', async () => {
    render(<><ChartDisplayOptions /><AstroPersianOriginalPanel chart={timedChart} /></>);
    const input = screen.getByLabelText('波斯向运容许度') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '2.5' } });
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ asporb: 2.5 }) })));
    fireEvent.click(within(screen.getByRole('radiogroup', { name: '行运相位容许度（推运族初值）' })).getByRole('radio', { name: '5°' }));
    expect(input.value).toBe('2.5');
    expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ asporb: 2.5 }) }));
  });

  it('小限法提供 5 度并以全局 5 度发出初次请求', async () => {
    setClassicalChartGlobal('transitOrb', 5);
    render(<AstroProfectionOriginalPanel chart={timedChart} />);
    expect(screen.getByRole('combobox', { name: '小限相位容许度' })).toHaveAttribute('data-value', '5');
    chooseSelectValue('小限相位容许度', '4'); chooseSelectValue('小限相位容许度', '5');
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ method: 'profection', params: expect.objectContaining({ asporb: 5 }) })));
  });

  it('已访问的技法切换往返保留表单及容许度，即使其间全局初值发生变化', async () => {
    rpc.mockReturnValue(new Promise(() => {})); setClassicalChartGlobal('transitOrb', 3);
    render(<AstroDirectBoard chart={timedChart} />);
    const open = (t: string) => fireEvent.click(screen.getByTitle(t));
    const arcSelects = ['弧源天体', '行星弧步长', '相位容许度', '波斯向运步长', '小限步长', '太阳弧步长', '小限相位容许度', '太阳弧相位容许度'];
    const change = (l: string, v: string) => (arcSelects.includes(l) ? chooseSelectValue(l, v) : fireEvent.change(screen.getByLabelText(l), { target: { value: v } }));
    const value = (l: string) => (arcSelects.includes(l) ? screen.getByRole('combobox', { name: l }).getAttribute('data-value') : (screen.getByLabelText(l) as HTMLInputElement).value);
    const setMonth = (n: string, m: number) => {
      fireEvent.click(screen.getByRole('button', { name: `${n}时间选择` })); chooseSelectOption('月份', `${m}月`);
      fireEvent.keyDown(screen.getByRole('dialog', { name: `${n}时间编辑器` }), { key: 'Escape' });
    };
    const expectMonth = (n: string, m: number) => expect(screen.getByRole('button', { name: `${n}时间选择` })).toHaveTextContent(new RegExp(`-${String(m).padStart(2, '0')}-`));
    const orbOf = (method: string) => requestedParams(method)?.asporb;
    open('中世纪波斯阿拉伯向运法'); await screen.findByRole('button', { name: '波斯向运时间选择' });
    setMonth('波斯向运', 2); change('波斯向运步长', '1d'); change('波斯向运容许度', '2.5');
    open('各大行星象征度数弧推进'); await screen.findByRole('button', { name: '行星弧时间选择' });
    change('弧源天体', 'Mars'); setMonth('行星弧', 3); change('行星弧步长', '1h'); change('相位容许度', '2');
    open('希腊化一年一宫十二命限'); await screen.findByRole('button', { name: '小限时间选择' });
    setMonth('小限', 4); change('小限步长', '1d'); change('小限相位容许度', '2.5');
    open('太阳每日赤经弧统领群星'); await screen.findByRole('button', { name: '太阳弧时间选择' });
    setMonth('太阳弧', 5); change('太阳弧步长', '1mo'); change('太阳弧相位容许度', '4');
    act(() => setClassicalChartGlobal('transitOrb', 5));
    open('中世纪波斯阿拉伯向运法'); expectMonth('波斯向运', 2); expect([value('波斯向运步长'), value('波斯向运容许度')]).toEqual(['1d', '2.5']); expect(orbOf('persianchart')).toBe(2.5);
    open('各大行星象征度数弧推进'); expectMonth('行星弧', 3); expect([value('弧源天体'), value('行星弧步长'), value('相位容许度')]).toEqual(['Mars', '1h', '2']); expect(orbOf('planetary_arc')).toBe(2);
    open('希腊化一年一宫十二命限'); expectMonth('小限', 4); expect([value('小限步长'), value('小限相位容许度')]).toEqual(['1d', '2.5']); expect(orbOf('profection')).toBe(2.5);
    open('太阳每日赤经弧统领群星'); expectMonth('太阳弧', 5); expect([value('太阳弧步长'), value('太阳弧相位容许度')]).toEqual(['1mo', '4']); expect(orbOf('solar_arc')).toBe(4);
  });

  it('切换本命后小限保留编辑值并以新时区和分钟精度重新计算', async () => {
    rpc.mockReturnValue(new Promise(() => {}));
    const view = render(<AstroDirectBoard chart={timedChart} />);
    fireEvent.click(screen.getByTitle('希腊化一年一宫十二命限'));
    await screen.findByRole('button', { name: '小限时间选择' });
    const first = requestedParams('profection');
    chooseSelectValue('小限相位容许度', '4');
    fireEvent.click(screen.getByTitle('赤道与赤经半弧主限向运'));
    view.rerender(<AstroDirectBoard chart={{ ...timedChart, params: { ...timedChart.params, date: '1985/09/13', time: '14:30:00', zone: '-05:00', lat: '40n42', lon: '74w00' } }} />);
    fireEvent.click(screen.getByTitle('希腊化一年一宫十二命限'));
    const next = requestedParams('profection');
    expect(next.asporb).toBe(4); expect(next.dirZone).toBe('-05:00');
    expect(next.datetime).toBe(first.datetime); expect(next.datetime).toMatch(/^\d{4}-\d\d-\d\d \d\d:\d\d$/);
  });

  it.each([
    ['行星弧', '各大行星象征度数弧推进', 'planetary_arc', '-05:00'],
    ['小限', '希腊化一年一宫十二命限', 'profection', '+08:00'],
    ['太阳弧', '太阳每日赤经弧统领群星', 'solar_arc', '+08:00'],
  ])('%s 返回页面时按原版处理目标时区', async (name, title, method, expectedZone) => {
    rpc.mockReturnValue(new Promise(() => {}));
    render(<AstroDirectBoard chart={timedChart} />);
    const open = () => fireEvent.click(screen.getByTitle(title));
    open(); await screen.findByRole('button', { name: `${name}时间选择` });
    openTimedEditor(name); chooseSelectOption('时区', '-05:00'); closeTimedEditor(name);
    expect(requestedParams(method).dirZone).toBe('-05:00');
    fireEvent.click(screen.getByTitle('赤道与赤经半弧主限向运')); open();
    openTimedEditor(name); expect(screen.getByRole('combobox', { name: '时区' })).toHaveTextContent(expectedZone); closeTimedEditor(name);
    expect(requestedParams(method).dirZone).toBe(expectedZone);
  });
});
