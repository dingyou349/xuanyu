import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { applyGuolaoNodeMode, buildGuolaoChartParams, guolaoLifeCoordinates } from '../src/renderers/qizheng/qizhengFullChart';
import { qizhengLifeFields } from '../src/renderers/qizheng/qizhengLocalDerived';
import { setClassicalChartGlobal } from '../src/renderers/astroClassical/classicalChartGlobals.js';
import { writeGlobalSettings } from '../src/shell/globalSettings';
import { __resetAiSnapshots, collectMountedAiSnapshots } from '../src/ai/snapshotRegistry';
import { __resetTechniqueSnapshots, loadTechniqueSnapshot, techniqueSnapshotAvailability } from '../src/ai/techniqueSnapshots';
import { sourceSignature } from '../src/ai/sourceIdentity';
import { QiZhengMoiraPanel } from '../src/renderers/qizheng/QiZhengMoiraPanel';

const api = vi.hoisted(() => ({ calculate: vi.fn(), rpc: vi.fn() }));
vi.mock('../src/platform/tauriBridge', () => ({ calculateChartNative: api.calculate, invokeUniversalBackendRpc: api.rpc }));
vi.mock('../src/renderers/qizheng/QiZhengSettingsSidebar', () => ({ QiZhengSettingsSidebar: ({ onFieldsChange }: any) => <div>
  <button onClick={() => onFieldsChange({ guolaoLifeMode: 'yumao' })}>测试日出命度</button>
  <button onClick={() => onFieldsChange({ guolaoLifeMode: 'asc' })}>测试上升命度</button>
  <button onClick={() => onFieldsChange({ doubingSu28: 4 })}>测试郑氏宿度</button>
  <button onClick={() => onFieldsChange({ chartStyle: 'qizhengkin' })}>测试坚七政</button>
  <button onClick={() => onFieldsChange({ chartStyle: 'moira' })}>测试果老圆盘</button>
  <button onClick={() => onFieldsChange({ date: '1990-02-01' })}>测试变更出生日期</button>
</div> }));
vi.mock('../src/renderers/qizheng/QiZhengMoiraWheel', () => ({ QiZhengMoiraWheel: ({ chart, transitValue }: any) => <div><div data-testid="wheel-source">{chart?.marker || 'empty'}</div><div data-testid="wheel-transit">{transitValue?.chart?.marker || 'empty'}</div></div> }));
vi.mock('../src/renderers/qizheng/QiZhengVerticalWheel', () => ({ QiZhengVerticalWheel: ({ pan }: any) => <div data-testid="vertical-source">{pan?.qizheng?.chart?.marker || 'empty'}</div> }));
import { QiZhengStudio } from '../src/renderers/qizheng/QiZhengStudio';

const basis = { date: '1990-01-01', time: '06:40:00', zone: '+08:00', latitude: 31.2, longitude: 121.5, gender: 0 };
const legacy = { qizheng: { chart: { marker: 'legacy' }, planets: [], houses: [], dasha: { periods: [] } }, snapshot: '旧契约' };
const root = (marker: string, life = 120) => ({ params: basis, chart: { marker, displayCoord: 'equatorial',
  fixedStarSu28: Array.from({ length: 28 }, (_, i) => ({ name: '宿' + i, lon: i * 360 / 28, ra: i * 360 / 28 })), objects: [
  { id: 'Asc', lon: 10, ra: 12 }, { id: 'LifeMasterDeg74', lon: life, ra: life + 4 },
  { id: 'Sun', lon: 20, ra: 22, lonspeed: 1, raspeed: 1 }, { id: 'Moon', lon: 110, ra: 112, lonspeed: 12, raspeed: 12 },
] } });
function deferred<T>() { let resolve!: (value: T) => void; let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; }

