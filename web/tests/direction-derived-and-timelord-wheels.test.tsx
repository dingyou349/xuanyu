import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AstroOriginalDerivedPanel } from '../src/direction/AstroOriginalDerivedPanel';
import { AstroTimeLordsPanel } from '../src/direction/AstroTimeLordsPanel';
import { DISPLAY_CENTER_HOURS, writeChartDisplay } from '../src/renderers/astroSettings/chartDisplayStore';
import { TestDirectionBoard as AstroDirectBoard } from './support/directionRadixFixture';
import { chooseSelectOption } from './helpers/select';

const native = vi.hoisted(() => ({ active: false, invoke: vi.fn(), chart: vi.fn() }));
vi.mock('../src/platform/tauriBridge', () => ({
  isTauri: () => native.active,
  invokeUniversalBackendRpc: native.invoke,
  invokeRustBackend: native.invoke,
  calculateChartNative: native.chart,
}));
vi.mock('../src/renderers/astro/AstroWheel', () => ({
  AstroWheel: ({ settings, chartData }: any) => (
    <div data-testid="time-lord-wheel">
      <output data-testid="derived-wheel-settings">{JSON.stringify(settings || {})}</output>
      {chartData?.name || '本命盘'}
    </div>
  ),
}));

beforeEach(() => {
  localStorage.clear();
  native.active = false;
  native.invoke.mockReset().mockResolvedValue({});
  native.chart.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('派生盘继承本命古典参数', () => {
  const birth = { date: '2000/01/01', time: '12:00:00', zone: '+08:00', lat: '39N54', lon: '116E24', hsys: 3 };
  const chart = (settings: Record<string, unknown>) => ({ kind: 'astrology', params: { ...birth, ...settings }, result: { chart: { objects: [{ id: 'Sun', lon: 280 }] } } });

  it('派生盘随共享显示选项切换时主星、星体和相位，不重复请求', async () => {
    localStorage.removeItem('xuanyu.astro.chartDisplay');
    native.invoke.mockResolvedValue({ positions: [], chart: { chart: { objects: [{ id: 'Sun', lon: 280 }], houses: [{ id: 'House1', lon: 0 }] } } });
    render(<AstroOriginalDerivedPanel chart={chart({})} initialMethod="harmonic" />);
    const wheel = await screen.findByTestId('derived-wheel-settings');
    const calls = native.invoke.mock.calls.length;
    act(() => writeChartDisplay([DISPLAY_CENTER_HOURS]));
    await waitFor(() => expect(JSON.parse(wheel.textContent || '{}')).toMatchObject({ showCenterHours: true, showPlanets: false, showAspectLines: false }));
    expect(native.invoke).toHaveBeenCalledTimes(calls);
    act(() => writeChartDisplay([1, 2]));
    await waitFor(() => expect(JSON.parse(wheel.textContent || '{}')).toMatchObject({ showCenterHours: false, showPlanets: true, showAspectLines: true }));
    localStorage.removeItem('xuanyu.astro.chartDisplay');
  });

  it.each(['harmonic', 'draconic', 'relocation'] as const)('%s 首次计算使用随盘映点及恒星设置', async method => {
    const source = chart({ options: { antisciaOrb: 3, fixedStarOrb: 5, fixedStarOrbMode: 'byMagnitude', termsVariant: 1, triplicity: 'Ptolemaic' } });
    render(<AstroOriginalDerivedPanel chart={source} initialMethod={method} />);
    await waitFor(() => expect(native.invoke).toHaveBeenCalledWith('astro_predictive_native', {
      method, params: expect.objectContaining({ antisciaOrb: 3, starOrb: 5, starOrbMode: 'byMagnitude', termsVariant: 1, triplicity: 'Ptolemaic' }),
    }));
    expect(screen.getByLabelText('派生盘映点容许度')).toHaveValue(3);
    expect(screen.getByLabelText('派生盘恒星星等轨档')).toHaveValue('byMagnitude');
  });

  it('换盘后首个请求使用新盘设置，用户编辑仅覆盖当前盘', async () => {
    const source = chart({ antisciaOrb: 0.5, starOrb: 2, starOrbMode: 'school' });
    const view = render(<AstroOriginalDerivedPanel chart={source} initialMethod="harmonic" />);
    await waitFor(() => expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native', {
      method: 'harmonic', params: expect.objectContaining({ antisciaOrb: 0.5, starOrb: 2, starOrbMode: 'flat' }),
    }));
    fireEvent.change(screen.getByLabelText('派生盘映点容许度'), { target: { value: '1.5' } });
    fireEvent.change(screen.getByLabelText('派生盘恒星容许度'), { target: { value: '3' } });
    await waitFor(() => expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native', {
      method: 'harmonic', params: expect.objectContaining({ antisciaOrb: 1.5, starOrb: 3 }),
    }));
    native.invoke.mockClear();
    const next = chart({ options: { antisciaOrb: 2, starOrb: 5, starOrbMode: 'byMagnitude' } });
    view.rerender(<AstroOriginalDerivedPanel chart={next} initialMethod="harmonic" />);
    await waitFor(() => expect(native.invoke).toHaveBeenCalled());
    for (const [, args] of native.invoke.mock.calls) {
      expect(args.params).toMatchObject({ antisciaOrb: 2, starOrb: 5, starOrbMode: 'byMagnitude' });
    }
    expect(screen.getByLabelText('派生盘映点容许度')).toHaveValue(2);
    expect(screen.getByLabelText('派生盘恒星星等轨档')).toHaveValue('byMagnitude');
  });

  it('留驻方式继承随盘设置，修改后重算且换盘首个请求恢复新盘设置', async () => {
    const source = chart({ options: { stationMarking: 'exactWindow' } });
    const view = render(<AstroOriginalDerivedPanel chart={source} initialMethod="harmonic" />);
    await waitFor(() => expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native', {
      method: 'harmonic', params: expect.objectContaining({ stationMarking: 'exactWindow' }),
    }));
    expect(screen.getByLabelText('派生盘留驻判定')).toHaveValue('exactWindow');
    fireEvent.change(screen.getByLabelText('派生盘留驻判定'), { target: { value: 'distance' } });
    await waitFor(() => expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native', {
      method: 'harmonic', params: expect.objectContaining({ stationMarking: 'distance' }),
    }));
    native.invoke.mockClear();
    const next = chart({ stationMarking: 'relSpeed', options: { stationMarking: 'absSpeed' } });
    view.rerender(<AstroOriginalDerivedPanel chart={next} initialMethod="harmonic" />);
    await waitFor(() => expect(native.invoke).toHaveBeenCalled());
    for (const [, args] of native.invoke.mock.calls) expect(args.params.stationMarking).toBe('relSpeed');
    expect(screen.getByLabelText('派生盘留驻判定')).toHaveValue('relSpeed');
  });
});

