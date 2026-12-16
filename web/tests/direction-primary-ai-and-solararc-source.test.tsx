import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { PrimaryDateChartPanel } from '../src/direction/AstroPrimaryDateChartPanel';
import { AstroPrimaryDirectionTable } from '../src/direction/AstroPrimaryDirectionTable';
import { AstroSolarArcOriginalPanel } from '../src/direction/AstroSolarArcOriginalPanel';
import { AstroTrueSolarArcTransitPanel } from '../src/direction/AstroTrueSolarArcTransitPanel';
import { __resetTechniqueSnapshots, loadTechniqueSnapshot, resolveTechniqueSnapshotForChart, saveTechniqueSnapshot } from '../src/ai/techniqueSnapshots';
import { sourceSignature } from '../src/ai/sourceIdentity';
import { chooseSelectValue } from './helpers/select';
import { setTimedYear } from './helpers/timedPredictive';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc', () => ({ invokeAstroPredictiveNative: rpc }));
vi.mock('../src/direction/AstroReturnComparisonWheel', () => ({ AstroReturnComparisonWheel: () => null }));
vi.mock('../src/direction/ReturnMobilePositions', () => ({ ReturnMobilePositions: () => null }));
vi.mock('../src/direction/AstroOriginalPrimaryEventSky', () => ({ AstroOriginalPrimaryEventSky: () => null }));
vi.mock('../src/direction/AstroOriginalPrimaryEvent3DSphere', () => ({ AstroOriginalPrimaryEvent3DSphere: () => null }));

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  __resetTechniqueSnapshots();
  rpc.mockReset();
});
afterEach(() => __resetTechniqueSnapshots());

