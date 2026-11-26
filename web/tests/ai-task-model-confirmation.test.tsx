import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { IDBFactory } from 'fake-indexeddb';
import { expect, it, vi } from 'vitest';
import { GoalTasks } from '../src/ai/GoalTasks';
import { ScheduledTasks } from '../src/ai/ScheduledTasks';
import { GoalTaskStore } from '../src/ai/goalTaskStore';
import { ScheduledTaskStore } from '../src/ai/scheduledTaskStore';
import { LegacyTaskModelConfirmation } from '../src/ai/LegacyTaskModelConfirmation';

const owner = 'account:A', legacy = 'a'.repeat(64), current = `v2:${'b'.repeat(64)}`;

it('旧定时任务先展示当前模型，再经确认绑定；模型变化时不修改任务', async () => {
  const store = new ScheduledTaskStore(new IDBFactory(), 'legacy-schedule-ui'), now = Date.now();
  await store.create({ id: 'old', owner, title: '旧定时任务', prompt: '合成问题', mode: 'custom', modelIdentity: legacy,
    schedule: { type: 'once', at: now + 60_000 }, missedPolicy: 'catch-up', notify: false }, now);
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
  await store.create({ id: 'old', owner, goal: '旧目标', criteria: '', mode: 'custom', modelIdentity: legacy,
    maxTurns: 3, maxCalls: 6, maxMinutes: 10 }, 1000);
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
  await store.create({ id: 'old', owner, title: '账号 A 的任务', prompt: '合成问题', mode: 'custom', modelIdentity: legacy,
    schedule: { type: 'once', at: now + 60_000 }, missedPolicy: 'catch-up', notify: false }, now);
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
  const load = vi.fn().mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve; }))
    .mockResolvedValue({ mode: 'custom', identity: current, modelLabel: '新模型' });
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
