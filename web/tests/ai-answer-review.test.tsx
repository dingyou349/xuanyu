import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AIPanel } from '../src/AIPanel';
import { updateModelRoute } from '../src/ai/modelRouting';
import { getChatSessions, getDefaultCustomConfig, saveChatSessions, streamChatCompletion, type ChatSession } from '../src/aiModelService';

vi.mock('../src/aiModelService', async original => ({
  ...await original<typeof import('../src/aiModelService')>(), streamChatCompletion: vi.fn(),
}));

const source: ChatSession = {
  id: 'review-session', title: '审阅测试', createdAt: 1, updatedAt: 2,
  messages: [
    { id: 'u1', role: 'user', content: '我的问题', createdAt: 1 },
    { id: 'a1', role: 'assistant', content: '原始回答', createdAt: 2 },
  ],
};
const review = JSON.stringify({ verdict: 'issues', summary: '依据不足', issues: [
  { kind: 'ungrounded', quote: '原始回答', reason: '需要补充依据', severity: 2 },
] });

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear();
  localStorage.setItem('horosa.ai.mode', 'custom');
  localStorage.setItem('horosa.ai.custom_config', JSON.stringify({ ...getDefaultCustomConfig(), endpoint: 'https://example.test/v1', model: 'main', utility: { model: 'review-model' } }));
  saveChatSessions([source]);
  vi.mocked(streamChatCompletion).mockReset();
});
afterEach(() => vi.restoreAllMocks());

function send(value: string) {
  fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value } });
  fireEvent.click(screen.getByRole('button', { name: '发送消息' }));
}

it('审阅上一条回答，保留原文并显示模型与数据范围', async () => {
  vi.mocked(streamChatCompletion).mockResolvedValueOnce(review);
  render(<AIPanel currentChart={null} />);
  send('/review');
  const notes = await screen.findByRole('region', { name: '回答审阅' });
  expect(within(notes).getByText('需要补充依据')).toBeVisible();
  expect(within(notes).getByText(/review-model/)).toBeVisible();
  expect(within(notes).getByText(/未附排盘数据/)).toBeVisible();
  const call = vi.mocked(streamChatCompletion).mock.calls[0][0];
  expect(call.task).toBe('review');
  expect(call.messages[1].content).toContain('我的问题');
  expect(call.messages[1].content).toContain('原始回答');
  expect(getChatSessions()[0].messages[1]).toMatchObject({ content: '原始回答', review: { verdict: 'issues' } });
});

it('审阅结果标注实际配置的审阅槽模型', async () => {
  updateModelRoute('review', { model: 'dedicated-review' });
  vi.mocked(streamChatCompletion).mockResolvedValueOnce(review);
  render(<AIPanel currentChart={null} />);
  send('/审阅');
  const notes = await screen.findByRole('region', { name: '回答审阅' });
  expect(within(notes).getByText(/dedicated-review/)).toBeVisible();
  expect(vi.mocked(streamChatCompletion).mock.calls[0][0].task).toBe('review');
});

it('按批注重写保留原回答，后续上下文只带重写稿', async () => {
  vi.mocked(streamChatCompletion)
    .mockResolvedValueOnce(review)
    .mockImplementationOnce(async options => { options.onChunk('修订回答'); return '修订回答'; })
    .mockResolvedValueOnce('后续回答');
  render(<AIPanel currentChart={null} />);
  send('/审阅');
  const notes = await screen.findByRole('region', { name: '回答审阅' });
  fireEvent.click(within(notes).getByRole('button', { name: '按批注重写' }));
  await waitFor(() => expect(getChatSessions()[0].messages.some(item => item.rewriteOf === 'a1')).toBe(true));
  expect(screen.getByText('修订回答')).toBeVisible();
  const messages = getChatSessions()[0].messages;
  const original = messages.find(item => item.id === 'a1')!;
  const revised = messages.find(item => item.rewriteOf === 'a1')!;
  expect(original.content).toBe('原始回答');
  expect(original.supersededBy).toBe(revised.id);
  expect(revised.content).toBe('修订回答');
  const rewriteCall = vi.mocked(streamChatCompletion).mock.calls[1][0];
  expect(rewriteCall.messages[0].content).toContain('需要补充依据');
  expect(rewriteCall.messages.some(item => item.content === '原始回答')).toBe(false);

  send('接下来呢');
  await screen.findByText('后续回答');
  const nextCall = vi.mocked(streamChatCompletion).mock.calls[2][0];
  expect(nextCall.messages.some(item => item.content === '修订回答')).toBe(true);
  expect(nextCall.messages.some(item => item.content === '原始回答')).toBe(false);
});

