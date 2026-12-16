import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AstroPrenatalSyzygyOriginalPanel } from '../src/direction/AstroPredictiveOriginalPanels';
import { AstroExtraReturnsOriginalPanel } from '../src/direction/AstroExtraReturnsOriginalPanel';
import { TestDirectionBoard as AstroDirectBoard } from './support/directionRadixFixture';
import { DIRECTION_TECHNIQUES } from '../src/direction/directionConstants';
import { ChartDisplayOptions } from '../src/renderers/astroSettings/ChartDisplayOptions';
import { __resetTechniqueSnapshots, loadTechniqueSnapshot, resolveTechniqueSnapshotForChart, setDirectionSnapshotSource } from '../src/ai/techniqueSnapshots';
import { sourceSignature } from '../src/ai/sourceIdentity';
import { chooseSelectValue } from './helpers/select';

const native = vi.hoisted(() => ({ enabled: true, invoke: vi.fn(), calculate: vi.fn() }));
vi.mock('../src/platform/tauriBridge', () => ({ isTauri: () => native.enabled, invokeUniversalBackendRpc: native.invoke, calculateChartNative: native.calculate }));

const houses = Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: i * 30 }));
const natal: any = { params: { date: '2000/01/01', time: '12:00:00', zone: '+08:00', lat: '30n00', lon: '120e00', hsys: 1, zodiacal: 0 }, result: { chart: { houses, objects: [{ id: 'Sun', lon: 280, sign: 'Capricorn', signlon: 10 }] } } };
const fullSyzygy = { type: 'full', jd: 2460394.7919, datetime: '2024-03-25 07:00:20', date: '2024-03-25', time: '07:00:20', sunLon: 5.1207, moonLon: 185.1207, daysBeforeBirth: 2.208, hylegBody: 'Moon', hylegDegree: 185.1207, hylegSign: 'Libra', hylegSignlon: 5.1207 };
const derived = (objects: any[]) => ({ result: { chart: { houses, objects } } });
const dispatchRefresh = () => { const detail: { module: string; snapshotText?: string } = { module: 'prenatalsyzygy' }; act(() => window.dispatchEvent(new CustomEvent('xuanyu:refresh-module-snapshot', { detail }))); return detail; };

beforeEach(() => { localStorage.clear(); __resetTechniqueSnapshots(); native.enabled = false; native.invoke.mockReset(); native.calculate.mockReset(); });
afterEach(() => { vi.restoreAllMocks(); __resetTechniqueSnapshots(); });

