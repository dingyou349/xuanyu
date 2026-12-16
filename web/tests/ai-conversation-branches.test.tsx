import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { AIPanel } from '../src/AIPanel';
import { getChatSessions, saveChatSessions, SESSIONS_STORAGE_KEY, type ChatSession } from '../src/aiModelService';
import { openAiHistory } from './helpers/aiWorkspaceNavigation';

const source: ChatSession = {
  id: 'source', title: '原对话', createdAt: 1, updatedAt: 100, persona: '请用清晰的语言',
  compact: { summary: '第一轮摘要', throughId: 'a1', coveredCount: 2, model: 'test-model' },
  messages: [
    { id: 'u1', role: 'user', content: '第一个问题', createdAt: 1 },
    { id: 'a1', role: 'assistant', content: '第一个回答', createdAt: 2 },
    { id: 'u2', role: 'user', content: '第二个问题', createdAt: 3 },
    { id: 'a2', role: 'assistant', content: '第二个回答', createdAt: 4 },
  ],
};

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
afterEach(() => vi.restoreAllMocks());

function sendCommand(value: string) {
  fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value } });
  fireEvent.click(screen.getByRole('button', { name: '发送消息' }));
}

it('从最新消息分叉时保留原对话，并为分支消息和摘要建立独立标识', async () => {
  saveChatSessions([source]);
  render(<AIPanel currentChart={null} />);
  sendCommand('/fork');

  const sessions = getChatSessions();
  const branch = sessions.find(item => item.id !== source.id)!;
  expect(sessions.find(item => item.id === source.id)).toEqual(source);
  expect(branch).toMatchObject({ title: '原对话（分支）', persona: '请用清晰的语言', parentConversationId: 'source' });
  expect(branch.messages.map(item => item.content)).toEqual(source.messages.map(item => item.content));
  expect(branch.messages.every(item => !source.messages.some(original => original.id === item.id))).toBe(true);
  expect(branch.compact?.throughId).toBe(branch.messages[1].id);
  const history = await openAiHistory();
  expect(await within(history).findByRole('button', { name: '原对话（分支）' })).toHaveAttribute('aria-current', 'true');

  fireEvent.click(within(history).getByRole('button', { name: '原对话' }));
  expect(screen.getByText('第二个回答')).toBeVisible();
});

it('从压缩范围内的消息分叉时只复制该消息之前的内容，并移除不再适用的摘要', async () => {
  saveChatSessions([source]);
  render(<AIPanel currentChart={null} />);
  fireEvent.click(screen.getAllByRole('button', { name: '从此提问创建分支' })[0]);
  const branch = getChatSessions().find(item => item.id !== source.id)!;
  expect(branch.messages.map(item => item.content)).toEqual(['第一个问题']);
  expect(branch.compact).toBeUndefined();
  expect(getChatSessions().find(item => item.id === source.id)).toEqual(source);
  expect(screen.queryByText('第二个回答')).toBeNull();
});

it('无法保存分支时不切换会话，也不丢失原对话或命令输入', async () => {
  saveChatSessions([source]);
  render(<AIPanel currentChart={null} />);
  const original = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
    if (key === SESSIONS_STORAGE_KEY) throw new Error('quota');
    return original.call(this, key, value);
  });
  sendCommand('/fork');
  expect(await screen.findByText(/分支保存失败/)).toBeVisible();
  expect(getChatSessions()).toEqual([source]);
  expect(screen.getByText('第二个回答')).toBeVisible();
  expect(screen.getByRole('textbox', { name: '输入研判问题' })).toHaveValue('/fork');
});

it('继续对话列出最近五个未归档会话并能切换到所选记录', async () => {
  const others = Array.from({ length: 6 }, (_, index): ChatSession => ({
    id: `old-${index}`, title: `旧对话 ${index}`, createdAt: index, updatedAt: index,
    messages: [{ id: `msg-${index}`, role: 'assistant', content: `旧内容 ${index}`, createdAt: index }],
  }));
  saveChatSessions([source, ...others, { ...others[0], id: 'archived', title: '归档对话', updatedAt: 200, archived: true }]);
  render(<AIPanel currentChart={null} />);
  sendCommand('/resume');
  const panel = await screen.findByRole('dialog', { name: '继续对话' });
  expect(within(panel).queryByText('归档对话')).toBeNull();
  expect(within(panel).queryByText('旧对话 1')).toBeNull();
  expect(within(panel).getByRole('button', { name: /旧对话 4/ })).toBeVisible();
  fireEvent.click(within(panel).getByRole('button', { name: /旧对话 4/ }));
  expect(screen.getByText('旧内容 4')).toBeVisible();
});

it('启用本机自动继续后，重开恢复上次选择的对话', async () => {
  const older: ChatSession = { id: 'older', title: '较早对话', createdAt: 1, updatedAt: 2,
    messages: [{ id: 'old-message', role: 'assistant', content: '较早内容', createdAt: 1 }] };
  saveChatSessions([source, older]);
  const panel = render(<AIPanel currentChart={null} />);
  sendCommand('/resume');
  const dialog = await screen.findByRole('dialog', { name: '继续对话' });
  fireEvent.click(within(dialog).getByRole('checkbox', { name: '启动时继续上次选择' }));
  fireEvent.click(within(dialog).getByRole('button', { name: /较早对话/ }));
  expect(screen.getByText('较早内容')).toBeVisible();
  panel.unmount();
  render(<AIPanel currentChart={null} />);
  expect(screen.getByText('较早内容')).toBeVisible();
  expect(screen.queryByText('第二个回答')).toBeNull();
});

it('保存自动继续设置失败时显示错误，不假装已开启', async () => {
  saveChatSessions([source]);
  render(<AIPanel currentChart={null} />);
  sendCommand('/resume');
  const dialog = await screen.findByRole('dialog', { name: '继续对话' });
  const original = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
    if (key.startsWith('xuanyu.ai.resume.v1.')) throw new Error('quota');
    return original.call(this, key, value);
  });
  const toggle = within(dialog).getByRole('checkbox', { name: '启动时继续上次选择' });
  fireEvent.click(toggle);
  expect(within(dialog).getByRole('alert')).toHaveTextContent('保存失败');
  expect(toggle).not.toBeChecked();
});

it('上次选择已归档时，不自动打开其他对话冒充它', async () => {
  saveChatSessions([{ ...source, archived: true }, { ...source, id: 'another', title: '另一个', archived: false }]);
  localStorage.setItem('xuanyu.ai.resume.v1.anonymous', JSON.stringify({ enabled: true, lastId: source.id }));
  render(<AIPanel currentChart={null} />);
  expect(screen.queryByText('第二个回答')).toBeNull();
  const history = await openAiHistory();
  expect(within(history).getByRole('button', { name: '另一个' })).not.toHaveAttribute('aria-current');
});
