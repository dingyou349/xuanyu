import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { IDBFactory } from 'fake-indexeddb';
import { expect, it, vi } from 'vitest';
import { GoalTaskStore, GOAL_LEASE_MS, GOAL_TASK_EVENT, type NewGoalTask } from '../src/ai/goalTaskStore';
import { ScheduledNotices } from '../src/ai/ScheduledNotices';
import { ScheduledTaskStore } from '../src/ai/scheduledTaskStore';
import { useScheduledNoticeCount } from '../src/ai/useScheduledNoticeCount';

const owner = 'account:A', other = 'account:B';
const draft = (id: string): NewGoalTask => ({ id, owner, goal: `目标 ${id}`, criteria: '', mode: 'custom',
  modelIdentity: 'model', maxTurns: 3, maxCalls: 6, maxMinutes: 10 });
async function verdict(store: GoalTaskStore, id: string, status: 'done' | 'blocked', now: number) {
  await store.create(draft(id), now);
  await store.claimNext(owner, now + 1, `run-${id}`);
  await store.reserveCall(owner, id, `run-${id}`, now + 2, 'work');
  await store.appendAnswer(owner, id, `run-${id}`, '合成回答', now + 3);
  await store.reserveCall(owner, id, `run-${id}`, now + 4, 'judge');
  await store.recordVerdict(owner, id, `run-${id}`, { status, reason: '合成自检' }, now + 5);
}

it('目标完成、受阻、预算耗尽和中断写入所属账号的通知，迟到结果不会重复记录', async () => {
  const store = new GoalTaskStore(new IDBFactory(), 'goal-notices');
  await verdict(store, 'done', 'done', 1000);
  await verdict(store, 'blocked', 'blocked', 2000);
  await store.create({ ...draft('budget'), maxCalls: 1 }, 3000);
  await store.claimNext(owner, 3001, 'run-budget');
  await store.reserveCall(owner, 'budget', 'run-budget', 3002, 'work');
  await store.appendAnswer(owner, 'budget', 'run-budget', '已有回答', 3003);
  await store.reserveCall(owner, 'budget', 'run-budget', 3004, 'judge');
  await store.create(draft('expired'), 4000);
  await store.claimNext(owner, 4001, 'run-expired');
  await store.claimNext(owner, 4002 + GOAL_LEASE_MS, 'other-run');
  expect(await store.recordVerdict(owner, 'done', 'run-done', { status: 'done', reason: '迟到' }, 5000)).toBeNull();
  const notices = await store.listNotices(owner);
  expect(notices.map(item => item.title)).toEqual(expect.arrayContaining([
    '目标任务自检完成：目标 done', '目标任务需要补充：目标 blocked',
    '目标任务预算已用尽：目标 budget', '目标任务已中断：目标 expired',
  ]));
  expect(notices).toHaveLength(4);
  expect(await store.listNotices(other)).toEqual([]);
  expect(await store.markNoticeRead(other, notices[0].id)).toBe(false);
  await store.markNoticeRead(owner, notices[0].id);
  expect((await store.listNotices(owner)).filter(item => !item.read)).toHaveLength(3);
});

it('升级旧目标任务数据库时保留已有任务', async () => {
  const factory = new IDBFactory();
  await new Promise<void>((resolve, reject) => {
    const request = factory.open('old-goals', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('tasks', { keyPath: 'id' }).add({ ...draft('old'), status: 'queued',
        rounds: [], calls: 0, elapsedMs: 0, createdAt: 1000, updatedAt: 1000 });
    };
    request.onsuccess = () => { request.result.close(); resolve(); };
    request.onerror = () => reject(request.error);
  });
  const store = new GoalTaskStore(factory, 'old-goals');
  expect((await store.list(owner))[0].id).toBe('old');
  expect(await store.listNotices(owner)).toEqual([]);
});

