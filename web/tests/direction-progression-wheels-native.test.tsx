import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AstroUnifiedProgressionPanel } from '../src/direction/AstroUnifiedProgressionPanel';
import { SwissProgressionPanel } from '../src/direction/AstroSwissOriginalPanels';
import { AstroSiderealProgressionPanel } from '../src/direction/AstroSiderealProgressionPanel';
import { ChartDisplayOptions } from '../src/renderers/astroSettings/ChartDisplayOptions';
import { writeChartDisplay } from '../src/renderers/astroSettings/chartDisplayStore';
import { setDirectionCalculationCacheSource } from '../src/direction/directionCalculationCache';
import { setProgressionTime } from './helpers/progressionTime';
import { chooseSelectOption, chooseSelectValue } from './helpers/select';

const native = vi.hoisted(() => ({ invoke: vi.fn(), chart: vi.fn() }));
vi.mock('../src/platform/tauriBridge', () => ({ isTauri: () => true, invokeUniversalBackendRpc: native.invoke, calculateChartNative: native.chart }));

const houses = Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: i * 30, size: 30 }));
const visibleWheel = () => screen.findByRole('img', { name: /推运双盘/ });

beforeEach(() => { localStorage.clear(); setDirectionCalculationCacheSource(null); native.invoke.mockReset(); native.chart.mockReset(); });
afterEach(() => { setDirectionCalculationCacheSource(null); });

