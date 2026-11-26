import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AIPanel } from '../src/AIPanel';
import { openAiTaskCenter } from './helpers/aiWorkspaceNavigation';
import { getDefaultCustomConfig, saveChatSessions, streamChatCompletion } from '../src/aiModelService';
import { setSession } from '../src/api';
import type { Session } from '../src/types';
import type { OrchestrationData } from '../src/ai/orchestration';
import { pairComputationSignature } from '../src/ai/pairContext';

vi.mock('../src/archive/repository', () => ({ archiveRepository: { listLocal: vi.fn(async () => []), getLocal: vi.fn() } }));
vi.mock('../src/aiModelService', async original => ({ ...await original<typeof import('../src/aiModelService')>(), streamChatCompletion: vi.fn() }));
// These tests exercise task-center behavior, while the calculators have their own integration tests.
vi.mock('../src/ai/pairComputation', async original => ({
  ...await original<typeof import('../src/ai/pairComputation')>(),
  prepareSingleTechniqueResults: async (source: any, keys: string[]) => ({
    signature: pairComputationSignature(source, null, keys),
    self: Object.fromEntries(keys.map(key => [key, key === 'natal'
      ? { status: 'ready', content: '合成本命结果：白羊座' }
      : { status: 'missing', content: '未提供：合成测试' }])),
    partner: {}, relationships: [],
  }),
}));

const chart: any = { id: 'fixture', name: '示例命盘', kind: 'astrology', params: { date: '2000-01-01', time: '12:00' },
  result: { objects: { Sun: { sign: 'Aries', signLon: 1 } } } };
const orchestration: OrchestrationData = { question: '旧的分工问题', status: 'done', plan: null, subtasks: [], synthesis: null, content: '旧综合' };
const account = (id: string): Session => ({ accessToken: id, refreshToken: `refresh-${id}`, expiresIn: 900,
  user: { id, email: `${id}@example.test`, displayName: id, role: 'USER', status: 'ACTIVE' } });
const serverJob = (question: string) => ({ id: 'job-1', question, status: 'SUCCEEDED', sourceChartIds: [], sourceSummaries: [],
  template: 'general', providerLabel: 'test', model: 'test-model', promptVersion: 'v1', output: '分析结果', createdAt: '2026-01-01T00:00:00Z' });
function send(text: string) {
  fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: '发送消息' }));
}
async function sendWhenReady(text: string) {
  fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: text } });
  await waitFor(() => expect(screen.getByRole('button', { name: '发送消息' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: '发送消息' }));
}
beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); vi.clearAllMocks();
  localStorage.setItem('horosa.ai.mode', 'custom');
  localStorage.setItem('horosa.ai.custom_config', JSON.stringify({ ...getDefaultCustomConfig(), endpoint: 'https://example.test/v1', model: 'test-model' }));
});
afterEach(() => { setSession(null); vi.unstubAllGlobals(); });

it('任务中心能通过命令打开并回到已保存的分工，匿名时不把服务端任务显示为空', async () => {
  saveChatSessions([{ id: 'old', title: '旧对话', createdAt: 1, updatedAt: 1,
    messages: [{ id: 'm1', role: 'assistant', createdAt: 1, content: '旧综合', orchestration }] }]);
  render(<AIPanel currentChart={chart} />);
  send('/任务');
  const panel = await screen.findByRole('dialog', { name: '任务中心' });
  expect(panel).toHaveTextContent('旧的分工问题');
  expect(panel).toHaveTextContent('已完成');
  expect(panel).toHaveTextContent('登录后查看服务端分析任务');
  expect(streamChatCompletion).not.toHaveBeenCalled();
  fireEvent.click(within(panel).getByRole('button', { name: '打开分工 旧的分工问题' }));
  expect(await screen.findByText('旧综合')).toBeVisible();
  expect(screen.queryByRole('dialog', { name: '任务中心' })).not.toBeInTheDocument();
});

