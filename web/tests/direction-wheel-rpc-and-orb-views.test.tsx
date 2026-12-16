import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestDirectionBoard as AstroDirectBoard } from './support/directionRadixFixture';
import { chooseSelectValue } from './helpers/select';
import { waitForReturnView, changeReturnView } from './helpers/returnV3132';
import { AstroGivenYearOriginalPanel } from '../src/direction/AstroGivenYearOriginalPanel';
import { AstroSolarLunarReturnOriginalPanel } from '../src/direction/AstroSolarLunarReturnOriginalPanel';
import { AstroProfectionOriginalPanel } from '../src/direction/AstroProfectionOriginalPanel';
import { AstroSolarArcOriginalPanel } from '../src/direction/AstroSolarArcOriginalPanel';
import { AstroPlanetaryArcNativePanel } from '../src/direction/AstroPlanetaryArcNativePanel';
import { AstroReturnTimelineOriginalPanel } from '../src/direction/AstroReturnTimelineOriginalPanel';
import { AstroPrimaryDirectionTable } from '../src/direction/AstroPrimaryDirectionTable';
import { PrimaryDateChartPanel } from '../src/direction/AstroPrimaryDateChartPanel';
import { AstroPersianOriginalPanel } from '../src/direction/AstroPersianOriginalPanel';
import { AstroDirectedFiguresPanel } from '../src/direction/AstroDirectedFiguresPanel';
import { setDirectionCalculationCacheSource } from '../src/direction/directionCalculationCache';
import { DIRECTED_FIGURES_SETTINGS_EVENT } from '../src/direction/directedFigureSettings';
import { sourceSignature } from '../src/ai/sourceIdentity';
import { extractChartTechniqueContext } from '../src/aiTechniqueContext';
import { __resetTechniqueSnapshots, loadTechniqueSnapshot, resolveTechniqueSnapshot, resolveTechniqueSnapshotForChart, saveTechniqueSnapshot } from '../src/ai/techniqueSnapshots';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc', () => ({ invokeAstroPredictiveNative: rpc }));
vi.mock('../src/renderers/astro/AstroWheel', () => ({ AstroWheel: () => <div>结果星盘</div> }));
vi.mock('../src/direction/AstroReturnComparisonWheel', () => ({
  AstroReturnComparisonWheel: () => <div>结果星盘</div>,
  returnComparisonSource: () => ({ objects: [] }),
}));
vi.mock('../src/direction/ReturnMobilePositions', () => ({ ReturnMobilePositions: () => null }));

const mkChart = (extraParams: Record<string, unknown> = {}, extraChart: Record<string, unknown> = {}) => ({
  kind: 'astrology',
  params: { date: '1990/01/01', time: '12:00:00', zone: '+08:00', lat: '30n00', lon: '120e00', ...extraParams },
  result: { chart: { objects: [{ id: 'Sun', lon: 280, sign: 'Capricorn', signlon: 10 }, { id: 'Moon', lon: 320, sign: 'Aquarius', signlon: 20 }], houses: [] }, ...extraChart },
}) as any;
const mkResult = (date: string, zone = '+08:00', lat = 30, lon = 120, withAspect = false) => ({
  date, pos: { lat, lon },
  chart: { objects: [{ id: 'Sun', lon: 281, sign: 'Capricorn', signlon: 11 }], aspects: withAspect ? [{ directId: 'Sun', objects: [{ natalId: 'Moon', aspect: 60, delta: 0.125 }] }] : [] },
  dirParams: { date: date.split(' ')[0], time: date.split(' ')[1], zone },
  dirChart: { chart: { objects: [{ id: 'Sun', lon: 281, sign: 'Capricorn', signlon: 11 }], houses: [] }, lots: [] },
});

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); __resetTechniqueSnapshots(); rpc.mockReset(); });
afterEach(() => { cleanup(); __resetTechniqueSnapshots(); setDirectionCalculationCacheSource(null); });

