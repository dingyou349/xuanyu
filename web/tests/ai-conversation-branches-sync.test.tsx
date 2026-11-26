import { openAiHistory, closeAiHistory } from "./helpers/aiWorkspaceNavigation";
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AIPanel } from '../src/AIPanel';
import { setSession } from '../src/api';
import type { ChatSession } from '../src/aiModelService';
import type { Session } from '../src/types';

const account: Session = { accessToken: 'token', refreshToken: 'refresh', expiresIn: 900,
  user: { id: 'branch-owner', email: 'branch@example.test', displayName: 'owner', role: 'USER', status: 'ACTIVE' } };
const source: ChatSession = { id: 'cloud-source', title: '云对话', createdAt: 1, updatedAt: 2,
  persona: '会话口径', messages: [{ id: 'original', role: 'assistant', content: '原答案', createdAt: 1 }] };

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); setSession(account); });
afterEach(() => { setSession(null); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

it('启用命盘云存档时，关闭的 AI 对话云同步仍只保存本机', async () => {
  vi.stubEnv('VITE_CLOUD_ARCHIVES_ENABLED', 'true');
  vi.stubEnv('VITE_CLOUD_CONVERSATION_SYNC_ENABLED', 'false');
  localStorage.setItem('horosa.ai.sessions.account.v1.branch-owner', JSON.stringify([{ session: source, revision: 0, pending: false }]));
  const fetcher = vi.fn(async (_url: string) => Response.json([]));
  vi.stubGlobal('fetch', fetcher);
  render(<AIPanel session={account} currentChart={null} />);
  const history = await openAiHistory();
  fireEvent.click(await within(history).findByRole('button', { name: '云对话' }));
  fireEvent.click(screen.getByRole('button', { name: '从此消息创建分支' }));
  await waitFor(() => expect(localStorage.getItem('horosa.ai.sessions.account.v1.branch-owner')).toContain('云对话（分支）'));
  expect(fetcher.mock.calls.some(([url]) => url.includes('/ai/conversations'))).toBe(false);
});

it.each([
  ['offline', null],
  ['paused', { mode: 'legacy', paused: true }],
  ['commerce', { mode: 'commerce', paused: false }],
])('平台 AI 不可用时仍能本机分支，普通发送保持禁用（%s）', async (_state, mode) => {
  const remote = new Map([[source.id, { revision: 1, session: source }]]);
  const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('/ai/mode')) return mode
      ? Response.json(mode) : Response.json({ message: 'offline' }, { status: 503 });
    if (url.includes('/ai/status')) return Response.json({ configured: true, model: 'test', models: ['test'] });
    if (url.endsWith('/ai/conversations')) return Response.json([...remote.values()]);
    if (url.includes('/ai/conversations/')) {
      const body = JSON.parse(String(init?.body));
      const record = { revision: body.expectedRevision + 1, session: body.session as ChatSession };
      remote.set(record.session.id, record);
      return Response.json(record);
    }
    return Response.json([]);
  });
  vi.stubGlobal('fetch', fetcher);
  render(<AIPanel session={account} currentChart={null} />);
  const history = await openAiHistory();
  fireEvent.click(await within(history).findByRole('button', { name: '云对话' }));
  const input = screen.getByRole('textbox', { name: '输入研判问题' });
  fireEvent.change(input, { target: { value: '普通模型问题' } });
  expect(screen.getByRole('button', { name: '发送消息' })).toBeDisabled();
  fireEvent.change(input, { target: { value: '/fork' } });
  expect(screen.getByRole('button', { name: '发送消息' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: '发送消息' }));
  await waitFor(() => expect(remote.size).toBe(2));
  expect(remote.get(source.id)!.session).toEqual(source);
  const branch = [...remote.values()].find(record => record.session.id !== source.id)!.session;
  expect(branch).toMatchObject({ title: '云对话（分支）', parentConversationId: source.id });
  expect(branch.messages[0].content).toBe('原答案');
  expect(fetcher.mock.calls.some(([url, init]) => /\/ai\/chat/.test(url)
    || (/\/ai\/analyses/.test(url) && init?.method === 'POST'))).toBe(false);
  fireEvent.change(input, { target: { value: '分支后的模型问题' } });
  expect(screen.getByRole('button', { name: '发送消息' })).toBeDisabled();
  fireEvent.change(input, { target: { value: '/resume' } });
  expect(screen.getByRole('button', { name: '发送消息' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: '发送消息' }));
  expect(await screen.findByRole('dialog', { name: '继续对话' })).toHaveTextContent('云对话');
});

it('分支同步到账号后，可在另一客户端恢复且原对话独立保留', async () => {
  const remote = new Map<string, { revision: number; session: ChatSession }>([[source.id, { revision: 1, session: source }]]);
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('/ai/conversations')) return Response.json([...remote.values()]);
    if (url.includes('/ai/conversations/')) {
      const body = JSON.parse(String(init?.body));
      const record = { revision: body.expectedRevision + 1, session: body.session as ChatSession };
      remote.set(record.session.id, record); return Response.json(record);
    }
    return Response.json([]);
  }));
  const panel = render(<AIPanel session={account} currentChart={null} />);
  await openAiHistory();
  fireEvent.click(await screen.findByRole('button', { name: '云对话' }));
  fireEvent.click(screen.getByRole('button', { name: '从此消息创建分支' }));
  await waitFor(() => expect(remote.size).toBe(2));
  const savedBranch = [...remote.values()].find(item => item.session.id !== source.id)!.session;
  expect(savedBranch).toMatchObject({ parentConversationId: source.id, persona: source.persona, title: '云对话（分支）' });
  expect(remote.get(source.id)!.session).toEqual(source);
  expect(savedBranch.messages[0]).toMatchObject({ content: '原答案' });
  expect(savedBranch.messages[0].id).not.toBe(source.messages[0].id);
  panel.unmount();
  localStorage.removeItem('horosa.ai.sessions.account.v1.branch-owner');
  render(<AIPanel session={account} currentChart={null} />);
  await openAiHistory();
  fireEvent.click(await screen.findByRole('button', { name: '云对话（分支）' }));
  expect(screen.getByText('原答案')).toBeVisible();
});

