import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useAiPiTurn } from '../src/ai/useAiPiTurn';
import { GoalTasks } from '../src/ai/GoalTasks';
import { ScheduledTasks } from '../src/ai/ScheduledTasks';
import { GoalTaskStore } from '../src/ai/goalTaskStore';
import { ScheduledTaskStore } from '../src/ai/scheduledTaskStore';
import type { ScheduledSourceList } from '../src/ai/scheduledSource';
import { LegacyTaskModelConfirmation } from '../src/ai/LegacyTaskModelConfirmation';
import { TrialChallenge } from '../src/ai/TrialChallenge';
import { chooseSelectOption, openSelect } from './helpers/select';

describe('Pi 对话回合状态与中止', () => {
  const question = { id: 'question', content: '测试问策' };

  it('publishes reasoning and text separately and returns the final answer from Pi', async () => {
    const { result } = renderHook(useAiPiTurn);
    const controller = new AbortController();
    let finish!: (text: string) => void;
    const model = vi.fn((_signal, emit) => new Promise<string>(resolve => { finish = resolve; emit('甲', '先看'); emit('乙', '命盘'); }));
    let pending!: ReturnType<typeof result.current.send>;
    act(() => { pending = result.current.send(question, controller.signal, model); });
    await waitFor(() => expect(result.current.live).toEqual({ text: '甲乙', reasoning: '先看命盘' }));
    expect(result.current.status).toBe('streaming');
    await act(async () => {
      finish('归一化正文');
      await expect(pending).resolves.toMatchObject({ status: 'complete', text: '归一化正文', reasoning: '先看命盘' });
    });
    expect(model).toHaveBeenCalledTimes(1);
    expect(result.current.live).toBeNull();
  });

  it('retains streamed content and the original provider error when the request fails', async () => {
    const { result } = renderHook(useAiPiTurn);
    const error = new Error('result uncertain');
    await act(async () => {
      await expect(result.current.send(question, new AbortController().signal, async (_signal, emit) => { emit('已读到的内容', '已读到的推理'); throw error; }))
        .resolves.toMatchObject({ status: 'failed', error, text: '已读到的内容', reasoning: '已读到的推理' });
    });
  });

  it('stops an unresponsive turn promptly and ignores late chunks across turns', async () => {
    const { result } = renderHook(useAiPiTurn);
    const first = new AbortController(), second = new AbortController(), upstream = vi.fn();
    let sendLate!: () => void, pending!: ReturnType<typeof result.current.send>;
    act(() => {
      pending = result.current.send(question, first.signal, (signal, emit) => {
        signal.addEventListener('abort', upstream, { once: true });
        sendLate = () => emit('过期内容');
        return new Promise(() => {});
      });
    });
    await waitFor(() => expect(sendLate).toBeDefined());
    expect(result.current.status).toBe('submitted');
    await act(async () => { first.abort(); await expect(pending).resolves.toEqual({ status: 'aborted' }); });
    expect(upstream).toHaveBeenCalledOnce();
    await act(async () => {
      const next = result.current.send({ ...question, id: 'next' }, second.signal, async () => '完整正文');
      sendLate();
      await expect(next).resolves.toMatchObject({ status: 'complete', text: '完整正文', reasoning: '' });
    });
    expect(result.current.live).toBeNull();
  });

  it('does not restore another conversation\'s tool activity after clearing it', async () => {
    const { result } = renderHook(useAiPiTurn);
    const controller = new AbortController();
    let pending!: ReturnType<typeof result.current.sendAgent>;
    act(() => {
      pending = result.current.sendAgent(question.id, {
        messages: [{ role: 'user', content: question.content }], signal: controller.signal, reviewToolResults: true,
        tools: [{ name: 'read', label: '已选资料', description: '读取资料', parameters: { type: 'object' }, prepare: async () => ({ content: '合成资料' }) }],
        generate: async () => ({ text: '', toolCalls: [{ id: 'sample', name: 'read', arguments: {} }] }),
      });
    });
    await waitFor(() => expect(result.current.activity?.state.phase).toBe('approval'));
    await act(async () => { result.current.clearActivity(); controller.abort(); await pending; });
    expect(result.current.activity).toBeNull();
  });
});