describe('流年 AI 快照与排盘坐标', () => {
  const chart = { ...mkChart(), name: '甲' };

  it('流年 AI 快照包含本命实算的虚点与关系，并采用排盘坐标格式', async () => {
    const natal = {
      ...chart, params: { ...chart.params, lat: '30', lon: '120' },
      result: {
        ...chart.result, params: { birth: '1990-01-01 12:00:00', lat: '30n00', lon: '120e00', zone: '+08:00' },
        lots: [{ id: 'Pars Spirit', sign: 'Aquarius', signlon: 26, house: 'House11' }],
        receptions: { normal: [{ beneficiary: 'Sun', supplier: 'Moon', supplierRulerShip: ['ruler'] }], abnormal: [] },
        declParallel: { parallel: [['Sun', 'Moon']], contraParallel: { Vesta: ['Moon'], Mercury: ['Moon'], Sun: ['Moon'] } },
      },
    };
    rpc.mockResolvedValueOnce(mkResult('2026-01-01 12:00:00'));
    render(<AstroGivenYearOriginalPanel chart={natal} chartParams={natal.params} />);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('givenyear', natal)?.content).toContain('推运时间：2026-01-01 12:00:00'));
    const text = resolveTechniqueSnapshotForChart('givenyear', natal)!.content;
    expect(text).toContain('经纬度：120e00 30n00'); expect(text).toContain('推运经纬度：120e00 30n00');
    expect(text).toContain('灵点 (11th; -)'); expect(text).toContain('正接纳：'); expect(text).toContain('平行星体1：日 , 月');
    expect(text.indexOf('相对 日 星体')).toBeLessThan(text.indexOf('相对 水 星体'));
    expect(text.indexOf('相对 水 星体')).toBeLessThan(text.indexOf('相对 灶神星 星体'));
  });

  it('流年快照只属于当前命盘，设置提交与失败期间不能挂载旧结果', async () => {
    let fail!: (error: Error) => void;
    rpc.mockResolvedValueOnce(mkResult('2026-01-01 12:00:00', '+08:00', 30, 120, true))
      .mockImplementationOnce(() => new Promise((_r, reject) => { fail = reject; }))
      .mockResolvedValueOnce(mkResult('2026-01-01 12:00:00', '+08:00', 35, 139, true));
    render(<AstroGivenYearOriginalPanel chart={chart} chartParams={chart.params} />);
    await screen.findByText(/天象时间：2026-01-01 12:00:00/);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('givenyear', chart)?.meta?.sourceSignature).toBe(sourceSignature(chart)));
    const previous = loadTechniqueSnapshot('givenyear')?.content;
    expect(previous).toContain('推运时间：2026-01-01 12:00:00'); expect(previous).toContain('推运经纬度：120e00 30n00');
    expect(previous).toContain('时间步进：y'); expect(previous).toContain('误差0.125');
    expect(extractChartTechniqueContext(chart, ['givenyear']).fullText).toContain(previous);
    const other = { ...chart, params: { ...chart.params, lon: '121e00' } };
    expect(resolveTechniqueSnapshotForChart('givenyear', other)).toBeNull();
    expect(extractChartTechniqueContext(other, ['givenyear']).missingTechniques).toContain('星运-流年法');
    fireEvent.change(screen.getByLabelText('流年纬度度数'), { target: { value: '35' } });
    fireEvent.change(screen.getByLabelText('流年经度度数'), { target: { value: '139' } });
    expect(resolveTechniqueSnapshotForChart('givenyear', chart)?.content).toBe(previous);
    chooseSelectValue('流年相位容许度', '3');
    await waitFor(() => expect(fail).toBeTypeOf('function'));
    expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ asporb: 3, dirLat: '35n00', dirLon: '139e00' }) }));
    expect(resolveTechniqueSnapshot('givenyear')).toBeNull();
    expect(loadTechniqueSnapshot('givenyear')?.content).toBe(previous);
    await act(async () => fail(new Error('天象服务失败')));
    expect(await screen.findByText('天象服务失败')).toBeTruthy();
    expect(resolveTechniqueSnapshot('givenyear')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '提交流年设置' }));
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('givenyear', chart)?.content).toContain('相位容许度：3'));
    expect(resolveTechniqueSnapshotForChart('givenyear', chart)?.content).toContain('推运经纬度：139e00 35n00');
  });

  it('赤道与本初子午线的实算地点不会被本命坐标替代', async () => {
    rpc.mockResolvedValueOnce(mkResult('2026-01-01 12:00:00')).mockResolvedValueOnce(mkResult('2026-01-01 12:00:00', '+08:00', 0, 0));
    render(<AstroGivenYearOriginalPanel chart={chart} chartParams={chart.params} />);
    await screen.findByText(/天象时间：2026-01-01 12:00:00/);
    fireEvent.change(screen.getByLabelText('流年纬度度数'), { target: { value: '0' } });
    fireEvent.change(screen.getByLabelText('流年经度度数'), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: '提交流年设置' }));
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('givenyear', chart)?.content).toContain('推运经纬度：0e00 0n00'));
  });

  it('默认天象地点使用本命排盘的度分坐标，十进制档案不引入不同地点', async () => {
    const natal = { ...chart, params: { ...chart.params, lat: '-33.87', lon: '151.21' }, result: { ...chart.result, params: { birth: '1990-01-01 12:00:00', lat: '33s52', lon: '151e13', zone: '+08:00' } } };
    rpc.mockResolvedValueOnce(mkResult('2026-01-01 12:00:00', '+08:00', -33.8666666667, 151.2166666667));
    render(<AstroGivenYearOriginalPanel chart={natal} chartParams={natal.params} />);
    await screen.findByText(/天象时间：2026-01-01 12:00:00/);
    expect(rpc).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ dirLat: '33s52', dirLon: '151e13' }) }));
    expect(resolveTechniqueSnapshotForChart('givenyear', natal)?.content).toContain('推运经纬度：151e13 33s52');
  });

  it('旧命盘迟到响应与来源不明的旧快照不能交给 AI', async () => {
    let finishOld!: (value: any) => void;
    rpc.mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve; })).mockResolvedValueOnce(mkResult('2026-02-03 12:00:00'));
    const board = render(<AstroGivenYearOriginalPanel chart={chart} chartParams={chart.params} />);
    await waitFor(() => expect(finishOld).toBeTypeOf('function'));
    const other = { ...chart, params: { ...chart.params, date: '1991/02/03' } };
    board.rerender(<AstroGivenYearOriginalPanel chart={other} chartParams={other.params} />);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('givenyear', other)?.content).toContain('2026-02-03'));
    await act(async () => finishOld(mkResult('2026-01-01 12:00:00')));
    expect(resolveTechniqueSnapshotForChart('givenyear', other)?.content).toContain('2026-02-03');
    board.unmount();
    saveTechniqueSnapshot('givenyear', '无法确认来源的旧流年快照');
    expect(resolveTechniqueSnapshotForChart('givenyear', other)).toBeNull();
    expect(extractChartTechniqueContext(other, ['givenyear']).fullText).not.toContain('无法确认来源的旧流年快照');
  });
});