describe('派生盘旧档案顶层空设置', () => {
  const birth = { date: '1990/05/18', time: '10:00:00', zone: '+08:00', lat: '30n15', lon: '120e10', hsys: 1, zodiacal: 0 };
  const chart = (params: Record<string, unknown>) => ({ kind: 'astrology', params: { ...birth, ...params }, result: { chart: { objects: [{ id: 'Sun', lon: 57 }], houses: [] } } });

  it.each(['harmonic', 'draconic', 'relocation'] as const)('%s 保留本命明确的空交点', async method => {
    const source = chart({ westNodeType: null, options: { westNodeType: 'true' } });
    render(<AstroOriginalDerivedPanel chart={source} chartParams={source.params} initialMethod={method} />);
    await waitFor(() => expect(native.invoke).toHaveBeenCalled());
    expect(native.invoke.mock.calls.at(-1)?.[1].params.westNodeType).toBeNull();
  });

  it('顶层空容许度及留驻模式使用本命默认值，嵌套旧值不覆盖', async () => {
    const source = chart({
      antisciaOrb: null, starOrb: null, starOrbMode: null, stationMarking: null,
      options: { antisciaOrb: 3, starOrb: 5, starOrbMode: 'byMagnitude', stationMarking: 'exactWindow' },
    });
    render(<AstroOriginalDerivedPanel chart={source} chartParams={source.params} initialMethod="harmonic" />);
    await waitFor(() => expect(native.invoke).toHaveBeenCalled());
    expect(native.invoke.mock.calls.at(-1)?.[1].params).toMatchObject({ antisciaOrb: 1, starOrb: 1, starOrbMode: 'flat', stationMarking: 'off' });
    expect(screen.getByLabelText('派生盘映点容许度')).toHaveValue(1);
    expect(screen.getByLabelText('派生盘恒星容许度')).toHaveValue(1);
    expect(screen.getByLabelText('派生盘恒星星等轨档')).toHaveValue('flat');
    expect(screen.getByLabelText('派生盘留驻判定')).toHaveValue('off');
  });

  it('缺失顶层字段时仍继承嵌套选项', async () => {
    const source = chart({ options: { westNodeType: 'true', antisciaOrb: 3, starOrb: 5, starOrbMode: 'byMagnitude', stationMarking: 'exactWindow' } });
    render(<AstroOriginalDerivedPanel chart={source} chartParams={source.params} initialMethod="harmonic" />);
    await waitFor(() => expect(native.invoke).toHaveBeenCalled());
    expect(native.invoke.mock.calls.at(-1)?.[1].params).toMatchObject({
      westNodeType: 'true', antisciaOrb: 3, starOrb: 5, starOrbMode: 'byMagnitude', stationMarking: 'exactWindow',
    });
  });

  it('后端字段显式为空时不从旧 UI 别名恢复恒星设置', async () => {
    const source = chart({ starOrb: null, starOrbMode: null, options: { fixedStarOrb: 5, fixedStarOrbMode: 'byMagnitude' } });
    render(<AstroOriginalDerivedPanel chart={source} chartParams={source.params} initialMethod="harmonic" />);
    await waitFor(() => expect(native.invoke).toHaveBeenCalled());
    expect(native.invoke.mock.calls.at(-1)?.[1].params).toMatchObject({ starOrb: 1, starOrbMode: 'flat' });
  });

  it('UI 别名为空时仍读取有效的嵌套后端字段', async () => {
    const source = chart({ fixedStarOrb: null, fixedStarOrbMode: null, options: { starOrb: 5, starOrbMode: 'byMagnitude' } });
    render(<AstroOriginalDerivedPanel chart={source} chartParams={source.params} initialMethod="harmonic" />);
    await waitFor(() => expect(native.invoke).toHaveBeenCalled());
    expect(native.invoke.mock.calls.at(-1)?.[1].params).toMatchObject({ starOrb: 5, starOrbMode: 'byMagnitude' });
  });

  it.each([
    ['本命后端字段明确为空', { starOrb: null, starOrbMode: null, options: { fixedStarOrb: 5, fixedStarOrbMode: 'byMagnitude' } }, 1, 'flat'],
    ['本命缺少字段', { options: { fixedStarOrb: 5, fixedStarOrbMode: 'byMagnitude' } }, 5, 'byMagnitude'],
    ['本命明确选择界面别名', { fixedStarOrb: 2, fixedStarOrbMode: 'flat', options: { starOrb: 5, starOrbMode: 'byMagnitude' } }, 2, 'flat'],
  ])('手机星历派生盘保留%s的来源', async (_label, settings, orb, mode) => {
    const width = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 390 });
    vi.stubGlobal('matchMedia', (query: string) => ({
      media: query, matches: /max-width: (767|900|1023)px/.test(query),
      addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(),
    }));
    native.invoke.mockImplementation(async (name, args) => {
      if (name === 'astroextra/ephemeris') return { ResultCode: 0, Result: { params: { limits: {} }, ingresses: [], stations: [], lunarPhases: [], eclipses: [], transitAspects: [], dailyPositions: [], riseSet: [], phenomena: [], heliacal: [] } };
      if (args?.method === 'ephemeris') return { year: 2026, month: 11, rows: [] };
      return {};
    });
    const source = chart(settings);
    const view = render(<AstroDirectBoard chart={source} />);
    try {
      fireEvent.click(screen.getByRole('tab', { name: '星历' }));
      fireEvent.click(await screen.findByRole('tab', { name: '月表与扩展' }));
      fireEvent.click(await screen.findByRole('button', { name: '月表扩展' }));
      fireEvent.click(await screen.findByRole('checkbox', { name: '展开谐波龙首迁移' }));
      await waitFor(() => expect(native.invoke.mock.calls.some(([, args]) => args?.method === 'harmonic')).toBe(true));
      const params = native.invoke.mock.calls.filter(([, args]) => args?.method === 'harmonic').at(-1)?.[1].params;
      expect(params).toMatchObject({ starOrb: orb, starOrbMode: mode });
      if (mode === 'flat') expect(screen.getByLabelText('派生盘恒星容许度')).toHaveValue(orb);
      else expect(screen.queryByLabelText('派生盘恒星容许度')).toBeNull();
      expect(screen.getByLabelText('派生盘恒星星等轨档')).toHaveValue(mode);
    } finally {
      view.unmount();
      vi.unstubAllGlobals();
      Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: width });
    }
  });
});