describe('定时与目标任务会话来源切换', () => {
  it.each(['scheduled', 'goal'] as const)('%s 表单会在同账号会话更新后重新读取来源并丢弃旧响应', async kind => {
    const owner = 'account:A', scheduledStore = new ScheduledTaskStore(new IDBFactory(), 'scheduled-source-session'), goalStore = new GoalTaskStore(new IDBFactory(), 'goal-source-session');
    const loadRuntime = async () => ({ mode: 'custom' as const, identity: 'test', modelLabel: 'test' });
    let oldCurrent = true;
    const oldSession = () => oldCurrent, newSession = () => true;
    let resolveOld!: (result: ScheduledSourceList) => void;
    const loadSources = vi.fn().mockImplementationOnce(() => new Promise<ScheduledSourceList>(resolve => { resolveOld = resolve; })).mockResolvedValue({ options: [{ key: 'cloud:new', label: '新会话合成档案' }] });
    const view = (isCurrent: () => boolean) => kind === 'scheduled'
      ? <ScheduledTasks owner={owner} store={scheduledStore} loadRuntime={loadRuntime} locksAvailable isCurrent={isCurrent} loadSources={loadSources} />
      : <GoalTasks owner={owner} store={goalStore} loadRuntime={loadRuntime} locksAvailable isCurrent={isCurrent} loadSources={loadSources} />;
    const { rerender } = render(view(oldSession));
    await waitFor(() => expect(resolveOld).toBeDefined());
    oldCurrent = false;
    rerender(view(newSession));
    await waitFor(() => expect(loadSources).toHaveBeenCalledTimes(2));
    await act(async () => resolveOld({ options: [{ key: 'cloud:old', label: '旧会话合成档案' }] }));
    fireEvent.click(screen.getByRole('button', { name: kind === 'scheduled' ? '新建定时任务' : '新建目标任务' }));
    const name = kind === 'scheduled' ? '命盘或事盘' : '目标任务的命盘或事盘';
    await waitFor(() => expect(screen.getByRole('combobox', { name })).toBeEnabled());
    openSelect(name);
    expect(screen.getByRole('option', { name: '新会话合成档案' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: '旧会话合成档案' })).not.toBeInTheDocument();
  });

  it('定时表单的旧会话操作未完成时，同账号新会话可以重新提交', async () => {
    const store = new ScheduledTaskStore(new IDBFactory(), 'scheduled-submit-session');
    let oldCurrent = true;
    const oldSession = () => oldCurrent, newSession = () => true;
    let resolveOld!: (value: { mode: 'custom'; identity: string; modelLabel: string }) => void;
    const runtime = { mode: 'custom' as const, identity: 'model-hash', modelLabel: '合成模型' };
    const loadRuntime = vi.fn().mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve; })).mockResolvedValue(runtime);
    const view = (isCurrent: () => boolean) => <ScheduledTasks owner="account:A" store={store} loadRuntime={loadRuntime} locksAvailable isCurrent={isCurrent} />;
    const { rerender } = render(view(oldSession));
    fireEvent.click(screen.getByRole('button', { name: '新建定时任务' }));
    fireEvent.change(screen.getByLabelText('定时问题'), { target: { value: '合成问题' } });
    chooseSelectOption('重复方式', '每天');
    fireEvent.click(screen.getByRole('button', { name: '保存定时任务' }));
    await waitFor(() => expect(resolveOld).toBeDefined());
    oldCurrent = false; rerender(view(newSession));
    const save = screen.getByRole('button', { name: '保存定时任务' });
    await waitFor(() => expect(save).toBeEnabled());
    fireEvent.click(save);
    await screen.findByRole('article', { name: '自定义定时问题' });
    await act(async () => resolveOld(runtime));
    expect(await store.list('account:A')).toHaveLength(1);
  });
});

