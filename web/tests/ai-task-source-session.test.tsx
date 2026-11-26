import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { IDBFactory } from 'fake-indexeddb';
import { expect, it, vi } from 'vitest';
import { GoalTasks } from '../src/ai/GoalTasks';
import { ScheduledTasks } from '../src/ai/ScheduledTasks';
import { GoalTaskStore } from '../src/ai/goalTaskStore';
import { ScheduledTaskStore } from '../src/ai/scheduledTaskStore';
import type { ScheduledSourceList } from '../src/ai/scheduledSource';
import { chooseSelectOption, openSelect } from './helpers/select';

it.each(['scheduled', 'goal'] as const)('%s 表单会在同账号会话更新后重新读取来源并丢弃旧响应', async kind => {
  const owner = 'account:A';
  const scheduledStore = new ScheduledTaskStore(new IDBFactory(), 'scheduled-source-session');
  const goalStore = new GoalTaskStore(new IDBFactory(), 'goal-source-session');
  const loadRuntime = async () => ({ mode: 'custom' as const, identity: 'test', modelLabel: 'test' });
  let oldCurrent = true;
  const oldSession = () => oldCurrent;
  const newSession = () => true;
  let resolveOld!: (result: ScheduledSourceList) => void;
  const loadSources = vi.fn().mockImplementationOnce(() => new Promise<ScheduledSourceList>(resolve => { resolveOld = resolve; }))
    .mockResolvedValue({ options: [{ key: 'cloud:new', label: '新会话合成档案' }] });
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