beforeEach(() => { api.calculate.mockReset(); api.rpc.mockReset(); setClassicalChartGlobal('sunriseMode', 'center'); setClassicalChartGlobal('planetaryHourMethod', 'sunrise'); writeGlobalSettings({ dayBoundary: 'after23', lateZiHourMode: 'nextDay' }); });
afterEach(() => { cleanup(); __resetAiSnapshots(); __resetTechniqueSnapshots(); setClassicalChartGlobal('sunriseMode', 'center'); setClassicalChartGlobal('planetaryHourMethod', 'sunrise'); writeGlobalSettings({ dayBoundary: 'after23', lateZiHourMode: 'nextDay' }); });

describe('3.13.2 果老完整盘', () => {
  it('按上游口径构参，显式盘面选项覆盖全局并保留零值', () => {
    const params = buildGuolaoChartParams({ ...basis, options: { nongliTimeAlg: 0, after23NewDay: 0, sunriseMode: 'center' } },
      { ...basis, doubingSu28: 4, guolaoLifeMode: 'yumao', guolaoBodyMode: 'youjin', guolaoNodeType: 'true',
        guolaoLilithType: 'true', guolaoTrueSolarTime: 'mean', siderealAyanamsa: 'lahiri' }, 'apparent');
    expect(params).toMatchObject({ ...basis, hsys: 0, zodiacal: 1, doubingSu28: 4, guolaoZhengSidereal: 1,
      guolaoLifeMode: 'yumao', guolaoBodyMode: 'youjin', guolaoNodeType: 'true', guolaoLilithType: 'true',
      trueSolarTime: 'mean', siderealAyanamsa: 'lahiri', sunriseMode: 'center', nongliTimeAlg: 0, after23NewDay: 0 });
    expect(buildGuolaoChartParams(basis, { ...basis, doubingSu28: 2 }, 'apparent')).toMatchObject({
      zodiacal: 0, guolaoZhengSidereal: 0, sunriseMode: 'apparent', guolaoLifeMode: 'asc' });
  });

  it.each([-1, '-1', 'unknown'])('果老盘重算忽略档案里的未知性别 %s', gender => {
    expect(buildGuolaoChartParams({ ...basis, gender }, {}, 'center')).not.toHaveProperty('gender');
  });

  it('七政岁差只在恒星宿度制采用，郑式空选不继承普通星盘岁差', () => {
    const profile = { ...basis, options: { siderealAyanamsa: 'lahiri' } };
    const selected = buildGuolaoChartParams(profile, { ...basis, doubingSu28: 4, guolaoAyanamsa: 'raman' }, 'center');
    expect(selected.siderealAyanamsa).toBe('raman');
    const zheng = buildGuolaoChartParams(profile, { ...basis, doubingSu28: 4, guolaoAyanamsa: '' }, 'center');
    expect(zheng).not.toHaveProperty('siderealAyanamsa');
    const tropical = buildGuolaoChartParams(profile, { ...basis, doubingSu28: 2, guolaoAyanamsa: 'raman' }, 'center');
    expect(tropical).not.toHaveProperty('siderealAyanamsa');
  });

  it('显式清空七政岁差时不回退到旧档案或普通星盘选项', () => {
    const profile = { ...basis, doubingSu28: 4, guolaoAyanamsa: '',
      options: { guolaoAyanamsa: 'raman', siderealAyanamsa: 'lahiri' } };
    expect(buildGuolaoChartParams(profile, {}, 'center')).not.toHaveProperty('siderealAyanamsa');
    expect(buildGuolaoChartParams({ ...profile, guolaoAyanamsa: 'raman' },
      { guolaoAyanamsa: '' }, 'center')).not.toHaveProperty('siderealAyanamsa');
    expect(buildGuolaoChartParams({ ...basis, doubingSu28: 4,
      options: { guolaoAyanamsa: '', siderealAyanamsa: 'lahiri' } }, {}, 'center'))
      .not.toHaveProperty('siderealAyanamsa');
    expect(buildGuolaoChartParams({ ...basis, doubingSu28: 4,
      options: { siderealAyanamsa: 'lahiri' } }, {}, 'center').siderealAyanamsa).toBe('lahiri');
  });

  it('命度选对应对象，保留仪制坐标与黄经；缺失不伪造零度', () => {
    const chart = root('real').chart;
    expect(guolaoLifeCoordinates(chart, { guolaoLifeMode: 'asc' })).toEqual({ display: 12, longitude: 10 });
    expect(guolaoLifeCoordinates(chart, { guolaoLifeMode: 'yumao' })).toEqual({ display: 124, longitude: 120 });
    expect(guolaoLifeCoordinates({ ...chart, displayCoord: 'ecliptic' }, { guolaoLifeMode: 'yumao' })).toEqual({ display: 120, longitude: 120 });
    expect(qizhengLifeFields(chart, { guolaoLifeMode: 'yumao' })).toMatchObject({ lifeLongitude: 124 });
    expect(guolaoLifeCoordinates({ objects: [{ id: 'Asc', lon: 0, ra: 0 }] }, { guolaoLifeMode: 'yumao' })).toEqual({ display: null, longitude: null });
    expect(qizhengLifeFields({ objects: [] }, { guolaoLifeMode: 'yumao' })).toEqual({});
  });

  it('罗计只交换身份、保留实际位置，且不修改原始计算结果', () => {
    const value = { chart: { objects: [{ id: 'North Node', lon: 10 }, { id: 'South Node', lon: 190 }] } };
    expect(applyGuolaoNodeMode(value, 'north_ketu').chart.objects).toEqual([
      { id: 'South Node', lon: 10 }, { id: 'North Node', lon: 190 }]);
    expect(value.chart.objects[0].id).toBe('North Node');
    expect(applyGuolaoNodeMode(value, 'north_rahu')).toBe(value);
  });

  it('完整盘不请求另一引擎，报告和快照使用同一真实星曜', () => {
    const value = { ...root('full', 120), guolaoSource: 'full-astrology' };
    const snapshotSourceSignature = sourceSignature({ params: { ...basis, guolaoLifeMode: 'yumao' } });
    render(<QiZhengMoiraPanel rootValue={value} value={value} params={{ ...basis, guolaoLifeMode: 'yumao' }}
      snapshotSourceSignature={snapshotSourceSignature} moiraChart={value.chart} />);
    expect(api.rpc).not.toHaveBeenCalledWith('qizheng/natal', expect.anything());
    const text = collectMountedAiSnapshots().find(item => item.id === 'qizheng.chart')?.text || '';
    expect(text).toContain('太阳');
    expect(text).toContain('124.00');
    expect(loadTechniqueSnapshot('guolao')?.content).toBe(text);
    expect(loadTechniqueSnapshot('guolao')?.meta?.sourceSignature).toBe(snapshotSourceSignature);
  });

  it('顶部命主与研学报告使用同一选定命度，切换时同步更新', async () => {
    api.calculate.mockImplementation((payload: any) => Promise.resolve({ result: root(
      payload.params.guolaoLifeMode === 'yumao' ? 'sunrise' : 'asc', 120) }));
    const view = render(<QiZhengStudio chart={{ params: basis, result: legacy }} result={legacy} />);
    await screen.findByText('asc');
    const master = () => view.container.querySelector('.qizheng-stage-chips .qizheng-chip:nth-child(2) b')?.textContent;
    expect(master()).toBe('火');
    fireEvent.click(screen.getByText('测试日出命度'));
    await screen.findByText('sunrise');
    expect(master()).toBe('日');
  });

  it('命度徽章以两位小数显示真实度数', async () => {
    const source = root('birth');
    source.chart.objects[0].ra = 12.3456789;
    api.calculate.mockResolvedValue({ result: source });
    const view = render(<QiZhengStudio chart={{ params: basis, result: legacy }} result={legacy} />);
    await screen.findByText('birth');
    expect(view.container.querySelector('.qizheng-stage-chips .qizheng-chip b')).toHaveTextContent('宿0 12.35°');
  });

  it('命曜速查的伏与速度状态采用当前仪制，不把缺值当零', async () => {
    const source = root('birth');
    source.chart.objects = [
      { id: 'Asc', lon: 10, ra: 12 }, { id: 'LifeMasterDeg74', lon: 120, ra: 124 },
      { id: 'Sun', lon: 100, ra: 10, lonspeed: 1 },
      { id: 'Mercury', lon: 200, ra: 12, lonspeed: 1 }, { id: 'Mars', lon: 250, ra: 90, lonspeed: null },
    ] as any;
    api.calculate.mockResolvedValue({ result: source });
    render(<QiZhengStudio chart={{ params: basis, result: legacy }} result={legacy} />);
    await screen.findByText('birth');
    fireEvent.click(screen.getByRole('button', { name: /命曜/ }));
    const dialog = screen.getByRole('dialog', { name: /命曜速查研学/ });
    expect(within(dialog).getByText('水星 (水)').parentElement).toHaveTextContent('伏·顺');
    expect(within(dialog).getByText('火星 (火)').parentElement?.lastElementChild).toHaveTextContent('未取数');
  });

  it('流曜速查随完整流年盘显示真实坐标，重算、失败及关闭时不保留旧结果', async () => {
    const pending: Array<ReturnType<typeof deferred<any>>> = [];
    api.calculate.mockImplementation((payload: any) => {
      if (!payload.params.predictive) return Promise.resolve({ result: root('birth') });
      const d = deferred<any>(); pending.push(d); return d.promise;
    });
    render(<QiZhengStudio chart={{ params: basis, result: legacy }} result={legacy} />);
    await screen.findByText('birth');
    await waitFor(() => expect(pending).toHaveLength(1));
    fireEvent.click(screen.getByRole('button', { name: /流曜/ }));
    let dialog = screen.getByRole('dialog', { name: /流曜速查研学/ });
    expect(within(dialog).getByText(/流年计算中/)).toBeTruthy();
    const transit = root('transit');
    transit.chart.objects[2].lon = 245.125;
    transit.chart.objects[2].ra = 246.5;
    await act(async () => pending[0].resolve({ result: transit }));
    await waitFor(() => expect(within(dialog).getByText('246.50°（赤经）')).toBeTruthy());
    expect(within(dialog).getByText(/太阳/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: '关闭速查研学' }));
    fireEvent.click(screen.getByRole('button', { name: '下一流年' }));
    await waitFor(() => expect(pending).toHaveLength(2));
    fireEvent.click(screen.getByRole('button', { name: /流曜/ }));
    dialog = screen.getByRole('dialog', { name: /流曜速查研学/ });
    expect(within(dialog).queryByText('246.50°（赤经）')).toBeNull();
    expect(within(dialog).getByText(/流年计算中/)).toBeTruthy();
    await act(async () => pending[1].reject(new Error('行运失败')));
    expect(within(dialog).getByText(/行运失败/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: '关闭速查研学' }));
    fireEvent.click(screen.getByRole('button', { name: '关流年' }));
    fireEvent.click(screen.getByRole('button', { name: /流曜/ }));
    dialog = screen.getByRole('dialog', { name: /流曜速查研学/ });
    expect(within(dialog).getByText(/流年未开启/)).toBeTruthy();
  });

  it('缺出生坐标时显示缺项，不以默认地点或坚七政结果代替完整果老盘', async () => {
    const incomplete = { ...basis, latitude: undefined };
    render(<QiZhengStudio chart={{ params: incomplete, result: legacy }} result={legacy} />);
    expect((await screen.findByRole('alert')).textContent).toContain('请填写完整出生时间、时区和地点');
    expect(screen.queryByTestId('wheel-source')).toBeNull();
    expect(api.calculate).not.toHaveBeenCalled();
  });

  it('恢复另一张出生资料相同但七政设置不同的记录时采用记录的选项', async () => {
    api.calculate.mockImplementation((payload: any) => Promise.resolve({ result: root(
      `${payload.params.guolaoLifeMode}-${payload.params.doubingSu28}`, 120) }));
    const first = { ...basis, options: { guolaoLifeMode: 'asc', doubingSu28: 0 } };
    const second = { ...basis, options: { guolaoLifeMode: 'yumao', doubingSu28: 4 } };
    const view = render(<QiZhengStudio chart={{ params: first, result: legacy }} result={legacy} />);
    expect(await screen.findByText('asc-0')).toBeTruthy();
    view.rerender(<QiZhengStudio chart={{ params: second, result: legacy }} result={legacy} />);
    expect(await screen.findByText('yumao-4')).toBeTruthy();
    expect(api.calculate.mock.calls.filter(([p]: any[]) => p.fullAstrology && !p.params.predictive).at(-1)?.[0].params)
      .toMatchObject({ guolaoLifeMode: 'yumao', doubingSu28: 4, zodiacal: 1 });
  });

  it('全局日界、晚子时和行星时传入完整盘，随盘零值优先', () => {
    const globals = { planetaryHourMethod: 'unequal', after23NewDay: 0, lateZiHourUseNextDay: 0 };
    expect(buildGuolaoChartParams(basis, basis, 'apparent', globals)).toMatchObject({
      planetaryHourMethod: 'unequal', after23NewDay: 0, lateZiHourUseNextDay: 0, sunriseMode: 'apparent' });
    expect(buildGuolaoChartParams({ ...basis, options: { planetaryHourMethod: 'equal24', after23NewDay: 1, lateZiHourUseNextDay: 0 } },
      basis, 'center', globals)).toMatchObject({ planetaryHourMethod: 'equal24', after23NewDay: 1, lateZiHourUseNextDay: 0 });
  });

  it('全局行星时与日界改变后重算；随盘设置不被全局覆盖', async () => {
    api.calculate.mockImplementation((payload: any) => Promise.resolve({ result: root(payload.params.predictive ? 'transit' : 'full') }));
    render(<QiZhengStudio chart={{ params: { ...basis, options: { lateZiHourUseNextDay: 1 } }, result: legacy }} result={legacy} />);
    await screen.findByText('full');
    act(() => { setClassicalChartGlobal('planetaryHourMethod', 'unequal'); writeGlobalSettings({ dayBoundary: 'after24', lateZiHourMode: 'today' }); });
    await waitFor(() => expect(api.calculate.mock.calls.filter(([p]: any[]) => p.fullAstrology && !p.params.predictive).at(-1)?.[0].params)
      .toMatchObject({ planetaryHourMethod: 'unequal', after23NewDay: 0, lateZiHourUseNextDay: 1 }));
  });

  it('流年开关、载入状态和盘面一致，关闭后迟到响应不会重现', async () => {
    const pending: Array<ReturnType<typeof deferred<any>>> = [];
    api.calculate.mockImplementation((payload: any) => {
      if (!payload.params.predictive) return Promise.resolve({ result: root('birth') });
      const d = deferred<any>(); pending.push(d); return d.promise;
    });
    render(<QiZhengStudio chart={{ params: basis, result: legacy }} result={legacy} />);
    await screen.findByText('birth');
    await waitFor(() => expect(pending).toHaveLength(1));
    expect(screen.getByRole('button', { name: '关流年' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('正在计算流年盘…')).toBeTruthy();
    expect(screen.getByTestId('wheel-transit')).toHaveTextContent('empty');
    await act(async () => pending[0].resolve({ result: root('transit-first') }));
    await waitFor(() => expect(screen.getByTestId('wheel-transit')).toHaveTextContent('transit-first'));
    expect(screen.queryByText('正在计算流年盘…')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '下一流年' }));
    await waitFor(() => expect(pending).toHaveLength(2));
    expect(screen.getByTestId('wheel-transit')).toHaveTextContent('empty');
    fireEvent.click(screen.getByRole('button', { name: '关流年' }));
    expect(screen.getByRole('button', { name: '开流年' })).toHaveAttribute('aria-pressed', 'false');
    await act(async () => pending[1].resolve({ result: root('stale-transit') }));
    expect(screen.getByTestId('wheel-transit')).toHaveTextContent('empty');
  });

  it('修改出生资料后切换坚七政时等待同参结果，不展示旧盘和旧快照', async () => {
    api.calculate.mockImplementation((payload: any) => Promise.resolve({ result: root(payload.params.predictive ? 'transit' : 'birth') }));
    const onRecalculate = vi.fn();
    const view = render(<QiZhengStudio chart={{ params: basis, result: legacy }} result={legacy} onRecalculate={onRecalculate} />);
    await screen.findByText('birth');
    fireEvent.click(screen.getByText('测试变更出生日期'));
    fireEvent.click(screen.getByText('测试坚七政'));
    expect(screen.queryByTestId('vertical-source')).toBeNull();
    expect(techniqueSnapshotAvailability('qizhengkin')).toBe('missing');
    const updated = { ...legacy, qizheng: { ...legacy.qizheng, chart: { marker: 'new-legacy' } } };
    view.rerender(<QiZhengStudio chart={{ params: { ...basis, date: '1990-02-01', chartStyle: 'qizhengkin' }, result: updated }} result={updated} onRecalculate={onRecalculate} />);
    await waitFor(() => expect(screen.getByTestId('vertical-source')).toHaveTextContent('new-legacy'));
  });

  it('切换命度、宿度和全局日出时立即重算，旧结果与快照不能越过竞态', async () => {
    const pending: Array<ReturnType<typeof deferred<any>>> = [];
    api.calculate.mockImplementation((payload: any) => {
      if (!payload.fullAstrology || payload.params.predictive) return Promise.resolve({ result: { chart: { objects: [] } } });
      const item = deferred<any>(); pending.push(item); return item.promise;
    });
    render(<QiZhengStudio chart={{ params: basis, result: legacy }} result={legacy} />);
    await waitFor(() => expect(pending).toHaveLength(1));
    expect(screen.queryByTestId('wheel-source')).toBeNull();
    await act(async () => pending[0].resolve({ result: root('first') }));
    expect(await screen.findByText('first')).toBeTruthy();
    expect(techniqueSnapshotAvailability('guolao')).toBe('ready');
    fireEvent.click(screen.getByText('测试日出命度'));
    await waitFor(() => expect(pending).toHaveLength(2));
    expect(techniqueSnapshotAvailability('guolao')).toBe('missing');
    expect(screen.queryByTestId('wheel-source')).toBeNull();
    fireEvent.click(screen.getByText('测试郑氏宿度'));
    await waitFor(() => expect(pending).toHaveLength(3));
    await act(async () => pending[2].resolve({ result: root('latest', 140) }));
    expect(await screen.findByText('latest')).toBeTruthy();
    await act(async () => pending[1].resolve({ result: root('stale', 80) }));
    expect(screen.queryByText('stale')).toBeNull();
    expect(collectMountedAiSnapshots().find(item => item.id === 'qizheng.chart')?.text).toContain('144.00');
    act(() => setClassicalChartGlobal('sunriseMode', 'apparent'));
    await waitFor(() => expect(pending).toHaveLength(4));
    expect(api.calculate.mock.calls.filter(([p]: any[]) => p.fullAstrology && !p.params.predictive).at(-1)?.[0].params).toMatchObject({
      guolaoLifeMode: 'yumao', doubingSu28: 4, zodiacal: 1, sunriseMode: 'apparent' });
    await act(async () => pending[3].reject(new Error('排盘失败')));
    expect(await screen.findByText(/排盘失败/)).toBeTruthy();
    expect(screen.queryByTestId('wheel-source')).toBeNull();
    expect(techniqueSnapshotAvailability('guolao')).toBe('missing');
  });
});