describe('旧版定时与目标任务模型确认', () => {
  const owner = 'account:A', legacy = 'a'.repeat(64), current = `v2:${'b'.repeat(64)}`;

  it('旧定时任务先展示当前模型，再经确认绑定；模型变化时不修改任务', async () => {
    const store = new ScheduledTaskStore(new IDBFactory(), 'legacy-schedule-ui'), now = Date.now();
    await store.create({ id: 'old', owner, title: '旧定时任务', prompt: '合成问题', mode: 'custom', modelIdentity: legacy, schedule: { type: 'once', at: now + 60_000 }, missedPolicy: 'catch-up', notify: false }, now);
    await store.pause(owner, 'old', now + 1);
    let identity = current;
    const load = vi.fn(async () => ({ mode: 'custom' as const, identity, modelLabel: '测试模型' }));
    render(<ScheduledTasks owner={owner} store={store} loadRuntime={load} locksAvailable />);
    const item = await screen.findByRole('article', { name: '旧定时任务' });
    expect(item).toHaveTextContent('旧版任务');
    expect(within(item).getByRole('button', { name: '继续 旧定时任务' })).toBeDisabled();
    fireEvent.click(within(item).getByRole('button', { name: '查看当前模型 旧定时任务' }));
    expect(await within(item).findByText(/当前模型：测试模型/)).toBeVisible();
    identity = `v2:${'c'.repeat(64)}`;
    fireEvent.click(within(item).getByRole('button', { name: '确认绑定 旧定时任务' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('模型设置已变化');
    expect((await store.list(owner))[0]).toMatchObject({ modelIdentity: legacy, status: 'paused' });
    fireEvent.click(within(item).getByRole('button', { name: '查看当前模型 旧定时任务' }));
    await within(item).findByText(/当前模型：测试模型/);
    fireEvent.click(within(item).getByRole('button', { name: '确认绑定 旧定时任务' }));
    await waitFor(async () => expect((await store.list(owner))[0]).toMatchObject({ modelIdentity: identity, status: 'paused' }));
    expect(item).not.toHaveTextContent('旧版任务');
  });

  it('旧目标确认绑定不会自动继续，也保留已记录的预算', async () => {
    const store = new GoalTaskStore(new IDBFactory(), 'legacy-goal-ui');
    await store.create({ id: 'old', owner, goal: '旧目标', criteria: '', mode: 'custom', modelIdentity: legacy, maxTurns: 3, maxCalls: 6, maxMinutes: 10 }, 1000);
    await store.pause(owner, 'old', 1001);
    const load = vi.fn(async () => ({ mode: 'custom' as const, identity: current, modelLabel: '测试模型' }));
    render(<GoalTasks owner={owner} store={store} loadRuntime={load} locksAvailable />);
    const item = await screen.findByRole('article', { name: '旧目标' });
    expect(item).toHaveTextContent('旧版任务');
    expect(within(item).getByRole('button', { name: '继续目标 旧目标' })).toBeDisabled();
    fireEvent.click(within(item).getByRole('button', { name: '查看当前模型 旧目标' }));
    expect(await within(item).findByText(/当前模型：测试模型/)).toBeVisible();
    fireEvent.click(within(item).getByRole('button', { name: '确认绑定 旧目标' }));
    await waitFor(async () => expect((await store.list(owner))[0]).toMatchObject({ modelIdentity: current, status: 'paused', calls: 0 }));
    expect(within(item).getByRole('button', { name: '继续目标 旧目标' })).toBeEnabled();
  });

  it('账号切换期间旧任务的模型预览不会显示或写入新账号', async () => {
    const store = new ScheduledTaskStore(new IDBFactory(), 'legacy-switch-ui'), now = Date.now();
    await store.create({ id: 'old', owner, title: '账号 A 的任务', prompt: '合成问题', mode: 'custom', modelIdentity: legacy, schedule: { type: 'once', at: now + 60_000 }, missedPolicy: 'catch-up', notify: false }, now);
    await store.pause(owner, 'old', now + 1);
    let resolve!: (value: { mode: 'custom'; identity: string; modelLabel: string }) => void;
    const load = vi.fn(() => new Promise<{ mode: 'custom'; identity: string; modelLabel: string }>(done => { resolve = done; }));
    const view = render(<ScheduledTasks owner={owner} store={store} loadRuntime={load} locksAvailable />);
    const item = await screen.findByRole('article', { name: '账号 A 的任务' });
    fireEvent.click(within(item).getByRole('button', { name: '查看当前模型 账号 A 的任务' }));
    view.rerender(<ScheduledTasks owner="account:B" store={store} loadRuntime={load} locksAvailable />);
    expect(screen.queryByRole('article', { name: '账号 A 的任务' })).not.toBeInTheDocument();
    await act(async () => resolve({ mode: 'custom', identity: current, modelLabel: '账号 A 模型' }));
    expect(screen.queryByText(/账号 A 模型/)).not.toBeInTheDocument();
    expect((await store.list(owner))[0].modelIdentity).toBe(legacy);
    expect(await store.list('account:B')).toEqual([]);
  });

  it('同账号重新登录时重置待处理的模型预览，迟到响应不能锁住新会话', async () => {
    let oldCurrent = true;
    const oldSession = () => oldCurrent, newSession = () => true;
    let resolveOld!: (value: { mode: 'custom'; identity: string; modelLabel: string }) => void;
    const load = vi.fn().mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve; })).mockResolvedValue({ mode: 'custom', identity: current, modelLabel: '新模型' });
    const confirm = vi.fn().mockResolvedValue(true);
    const view = render(<LegacyTaskModelConfirmation title="合成任务" disabled={false} isCurrent={oldSession} loadRuntime={load} confirm={confirm} />);
    fireEvent.click(screen.getByRole('button', { name: '查看当前模型 合成任务' }));
    oldCurrent = false;
    view.rerender(<LegacyTaskModelConfirmation title="合成任务" disabled={false} isCurrent={newSession} loadRuntime={load} confirm={confirm} />);
    await act(async () => resolveOld({ mode: 'custom', identity: current, modelLabel: '旧模型' }));
    expect(screen.queryByText(/旧模型/)).not.toBeInTheDocument();
    const button = screen.getByRole('button', { name: '查看当前模型 合成任务' });
    expect(button).toBeEnabled();
    fireEvent.click(button);
    expect(await screen.findByText(/当前模型：新模型/)).toBeVisible();
    expect(confirm).not.toHaveBeenCalled();
  });
});