it('无效审阅结果不修改原回答，停止重写后不会提交迟到的内容', async () => {
  vi.mocked(streamChatCompletion).mockResolvedValueOnce('不是 JSON').mockResolvedValueOnce(review);
  render(<AIPanel currentChart={null} />);
  send('/审阅');
  expect(await screen.findByText(/审阅结果格式无效/)).toBeVisible();
  expect(getChatSessions()[0]).toEqual(source);
  send('/审阅');
  const notes = await screen.findByRole('region', { name: '回答审阅' });
  let finish!: (text: string) => void;
  vi.mocked(streamChatCompletion).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  fireEvent.click(within(notes).getByRole('button', { name: '按批注重写' }));
  await waitFor(() => expect(vi.mocked(streamChatCompletion)).toHaveBeenCalledTimes(3));
  fireEvent.click(screen.getByRole('button', { name: '停止生成' }));
  await act(async () => { finish('迟到的重写'); });
  expect(getChatSessions()[0].messages).toHaveLength(2);
  expect(screen.queryByText('迟到的重写')).toBeNull();
});

it('截取旧消息创建分支时保留可用的主线，完整分支会重映射重写关联', async () => {
  vi.mocked(streamChatCompletion).mockResolvedValueOnce(review).mockResolvedValueOnce('修订回答');
  render(<AIPanel currentChart={null} />);
  send('/审阅');
  const notes = await screen.findByRole('region', { name: '回答审阅' });
  fireEvent.click(within(notes).getByRole('button', { name: '按批注重写' }));
  await waitFor(() => expect(getChatSessions()[0].messages.some(item => item.rewriteOf === 'a1')).toBe(true));
  fireEvent.click(screen.getAllByRole('button', { name: '从此消息创建分支' })[1]);
  const partial = getChatSessions().find(item => item.parentConversationId === source.id)!;
  expect(partial.messages).toHaveLength(2);
  expect(partial.messages[1].supersededBy).toBeUndefined();

  fireEvent.click(screen.getByRole('button', { name: '打开对话历史' }));
  const history = await screen.findByRole('dialog', { name: '对话历史' });
  fireEvent.click(within(history).getByRole('button', { name: source.title }));
  const branches = screen.getAllByRole('button', { name: '从此消息创建分支' });
  fireEvent.click(branches[branches.length - 1]);
  const full = getChatSessions().find(item => item.parentConversationId === source.id && item.messages.length === 3)!;
  expect(full.messages[1].supersededBy).toBe(full.messages[2].id);
  expect(full.messages[2].rewriteOf).toBe(full.messages[1].id);
});

it('审阅期间其他标签更新时保留两份对话', async () => {
  let finish!: (text: string) => void;
  vi.mocked(streamChatCompletion).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  render(<AIPanel currentChart={null} />);
  send('/审阅');
  await waitFor(() => expect(vi.mocked(streamChatCompletion)).toHaveBeenCalledTimes(1));
  const external = { ...source, updatedAt: 3, messages: [...source.messages, { id: 'outside', role: 'user' as const, content: '另一标签的新消息', createdAt: 3 }] };
  saveChatSessions([external]);
  await act(async () => { finish(review); });
  await waitFor(() => expect(getChatSessions()).toHaveLength(2));
  expect(getChatSessions().find(item => item.id === source.id)).toEqual(external);
  expect(getChatSessions().find(item => item.id !== source.id)?.messages[1].review?.summary).toBe('依据不足');
});

it('回退不会留下指向被删除重写稿的关联，备份保留完整关联', async () => {
  saveChatSessions([{ ...source, messages: [
    { ...source.messages[0] },
    { ...source.messages[1], supersededBy: 'rewrite' },
    { id: 'u2', role: 'user', content: '后续问题', createdAt: 3 },
    { id: 'rewrite', role: 'assistant', content: '修订回答', createdAt: 4, rewriteOf: 'a1' },
  ] }]);
  render(<AIPanel currentChart={null} />);
  fireEvent.click(screen.getAllByRole('button', { name: '回退到此消息' })[1]);
  const dialog = await screen.findByRole('dialog', { name: '回退到这一轮' });
  fireEvent.click(within(dialog).getByRole('button', { name: '确认回退' }));
  const main = getChatSessions().find(item => item.id === source.id)!;
  const backup = getChatSessions().find(item => item.id !== source.id)!;
  expect(main.messages[1].supersededBy).toBeUndefined();
  expect(backup.messages[1].supersededBy).toBe(backup.messages[3].id);
  expect(backup.messages[3].rewriteOf).toBe(backup.messages[1].id);
});
