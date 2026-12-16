import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { chooseSelectElementValue } from './helpers/select';
import { AstroUnifiedProgressionPanel } from '../src/direction/AstroUnifiedProgressionPanel';
import { AstroDeclinationOriginalPanel } from '../src/direction/AstroDeclinationOriginalPanel';
import { AstroPrimaryDirectionTable } from '../src/direction/AstroPrimaryDirectionTable';
import { SUPPORTED_PD_TIME_KEYS, PD_TIME_KEY_LABELS } from '../src/direction/directionConstants';

const native = vi.hoisted(() => ({ invoke: vi.fn(), chart: vi.fn() }));
vi.mock('../src/platform/tauriBridge', () => ({ isTauri: () => true, invokeUniversalBackendRpc: native.invoke, calculateChartNative: native.chart }));
vi.mock('../src/direction/AstroReturnComparisonWheel', () => ({ AstroReturnComparisonWheel: ({ returned }: any) => <div role="img" aria-label="推运双盘">{returned.result.chart.objects[0].lon}</div> }));
vi.mock('../src/direction/AstroPrimaryDirectedEventPanel', () => ({ AstroPrimaryDirectedEventPanel: () => null }));

describe('3.13.2 推运右栏', () => {
  const natal = {
    calculationId: 'progression-controls-natal',
    params: { date: '2000/01/01', time: '12:00:00', zone: '+08:00', lat: '30n00', lon: '120e00', hsys: 1, zodiacal: 0 },
    result: { chart: { objects: [{ id: 'Sun', lon: 100 }, { id: 'Moon', lon: 170 }] } },
  };
  const response = (sun: number) => ({
    ageDays: 3652.425,
    methods: ['secondary', 'tertiary', 'minor'].map((method, index) => ({
      method, label: ['Secondary Progression', 'Tertiary Progression', 'Minor Progression'][index], jd: 2450000 + index,
      progressedDate: { date: `2000-02-0${index + 1}`, time: '10:00:00', datetime: `2000-02-0${index + 1} 10:00:00` },
      positions: [{ id: 'Sun', lon: sun + index, sign: '牡羊', signlon: sun + index, lonspeed: 1 }],
      aspectsToNatal: [] as { a: string; b: string; aspect: number; orb: number }[],
    })),
  });
  const declinationResponse = (decl: number) => ({
    ageDays: 3652.425, natalDeclinations: [{ id: 'Sun', decl: 1 }],
    methods: ['secondary', 'tertiary', 'minor'].map((method, index) => ({
      method, label: method, progressedDate: { date: `2000-02-0${index + 1}`, time: '10:00:00' },
      declinations: [{ id: 'Sun', decl: decl + index }], parallels: [],
    })),
  });
  const calls = () => native.invoke.mock.calls.filter(([, args]) => args?.method === 'progressions');
  const enterTime = (title: string, digits: string) => {
    fireEvent.doubleClick(screen.getByRole('button', { name: `${title}目标时间` }));
    fireEvent.change(screen.getByLabelText(`${title}目标快捷时间`), { target: { value: digits } });
  };

  beforeEach(() => { localStorage.removeItem('horosa.direction.settings.v1'); native.invoke.mockReset().mockResolvedValue(response(10)); native.chart.mockReset().mockResolvedValue(natal); });

  it.each([['tropical', '推运'], ['sidereal', '恒星推运']] as const)('%s 将盘面和包含参数及结果的侧栏放在共享工作台', async (mode, title) => {
    render(<AstroUnifiedProgressionPanel mode={mode} chart={natal} />);
    const positionTable = await screen.findByRole('table', { name: mode === 'sidereal' ? '恒星制推运位置' : '推运位置' });
    const controls = screen.getByRole('region', { name: `${title}控制` });
    const wheel = await screen.findByRole('img', { name: '推运双盘' });
    const workspace = controls.closest('[data-workbench-columns="chart-side"]');
    expect(workspace).not.toBeNull();
    const columns = Array.from(workspace!.children);
    expect(columns).toHaveLength(2);
    expect(columns[0]).toContainElement(wheel);
    expect(columns[1]).toContainElement(controls);
    expect(columns[1]).toContainElement(positionTable);
  });

  it.each([['tropical', '推运'], ['sidereal', '恒星推运']] as const)('%s 在右栏编辑和步进目标时间，切换方法不重复请求', async (mode, title) => {
    render(<AstroUnifiedProgressionPanel mode={mode} chart={natal} />);
    const controls = screen.getByRole('region', { name: `${title}控制` });
    expect(within(controls).getByRole('button', { name: `${title}目标时间` })).toBeTruthy();
    expect(within(controls).getByRole('radio', { name: '二次推运', checked: true })).toBeTruthy();
    await screen.findByRole('table', { name: mode === 'sidereal' ? '恒星制推运位置' : '推运位置' });
    const before = calls().length;
    enterTime(title, '20300131235900');
    await waitFor(() => expect(calls().at(-1)?.[1].params).toMatchObject({ targetDate: '2030-01-31', targetTime: '23:59:00', zone: '+08:00' }));
    expect(calls()).toHaveLength(before + 1);
    fireEvent.click(within(controls).getByRole('button', { name: `${title}时间向后` }));
    await waitFor(() => expect(calls().at(-1)?.[1].params).toMatchObject({ targetDate: '2030-02-01', targetTime: '00:03:00' }));
    const afterStep = calls().length;
    const firstMethod = within(controls).getByRole('radio', { name: '二次推运' });
    firstMethod.focus();
    fireEvent.keyDown(firstMethod, { key: 'ArrowRight' });
    const nextMethod = within(controls).getByRole('radio', { name: '三次推运' });
    await waitFor(() => expect(nextMethod).toHaveFocus());
    expect(nextMethod).toBeChecked();
    expect(calls()).toHaveLength(afterStep);
  });

  it('同一命主改时间时保留原盘表并提示更新，换命主立即隐藏旧结果', async () => {
    let finishOld!: (value: ReturnType<typeof response>) => void, finishNew!: (value: ReturnType<typeof response>) => void;
    const view = render(<AstroUnifiedProgressionPanel mode="tropical" chart={natal} />);
    const table = await screen.findByRole('table', { name: '推运位置' });
    expect(within(table).getByText('牡羊 10.00°')).toBeTruthy();
    native.invoke.mockReturnValueOnce(new Promise(resolve => { finishOld = resolve; }));
    enterTime('推运', '20300131235900');
    await waitFor(() => expect(finishOld).toBeTypeOf('function'));
    expect(screen.getByRole('table', { name: '推运位置' })).toHaveTextContent('牡羊 10.00°');
    expect(screen.getByRole('status')).toHaveTextContent('更新中');
    native.invoke.mockReturnValueOnce(new Promise(resolve => { finishNew = resolve; }));
    view.rerender(<AstroUnifiedProgressionPanel mode="tropical" chart={{ ...natal, calculationId: 'other-natal', params: { ...natal.params, date: '2001/01/01' } }} />);
    await waitFor(() => expect(finishNew).toBeTypeOf('function'));
    expect(screen.queryByRole('table', { name: '推运位置' })).toBeNull();
    await act(async () => { finishOld(response(20)); });
    expect(screen.queryByRole('table', { name: '推运位置' })).toBeNull();
    await act(async () => { finishNew(response(25)); });
    expect(await screen.findByRole('table', { name: '推运位置' })).toHaveTextContent('牡羊 25.00°');
  });

  it('同一命主切换推运方法时保留旧双盘直到新盘完成', async () => {
    render(<AstroUnifiedProgressionPanel mode="tropical" chart={natal} />);
    expect(await screen.findByRole('img', { name: '推运双盘' })).toHaveTextContent('100');
    let finish!: (value: typeof natal) => void;
    native.chart.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    fireEvent.click(screen.getByRole('radio', { name: '三次推运' }));
    await waitFor(() => expect(finish).toBeTypeOf('function'));
    expect(screen.getByRole('img', { name: '推运双盘' })).toHaveTextContent('100');
    expect(screen.getByRole('status')).toHaveTextContent('更新中');
    await act(async () => { finish({ ...natal, result: { chart: { objects: [{ id: 'Sun', lon: 200 }] } } }); });
    expect(await screen.findByRole('img', { name: '推运双盘' })).toHaveTextContent('200');
  });

  it('新双盘取盘失败时标明旧盘并允许重试', async () => {
    render(<AstroUnifiedProgressionPanel mode="tropical" chart={natal} />);
    await screen.findByRole('img', { name: '推运双盘' });
    native.chart.mockRejectedValueOnce(new Error('offline'));
    fireEvent.click(screen.getByRole('radio', { name: '三次推运' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('推运盘更新失败，显示上次结果');
    expect(screen.getByRole('img', { name: '推运双盘' })).toHaveTextContent('100');
    native.chart.mockResolvedValueOnce({ ...natal, result: { chart: { objects: [{ id: 'Sun', lon: 200 }] } } });
    fireEvent.click(screen.getByRole('button', { name: '确定' }));
    await waitFor(() => expect(screen.getByRole('img', { name: '推运双盘' })).toHaveTextContent('200'));
    expect(screen.queryByRole('alert')).toBeNull();
    const requests = native.chart.mock.calls.map(([request]) => request);
    expect(requests.map(({ params }) => params.date)).toEqual(['2000/02/01', '2000/02/02', '2000/02/02']);
    expect(requests[2]).toEqual(requests[1]);
  });

  it('赤纬推运使用相同的右栏与目标时间操作', async () => {
    native.invoke.mockResolvedValue(declinationResponse(10));
    render(<AstroDeclinationOriginalPanel chart={natal} />);
    const controls = screen.getByRole('region', { name: '赤纬推运控制' });
    const table = await screen.findByRole('table', { name: '推运赤纬' });
    expect(table).toHaveTextContent('10.00°');
    expect(table).toHaveTextContent('北');
    enterTime('赤纬推运', '20300131235900');
    await waitFor(() => expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ method: 'jaynesprog', params: expect.objectContaining({ targetDate: '2030-01-31', targetTime: '23:59:00', zone: '+08:00' }) })));
    fireEvent.click(within(controls).getByRole('button', { name: '赤纬推运时间向后' }));
    await waitFor(() => expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ method: 'jaynesprog', params: expect.objectContaining({ targetDate: '2030-02-01', targetTime: '00:03:00' }) })));
    const count = native.invoke.mock.calls.length;
    fireEvent.click(within(controls).getByRole('radio', { name: '小推运' }));
    expect(native.invoke).toHaveBeenCalledTimes(count);
    expect(screen.getByRole('table', { name: '推运赤纬' })).toHaveTextContent('12.00°');
  });

  it('推运表显示参考端的星名和相位名称，并为其他角度保留度数', async () => {
    const result = response(10);
    result.methods[0].positions.push({ id: 'Asc', lon: 20, sign: '牡羊', signlon: 20, lonspeed: 0 });
    result.methods[0].aspectsToNatal = [0, 60, 90, 120, 180, 45].map(aspect => ({ a: 'Sun', b: 'Moon', aspect, orb: 0.25 }));
    native.invoke.mockResolvedValue(result);
    render(<AstroUnifiedProgressionPanel mode="tropical" chart={natal} />);
    const positions = await screen.findByRole('table', { name: '推运位置' });
    expect(within(positions).getAllByRole('row')[1]).toHaveTextContent('日');
    expect(within(positions).getAllByRole('row')[2]).toHaveTextContent('上升');
    const rows = within(screen.getByRole('table', { name: '与本命相位' })).getAllByRole('row').slice(1);
    expect(rows.map(row => row.children[1].textContent)).toEqual(['合', '六合', '刑', '拱', '冲', '45°']);
    expect(rows[0].children[0]).toHaveTextContent('日');
    expect(rows[0].children[2]).toHaveTextContent('月');
  });

  it('赤纬位置按参考端保留十星，空相位时给出说明', async () => {
    const result = declinationResponse(10);
    result.methods[0].declinations.push({ id: 'Uranus', decl: 11 });
    native.invoke.mockResolvedValue(result);
    render(<AstroDeclinationOriginalPanel chart={natal} />);
    const positions = await screen.findByRole('table', { name: '推运赤纬' });
    expect(within(positions).getAllByRole('row')).toHaveLength(3);
    expect(within(positions).getAllByRole('row')[1]).toHaveTextContent('日');
    expect(within(positions).getAllByRole('row')[2]).toHaveTextContent('天');
    expect(screen.getByText('无平行 / 反平行')).toBeTruthy();
  });

  it.each(['tropical', 'declination'] as const)('%s 重算失败时明确标识保留的是上次结果', async mode => {
    const declination = mode === 'declination';
    native.invoke.mockResolvedValue(declination ? declinationResponse(10) : response(10));
    render(declination ? <AstroDeclinationOriginalPanel chart={natal} /> : <AstroUnifiedProgressionPanel mode="tropical" chart={natal} />);
    const tableName = declination ? '推运赤纬' : '推运位置';
    await screen.findByRole('table', { name: tableName });
    native.invoke.mockRejectedValueOnce(new Error('服务暂不可用'));
    enterTime(declination ? '赤纬推运' : '推运', '20300131235900');
    expect(await screen.findByRole('alert')).toHaveTextContent('服务暂不可用');
    expect(screen.getByRole('table', { name: tableName })).toHaveTextContent('10.00°');
    expect(screen.getByRole('status')).toHaveTextContent('更新失败，显示上次结果');
  });

  it.each(['tropical', 'declination'] as const)('%s 换成不完整命盘时终止加载状态并丢弃迟到结果', async mode => {
    const declination = mode === 'declination', complete = declination ? declinationResponse(10) : response(10);
    native.invoke.mockResolvedValue(complete);
    const panel = (chart: typeof natal) => declination ? <AstroDeclinationOriginalPanel chart={chart} /> : <AstroUnifiedProgressionPanel mode="tropical" chart={chart} />;
    const view = render(panel(natal));
    const tableName = declination ? '推运赤纬' : '推运位置', regionName = declination ? '赤纬推运面板' : '次限推运面板';
    await screen.findByRole('table', { name: tableName });
    let finish!: (value: typeof complete) => void;
    native.invoke.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    enterTime(declination ? '赤纬推运' : '推运', '20300131235900');
    await waitFor(() => expect(finish).toBeTypeOf('function'));
    expect(screen.getByRole('region', { name: regionName })).toHaveAttribute('aria-busy', 'true');
    view.rerender(panel({ ...natal, params: { ...natal.params, date: '' } }));
    await waitFor(() => expect(screen.getByRole('region', { name: regionName })).toHaveAttribute('aria-busy', 'false'));
    expect(screen.queryByRole('table', { name: tableName })).toBeNull();
    await act(async () => { finish(complete); });
    expect(screen.queryByRole('table', { name: tableName })).toBeNull();
  });
});

