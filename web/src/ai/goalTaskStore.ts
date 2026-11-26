import { validScheduledSourceSelection } from './scheduledSourceKey';
import type { ScheduledNotice } from './scheduledTaskStore';
import { isCurrentCustomModelIdentity, isLegacyCustomModelIdentity, LEGACY_TASK_MODEL_MESSAGE } from './taskModelIdentity';

export const GOAL_TASK_EVENT = 'horosa:goal-tasks-changed';
export const GOAL_TASK_CHANNEL = 'horosa-ai-goal-tasks-v1';
export const GOAL_LEASE_MS = 120_000;
export const GOAL_PARALLEL_MAX = 3;

export interface GoalVerdict { status: 'done' | 'continue' | 'blocked'; reason: string; nextStep?: string }
export interface GoalRound { answer: string; instruction?: string; at: number; verdict?: GoalVerdict }
export interface NewGoalTask {
  id: string;
  owner: string;
  goal: string;
  criteria: string;
  mode: 'server' | 'custom';
  /** A hash of the selected connection and model; no URL or credential is stored. */
  modelIdentity: string;
  sourceKey?: string;
  techniqueKeys?: string[];
  sourceHash?: string;
  maxTurns: number;
  maxCalls: number;
  maxMinutes: number;
}
export interface GoalTask extends NewGoalTask {
  status: 'queued' | 'running' | 'paused' | 'interrupted' | 'done' | 'blocked' | 'budget' | 'failed' | 'cancelled';
  rounds: GoalRound[];
  calls: number;
  elapsedMs: number;
  createdAt: number;
  updatedAt: number;
  reason?: string;
  /** User input waiting for the next work request. */
  pendingSteer?: string;
  /** Snapshot attached to the current work request; retained if interrupted. */
  activeSteer?: string;
  runId?: string;
  leaseUntil?: number;
  lastBeatAt?: number;
}

function announce() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(GOAL_TASK_EVENT));
  if (typeof BroadcastChannel !== 'undefined') {
    const channel = new BroadcastChannel(GOAL_TASK_CHANNEL);
    channel.postMessage('changed'); channel.close();
  }
}
function validOwner(owner: string): boolean { return typeof owner === 'string' && owner.length > 0 && owner.length <= 256; }
function parallelLimit(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= GOAL_PARALLEL_MAX ? value : 1;
}
function clearLease(task: GoalTask) { delete task.runId; delete task.leaseUntil; delete task.lastBeatAt; }
function updateElapsed(task: GoalTask, now: number) {
  if (typeof task.lastBeatAt !== 'number') return;
  const end = Math.min(now, task.leaseUntil ?? now);
  task.elapsedMs += Math.max(0, end - task.lastBeatAt);
  task.lastBeatAt = Math.max(task.lastBeatAt, end);
}
function exhausted(task: GoalTask): boolean {
  return task.calls >= task.maxCalls || task.elapsedMs >= task.maxMinutes * 60_000;
}
function finish(task: GoalTask, status: GoalTask['status'], reason: string, now: number) {
  updateElapsed(task, now);
  task.status = status; task.reason = reason; task.updatedAt = now; clearLease(task);
}

const noticeLabels: Partial<Record<GoalTask['status'], string>> = {
  done: '目标任务自检完成', blocked: '目标任务需要补充', budget: '目标任务预算已用尽', interrupted: '目标任务已中断',
};

/** Enqueue the notice in the same transaction as the final task state. */
function saveNotice(store: IDBObjectStore, task: GoalTask, runId: string, now: number) {
  const label = noticeLabels[task.status];
  if (!label) return;
  const notice: ScheduledNotice = {
    id: JSON.stringify(['goal', task.id, runId, task.status, now]), owner: task.owner, taskId: task.id,
    title: `${label}：${task.goal.slice(0, 80)}`, body: (task.reason || '').slice(0, 200),
    level: task.status === 'done' ? 'success' : 'warning', createdAt: now, read: false,
  };
  store.put(notice);
  const all = store.getAll();
  all.onsuccess = () => {
    const owned = (all.result as ScheduledNotice[]).filter(item => item?.owner === task.owner)
      .sort((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id));
    for (const old of owned.slice(500)) store.delete(old.id);
  };
}

