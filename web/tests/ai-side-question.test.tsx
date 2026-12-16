import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AIPanel } from '../src/AIPanel';
import { getChatSessions, getDefaultCustomConfig, saveChatSessions, streamChatCompletion } from '../src/aiModelService';

vi.mock('../src/aiModelService', async original => ({
  ...await original<typeof import('../src/aiModelService')>(), streamChatCompletion: vi.fn(),
}));
const originalConversation = { id: 'main', title: '主线', createdAt: 1, updatedAt: 2,
  messages: [{ id: 'u', role: 'user' as const, content: '主线问题', createdAt: 1 },
    { id: 'a', role: 'assistant' as const, content: '主线回答', createdAt: 2 }] };
beforeEach(() => {
  localStorage.clear(); sessionStorage.clear();
  localStorage.setItem('xuanyu.ai.mode', 'custom');
  localStorage.setItem('xuanyu.ai.custom_config', JSON.stringify({ ...getDefaultCustomConfig(), endpoint: 'https://example.test/v1', model: 'test' }));
  saveChatSessions([originalConversation]);
  vi.mocked(streamChatCompletion).mockReset();
});
afterEach(() => vi.restoreAllMocks());

function openSide(text: string) {
  fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: `/side ${text}` } });
  fireEvent.click(screen.getByRole('button', { name: '发送消息' }));
}

it('旁问携带当前对话上下文但不写入主线，关闭后答案不再保留', async () => {
  vi.mocked(streamChatCompletion).mockImplementation(async options => { options.onChunk('临时回答'); return '临时回答'; });
  render(<AIPanel currentChart={null} />);
  openSide('刚才说了什么');
  const dialog = await screen.findByRole('dialog', { name: /旁问/ });
  expect(vi.mocked(streamChatCompletion)).not.toHaveBeenCalled();
  expect(within(dialog).getByRole('textbox', { name: '旁问问题' })).toHaveValue('刚才说了什么');
  fireEvent.click(within(dialog).getByRole('button', { name: '详情' }));
  const previewSystem = within(dialog).getByTestId('ai-send-system-preview').textContent;
  fireEvent.click(within(dialog).getByRole('button', { name: '提问' }));
  expect(await within(dialog).findByText('临时回答')).toBeVisible();
  const sent = vi.mocked(streamChatCompletion).mock.calls[0][0].messages;
  expect(sent[0].content).toBe(previewSystem);
  expect(sent).toEqual(expect.arrayContaining([
    expect.objectContaining({ role: 'user', content: '主线问题' }),
    expect.objectContaining({ role: 'assistant', content: '主线回答' }),
    expect.objectContaining({ role: 'user', content: '刚才说了什么' }),
  ]));
  expect(getChatSessions()).toEqual([originalConversation]);
  fireEvent.click(within(dialog).getByRole('button', { name: '关闭旁问' }));
  expect(screen.queryByText('临时回答')).toBeNull();
  expect(getChatSessions()).toEqual([originalConversation]);
});

it('关闭正在生成的旁问会取消请求，迟到的片段不会污染下一次旁问', async () => {
  let resolve!: (value: string) => void;
  vi.mocked(streamChatCompletion).mockImplementation(options => new Promise<string>(done => { resolve = done; }));
  render(<AIPanel currentChart={null} />);
  openSide('临时问题');
  const dialog = await screen.findByRole('dialog', { name: /旁问/ });
  fireEvent.click(within(dialog).getByRole('button', { name: '提问' }));
  await waitFor(() => expect(vi.mocked(streamChatCompletion)).toHaveBeenCalledTimes(1));
  const call = vi.mocked(streamChatCompletion).mock.calls[0][0];
  fireEvent.click(within(dialog).getByRole('button', { name: '关闭旁问' }));
  expect(call.signal?.aborted).toBe(true);
  await act(async () => { call.onChunk('迟到内容'); resolve('迟到内容'); });
  openSide('新的问题');
  expect(await screen.findByRole('dialog', { name: /旁问/ })).toBeVisible();
  expect(screen.queryByText('迟到内容')).toBeNull();
  expect(getChatSessions()).toEqual([originalConversation]);
});

