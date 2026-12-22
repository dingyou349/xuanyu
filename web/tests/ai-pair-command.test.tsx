import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AIPanel } from '../src/AIPanel';
import { pairComputationSignature } from '../src/ai/pairContext';
import { getDefaultCustomConfig, saveStoredCustomConfig, setStoredAiMode, streamChatCompletion } from '../src/aiModelService';
import { closeAiTechniqueDetails, openAiTechniqueDetails } from './helpers/aiWorkspaceNavigation';

const { getLocal, listLocal, prepare } = vi.hoisted(() => ({ getLocal: vi.fn(), listLocal: vi.fn(), prepare: vi.fn() }));
vi.mock('../src/archive/repository', () => ({ archiveRepository: { getLocal, listLocal } }));
vi.mock('../src/aiModelService', async (original) => ({ ...await original<typeof import('../src/aiModelService')>(), streamChatCompletion: vi.fn(async () => '双盘回答') }));
vi.mock('../src/ai/pairComputation', async (original) => ({ ...await original<typeof import('../src/ai/pairComputation')>(), preparePairTechniqueResults: prepare }));

const self = { id: 'self', kind: 'astrology', name: '张三', params: { date: '1990-05-18', time: '10:00:00' }, result: { objects: { Sun: { sign: 'Aries', lon: 10 } } } };
const partner = { id: 'other-1234', kind: 'astrology', name: '李四', params: { date: '1992-03-07', time: '08:30:00' }, result: { objects: { Moon: { sign: 'Taurus', lon: 35 } } } };
const summary = (id = partner.id, name = partner.name) => ({ id, name, recordType: 'chart', chart: { kind: 'astrology', params: partner.params } });
const record = (id = partner.id, name = partner.name) => ({ id, name, recordType: 'chart', chart: { ...partner, id, name } });
const input = () => screen.getByRole('textbox', { name: '输入研判问题' });
const send = (text: string) => { fireEvent.change(input(), { target: { value: text } }); fireEvent.click(screen.getByRole('button', { name: '发送消息' })); };

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  setStoredAiMode('custom');
  saveStoredCustomConfig(getDefaultCustomConfig());
  listLocal.mockResolvedValue([summary()]);
  getLocal.mockResolvedValue(record());
  prepare.mockImplementation(async (a, b, keys) => ({ signature: pairComputationSignature(a, b, keys), self: {}, partner: {}, relationships: [] }));
});

