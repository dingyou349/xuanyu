import { useEffect, useState } from 'react';
import { getSession, isSessionCurrent } from '../api';
import { scheduledOwner } from './scheduledTaskRuntime';
import { SCHEDULED_TASK_CHANNEL_SPEC, type ScheduledTaskStore } from './scheduledTaskStore';
import { GOAL_TASK_CHANNEL_SPEC, type GoalTaskStore } from './goalTaskStore';
import { subscribeTaskChannels } from './taskStoreBase';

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
    const unsubscribe = subscribeTaskChannels(
      goalStore ? [SCHEDULED_TASK_CHANNEL_SPEC, GOAL_TASK_CHANNEL_SPEC] : [SCHEDULED_TASK_CHANNEL_SPEC],
      changed,
    );
    return () => { active = false; revision++; unsubscribe(); };
  }, [store, owner, generation, goalStore]);
  return value.owner === owner ? value.scheduled + value.goals : 0;
}
