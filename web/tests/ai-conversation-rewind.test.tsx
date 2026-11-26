import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { AIPanel } from '../src/AIPanel';
import { getChatSessions, saveChatSessions, SESSIONS_STORAGE_KEY, type ChatSession } from '../src/aiModelService';

const source: ChatSession = { id: 'main', title: '主线', createdAt: 1, updatedAt: 2,
  compact: { summary: '第一轮摘要', throughId: 'a1', coveredCount: 2, model: 'model' },
  messages: [
    { id: 'u1', role: 'user', content: '问题一', createdAt: 1 },
    { id: 'a1', role: 'assistant', content: '回答一', createdAt: 2 },
    { id: 'u2', role: 'user', content: '问题二', createdAt: 3 },
    { id: 'a2', role: 'assistant', content: '回答二', createdAt: 4 },
  ] };
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); saveChatSessions([source]); });
afterEach(() => vi.restoreAllMocks());

it('先展示回退影响；确认后保存完整备份并只移除选中提问及后续消息', async () => {
  render(<AIPanel currentChart={null} />);
  fireEvent.click(screen.getAllByRole('button', { name: '回退到此消息' })[1]);
  const dialog = await screen.findByRole('dialog', { name: '回退到这一轮' });
  expect(within(dialog).getByText(/移除 2 条消息/)).toBeVisible();
  expect(within(dialog).getByText(/不会撤销已执行的操作/)).toBeVisible();
  expect(getChatSessions()).toEqual([source]);
  fireEvent.click(within(dialog).getByRole('button', { name: '确认回退' }));
  const sessions = getChatSessions();
  const main = sessions.find(item => item.id === 'main')!;
  const backup = sessions.find(item => item.id !== 'main')!;
  expect(main.messages.map(item => item.content)).toEqual(['问题一', '回答一']);
  expect(main.compact).toEqual(source.compact);
  expect(backup.title).toBe('主线（回退前备份）');
  expect(backup.messages.map(item => item.content)).toEqual(source.messages.map(item => item.content));
  expect(backup.compact?.throughId).toBe(backup.messages[1].id);
  expect(screen.getByText('回答一')).toBeVisible();
  expect(screen.queryByText('回答二')).toBeNull();
});

it('回退范围包含摘要时取消摘要，取消操作则不修改历史', async () => {
  render(<AIPanel currentChart={null} />);
  fireEvent.click(screen.getAllByRole('button', { name: '回退到此消息' })[0]);
  let dialog = await screen.findByRole('dialog', { name: '回退到这一轮' });
  expect(within(dialog).getByText(/摘要也会取消/)).toBeVisible();
  fireEvent.click(within(dialog).getByRole('button', { name: '取消' }));
  expect(getChatSessions()).toEqual([source]);
  fireEvent.click(screen.getAllByRole('button', { name: '回退到此消息' })[0]);
  dialog = await screen.findByRole('dialog', { name: '回退到这一轮' });
  fireEvent.click(within(dialog).getByRole('button', { name: '确认回退' }));
  expect(getChatSessions().find(item => item.id === source.id)?.compact).toBeUndefined();
  expect(getChatSessions().find(item => item.id === source.id)?.messages).toEqual([]);
});

it('原对话写入失败时保留原消息，并留存已成功写入的备份', async () => {
  render(<AIPanel currentChart={null} />);
  fireEvent.click(screen.getAllByRole('button', { name: '回退到此消息' })[1]);
  const dialog = await screen.findByRole('dialog', { name: '回退到这一轮' });
  const original = Storage.prototype.setItem;
  let writes = 0;
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
    if (key === SESSIONS_STORAGE_KEY && ++writes === 2) throw new Error('quota');
    return original.call(this, key, value);
  });
  fireEvent.click(within(dialog).getByRole('button', { name: '确认回退' }));
  expect(within(dialog).getByRole('alert')).toHaveTextContent('回退未完成');
  expect(getChatSessions().find(item => item.id === 'main')).toEqual(source);
  expect(getChatSessions().find(item => item.id !== 'main')?.messages).toHaveLength(4);
  fireEvent.click(within(dialog).getByRole('button', { name: '取消' }));
  expect(screen.getByText('回答二')).toBeVisible();
});

it('确认期间其他标签更改了消息时不覆盖新内容', async () => {
  render(<AIPanel currentChart={null} />);
  fireEvent.click(screen.getAllByRole('button', { name: '回退到此消息' })[1]);
  const dialog = await screen.findByRole('dialog', { name: '回退到这一轮' });
  const changed = { ...source, messages: [...source.messages, { id: 'new', role: 'user' as const, content: '另一标签新消息', createdAt: 5 }] };
  saveChatSessions([changed]);
  fireEvent(window, new StorageEvent('storage', { key: SESSIONS_STORAGE_KEY }));
  fireEvent.click(within(dialog).getByRole('button', { name: '确认回退' }));
  expect(within(dialog).getByRole('alert')).toHaveTextContent('对话已变化');
  expect(getChatSessions()).toEqual([changed]);
});

it('备份写入期间其他标签更新主线时停止回退并保留该更新', async () => {
  render(<AIPanel currentChart={null} />);
  fireEvent.click(screen.getAllByRole('button', { name: '回退到此消息' })[1]);
  const dialog = await screen.findByRole('dialog', { name: '回退到这一轮' });
  const original = Storage.prototype.setItem;
  let injected = false;
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
    original.call(this, key, value);
    if (key === SESSIONS_STORAGE_KEY && !injected) {
      injected = true;
      const sessions: ChatSession[] = JSON.parse(value);
      const main = sessions.find(item => item.id === source.id)!;
      main.messages.push({ id: 'external', role: 'user', content: '备份期间的新消息', createdAt: 5 });
      original.call(this, key, JSON.stringify(sessions));
    }
  });
  fireEvent.click(within(dialog).getByRole('button', { name: '确认回退' }));
  expect(within(dialog).getByRole('alert')).toHaveTextContent('对话已变化');
  expect(getChatSessions().find(item => item.id === source.id)?.messages.at(-1)?.content).toBe('备份期间的新消息');
  expect(getChatSessions().find(item => item.id !== source.id)?.messages).toHaveLength(4);
});
