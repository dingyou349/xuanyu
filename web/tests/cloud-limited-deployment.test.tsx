import { render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AIPanel } from '../src/AIPanel';
import { getSessionGeneration, setSession } from '../src/api';
import { ArchivePanel } from '../src/archive/ArchivePanel';
import { SavePanel } from '../src/archive/SavePanel';
import { ProfileIdentity } from '../src/pages/profile/ProfileIdentity';
import { listScheduledSources } from '../src/ai/scheduledSource';
import type { Session } from '../src/types';
import { openAiTaskCenter } from './helpers/aiWorkspaceNavigation';

const { listLocal } = vi.hoisted(() => ({ listLocal: vi.fn(async () => []) }));
vi.mock('../src/archive/repository', () => ({
  archiveRepository: { listLocal, getLocal: vi.fn(), saveLocal: vi.fn() },
  getArchiveStorageMode: () => 'sqlite', getArchiveStorageWarning: () => null,
  getArchivePendingToken: () => null, captureArchiveBackup: vi.fn(), switchArchiveToSqlite: vi.fn(),
}));

const session: Session = { accessToken: 'synthetic', refreshToken: 'synthetic-refresh', expiresIn: 900,
  user: { id: 'test-owner', email: 'test@example.invalid', displayName: '测试', role: 'USER', status: 'ACTIVE' } };
const chart: any = { kind: 'astrology', name: '测试', params: { date: '2000-01-01' }, result: { objects: {} } };

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); listLocal.mockClear();
  vi.stubEnv('VITE_CLOUD_ARCHIVES_ENABLED', 'false');
  vi.stubEnv('VITE_CLOUD_LEGACY_JOBS_ENABLED', 'false');
  setSession(session);
});
afterEach(() => { setSession(null); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it('登录后仅请求可用的账号和对话功能，不轮询未启用的档案与旧分析任务', async () => {
  const requests: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    requests.push(String(url));
    if (String(url).endsWith('/ai/status')) return Response.json({ configured: true, model: 'test' });
    return Response.json([]);
  }));
  render(<AIPanel session={session} currentChart={null} />);
  await waitFor(() => expect(listLocal).toHaveBeenCalled());
  const tasks = await openAiTaskCenter();
  expect(within(tasks).getByText('服务端分析任务尚未启用。')).toBeVisible();
  expect(requests.some(url => /\/charts\/summaries|\/ai\/analyses/.test(url))).toBe(false);
  expect(screen.queryByText(/云端档案读取失败/)).toBeNull();
});

it('档案页面和保存窗口只提供当前可用的本机保存', async () => {
  const fetch = vi.fn(async () => Response.json([])); vi.stubGlobal('fetch', fetch);
  const view = render(<ArchivePanel session={session} generation={getSessionGeneration()} onLogin={vi.fn()} onOpen={vi.fn()} onSave={vi.fn()} />);
  await waitFor(() => expect(listLocal).toHaveBeenCalled());
  expect(screen.queryByRole('tab', { name: '云端' })).toBeNull();
  expect(screen.getByLabelText('当前档案位置')).toHaveTextContent('本机 SQLite');
  expect(fetch).not.toHaveBeenCalled();
  view.unmount();
  render(<SavePanel chart={chart} generation={getSessionGeneration()} operations={[]} provenance={{ origin: 'new' } as any} onLogin={vi.fn()} onClose={vi.fn()} />);
  expect(screen.getByRole('button', { name: '保存到本地' })).toBeVisible();
  expect(screen.getByText(/云端档案尚未启用/)).toBeVisible();
  expect(screen.queryByRole('button', { name: '保存到云端' })).toBeNull();
  expect(screen.queryByRole('button', { name: '同时保存' })).toBeNull();
});

it('登录入口准确描述云模型；定时任务选择本机来源时不请求云档案', async () => {
  const fetch = vi.fn(async () => Response.json([])); vi.stubGlobal('fetch', fetch);
  render(<ProfileIdentity session={null} activeProfile={{ name: '当前' } as any} busy={false} onLogin={vi.fn()} onLogout={vi.fn()} />);
  expect(screen.getByRole('button', { name: /登录使用云模型/ })).toBeVisible();
  await listScheduledSources(true);
  expect(fetch).not.toHaveBeenCalled();
});