it('通知列表和入口计数汇集定时与目标任务，并支持全部已读', async () => {
  const goals = new GoalTaskStore(new IDBFactory(), 'goal-ui');
  const scheduled = new ScheduledTaskStore(new IDBFactory(), 'scheduled-ui');
  await verdict(goals, 'combined', 'done', 1000);
  await scheduled.create({ id: 'scheduled', owner, title: '定时示例', prompt: '问题', schedule: { type: 'once', at: 2000 },
    missedPolicy: 'catch-up', notify: true, mode: 'custom', modelIdentity: 'model' }, 1000);
  await scheduled.setEnabled(owner, true, 1999);
  await scheduled.claimDue(owner, 2000, 'scheduled-run');
  await scheduled.finish(owner, 'scheduled', 'scheduled-run', { ok: true, text: '定时结果' }, 2001);
  function Badge({ activeOwner }: { activeOwner: string }) {
    const count = useScheduledNoticeCount(scheduled, activeOwner, undefined, goals);
    return <span>未读数：{count}</span>;
  }
  const view = render(<><Badge activeOwner={owner} /><ScheduledNotices owner={owner} store={scheduled} goalStore={goals} /></>);
  const region = await screen.findByRole('region', { name: '通知' });
  expect(await within(region).findByText('2 条未读')).toBeVisible();
  expect(await screen.findByText('未读数：2')).toBeVisible();
  expect(within(region).getByText('目标任务自检完成：目标 combined')).toBeVisible();
  fireEvent.click(within(region).getByRole('button', { name: '全部已读' }));
  await waitFor(() => expect(within(region).queryByText(/条未读/)).not.toBeInTheDocument());
  expect(await screen.findByText('未读数：0')).toBeVisible();
  expect((await goals.listNotices(owner)).every(item => item.read)).toBe(true);
  expect((await scheduled.listNotices(owner)).every(item => item.read)).toBe(true);
  view.rerender(<><Badge activeOwner={other} /><ScheduledNotices owner={other} store={scheduled} goalStore={goals} /></>);
  expect(screen.getByText('未读数：0')).toBeVisible();
  expect(within(region).queryByText('目标任务自检完成：目标 combined')).not.toBeInTheDocument();
});

it('目标通知暂时读不到时仍显示定时通知，并可在存储恢复后刷新', async () => {
  const goals = new GoalTaskStore(new IDBFactory(), 'goal-read-failure');
  const scheduled = new ScheduledTaskStore(new IDBFactory(), 'scheduled-read-failure');
  await verdict(goals, 'recover', 'blocked', 1000);
  await scheduled.create({ id: 'scheduled', owner, title: '仍可查看', prompt: '问题', schedule: { type: 'once', at: 2000 },
    missedPolicy: 'catch-up', notify: true, mode: 'custom', modelIdentity: 'model' }, 1000);
  await scheduled.setEnabled(owner, true, 1999);
  await scheduled.claimDue(owner, 2000, 'run');
  await scheduled.finish(owner, 'scheduled', 'run', { ok: true, text: '定时结果' }, 2001);
  const listGoals = goals.listNotices.bind(goals);
  let unavailable = true;
  vi.spyOn(goals, 'listNotices').mockImplementation(activeOwner => unavailable ? Promise.reject(Error('存储不可用')) : listGoals(activeOwner));
  function Badge() { return <span>未读数：{useScheduledNoticeCount(scheduled, owner, undefined, goals)}</span>; }
  render(<><Badge /><ScheduledNotices owner={owner} store={scheduled} goalStore={goals} /></>);
  expect(await screen.findByText('定时任务完成：仍可查看')).toBeVisible();
  expect(await screen.findByText('未读数：1')).toBeVisible();
  expect(await screen.findByText('无法读取部分任务通知，请检查本机存储。')).toBeVisible();
  unavailable = false;
  window.dispatchEvent(new Event(GOAL_TASK_EVENT));
  expect(await screen.findByText('目标任务需要补充：目标 recover')).toBeVisible();
  expect(await screen.findByText('未读数：2')).toBeVisible();
});

it('全部已读遇到部分存储失败时保留未写入的通知并允许重试', async () => {
  const goals = new GoalTaskStore(new IDBFactory(), 'goal-mark-failure');
  const scheduled = new ScheduledTaskStore(new IDBFactory(), 'scheduled-mark-failure');
  await verdict(goals, 'retry', 'done', 1000);
  vi.spyOn(goals, 'markNoticeRead').mockRejectedValueOnce(Error('存储不可用'));
  render(<ScheduledNotices owner={owner} store={scheduled} goalStore={goals} />);
  const region = await screen.findByRole('region', { name: '通知' });
  fireEvent.click(await within(region).findByRole('button', { name: '全部已读' }));
  expect(await screen.findByText('通知状态保存失败，请重试。')).toBeVisible();
  expect((await goals.listNotices(owner))[0].read).toBe(false);
  fireEvent.click(within(region).getByRole('button', { name: '全部已读' }));
  await waitFor(async () => expect((await goals.listNotices(owner))[0].read).toBe(true));
});
