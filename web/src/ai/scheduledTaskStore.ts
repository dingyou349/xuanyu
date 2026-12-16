import { computeNextRun, decideMissed, normalizeSchedule, readTaskTrigger, type MissedPolicy, type ScheduledTrigger, type TaskSchedule, type TaskTrigger } from './taskSchedule';
import type { ScheduledKind } from './scheduledSky';
import { validScheduledSourceSelection } from './scheduledSourceKey';
import { isCurrentCustomModelIdentity, isLegacyCustomModelIdentity, LEGACY_TASK_MODEL_MESSAGE } from './taskModelIdentity';
import { putAndPruneTaskNotice, TaskIdbStoreBase, validTaskOwner, type TaskChannelSpec, type TaskNotice } from './taskStoreBase';

const SCHEDULED_TASK_EVENT = 'xuanyu:scheduled-tasks-changed';
const SCHEDULED_TASK_CHANNEL = 'xuanyu-ai-scheduled-tasks-v1';
export const SCHEDULED_TASK_CHANNEL_SPEC: TaskChannelSpec = { event: SCHEDULED_TASK_EVENT, channel: SCHEDULED_TASK_CHANNEL };
export const TASK_TICK_MS = 60_000;
export const TASK_LEASE_MS = 120_000;

export interface NewScheduledTask {
  id: string; owner: string; title: string; prompt: string; kind?: ScheduledKind; daysAhead?: number;
  sourceKey?: string; techniqueKeys?: string[]; schedule: TaskSchedule; missedPolicy: MissedPolicy;
  notify: boolean; mode: 'server' | 'custom' | 'local';
  /** Hash of the selected connection and model; no credential is copied into the task. */
  modelIdentity: string;
}
export interface ScheduledTask extends NewScheduledTask {
  status: 'scheduled' | 'running' | 'paused' | 'interrupted' | 'done' | 'failed' | 'cancelled';
  nextAt: number | null; createdAt: number; updatedAt: number; lastRunAt?: number; runId?: string; leaseUntil?: number;
  /** Explicitly requested executions take precedence over ordinary due work. */
  runRequestedAt?: number;
  result?: { ok: boolean; text: string; at: number; skipped?: boolean; question?: string };
}
interface Meta { owner: string; enabled: boolean; lastTickAt?: number }
export type ScheduledNotice = TaskNotice;

function interruptExpired(task: ScheduledTask, now: number): boolean {
  if (Number.isFinite(task.leaseUntil) && task.leaseUntil! > now) return false;
  task.status = 'interrupted'; task.updatedAt = now; delete task.runId; delete task.leaseUntil;
  return true;
}
function validTask(task: ScheduledTask): boolean {
  return !!task && typeof task.id === 'string' && task.id.length > 0 && validTaskOwner(task.owner)
    && typeof task.title === 'string' && typeof task.prompt === 'string' && (!task.kind || ['custom-prompt', 'daily-brief', 'monthly-fortune', 'zeri-reminder'].includes(task.kind)) && !!normalizeSchedule(task.schedule)
    && (task.missedPolicy === 'skip' || task.missedPolicy === 'catch-up')
    && validScheduledSourceSelection(task.sourceKey, task.techniqueKeys)
    && (task.kind === 'zeri-reminder'
      ? !task.sourceKey && task.mode === 'local' && Number.isInteger(task.daysAhead) && task.daysAhead! >= 1 && task.daysAhead! <= 30
      : task.mode === 'server' || task.mode === 'custom') && typeof task.modelIdentity === 'string'
    && typeof task.nextAt === 'number' && Number.isFinite(task.nextAt);
}

/** Task claims and transitions are committed in a single IndexedDB transaction across tabs. */
export class ScheduledTaskStore extends TaskIdbStoreBase<ScheduledTask> {
  constructor(factory: IDBFactory = globalThis.indexedDB, database = 'xuanyu-ai-scheduled-tasks-v1') {
    super(factory, database, {
      version: 2, stores: [{ name: 'tasks', keyPath: 'id' }, { name: 'meta', keyPath: 'owner' }, { name: 'notices', keyPath: 'id' }],
      openError: '任务存储无法打开', blockedError: '任务存储正在被其他窗口升级',
      abortError: '任务存储事务已中止', channelSpec: SCHEDULED_TASK_CHANNEL_SPEC, defaultDetail: 'changed',
    });
  }