describe('Windows 星运产前朔望 + 多重回归真实原生调用与交互', () => {
  const chart = { kind: 'astrology', name: '原版测试盘', params: { date: '2000/01/01', time: '12:00:00', zone: '+08:00', lat: '39n54', lon: '116e24' }, result: { chart: { objects: [{ id: 'Sun', lon: 280.1, sign: 'Capricorn', signlon: 10.1 }, { id: 'Moon', lon: 220.6, sign: 'Scorpio', signlon: 10.6 }] } } };
  const originalSyzygy = { type: 'new', jd: 2451543.12345, datetime: '1999-12-30 22:57:00', date: '1999-12-30', time: '22:57:00', sunLon: 278.1234, moonLon: 278.1233, daysBeforeBirth: 1.234, hylegBody: 'Sun', hylegDegree: 278.1234, hylegSign: 'Capricorn', hylegSignlon: 8.1234 };
  const returns = { body: 'Saturn', natalLon: 52.123, returns: [{ which: 1, date: '2028-06-01', time: '10:05:00', jd: 2461923.1, passes: [{ pass: 1, date: '2028-06-01', time: '10:05:00', jd: 2461923.1, retrograde: false }, { pass: 2, date: '2028-07-02', time: '12:00:00', jd: 2461954.1, retrograde: true }, { pass: 3, date: '2028-08-03', time: '11:00:00', jd: 2461986.1, retrograde: false }] }, { which: 2, date: '2059-03-04', time: '08:00:00', jd: 2473152.2, estimated: true, passes: [{ pass: 1, date: '2059-03-04', time: '08:00:00', jd: 2473152.2, retrograde: false }] }] };
  beforeEach(() => {
    native.enabled = true;
    native.invoke.mockImplementation(async (_method, args) => (args?.method === 'prenatal_syzygy' ? originalSyzygy : returns));
    native.calculate.mockResolvedValue({ result: { chart: { objects: [{ id: 'Sun', lon: 278.1234, sign: 'Capricorn', signlon: 8.1234 }, { id: 'Moon', lon: 278.1233, sign: 'Capricorn', signlon: 8.1233 }] } } });
  });

  it('切换到缺少本命资料时结束多重回归加载并忽略旧结果', async () => {
    let resolve!: (value: any) => void;
    native.invoke.mockReturnValue(new Promise(r => { resolve = r; }));
    const { rerender } = render(<AstroExtraReturnsOriginalPanel chart={chart} />);
    expect(screen.getByTestId('technique-skeleton')).toHaveTextContent('正在计算返照时刻');
    rerender(<AstroExtraReturnsOriginalPanel />);
    expect(screen.getByText(/需要真实本命星盘/)).toBeTruthy();
    expect(screen.queryByTestId('technique-skeleton')).toBeNull();
    resolve(returns);
    await waitFor(() => expect(screen.queryAllByLabelText('多重回归结果')).toHaveLength(0));
  });

  it('33个星运目录均有独立技法并能从导航进入产前朔望', async () => {
    expect(DIRECTION_TECHNIQUES).toHaveLength(33);
    expect(new Set(DIRECTION_TECHNIQUES.map(x => x.key)).size).toBe(33);
    expect(DIRECTION_TECHNIQUES.map(x => x.key)).toEqual(expect.arrayContaining(['neroman', 'bezzafigure', 'jayprofection', 'michon', 'timelords']));
    render(<AstroDirectBoard chart={chart} />);
    fireEvent.click(screen.getAllByTitle(/瑞士星历回溯出生前最后朔望/)[0]);
    expect(await screen.findByText('朔（日月合）')).toBeTruthy();
    expect(native.invoke).toHaveBeenCalledWith('astro_predictive_native', { method: 'prenatal_syzygy', params: expect.objectContaining({ date: '2000/01/01', time: '12:00:00', zone: '+08:00', lat: expect.anything(), lon: expect.anything() }) });
    await waitFor(() => expect(native.calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'astrology', name: '产前朔望', fullAstrology: true, chartDefaults: 'derived', params: expect.objectContaining({ date: '1999-12-30', time: '22:57:00' }) })));
    expect(screen.getByText('1.23 天')).toBeTruthy();
    expect(screen.getByText(/取度发光体/)).toBeTruthy();
    expect(screen.getAllByText(/摩羯 8.12°/).length).toBeGreaterThan(0);
  });

  it('多重回归星体与次数、逆行三过及失败标记不会丢失', async () => {
    render(<AstroExtraReturnsOriginalPanel chart={chart} />);
    expect((await screen.findAllByText(/2028-06-01/)).length).toBeGreaterThan(0);
    expect(screen.getByText(/第 2 过（逆）/)).toBeTruthy();
    expect(screen.getByText(/本命黄经 52\.12°/)).toBeTruthy();
    chooseSelectValue('多重回归星体', 'Node');
    await waitFor(() => expect(native.invoke).toHaveBeenCalledWith('astro_predictive_native', { method: 'planetreturn', params: expect.objectContaining({ body: 'Node', count: 5 }) }));
  });

  it('网页环境同样调用真实原生程序；缺少真实本命时不得出现模拟时间表', async () => {
    native.enabled = false;
    const { rerender } = render(<AstroPrenatalSyzygyOriginalPanel chart={chart} />);
    expect(await screen.findByText('朔（日月合）')).toBeTruthy();
    expect(native.invoke).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({ method: 'prenatal_syzygy' }));
    rerender(<AstroExtraReturnsOriginalPanel chart={chart} />);
    expect((await screen.findAllByText(/2028-06-01/)).length).toBeGreaterThan(0);
    native.enabled = true;
    const before = native.invoke.mock.calls.length;
    rerender(<AstroExtraReturnsOriginalPanel />);
    expect(screen.getByText(/需要真实本命星盘/)).toBeTruthy();
    expect(screen.queryAllByLabelText('多重回归结果')).toHaveLength(0);
    expect(native.invoke).toHaveBeenCalledTimes(before);
  });

  it('原生程序错误时展示失败原因，不隐式返回平均周期伪精算', async () => {
    native.invoke.mockRejectedValueOnce(new Error('Swiss Ephemeris data unavailable'));
    render(<AstroExtraReturnsOriginalPanel chart={chart} />);
    expect(await screen.findByText(/暂无返照数据/)).toBeTruthy();
    expect(screen.queryAllByLabelText('多重回归结果')).toHaveLength(0);
  });

  it('从完整星运导航打开多重回归并有三回星体说明', async () => {
    render(<AstroDirectBoard chart={chart} />);
    fireEvent.click(screen.getAllByTitle(/土星木星真月交精确返照与逆行三过/)[0]);
    const panel = await screen.findByLabelText('多重回归瑞士星历');
    expect(within(panel).getByLabelText('多重回归星体')).toBeTruthy();
    expect(await screen.findByText(/本命黄经 52\.12°/)).toBeTruthy();
  });
});

