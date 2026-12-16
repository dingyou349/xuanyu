import { openAiHistory, openAiSettingsTab, closeAiSettings } from "./helpers/aiWorkspaceNavigation";
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AIPanel } from '../src/AIPanel';
import { setSession } from '../src/api';
import { streamChatCompletion } from '../src/aiModelService';
import { act } from '@testing-library/react';
vi.mock('../src/aiModelService', async original => ({ ...await original<typeof import('../src/aiModelService')>(), streamChatCompletion: vi.fn(async () => '回答') }));
import type { Session } from '../src/types';

const account: Session = { accessToken: 'token', refreshToken: 'refresh', expiresIn: 900,
  user: { id: 'style-owner', email: 'owner@example.test', displayName: 'owner', role: 'USER', status: 'ACTIVE' } };
const initial = { id: 'cloud-style', title: '云会话', createdAt: 1, updatedAt: 2,
  messages: [{ id: 'u', role: 'user', content: '原问题', createdAt: 1 }] };
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); setSession(account); localStorage.setItem('xuanyu.ai.mode', 'server'); });
afterEach(() => { setSession(null); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it('会话口径随账号对话保存，并可由另一个客户端从服务端恢复', async () => {
  let remote: { revision: number; session: typeof initial & { persona?: string } } = { revision: 1, session: initial };
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('/ai/mode')) return Response.json({ mode: 'legacy', paused: false });
    if (url.includes('/ai/status')) return Response.json({ configured: true, model: 'test', models: ['test'] });
    if (url.endsWith('/ai/conversations')) return Response.json([remote]);
    if (url.includes('/ai/conversations/')) { const body = JSON.parse(String(init?.body)); remote = { revision: body.expectedRevision + 1, session: body.session }; return Response.json(remote); }
    return Response.json([]);
  }));
  const panel = render(<AIPanel session={account} currentChart={null} />);
  await openAiHistory();
  fireEvent.click(await screen.findByRole('button', { name: '云会话' }));
  await openAiSettingsTab(/进阶/);
  fireEvent.click(screen.getByRole('radio', { name: '会话' }));
  fireEvent.change(screen.getByRole('textbox', { name: '会话口径' }), { target: { value: '只对这个会话生效' } });
  fireEvent.click(screen.getByRole('button', { name: '保存会话口径' }));
  await waitFor(() => expect(remote.session.persona).toBe('只对这个会话生效'));
  panel.unmount();
  localStorage.removeItem('xuanyu.ai.sessions.account.v1.style-owner');
  render(<AIPanel session={account} currentChart={null} />);
  await openAiHistory();
  fireEvent.click(await screen.findByRole('button', { name: '云会话' }));
  await openAiSettingsTab(/进阶/);
  fireEvent.click(screen.getByRole('radio', { name: '会话' }));
  expect(screen.getByRole('textbox', { name: '会话口径' })).toHaveValue('只对这个会话生效');
});

it('账号本地缓存写入失败时，不会发送尚未保存的会话口径', async () => {
  const remote = { revision: 1, session: { ...initial, persona: '原会话口径' } };
  let sentSystemPrompt = '';
  localStorage.setItem('xuanyu.ai.personalStyle.v2', JSON.stringify({ text: '', enabled: true }));
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('/ai/mode')) return Response.json({ mode: 'legacy', paused: false });
    if (url.includes('/ai/status')) return Response.json({ configured: true, model: 'test', models: ['test'] });
    if (url.endsWith('/ai/conversations')) return Response.json([remote]);
    if (url.endsWith('/ai/agent/turn')) {
      sentSystemPrompt = String(init?.body || '');
      return new Response('event: done\ndata: {}\n\n', { status: 200, headers: { 'content-type': 'text/event-stream' } });
    }
    return Response.json([]);
  }));
  vi.mocked(streamChatCompletion).mockClear();
  render(<AIPanel session={account} currentChart={null} />);
  await openAiHistory();
  fireEvent.click(await screen.findByRole('button', { name: '云会话' }));
  await openAiSettingsTab(/进阶/);
  fireEvent.click(screen.getByRole('radio', { name: '会话' }));
  fireEvent.change(screen.getByRole('textbox', { name: '会话口径' }), { target: { value: '尚未保存的新口径' } });
  const realSet = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
    if (key.startsWith('xuanyu.ai.sessions.account.v1.style-owner.pending.')) throw new Error('quota');
    return realSet.call(this, key, value);
  });
  fireEvent.click(screen.getByRole('button', { name: '保存会话口径' }));
  expect(await screen.findByText(/会话口径保存失败/)).toBeVisible();
  expect(screen.getByRole('textbox', { name: '会话口径' })).toHaveValue('尚未保存的新口径');
  vi.restoreAllMocks();
  await closeAiSettings();
  fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '之后的问题' } });
  await waitFor(() => expect(screen.getByRole('button', { name: '发送消息' })).not.toBeDisabled());
  fireEvent.click(screen.getByRole('button', { name: '发送消息' }));
  await waitFor(() => expect(sentSystemPrompt).toContain('原会话口径'));
  expect(sentSystemPrompt).not.toContain('尚未保存的新口径');
});

it('索引失败但恢复记录写入成功时，明确提示并在重新打开后保留会话口径', async () => {
  const remote = { revision: 1, session: { ...initial, persona: '原会话口径' } };
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url.endsWith('/ai/mode')) return Response.json({ mode: 'legacy', paused: false });
    if (url.includes('/ai/status')) return Response.json({ configured: true, model: 'test', models: ['test'] });
    if (url.endsWith('/ai/conversations')) return Response.json([remote]);
    return Response.json([]);
  }));
  const panel = render(<AIPanel session={account} currentChart={null} />);
  await openAiHistory();
  fireEvent.click(await screen.findByRole('button', { name: '云会话' }));
  await openAiSettingsTab(/进阶/);
  fireEvent.click(screen.getByRole('radio', { name: '会话' }));
  fireEvent.change(screen.getByRole('textbox', { name: '会话口径' }), { target: { value: '保存在恢复记录中的口径' } });
  const realSet = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
    if (key === 'xuanyu.ai.sessions.account.v1.style-owner') throw new Error('quota');
    return realSet.call(this, key, value);
  });
  fireEvent.click(screen.getByRole('button', { name: '保存会话口径' }));
  expect(await screen.findByText(/口径已留在恢复记录中/)).toBeVisible();
  panel.unmount(); vi.restoreAllMocks();
  render(<AIPanel session={account} currentChart={null} />);
  await openAiHistory();
  fireEvent.click(await screen.findByRole('button', { name: '云会话' }));
  await openAiSettingsTab(/进阶/);
  fireEvent.click(screen.getByRole('radio', { name: '会话' }));
  expect(screen.getByRole('textbox', { name: '会话口径' })).toHaveValue('保存在恢复记录中的口径');
});