  async create(input: NewScheduledTask, now = Date.now()): Promise<ScheduledTask> {
    const schedule = normalizeSchedule(input.schedule), nextAt = computeNextRun(schedule, now);
    if (!validTaskOwner(input.owner) || !/^[A-Za-z0-9_-]{1,128}$/.test(input.id) || !input.title.trim() || input.title.length > 80
      || ((input.kind === undefined || input.kind === 'custom-prompt') && !input.prompt.trim()) || input.prompt.length > 2000 || !schedule || (nextAt === null && schedule.type !== 'event')
      || (input.kind !== undefined && !['custom-prompt', 'daily-brief', 'monthly-fortune', 'zeri-reminder'].includes(input.kind))
      || (input.kind === 'zeri-reminder' && (!Number.isInteger(input.daysAhead) || input.daysAhead! < 1 || input.daysAhead! > 30 || input.mode !== 'local'))
      || !validScheduledSourceSelection(input.sourceKey, input.techniqueKeys) || (input.kind === 'zeri-reminder' && Boolean(input.sourceKey))
      || (input.kind !== 'zeri-reminder' && input.mode === 'local')
      || !['skip', 'catch-up'].includes(input.missedPolicy) || !['server', 'custom', 'local'].includes(input.mode)
      || !input.modelIdentity || input.modelIdentity.length > 256 || typeof input.notify !== 'boolean') throw Error('定时任务内容或排期无效');
    const task: ScheduledTask = { ...input, title: input.title.trim(), prompt: input.prompt.trim(), schedule, nextAt, status: 'scheduled', createdAt: now, updatedAt: now,
      ...(schedule.type === 'event' ? { missedPolicy: 'skip' } : {}) };
    await this.transact<void>(['tasks'], 'readwrite', tx => { tx.objectStore('tasks').add(task); });
    this.announce(); return task;
  }

  async isEnabled(owner: string): Promise<boolean> {
    if (!validTaskOwner(owner)) return false;
    return this.transact<boolean>(['meta'], 'readonly', (tx, set) => {
      const request = tx.objectStore('meta').get(owner);
      request.onsuccess = () => set(request.result?.enabled === true);
    });
  }

  async setEnabled(owner: string, enabled: boolean, now = Date.now()): Promise<void> {
    if (!validTaskOwner(owner)) throw Error('任务所属账号无效');
    await this.transact<void>(['tasks', 'meta'], 'readwrite', tx => {
      const meta = tx.objectStore('meta');
      const request = meta.get(owner);
      request.onsuccess = () => {
        const old = request.result as Meta | undefined;
        meta.put({ owner, enabled, ...(typeof old?.lastTickAt === 'number' ? { lastTickAt: old.lastTickAt } : {}) });
        if (enabled) return;
        const tasks = tx.objectStore('tasks'), all = tasks.getAll();
        all.onsuccess = () => (all.result as ScheduledTask[]).forEach(task => {
          if (task?.owner !== owner) return;
          if (task.status === 'running') {
            task.status = 'interrupted'; task.updatedAt = now; delete task.runId; delete task.leaseUntil; tasks.put(task);
          } else if (task.schedule?.type === 'event' && task.status === 'scheduled' && task.nextAt !== null) {
            task.nextAt = null; task.updatedAt = now; delete task.runRequestedAt; tasks.put(task);
          }
        });
      };
    });
    this.announce();
  }

  async queueEvent(owner: string, input: ScheduledTrigger | TaskTrigger, now = Date.now(), isCurrent = () => true): Promise<number> {
    const event = readTaskTrigger(typeof input === 'string' ? { trigger: input } : input);
    if (!event || !validTaskOwner(owner) || !Number.isFinite(now) || !isCurrent()) return 0;
    const count = await this.transact<number>(['tasks', 'meta'], 'readwrite', (tx, set) => {
      set(0);
      const meta = tx.objectStore('meta').get(owner);
      meta.onsuccess = () => {
        if (meta.result?.enabled !== true || !isCurrent()) return;
        const tasks = tx.objectStore('tasks'), all = tasks.getAll();
        all.onsuccess = () => {
          if (!isCurrent()) return;
          let queued = 0;
          for (const task of all.result as ScheduledTask[]) {
            if (task?.owner !== owner || task.status !== 'scheduled' || task.schedule?.type !== 'event' ||
              task.schedule.event !== event.trigger || (task.schedule.recordType &&
                (event.trigger !== 'record-saved' || event.recordType !== task.schedule.recordType)) ||
              task.nextAt !== null || (task.lastRunAt !== undefined && now - task.lastRunAt < TASK_TICK_MS)) continue;
            task.nextAt = now;
            task.updatedAt = now;
            tasks.put(task);
            queued++;
          }
          set(queued);
        };
      };
    });
    if (count) this.announce('run-now');
    return count;
  }

