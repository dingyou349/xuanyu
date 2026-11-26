import { useEffect, useState } from 'react';
import { getSession, isSessionCurrent } from '../api';
import { scheduledOwner } from './scheduledTaskRuntime';
import { SCHEDULED_TASK_CHANNEL, SCHEDULED_TASK_EVENT, type ScheduledTaskStore } from './scheduledTaskStore';
import { GOAL_TASK_CHANNEL, GOAL_TASK_EVENT, type GoalTaskStore } from './goalTaskStore';

export function useScheduledNoticeCount(store: ScheduledTaskStore, owner: string, generation?: number, goalStore?: GoalTaskStore): number {
  const [value, setValue] = useState({ owner, scheduled: 0, goals: 0 });
  useEffect(() => {
    let active = true, revision = 0;
    const refresh = async () => {
      const version = ++revision;
      try {
        const [scheduled, goals] = await Promise.allSettled([store.listNotices(owner), goalStore?.listNotices(owner) ?? Promise.resolve([])]);
        if (active && version === revision && (generation === undefined ||
          (isSessionCurrent(generation) && scheduledOwner(getSession()) === owner)))
          setValue(previous => ({ owner,
            scheduled: scheduled.status === 'fulfilled' ? scheduled.value.filter(row => !row.read).length : previous.owner === owner ? previous.scheduled : 0,
            goals: goals.status === 'fulfilled' ? goals.value.filter(row => !row.read).length : previous.owner === owner ? previous.goals : 0,
          }));
      } catch { /* The task center reports storage errors when opened. */ }
    };
    const changed = () => { void refresh(); };
    changed();
    window.addEventListener(SCHEDULED_TASK_EVENT, changed);
    if (goalStore) window.addEventListener(GOAL_TASK_EVENT, changed);
    const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(SCHEDULED_TASK_CHANNEL);
    if (channel) channel.onmessage = changed;
    const goalChannel = goalStore && typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(GOAL_TASK_CHANNEL) : null;
    if (goalChannel) goalChannel.onmessage = changed;
    return () => { active = false; revision++; window.removeEventListener(SCHEDULED_TASK_EVENT, changed);
      window.removeEventListener(GOAL_TASK_EVENT, changed); channel?.close(); goalChannel?.close(); };
  }, [store, owner, generation, goalStore]);
  return value.owner === owner ? value.scheduled + value.goals : 0;
}
