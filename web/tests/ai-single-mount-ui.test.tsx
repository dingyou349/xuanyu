import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AIPanel } from '../src/AIPanel';
import { getDefaultCustomConfig, saveStoredCustomConfig, setStoredAiMode, streamChatCompletion } from '../src/aiModelService';
import { pairComputationSignature } from '../src/ai/pairContext';
import { closeAiTechniqueDetails, openAiTechniqueDetails } from './helpers/aiWorkspaceNavigation';

const { getLocal, listLocal, prepareSingleTechniqueResults, preparePairTechniqueResults } = vi.hoisted(() => ({ getLocal: vi.fn(), listLocal: vi.fn(), prepareSingleTechniqueResults: vi.fn(), preparePairTechniqueResults: vi.fn() }));
vi.mock('../src/archive/repository', () => ({ archiveRepository: { getLocal, listLocal } }));
vi.mock('../src/ai/pairComputation', async original => ({ ...await original<typeof import('../src/ai/pairComputation')>(), prepareSingleTechniqueResults, preparePairTechniqueResults }));
vi.mock('../src/aiModelService', async original => ({ ...await original<typeof import('../src/aiModelService')>(), streamChatCompletion: vi.fn(async () => '合成回答') }));

const params = { date: '1990-05-18', time: '10:00:00', zone: '+08:00', latitude: 39.9, longitude: 116.4, gender: 'male' };
const first = { id: 'a', name: '甲', kind: 'astrology', params, result: {} } as any;
const second = { id: 'b', name: '乙', kind: 'astrology', params: { ...params, date: '1992-03-07' }, result: {} } as any;

beforeEach(() => {
  localStorage.clear(); vi.clearAllMocks();
  setStoredAiMode('custom');
  saveStoredCustomConfig({ ...getDefaultCustomConfig(), model: 'fixture-model' });
  listLocal.mockResolvedValue([{ id: 'b', name: '乙', recordType: 'chart', chart: second }]);
  getLocal.mockResolvedValue({ id: 'b', name: '乙', recordType: 'chart', chart: second, settings: {} });
});