  async claimDue(owner: string, now: number, runId: string): Promise<ScheduledTask | null> {
    if (!validTaskOwner(owner) || !Number.isFinite(now) || !runId) return null;
    const result = await this.transact<ScheduledTask | null>(['tasks', 'meta', 'notices'], 'readwrite', (tx, set) => {
      set(null);
      const metaStore = tx.objectStore('meta'), metaRequest = metaStore.get(owner);
      metaRequest.onsuccess = () => {
        const meta = metaRequest.result as Meta | undefined;
        if (meta?.enabled !== true) return;
        const lastTick = typeof meta.lastTickAt === 'number' && meta.lastTickAt <= now ? meta.lastTickAt : null;
        metaStore.put({ ...meta, lastTickAt: now });
        const tasks = tx.objectStore('tasks'), all = tasks.getAll();
        all.onsuccess = () => {
          const owned = (all.result as ScheduledTask[]).filter(task => task?.owner === owner);
          let expired = false;
          for (const task of owned) if (task.status === 'running' && interruptExpired(task, now)) {
            tasks.put(task); expired = true;
          }
          // Do not start another request on the reconciliation tick.
          if (expired || owned.some(task => task.status === 'running')) return;
          const due = owned.filter(task => task.status === 'scheduled' && validTask(task) && task.nextAt! <= now)
            .sort((a, b) => Number(Number.isFinite(b.runRequestedAt)) - Number(Number.isFinite(a.runRequestedAt)) || a.nextAt! - b.nextAt!);
          for (const task of due) {
            const decision = Number.isFinite(task.runRequestedAt) ? 'run' : decideMissed(task.nextAt!, now, lastTick, TASK_TICK_MS, task.missedPolicy);
            if (decision === 'skip') {
              const next = computeNextRun(task.schedule, now);
              task.nextAt = next; task.status = next === null && task.schedule.type !== 'event' ? 'done' : 'scheduled'; task.updatedAt = now;
              task.result = { ok: true, skipped: true, text: '错过时按设置跳过。', at: now }; tasks.put(task);
              continue;
            }
            if (isLegacyCustomModelIdentity(task.mode, task.modelIdentity)) {
              task.status = 'interrupted'; task.updatedAt = now; delete task.runRequestedAt; tasks.put(task);
              if (task.notify) putAndPruneTaskNotice(tx.objectStore('notices'), {
                id: JSON.stringify([task.id, 'legacy-model-v1']), owner, taskId: task.id,
                title: `定时任务已中断：${task.title}`, body: LEGACY_TASK_MODEL_MESSAGE, level: 'warning', createdAt: now, read: false,
              });
              continue;
            }
            task.status = 'running'; task.updatedAt = now; task.lastRunAt = now; task.runId = runId; task.leaseUntil = now + TASK_LEASE_MS; delete task.runRequestedAt;
            tasks.put(task); set(task); return;
          }
        };
      };
    });
    this.announce(); return result;
  }

  async heartbeat(owner: string, id: string, runId: string, now = Date.now()): Promise<boolean> {
    if (!Number.isFinite(now)) return false;
    let expired = false;
    const renewed = await this.transact<boolean>(['tasks', 'meta'], 'readwrite', (tx, set) => {
      set(false);
      const meta = tx.objectStore('meta').get(owner);
      meta.onsuccess = () => {
        if (meta.result?.enabled !== true) return;
        const tasks = tx.objectStore('tasks'), request = tasks.get(id);
        request.onsuccess = () => {
          const task = request.result as ScheduledTask | undefined;
          if (!task || task.owner !== owner || task.status !== 'running' || task.runId !== runId) return;
          if (interruptExpired(task, now)) { tasks.put(task); expired = true; return; }
          task.leaseUntil = now + TASK_LEASE_MS; tasks.put(task);
          tx.objectStore('meta').put({ ...meta.result, lastTickAt: now });
          set(true);
        };
      };
    });
    if (expired) this.announce();
    return renewed;
  }

