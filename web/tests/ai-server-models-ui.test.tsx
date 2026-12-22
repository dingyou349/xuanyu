import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { AIPanel } from '../src/AIPanel';
import { api, apiV2, apiV2Stream, setSession } from '../src/api';
import { streamChatCompletion } from '../src/aiModelService';
import { DEFAULT_ADVANCED_SETTINGS, saveAdvancedSettings } from '../src/ai/aiWorkspaceStore';
import type { Session } from '../src/types';

vi.mock('../src/api', async original => ({
  ...await original<typeof import('../src/api')>(),
  api: vi.fn(),
  apiV2: vi.fn(),
  apiV2Stream: vi.fn(async () => new Response('data: {"choices":[{"delta":{"content":"测试回答"}}]}\n\ndata: [DONE]\n\n', { status: 200 })),
}));
vi.mock('../src/aiModelService', async original => ({
  ...await original<typeof import('../src/aiModelService')>(),
  streamChatCompletion: vi.fn(async () => '测试回答'),
}));

const session: Session = { accessToken: 'test-access', refreshToken: 'test-refresh', expiresIn: 600,
  user: { id: 'server-model-test', email: 'model@example.test', displayName: 'Test', role: 'USER', status: 'ACTIVE' } };

beforeEach(() => {
  localStorage.clear();
  setSession(session);
  vi.mocked(streamChatCompletion).mockReset().mockResolvedValue('测试回答');
  vi.mocked(apiV2Stream).mockReset().mockImplementation(async () =>
    new Response('data: {"choices":[{"delta":{"content":"测试回答"}}]}\n\ndata: [DONE]\n\n', { status: 200 }),
  );
  vi.mocked(apiV2).mockImplementation(async path => {
    if (path === '/ai/mode') return { mode: 'legacy', paused: false } as never;
    throw new Error(`Unexpected v2 request: ${path}`);
  });
  vi.mocked(api).mockImplementation(async path => {
    if (path === '/ai/status?includeModels=1') return { configured: true, model: 'default-model', models: ['default-model', 'second-model'] } as never;
    if (path === '/ai/status') return { configured: true, model: 'default-model' } as never;
    return [] as never;
  });
});

it('authorizes examples for the selected model and cancels obsolete and active-chat requests', async () => {
  const requests = vi.mocked(streamChatCompletion);
  let finishFirst!: (text: string) => void;
  let finishSecond!: (text: string) => void;
  requests.mockImplementationOnce(() => new Promise(resolve => { finishFirst = resolve; }));
  requests.mockImplementationOnce(() => new Promise(resolve => { finishSecond = resolve; }));
  render(<AIPanel session={session} currentChart={null} />);
  fireEvent.click(screen.getByRole('button', { name: '更多' }));
  fireEvent.click(await screen.findByRole('button', { name: '启用 AI 例题' }));
  await waitFor(() => expect(requests).toHaveBeenCalledTimes(1));
  const first = requests.mock.calls[0][0];
  expect(first).toMatchObject({ mode: 'server', serverModel: 'default-model' });

  const modelMenu = screen.getByRole('button', { name: '切换推演模型' });
  fireEvent.click(modelMenu);
  fireEvent.click(screen.getByRole('button', { name: 'second-model' }));
  await waitFor(() => expect(first.signal?.aborted).toBe(true));
  await act(async () => { finishFirst('["旧模型例题一","旧模型例题二"]'); });
  expect(screen.queryByRole('button', { name: '旧模型例题一' })).toBeNull();
  expect(requests).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: '启用 AI 例题' }));
  await waitFor(() => expect(requests).toHaveBeenCalledTimes(2));
  const second = requests.mock.calls[1][0];
  expect(second).toMatchObject({ mode: 'server', serverModel: 'second-model' });
  expect(second.trial).toBeUndefined();

  fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '一个普通问题' } });
  await act(async () => fireEvent.click(screen.getByRole('button', { name: '发送消息' })));
  expect(second.signal?.aborted).toBe(true);
  await act(async () => { finishSecond('["迟到的示例一","迟到的示例二"]'); });
  expect(requests).toHaveBeenCalledTimes(2);
  await waitFor(() => expect(apiV2Stream).toHaveBeenCalledWith('/ai/agent/turn', expect.objectContaining({ model: 'second-model' }), expect.any(Object)));
  expect(screen.queryByRole('region', { name: '提问建议' })).toBeNull();
  expect(await screen.findByText('测试回答')).toBeVisible();
});