describe('流年工作台与地图选点', () => {
  const natal = mkChart();
  beforeAll(async () => { await import('../src/direction/AstroGivenYearOriginalPanel'); }, 30000);
  beforeEach(() => { rpc.mockResolvedValue(mkResult('2026-01-01 12:00:00')); });

  it('keeps the transit time zone with the time controls and the location actions together', async () => {
    render(<AstroDirectBoard chart={natal} />);
    fireEvent.click(screen.getByTitle('指定年份实时行运盘与本命'));
    await screen.findByLabelText('流年显示');
    fireEvent.click(screen.getByRole('button', { name: '流年时间选择' }));
    const time = screen.getByRole('dialog', { name: '流年时间编辑器' });
    expect(within(time).getByRole('combobox', { name: '时区' })).toBeInTheDocument();
    fireEvent.keyDown(time, { key: 'Escape' });
    expect(screen.getByLabelText('流年地点选择').parentElement).toBe(screen.getByLabelText('提交流年设置').parentElement);
    chooseSelectValue('流年显示', 'singlechart');
    expect(screen.getByLabelText('天象盘').classList.contains('direction-return-wheel')).toBe(true);
  });

  it('retains view, step, location and orb across technique switches', async () => {
    render(<AstroDirectBoard chart={natal} />);
    const open = () => fireEvent.click(screen.getByTitle('指定年份实时行运盘与本命'));
    open(); await screen.findByRole('combobox', { name: '流年显示' });
    chooseSelectValue('流年相位容许度', '3');
    fireEvent.change(screen.getByLabelText('流年纬度度数'), { target: { value: '35' } });
    fireEvent.change(screen.getByLabelText('流年经度度数'), { target: { value: '139' } });
    chooseSelectValue('流年步长', '1d');
    fireEvent.click(screen.getByRole('button', { name: '提交流年设置' }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({ method: 'transits', params: expect.objectContaining({ dirLat: '35n00', dirLon: '139e00', asporb: 3 }) })));
    chooseSelectValue('流年显示', 'singlechart');
    fireEvent.click(screen.getByTitle('各大行星象征度数弧推进'));
    open(); await screen.findByRole('combobox', { name: '流年显示' });
    expect(screen.getByRole('combobox', { name: '流年显示' })).toHaveAttribute('data-value', 'singlechart');
    expect(screen.getByRole('combobox', { name: '流年步长' })).toHaveAttribute('data-value', '1d');
    expect(screen.getByRole('combobox', { name: '流年相位容许度' })).toHaveAttribute('data-value', '3');
    expect(screen.getByLabelText('流年纬度度数')).toHaveValue(35);
    expect(screen.getByLabelText('流年经度度数')).toHaveValue(139);
  });

  it('reopens the location picker from the reference form GPS state', async () => {
    render(<AstroDirectBoard chart={natal} />);
    fireEvent.click(screen.getByTitle('指定年份实时行运盘与本命'));
    await screen.findByLabelText('流年显示');
    const open = () => fireEvent.click(screen.getByLabelText('流年地点选择'));
    const selectSouthWest = () => {
      fireEvent.change(screen.getByLabelText('手输纬度'), { target: { value: '-12.34' } });
      fireEvent.change(screen.getByLabelText('手输经度'), { target: { value: '-74.02' } });
      fireEvent.click(screen.getByRole('button', { name: '应用' })); fireEvent.click(screen.getByRole('button', { name: '确定' }));
    };
    open(); selectSouthWest();
    open(); expect(screen.getByLabelText('手输纬度')).toHaveValue('30'); expect(screen.getByLabelText('手输经度')).toHaveValue('120');
    fireEvent.click(screen.getByRole('button', { name: '取消' }));
    fireEvent.click(screen.getByLabelText('提交流年设置'));
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ method: 'transits', params: expect.objectContaining({ dirLat: '12s20', dirLon: '74w01' }) })));
    open(); expect(screen.getByLabelText('手输纬度')).toHaveValue('30'); expect(screen.getByLabelText('手输经度')).toHaveValue('120');
    selectSouthWest(); chooseSelectValue('流年相位容许度', '2');
    open(); expect(screen.getByLabelText('手输纬度')).toHaveValue('-12.34'); expect(screen.getByLabelText('手输经度')).toHaveValue('-74.02');
    fireEvent.click(screen.getByRole('button', { name: '取消' }));
    fireEvent.change(screen.getByLabelText('流年纬度度数'), { target: { value: '25' } });
    open(); expect(screen.getByLabelText('手输纬度')).toHaveValue('-12.34'); expect(screen.getByLabelText('手输经度')).toHaveValue('-74.02');
  });

  it('地图选点后修改流年分数会保留选点并等待提交', async () => {
    render(<AstroDirectBoard chart={natal} />);
    fireEvent.click(screen.getByTitle('指定年份实时行运盘与本命'));
    await screen.findByLabelText('流年显示');
    fireEvent.click(screen.getByLabelText('流年地点选择'));
    fireEvent.change(screen.getByLabelText('手输纬度'), { target: { value: '-12.34' } });
    fireEvent.change(screen.getByLabelText('手输经度'), { target: { value: '-74.02' } });
    fireEvent.click(screen.getByRole('button', { name: '应用' })); fireEvent.click(screen.getByRole('button', { name: '确定' }));
    rpc.mockClear(); chooseSelectValue('流年纬度分数', '30'); expect(rpc).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText('流年地点选择'));
    expect(screen.getByLabelText('手输纬度')).toHaveValue('-12.34'); expect(screen.getByLabelText('手输经度')).toHaveValue('-74.02');
    fireEvent.click(screen.getByRole('button', { name: '取消' })); fireEvent.click(screen.getByLabelText('提交流年设置'));
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ method: 'transits', params: expect.objectContaining({ dirLat: '12s30', dirLon: '74w01' }) })));
  });

  it.each([
    ['太阳重返本命黄经返照盘', '返照地点选择', '返照相位容许度'],
    ['月亮重返本命月运返照盘', '返照地点选择', '返照相位容许度'],
    ['指定年份实时行运盘与本命', '流年地点选择', '流年相位容许度'],
  ])('%s restores natal GPS when returning to the technique', async (title, picker, orb) => {
    render(<AstroDirectBoard chart={natal} />);
    const openTechnique = () => fireEvent.click(screen.getByTitle(title));
    openTechnique(); await screen.findByRole('button', { name: picker });
    fireEvent.click(screen.getByLabelText(picker));
    fireEvent.change(screen.getByLabelText('手输纬度'), { target: { value: '0' } });
    fireEvent.change(screen.getByLabelText('手输经度'), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: '应用' })); fireEvent.click(screen.getByRole('button', { name: '确定' }));
    chooseSelectValue(orb, '2');
    fireEvent.click(screen.getByTitle('各大行星象征度数弧推进')); openTechnique(); await screen.findByRole('button', { name: picker });
    const prefix = picker.startsWith('流年') ? '流年' : '返照';
    expect(screen.getByLabelText(`${prefix}纬度度数`)).toHaveValue(0); expect(screen.getByLabelText(`${prefix}经度度数`)).toHaveValue(0);
    fireEvent.click(screen.getByLabelText(picker));
    expect(screen.getByLabelText('手输纬度')).toHaveValue('30'); expect(screen.getByLabelText('手输经度')).toHaveValue('120');
    fireEvent.change(screen.getByLabelText('手输纬度'), { target: { value: '-12.34' } });
    fireEvent.change(screen.getByLabelText('手输经度'), { target: { value: '-74.02' } });
    fireEvent.click(screen.getByRole('button', { name: '应用' })); fireEvent.click(screen.getByRole('button', { name: '确定' }));
    fireEvent.click(screen.getByTitle('各大行星象征度数弧推进')); openTechnique(); await screen.findByRole('button', { name: picker });
    expect(screen.getByLabelText(`${prefix}纬度度数`)).toHaveValue(0); expect(screen.getByLabelText(`${prefix}经度度数`)).toHaveValue(0);
  });

  it.each([
    ['太阳重返本命黄经返照盘', '返照', 'solar_lunar_return', 'returnLat', 'returnLon'],
    ['月亮重返本命月运返照盘', '返照', 'solar_lunar_return', 'returnLat', 'returnLon'],
    ['指定年份实时行运盘与本命', '流年', 'transits', 'dirLat', 'dirLon'],
  ])('%s 保留表单中选择的南纬和西经零度', async (title, prefix, method, latKey, lonKey) => {
    render(<AstroDirectBoard chart={natal} />);
    fireEvent.click(screen.getByTitle(title)); await screen.findByLabelText(`${prefix}纬度方向`);
    fireEvent.change(screen.getByLabelText(`${prefix}纬度度数`), { target: { value: '0' } });
    chooseSelectValue(`${prefix}纬度分数`, '00'); chooseSelectValue(`${prefix}纬度方向`, 's');
    fireEvent.change(screen.getByLabelText(`${prefix}经度度数`), { target: { value: '0' } });
    chooseSelectValue(`${prefix}经度分数`, '00'); chooseSelectValue(`${prefix}经度方向`, 'w');
    expect(screen.getByRole('combobox', { name: `${prefix}纬度方向` })).toHaveAttribute('data-value', 's');
    expect(screen.getByRole('combobox', { name: `${prefix}经度方向` })).toHaveAttribute('data-value', 'w');
    fireEvent.click(screen.getByLabelText(prefix === '流年' ? '提交流年设置' : '提交返照设置'));
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ method, params: expect.objectContaining({ [latKey]: '0s00', [lonKey]: '0w00' }) })));
  });
});