it('账号分支的本机恢复记录无法写入时，保留原会话和输入', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => url.endsWith('/ai/conversations')
    ? Response.json([{ revision: 1, session: source }]) : Response.json([])));
  render(<AIPanel session={account} currentChart={null} />);
  await openAiHistory();
  fireEvent.click(await screen.findByRole('button', { name: '云对话' }));
  const originalSet = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
    if (key.startsWith('horosa.ai.sessions.account.v1.branch-owner.pending.')) throw new Error('quota');
    return originalSet.call(this, key, value);
  });
  fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '/fork' } });
  fireEvent.click(screen.getByRole('button', { name: '发送消息' }));
  expect(await screen.findByText(/分支保存失败/)).toBeVisible();
  expect(screen.getByRole('textbox', { name: '输入研判问题' })).toHaveValue('/fork');
  expect(screen.getByText('原答案')).toBeVisible();
  await openAiHistory();
  expect(screen.queryByRole('button', { name: '云对话（分支）' })).toBeNull();
});

it('账号开启自动继续后，等待服务器列表到达再恢复对应对话', async () => {
  localStorage.setItem('horosa.ai.resume.v1.account.branch-owner', JSON.stringify({ enabled: true, lastId: source.id }));
  vi.stubGlobal('fetch', vi.fn(async (url: string) => url.endsWith('/ai/conversations')
    ? Response.json([{ revision: 1, session: source }]) : Response.json([])));
  render(<AIPanel session={account} currentChart={null} />);
  expect(await screen.findByText('原答案')).toBeVisible();
  await openAiHistory();
  expect(screen.getByRole('button', { name: '云对话' })).toHaveAttribute('aria-current', 'true');
});

it('异步恢复列表到达前用户已开始输入，不覆盖草稿或切换会话', async () => {
  localStorage.setItem('horosa.ai.resume.v1.account.branch-owner', JSON.stringify({ enabled: true, lastId: source.id }));
  let resolveList!: (response: Response) => void;
  vi.stubGlobal('fetch', vi.fn(async (url: string) => url.endsWith('/ai/conversations')
    ? new Promise<Response>(resolve => { resolveList = resolve; }) : Response.json([])));
  render(<AIPanel session={account} currentChart={null} />);
  await waitFor(() => expect(resolveList).toBeTypeOf('function'));
  fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '尚未发送的新草稿' } });
  await act(async () => resolveList(Response.json([{ revision: 1, session: source }])));
  await openAiHistory();
  expect(await screen.findByRole('button', { name: '云对话' })).toBeVisible();
  await closeAiHistory();
  expect(screen.getByRole('textbox', { name: '输入研判问题' })).toHaveValue('尚未发送的新草稿');
  expect(screen.queryByText('原答案')).toBeNull();
});

it('账号回退会把完整备份和保留的主线分别同步', async () => {
  const conversation: ChatSession = { ...source, messages: [
    { id: 'u1', role: 'user', content: '第一问', createdAt: 1 },
    { id: 'a1', role: 'assistant', content: '第一答', createdAt: 2 },
    { id: 'u2', role: 'user', content: '第二问', createdAt: 3 },
    { id: 'a2', role: 'assistant', content: '第二答', createdAt: 4 },
  ] };
  const remote = new Map<string, { revision: number; session: ChatSession }>([[source.id, { revision: 1, session: conversation }]]);
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('/ai/conversations')) return Response.json([...remote.values()]);
    if (url.includes('/ai/conversations/')) {
      const body = JSON.parse(String(init?.body));
      const saved = { revision: body.expectedRevision + 1, session: body.session as ChatSession };
      remote.set(saved.session.id, saved); return Response.json(saved);
    }
    return Response.json([]);
  }));
  render(<AIPanel session={account} currentChart={null} />);
  await openAiHistory();
  fireEvent.click(await screen.findByRole('button', { name: '云对话' }));
  fireEvent.click(screen.getAllByRole('button', { name: '回退到此消息' })[1]);
  const dialog = await screen.findByRole('dialog', { name: '回退到这一轮' });
  fireEvent.click(within(dialog).getByRole('button', { name: '确认回退' }));
  await waitFor(() => {
    expect(remote.size).toBe(2);
    expect(remote.get(source.id)!.session.messages.map(item => item.content)).toEqual(['第一问', '第一答']);
  });
  const backup = [...remote.values()].find(item => item.session.id !== source.id)!.session;
  expect(backup.title).toBe('云对话（回退前备份）');
  expect(backup.messages.map(item => item.content)).toEqual(['第一问', '第一答', '第二问', '第二答']);
});