it('登录后默认使用服务端模型，并把选择的服务端模型用于下一条消息', async () => {
  const view = render(<AIPanel session={session} currentChart={null} />);
  await waitFor(() => expect(api).toHaveBeenCalledWith('/ai/status?includeModels=1'));
  await waitFor(() => expect(screen.getByRole('button', { name: '切换推演模型' })).toHaveTextContent('default-model'));
  fireEvent.click(screen.getByRole('button', { name: '切换推演模型' }));
  fireEvent.click(screen.getByRole('button', { name: 'second-model' }));
  expect(screen.getByRole('button', { name: '切换推演模型' })).toHaveTextContent('second-model');
  fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '测试模型切换' } });
  await waitFor(() => expect(screen.getByRole('button', { name: '发送消息' })).toBeEnabled());
  await act(async () => fireEvent.click(screen.getByRole('button', { name: '发送消息' })));
  await waitFor(() => expect(vi.mocked(apiV2Stream).mock.calls.at(-1)?.[1]).toMatchObject({ model: 'second-model' }));
  view.unmount();
});

it('登录后的默认服务端模式可启动只读工具对话', async () => {
  saveAdvancedSettings({ ...DEFAULT_ADVANCED_SETTINGS, readOnlyPlanEnabled: true });
  const view = render(<AIPanel session={session} currentChart={null} />);
  await waitFor(() => expect(screen.getByRole('button', { name: '切换推演模型' })).toHaveTextContent('default-model'));
  fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '/tools 分析资料' } });
  await waitFor(() => expect(screen.getByRole('button', { name: '发送消息' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: '发送消息' }));
  expect(screen.getByRole('dialog', { name: '只读工具对话' })).toBeVisible();
  view.unmount();
});

it('保留明确选择的本机模式，并在模型目录失败时允许重试', async () => {
  localStorage.setItem('xuanyu.ai.mode', 'platform');
  vi.mocked(api).mockImplementation(async path => {
    if (path === '/ai/status?includeModels=1') throw new Error('模型目录暂不可用');
    if (path === '/ai/status') return { configured: true, model: 'default-model' } as never;
    return [] as never;
  });
  const view = render(<AIPanel session={session} currentChart={null} />);
  expect(screen.getByRole('button', { name: '切换推演模型' })).toHaveTextContent('离线真盘速览');
  fireEvent.click(screen.getByRole('button', { name: '切换推演模型' }));
  await waitFor(() => expect(screen.getAllByText(/模型目录暂不可用/).length).toBeGreaterThan(0));
  expect(screen.getByRole('button', { name: '刷新服务端模型' })).toBeEnabled();
  view.unmount();
});

it('刷新时重新获取列表，失效的旧选择回到服务端默认模型', async () => {
  vi.mocked(api).mockImplementation(async path => {
    if (path === '/ai/status?includeModels=1') return { configured: true, model: 'default-model', models: ['default-model', 'second-model'] } as never;
    if (path === '/ai/status?includeModels=1&refresh=1') return { configured: true, model: 'default-model', models: ['default-model', 'new-model'] } as never;
    if (path === '/ai/status') return { configured: true, model: 'default-model' } as never;
    return [] as never;
  });
  const view = render(<AIPanel session={session} currentChart={null} />);
  await waitFor(() => expect(screen.getByRole('button', { name: '切换推演模型' })).toHaveTextContent('default-model'));
  fireEvent.click(screen.getByRole('button', { name: '切换推演模型' }));
  fireEvent.click(screen.getByRole('button', { name: 'second-model' }));
  fireEvent.click(screen.getByRole('button', { name: '切换推演模型' }));
  fireEvent.click(screen.getByRole('button', { name: '刷新服务端模型' }));
  await waitFor(() => expect(api).toHaveBeenCalledWith('/ai/status?includeModels=1&refresh=1'));
  await waitFor(() => expect(screen.getByRole('button', { name: '切换推演模型' })).toHaveTextContent('default-model'));
  expect(screen.getByRole('button', { name: 'new-model' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'second-model' })).toBeNull();
  view.unmount();
});

it('显示已发布的供应商，并可取消手选型号跟随新的服务端默认', async () => {
  const published = (providerLabel: string, model: string) => ({
    configured: true, providerLabel, model, models: ['default-model', 'second-model'],
  });
  vi.mocked(api).mockImplementation(async path => {
    if (path === '/ai/status?includeModels=1') return published('已发布的供应商 A', 'default-model') as never;
    if (path === '/ai/status?includeModels=1&refresh=1') return published('已发布的供应商 B', 'second-model') as never;
    return [] as never;
  });
  const view = render(<AIPanel session={session} currentChart={null} />);
  const trigger = screen.getByRole('button', { name: '切换推演模型' });
  await waitFor(() => expect(trigger).toHaveTextContent('default-model'));
  fireEvent.click(trigger);
  expect(await screen.findByText(/已发布的供应商 A/)).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'default-model' }));
  fireEvent.click(trigger);
  fireEvent.click(screen.getByRole('button', { name: '刷新服务端模型' }));
  await waitFor(() => expect(api).toHaveBeenCalledWith('/ai/status?includeModels=1&refresh=1'));
  if (trigger.getAttribute('aria-expanded') !== 'true') fireEvent.click(trigger);
  expect(await screen.findByText(/已发布的供应商 B/)).toBeVisible();
  expect(trigger).toHaveTextContent('default-model');

  fireEvent.click(screen.getByRole('button', { name: '跟随服务端默认' }));
  expect(trigger).toHaveTextContent('second-model');
  fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '使用已发布的默认模型' } });
  await waitFor(() => expect(screen.getByRole('button', { name: '发送消息' })).toBeEnabled());
  await act(async () => fireEvent.click(screen.getByRole('button', { name: '发送消息' })));
  await waitFor(() => expect(apiV2Stream).toHaveBeenCalledWith('/ai/agent/turn', expect.objectContaining({ model: 'second-model' }), expect.any(Object)));
  view.unmount();
});