describe('原生推运回访性能', () => {
  const sourceId = 'revisit-natal';
  const natal = { ...mkChart(), calculationId: sourceId };
  const result = mkResult('2026-01-01 12:00:00');
  type Kind = 'solar_arc' | 'profection' | 'transits' | 'solar' | 'lunar';
  const panel = (kind: Kind, chart: any, session: any, onSessionChange: (session: any) => void) => {
    const props = { chart, chartParams: chart.params, savedSession: session, onSessionChange };
    if (kind === 'solar_arc') return <AstroSolarArcOriginalPanel {...props} />;
    if (kind === 'profection') return <AstroProfectionOriginalPanel {...props} />;
    if (kind === 'transits') return <AstroGivenYearOriginalPanel {...props} />;
    return <AstroSolarLunarReturnOriginalPanel {...props} type={kind} />;
  };
  beforeEach(() => { setDirectionCalculationCacheSource(null); setDirectionCalculationCacheSource(sourceId); rpc.mockResolvedValue(result); });

  it.each(['solar_arc', 'profection', 'transits', 'solar', 'lunar'] as Kind[])('%s 切走再回来时展示计算结果并复用同一请求', async kind => {
    let session: any; const save = (value: any) => { session = value; };
    const first = render(panel(kind, natal, undefined, save));
    await screen.findByText('结果星盘'); expect(rpc).toHaveBeenCalledTimes(1); expect(session).toBeTruthy();
    first.unmount();
    render(panel(kind, natal, session, save));
    await screen.findByText('结果星盘'); expect(rpc).toHaveBeenCalledTimes(1);
  });

  it('太阳弧更改参数、主动确定和切换本命代次都使用新计算', async () => {
    let session: any; const save = (value: any) => { session = value; };
    const view = render(panel('solar_arc', natal, undefined, save));
    await screen.findByText('结果星盘');
    chooseSelectValue('太阳弧相位容许度', '3');
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(2)); expect(rpc.mock.calls[1][1].params.asporb).toBe(3);
    fireEvent.click(screen.getByRole('button', { name: '确定' }));
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(3));
    view.unmount();
    const next = { ...natal, calculationId: 'new-natal' };
    setDirectionCalculationCacheSource(next.calculationId);
    render(panel('solar_arc', next, session, save));
    await screen.findByText('结果星盘'); expect(rpc).toHaveBeenCalledTimes(4);
  });

  it('太阳弧失败的结果不复用，重新进入可重试', async () => {
    rpc.mockResolvedValueOnce({ chart: {} }).mockResolvedValue(result);
    let session: any; const save = (value: any) => { session = value; };
    const first = render(panel('solar_arc', natal, undefined, save));
    expect(await screen.findByRole('alert')).toHaveTextContent('计算结果缺少星体位置');
    first.unmount();
    render(panel('solar_arc', natal, session, save));
    await screen.findByText('结果星盘'); expect(rpc).toHaveBeenCalledTimes(2);
  });

  it('太阳弧空星体结果不会在再次进入时被当作有效缓存', async () => {
    rpc.mockResolvedValueOnce({ ...result, chart: { objects: [], aspects: [] } }).mockResolvedValue(result);
    let session: any; const save = (value: any) => { session = value; };
    const first = render(panel('solar_arc', natal, undefined, save));
    await screen.findByText('结果星盘'); first.unmount();
    render(panel('solar_arc', natal, session, save));
    await screen.findByText('结果星盘'); expect(rpc).toHaveBeenCalledTimes(2);
  });

  it('回归轴切走再回来时复用完整年表，改变年数时计算新范围', async () => {
    rpc.mockImplementation(async (_e, request) => ({
      rows: Array.from({ length: request.params.count }, (_, i) => {
        const year = request.params.startYear + i;
        return { year, solarReturn: { datetime: `${year}-01-01 10:00:00` }, lunarReturn: { datetime: `${year}-01-15 10:00:00` }, solarAsc: { id: 'Asc', lon: 7.23 }, lunarAsc: { id: 'Asc', lon: 52.83 } };
      }),
    }));
    const first = render(<AstroReturnTimelineOriginalPanel chart={natal} />);
    await screen.findByRole('table', { name: '太阳月亮返照时间轴' }); expect(rpc).toHaveBeenCalledTimes(1);
    first.unmount();
    render(<AstroReturnTimelineOriginalPanel chart={natal} />);
    const table = await screen.findByRole('table', { name: '太阳月亮返照时间轴' });
    expect(table.querySelectorAll('tbody tr')).toHaveLength(12); expect(rpc).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getByLabelText('回归轴年数'), { target: { value: '2' } });
    await waitFor(() => expect(table.querySelectorAll('tbody tr')).toHaveLength(2)); expect(rpc).toHaveBeenCalledTimes(2);
  });

  it('主限法切走再回来时复用事件表，修改流派后重新计算', async () => {
    rpc.mockResolvedValue({ pdlist: [[8.4, 'N_Sun_0', 'N_Mercury_0', 'Z', '1998-05-29 12:00:00']], count: 1, projection: 'ptolemy', limitations: [] });
    const first = render(<AstroPrimaryDirectionTable chart={natal} chartParams={natal.params} />);
    await screen.findAllByText('1998-05-29 12:00:00'); expect(rpc).toHaveBeenCalledTimes(1);
    first.unmount();
    render(<AstroPrimaryDirectionTable chart={natal} chartParams={natal.params} />);
    await screen.findAllByText('1998-05-29 12:00:00'); expect(rpc).toHaveBeenCalledTimes(1);
    chooseSelectValue('主限流派', 'hellenistic'); fireEvent.click(screen.getByRole('button', { name: '重新计算' }));
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(2));
  });
});