it('打开任务中心不会停止运行中的分工；用户可停止并保留已有结果', async () => {
  let finish!: (text: string) => void;
  vi.mocked(streamChatCompletion).mockImplementation(options => {
    if (options.task === 'planner') return Promise.resolve(JSON.stringify({ subtasks: [{ technique: 'natal', question: '本命问题' }] }));
    return new Promise(resolve => { options.onChunk('已收到部分结果'); finish = resolve; });
  });
  render(<AIPanel currentChart={chart} />);
  await sendWhenReady('/编排 测试分工');
  expect(await screen.findByLabelText('多技法发送预览')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: '发送消息' }));
  await screen.findByText('已收到部分结果');
  send('/任务');
  const panel = await screen.findByRole('dialog', { name: '任务中心' });
  expect(panel).toHaveTextContent('测试分工');
  expect(panel).toHaveTextContent('运行中');
  expect(vi.mocked(streamChatCompletion).mock.calls[1][0].signal?.aborted).toBe(false);
  fireEvent.click(within(panel).getByRole('button', { name: '停止分工 测试分工' }));
  expect(panel).toHaveTextContent('已停止');
  await act(async () => finish('迟到结果'));
  expect(screen.queryByText('迟到结果')).not.toBeInTheDocument();
  await waitFor(() => expect(JSON.parse(localStorage.getItem('horosa.ai.sessions.v2')!)[0].messages
    .find((item: any) => item.orchestration).orchestration.subtasks[0].text).toBe('已收到部分结果'));
});

it('只把当前执行的分工标为运行中，旧的未完成记录显示为中断', async () => {
  saveChatSessions([{ id: 'old', title: '旧对话', createdAt: 1, updatedAt: 1,
    messages: [{ id: 'stale', role: 'assistant', createdAt: 1, content: '',
      orchestration: { ...orchestration, question: '旧未完成分工', status: 'running' } }] }]);
  let finish!: (text: string) => void;
  vi.mocked(streamChatCompletion).mockImplementation(options => {
    if (options.task === 'planner') return Promise.resolve(JSON.stringify({ subtasks: [{ technique: 'natal', question: '本命问题' }] }));
    return new Promise(resolve => { options.onChunk('当前结果'); finish = resolve; });
  });
  render(<AIPanel currentChart={chart} />);
  fireEvent.click(screen.getByRole('button', { name: '打开对话历史' }));
  fireEvent.click(screen.getByRole('button', { name: '旧对话' }));
  await sendWhenReady('/编排 新分工');
  expect(await screen.findByLabelText('多技法发送预览')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: '发送消息' }));
  await screen.findByText('当前结果');
  const panel = await openAiTaskCenter();
  expect(within(panel).getByRole('region', { name: '进行中的任务' })).toHaveTextContent('新分工');
  expect(within(panel).getByRole('region', { name: '分工历史' })).toHaveTextContent('旧未完成分工');
  expect(within(panel).getByRole('region', { name: '分工历史' })).toHaveTextContent('已中断');
  expect(within(panel).getAllByRole('button', { name: /停止分工/ })).toHaveLength(1);
  fireEvent.click(within(panel).getByRole('button', { name: '停止分工 新分工' }));
  await act(async () => finish('迟到结果'));
});

it('登录后读取服务端分析任务并能打开真实详情', async () => {
  setSession(account('A'));
  vi.stubGlobal('fetch', async (url: string) => {
    if (url.endsWith('/ai/analyses/job-1')) return Response.json(serverJob('服务端分析'));
    if (url.endsWith('/ai/analyses')) return Response.json([serverJob('服务端分析')]);
    if (url.endsWith('/ai/status')) return Response.json({ configured: false });
    return Response.json([]);
  });
  render(<AIPanel session={account('A')} currentChart={null} />);
  const panel = await openAiTaskCenter();
  fireEvent.click(await within(panel).findByRole('button', { name: '查看分析 服务端分析' }));
  const detail = await screen.findByRole('dialog', { name: '技法与排盘设置' });
  expect(within(detail).getByText('任务详情：服务端分析')).toBeVisible();
  expect(within(detail).getByText('分析结果')).toBeVisible();
});