/** Every claim, checkpoint and transition uses one IndexedDB transaction across tabs. */
export class GoalTaskStore {
  private opened: Promise<IDBDatabase> | null = null;
  constructor(private readonly factory: IDBFactory = globalThis.indexedDB, private readonly database = 'horosa-ai-goal-tasks-v1') {}

  private open(): Promise<IDBDatabase> {
    if (this.opened) return this.opened;
    this.opened = new Promise<IDBDatabase>((resolve, reject) => {
      if (!this.factory) { reject(Error('浏览器存储不可用')); return; }
      const request = this.factory.open(this.database, 3);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains('tasks')) request.result.createObjectStore('tasks', { keyPath: 'id' });
        if (!request.result.objectStoreNames.contains('notices')) request.result.createObjectStore('notices', { keyPath: 'id' });
        if (!request.result.objectStoreNames.contains('settings')) request.result.createObjectStore('settings', { keyPath: 'owner' });
      };
      request.onsuccess = () => { request.result.onversionchange = () => { request.result.close(); this.opened = null; }; resolve(request.result); };
      request.onerror = () => reject(request.error || Error('目标任务存储无法打开'));
      request.onblocked = () => reject(Error('目标任务存储正在被其他窗口升级'));
    }).catch(error => { this.opened = null; throw error; });
    return this.opened;
  }

  private async transact<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore, set: (value: T) => void, notices: IDBObjectStore, settings: IDBObjectStore) => void): Promise<T> {
    const db = await this.open();
    return new Promise<T>((resolve, reject) => {
      let value: T;
      const tx = db.transaction(['tasks', 'notices', 'settings'], mode);
      tx.oncomplete = () => resolve(value!);
      tx.onabort = () => reject(tx.error || Error('目标任务存储事务已中止'));
      tx.onerror = () => { /* onabort carries the transaction failure */ };
      try { action(tx.objectStore('tasks'), result => { value = result; }, tx.objectStore('notices'), tx.objectStore('settings')); }
      catch (error) { try { tx.abort(); } catch { /* already inactive */ } reject(error); }
    });
  }

  async create(input: NewGoalTask, now = Date.now()): Promise<GoalTask> {
    if (!validOwner(input.owner) || !/^[A-Za-z0-9_-]{1,128}$/.test(input.id)
      || typeof input.goal !== 'string' || !input.goal.trim() || input.goal.length > 2000
      || typeof input.criteria !== 'string' || input.criteria.length > 1000
      || !['server', 'custom'].includes(input.mode) || typeof input.modelIdentity !== 'string' || !input.modelIdentity || input.modelIdentity.length > 256
      || !validScheduledSourceSelection(input.sourceKey, input.techniqueKeys)
      || (Boolean(input.sourceKey) !== Boolean(input.sourceHash)) || (input.sourceHash !== undefined && !/^[a-f0-9]{64}$/.test(input.sourceHash))
      || !Number.isInteger(input.maxTurns) || input.maxTurns < 1 || input.maxTurns > 20
      || !Number.isInteger(input.maxCalls) || input.maxCalls < 1 || input.maxCalls > 200
      || !Number.isInteger(input.maxMinutes) || input.maxMinutes < 1 || input.maxMinutes > 120) throw Error('目标任务内容或预算无效。');
    const task: GoalTask = { ...input, goal: input.goal.trim(), criteria: input.criteria.trim(), status: 'queued', rounds: [], calls: 0,
      elapsedMs: 0, createdAt: now, updatedAt: now };
    await this.transact<void>('readwrite', store => { store.add(task); });
    announce(); return task;
  }

  async list(owner: string): Promise<GoalTask[]> {
    if (!validOwner(owner)) return [];
    return this.transact('readonly', (store, set) => {
      const request = store.getAll();
      request.onsuccess = () => set((request.result as GoalTask[]).filter(task => task?.owner === owner)
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)));
    });
  }

  async getParallelLimit(owner: string): Promise<number> {
    if (!validOwner(owner)) return 1;
    return this.transact('readonly', (_store, set, _notices, settings) => {
      const request = settings.get(owner);
      request.onsuccess = () => set(parallelLimit(request.result?.parallel));
    });
  }

  async setParallelLimit(owner: string, limit: number): Promise<void> {
    if (!validOwner(owner) || !Number.isInteger(limit) || limit < 0 || limit > GOAL_PARALLEL_MAX) throw Error('并行数无效。');
    await this.transact<void>('readwrite', (_store, _set, _notices, settings) => { settings.put({ owner, parallel: limit }); });
    announce();
  }

  async claimNext(owner: string, now: number, runId: string): Promise<GoalTask | null> {
    if (!validOwner(owner) || !Number.isFinite(now) || !runId) return null;
    let changed = false;
    const result = await this.transact<GoalTask | null>('readwrite', (store, set, notices, settings) => {
      set(null);
      const preference = settings.get(owner);
      preference.onsuccess = () => {
        const limit = parallelLimit(preference.result?.parallel);
        const request = store.getAll();
        request.onsuccess = () => {
        const rows = (request.result as GoalTask[]).filter(task => task?.owner === owner);
        let expired = false;
        for (const task of rows) if (task.status === 'running' && (!Number.isFinite(task.leaseUntil) || task.leaseUntil! <= now)) {
          const oldRun = task.runId || 'expired';
          finish(task, 'interrupted', '运行已中断，可手动继续。', now); store.put(task); saveNotice(notices, task, oldRun, now); expired = changed = true;
        }
        // A stale run is never restarted automatically.
        if (expired || (limit > 0 && rows.filter(task => task.status === 'running').length >= limit)) return;
        const task = rows.filter(row => row.status === 'queued').sort((a, b) => a.createdAt - b.createdAt)[0];
        if (!task) return;
        if (isLegacyCustomModelIdentity(task.mode, task.modelIdentity)) {
          finish(task, 'interrupted', LEGACY_TASK_MODEL_MESSAGE, now); store.put(task); saveNotice(notices, task, runId, now); changed = true; return;
        }
        if (exhausted(task)) { finish(task, 'budget', '已达到调用次数或运行时间上限。', now); store.put(task); saveNotice(notices, task, runId, now); changed = true; return; }
        task.status = 'running'; task.updatedAt = now; task.runId = runId; task.lastBeatAt = now; task.leaseUntil = now + GOAL_LEASE_MS;
        delete task.reason; store.put(task); changed = true; set(task);
        };
      };
    });
    if (changed) announce(); return result;
  }

  private async running(owner: string, id: string, runId: string, now: number,
    update: (task: GoalTask) => boolean, notify = true): Promise<GoalTask | null> {
    let changed = false;
    const result = await this.transact<GoalTask | null>('readwrite', (store, set, notices) => {
      set(null);
      const request = store.get(id);
      request.onsuccess = () => {
        const task = request.result as GoalTask | undefined;
        if (!task || task.owner !== owner || task.status !== 'running' || task.runId !== runId) return;
        if (!Number.isFinite(task.leaseUntil) || task.leaseUntil! <= now) {
          finish(task, 'interrupted', '运行已中断，可手动继续。', now); store.put(task); saveNotice(notices, task, runId, now); changed = true; return;
        }
        updateElapsed(task, now);
        if (task.elapsedMs >= task.maxMinutes * 60_000) {
          finish(task, 'budget', '已达到运行时间上限。', now); store.put(task); saveNotice(notices, task, runId, now); changed = true; return;
        }
        if (!update(task)) return;
        task.updatedAt = now; store.put(task);
        saveNotice(notices, task, runId, now);
        changed = true; set(task);
      };
    });
    if (changed && (notify || !result)) announce();
    return result;
  }

  async heartbeat(owner: string, id: string, runId: string, now = Date.now()): Promise<boolean> {
    return Boolean(await this.running(owner, id, runId, now, task => { task.leaseUntil = now + GOAL_LEASE_MS; return true; }, false));
  }

  async reserveCall(owner: string, id: string, runId: string, now = Date.now(), kind: 'work' | 'judge' = 'work'): Promise<GoalTask | null> {
    return this.running(owner, id, runId, now, task => {
      if (task.calls >= task.maxCalls) { finish(task, 'budget', '已达到模型调用次数上限。', now); return true; }
      if (kind === 'work') {
        const combined = [task.activeSteer, task.pendingSteer].filter(Boolean).join('\n');
        if (combined.length > 4000) { finish(task, 'blocked', '补充信息过长，请新建目标任务。', now); return true; }
        if (combined) task.activeSteer = combined; else delete task.activeSteer;
        delete task.pendingSteer;
      }
      task.calls++; return true;
    }).then(task => task?.status === 'running' ? task : null);
  }

  async appendAnswer(owner: string, id: string, runId: string, answer: string, now = Date.now()): Promise<GoalTask | null> {
    if (typeof answer !== 'string' || !answer.trim()) return null;
    return this.running(owner, id, runId, now, task => {
      if (task.rounds.length >= task.maxTurns || task.rounds.at(-1)?.verdict === undefined && task.rounds.length > 0) return false;
      task.rounds.push({ answer: answer.trim().slice(0, 24_000), at: now, ...(task.activeSteer ? { instruction: task.activeSteer } : {}) });
      delete task.activeSteer; return true;
    });
  }

  async recordVerdict(owner: string, id: string, runId: string, verdict: GoalVerdict, now = Date.now()): Promise<GoalTask | null> {
    if (!verdict || !['done', 'continue', 'blocked'].includes(verdict.status) || typeof verdict.reason !== 'string'
      || (verdict.nextStep !== undefined && typeof verdict.nextStep !== 'string')) return null;
    return this.running(owner, id, runId, now, task => {
      const last = task.rounds.at(-1);
      if (!last || last.verdict) return false;
      last.verdict = { status: verdict.status, reason: verdict.reason.slice(0, 1000),
        ...(verdict.nextStep ? { nextStep: verdict.nextStep.slice(0, 1000) } : {}) };
      if (task.pendingSteer?.trim()) {
        if (task.rounds.length >= task.maxTurns || exhausted(task))
          finish(task, 'budget', '已有补充信息，但已达到轮数或调用次数上限。', now);
      } else if (verdict.status === 'done') finish(task, 'done', '模型自评认为目标已完成，请核对结果。', now);
      else if (verdict.status === 'blocked') finish(task, 'blocked', '模型自评需要补充信息。', now);
      else if (task.rounds.length >= task.maxTurns || exhausted(task)) finish(task, 'budget', '已达到轮数或调用次数上限。', now);
      return true;
    });
  }

  async interrupt(owner: string, id: string, runId: string, reason: string, now = Date.now()): Promise<boolean> {
    return Boolean(await this.running(owner, id, runId, now, task => { finish(task, 'interrupted', reason.slice(0, 200), now); return true; }));
  }

  async listNotices(owner: string): Promise<ScheduledNotice[]> {
    if (!validOwner(owner)) return [];
    return this.transact('readonly', (_tasks, set, notices) => {
      const request = notices.getAll();
      request.onsuccess = () => set((request.result as ScheduledNotice[]).filter(item => item?.owner === owner)
        .sort((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id)));
    });
  }

  async markNoticeRead(owner: string, id: string | 'all'): Promise<boolean> {
    if (!validOwner(owner)) return false;
    const changed = await this.transact<boolean>('readwrite', (_tasks, set, notices) => {
      set(false);
      const request = id === 'all' ? notices.getAll() : notices.get(id);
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

  private async transition(owner: string, id: string, now: number, update: (task: GoalTask) => boolean): Promise<boolean> {
    const changed = await this.transact<boolean>('readwrite', (store, set) => {
      set(false);
      const request = store.get(id);
      request.onsuccess = () => {
        const task = request.result as GoalTask | undefined;
        if (!task || task.owner !== owner || !update(task)) return;
        task.updatedAt = now; store.put(task); set(true);
      };
    });
    if (changed) announce(); return changed;
  }

  async pause(owner: string, id: string, now = Date.now()): Promise<boolean> {
    return this.transition(owner, id, now, task => {
      if (!['queued', 'running'].includes(task.status)) return false;
      finish(task, 'paused', '已暂停，可手动继续。', now); return true;
    });
  }
  /** Reconfirm an old snapshot while preserving its progress and budget. */
  async confirmLegacyModel(owner: string, id: string, previous: string, current: string, now = Date.now()): Promise<boolean> {
    if (!isLegacyCustomModelIdentity('custom', previous) || !isCurrentCustomModelIdentity(current)) return false;
    return this.transition(owner, id, now, task => {
      if (task.mode !== 'custom' || task.modelIdentity !== previous || ['running', 'done', 'cancelled'].includes(task.status)) return false;
      task.modelIdentity = current;
      if (task.status === 'queued') finish(task, 'paused', '模型已重新确认，请手动继续。', now);
      else if (task.reason === LEGACY_TASK_MODEL_MESSAGE) task.reason = '模型已重新确认，请手动继续。';
      return true;
    });
  }
  async cancel(owner: string, id: string, now = Date.now()): Promise<boolean> {
    return this.transition(owner, id, now, task => {
      if (['done', 'cancelled'].includes(task.status)) return false;
      finish(task, 'cancelled', '已取消。', now); return true;
    });
  }
  async queueSteer(owner: string, id: string, steer: string, now = Date.now()): Promise<boolean> {
    if (typeof steer !== 'string' || !steer.trim() || steer.length > 1000) return false;
    return this.transition(owner, id, now, task => {
      if (!['queued', 'running'].includes(task.status)) return false;
      const pending = [task.pendingSteer, steer.trim()].filter(Boolean).join('\n');
      if (pending.length > 1000 || [task.activeSteer, pending].filter(Boolean).join('\n').length > 4000) return false;
      task.pendingSteer = pending; return true;
    });
  }
  async extendBudgetAndResume(owner: string, id: string, budget: { maxTurns: number; maxCalls: number; maxMinutes: number },
    steer = '', now = Date.now()): Promise<boolean> {
    if (typeof steer !== 'string' || steer.length > 1000 || !budget
      || !Number.isInteger(budget.maxTurns) || budget.maxTurns < 1 || budget.maxTurns > 20
      || !Number.isInteger(budget.maxCalls) || budget.maxCalls < 1 || budget.maxCalls > 200
      || !Number.isInteger(budget.maxMinutes) || budget.maxMinutes < 1 || budget.maxMinutes > 120) return false;
    return this.transition(owner, id, now, task => {
      if (isLegacyCustomModelIdentity(task.mode, task.modelIdentity) || task.status !== 'budget' || budget.maxTurns < task.maxTurns || budget.maxCalls < task.maxCalls || budget.maxMinutes < task.maxMinutes
        || (budget.maxTurns === task.maxTurns && budget.maxCalls === task.maxCalls && budget.maxMinutes === task.maxMinutes)
        || task.calls >= budget.maxCalls || task.elapsedMs >= budget.maxMinutes * 60_000
        || (task.rounds.length >= budget.maxTurns && Boolean(task.rounds.at(-1)?.verdict))) return false;
      const pending = [task.pendingSteer, steer.trim()].filter(Boolean).join('\n');
      if (pending.length > 1000 || [task.activeSteer, pending].filter(Boolean).join('\n').length > 4000) return false;
      task.maxTurns = budget.maxTurns; task.maxCalls = budget.maxCalls; task.maxMinutes = budget.maxMinutes;
      if (pending) task.pendingSteer = pending; else delete task.pendingSteer;
      task.status = 'queued'; delete task.reason; clearLease(task); return true;
    });
  }
  async resume(owner: string, id: string, steer = '', now = Date.now()): Promise<boolean> {
    if (typeof steer !== 'string' || steer.length > 1000) return false;
    return this.transition(owner, id, now, task => {
      if (isLegacyCustomModelIdentity(task.mode, task.modelIdentity) || !['paused', 'interrupted', 'blocked', 'failed'].includes(task.status) || exhausted(task)
        || (task.rounds.length >= task.maxTurns && Boolean(task.rounds.at(-1)?.verdict))) return false;
      const pending = [task.pendingSteer, steer.trim()].filter(Boolean).join('\n');
      if (pending.length > 1000 || [task.activeSteer, pending].filter(Boolean).join('\n').length > 4000) return false;
      task.status = 'queued'; if (pending) task.pendingSteer = pending; else delete task.pendingSteer;
      delete task.reason; clearLease(task); return true;
    });
  }
}

export const goalTaskStore = new GoalTaskStore();