describe('推运参考双盘显示', () => {
  const natal = {
    params: { birth: '1990-01-01 12:00:00', date: '1990/01/01', time: '12:00:00', zone: '+08:00', lat: '30n00', lon: '120e00', hsys: 1, zodiacal: 0 },
    result: { chart: { isDiurnal: true, objects: [{ id: 'Sun', lon: 10 }, { id: 'Moon', lon: 70 }], houses }, lots: [{ id: 'Pars Spirit', lon: 44 }], aspects: { normalAsp: { Sun: { Exact: [{ id: 'Moon', asp: 60 }], Separative: [], Applicative: [] } } } },
  };
  const directed = { ...natal, result: { ...natal.result, chart: { ...natal.result.chart, objects: [{ id: 'Sun', lon: 20 }, { id: 'Moon', lon: 80 }] }, lots: [{ id: 'Pars Spirit', lon: 54 }] } };
  const siderealNatal = { ...natal, params: { ...natal.params, zodiacal: 1 }, result: { ...natal.result, chart: { ...natal.result.chart, objects: [{ id: 'Sun', lon: 11 }, { id: 'Moon', lon: 71 }] } } };
  const method = { method: 'secondary', label: 'Secondary Progression', progressedDate: { date: '1990-02-01', time: '12:00:00', datetime: '1990-02-01 12:00:00' }, positions: [], aspectsToNatal: [] };

  beforeEach(() => {
    localStorage.setItem('xuanyu.astro.visibleStars', JSON.stringify(['Sun', 'Moon']));
    localStorage.setItem('xuanyu.astro.visibleLots', JSON.stringify(['Pars Spirit']));
    native.invoke.mockResolvedValue({ ageDays: 100, methods: [method, { ...method, method: 'tertiary' }, { ...method, method: 'minor' }] });
    native.chart.mockImplementation(async ({ name }: any) => (name === '恒星本命盘' ? siderealNatal : directed));
  });

  it.each([['tropical', '10.000000'], ['sidereal', '11.000000']] as const)('%s 内圈及外圈取同一命主的真实结果，跟随星体选择', async (mode, natalSun) => {
    render(<AstroUnifiedProgressionPanel mode={mode} chart={natal} />);
    await screen.findByRole('img', { name: '推运双盘：内圈本命，外圈推运' });
    expect(document.querySelector('[data-chart="本命"][data-body="Sun"]')?.getAttribute('data-longitude')).toBe(natalSun);
    expect(document.querySelector('[data-chart="推运"][data-body="Sun"]')?.getAttribute('data-longitude')).toBe('20.000000');
    expect(document.querySelector('[data-chart="本命"][data-body="Pars Spirit"]')?.getAttribute('data-longitude')).toBe('44.000000');
    expect(document.querySelector('[data-chart="推运"][data-body="Pars Spirit"]')?.getAttribute('data-longitude')).toBe('54.000000');
    expect(document.querySelector('[data-inner-aspect="Sun:Moon:60"]')).toBeTruthy();
    act(() => { localStorage.setItem('xuanyu.astro.visibleStars', JSON.stringify(['Sun'])); window.dispatchEvent(new Event('xuanyu:astro-visible-stars-changed')); });
    expect(document.querySelectorAll('[data-body="Moon"]')).toHaveLength(0);
  });

  it('共享显示设置即时控制推运双盘，切换时不重新取盘', async () => {
    render(<><ChartDisplayOptions /><AstroUnifiedProgressionPanel mode="tropical" chart={natal} /></>);
    await screen.findByRole('img', { name: '推运双盘：内圈本命，外圈推运' });
    const calls = native.chart.mock.calls.length, count = (selector: string) => document.querySelectorAll(selector).length;
    expect(count('[data-reference-zodiac]')).toBe(12);
    expect(count('[data-cusp-label]')).toBe(12);
    fireEvent.click(screen.getByRole('checkbox', { name: '界限环' })); expect(count('[data-term-sign]')).toBe(60);
    fireEvent.click(screen.getByRole('checkbox', { name: '符号盘(隐度数)' }));
    expect(count('[data-chart="本命"][data-body="Sun"] [data-point-position]')).toBe(0);
    fireEvent.click(screen.getByRole('checkbox', { name: '显示宫头度数' })); expect(count('[data-cusp-label]')).toBe(0);
    fireEvent.click(screen.getByRole('checkbox', { name: '行星' }));
    expect(count('[data-chart="本命"][data-body="Sun"]')).toBe(0);
    expect(count('[data-chart="推运"][data-body="Sun"]')).toBe(1);
    expect(native.chart).toHaveBeenCalledTimes(calls);
  });

  it('普通推运沿用恒星本命的黄道与岁差，两圈不会混用坐标', async () => {
    const sidereal = { ...siderealNatal, params: { ...siderealNatal.params, siderealAyanamsa: 'raman' } };
    render(<AstroUnifiedProgressionPanel mode="tropical" chart={sidereal} />);
    await screen.findByRole('img', { name: '推运双盘：内圈本命，外圈推运' });
    expect(native.invoke).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({ method: 'progressions', params: expect.objectContaining({ zodiacal: 1, siderealAyanamsa: 'raman' }) }));
    expect(native.chart).toHaveBeenCalledWith(expect.objectContaining({ params: expect.objectContaining({ zodiacal: 1, siderealAyanamsa: 'raman' }) }));
    expect(document.querySelector('[data-reference-chart-info="natal"]')?.textContent).toContain('恒星黄道');
  });

  it.each([['tropical', true], ['sidereal', false]] as const)('%s 双盘资料沿用参考端的本命名称与地点行为', async (mode, includesPlace) => {
    render(<AstroUnifiedProgressionPanel mode={mode} chart={{ ...natal, params: { ...natal.params, name: '测试命主', pos: '杭州', cityName: '杭州' } }} />);
    await screen.findByRole('img', { name: '推运双盘：内圈本命，外圈推运' });
    const text = document.querySelector('[data-reference-chart-info="natal"]')?.textContent || '';
    expect(text.includes('测试命主')).toBe(includesPlace);
    expect(text.includes('杭州')).toBe(includesPlace);
    expect(text).toContain('经度：120e00');
  });
});