it('切换账号后忽略旧账号迟到的任务列表', async () => {
  let finishOld!: (response: Response) => void;
  let aLists = 0;
  setSession(account('A'));
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
    if (url.endsWith('/ai/analyses')) {
      const auth = (init.headers as Record<string, string>).Authorization;
      if (auth === 'Bearer A' && ++aLists > 1) return new Promise<Response>(resolve => { finishOld = resolve; });
      return Promise.resolve(Response.json(auth === 'Bearer B' ? [serverJob('账号 B 任务')] : []));
    }
    if (url.endsWith('/ai/status')) return Promise.resolve(Response.json({ configured: false }));
    return Promise.resolve(Response.json([]));
  });
  const view = render(<AIPanel session={account('A')} currentChart={null} />);
  await waitFor(() => expect(aLists).toBe(1));
  await openAiTaskCenter();
  await waitFor(() => expect(finishOld).toBeDefined());
  setSession(account('B'));
  view.rerender(<AIPanel session={account('B')} currentChart={null} />);
  const panel = await openAiTaskCenter();
  expect(await within(panel).findByText('账号 B 任务')).toBeVisible();
  await act(async () => finishOld(Response.json([serverJob('账号 A 旧任务')])));
  expect(panel).not.toHaveTextContent('账号 A 旧任务');
});

it('旧的初始请求迟到时不会覆盖任务中心刚取得的列表', async () => {
  let finishInitial!: (response: Response) => void;
  let lists = 0;
  setSession(account('A'));
  vi.stubGlobal('fetch', (url: string) => {
    if (url.endsWith('/ai/analyses')) {
      lists++;
      return lists === 1 ? new Promise<Response>(resolve => { finishInitial = resolve; })
        : Promise.resolve(Response.json([serverJob('最新任务')]));
    }
    if (url.endsWith('/ai/status')) return Promise.resolve(Response.json({ configured: false }));
    return Promise.resolve(Response.json([]));
  });
  render(<AIPanel session={account('A')} currentChart={null} />);
  await waitFor(() => expect(finishInitial).toBeDefined());
  const panel = await openAiTaskCenter();
  expect(await within(panel).findByText('最新任务')).toBeVisible();
  await act(async () => finishInitial(Response.json([serverJob('旧列表任务')])));
  expect(panel).toHaveTextContent('最新任务');
  expect(panel).not.toHaveTextContent('旧列表任务');
});

it('任务中心可打开真实外部提案审批入口，未主动读取前不发请求', async () => {
  const proposal = { id: 'task-center-proposal', status: 'pending', recordId: 'record-1', recordName: '合成案例',
    reason: '合成提案', createdAt: '2026-01-01T00:00:00Z', beforeRevision: 1, acceptedFields: [],
    fields: [{ key: 'name', label: '姓名', before: '旧名', after: '新名', accepted: false }] };
  const fetcher = vi.fn(async (url: string) => {
    if (url.endsWith('/admin/proposals')) return Response.json({ ok: true, data: { proposals: [proposal] } });
    if (url.endsWith('/admin/actions')) return Response.json({ ok: true, data: { actions: [] } });
    return Response.json([]);
  });
  vi.stubGlobal('fetch', fetcher);
  render(<AIPanel currentChart={null} />);
  const panel = await openAiTaskCenter();
  fireEvent.click(within(panel).getByText('外部提案与操作记录'));
  const external = within(panel).getByRole('region', { name: '外部 REST 与终端连接' });
  expect(fetcher.mock.calls.filter(([url]) => url.includes('/admin/'))).toHaveLength(0);
  fireEvent.change(within(external).getByLabelText('服务端账号访问令牌'), { target: { value: 'test-account-token' } });
  fireEvent.click(within(external).getByRole('button', { name: '管理提案与撤销' }));
  fireEvent.change(within(external).getByLabelText('本机审批凭据'), { target: { value: 'test-human-token' } });
  fireEvent.click(within(external).getByRole('button', { name: '读取提案与操作记录' }));
  expect(await within(external).findByText('合成提案')).toBeVisible();
  expect(within(external).getByText('旧名')).toBeVisible();
  expect(within(external).getByText('新名')).toBeVisible();
});