it('未发布的默认型号不会静默替换成列表第一项', async () => {
  vi.mocked(api).mockImplementation(async path => {
    if (path === '/ai/status?includeModels=1') return { configured:true, model:'removed-model', models:['second-model'] } as never;
    return [] as never;
  });
  const view = render(<AIPanel session={session} currentChart={null} />);
  fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '测试默认模型' } });
  fireEvent.click(screen.getByRole('button', { name: '切换推演模型' }));
  await screen.findAllByText(/默认模型.*不可用/);
  expect(screen.getByRole('button', { name: '发送消息', hidden: true })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'second-model' }));
  await waitFor(() => expect(screen.getByRole('button', { name: '发送消息', hidden: true })).toBeEnabled());
  view.unmount();
});

it('首次发布后刷新可清除旧的未配置提示并开启服务端命令', async () => {
  saveAdvancedSettings({ ...DEFAULT_ADVANCED_SETTINGS, readOnlyPlanEnabled: true });
  vi.mocked(api).mockImplementation(async path => {
    if (path === '/ai/status' || path === '/ai/status?includeModels=1') return { configured:false } as never;
    if (path === '/ai/status?includeModels=1&refresh=1') return { configured:true, model:'first-model', models:['first-model'] } as never;
    return [] as never;
  });
  const view = render(<AIPanel session={session} currentChart={null} />);
  const oldNotice = /服务端模型尚未配置/;
  expect(await screen.findByText(oldNotice)).toBeVisible();
  const trigger = screen.getByRole('button', { name: '切换推演模型' });
  fireEvent.click(trigger);
  await screen.findAllByText('服务端模型尚未配置');
  fireEvent.click(screen.getByRole('button', { name: '刷新服务端模型' }));
  await waitFor(() => expect(trigger).toHaveTextContent('first-model'));
  expect(screen.queryByText(oldNotice)).toBeNull();
  if (trigger.getAttribute('aria-expanded') === 'true') fireEvent.click(trigger);
  fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '/tools 分析资料' } });
  fireEvent.click(screen.getByRole('button', { name: '发送消息' }));
  expect(screen.getByRole('dialog', { name: '只读工具对话' })).toBeVisible();
  view.unmount();
});

it('商业化不限量模式加载后台配置模型时不会误报默认模型不可用并正常发起会话', async () => {
  vi.mocked(apiV2).mockImplementation(async path => {
    if (path === '/ai/mode') {
      return {
        mode: 'commerce',
        paused: false,
        unlimited: true,
        guestTrial: { enabled: true, dailyLimit: 1_000_000, requireTurnstile: false },
      } as never;
    }
    if (path === '/ai/models?limit=100') {
      return {
        items: [
          {
            id: 'grok-4.7',
            displayName: 'grok-4.7',
            description: null,
            available: true,
            supportsChat: true,
            supportsAnalysis: true,
            maxOutputTokens: 8192,
            isDefault: true,
            freeAllowed: true,
            creditMultiplier: 0,
            freeUnitsRequired: 0,
            freeDailyLimit: 1_000_000,
            freeUsed: 0,
            freeRemaining: 1_000_000,
            bonusUnits: 0,
            benefits: [],
          },
        ],
        nextCursor: null,
        bonusUnits: 0,
      } as never;
    }
    throw new Error(`Unexpected v2 request: ${path}`);
  });

  const view = render(<AIPanel session={session} currentChart={null} />);
  const trigger = screen.getByRole('button', { name: '切换推演模型' });
  await waitFor(() => expect(trigger).toHaveTextContent('grok-4.7'));
  fireEvent.click(trigger);
  expect(screen.getByRole('button', { name: 'grok-4.7' })).toBeInTheDocument();
  expect(screen.queryByText(/服务端默认模型不可用/)).toBeNull();
  fireEvent.click(trigger);

  fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '请测试后台模型接入' } });
  await waitFor(() => expect(screen.getByRole('button', { name: '发送消息' })).toBeEnabled());
  await act(async () => fireEvent.click(screen.getByRole('button', { name: '发送消息' })));
  await waitFor(() =>
    expect(apiV2Stream).toHaveBeenCalledWith(
      '/ai/agent/turn',
      expect.objectContaining({ model: 'grok-4.7' }),
      expect.any(Object),
    ),
  );
  expect(await screen.findByText('测试回答')).toBeVisible();
  view.unmount();
});