describe('推运双盘重复进入', () => {
  const sourceId = 'progression-natal-1';
  const natal = { calculationId: sourceId, params: { date: '2000/01/01', time: '12:00:00', zone: '+08:00', lat: '30n00', lon: '120e00', hsys: 1, zodiacal: 0, siderealAyanamsa: 'lahiri' }, result: { chart: { objects: [{ id: 'Sun', lon: 100 }, { id: 'Moon', lon: 170 }] } } };
  const wheel = (lon: number) => ({ result: { chart: { objects: [{ id: 'Sun', lon }, { id: 'Moon', lon: lon + 70 }] } } });
  const progression = (targetDate?: string) => ({
    ageDays: 100,
    methods: ['secondary', 'tertiary', 'minor'].map((method, i) => ({
      method, label: ['Secondary Progression', 'Tertiary Progression', 'Minor Progression'][i], jd: 2450000 + i,
      progressedDate: { date: `${targetDate === '2030-06-15' ? '2001' : '2000'}-02-0${i + 1}`, time: '10:00', timeFull: '10:00:30' },
      positions: [{ id: 'Sun', lon: 200 + i, sign: 'Libra', signlon: 20 + i, speed: 1 }], aspectsToNatal: [],
    })),
  });
  type Panel = 'desktop tropical' | 'desktop sidereal' | 'mobile tropical' | 'mobile sidereal';
  const panels: Panel[] = ['desktop tropical', 'desktop sidereal', 'mobile tropical', 'mobile sidereal'];
  const sidereal = (panel: Panel) => panel.includes('sidereal'), initialCharts = (panel: Panel) => (sidereal(panel) ? 2 : 1);
  const panelElement = (panel: Panel, chart = natal) => (panel === 'desktop tropical' ? <AstroUnifiedProgressionPanel mode="tropical" chart={chart} chartParams={chart.params} /> : panel === 'desktop sidereal' ? <AstroUnifiedProgressionPanel mode="sidereal" chart={chart} chartParams={chart.params} /> : panel === 'mobile tropical' ? <SwissProgressionPanel chart={chart} chartParams={chart.params} initialTargetMode="date" /> : <AstroSiderealProgressionPanel chart={chart} chartParams={chart.params} />);
  const progressCalls = () => native.invoke.mock.calls.filter(([, args]) => args?.method === 'progressions').length;
  const tableName = (panel: Panel) => (panel === 'mobile tropical' ? '瑞士星历推进行星表' : sidereal(panel) ? '恒星制推运位置' : '推运位置');
  const setTargetDate = (panel: Panel, date: string) => setProgressionTime(sidereal(panel) ? '恒星推运' : '推运', date);
  const selectMethod = (panel: Panel, method: 'tertiary' | 'minor') => { if (panel === 'mobile tropical') chooseSelectValue('推运方法', method); else fireEvent.click(screen.getByRole('radio', { name: method === 'tertiary' ? /三次推运/ : /小推运/ })); };

  beforeEach(() => { setDirectionCalculationCacheSource(sourceId); native.invoke.mockImplementation(async (_name, args) => progression(args?.params?.targetDate)); native.chart.mockImplementation(async ({ name }) => wheel(name === '恒星本命盘' ? 110 : 210)); });

  it.each(panels)('%s 卸载再进入时复用推运数据与完整双盘', async panel => {
    const first = render(panelElement(panel));
    await visibleWheel();
    expect(progressCalls()).toBe(1);
    expect(native.chart).toHaveBeenCalledTimes(initialCharts(panel));
    for (const [request] of native.chart.mock.calls) expect(request).toMatchObject({ kind: 'astrology', fullAstrology: true });
    first.unmount();
    render(panelElement(panel));
    const svg = await visibleWheel();
    expect(progressCalls()).toBe(1);
    expect(native.chart).toHaveBeenCalledTimes(initialCharts(panel));
    expect(svg.querySelector('[data-chart="本命"][data-body="Sun"]')).toHaveAttribute('data-longitude', sidereal(panel) ? '110.000000' : '100.000000');
    expect(svg.querySelector('[data-chart="推运"][data-body="Sun"]')).toHaveAttribute('data-longitude', '210.000000');
  });

  it.each(panels)('%s 刷新 AI 快照后再次进入使用刷新后的推运数据', async panel => {
    const first = render(panelElement(panel));
    await visibleWheel();
    const refreshed = progression();
    refreshed.methods = refreshed.methods.map(method => ({ ...method, positions: [{ ...method.positions[0], lon: 205, signlon: 25 }] }));
    native.invoke.mockResolvedValueOnce(refreshed);
    const detail: { module: string; snapshotText?: string } = { module: sidereal(panel) ? 'vedicprog' : 'prog' };
    act(() => window.dispatchEvent(new CustomEvent('xuanyu:refresh-module-snapshot', { detail })));
    await waitFor(() => expect(detail.snapshotText).toBeTruthy());
    expect(progressCalls()).toBe(2);
    first.unmount();
    render(panelElement(panel));
    await visibleWheel();
    expect(screen.getByRole('table', { name: tableName(panel) })).toHaveTextContent('25');
    expect(progressCalls()).toBe(2);
  });

  it.each(panels)('%s 离开在途完整盘后立即回来复用同一请求', async panel => {
    const pending: Array<{ name: string; resolve: (value: any) => void }> = [];
    native.chart.mockImplementation(({ name }) => new Promise(resolve => pending.push({ name, resolve })));
    const first = render(panelElement(panel));
    await waitFor(() => expect(pending).toHaveLength(initialCharts(panel)));
    first.unmount();
    render(panelElement(panel));
    await waitFor(() => expect(progressCalls()).toBe(1));
    await screen.findByRole('table', { name: tableName(panel) });
    expect(pending).toHaveLength(initialCharts(panel));
    await act(async () => { for (const request of pending) request.resolve(wheel(request.name === '恒星本命盘' ? 110 : 210)); });
    const svg = await visibleWheel();
    expect(svg.querySelector('[data-chart="推运"][data-body="Sun"]')).toHaveAttribute('data-longitude', '210.000000');
  });

  it.each(panels)('%s 改变目标日期后请求新的实际推运历元', async panel => {
    render(panelElement(panel));
    await visibleWheel();
    const count = initialCharts(panel);
    setTargetDate(panel, '2030-06-15');
    await waitFor(() => expect(native.chart).toHaveBeenCalledTimes(count + 1));
    expect(native.chart).toHaveBeenLastCalledWith(expect.objectContaining({ fullAstrology: true, params: expect.objectContaining({ date: '2001/02/01', time: '10:00:30', birth: '2001/02/01 10:00:30' }) }));
    await visibleWheel();
  });

  it.each(panels)('%s 宫制、出生坐标和岁差改变时重新请求完整盘', async panel => {
    let chart = natal;
    const view = render(panelElement(panel, chart));
    await visibleWheel();
    let count = initialCharts(panel);
    for (const [key, value] of [['hsys', 10], ['lat', '39n54'], ['lon', '116e24'], ['siderealAyanamsa', 'raman']] as const) {
      if (panel === 'mobile sidereal' && key === 'siderealAyanamsa') chooseSelectValue('岁差制式', value);
      else { chart = { ...chart, params: { ...chart.params, [key]: value } }; view.rerender(panelElement(panel, chart)); }
      const before = count; count += initialCharts(panel);
      await waitFor(() => expect(native.chart).toHaveBeenCalledTimes(count));
      expect(native.chart.mock.calls.slice(before).every(([request]) => request.params[key] === value)).toBe(true);
      await visibleWheel();
    }
  });

  it.each(panels)('%s 三种推运方法都能跨卸载各自复用完整盘', async panel => {
    const view = render(panelElement(panel));
    await visibleWheel();
    let count = initialCharts(panel);
    for (const method of ['tertiary', 'minor'] as const) { selectMethod(panel, method); count++; await waitFor(() => expect(native.chart).toHaveBeenCalledTimes(count)); await visibleWheel(); }
    view.unmount(); render(panelElement(panel)); await visibleWheel();
    for (const method of ['tertiary', 'minor'] as const) { selectMethod(panel, method); await visibleWheel(); expect(native.chart).toHaveBeenCalledTimes(count); }
    expect(progressCalls()).toBe(1);
  });

  it('桌面推运的返回标签相同时仍按实际方法分别保留完整盘', async () => {
    const response = progression();
    native.invoke.mockResolvedValue({ ...response, methods: response.methods.map(method => ({ ...method, label: '推进' })) });
    const view = render(panelElement('desktop tropical'));
    await visibleWheel();
    for (const [method, count] of [['tertiary', 2], ['minor', 3]] as const) { selectMethod('desktop tropical', method); await waitFor(() => expect(native.chart).toHaveBeenCalledTimes(count)); await visibleWheel(); }
    view.unmount(); render(panelElement('desktop tropical')); await visibleWheel();
    expect(native.chart).toHaveBeenCalledTimes(3);
  });

  it.each(panels)('%s 相同资料新本命代次立即隐藏旧双盘并重新取完整盘', async panel => {
    const view = render(panelElement(panel));
    await visibleWheel();
    const pending: Array<{ name: string; resolve: (value: any) => void }> = [];
    native.chart.mockImplementation(({ name }) => new Promise(resolve => pending.push({ name, resolve })));
    setDirectionCalculationCacheSource('progression-natal-2');
    view.rerender(panelElement(panel, { ...natal, calculationId: 'progression-natal-2' }));
    expect(screen.queryByRole('img', { name: /推运双盘/ })).toBeNull();
    await waitFor(() => expect(pending).toHaveLength(initialCharts(panel)));
    await act(async () => { for (const request of pending) request.resolve(wheel(request.name === '恒星本命盘' ? 120 : 220)); });
    expect((await visibleWheel()).querySelector('[data-chart="推运"][data-body="Sun"]')).toHaveAttribute('data-longitude', '220.000000');
  });

  it.each(panels)('%s 空完整盘不缓存并允许显式重试', async panel => {
    let attempts = 0;
    native.chart.mockImplementation(async ({ name }) => (name === '恒星本命盘' ? wheel(110) : ++attempts === 1 ? { result: { chart: { objects: [] } } } : wheel(210)));
    const view = render(panelElement(panel));
    expect(await screen.findByRole('alert')).toHaveTextContent('推运盘');
    fireEvent.click(screen.getByRole('button', { name: panel.startsWith('desktop') ? '确定' : panel === 'mobile tropical' ? '重试推运盘' : '重试排盘' }));
    await visibleWheel();
    expect(attempts).toBe(2);
    const count = native.chart.mock.calls.length;
    view.unmount(); render(panelElement(panel)); await visibleWheel();
    expect(native.chart).toHaveBeenCalledTimes(count);
  });

  it.each(['desktop sidereal', 'mobile sidereal'] as Panel[])('%s 本命完整盘失败后可重试并复用成功结果', async panel => {
    let attempts = 0;
    native.chart.mockImplementation(async ({ name }) => (name !== '恒星本命盘' ? wheel(210) : ++attempts === 1 ? Promise.reject(new Error('offline')) : wheel(110)));
    const view = render(panelElement(panel));
    expect(await screen.findByRole('alert')).toHaveTextContent('恒星本命盘');
    fireEvent.click(screen.getByRole('button', { name: panel.startsWith('desktop') ? '确定' : '重试排盘' }));
    await visibleWheel();
    expect(attempts).toBe(2);
    const count = native.chart.mock.calls.length;
    view.unmount(); render(panelElement(panel)); await visibleWheel();
    expect(native.chart).toHaveBeenCalledTimes(count);
  });

  it.each(['desktop tropical', 'mobile tropical'] as Panel[])('%s 没有已激活的本命代次时每次都真实取盘', async panel => {
    setDirectionCalculationCacheSource(null);
    const noId = { ...natal, calculationId: '' };
    const view = render(panelElement(panel, noId)); await visibleWheel();
    view.unmount(); render(panelElement(panel, noId)); await visibleWheel();
    expect(native.chart).toHaveBeenCalledTimes(2);
  });
});

