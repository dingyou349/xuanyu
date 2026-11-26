import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { IDBFactory } from 'fake-indexeddb';
import { expect, it, vi } from 'vitest';
import { GoalTaskStore } from '../src/ai/goalTaskStore';
import { ScheduledTaskStore, type ScheduledNotice } from '../src/ai/scheduledTaskStore';
import { DesktopTaskNotifier, desktopTaskNotificationsEnabled, setDesktopTaskNotifications, type DesktopNotificationEnvironment } from '../src/ai/desktopTaskNotifications';
import { TaskDesktopSettings } from '../src/ai/TaskDesktopSettings';

const owner = 'account:A';
function environment() {
  const values = new Map<string, string>();
  let time = 1000, granted: NotificationPermission = 'granted', current = true, pending: Promise<unknown> = Promise.resolve();
  const show = vi.fn();
  const env: DesktopNotificationEnvironment = {
    storage: { getItem: key => values.get(key) ?? null, setItem: (key, value) => { values.set(key, value); } },
    permission: () => granted, requestPermission: vi.fn(async () => granted), show,
    withLock: async (_name, work) => {
      const next = pending.then(work); pending = next.catch(() => {}); return next;
    },
    now: () => time, isCurrent: () => current,
  };
  return { env, show, advance: (ms: number) => { time += ms; }, setPermission: (value: NotificationPermission) => { granted = value; },
    setCurrent: (value: boolean) => { current = value; } };
}
async function completeGoal(store: GoalTaskStore, id: string, now: number) {
  await store.create({ id, owner, goal: '这段私人目标不应显示在系统通知', criteria: '', mode: 'custom', modelIdentity: 'model',
    maxTurns: 2, maxCalls: 4, maxMinutes: 10 }, now);
  await store.claimNext(owner, now + 1, `run-${id}`);
  await store.reserveCall(owner, id, `run-${id}`, now + 2, 'work');
  await store.appendAnswer(owner, id, `run-${id}`, '私人回答不应显示在系统通知', now + 3);
  await store.reserveCall(owner, id, `run-${id}`, now + 4, 'judge');
  await store.recordVerdict(owner, id, `run-${id}`, { status: 'done', reason: '完成' }, now + 5);
}

it('默认关闭；授权后只提醒新通知，多窗口不会重复且不泄露目标与回答', async () => {
  const e = environment(), goals = new GoalTaskStore(new IDBFactory(), 'desktop-goals');
  const scheduled = new ScheduledTaskStore(new IDBFactory(), 'desktop-scheduled');
  const a = new DesktopTaskNotifier(owner, scheduled, goals, e.env), b = new DesktopTaskNotifier(owner, scheduled, goals, e.env);
  await completeGoal(goals, 'old', 500);
  await a.scan(); expect(e.show).not.toHaveBeenCalled();
  expect(await setDesktopTaskNotifications(owner, true, e.env)).toBe(true);
  await a.scan(); expect(e.show).not.toHaveBeenCalled();
  await completeGoal(goals, 'new', 1100);
  await Promise.all([a.scan(), b.scan()]);
  expect(e.show).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(e.show.mock.calls)).not.toContain('私人');
  await a.scan(); expect(e.show).toHaveBeenCalledTimes(1);
  await setDesktopTaskNotifications(owner, false, e.env);
  e.advance(11_000); await completeGoal(goals, 'later', 12_000); await a.scan();
  expect(e.show).toHaveBeenCalledTimes(1);
});

it('权限拒绝或账号切换后不显示系统通知', async () => {
  const e = environment(), goals = new GoalTaskStore(new IDBFactory(), 'desktop-owner');
  const scheduled = new ScheduledTaskStore(new IDBFactory(), 'desktop-owner-scheduled');
  e.setPermission('denied');
  expect(await setDesktopTaskNotifications(owner, true, e.env)).toBe(false);
  e.setPermission('granted'); await setDesktopTaskNotifications(owner, true, e.env);
  await completeGoal(goals, 'a', 1100);
  e.setCurrent(false);
  await new DesktopTaskNotifier(owner, scheduled, goals, e.env).scan();
  expect(e.show).not.toHaveBeenCalled();
});

it('设置开关只在用户操作时请求权限，拒绝时保持关闭', async () => {
  const e = environment(); e.setPermission('default');
  vi.mocked(e.env.requestPermission).mockResolvedValue('denied');
  render(<TaskDesktopSettings owner={owner} environment={e.env} />);
  expect(e.env.requestPermission).not.toHaveBeenCalled();
  const control = screen.getByRole('checkbox', { name: '系统通知' });
  fireEvent.click(control);
  expect(await screen.findByText('浏览器未授予系统通知权限。')).toBeVisible();
  await waitFor(() => expect(control).not.toBeChecked());
});

it('允许后可主动发送测试通知，真正的新任务事件会触发一次提醒', async () => {
  const e = environment(), goals = new GoalTaskStore(new IDBFactory(), 'desktop-events');
  const scheduled = new ScheduledTaskStore(new IDBFactory(), 'desktop-events-scheduled');
  e.setPermission('default');
  vi.mocked(e.env.requestPermission).mockImplementation(async () => { e.setPermission('granted'); return 'granted'; });
  const notifier = new DesktopTaskNotifier(owner, scheduled, goals, e.env); notifier.start();
  render(<TaskDesktopSettings owner={owner} environment={e.env} />);
  fireEvent.click(screen.getByRole('checkbox', { name: '系统通知' }));
  await waitFor(() => expect(screen.getByRole('checkbox', { name: '系统通知' })).toBeChecked());
  fireEvent.click(screen.getByRole('button', { name: '测试通知' }));
  await waitFor(() => expect(e.show).toHaveBeenCalledTimes(1));
  await completeGoal(goals, 'event', 1100);
  await waitFor(() => expect(e.show).toHaveBeenCalledTimes(2));
  notifier.stop();
});

it('权限弹窗期间切换账号不会替旧账号开启通知', async () => {
  const e = environment(); e.setPermission('default');
  let answer!: (value: NotificationPermission) => void;
  vi.mocked(e.env.requestPermission).mockImplementation(() => new Promise(resolve => { answer = resolve; }));
  const view = render(<TaskDesktopSettings owner={owner} environment={e.env} />);
  fireEvent.click(screen.getByRole('checkbox', { name: '系统通知' }));
  view.rerender(<TaskDesktopSettings owner="account:B" environment={e.env} />);
  e.setPermission('granted'); answer('granted');
  await waitFor(() => expect(screen.getByRole('checkbox', { name: '系统通知' })).not.toBeChecked());
  expect(desktopTaskNotificationsEnabled(owner, e.env)).toBe(false);
  expect(desktopTaskNotificationsEnabled('account:B', e.env)).toBe(false);
});

it('一分钟最多显示六条系统通知，超出部分仍保留在任务中心', async () => {
  const e = environment(); await setDesktopTaskNotifications(owner, true, e.env);
  const rows: ScheduledNotice[] = Array.from({ length: 7 }, (_, index) => ({ id: `notice-${index}`, owner,
    taskId: `task-${index}`, title: '私人标题', body: '私人结果', level: 'success', createdAt: 1100, read: false }));
  const scheduled = { listNotices: async () => rows }, goals = { listNotices: async () => [] };
  const notifier = new DesktopTaskNotifier(owner, scheduled, goals, e.env);
  await notifier.scan(); expect(e.show).toHaveBeenCalledTimes(6);
  e.advance(61_000); await notifier.scan(); expect(e.show).toHaveBeenCalledTimes(6);
  expect(rows).toHaveLength(7);
});