describe('/合盘 命令', () => {
  it('读取对方完整存档，等待两盘计算后自动发送正确归属的上下文', async () => {
    render(<AIPanel session={null} currentChart={self as any} />);
    const d1 = await openAiTechniqueDetails(false, "source");
    await within(within(d1).getByLabelText('合盘对方')).findByRole('option', { name: /李四/ });
    await closeAiTechniqueDetails();
    send('/合盘 李四');
    await waitFor(() => expect(streamChatCompletion).toHaveBeenCalledTimes(1));
    expect(getLocal).toHaveBeenCalledWith('other-1234');
    const payload = JSON.stringify(vi.mocked(streamChatCompletion).mock.calls[0][0].messages);
    expect(payload).toContain('本人「张三」与对方「李四」');
    expect(payload).toContain('1992-03-07 08:30:00');
    expect(payload).toContain('相处模式');
    const d2 = await openAiTechniqueDetails(false, "source");
    expect(within(d2).getByLabelText('合盘对方')).toHaveValue('local:other-1234');
  });

  it('同名命盘不会被静默选中，补全引用能指定其中一张', async () => {
    listLocal.mockResolvedValue([summary('other-1234'), summary('other-5678')]);
    getLocal.mockImplementation(async id => record(id));
    render(<AIPanel session={null} currentChart={self as any} />);
    const d1 = await openAiTechniqueDetails(false, "source");
    await within(within(d1).getByLabelText('合盘对方')).findAllByRole('option', { name: /李四/ });
    await closeAiTechniqueDetails();
    send('/合盘 李四');
    await screen.findByText(/同名|多张/);
    expect(getLocal).not.toHaveBeenCalled();
    expect(streamChatCompletion).not.toHaveBeenCalled();
    fireEvent.change(input(), { target: { value: '/合盘 李' } });
    const candidates = within(screen.getByRole('listbox', { name: '斜杠命令与参数补全' }));
    fireEvent.click(candidates.getByRole('option', { name: /5678/ }));
    expect(input()).toHaveValue('/合盘 @[命盘:李四#local:other-5678]');
    fireEvent.click(screen.getByRole('button', { name: '发送消息' }));
    await waitFor(() => expect(streamChatCompletion).toHaveBeenCalledTimes(1));
    expect(getLocal).toHaveBeenCalledWith('other-5678');
  });

  it('读取对方时用户修改输入，不挂载旧结果也不自动发送', async () => {
    let resolve!: (value: ReturnType<typeof record>) => void;
    getLocal.mockReturnValue(new Promise(r => { resolve = r; }));
    render(<AIPanel session={null} currentChart={self as any} />);
    const d1 = await openAiTechniqueDetails(false, "source");
    await within(within(d1).getByLabelText('合盘对方')).findByRole('option', { name: /李四/ });
    await closeAiTechniqueDetails();
    send('/合盘 李四');
    await waitFor(() => expect(getLocal).toHaveBeenCalled());
    fireEvent.change(input(), { target: { value: '改问其他问题' } });
    await act(async () => { resolve(record()); });
    expect(input()).toHaveValue('改问其他问题');
    expect(streamChatCompletion).not.toHaveBeenCalled();
    const d2 = await openAiTechniqueDetails(false, "source");
    expect(within(d2).getByLabelText('合盘对方')).toHaveValue('');
  });

  it('重算期间用户修改输入，不自动发送过时的问题', async () => {
    let resolve!: (value: any) => void;
    prepare.mockImplementation((a, b, keys) => new Promise(r => { resolve = () => r({ signature: pairComputationSignature(a, b, keys), self: {}, partner: {}, relationships: [] }); }));
    render(<AIPanel session={null} currentChart={self as any} />);
    const d1 = await openAiTechniqueDetails(false, "source");
    await within(within(d1).getByLabelText('合盘对方')).findByRole('option', { name: /李四/ });
    await closeAiTechniqueDetails();
    send('/合盘 李四');
    await waitFor(() => expect(prepare).toHaveBeenCalled());
    fireEvent.change(input(), { target: { value: '改问其他问题' } });
    await act(async () => { resolve(undefined); });
    expect(input()).toHaveValue('改问其他问题');
    expect(streamChatCompletion).not.toHaveBeenCalled();
  });

  it('不写名字时使用已经挂载的对方，无需再次读取存档', async () => {
    render(<AIPanel session={null} currentChart={self as any} />);
    const d1 = await openAiTechniqueDetails(false, "source");
    await within(within(d1).getByLabelText('合盘对方')).findByRole('option', { name: /李四/ });
    fireEvent.change(within(d1).getByLabelText('合盘对方'), { target: { value: 'local:other-1234' } });
    await waitFor(() => expect(within(d1).getByLabelText('合盘对方')).toHaveValue('local:other-1234'));
    await closeAiTechniqueDetails();
    fireEvent.change(input(), { target: { value: '/合盘' } });
    await waitFor(() => expect(screen.getByRole('button', { name: '发送消息' })).not.toBeDisabled());
    fireEvent.click(screen.getByRole('button', { name: '发送消息' }));
    await waitFor(() => expect(streamChatCompletion).toHaveBeenCalledTimes(1));
    expect(getLocal).toHaveBeenCalledTimes(1);
  });

  it('双盘计算失败时不发送，显示可重试入口并保留问题', async () => {
    prepare.mockRejectedValueOnce(new Error('计算暂不可用'));
    render(<AIPanel session={null} currentChart={self as any} />);
    const d1 = await openAiTechniqueDetails(false, "source");
    await within(within(d1).getByLabelText('合盘对方')).findByRole('option', { name: /李四/ });
    await closeAiTechniqueDetails();
    send('/合盘 李四');
    await waitFor(() => expect(screen.getAllByText(/双盘计算失败/).length).toBeGreaterThan(0));
    expect(streamChatCompletion).not.toHaveBeenCalled();
    expect((input() as HTMLTextAreaElement).value).toContain('相处模式');
    fireEvent.click(screen.getByRole('button', { name: '重试双盘计算' }));
    await waitFor(() => expect(screen.getByRole('button', { name: '发送消息' })).not.toBeDisabled());
    fireEvent.click(screen.getByRole('button', { name: '发送消息' }));
    await waitFor(() => expect(streamChatCompletion).toHaveBeenCalledTimes(1));
  });
});
