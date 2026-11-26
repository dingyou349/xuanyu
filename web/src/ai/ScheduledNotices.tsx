import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '../components/ui/button';
import { XQToastNotice } from '../components/xq-ui/XQToast';
import { SCHEDULED_TASK_CHANNEL, SCHEDULED_TASK_EVENT, type ScheduledNotice, type ScheduledTaskStore } from './scheduledTaskStore';
import { GOAL_TASK_CHANNEL, GOAL_TASK_EVENT, type GoalTaskStore } from './goalTaskStore';
import { TaskDesktopSettings } from './TaskDesktopSettings';

interface Props {
  owner: string;
  store: ScheduledTaskStore;
  goalStore?: GoalTaskStore;
  isCurrent?: () => boolean;
}

type NoticeRow = ScheduledNotice & { source: 'scheduled' | 'goal' };
/** Task notices are stored on this device and scoped to the active account. */
export function ScheduledNotices({ owner, store, goalStore, isCurrent }: Props) {
  const [data, setData] = useState<{ owner: string; rows: NoticeRow[]; unavailable: boolean } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const alive = useRef(true), revision = useRef(0), inFlight = useRef<object | null>(null);
  const refresh = useCallback(async () => {
    const version = ++revision.current;
    try {
      const [scheduled, goals] = await Promise.allSettled([store.listNotices(owner), goalStore?.listNotices(owner) ?? Promise.resolve([])]);
      if (alive.current && (!isCurrent || isCurrent()) && version === revision.current) {
        setData(previous => {
          const oldRows = previous?.owner === owner ? previous.rows : [];
          const rows: NoticeRow[] = [
            ...(scheduled.status === 'fulfilled' ? scheduled.value.map(item => ({ ...item, source: 'scheduled' as const })) : oldRows.filter(item => item.source === 'scheduled')),
            ...(goals.status === 'fulfilled' ? goals.value.map(item => ({ ...item, source: 'goal' as const })) : oldRows.filter(item => item.source === 'goal')),
          ].sort((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id));
          return { owner, rows, unavailable: scheduled.status === 'rejected' && (!goalStore || goals.status === 'rejected') };
        });
        if (scheduled.status === 'rejected' || goals.status === 'rejected') setError('无法读取部分任务通知，请检查本机存储。');
      }
    } catch {
      if (alive.current && (!isCurrent || isCurrent()) && version === revision.current)
        setError('无法读取任务通知，请检查本机存储。');
    }
  }, [owner, store, goalStore, isCurrent]);
  useEffect(() => {
    alive.current = true; inFlight.current = null; setBusy(false);
    void refresh();
    const changed = () => { void refresh(); };
    window.addEventListener(SCHEDULED_TASK_EVENT, changed);
    if (goalStore) window.addEventListener(GOAL_TASK_EVENT, changed);
    const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(SCHEDULED_TASK_CHANNEL);
    if (channel) channel.onmessage = changed;
    const goalChannel = goalStore && typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(GOAL_TASK_CHANNEL) : null;
    if (goalChannel) goalChannel.onmessage = changed;
    return () => { alive.current = false; revision.current++; window.removeEventListener(SCHEDULED_TASK_EVENT, changed);
      window.removeEventListener(GOAL_TASK_EVENT, changed); channel?.close(); goalChannel?.close(); };
  }, [refresh, goalStore]);

  async function markRead(row: NoticeRow | 'all') {
    if (inFlight.current || !alive.current || (isCurrent && !isCurrent())) return;
    const flight = {}; inFlight.current = flight;
    setBusy(true);
    try {
      if (row === 'all') await Promise.all([store.markNoticeRead(owner, 'all'), goalStore?.markNoticeRead(owner, 'all')]);
      else if (row.source === 'goal') await goalStore?.markNoticeRead(owner, row.id);
      else await store.markNoticeRead(owner, row.id);
      if (inFlight.current !== flight || !alive.current || (isCurrent && !isCurrent())) return;
      await refresh();
    }
    catch { if (inFlight.current === flight && alive.current && (!isCurrent || isCurrent())) setError('通知状态保存失败，请重试。'); }
    finally { if (inFlight.current === flight) { inFlight.current = null; if (alive.current && (!isCurrent || isCurrent())) setBusy(false); } }
  }

  const rows = data?.owner === owner ? data.rows : [];
  const unread = rows.filter(row => !row.read).length;
  return <section aria-label="通知" className="ai-task-notices">
    <XQToastNotice message={error} tone="danger" onConsumed={() => setError('')} />
    <div className="ai-task-heading"><h3>通知 {unread > 0 && <small>{unread} 条未读</small>}</h3>
      {unread > 0 && <Button unstyled type="button" disabled={busy} onClick={() => void markRead('all')}>全部已读</Button>}
    </div>
    <p className="ai-side-hint">任务通知保存在当前设备。</p>
    <TaskDesktopSettings owner={owner} isCurrent={isCurrent} />
    {!data || data.owner !== owner ? <p className="ai-side-hint">正在读取通知…</p>
      : !rows.length ? <p className="ai-side-hint">{data.unavailable ? '通知暂不可用。' : '暂无通知。'}</p>
      : rows.slice(0, 50).map(row => <article className={`ai-task-notice${row.read ? ' is-read' : ''}`} key={`${row.source}:${row.id}`}>
        <div><strong>{row.title}</strong><small>{new Date(row.createdAt).toLocaleString()}</small>
          {row.body && <p>{row.body}</p>}</div>
        {!row.read && <Button unstyled type="button" disabled={busy} aria-label={`标记${row.title}为已读`}
          onClick={() => void markRead(row)}>已读</Button>}
      </article>)}
  </section>;
}
