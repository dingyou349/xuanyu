import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { IDBFactory } from 'fake-indexeddb';
import { expect, it, vi } from 'vitest';
import { ScheduledNotices } from '../src/ai/ScheduledNotices';
import { useScheduledNoticeCount } from '../src/ai/useScheduledNoticeCount';
import { ScheduledTaskStore, type NewScheduledTask } from '../src/ai/scheduledTaskStore';

const owner = 'account:A', other = 'account:B', due = 2_000_000;
const draft = (id: string, notify = true): NewScheduledTask => ({ id, owner, title: `任务 ${id}`, prompt: '问题',
  schedule: { type: 'once', at: due }, missedPolicy: 'catch-up', notify, mode: 'server', modelIdentity: 'hash' });
async function complete(store: ScheduledTaskStore, id: string, notify = true, ok = true) {
  await store.create(draft(id, notify), due - 1000);
  await store.setEnabled(owner, true, due - 1);
  await store.claimDue(owner, due, `run-${id}`);
  await store.finish(owner, id, `run-${id}`, { ok, text: `结果 ${id}` }, due + 1);
}

it('完成和失败产生账号隔离的通知，关闭通知和迟到结果不会产生记录', async () => {
  const store = new ScheduledTaskStore(new IDBFactory(), 'notices');
  await complete(store, 'success');
  await complete(store, 'failure', true, false);
  await complete(store, 'quiet', false);
  expect(await store.finish(owner, 'success', 'run-success', { ok: true, text: '迟到' }, due + 2)).toBe(false);
  const notices = await store.listNotices(owner);
  expect(notices).toHaveLength(2);
  expect(notices).toEqual(expect.arrayContaining([
    expect.objectContaining({ taskId: 'success', title: '定时任务完成：任务 success', body: '结果 success', read: false }),
    expect.objectContaining({ taskId: 'failure', title: '定时任务失败：任务 failure', body: '结果 failure', read: false }),
  ]));
  expect(await store.listNotices(other)).toEqual([]);
  expect(await store.markNoticeRead(other, notices[0].id)).toBe(false);
  expect((await store.listNotices(owner)).every(n => !n.read)).toBe(true);
  await store.markNoticeRead(owner, notices[0].id);
  expect((await store.listNotices(owner)).filter(n => !n.read)).toHaveLength(1);
  await store.markNoticeRead(owner, 'all');
  expect((await store.listNotices(owner)).every(n => n.read)).toBe(true);
});

it('升级已有任务库时保留原任务并增加通知存储', async () => {
  const factory = new IDBFactory();
  await new Promise<void>((resolve, reject) => {
    const request = factory.open('old', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('tasks', { keyPath: 'id' });
      request.result.createObjectStore('meta', { keyPath: 'owner' });
      request.transaction!.objectStore('tasks').add({ ...draft('old'), status: 'scheduled', nextAt: due, createdAt: 1, updatedAt: 1 });
    };
    request.onsuccess = () => { request.result.close(); resolve(); };
    request.onerror = () => reject(request.error);
  });
  const store = new ScheduledTaskStore(factory, 'old');
  expect((await store.list(owner))[0].id).toBe('old');
  await store.setEnabled(owner, true, due - 1);
  await store.claimDue(owner, due, 'old-run');
  await store.finish(owner, 'old', 'old-run', { ok: true, text: '升级后结果' }, due + 1);
  expect(await store.listNotices(owner)).toEqual([expect.objectContaining({ body: '升级后结果', read: false })]);
});

it('任务中心显示未读通知并允许逐条或全部标记已读', async () => {
  const store = new ScheduledTaskStore(new IDBFactory(), 'notice-ui');
  await complete(store, 'one');
  await complete(store, 'two', true, false);
  render(<ScheduledNotices owner={owner} store={store} />);
  const region = await screen.findByRole('region', { name: '通知' });
  expect(await within(region).findByText('2 条未读')).toBeVisible();
  fireEvent.click(within(region).getByRole('button', { name: '标记定时任务完成：任务 one为已读' }));
  expect(await within(region).findByText('1 条未读')).toBeVisible();
  fireEvent.click(within(region).getByRole('button', { name: '全部已读' }));
  await waitFor(() => expect(within(region).queryByText(/条未读/)).not.toBeInTheDocument());
  expect((await store.listNotices(owner)).every(n => n.read)).toBe(true);
});

it('任务入口实时显示当前账号未读数，切换账号后不显示旧账号数量', async () => {
  const store = new ScheduledTaskStore(new IDBFactory(), 'notice-badge');
  await complete(store, 'one');
  function Badge({ activeOwner }: { activeOwner: string }) {
    const count = useScheduledNoticeCount(store, activeOwner);
    return <span>未读数：{count}</span>;
  }
  const view = render(<Badge activeOwner={owner} />);
  expect(await screen.findByText('未读数：1')).toBeVisible();
  await store.markNoticeRead(owner, 'all');
  expect(await screen.findByText('未读数：0')).toBeVisible();
  await complete(store, 'two');
  expect(await screen.findByText('未读数：1')).toBeVisible();
  view.rerender(<Badge activeOwner={other} />);
  expect(screen.getByText('未读数：0')).toBeVisible();
});

it('会话变更后旧的已读操作不会阻塞或解锁新操作', async () => {
  const store = new ScheduledTaskStore(new IDBFactory(), 'notice-session');
  await complete(store, 'one');
  let finishOld!: (value: boolean) => void, finishNew!: (value: boolean) => void;
  vi.spyOn(store, 'markNoticeRead').mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve; }))
    .mockImplementationOnce(() => new Promise(resolve => { finishNew = resolve; }));
  let oldCurrent = true;
  const oldSession = () => oldCurrent, newSession = () => true;
  const view = render(<ScheduledNotices owner={owner} store={store} isCurrent={oldSession} />);
  const button = await screen.findByRole('button', { name: '全部已读' });
  fireEvent.click(button);
  oldCurrent = false;
  view.rerender(<ScheduledNotices owner={owner} store={store} isCurrent={newSession} />);
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
  await waitFor(() => expect(finishNew).toBeDefined());
  await act(async () => finishOld(true));
  expect(button).toBeDisabled();
  await act(async () => finishNew(true));
  await waitFor(() => expect(button).toBeEnabled());
});