describe('Windows主限原版真实太阳时钥完整UI参数链', () => {
  const params = { date: '2024/04/05', time: '05:06:00', zone: '-08:00', lat: '57S52', lon: '124W46', pdYears: 100 };
  const chart = { params, result: { chart: { objects: [{ id: 'Sun', lon: 15 }] } } };
  const result = { pdlist: [[8.423594058688536, 'N_Sun_0', 'N_Mercury_0', 'Z', '2032-09-07 03:47:02']], count: 1, projection: 'ptolemy', limitations: [] };

  beforeEach(() => { localStorage.clear(); native.invoke.mockReset().mockResolvedValue(result); });

  it('五种动态时钥全部可选且保留Brahe静态计算独立路径', () => {
    for (const name of ['TrueSolarArc', 'Placidus_Key', 'Kepler', 'VanDam', 'SymbolicSolarArc']) {
      expect(SUPPORTED_PD_TIME_KEYS).toContain(name);
      expect(PD_TIME_KEY_LABELS[name]).toBeTruthy();
    }
    expect(SUPPORTED_PD_TIME_KEYS).toContain('Brahe');
    expect(SUPPORTED_PD_TIME_KEYS).toContain('Ptolemy');
  });

  it('逐个选择真太阳时钥均请求原生算法而不是浏览器虚构应期', async () => {
    render(<AstroPrimaryDirectionTable chart={chart} chartParams={params} />);
    await waitFor(() => expect(native.invoke).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: '更多参数' }));
    const picker = screen.getByRole('combobox', { name: '主限时间钥匙' });
    for (const key of ['TrueSolarArc', 'Placidus_Key', 'Kepler', 'VanDam', 'SymbolicSolarArc']) {
      chooseSelectElementValue(picker, key);
      expect(picker).toHaveAttribute('data-value', key);
      fireEvent.click(screen.getByRole('button', { name: '重新计算' }));
      await waitFor(() => expect(native.invoke.mock.calls.some(([method, args]) => method === 'astro_predictive_native' && args?.method === 'primary_direction' && args?.params?.pdTimeKey === key)).toBe(true));
    }
  });
});
