import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { AIPanel } from '../src/AIPanel';
import { openAiTaskCenter } from './helpers/aiWorkspaceNavigation';
import { setSession } from '../src/api';
import { scheduledTaskStore } from '../src/ai/scheduledTaskStore';
import type { Session } from '../src/types';

vi.mock('../src/ai/scheduledTaskStore', async original => {
  const actual = await original<typeof import('../src/ai/scheduledTaskStore')>();
  const { IDBFactory } = await import('fake-indexeddb');
  return { ...actual, scheduledTaskStore: new actual.ScheduledTaskStore(new IDBFactory(), 'scheduled-conversation-integration') };
});
vi.mock('../src/archive/repository', () => ({ archiveRepository: { listLocal: vi.fn(async () => []), getLocal: vi.fn() } }));
const account = (id: string): Session => ({ accessToken: id, refreshToken: `refresh-${id}`, expiresIn: 900,
  user: { id, email: `${id}@example.test`, displayName: id, role: 'USER', status: 'ACTIVE' } });
afterEach(() => { setSession(null); vi.unstubAllGlobals(); });

it('将任务结果加入当前账号对话同步，切换账号后不会显示旧任务', async () => {
  localStorage.clear(); sessionStorage.clear(); setSession(account('A'));
  const now = Date.now();
  await scheduledTaskStore.create({ id: 'integration-job', owner: 'account:A', title: '定时样例', prompt: '样例问题',
    schedule: { type: 'once', at: now + 1000 }, missedPolicy: 'catch-up', notify: false, mode: 'server', modelIdentity: 'hash' }, now);
  await scheduledTaskStore.setEnabled('account:A', true, now);
  await scheduledTaskStore.claimDue('account:A', now + 1000, 'run');
  await scheduledTaskStore.finish('account:A', 'integration-job', 'run', { ok: true, text: '样例回答' }, now + 1001);
  await scheduledTaskStore.setEnabled('account:A', false, now + 1002);
  const saved: any[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (url.endsWith('/ai/status')) return Response.json({ configured: false });
    if (url.endsWith('/ai/conversations')) return Response.json([]);
    if (url.includes('/ai/conversations/') && init?.method === 'POST') {
      const body = JSON.parse(String(init.body)); saved.push(body.session);
      return Response.json({ revision: body.expectedRevision + 1, session: body.session });
    }
    return Response.json([]);
  });
  const view = render(<AIPanel session={account('A')} currentChart={null} />);
  const panel = await openAiTaskCenter();
  fireEvent.click(await within(panel).findByRole('button', { name: '保存 定时样例 为对话' }));
  await waitFor(() => expect(saved).toHaveLength(1));
  expect(saved[0].messages.map((message: any) => message.content)).toEqual(['样例问题', '样例回答']);
  setSession(account('B'));
  view.rerender(<AIPanel session={account('B')} currentChart={null} />);
  expect(await openAiTaskCenter()).not.toHaveTextContent('定时样例');
  expect(saved).toHaveLength(1);
});