  async finish(owner: string, id: string, runId: string, result: { ok: boolean; text: string; question?: string }, now = Date.now()): Promise<boolean> {
    if (!Number.isFinite(now)) return false;
    let expired = false;
    const changed = await this.transact<boolean>(['tasks', 'notices'], 'readwrite', (tx, set) => {
      set(false);
      const tasks = tx.objectStore('tasks'), request = tasks.get(id);
      request.onsuccess = () => {
        const task = request.result as ScheduledTask | undefined;
        if (!task || task.owner !== owner || task.status !== 'running' || task.runId !== runId) return;
        if (interruptExpired(task, now)) { tasks.put(task); expired = true; return; }
        const next = computeNextRun(task.schedule, now);
        task.nextAt = next; task.status = next !== null || task.schedule.type === 'event' ? 'scheduled' : (result.ok ? 'done' : 'failed'); task.updatedAt = now;
        task.result = { ok: result.ok, text: String(result.text || '').slice(0, 24000), at: now,
          ...(typeof result.question === 'string' ? { question: result.question.slice(0, 12000) } : {}) };
        if (task.notify) putAndPruneTaskNotice(tx.objectStore('notices'), {
          id: JSON.stringify([id, runId]), owner, taskId: id, title: `定时任务${result.ok ? '完成' : '失败'}：${task.title}`,
          body: task.result.text.slice(0, 200), level: result.ok ? 'success' : 'warning', createdAt: now, read: false,
        });
        delete task.runId; delete task.leaseUntil; tasks.put(task); set(true);
      };
    });
    if (changed || expired) this.announce(); return changed;
  }

  async cancel(owner: string, id: string, now = Date.now()): Promise<boolean> {
    return this.transitionTask(owner, id, task => {
      if (!['scheduled', 'running', 'paused', 'interrupted'].includes(task.status)) return false;
      task.status = 'cancelled'; task.updatedAt = now; delete task.runId; delete task.leaseUntil; delete task.runRequestedAt; return true;
    });
  }

  async interrupt(owner: string, id: string, runId: string, now = Date.now()): Promise<boolean> {
    return this.transitionTask(owner, id, task => {
      if (task.status !== 'running' || task.runId !== runId) return false;
      task.status = 'interrupted'; task.updatedAt = now; delete task.runId; delete task.leaseUntil; return true;
    });
  }

  async pause(owner: string, id: string, now = Date.now()): Promise<boolean> {
    return this.transitionTask(owner, id, task => {
      if (task.status !== 'scheduled') return false;
      task.status = 'paused'; task.updatedAt = now; delete task.runRequestedAt;
      if (task.schedule.type === 'event') task.nextAt = null;
      return true;
    });
  }

  async requestRunNow(owner: string, id: string, now = Date.now()): Promise<boolean> {
    const changed = await this.transact<boolean>(['tasks', 'meta'], 'readwrite', (tx, set) => {
      set(false);
      const meta = tx.objectStore('meta').get(owner);
      meta.onsuccess = () => {
        if (meta.result?.enabled !== true) return;
        const tasks = tx.objectStore('tasks'), all = tasks.getAll();
        all.onsuccess = () => {
          const owned = (all.result as ScheduledTask[]).filter(task => task?.owner === owner);
          if (owned.some(task => task.status === 'running')) return;
          const task = owned.find(item => item.id === id && item.status === 'scheduled');
          if (!task || isLegacyCustomModelIdentity(task.mode, task.modelIdentity)) return;
          task.nextAt = now; task.runRequestedAt = now; task.updatedAt = now; tasks.put(task); set(true);
        };
      };
    });
    if (changed) this.announce('run-now');
    return changed;
  }

  async resume(owner: string, id: string, retryInterrupted = false, now = Date.now()): Promise<boolean> {
    const changed = await this.transitionTask(owner, id, task => {
      if (isLegacyCustomModelIdentity(task.mode, task.modelIdentity) || (task.status !== 'paused' && !(retryInterrupted && task.status === 'interrupted'))) return false;
      const next = task.status === 'interrupted' ? now : computeNextRun(task.schedule, now);
      if (task.status === 'interrupted') task.runRequestedAt = now;
      task.nextAt = next; task.updatedAt = now;
      if (next === null && task.schedule.type !== 'event') { task.status = 'done'; task.result = { ok: true, skipped: true, text: '暂停时排期已过。', at: now }; }
      else task.status = 'scheduled';
      return true;
    });
    if (changed && retryInterrupted) this.announce('run-now');
    return changed;
  }

  /** Reconfirm an old snapshot without running the task or replacing its results. */
  async confirmLegacyModel(owner: string, id: string, previous: string, current: string, now = Date.now()): Promise<boolean> {
    if (!isLegacyCustomModelIdentity('custom', previous) || !isCurrentCustomModelIdentity(current)) return false;
    return this.transitionTask(owner, id, task => {
      if (task.mode !== 'custom' || task.modelIdentity !== previous || !['scheduled', 'paused', 'interrupted', 'failed'].includes(task.status)) return false;
      task.modelIdentity = current; task.updatedAt = now;
      if (task.status === 'scheduled') { task.status = 'paused'; delete task.runRequestedAt; }
      else if (task.status === 'failed') task.status = 'interrupted';
      return true;
    });
  }
}

export const scheduledTaskStore = new ScheduledTaskStore();
