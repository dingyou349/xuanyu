import { computeNextRun, decideMissed, normalizeSchedule, type MissedPolicy, type TaskSchedule } from './taskSchedule';
import type { ScheduledKind } from './scheduledSky';
import { validScheduledSourceSelection } from './scheduledSourceKey';
import { isCurrentCustomModelIdentity, isLegacyCustomModelIdentity, LEGACY_TASK_MODEL_MESSAGE } from './taskModelIdentity';

export const SCHEDULED_TASK_EVENT = 'horosa:scheduled-tasks-changed';
export const SCHEDULED_TASK_CHANNEL = 'horosa-ai-scheduled-tasks-v1';
export const TASK_TICK_MS = 60_000;
export const TASK_LEASE_MS = 120_000;

export interface NewScheduledTask {
  id: string;
  owner: string;
  title: string;
  prompt: string;
  kind?: ScheduledKind;
  daysAhead?: number;
  sourceKey?: string;
  techniqueKeys?: string[];
  schedule: TaskSchedule;
  missedPolicy: MissedPolicy;
  notify: boolean;
  mode: 'server' | 'custom' | 'local';
  /** Hash of the selected connection and model; no credential is copied into the task. */
  modelIdentity: string;
}
export interface ScheduledTask extends NewScheduledTask {
  status: 'scheduled' | 'running' | 'paused' | 'interrupted' | 'done' | 'failed' | 'cancelled';
  nextAt: number | null;
  createdAt: number;
  updatedAt: number;
  lastRunAt?: number;
  runId?: string;
  leaseUntil?: number;
  /** Explicitly requested executions take precedence over ordinary due work. */
  runRequestedAt?: number;
  result?: { ok: boolean; text: string; at: number; skipped?: boolean; question?: string };
}
interface Meta { owner: string; enabled: boolean; lastTickAt?: number }
export interface ScheduledNotice {
  id: string;
  owner: string;
  taskId: string;
  title: string;
  body: string;
  level: 'success' | 'warning';
  createdAt: number;
  read: boolean;
}
const NOTICE_LIMIT = 500;

function announce(runNow = false) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(SCHEDULED_TASK_EVENT, { detail: runNow ? 'run-now' : 'changed' }));
  if (typeof BroadcastChannel !== 'undefined') {
    const channel = new BroadcastChannel(SCHEDULED_TASK_CHANNEL);
    channel.postMessage(runNow ? 'run-now' : 'changed'); channel.close();
  }
}
function validOwner(owner: string): boolean { return typeof owner === 'string' && owner.length > 0 && owner.length <= 256; }
function interruptExpired(task: ScheduledTask, now: number): boolean {
  if (Number.isFinite(task.leaseUntil) && task.leaseUntil! > now) return false;
  task.status = 'interrupted'; task.updatedAt = now; delete task.runId; delete task.leaseUntil;
  return true;
}
function validTask(task: ScheduledTask): boolean {
  return !!task && typeof task.id === 'string' && task.id.length > 0 && validOwner(task.owner)
    && typeof task.title === 'string' && typeof task.prompt === 'string' && (!task.kind || ['custom-prompt', 'daily-brief', 'monthly-fortune', 'zeri-reminder'].includes(task.kind)) && !!normalizeSchedule(task.schedule)
    && (task.missedPolicy === 'skip' || task.missedPolicy === 'catch-up')
    && validScheduledSourceSelection(task.sourceKey, task.techniqueKeys)
    && (task.kind === 'zeri-reminder'
      ? !task.sourceKey && task.mode === 'local' && Number.isInteger(task.daysAhead) && task.daysAhead! >= 1 && task.daysAhead! <= 30
      : task.mode === 'server' || task.mode === 'custom') && typeof task.modelIdentity === 'string'
    && typeof task.nextAt === 'number' && Number.isFinite(task.nextAt);
}

/** Task claims and transitions are committed in a single IndexedDB transaction across tabs. */
export class ScheduledTaskStore {
  private opened: Promise<IDBDatabase> | null = null;
  constructor(private readonly factory: IDBFactory = globalThis.indexedDB, private readonly database = 'horosa-ai-scheduled-tasks-v1') {}