describe('推运容许度与内外圈切换', () => {
  const natal = mkChart();
  beforeEach(() => { rpc.mockResolvedValue(mkResult('2026-01-01 12:00:00', '+08:00', 30, 120, true)); });

  it('流年容许度立即重算并更新 AI 快照，并采用当前编辑的地点', async () => {
    render(<AstroGivenYearOriginalPanel chart={natal} chartParams={natal.params} />);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('givenyear', natal)?.content).toContain('相位容许度：1'));
    fireEvent.change(screen.getByLabelText('流年纬度度数'), { target: { value: '35' } });
    fireEvent.change(screen.getByLabelText('流年经度度数'), { target: { value: '139' } });
    rpc.mockClear(); chooseSelectValue('流年相位容许度', '3');
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ method: 'transits', params: expect.objectContaining({ asporb: 3, dirLat: '35n00', dirLon: '139e00' }) })));
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('givenyear', natal)?.content).toContain('相位容许度：3'));
    expect(screen.getByLabelText('流年纬度度数')).toHaveValue(35);
    fireEvent.click(screen.getByRole('button', { name: '提交流年设置' }));
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ asporb: 3, dirLat: '35n00', dirLon: '139e00' }) })));
  });

  it.each(['solar', 'lunar'] as const)('%s 返照容许度立即重算并更新 AI 快照，并采用当前编辑的地点', async type => {
    render(<AstroSolarLunarReturnOriginalPanel type={type} chart={natal} chartParams={natal.params} />);
    const key = type === 'solar' ? 'solarreturn' : 'lunarreturn';
    await waitFor(() => expect(resolveTechniqueSnapshotForChart(key, natal)?.content).toContain('相位容许度：1'));
    fireEvent.click(screen.getByRole('checkbox', { name: '返照地点不同于本命地' }));
    fireEvent.change(screen.getByLabelText('返照地点纬度'), { target: { value: '40n43' } });
    fireEvent.change(screen.getByLabelText('返照地点经度'), { target: { value: '74w00' } });
    rpc.mockClear(); chooseSelectValue('返照相位容许度', '3');
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(1));
    expect(rpc.mock.calls[0][1]).toMatchObject({ method: 'solar_lunar_return', params: expect.objectContaining({ asporb: 3, returnLat: '40n43', returnLon: '74w00' }) });
    await waitFor(() => expect(resolveTechniqueSnapshotForChart(key, natal)?.content).toContain('相位容许度：3'));
    expect(screen.getByLabelText('返照地点纬度')).toHaveValue('40n43');
    fireEvent.click(screen.getByRole('button', { name: '提交返照设置' }));
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ asporb: 3, returnLat: '40n43', returnLon: '74w00' }) })));
  });

  it.each([
    { name: '小限', method: 'profection', orb: '小限相位容许度', node: '小限交点逆移', panel: () => <AstroProfectionOriginalPanel chart={natal} chartParams={natal.params} /> },
    { name: '太阳弧', method: 'solar_arc', orb: '太阳弧相位容许度', node: '太阳弧交点逆移', panel: () => <AstroSolarArcOriginalPanel chart={natal} chartParams={natal.params} /> },
    { name: '行星弧', method: 'planetary_arc', orb: '相位容许度', node: '交点逆旋', panel: () => <AstroPlanetaryArcNativePanel chart={natal} chartParams={natal.params} /> },
  ])('$name 容许度和交点逆移各自即时重算', async ({ method, orb, node, panel }) => {
    render(panel());
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({ method })));
    rpc.mockClear(); chooseSelectValue(orb, '3');
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ method, params: expect.objectContaining({ asporb: 3, nodeRetrograde: false }) })));
    rpc.mockClear(); const changed = vi.fn(); window.addEventListener(DIRECTED_FIGURES_SETTINGS_EVENT, changed);
    try {
      chooseSelectValue(node, 'true');
      expect(changed).toHaveBeenCalledTimes(1);
      expect(JSON.parse(localStorage.getItem('horosa.direction.settings.v1') || '{}').values.nodeRetrograde).toBe(true);
      await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ method, params: expect.objectContaining({ asporb: 3, nodeRetrograde: true }) })));
      if (method === 'profection') {
        changed.mockClear(); chooseSelectValue('小限起算点', 'moon'); expect(changed).toHaveBeenCalledTimes(1);
        expect(JSON.parse(localStorage.getItem('horosa.direction.settings.v1') || '{}').values.profStart).toBe('moon');
        changed.mockClear(); fireEvent.click(screen.getByRole('tab', { name: '月' })); expect(changed).toHaveBeenCalledTimes(1);
        expect(JSON.parse(localStorage.getItem('horosa.direction.settings.v1') || '{}').values.profGrain).toBe('m');
      }
    } finally { window.removeEventListener(DIRECTED_FIGURES_SETTINGS_EVENT, changed); }
  });

  it.each([
    { method: 'profection', orb: '小限相位容许度', panel: (chart: any) => <AstroProfectionOriginalPanel chart={chart} chartParams={chart.params} /> },
    { method: 'solar_arc', orb: '太阳弧相位容许度', panel: (chart: any) => <AstroSolarArcOriginalPanel chart={chart} chartParams={chart.params} /> },
    { method: 'planetary_arc', orb: '相位容许度', panel: (chart: any) => <AstroPlanetaryArcNativePanel chart={chart} chartParams={chart.params} /> },
  ])('$method 设置重算使用目标时刻纪元', async ({ method, orb, panel }) => {
    render(panel({ ...natal, params: { ...natal.params, date: '-0044/01/01' } }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({ method, params: expect.objectContaining({ ad: -1 }) })));
    chooseSelectValue(orb, '3');
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ method, params: expect.objectContaining({ asporb: 3, ad: 1 }) })));
  });

  it.each(['solar', 'lunar'] as const)('%s 返照单盘禁用内外圈，对比盘可切换并保留设置', async type => {
    const res = mkResult('2026-01-01 12:00:00', '+08:00', 30, 120, true);
    rpc.mockResolvedValue({ ...res, secLuneReturn: res });
    render(<AstroSolarLunarReturnOriginalPanel type={type} chart={natal} chartParams={natal.params} />);
    await waitForReturnView('对比盘');
    const inverse = screen.getByRole('combobox', { name: '双盘内外圈' });
    expect(inverse).toBeDisabled(); expect(inverse.closest('[title]')).toHaveAttribute('title', '仅在对比盘视图生效');
    changeReturnView('对比盘'); expect(inverse).toBeEnabled(); chooseSelectValue('双盘内外圈', 'return');
    expect(inverse).toHaveAttribute('data-value', 'return'); changeReturnView('原命盘');
    expect(inverse).toBeDisabled(); expect(inverse).toHaveAttribute('data-value', 'return');
    if (type === 'lunar') {
      changeReturnView('第二返照对比盘'); expect(inverse).toBeEnabled(); expect(inverse).toHaveAttribute('data-value', 'return');
      changeReturnView('第二返照盘'); expect(inverse).toBeDisabled();
    }
  });

  it('流年单盘禁用内外圈，对比盘可切换并持久保存', async () => {
    const first = render(<AstroGivenYearOriginalPanel chart={natal} chartParams={natal.params} />);
    await screen.findByLabelText('流年显示');
    const inverse = screen.getByRole('combobox', { name: '流年双盘内外圈' });
    expect(inverse).toBeEnabled(); chooseSelectValue('流年双盘内外圈', 'transit');
    for (const value of ['singlechart', 'nautalchart']) {
      chooseSelectValue('流年显示', value);
      expect(inverse).toBeDisabled(); expect(inverse).toHaveAttribute('data-value', 'transit');
      expect(inverse.closest('[title]')).toHaveAttribute('title', '仅在对比盘视图生效');
    }
    chooseSelectValue('流年显示', 'doublechart'); expect(inverse).toBeEnabled(); expect(inverse).toHaveAttribute('data-value', 'transit');
    first.unmount(); render(<AstroGivenYearOriginalPanel chart={natal} chartParams={natal.params} />);
    await screen.findByLabelText('流年显示');
    expect(screen.getByRole('combobox', { name: '流年双盘内外圈' })).toHaveAttribute('data-value', 'transit');
  });
});

