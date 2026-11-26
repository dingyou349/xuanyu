import { useState } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AiPairMountPanel } from '../src/ai/AiPairMountPanel';
import { buildQuickMountSource } from '../src/ai/quickMount';
import { pairSourceOptions } from '../src/ai/pairSources';
import { createArchiveRecord } from '../src/archive/types';

const { calculate, saveLocal } = vi.hoisted(() => ({ calculate: vi.fn(), saveLocal: vi.fn() }));
vi.mock('../src/platform/tauriBridge', async original => ({
  ...await original<typeof import('../src/platform/tauriBridge')>(), calculateChartNative: calculate,
}));
vi.mock('../src/archive/repository', () => ({ archiveRepository: { saveLocal, getLocal: vi.fn() } }));

const draft = { date: '2001-02-03', time: '04:05:06', zone: '+08:00', latitude: 39.9, longitude: 116.4,
  cityName: '合成地点', name: '合成即时盘', gender: 'female' as const };
const natal = buildQuickMountSource('natal', draft, 'quick-a');
const event = buildQuickMountSource('event', draft, 'quick-event');
const existing: any = { ...natal, id: 'existing', name: '已有命盘', aiSource: undefined };
const liureng = {
  nongli: { year: '己巳', monthGanZi: '丙子', dayGanZi: '丙寅', time: '甲午' },
  fourColumns: { year: { ganzi: '己巳' }, month: { ganzi: '丙子' }, day: { ganzi: '丙寅' }, time: { ganzi: '甲午' } },
  xun: { 旬首: '甲子', 旬空: '戌亥' }, gods: {}, godsYear: { taisui1: {} }, godsMonth: {}, godsGan: {}, godsZi: {},
};
const stars = { isDiurnal: true, objects: [{ id: 'Sun', sign: 'Sagittarius', lon: 267 }] };
const timestamp = '2026-11-09T08:00:00.000Z';

function Harness({ source = natal, scope = 'chat-a', current = () => true }: { source?: any; scope?: string; current?: () => boolean }) {
  const [self, setSelf] = useState<any>(source);
  return <><AiPairMountPanel currentChart={existing} activeChart={self} partnerChart={null}
    choices={pairSourceOptions(existing, [], [])} disabled={false} saveScope={scope} isCurrent={current}
    onSelf={setSelf} onPartner={() => {}} onRefresh={() => {}} />
    <output data-testid="selected">{JSON.stringify(self)}</output></>;
}

beforeEach(() => {
  vi.resetAllMocks();
  calculate.mockImplementation(async (request: any) => request.kind === 'astrology'
    ? { kind: 'astrology', name: request.name, params: request.params, result: { chart: stars }, coreVersion: 'astro-engine', calculatedAt: timestamp }
    : { kind: 'liureng-gods', params: request.params, result: { liureng }, engineVersion: 'liureng-engine', calculatedAt: timestamp });
  saveLocal.mockImplementation(async (chart, metadata) => createArchiveRecord(chart, metadata));
});