describe('手机普通推运双盘', () => {
  const natal = { params: { date: '2000/01/01', time: '12:00:00', zone: '+08:00', lat: '30n00', lon: '120e00', hsys: 1, zodiacal: 1, siderealAyanamsa: 'raman' }, result: { chart: { objects: [{ id: 'Sun', lon: 100 }] } } };
  const methods = ['secondary', 'tertiary', 'minor'].map((method, i) => ({ method, progressedDate: { date: `2000-02-0${i + 1}`, time: '10:00', timeFull: '10:00:30' }, positions: [{ id: 'Sun', lon: 200 + i, sign: 'Libra', signlon: 20 + i, speed: 1 }], aspectsToNatal: [] }));
  const response = { ageDays: 100, methods }, wheel = (lon: number) => ({ result: { chart: { objects: [{ id: 'Sun', lon }] } } });
  beforeEach(() => { native.invoke.mockResolvedValue(response); native.chart.mockResolvedValue(wheel(200)); localStorage.removeItem('xuanyu.astro.chartDisplay'); });

  it('等待对应方法的完整真实推运盘，保留本命黄道并显示两圈和手机位置', async () => {
    let resolve!: (v: any) => void;
    native.chart.mockImplementation(() => new Promise(r => { resolve = r; }));
    render(<SwissProgressionPanel chart={natal} chartParams={natal.params} initialTargetMode="date" />);
    await screen.findByRole('table', { name: '瑞士星历推进行星表' });
    await waitFor(() => expect(native.chart).toHaveBeenCalledTimes(1));
    expect(native.chart).toHaveBeenCalledWith(expect.objectContaining({ kind: 'astrology', fullAstrology: true, params: expect.objectContaining({ date: '2000/02/01', time: '10:00:30', zodiacal: 1, siderealAyanamsa: 'raman' }) }));
    expect(screen.queryByRole('img', { name: /推运双盘/ })).toBeNull();
    await act(async () => resolve(wheel(200)));
    const svg = await visibleWheel();
    expect(svg.querySelector('[data-chart="本命"][data-body="Sun"]')).toHaveAttribute('data-longitude', '100.000000');
    expect(svg.querySelector('[data-chart="推运"][data-body="Sun"]')).toHaveAttribute('data-longitude', '200.000000');
    expect(screen.getByLabelText('手机星体位置')).toBeTruthy();
  });

  it('流派切换立即隐藏旧盘，较晚返回的旧盘不能覆盖新盘', async () => {
    const pending: Array<{ request: any; resolve: (v: any) => void }> = [];
    native.chart.mockImplementation((request: any) => new Promise(resolve => pending.push({ request, resolve })));
    render(<SwissProgressionPanel chart={natal} chartParams={natal.params} />);
    await waitFor(() => expect(pending).toHaveLength(1));
    chooseSelectOption('推运方法', '三限：27.321661天一年');
    await waitFor(() => expect(pending).toHaveLength(2));
    expect(screen.queryByRole('img', { name: /推运双盘/ })).toBeNull();
    await act(async () => pending[1].resolve(wheel(210)));
    const svg = await visibleWheel();
    await act(async () => pending[0].resolve(wheel(200)));
    expect(svg.querySelector('[data-chart="推运"][data-body="Sun"]')).toHaveAttribute('data-longitude', '210.000000');
  });

  it('换出生资料时立即隐藏旧表和旧盘，迟到结果不能写到新命主', async () => {
    const pending: Array<{ resolve: (v: any) => void }> = [];
    native.invoke.mockImplementation(() => new Promise(resolve => pending.push({ resolve })));
    const view = render(<SwissProgressionPanel chart={natal} chartParams={natal.params} />);
    await waitFor(() => expect(pending).toHaveLength(1));
    await act(async () => pending[0].resolve(response));
    expect(await visibleWheel()).toBeTruthy();
    const next = { ...natal, params: { ...natal.params, date: '2001/01/01', lat: '39n54', lon: '116e24' }, result: { chart: { objects: [{ id: 'Sun', lon: 110 }] } } };
    view.rerender(<SwissProgressionPanel chart={next} chartParams={next.params} />);
    expect(screen.queryByRole('table', { name: '瑞士星历推进行星表' })).toBeNull();
    expect(screen.queryByRole('img', { name: /推运双盘/ })).toBeNull();
    await waitFor(() => expect(pending).toHaveLength(2));
    const last = { ...next, params: { ...next.params, date: '2002/01/01' }, result: { chart: { objects: [{ id: 'Sun', lon: 120 }] } } };
    view.rerender(<SwissProgressionPanel chart={last} chartParams={last.params} />);
    await waitFor(() => expect(pending).toHaveLength(3));
    await act(async () => pending[2].resolve({ ...response, methods: methods.map(m => ({ ...m, progressedDate: { ...m.progressedDate, date: '2002-02-01' } })) }));
    const svg = await visibleWheel();
    expect(svg.querySelector('[data-chart="本命"][data-body="Sun"]')).toHaveAttribute('data-longitude', '120.000000');
    await act(async () => pending[1].resolve({ ...response, methods: methods.map(m => ({ ...m, progressedDate: { ...m.progressedDate, date: '2001-02-01' } })) }));
    expect(screen.queryByText(/2001-02-01/)).toBeNull();
    expect(svg.querySelector('[data-chart="本命"][data-body="Sun"]')).toHaveAttribute('data-longitude', '120.000000');
  });

  it('推运盘失败允许重试，显示设置切换不重新取盘', async () => {
    native.chart.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(wheel(200));
    render(<SwissProgressionPanel chart={natal} chartParams={natal.params} />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/推运盘计算失败/);
    fireEvent.click(screen.getByRole('button', { name: '重试推运盘' }));
    const svg = await visibleWheel();
    expect(svg.querySelectorAll('[data-point-position]').length).toBeGreaterThan(0);
    const count = native.chart.mock.calls.length;
    act(() => writeChartDisplay([1, 2, 16, 32, 128, 256]));
    expect(svg.querySelectorAll('[data-point-position]')).toHaveLength(0);
    expect(native.chart).toHaveBeenCalledTimes(count);
    act(() => writeChartDisplay([1, 2, 16, 32, 128, 8192, 256]));
  });
});