describe('AI 单盘挂载与切换', () => {
  it('多个长技法按预算公平送出，发送前预览显示实际裁剪结果', async () => {
    const markers = ['甲', '乙', '丙', '丁', '戊'];
    const order = ['natal', 'bazi', 'ziwei', 'qizheng', 'vedic'];
    prepareSingleTechniqueResults.mockImplementation(async (chart, keys) => ({
      signature: pairComputationSignature(chart, null, keys),
      self: Object.fromEntries(keys.map((key: string, idx: number) => [key, { status: 'ready', content: (markers[order.indexOf(key)] ?? markers[idx % markers.length]).repeat(15000) }])),
      partner: {}, relationships: [],
    }));
    render(<AIPanel currentChart={first} />);
    fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '分析此盘' } });
    await waitFor(() => expect(screen.getByRole('button', { name: '发送消息' })).not.toBeDisabled());
    const preview = screen.getByTestId('ai-send-context-preview');
    expect(preview).toHaveTextContent('裁剪');
    fireEvent.click(within(preview).getByRole('button', { name: '查看命盘与技法全文' }));
    const source = within(preview).getByTestId('ai-send-source-full').textContent || '';
    expect(source.length).toBeLessThanOrEqual(24000);
    for (const marker of markers) expect(source.includes(marker.repeat(600))).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: '发送消息' }));
    await waitFor(() => expect(streamChatCompletion).toHaveBeenCalled());
    expect(vi.mocked(streamChatCompletion).mock.calls.at(-1)![0].messages[0].content).toContain(source);
  });

  it('挂载设置中逐项展示当前盘真实结果，未完成时不发送', async () => {
    let pending!: { chart: any; keys: string[]; signal: AbortSignal; onProgress: (value: any) => void; resolve: (value: any) => void };
    prepareSingleTechniqueResults.mockImplementation((chart, keys, { signal, onProgress }) => new Promise(resolve => { pending = { chart, keys, signal, onProgress, resolve }; }));
    render(<AIPanel currentChart={first} />);
    await waitFor(() => expect(pending).toBeDefined());
    const dialog = await openAiTechniqueDetails(false, 'preview');
    const preview = within(dialog).getByRole('region', { name: '本轮参考资料预览' });
    expect(preview).toHaveTextContent('计算中');
    const partial = { signature: pairComputationSignature(first, null, pending.keys), self: { bazi: { status: 'ready', content: '合成甲四柱真实内容' } }, partner: {}, relationships: [] };
    await act(async () => pending.onProgress(partial));
    expect(preview).toHaveTextContent('合成甲四柱真实内容');
    expect(preview).toHaveTextContent('已就绪');
    expect(preview).toHaveTextContent('计算中');
    fireEvent.click(within(dialog).getByRole('button', { name: '完成' }));
    fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '分析此盘' } });
    expect(screen.getByRole('button', { name: '发送消息' })).toBeDisabled();
    await act(async () => pending.resolve(partial));
    fireEvent.click(within(screen.getByTestId('ai-send-context-preview')).getByRole('button', { name: '详情' }));
    expect(screen.getByTestId('ai-send-system-preview')).toHaveTextContent('合成甲四柱真实内容');
  });

  it('等待新盘计算，旧盘迟到结果不进入预览或实际发送', async () => {
    const pending: Array<{ chart: any; keys: string[]; signal: AbortSignal; onProgress: (value: any) => void; resolve: (value: any) => void }> = [];
    prepareSingleTechniqueResults.mockImplementation((chart, keys, { signal, onProgress }) => new Promise(resolve => pending.push({ chart, keys, signal, onProgress, resolve })));
    render(<AIPanel currentChart={first} />);
    await waitFor(() => expect(pending).toHaveLength(1));
    const input = screen.getByRole('textbox', { name: '输入研判问题' });
    const sendBtn = screen.getByRole('button', { name: '发送消息' });
    const dialog = await openAiTechniqueDetails(false, 'source');
    await within(within(dialog).getByLabelText('本人命盘')).findByRole('option', { name: /本机.*乙/ });
    fireEvent.change(within(dialog).getByLabelText('本人命盘'), { target: { value: 'local:b' } });
    await closeAiTechniqueDetails();
    await waitFor(() => expect(pending).toHaveLength(2));
    expect(pending[0].signal.aborted).toBe(true);
    fireEvent.change(input, { target: { value: '分析此盘' } });
    expect(sendBtn).toBeDisabled();
    const finish = (item: typeof pending[number], text: string) => item.resolve({ signature: pairComputationSignature(item.chart, null, item.keys), self: { natal: { status: 'ready', content: text } }, partner: {}, relationships: [] });
    await act(async () => pending[0].onProgress({ signature: pairComputationSignature(first, null, pending[0].keys), self: { natal: { status: 'ready', content: '甲盘迟到进度' } }, partner: {}, relationships: [] }));
    await act(async () => finish(pending[1], '乙盘独有计算结果'));
    await act(async () => finish(pending[0], '甲盘迟到计算结果'));
    fireEvent.click(within(screen.getByTestId('ai-send-context-preview')).getByRole('button', { name: '详情' }));
    const preview = screen.getByTestId('ai-send-system-preview');
    expect(preview).toHaveTextContent('乙盘独有计算结果');
    expect(preview).not.toHaveTextContent('甲盘迟到计算结果');
    expect(preview).not.toHaveTextContent('甲盘迟到进度');
    await waitFor(() => expect(screen.getByRole('button', { name: '发送消息' })).not.toBeDisabled());
    fireEvent.click(screen.getByRole('button', { name: '发送消息' }));
    await waitFor(() => expect(streamChatCompletion).toHaveBeenCalled());
    const sent = JSON.stringify(vi.mocked(streamChatCompletion).mock.calls.at(-1)![0].messages);
    expect(sent).toContain('乙盘独有计算结果');
    expect(sent).not.toContain('甲盘迟到计算结果');
  });

  it('可以停止迟迟未完成的计算，再重试；停止后的迟到结果不能使用', async () => {
    const pending: Array<{ chart: any; keys: string[]; signal: AbortSignal; resolve: (value: any) => void }> = [];
    prepareSingleTechniqueResults.mockImplementation((chart, keys, { signal }) => new Promise(resolve => pending.push({ chart, keys, signal, resolve })));
    render(<AIPanel currentChart={first} />);
    await waitFor(() => expect(pending).toHaveLength(1));
    fireEvent.click(screen.getByRole('button', { name: '停止命盘技法计算' }));
    expect(pending[0].signal.aborted).toBe(true);
    expect(screen.getByRole('button', { name: '重试命盘技法计算' }).parentElement).toHaveTextContent('已停止自动计算');
    await act(async () => pending[0].resolve({ signature: pairComputationSignature(first, null, pending[0].keys), self: { natal: { status: 'ready', content: '已停止的迟到结果' } }, partner: {}, relationships: [] }));
    fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '分析此盘' } });
    fireEvent.click(within(screen.getByTestId('ai-send-context-preview')).getByRole('button', { name: '详情' }));
    expect(screen.getByTestId('ai-send-system-preview')).not.toHaveTextContent('已停止的迟到结果');
    fireEvent.click(screen.getByRole('button', { name: '重试命盘技法计算' }));
    await waitFor(() => expect(pending).toHaveLength(2));
    expect(screen.getByRole('button', { name: '发送消息' })).toBeDisabled();
    await act(async () => pending[1].resolve({ signature: pairComputationSignature(first, null, pending[1].keys), self: { natal: { status: 'ready', content: '重试后的结果' } }, partner: {}, relationships: [] }));
    expect(screen.getByTestId('ai-send-system-preview')).toHaveTextContent('重试后的结果');
  });

  it('达到等待上限时将未取得的结果标为缺失，并提供重试', async () => {
    let deadline!: () => void;
    let signal!: AbortSignal;
    let report!: (value: any) => void;
    let keys!: string[];
    const original = window.setTimeout.bind(window);
    const timer = vi.spyOn(window, 'setTimeout').mockImplementation(((callback: TimerHandler, ms?: number, ...args: any[]) => {
      if (ms === 30000 && typeof callback === 'function') { deadline = () => callback(...args); return 1; }
      return original(callback, ms, ...args);
    }) as typeof window.setTimeout);
    try {
      prepareSingleTechniqueResults.mockImplementation((_chart, selected, options) => { signal = options.signal; report = options.onProgress; keys = selected; return new Promise(() => {}); });
      render(<AIPanel currentChart={first} />);
      await waitFor(() => { expect(deadline).toBeTypeOf('function'); expect(signal).toBeDefined(); });
      await act(async () => report({ signature: pairComputationSignature(first, null, keys), self: { bazi: { status: 'ready', content: '超时前已算出的四柱' } }, partner: {}, relationships: [] }));
      await act(async () => deadline());
      expect(signal.aborted).toBe(true);
      expect(screen.getByRole('button', { name: '重试命盘技法计算' }).parentElement).toHaveTextContent('超过 30 秒');
      fireEvent.click(within(screen.getByTestId('ai-send-context-preview')).getByRole('button', { name: '详情' }));
      expect(screen.getByTestId('ai-send-system-preview')).toHaveTextContent('超时前已算出的四柱');
    } finally { timer.mockRestore(); }
  });

  it('双盘计算可停止并重试，停止后的迟到结果不会进入预览', async () => {
    const pending: Array<{ self: any; partner: any; keys: string[]; signal: AbortSignal; resolve: (value: any) => void }> = [];
    prepareSingleTechniqueResults.mockImplementation((chart, keys) => Promise.resolve({ signature: pairComputationSignature(chart, null, keys), self: {}, partner: {}, relationships: [] }));
    preparePairTechniqueResults.mockImplementation((self, partner, keys, { signal }) => new Promise(resolve => pending.push({ self, partner, keys, signal, resolve })));
    render(<AIPanel currentChart={first} />);
    const dialog = await openAiTechniqueDetails(false, 'source');
    await within(within(dialog).getByLabelText('合盘对方')).findByRole('option', { name: /乙/ });
    fireEvent.change(within(dialog).getByLabelText('合盘对方'), { target: { value: 'local:b' } });
    await closeAiTechniqueDetails();
    await waitFor(() => expect(pending).toHaveLength(1));
    fireEvent.click(screen.getByRole('button', { name: '停止双盘技法计算' }));
    expect(pending[0].signal.aborted).toBe(true);
    expect(screen.getByRole('button', { name: '重试双盘计算' }).parentElement).toHaveTextContent('已停止');
    await act(async () => pending[0].resolve({ signature: pairComputationSignature(pending[0].self, pending[0].partner, pending[0].keys), self: { natal: { status: 'ready', content: '停止后的旧双盘结果' } }, partner: {}, relationships: [] }));
    fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '分析这两盘' } });
    fireEvent.click(within(screen.getByTestId('ai-send-context-preview')).getByRole('button', { name: '详情' }));
    expect(screen.getByTestId('ai-send-system-preview')).not.toHaveTextContent('停止后的旧双盘结果');
    fireEvent.click(screen.getByRole('button', { name: '重试双盘计算' }));
    await waitFor(() => expect(pending).toHaveLength(2));
    expect(screen.getByRole('button', { name: '发送消息' })).toBeDisabled();
    await act(async () => pending[1].resolve({ signature: pairComputationSignature(pending[1].self, pending[1].partner, pending[1].keys), self: { natal: { status: 'ready', content: '重试后的双盘结果' } }, partner: {}, relationships: [] }));
    expect(screen.getByTestId('ai-send-system-preview')).toHaveTextContent('重试后的双盘结果');
  });

  it('双盘计算达到等待上限后显示缺失并允许重试', async () => {
    let deadline!: () => void;
    let pairSignal!: AbortSignal;
    const original = window.setTimeout.bind(window);
    const timer = vi.spyOn(window, 'setTimeout').mockImplementation(((callback: TimerHandler, ms?: number, ...args: any[]) => {
      if (ms === 30000 && typeof callback === 'function') { deadline = () => callback(...args); return 1; }
      return original(callback, ms, ...args);
    }) as typeof window.setTimeout);
    try {
      prepareSingleTechniqueResults.mockImplementation((chart, keys) => Promise.resolve({ signature: pairComputationSignature(chart, null, keys), self: {}, partner: {}, relationships: [] }));
      preparePairTechniqueResults.mockImplementation((_self, _partner, _keys, options) => { pairSignal = options.signal; return new Promise(() => {}); });
      render(<AIPanel currentChart={first} />);
      const dialog = await openAiTechniqueDetails(false, 'source');
      await within(within(dialog).getByLabelText('合盘对方')).findByRole('option', { name: /乙/ });
      fireEvent.change(within(dialog).getByLabelText('合盘对方'), { target: { value: 'local:b' } });
      await closeAiTechniqueDetails();
      await waitFor(() => { expect(pairSignal).toBeDefined(); expect(deadline).toBeTypeOf('function'); });
      await act(async () => deadline());
      expect(pairSignal.aborted).toBe(true);
      expect(screen.getByRole('button', { name: '重试双盘计算' }).parentElement).toHaveTextContent('超过 30 秒');
    } finally { timer.mockRestore(); }
  });
});