describe('3.13.2 星运快捷时间', () => {
  const natal = mkChart({ zone: '+05:30' });
  beforeEach(() => { rpc.mockResolvedValue(mkResult('2026-01-01 12:00:00', '+05:30')); });

  it('流年双击输入完整时间，保留地点时区并以同一时刻重算', async () => {
    render(<AstroGivenYearOriginalPanel chart={natal} />);
    await waitFor(() => expect(rpc).toHaveBeenCalled());
    fireEvent.doubleClick(screen.getByRole('button', { name: '流年时间选择' }));
    fireEvent.change(screen.getByLabelText('流年快捷时间'), { target: { value: '２０２４-０２-２９ ０９:０８:０７' } });
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ method: 'transits', params: expect.objectContaining({ datetime: '2024-02-29 09:08:07', dirZone: '+05:30' }) })));
    expect(screen.queryByLabelText('流年快捷时间')).toBeNull();
  });

  it('拒绝无效日期而不重算，取消不改变原时间，短输入补齐', async () => {
    render(<AstroGivenYearOriginalPanel chart={natal} />);
    await waitFor(() => expect(rpc).toHaveBeenCalled());
    rpc.mockClear();
    fireEvent.doubleClick(screen.getByRole('button', { name: '流年时间选择' }));
    fireEvent.change(screen.getByLabelText('流年快捷时间'), { target: { value: '15821010010203' } });
    expect(screen.getByRole('alert')).toHaveTextContent('快捷时间无效'); expect(rpc).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByLabelText('流年快捷时间'), { key: 'Escape' }); expect(rpc).not.toHaveBeenCalled();
    fireEvent.doubleClick(screen.getByRole('button', { name: '流年时间选择' }));
    fireEvent.change(screen.getByLabelText('流年快捷时间'), { target: { value: '2006' } });
    fireEvent.keyDown(screen.getByLabelText('流年快捷时间'), { key: 'Enter' });
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ method: 'transits', params: expect.objectContaining({ datetime: '2006-01-01 00:00:00', dirZone: '+05:30' }) })));
  });

  it.each(['solar', 'lunar'] as const)('%s 返照将快捷输入的日期与时刻一起传给求根', async type => {
    render(<AstroSolarLunarReturnOriginalPanel type={type} chart={natal} />);
    await waitFor(() => expect(rpc).toHaveBeenCalled());
    const prefix = type === 'solar' ? '太阳返照' : '月亮返照';
    fireEvent.doubleClick(screen.getByRole('button', { name: `${prefix}时间选择` }));
    fireEvent.change(screen.getByLabelText(`${prefix}快捷时间`), { target: { value: '20271231235959' } });
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ method: 'solar_lunar_return', params: expect.objectContaining({ returnType: type, targetDate: '2027/12/31', targetTime: '23:59:59', returnZone: '+05:30' }) })));
  });

  it.each([
    ['小限', 'profection', AstroProfectionOriginalPanel],
    ['太阳弧', 'solar_arc', AstroSolarArcOriginalPanel],
    ['行星弧', 'planetary_arc', AstroPlanetaryArcNativePanel],
  ] as const)('%s 快输一次性应用日期和秒数', async (name, method, Panel) => {
    render(<Panel chart={natal} />);
    await waitFor(() => expect(rpc).toHaveBeenCalled());
    rpc.mockClear();
    fireEvent.doubleClick(screen.getByRole('button', { name: `${name}时间选择` }));
    fireEvent.change(screen.getByLabelText(`${name}快捷时间`), { target: { value: '20271231235959' } });
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ method, params: expect.objectContaining({ datetime: '2027-12-31 23:59:59', dirZone: '+05:30', ad: 1 }) })));
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it('主限盘快输不被首次请求的延迟结果覆盖', async () => {
    const pending: Array<(value: any) => void> = [];
    rpc.mockImplementation(() => new Promise(resolve => pending.push(resolve)));
    render(<PrimaryDateChartPanel chart={{ params: { ...natal.params, unused: undefined }, chart: natal.result.chart }} />);
    await waitFor(() => expect(pending.length).toBeGreaterThan(0));
    const oldRequests = pending.slice();
    fireEvent.doubleClick(screen.getByRole('button', { name: '主限盘时间选择' }));
    fireEvent.change(screen.getByLabelText('主限盘快捷时间'), { target: { value: '20271231235959' } });
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ method: 'primary_directed_chart', params: expect.objectContaining({ datetime: '2027-12-31 23:59:59' }) })));
    expect(pending.length).toBeGreaterThan(oldRequests.length);
    oldRequests.forEach(resolve => resolve({ ...mkResult('2026-01-01 12:00:00', '+05:30'), arc: 1 }));
    await waitFor(() => expect(screen.getByRole('button', { name: '主限盘时间选择' })).toHaveTextContent('2027-12-31 23:59:59'));
  });

  it('波斯向运快输遵循参考端分钟精度与本命时区', async () => {
    render(<AstroPersianOriginalPanel chart={natal} />);
    await waitFor(() => expect(rpc).toHaveBeenCalled());
    rpc.mockClear();
    fireEvent.doubleClick(screen.getByRole('button', { name: '波斯向运时间选择' }));
    fireEvent.change(screen.getByLabelText('波斯向运快捷时间'), { target: { value: '20271231235959' } });
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ method: 'persianchart', params: expect.objectContaining({ datetime: '2027-12-31 23:59', dirZone: '+05:30' }) })));
  });

  it.each([['neroman', '演进推运'], ['bezzafigure', '推运图'], ['jayprofection', '周日小限']] as const)('%s 快输保持本命时区及秒数', async (method, name) => {
    render(<AstroDirectedFiguresPanel method={method} chart={natal} />);
    await waitFor(() => expect(rpc).toHaveBeenCalled());
    rpc.mockClear();
    fireEvent.doubleClick(screen.getByRole('button', { name: `${name}时间选择` }));
    fireEvent.change(screen.getByLabelText(`${name}快捷时间`), { target: { value: '20271231235959' } });
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ method, params: expect.objectContaining({ targetDate: '2027/12/31', targetTime: '23:59:59', zone: '+05:30' }) })));
    expect(rpc).toHaveBeenCalledTimes(1);
  });
});