describe('保存 AI 即时来源', () => {
  it('先计算真实星盘，再保存为本机命盘并选中存档', async () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: '保存为命盘' }));
    await waitFor(() => expect(saveLocal).toHaveBeenCalledTimes(1));
    const [chart, metadata] = saveLocal.mock.calls[0];
    expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'astrology', fullAstrology: true, params: natal.params }));
    expect(chart).toMatchObject({ name: draft.name, kind: 'astrology', result: { chart: stars }, coreVersion: 'astro-engine', calculatedAt: timestamp });
    expect(chart).not.toHaveProperty('aiSource');
    expect(metadata).toMatchObject({ name: draft.name, recordType: 'chart' });
    await waitFor(() => expect((screen.getByLabelText('本人命盘') as HTMLSelectElement).value).toMatch(/^local:/));
    expect(screen.getByText(/已保存.*本机/)).toBeInTheDocument();
  });

  it('起课先取得同课四柱、星历并生成三传，保存真实结果而不是占位', async () => {
    render(<Harness source={event} />);
    fireEvent.click(screen.getByRole('button', { name: '保存为事盘' }));
    await waitFor(() => expect(saveLocal).toHaveBeenCalledTimes(1));
    const [chart, metadata] = saveLocal.mock.calls[0];
    expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'liureng-gods' }));
    expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'astrology', fullAstrology: true }));
    expect(chart).toMatchObject({ kind: 'liureng-gods', result: { liureng }, coreVersion: 'liureng-engine', params: event.params });
    expect(chart.result).not.toHaveProperty('aiQuickTimepoint');
    expect(metadata.recordType).toBe('case');
  });

  it('空结果和计算失败不写入，错误可见', async () => {
    calculate.mockResolvedValue({ kind: 'astrology', params: natal.params, result: {}, coreVersion: 'engine', calculatedAt: timestamp });
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: '保存为命盘' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/计算|星体/);
    expect(saveLocal).not.toHaveBeenCalled();
    calculate.mockRejectedValue(Error('后端不可用'));
    fireEvent.click(screen.getByRole('button', { name: '保存为命盘' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('后端不可用');
    expect(saveLocal).not.toHaveBeenCalled();
  });

  it('六壬缺少同课结果时不会保存事盘', async () => {
    calculate.mockImplementation(async ({ kind }: any) => kind === 'astrology'
      ? { result: { chart: stars } } : { result: {}, engineVersion: 'engine', calculatedAt: timestamp });
    render(<Harness source={event} />);
    fireEvent.click(screen.getByRole('button', { name: '保存为事盘' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/同课|星历/);
    expect(saveLocal).not.toHaveBeenCalled();
  });

  it('防止重复点击，取消后迟到的计算不会写入', async () => {
    let release!: (value: any) => void;
    calculate.mockReturnValue(new Promise(resolve => { release = resolve; }));
    render(<Harness />);
    const save = screen.getByRole('button', { name: '保存为命盘' });
    fireEvent.click(save); fireEvent.click(save);
    expect(calculate).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: '取消保存' }));
    await act(async () => release({ params: natal.params, result: { chart: stars }, coreVersion: 'engine', calculatedAt: timestamp }));
    expect(saveLocal).not.toHaveBeenCalled();

    expect(screen.getByText(/已取消保存/)).toBeInTheDocument();
  });

  it('计算时切换来源或会话后，旧结果不得开始写入', async () => {
    let release!: (value: any) => void;
    calculate.mockReturnValue(new Promise(resolve => { release = resolve; }));
    const view = render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: '保存为命盘' }));
    fireEvent.change(screen.getByLabelText('本人命盘'), { target: { value: 'current' } });
    await act(async () => release({ params: natal.params, result: { chart: stars }, coreVersion: 'engine', calculatedAt: timestamp }));
    expect(saveLocal).not.toHaveBeenCalled();
    expect(screen.getByTestId('selected')).toHaveTextContent('已有命盘');

    view.unmount();
    calculate.mockReturnValue(new Promise(resolve => { release = resolve; }));
    const next = render(<Harness scope="chat-a" />);
    fireEvent.click(screen.getByRole('button', { name: '保存为命盘' }));
    next.rerender(<Harness scope="chat-b" />);
    await act(async () => release({ params: natal.params, result: { chart: stars }, coreVersion: 'engine', calculatedAt: timestamp }));
    expect(saveLocal).not.toHaveBeenCalled();

    next.unmount();
    let accountCurrent = true;
    calculate.mockReturnValue(new Promise(resolve => { release = resolve; }));
    render(<Harness current={() => accountCurrent} />);
    fireEvent.click(screen.getByRole('button', { name: '保存为命盘' }));
    accountCurrent = false;
    await act(async () => release({ params: natal.params, result: { chart: stars }, coreVersion: 'engine', calculatedAt: timestamp }));
    expect(saveLocal).not.toHaveBeenCalled();
  });

  it('写入已开始时切换来源，完成后不覆盖新选择；写入失败则明确提示', async () => {
    let release!: (value: any) => void;
    saveLocal.mockImplementation((chart, metadata) => new Promise(resolve => { release = () => resolve(createArchiveRecord(chart, metadata)); }));
    const view = render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: '保存为命盘' }));
    await waitFor(() => expect(saveLocal).toHaveBeenCalledTimes(1));
    fireEvent.change(screen.getByLabelText('本人命盘'), { target: { value: 'current' } });
    await act(async () => release(undefined));
    expect(screen.getByTestId('selected')).toHaveTextContent('已有命盘');
    expect(screen.getByText(/已保存.*当前选择/)).toBeInTheDocument();

    view.unmount(); saveLocal.mockRejectedValue(Error('存储空间不足'));
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: '保存为命盘' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('存储空间不足');
    expect(screen.getByLabelText('本人命盘')).toHaveValue('quick:quick-a');
  });
});