describe('trial human verification', () => {
  afterEach(() => { delete (window as any).turnstile; vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  function installTurnstile() {
    const remove = vi.fn(), renderWidget = vi.fn((_element, _options) => `widget-${renderWidget.mock.calls.length}`);
    (window as any).turnstile = { render: renderWidget, remove };
    return { remove, renderWidget, lastOptions: () => renderWidget.mock.lastCall?.[1] as any };
  }

  it('provides a fresh single-use token and clears it on expiry or unmount', async () => {
    const { remove, lastOptions } = installTurnstile();
    const onToken = vi.fn();
    const view = render(<TrialChallenge siteKey="synthetic-site-key" onToken={onToken} />);
    await act(async () => {});
    const settings = lastOptions();
    expect(settings.action).toBe('ai_trial');
    act(() => settings.callback('one-use-token'));
    expect(onToken).toHaveBeenLastCalledWith('one-use-token');
    act(() => settings['expired-callback']());
    expect(onToken).toHaveBeenLastCalledWith(null);
    expect(screen.getByText(/验证已过期/)).toBeInTheDocument();
    view.unmount();
    expect(remove).toHaveBeenCalledWith('widget-1');
    act(() => settings.callback('late-token'));
    expect(onToken).not.toHaveBeenCalledWith('late-token');
  });

  it('shows a retry control rather than granting trial access when verification fails', async () => {
    const { lastOptions } = installTurnstile();
    const onToken = vi.fn();
    render(<TrialChallenge siteKey="synthetic-site-key" onToken={onToken} />);
    await act(async () => {});
    act(() => lastOptions()['error-callback']());
    expect(onToken).toHaveBeenLastCalledWith(null);
    expect(screen.getByRole('button', { name: '重新验证' })).toBeInTheDocument();
  });

  it('uses a compact challenge on narrow layouts and clears the old token when its size changes', async () => {
    let width = 259, notify = () => {};
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ width } as DOMRect));
    vi.stubGlobal('ResizeObserver', class { constructor(callback: () => void) { notify = callback; } observe() {} disconnect() {} });
    const { remove, lastOptions } = installTurnstile();
    const onToken = vi.fn();
    render(<TrialChallenge siteKey="synthetic-site-key" onToken={onToken} />);
    await act(async () => {});
    expect(lastOptions()).toMatchObject({ size: 'compact' });
    act(() => lastOptions().callback('old-token'));
    width = 400;
    await act(async () => { notify(); });
    expect(remove).toHaveBeenCalled();
    expect(onToken).toHaveBeenLastCalledWith(null);
    expect(lastOptions()).toMatchObject({ size: 'flexible' });
  });

  it('syncs Turnstile theme with data-theme and hides the challenge when a dialog or drawer opens', async () => {
    document.documentElement.setAttribute('data-theme', 'paper');
    document.documentElement.setAttribute('data-horosa-appearance', 'light');
    const { lastOptions } = installTurnstile();
    const { container, unmount } = render(<TrialChallenge siteKey="synthetic-site-key" onToken={vi.fn()} />);
    await act(async () => {});
    expect(lastOptions()).toMatchObject({ theme: 'light' });
    await act(async () => { document.documentElement.setAttribute('data-theme', 'ink'); document.documentElement.setAttribute('data-horosa-appearance', 'dark'); });
    await act(async () => {});
    expect(lastOptions()).toMatchObject({ theme: 'dark' });
    const challengeEl = container.querySelector('.ai-trial-challenge') as HTMLElement;
    expect(challengeEl).toBeVisible();
    const modalOverlay = document.createElement('div');
    modalOverlay.className = 'xy-responsive-dialog-overlay';
    await act(async () => { document.body.appendChild(modalOverlay); });
    expect(challengeEl).not.toBeVisible();
    await act(async () => { modalOverlay.remove(); });
    expect(challengeEl).toBeVisible();
    unmount();
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.removeAttribute('data-horosa-appearance');
  });
});