describe('主限年表与法盘 AI 快照来源', () => {
  const houses = Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: i * 30 }));
  const params = { date: '1990/01/01', time: '12:00:00', zone: '+08:00', lat: '30n00', lon: '120e00' };
  const chart = { kind: 'astrology', params, result: { params: { ...params, birth: '1990-01-01 12:00:00' }, chart: { objects: [{ id: 'Sun', lon: 280, sign: 'Capricorn', signlon: 10 }, { id: 'Asc', lon: 15, sign: 'Aries', signlon: 15 }], houses }, predictives: { primaryDirection: [] } } };
  const derived = (date: string) => ({ arc: 10, date, chart: { objects: [{ id: 'Sun', lon: 290, sign: 'Capricorn', signlon: 20 }], houses } });
  const table = { pd: [[8.5, 'N_Saturn_0', 'N_Sun_0', 'Z', '1998-07-01 12:00:00']] };

  it('日期法盘快照属于完整本命盘并包含本命星位，重算失败时暂不提供旧结果', async () => {
    let fail!: (error: Error) => void;
    rpc.mockResolvedValueOnce(derived('1990-01-02 12:00:00')).mockImplementationOnce(() => new Promise((_resolve, reject) => { fail = reject; }));
    render(<PrimaryDateChartPanel chart={chart} />);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('primarydirchart', chart)?.meta?.sourceSignature).toBe(sourceSignature(chart)));
    const previous = loadTechniqueSnapshot('primarydirchart')?.content;
    expect(previous).toMatch(/\[本命盘配置\][\s\S]*星与虚点/);
    expect(previous).toContain('摩羯');
    fireEvent.change(screen.getByLabelText('主限盘日期'), { target: { value: '2026-10-29' } });
    await waitFor(() => expect(fail).toBeTypeOf('function'));
    expect(resolveTechniqueSnapshotForChart('primarydirchart', chart)).toBeNull();
    expect(loadTechniqueSnapshot('primarydirchart')?.content).toBe(previous);
    await act(async () => fail(new Error('法盘失败')));
    expect(await screen.findByRole('alert')).toHaveTextContent('法盘失败');
    expect(resolveTechniqueSnapshotForChart('primarydirchart', chart)).toBeNull();
  });

  it('日期法盘弧算法即刻更新快照，宫制重算期间不返回旧快照', async () => {
    let finish!: (value: any) => void;
    rpc.mockResolvedValueOnce(derived('1990-01-02 12:00:00')).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    render(<PrimaryDateChartPanel chart={chart} />);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('primarydirchart', chart)).not.toBeNull());
    const refresh = () => { const detail = { module: 'primarydirchart', snapshotText: '' }; act(() => window.dispatchEvent(new CustomEvent('xuanyu:refresh-module-snapshot', { detail }))); return detail.snapshotText; };
    expect(refresh()).toContain('弧算法（主限法表用）：Ptolemy（半弧）');
    chooseSelectValue('主限盘弧算法', 'placidus|classic');
    expect(refresh()).toContain('弧算法（主限法表用）：Placidus（半弧严密）（经典）');
    expect(rpc).toHaveBeenCalledTimes(1);
    chooseSelectValue('主限盘宫制', 'koch');
    await waitFor(() => expect(finish).toBeTypeOf('function'));
    expect(refresh()).toBe('');
    expect(resolveTechniqueSnapshotForChart('primarydirchart', chart)).toBeNull();
    await act(async () => finish(derived('1990-01-02 12:00:00')));
    await waitFor(() => expect(refresh()).toContain('弧算法（主限法表用）：Placidus（半弧严密）（经典）'));
    expect(refresh()).toContain('盘面宫制（外圈宫头）：Koch');
    expect(refresh()).toBe(resolveTechniqueSnapshotForChart('primarydirchart', chart)?.content);
  });

  it('法盘返回缺失弧或时间时不能向 AI 交付不完整的结果', async () => {
    rpc.mockResolvedValueOnce(derived('1990-01-02 12:00:00')).mockResolvedValueOnce({ ...derived('1990-01-03 12:00:00'), arc: null });
    render(<PrimaryDateChartPanel chart={chart} />);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('primarydirchart', chart)).not.toBeNull());
    fireEvent.change(screen.getByLabelText('主限盘日期'), { target: { value: '1990-01-03' } });
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('主限法盘未返回完整星体和宫位'));
    expect(resolveTechniqueSnapshotForChart('primarydirchart', chart)).toBeNull();
  });

  it('本命与主限法盘快照各自保留接口返回的希腊点', async () => {
    const natal = { ...chart, result: { ...chart.result, lots: [{ id: 'Pars Spirit', lon: 40, sign: 'Taurus', signlon: 10 }] } };
    rpc.mockResolvedValueOnce({ ...derived('1990-01-02 12:00:00'), lots: [{ id: 'Pars Spirit', lon: 70, sign: 'Gemini', signlon: 10 }] });
    render(<PrimaryDateChartPanel chart={natal} />);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('primarydirchart', natal)?.content).toContain('灵点'));
    const text = resolveTechniqueSnapshotForChart('primarydirchart', natal)!.content;
    expect(text.split('[本命盘配置]')[1].split('[主限法盘配置]')[0]).toMatch(/灵点.*10˚金牛/);
    expect(text.split('[主限法盘配置]')[1].split('[主限法盘说明]')[0]).toMatch(/灵点.*10˚双子/);
  });

  it('快照时间使用页面所选时刻，即使接口换算结果秒数因浮点截断少一秒', async () => {
    rpc.mockResolvedValueOnce(derived('1990-01-02 11:59:59'));
    render(<PrimaryDateChartPanel chart={chart} />);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('primarydirchart', chart)?.content).toContain('时间选择：1990-01-02 12:00:00'));
  });

  it('主限年表草稿与实算不同时快照失效，还原草稿后恢复当前表', async () => {
    rpc.mockResolvedValue(table);
    render(<AstroPrimaryDirectionTable chart={chart} />);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('primarydirect', chart)?.meta?.sourceSignature).toBe(sourceSignature(chart)));
    expect(resolveTechniqueSnapshotForChart('primarydirect', chart)?.content).toContain('1998-07-01');
    fireEvent.click(screen.getByRole('button', { name: /^扩展/ }));
    const option = within(screen.getByRole('dialog', { name: '主限应星与迫星扩展' })).getByRole('checkbox', { name: '下降 DSC' });
    fireEvent.click(option);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('primarydirect', chart)).toBeNull());
    fireEvent.click(option);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('primarydirect', chart)?.content).toContain('1998-07-01'));
    expect(resolveTechniqueSnapshotForChart('primarydirect', { ...chart, params: { ...params, lon: '121e00' } })).toBeNull();
  });

  it('重算主限年表不清除日期法盘的独立快照', async () => {
    saveTechniqueSnapshot('primarydirchart', '日期法盘', { sourceSignature: sourceSignature(chart) });
    rpc.mockResolvedValue(table);
    render(<AstroPrimaryDirectionTable chart={chart} />);
    await screen.findByRole('button', { name: '已同步' });
    fireEvent.change(screen.getByLabelText('主限年数'), { target: { value: '120' } });
    fireEvent.click(screen.getByRole('button', { name: '重新计算' }));
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(2));
    expect(resolveTechniqueSnapshotForChart('primarydirchart', chart)?.content).toBe('日期法盘');
  });
});