describe('产前朔望位置表与设置更新', () => {
  const natalNoHsys: any = { params: { date: '2000/01/01', time: '12:00:00', zone: '+08:00', lat: '30n00', lon: '120e00' }, result: { chart: { houses, objects: [{ id: 'Sun', lon: 280, sign: 'Capricorn', signlon: 10 }] } } };
  const syzygy = { type: 'full', jd: 2460394.79, datetime: '2024-03-25 07:00:20', date: '2024-03-25', time: '07:00:20', sunLon: 5.12, moonLon: 185.12, daysBeforeBirth: 2.2, hylegBody: 'Moon', hylegSign: 'Libra', hylegSignlon: 5.12 };
  beforeEach(() => { native.invoke.mockResolvedValue(syzygy); });

  it('位置表按参考顺序显示朔望盘座度、宫位和逆行，并保留缺失值', async () => {
    native.calculate.mockResolvedValue(derived([
      { id: 'Moon', lon: 185.12, sign: 'Libra', signlon: 5.12, house: 'House7', lonspeed: -0.25 }, { id: 'Sun', lon: 5.12, sign: 'Aries', signlon: 5.12, house: 1, lonspeed: 1 },
      { id: 'Mercury', lon: 32, sign: 'Taurus', signlon: 2, house: null, lonspeed: null }, { id: 'Venus', lon: 40, sign: 'Taurus', signlon: 10, house: 'House-4', lonspeed: '-Infinity' },
      { id: 'North Node', lon: 44 }, { id: 'Unknown', lon: 70, sign: 'Gemini', signlon: 10, house: 'House3' },
    ]));
    render(<AstroPrenatalSyzygyOriginalPanel chart={natalNoHsys} />);
    const table = await screen.findByRole('table', { name: '朔望盘位置' });
    const workspace = screen.getByLabelText('产前朔望瑞士星历');
    expect(workspace).toHaveAttribute('data-workbench-columns', 'chart-side');
    expect(workspace.children).toHaveLength(2);
    expect(workspace.lastElementChild).toContainElement(screen.getByLabelText('产前朔望摘要'));
    expect(within(table).getAllByRole('row').map(row => row.textContent)).toEqual(['点位置宫逆行', expect.stringContaining('日牡羊 5.12°1 宫—'), expect.stringContaining('月天秤 5.12°7 宫逆'), expect.stringContaining('水金牛 2.00°——'), expect.stringContaining('金金牛 10.00°——')]);
    expect(within(table).queryByText('Unknown')).toBeNull();
    expect(within(table).queryByText('北交点')).toBeNull();
  });

  it('换命盘时立即隐藏旧位置，新盘就绪后显示新表', async () => {
    let finish!: (value: any) => void;
    native.calculate.mockResolvedValueOnce(derived([{ id: 'Sun', lon: 5, sign: 'Aries', signlon: 5, house: 'House1' }])).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const page = render(<AstroPrenatalSyzygyOriginalPanel chart={natalNoHsys} />);
    expect(await screen.findByRole('table', { name: '朔望盘位置' })).toHaveTextContent('牡羊 5.00°');
    page.rerender(<AstroPrenatalSyzygyOriginalPanel chart={{ ...natalNoHsys, params: { ...natalNoHsys.params, date: '2001/01/01' } }} />);
    expect(screen.queryByRole('table', { name: '朔望盘位置' })).toBeNull();
    await act(async () => { await Promise.resolve(); });
    await act(async () => { finish(derived([{ id: 'Moon', lon: 190, sign: 'Libra', signlon: 10, house: 'House2' }])); });
    expect(await screen.findByRole('table', { name: '朔望盘位置' })).toHaveTextContent('天秤 10.00°');
    expect(screen.getByRole('table', { name: '朔望盘位置' })).not.toHaveTextContent('牡羊 5.00°');
  });

  it('同一出生资料调整设置时保留旧表并提示更新，迟到结果不能覆盖新表或快照', async () => {
    native.invoke.mockResolvedValueOnce(syzygy).mockResolvedValueOnce({ ...syzygy, datetime: '2024-03-24 07:00:20', date: '2024-03-24' }).mockResolvedValueOnce({ ...syzygy, datetime: '2024-03-23 07:00:20', date: '2024-03-23' });
    let finishFirst!: (value: any) => void, finishSecond!: (value: any) => void;
    native.calculate.mockResolvedValueOnce(derived([{ id: 'Sun', lon: 5, sign: 'Aries', signlon: 5, house: 'House1' }])).mockImplementationOnce(() => new Promise(resolve => { finishFirst = resolve; })).mockImplementationOnce(() => new Promise(resolve => { finishSecond = resolve; }));
    const page = render(<AstroPrenatalSyzygyOriginalPanel chart={natalNoHsys} />);
    expect(await screen.findByRole('table', { name: '朔望盘位置' })).toHaveTextContent('牡羊 5.00°');
    const first = { ...natalNoHsys, params: { ...natalNoHsys.params, hsys: 1 } };
    page.rerender(<AstroPrenatalSyzygyOriginalPanel chart={first} />);
    await waitFor(() => expect(finishFirst).toBeTypeOf('function'));
    expect(screen.getByRole('table', { name: '朔望盘位置' })).toHaveTextContent('牡羊 5.00°');
    expect(screen.getByText('更新中…')).toBeTruthy();
    expect(screen.getByLabelText('产前朔望摘要')).toHaveTextContent('2024-03-25 07:00:20');
    expect(resolveTechniqueSnapshotForChart('prenatalsyzygy', natalNoHsys)).toBeNull();
    expect(resolveTechniqueSnapshotForChart('prenatalsyzygy', first)).toBeNull();
    const second = { ...natalNoHsys, params: { ...natalNoHsys.params, hsys: 2 } };
    page.rerender(<AstroPrenatalSyzygyOriginalPanel chart={second} />);
    await waitFor(() => expect(finishSecond).toBeTypeOf('function'));
    expect(screen.getByRole('table', { name: '朔望盘位置' })).toHaveTextContent('牡羊 5.00°');
    await act(async () => { finishSecond(derived([{ id: 'Moon', lon: 190, sign: 'Libra', signlon: 10, house: 'House2' }])); });
    expect(await screen.findByRole('table', { name: '朔望盘位置' })).toHaveTextContent('天秤 10.00°');
    expect(screen.getByLabelText('产前朔望摘要')).toHaveTextContent('2024-03-23 07:00:20');
    await act(async () => { finishFirst(derived([{ id: 'Sun', lon: 40, sign: 'Taurus', signlon: 10, house: 'House3' }])); });
    expect(screen.getByRole('table', { name: '朔望盘位置' })).toHaveTextContent('天秤 10.00°');
    expect(screen.queryByText('更新中…')).toBeNull();
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('prenatalsyzygy', second)?.content).toContain('| 月 | 天秤 | 10.00° |'));
    expect(resolveTechniqueSnapshotForChart('prenatalsyzygy', second)?.content).not.toContain('金牛');
  });
});