it('修改正在生成的旁问会取消旧请求，迟到答案不会对应新问题', async () => {
  let resolve!: (value: string) => void;
  vi.mocked(streamChatCompletion).mockImplementation(() => new Promise<string>(done => { resolve = done; }));
  render(<AIPanel currentChart={null} />);
  openSide('第一个问题');
  const dialog = await screen.findByRole('dialog', { name: /旁问/ });
  fireEvent.click(within(dialog).getByRole('button', { name: '提问' }));
  await waitFor(() => expect(vi.mocked(streamChatCompletion)).toHaveBeenCalledTimes(1));
  const call = vi.mocked(streamChatCompletion).mock.calls[0][0];
  fireEvent.change(within(dialog).getByRole('textbox', { name: '旁问问题' }), { target: { value: '第二个问题' } });
  expect(call.signal?.aborted).toBe(true);
  await act(async () => { call.onChunk('旧答案'); resolve('旧答案'); });
  expect(within(dialog).queryByText('旧答案')).toBeNull();
  expect(within(dialog).getByRole('button', { name: '提问' })).toBeEnabled();
});

it('切回问策后保留旁问草稿，并允许重试已经中断的请求', async () => {
  let resolve!: (value: string) => void;
  const stream = vi.mocked(streamChatCompletion);
  stream.mockImplementationOnce(() => new Promise<string>(done => { resolve = done; })).mockResolvedValueOnce('重试回答');
  const view = render(<AIPanel currentChart={null} />);
  openSide('临时问题');
  const dialog = await screen.findByRole('dialog', { name: /旁问/ });
  fireEvent.click(within(dialog).getByRole('button', { name: '提问' }));
  await waitFor(() => expect(stream).toHaveBeenCalledTimes(1));

  view.rerender(<AIPanel currentChart={null} visible={false} />);
  expect(stream.mock.calls[0][0].signal?.aborted).toBe(true);
  await act(async () => { resolve('迟到内容'); });
  view.rerender(<AIPanel currentChart={null} />);
  const returned = await screen.findByRole('dialog', { name: /旁问/ });
  expect(within(returned).getByRole('textbox', { name: '旁问问题' })).toHaveValue('临时问题');
  const ask = within(returned).getByRole('button', { name: '提问' });
  expect(ask).toBeEnabled();
  fireEvent.click(ask);
  expect(await within(returned).findByText('重试回答')).toBeVisible();
});

it('转入主线时正常发送问题，临时答案不会混入主线历史', async () => {
  vi.mocked(streamChatCompletion)
    .mockImplementationOnce(async options => { options.onChunk('仅旁问答案'); return '仅旁问答案'; })
    .mockImplementationOnce(async options => { options.onChunk('主线新答案'); return '主线新答案'; });
  render(<AIPanel currentChart={null} />);
  openSide('需要追问的事');
  const dialog = await screen.findByRole('dialog', { name: /旁问/ });
  fireEvent.click(within(dialog).getByRole('button', { name: '提问' }));
  expect(await within(dialog).findByText('仅旁问答案')).toBeVisible();
  fireEvent.click(within(dialog).getByRole('button', { name: '转入主线' }));
  await waitFor(() => expect(screen.getByText('主线新答案')).toBeVisible());
  const contents = getChatSessions().find(item => item.id === 'main')!.messages.map(item => item.content);
  expect(contents).toEqual(['主线问题', '主线回答', '需要追问的事', '主线新答案']);
  expect(contents).not.toContain('仅旁问答案');
});

it('未登录仍可准备本机旁问，转入主线被登录条件阻止时保留问题供重试', async () => {
  localStorage.setItem('xuanyu.ai.mode', 'server');
  render(<AIPanel currentChart={null} />);
  openSide('需保留的问题');
  const dialog = await screen.findByRole('dialog', { name: /旁问/ });
  fireEvent.click(within(dialog).getByRole('button', { name: '转入主线' }));
  expect(await screen.findByText('请先登录后使用服务端模型')).toBeVisible();
  expect(screen.getByRole('textbox', { name: '输入研判问题' })).toHaveValue('需保留的问题');
  expect(screen.getByRole('button', { name: '发送消息' })).toBeDisabled();
  expect(streamChatCompletion).not.toHaveBeenCalled();
  expect(getChatSessions()).toEqual([originalConversation]);
});