describe('太阳弧 AI 快照与容许度验证', () => {
  const chart: any = { kind: 'astrology', params: { date: '1990/01/01', time: '12:00:00', zone: '+08:00', lat: '30n00', lon: '120e00' }, result: { chart: { objects: [{ id: 'Sun', lon: 280 }, { id: 'Moon', lon: 320 }, { id: 'Asc', lon: 15 }], houses: [] } } };
  const payload = (date: string) => ({ date, chart: { objects: [{ id: 'Sun', lon: 305 }], aspects: [] }, natalChart: { chart: chart.result.chart }, lots: [] });

  it('太阳弧页面快照沿用参考端的时分秒、经纬度文本与初始时间轴类型', async () => {
    const source = { ...chart, params: { ...chart.params, lat: 30, lon: 120 }, result: { ...chart.result, params: { ...chart.params } } };
    rpc.mockResolvedValue(payload('2026-10-31 12:00'));
    render(<AstroSolarArcOriginalPanel chart={source} />);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('solararc', source)).not.toBeNull());
    const text = resolveTechniqueSnapshotForChart('solararc', source)!.content;
    expect(text).toMatch(/推运时间：\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/);
    expect(text).toContain('推运经纬度：120e00 30n00');
    expect(text).toContain('时间步进：y');
  });

  it('太阳弧换目标和换盘期间不交付旧快照，迟到响应不能覆盖新盘', async () => {
    let finishOld!: (value: any) => void;
    rpc.mockResolvedValueOnce(payload('2026-10-31 12:00')).mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve; })).mockResolvedValueOnce(payload('2027-01-01 12:00'));
    const view = render(<AstroSolarArcOriginalPanel chart={chart} />);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('solararc', chart)?.meta?.sourceSignature).toBe(sourceSignature(chart)));
    const previous = loadTechniqueSnapshot('solararc')?.content;
    setTimedYear('太阳弧', 2027);
    await waitFor(() => expect(finishOld).toBeTypeOf('function'));
    expect(resolveTechniqueSnapshotForChart('solararc', chart)).toBeNull();
    expect(loadTechniqueSnapshot('solararc')?.content).toBe(previous);
    const other = { ...chart, params: { ...chart.params, lon: '121e00' } };
    view.rerender(<AstroSolarArcOriginalPanel chart={other} />);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('solararc', other)?.meta?.sourceSignature).toBe(sourceSignature(other)));
    const fresh = loadTechniqueSnapshot('solararc')?.content;
    await act(async () => finishOld(payload('2027-01-01 12:00')));
    expect(loadTechniqueSnapshot('solararc')?.content).toBe(fresh);
    expect(resolveTechniqueSnapshotForChart('solararc', chart)).toBeNull();
  });

  it('备用太阳弧面板重算期间不可把旧结果标为新设置，并绑定本命', async () => {
    let finish!: (value: any) => void;
    rpc.mockResolvedValueOnce(payload('2026-10-31 12:00')).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    render(<AstroTrueSolarArcTransitPanel chart={chart} chartParams={chart.params} method="solar_arc" />);
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('solararc', chart)?.meta?.sourceSignature).toBe(sourceSignature(chart)));
    const previous = loadTechniqueSnapshot('solararc')?.content;
    fireEvent.change(screen.getByLabelText('太阳弧目标年龄'), { target: { value: '45' } });
    await waitFor(() => expect(finish).toBeTypeOf('function'));
    expect(resolveTechniqueSnapshotForChart('solararc', chart)).toBeNull();
    expect(loadTechniqueSnapshot('solararc')?.content).toBe(previous);
    await act(async () => finish(payload('2035-01-01 12:00')));
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('solararc', chart)).not.toBeNull());
  });

  it('备用太阳弧请求中输入无效容许度会停止等待，迟到结果不恢复', async () => {
    let finish!: (value: any) => void;
    rpc.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    render(<AstroTrueSolarArcTransitPanel chart={chart} chartParams={chart.params} method="solar_arc" />);
    await waitFor(() => expect(finish).toBeTypeOf('function'));
    expect(screen.getByTestId('technique-skeleton')).toHaveAttribute('aria-busy', 'true');
    fireEvent.change(screen.getByLabelText('太阳弧行运相位容许度'), { target: { value: '11' } });
    expect(screen.getByRole('alert')).toHaveTextContent('相位容许度须在0–10°之间');
    expect(screen.queryByTestId('technique-skeleton')).toBeNull();
    await act(async () => finish(payload('2026-10-31 12:00')));
    expect(resolveTechniqueSnapshotForChart('solararc', chart)).toBeNull();
    expect(screen.queryByTestId('technique-skeleton')).toBeNull();
  });
});