describe('产前朔望参考页面和真实数据', () => {
  const syzygyChart = { params: { ...natal.params, date: fullSyzygy.date, time: fullSyzygy.time }, result: { chart: { houses, objects: [{ id: 'Sun', lon: 5.1207, sign: 'Aries', signlon: 5.1207 }, { id: 'Moon', lon: 185.1207, sign: 'Libra', signlon: 5.1207 }] } } };
  beforeEach(() => { native.invoke.mockResolvedValue(fullSyzygy); native.calculate.mockResolvedValue(syzygyChart); });

  it('显示独立盘、摘要和取度，太阳与月亮按各自黄经显示星座', async () => {
    render(<AstroPrenatalSyzygyOriginalPanel chart={natal} />);
    const summary = await screen.findByLabelText('产前朔望摘要');
    expect(within(summary).getAllByRole('row').map(r => r.textContent)).toEqual(['项值', '类型望（日月冲）', '时刻2024-03-25 07:00:20', '出生前2.21 天']);
    expect(summary.textContent).toContain('太阳 牡羊 5.12°');
    expect(summary.textContent).toContain('月亮 天秤 5.12°');
    const hyleg = screen.getByLabelText('产前朔望取度');
    expect(hyleg.textContent).toContain('望→地平之上发光体度');
    expect(hyleg.textContent).toContain('天秤 5.12°');
    expect(screen.getByLabelText('产前朔望完整星盘').querySelector('svg')).toBeTruthy();
    expect(screen.queryByText(/以出生前最近一次真实日月合相/)).toBeNull();
    expect(native.calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'astrology', fullAstrology: true, chartDefaults: 'derived', params: expect.objectContaining({ date: fullSyzygy.date, time: fullSyzygy.time, zone: '+08:00', lat: '30n00', lon: '120e00' }) }));
    expect(native.calculate.mock.calls[0][0].params).not.toHaveProperty('guolaoLifeMode');
  });

  it('快照刷新重新求朔望及完整盘，返回新结果并使旧快照失效', async () => {
    render(<AstroPrenatalSyzygyOriginalPanel chart={natal} />);
    await waitFor(() => expect(loadTechniqueSnapshot('prenatalsyzygy')?.content).toContain('| 日 | 牡羊 | 5.12° |'));
    expect(loadTechniqueSnapshot('prenatalsyzygy')?.meta?.sourceSignature).toBe(sourceSignature(natal));
    expect(resolveTechniqueSnapshotForChart('prenatalsyzygy', natal)).not.toBeNull();
    expect(resolveTechniqueSnapshotForChart('prenatalsyzygy', { ...natal, params: { ...natal.params, lon: '121e16' } })).toBeNull();
    let resolveRefresh!: (value: any) => void;
    native.invoke.mockImplementationOnce(() => new Promise(resolve => { resolveRefresh = resolve; }));
    const updated = { ...fullSyzygy, datetime: '2024-03-24 01:02:03', date: '2024-03-24', time: '01:02:03' };
    native.calculate.mockResolvedValueOnce({ ...syzygyChart, result: { chart: { houses, objects: [{ id: 'Moon', lon: 190, sign: 'Libra', signlon: 10 }] } } });
    const detail = dispatchRefresh();
    expect(detail.snapshotText).toBeUndefined();
    expect(resolveTechniqueSnapshotForChart('prenatalsyzygy', natal)).toBeNull();
    await act(async () => { resolveRefresh(updated); await Promise.resolve(); });
    await waitFor(() => expect(detail.snapshotText).toContain('| 月 | 天秤 | 10.00° |'));
    expect(detail.snapshotText).toContain('2024-03-24 01:02:03');
    expect(native.invoke).toHaveBeenCalledTimes(2);
    expect(native.calculate).toHaveBeenCalledTimes(2);
    expect(loadTechniqueSnapshot('prenatalsyzygy')?.content).toBe(detail.snapshotText?.trim());
  });

  it('来源门禁改变后，完成的产前朔望刷新不返回旧快照', async () => {
    const old = { ...natal, calculationId: 'old' }, next = { ...natal, calculationId: 'next' };
    setDirectionSnapshotSource(old);
    render(<AstroPrenatalSyzygyOriginalPanel chart={old} />);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('prenatalsyzygy', old)).not.toBeNull());
    const accepted = dispatchRefresh();
    await waitFor(() => expect(accepted.snapshotText).toContain(fullSyzygy.datetime));
    expect(accepted.snapshotText?.trim()).toBe(resolveTechniqueSnapshotForChart('prenatalsyzygy', old)?.content);
    act(() => setDirectionSnapshotSource(next));
    let finish!: (value: any) => void;
    native.invoke.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const rejected = dispatchRefresh();
    await waitFor(() => expect(finish).toBeTypeOf('function'));
    await act(async () => { finish(fullSyzygy); await Promise.resolve(); });
    expect(native.calculate).toHaveBeenCalledTimes(3);
    expect(rejected.snapshotText || '').toBe('');
  });

  it('衍生盘继承古典选项但不携带本命命度模式', async () => {
    render(<AstroPrenatalSyzygyOriginalPanel chart={{ ...natal, params: { ...natal.params, guolaoLifeMode: 'gumao', options: { guolaoLifeMode: 'asc', triplicity: 'Ptolemy' }, westNodeType: 'true', sectBuffer: 'ptolemy5' } }} />);
    await waitFor(() => expect(native.calculate).toHaveBeenCalled());
    const payload = native.calculate.mock.calls[0][0];
    expect(payload.chartDefaults).toBe('derived');
    expect(payload.params).not.toHaveProperty('guolaoLifeMode');
    expect(payload.params).toMatchObject({ westNodeType: 'true', sectBuffer: 'ptolemy5', triplicity: 'Ptolemy' });
  });

  it('刷新时换盘，迟到的旧快照不能覆盖新命盘', async () => {
    const view = render(<AstroPrenatalSyzygyOriginalPanel chart={natal} />);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('prenatalsyzygy', natal)).not.toBeNull());
    let finish!: (value: any) => void;
    native.invoke.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const detail = dispatchRefresh();
    const next = { ...natal, params: { ...natal.params, date: '2001/01/01' } };
    native.invoke.mockResolvedValueOnce({ ...fullSyzygy, datetime: '2000-12-25 01:02:03', date: '2000-12-25', time: '01:02:03' });
    view.rerender(<AstroPrenatalSyzygyOriginalPanel chart={next} />);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('prenatalsyzygy', next)?.content).toContain('2000-12-25 01:02:03'));
    await act(async () => { finish(fullSyzygy); await Promise.resolve(); });
    expect(detail.snapshotText).toBeUndefined();
    expect(loadTechniqueSnapshot('prenatalsyzygy')?.content).toContain('2000-12-25 01:02:03');
  });

  it('刷新失败后旧快照失效，再次刷新可以恢复', async () => {
    render(<AstroPrenatalSyzygyOriginalPanel chart={natal} />);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('prenatalsyzygy', natal)).not.toBeNull());
    native.invoke.mockRejectedValueOnce(new Error('计算失败'));
    const failed = dispatchRefresh();
    await waitFor(() => expect(failed.snapshotText).toBe(''));
    expect(resolveTechniqueSnapshotForChart('prenatalsyzygy', natal)).toBeNull();
    const retry = dispatchRefresh();
    await waitFor(() => expect(retry.snapshotText).toContain('2024-03-25 07:00:20'));
    expect(resolveTechniqueSnapshotForChart('prenatalsyzygy', natal)).not.toBeNull();
  });

  it('刷新时重排失败按参考端返回缺盘说明', async () => {
    render(<AstroPrenatalSyzygyOriginalPanel chart={natal} />);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('prenatalsyzygy', natal)).not.toBeNull());
    native.calculate.mockRejectedValueOnce(new Error('排盘失败'));
    const detail = dispatchRefresh();
    await waitFor(() => expect(detail.snapshotText).toContain('产前朔望盘暂缺'));
    expect(resolveTechniqueSnapshotForChart('prenatalsyzygy', natal)?.content).toContain('产前朔望盘暂缺');
  });

  it.each([{ birth: '0001/01/05', ad: 1, date: '-0001-12-29', time: '14:38:52' }, { birth: '-0001/01/05', ad: -1, date: '-0002-12-26', time: '16:01:28' }])(
    '重排时保留跨纪元或公元前朔望日期 $birth', async ({ birth, ad, date, time }) => {
      native.invoke.mockResolvedValue({ ...fullSyzygy, date, time, datetime: `${date} ${time}` });
      render(<AstroPrenatalSyzygyOriginalPanel chart={{ ...natal, params: { ...natal.params, date: birth, ad } }} />);
      await waitFor(() => expect(native.calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'astrology', fullAstrology: true, params: expect.objectContaining({ date, time, ad }) })));
    },
  );

  it('共享星体释义与盘面度数开关同时生效', async () => {
    render(<><ChartDisplayOptions /><AstroPrenatalSyzygyOriginalPanel chart={natal} /></>);
    const wheel = await screen.findByLabelText('产前朔望完整星盘');
    await waitFor(() => expect(wheel.querySelector('[data-natal-planet-degree="Sun"]')).toBeTruthy());
    fireEvent.click(screen.getByRole('checkbox', { name: '行星度数' }));
    expect(wheel.querySelector('[data-natal-planet-degree="Sun"]')).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: '是否显示星 / 宫 / 座 / 相释义' }));
    fireEvent.focus(within(screen.getByLabelText('产前朔望摘要')).getByRole('button', { name: '太阳释义' }));
    expect(screen.getByRole('tooltip').textContent).toContain('只有我，没有对立');
  });

  it('换盘时立即隐藏旧结果并忽略迟到请求', async () => {
    let resolveFirst!: (value: any) => void;
    native.invoke.mockImplementationOnce(() => new Promise(resolve => { resolveFirst = resolve; }));
    const view = render(<AstroPrenatalSyzygyOriginalPanel chart={natal} />);
    expect(screen.getByText(/正在计算/)).toBeTruthy();
    native.invoke.mockResolvedValueOnce({ ...fullSyzygy, datetime: '2000-12-25 01:02:03', date: '2000-12-25', time: '01:02:03' });
    view.rerender(<AstroPrenatalSyzygyOriginalPanel chart={{ ...natal, params: { ...natal.params, date: '2001/01/01' } }} />);
    expect(await screen.findByText('2000-12-25 01:02:03')).toBeTruthy();
    await act(async () => { resolveFirst(fullSyzygy); await Promise.resolve(); });
    expect(screen.queryByText('2024-03-25 07:00:20')).toBeNull();
    expect(loadTechniqueSnapshot('prenatalsyzygy')?.content).toContain('2000-12-25 01:02:03');
  });

  it('排盘失败保留真实摘要并允许重试', async () => {
    native.calculate.mockRejectedValueOnce(new Error('排盘服务不可用'));
    render(<AstroPrenatalSyzygyOriginalPanel chart={natal} />);
    expect(await screen.findByText('2024-03-25 07:00:20')).toBeTruthy();
    expect((await screen.findByRole('alert')).textContent).toContain('排盘服务不可用');
    fireEvent.click(screen.getByRole('button', { name: '重试产前朔望' }));
    await waitFor(() => expect(screen.getByLabelText('产前朔望完整星盘').querySelector('svg')).toBeTruthy());
  });
});