  private open(): Promise<IDBDatabase> {
    if (this.opened) return this.opened;
    this.opened = new Promise<IDBDatabase>((resolve, reject) => {
      if (!this.factory) { reject(Error('浏览器存储不可用')); return; }
      const request = this.factory.open(this.database, 2);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('tasks')) db.createObjectStore('tasks', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'owner' });
        if (!db.objectStoreNames.contains('notices')) db.createObjectStore('notices', { keyPath: 'id' });
      };
      request.onsuccess = () => { request.result.onversionchange = () => { request.result.close(); this.opened = null; }; resolve(request.result); };
      request.onerror = () => reject(request.error || Error('任务存储无法打开'));
      request.onblocked = () => reject(Error('任务存储正在被其他窗口升级'));
    }).catch(error => { this.opened = null; throw error; });
    return this.opened;
  }

  private async transact<T>(stores: string[], mode: IDBTransactionMode, action: (transaction: IDBTransaction, setResult: (value: T) => void) => void): Promise<T> {
    const db = await this.open();
    return new Promise<T>((resolve, reject) => {
      let result: T;
      const tx = db.transaction(stores, mode);
      tx.oncomplete = () => resolve(result!);
      tx.onabort = () => reject(tx.error || Error('任务存储事务已中止'));
      tx.onerror = () => { /* onabort carries the transaction failure */ };
      try { action(tx, value => { result = value; }); }
      catch (error) { try { tx.abort(); } catch { /* already inactive */ } reject(error); }
    });
  }

  async create(input: NewScheduledTask, now = Date.now()): Promise<ScheduledTask> {
    const schedule = normalizeSchedule(input.schedule), nextAt = computeNextRun(schedule, now);
    if (!validOwner(input.owner) || !/^[A-Za-z0-9_-]{1,128}$/.test(input.id) || !input.title.trim() || input.title.length > 80
      || ((input.kind === undefined || input.kind === 'custom-prompt') && !input.prompt.trim()) || input.prompt.length > 2000 || !schedule || nextAt === null
      || (input.kind !== undefined && !['custom-prompt', 'daily-brief', 'monthly-fortune', 'zeri-reminder'].includes(input.kind))
      || (input.kind === 'zeri-reminder' && (!Number.isInteger(input.daysAhead) || input.daysAhead! < 1 || input.daysAhead! > 30 || input.mode !== 'local'))
      || !validScheduledSourceSelection(input.sourceKey, input.techniqueKeys) || (input.kind === 'zeri-reminder' && Boolean(input.sourceKey))
      || (input.kind !== 'zeri-reminder' && input.mode === 'local')
      || !['skip', 'catch-up'].includes(input.missedPolicy) || !['server', 'custom', 'local'].includes(input.mode)
      || !input.modelIdentity || input.modelIdentity.length > 256 || typeof input.notify !== 'boolean') throw Error('定时任务内容或排期无效');
    const task: ScheduledTask = { ...input, title: input.title.trim(), prompt: input.prompt.trim(), schedule, nextAt, status: 'scheduled', createdAt: now, updatedAt: now };
    await this.transact<void>(['tasks'], 'readwrite', tx => { tx.objectStore('tasks').add(task); });
    announce(); return task;
  }

  async list(owner: string): Promise<ScheduledTask[]> {
    if (!validOwner(owner)) return [];
    return this.transact<ScheduledTask[]>(['tasks'], 'readonly', (tx, set) => {
      const request = tx.objectStore('tasks').getAll();
      request.onsuccess = () => set((request.result as ScheduledTask[]).filter(task => task?.owner === owner)
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)));
    });
  }

  async isEnabled(owner: string): Promise<boolean> {
    if (!validOwner(owner)) return false;
    return this.transact<boolean>(['meta'], 'readonly', (tx, set) => {
      const request = tx.objectStore('meta').get(owner);
      request.onsuccess = () => set(request.result?.enabled === true);
    });
  }

  async setEnabled(owner: string, enabled: boolean, now = Date.now()): Promise<void> {
    if (!validOwner(owner)) throw Error('任务所属账号无效');
    await this.transact<void>(['tasks', 'meta'], 'readwrite', tx => {
      const meta = tx.objectStore('meta');
      const request = meta.get(owner);
      request.onsuccess = () => {
        const old = request.result as Meta | undefined;
        meta.put({ owner, enabled, ...(typeof old?.lastTickAt === 'number' ? { lastTickAt: old.lastTickAt } : {}) });
        if (enabled) return;
        const tasks = tx.objectStore('tasks'), all = tasks.getAll();
        all.onsuccess = () => (all.result as ScheduledTask[]).forEach(task => {
          if (task?.owner === owner && task.status === 'running') {
            task.status = 'interrupted'; task.updatedAt = now; delete task.runId; delete task.leaseUntil; tasks.put(task);
          }
        });
      };
    });
    announce();
  }

  async claimDue(owner: string, now: number, runId: string): Promise<ScheduledTask | null> {
    if (!validOwner(owner) || !Number.isFinite(now) || !runId) return null;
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
              task.nextAt = next; task.status = next === null ? 'done' : 'scheduled'; task.updatedAt = now;
              task.result = { ok: true, skipped: true, text: '错过时按设置跳过。', at: now }; tasks.put(task);
              continue;
            }
            if (isLegacyCustomModelIdentity(task.mode, task.modelIdentity)) {
              task.status = 'interrupted'; task.updatedAt = now; delete task.runRequestedAt; tasks.put(task);
              if (task.notify) {
                const notices = tx.objectStore('notices');
                notices.put({ id: JSON.stringify([task.id, 'legacy-model-v1']), owner, taskId: task.id,
                  title: `定时任务已中断：${task.title}`, body: LEGACY_TASK_MODEL_MESSAGE, level: 'warning', createdAt: now, read: false } satisfies ScheduledNotice);
                const allNotices = notices.getAll();
                allNotices.onsuccess = () => {
                  const ownedNotices = (allNotices.result as ScheduledNotice[]).filter(item => item?.owner === owner)
                    .sort((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id));
                  for (const old of ownedNotices.slice(NOTICE_LIMIT)) notices.delete(old.id);
                };
              }
              continue;
            }
            task.status = 'running'; task.updatedAt = now; task.lastRunAt = now; task.runId = runId; task.leaseUntil = now + TASK_LEASE_MS; delete task.runRequestedAt;
            tasks.put(task); set(task); return;
          }
        };
      };
    });
    announce(); return result;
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
    if (expired) announce();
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
        task.nextAt = next; task.status = next === null ? (result.ok ? 'done' : 'failed') : 'scheduled'; task.updatedAt = now;
        task.result = { ok: result.ok, text: String(result.text || '').slice(0, 24000), at: now,
          ...(typeof result.question === 'string' ? { question: result.question.slice(0, 12000) } : {}) };
        if (task.notify) {
          const notices = tx.objectStore('notices');
          const notice: ScheduledNotice = { id: JSON.stringify([id, runId]), owner, taskId: id,
            title: `定时任务${result.ok ? '完成' : '失败'}：${task.title}`,
            body: task.result.text.slice(0, 200), level: result.ok ? 'success' : 'warning', createdAt: now, read: false };
          notices.put(notice);
          const all = notices.getAll();
          all.onsuccess = () => {
            const owned = (all.result as ScheduledNotice[]).filter(item => item?.owner === owner)
              .sort((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id));
            for (const old of owned.slice(NOTICE_LIMIT)) notices.delete(old.id);
          };
        }
        delete task.runId; delete task.leaseUntil; tasks.put(task); set(true);
      };
    });
    if (changed || expired) announce(); return changed;
  }

  async listNotices(owner: string): Promise<ScheduledNotice[]> {
    if (!validOwner(owner)) return [];
    return this.transact<ScheduledNotice[]>(['notices'], 'readonly', (tx, set) => {
      const request = tx.objectStore('notices').getAll();
      request.onsuccess = () => set((request.result as ScheduledNotice[]).filter(item => item?.owner === owner)
        .sort((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id)));
    });
  }

  async markNoticeRead(owner: string, id: string | 'all'): Promise<boolean> {
    if (!validOwner(owner)) return false;
    const changed = await this.transact<boolean>(['notices'], 'readwrite', (tx, set) => {
      set(false);
      const notices = tx.objectStore('notices'), request = id === 'all' ? notices.getAll() : notices.get(id);
      request.onsuccess = () => {
        const rows = id === 'all' ? request.result as ScheduledNotice[] : [request.result as ScheduledNotice | undefined];
        let updated = false;
        for (const notice of rows) if (notice && notice.owner === owner && !notice.read) {
          notices.put({ ...notice, read: true }); updated = true;
        }
        set(updated);
      };
    });
    if (changed) announce(); return changed;
  }

  async cancel(owner: string, id: string, now = Date.now()): Promise<boolean> {
    return this.transition(owner, id, task => {
      if (!['scheduled', 'running', 'paused', 'interrupted'].includes(task.status)) return false;
      task.status = 'cancelled'; task.updatedAt = now; delete task.runId; delete task.leaseUntil; delete task.runRequestedAt; return true;
    });
  }

  async interrupt(owner: string, id: string, runId: string, now = Date.now()): Promise<boolean> {
    return this.transition(owner, id, task => {
      if (task.status !== 'running' || task.runId !== runId) return false;
      task.status = 'interrupted'; task.updatedAt = now; delete task.runId; delete task.leaseUntil; return true;
    });
  }

  async pause(owner: string, id: string, now = Date.now()): Promise<boolean> {
    return this.transition(owner, id, task => {
      if (task.status !== 'scheduled') return false;
      task.status = 'paused'; task.updatedAt = now; delete task.runRequestedAt; return true;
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
    if (changed) announce(true);
    return changed;
  }

  async resume(owner: string, id: string, retryInterrupted = false, now = Date.now()): Promise<boolean> {
    const changed = await this.transition(owner, id, task => {
      if (isLegacyCustomModelIdentity(task.mode, task.modelIdentity) || (task.status !== 'paused' && !(retryInterrupted && task.status === 'interrupted'))) return false;
      const next = task.status === 'interrupted' ? now : computeNextRun(task.schedule, now);
      if (task.status === 'interrupted') task.runRequestedAt = now;
      task.nextAt = next; task.updatedAt = now;
      if (next === null) { task.status = 'done'; task.result = { ok: true, skipped: true, text: '暂停时排期已过。', at: now }; }
      else task.status = 'scheduled';
      return true;
    });
    if (changed && retryInterrupted) announce(true);
    return changed;
  }

  /** Reconfirm an old snapshot without running the task or replacing its results. */
  async confirmLegacyModel(owner: string, id: string, previous: string, current: string, now = Date.now()): Promise<boolean> {
    if (!isLegacyCustomModelIdentity('custom', previous) || !isCurrentCustomModelIdentity(current)) return false;
    return this.transition(owner, id, task => {
      if (task.mode !== 'custom' || task.modelIdentity !== previous || !['scheduled', 'paused', 'interrupted', 'failed'].includes(task.status)) return false;
      task.modelIdentity = current; task.updatedAt = now;
      if (task.status === 'scheduled') { task.status = 'paused'; delete task.runRequestedAt; }
      else if (task.status === 'failed') task.status = 'interrupted';
      return true;
    });
  }

  private async transition(owner: string, id: string, update: (task: ScheduledTask) => boolean): Promise<boolean> {
    const changed = await this.transact<boolean>(['tasks'], 'readwrite', (tx, set) => {
      set(false);
      const tasks = tx.objectStore('tasks'), request = tasks.get(id);
      request.onsuccess = () => {
        const task = request.result as ScheduledTask | undefined;
        if (!task || task.owner !== owner || !update(task)) return;
        tasks.put(task); set(true);
      };
    });
    if (changed) announce(); return changed;
  }
}

export const scheduledTaskStore = new ScheduledTaskStore();