describe('时主轮转 3.14', () => {
  const chart = {
    name: '甲', calculationId: 'natal-1',
    params: { date: '1990/01/01', time: '12:00:00', zone: '+08:00', lat: '30n15', lon: '120e10', hsys: 0 },
    result: { chart: { objects: [{ id: 'Sun', lon: 280 }, { id: 'Moon', lon: 120 }], houses: Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: i * 30 })) } },
  };
  const row = (lord: string, age: number) => ({ lord, startAge: age, endAge: age + 1, start: `200${age}-01-01 12:00:00`, end: `200${age + 1}-01-01 12:00:00` });
  function result(method: string) {
    if (method === 'moondays') return { technique: 'timelords', method, kind: 'events', currentIndex: -1, rows: [{ day: 3, arc: 30, at: 150, afterDays: 2.8, date: '1990-01-04 08:00:00' }] };
    if (method === 'moving') return { technique: 'timelords', method, kind: 'events', currentIndex: 0, rows: [{ age: 1.2, point: 'Mars', aspect: 90, side: 'S', at: 120, date: '1991-03-01 12:00:00' }] };
    return { technique: 'timelords', method, kind: 'periods', currentIndex: 0, startLord: 'Mars', rows: [{ ...row('Mars', 0), children: [row('Moon', 0)] }, row('Venus', 1)] };
  }
  beforeEach(() => {
    native.active = true;
    native.invoke.mockImplementation(async (_: string, request: any) => result(request.params.method));
  });

  it('初始目标使用本命时区的今日中午，而此刻按钮使用当前时钟', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-29T16:15:37Z'));
    const west = { ...chart, calculationId: 'zone-west', params: { ...chart.params, zone: '-05:00' } };
    render(<AstroTimeLordsPanel chart={west} />);
    await waitFor(() => expect(native.invoke).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ targetDate: '2026/10/29', targetTime: '12:00:00' }) })));
    fireEvent.click(screen.getByRole('button', { name: '此刻' }));
    await waitFor(() => expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ targetDate: '2026/10/29', targetTime: '11:15:37' }) })));
  });

  it('展示期表与子段，并按方法传递年长和真实参数', async () => {
    render(<AstroTimeLordsPanel chart={chart} />);
    const table = await screen.findByRole('table', { name: '时主轮转期表' });
    expect(table).toHaveTextContent('火星');
    expect(screen.getByRole('table', { name: '时主轮转子段' })).toHaveTextContent('月亮');
    expect(native.invoke).toHaveBeenCalledWith('astro_predictive_native', {
      method: 'timelords', params: expect.objectContaining({ date: '1990/01/01', lat: '30n15', lon: '120e10', method: 'turn', turnStart: 'asc', turnOrder: 'zodiac', yearType: 'solar' }),
    });
    chooseSelectOption('时主轮转方法', '匀速点');
    await screen.findByRole('table', { name: '时主轮转事件表' });
    expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native', {
      method: 'timelords', params: expect.objectContaining({ method: 'moving', yearType: 'sidereal', rateKind: 'condition', movingStart: 'Asc' }),
    });
    expect(screen.getByRole('table', { name: '时主轮转事件表' })).toHaveTextContent('火星');
  });

  it('新命盘或方法变化时不显示迟到的旧结果', async () => {
    let resolveOld: (value: any) => void = () => {};
    native.invoke.mockImplementation((_name: string, request: any) => request.params.date === '1990/01/01'
      ? new Promise(resolve => { resolveOld = resolve; }) : Promise.resolve(result('turn')));
    const view = render(<AstroTimeLordsPanel chart={chart} />);
    await waitFor(() => expect(native.invoke).toHaveBeenCalled());
    const next = { ...chart, name: '乙', calculationId: 'natal-2', params: { ...chart.params, date: '2001/01/01' } };
    view.rerender(<AstroTimeLordsPanel chart={next} />);
    await screen.findByRole('table', { name: '时主轮转期表' });
    resolveOld({ ...result('turn'), rows: [row('Saturn', 0)] });
    await waitFor(() => expect(screen.getByRole('table', { name: '时主轮转期表' })).not.toHaveTextContent('土星'));
  });

  it('月亮日点击结果查看该时刻盘，再次点击返回本命盘', async () => {
    native.chart.mockResolvedValue({ name: '月亮日盘', result: { chart: { objects: [{ id: 'Moon', lon: 150 }], houses: chart.result.chart.houses } } });
    render(<AstroTimeLordsPanel chart={chart} />);
    await screen.findByRole('table', { name: '时主轮转期表' });
    chooseSelectOption('时主轮转方法', '月亮日');
    const table = await screen.findByRole('table', { name: '时主轮转月亮日' });
    expect(screen.queryByRole('button', { name: '时主轮转时间选择' })).toBeNull();
    expect(screen.queryByRole('button', { name: '时主轮转向前一步' })).toBeNull();
    fireEvent.click(within(table).getByRole('button', { name: '查看第 3 日星盘' }));
    await waitFor(() => expect(native.chart).toHaveBeenCalledWith(expect.objectContaining({ params: expect.objectContaining({ date: '1990/01/04', time: '08:00:00', zone: '+08:00' }) })));
    expect(await screen.findByText('月亮日盘')).toBeTruthy();
    fireEvent.click(within(table).getByRole('button', { name: '返回本命盘' }));
    expect(screen.getByTestId('time-lord-wheel')).toHaveTextContent('甲');
  });

  it('定位当前期段，但不干扰用户随后手动滚动和选择子段', async () => {
    native.invoke.mockImplementation(async () => ({ ...result('turn'), currentIndex: 1 }));
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(function (this: Element) { return this.getAttribute('aria-label') === '期表滚动区' ? 300 : 0; });
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.getAttribute('aria-label') === '期表滚动区' ? 300 : this.tagName === 'THEAD' ? 30 : 0; });
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const top = this.matches('tr[aria-current="true"]') ? 500 : 100;
      return { top, bottom: top + 300, left: 0, right: 300, width: 300, height: 300, x: 0, y: top, toJSON: () => ({}) };
    });
    render(<AstroTimeLordsPanel chart={chart} />);
    const box = await screen.findByRole('region', { name: '期表滚动区' });
    await waitFor(() => expect(box.scrollTop).toBeGreaterThan(0));
    box.scrollTop = 5;
    fireEvent.click(within(box).getByRole('button', { name: '火星' }));
    expect(screen.getByRole('table', { name: '时主轮转子段' })).toHaveTextContent('月亮');
    expect(box.scrollTop).toBe(5);
  });
});
