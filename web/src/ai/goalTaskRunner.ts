import { createAiWorkspaceId } from './aiWorkspaceStore';
import { GOAL_TASK_CHANNEL, GOAL_TASK_EVENT, GoalTaskStore, type GoalTask, type GoalVerdict } from './goalTaskStore';

export type GoalLock = (owner: string, work: () => Promise<void>, slot?: number) => Promise<boolean>;
export const browserGoalLock: GoalLock = async (owner, work, slot = 0) => {
  if (typeof navigator === 'undefined' || !navigator.locks?.request) return false;
  let acquired = false;
  await navigator.locks.request(`horosa-ai-goal:${JSON.stringify([owner, slot])}`, { ifAvailable: true }, async lock => {
    if (!lock) return;
    acquired = true; await work();
  });
  return acquired;
};

/** Only locally constructed errors can be persisted without exposing provider responses. */
export class GoalExecutionError extends Error {}
interface Options {
  store: GoalTaskStore;
  owner: string;
  work: (task: GoalTask, signal: AbortSignal) => Promise<string>;
  judge: (task: GoalTask, signal: AbortSignal) => Promise<GoalVerdict>;
  withLock?: GoalLock;
  now?: () => number;
  newRunId?: () => string;
  heartbeatMs?: number;
  onError?: () => void;
  onFinished?: (task: GoalTask) => void;
}

/** Runs while the app is open. Completed answers are checkpointed before self-review. */
export class GoalTaskRunner {
  private started = false;
  private stopped = false;
  private slots = new Map<number, Promise<boolean>>();
  private changes = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private channel: BroadcastChannel | null = null;
  private active = new Set<AbortController>();
  private readonly now: () => number;
  private readonly withLock: GoalLock;
  private readonly newRunId: () => string;

  constructor(private readonly options: Options) {
    this.now = options.now || Date.now;
    this.withLock = options.withLock || browserGoalLock;
    this.newRunId = options.newRunId || (() => createAiWorkspaceId('goal-run'));
  }

  private wake = () => { if (!this.stopped) void this.tick().catch(() => this.options.onError?.()); };
  private changed = () => { this.changes++; this.wake(); };
  start(): void {
    if (this.started || this.stopped) return;
    this.started = true;
    if (typeof window !== 'undefined') window.addEventListener(GOAL_TASK_EVENT, this.changed);
    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(GOAL_TASK_CHANNEL); this.channel.onmessage = this.changed;
    }
    this.timer = setInterval(this.changed, 30_000); this.changed();
  }
  stop(): void {
    if (this.stopped) return;
    this.stopped = true;
    if (this.timer) clearInterval(this.timer); this.timer = null;
    if (typeof window !== 'undefined') window.removeEventListener(GOAL_TASK_EVENT, this.changed);
    this.channel?.close(); this.channel = null;
    for (const controller of this.active) controller.abort();
  }

  async tick(): Promise<boolean> {
    if (this.stopped) return false;
    const limit = await this.options.store.getParallelLimit(this.options.owner);
    if (this.stopped) return false;
    // Unlimited uses one shared lock slot per queued/running task; IndexedDB still
    // decides atomically whether any given task can be claimed.
    const slotCount = limit || (await this.options.store.list(this.options.owner))
      .filter(task => task.status === 'queued' || task.status === 'running').length;
    if (this.stopped) return false;
    const launched: Promise<boolean>[] = [];
    for (let slot = 0; slot < slotCount; slot++) {
      if (this.slots.has(slot)) continue;
      const revision = this.changes;
      const run = this.runSlot(slot);
      this.slots.set(slot, run); launched.push(run);
      const settled = () => {
        if (this.slots.get(slot) === run) this.slots.delete(slot);
        // A state change during the attempt may have opened another queue position.
        if (this.started && !this.stopped && revision !== this.changes) queueMicrotask(this.wake);
      };
      void run.then(settled, settled);
    }
    if (!launched.length) return false;
    return (await Promise.all(launched)).some(Boolean);
  }

  private async runSlot(slot: number): Promise<boolean> {
      return await this.withLock(this.options.owner, async () => {
        if (this.stopped) return;
        const runId = this.newRunId();
        let task = await this.options.store.claimNext(this.options.owner, this.now(), runId);
        if (!task) return;
        if (this.stopped) { await this.options.store.interrupt(this.options.owner, task.id, runId, '应用已关闭，任务中断。', this.now()); return; }
        const controller = new AbortController(); this.active.add(controller);
        let checking = false;
        const check = async () => {
          if (checking || controller.signal.aborted) return;
          checking = true;
          try { if (!await this.options.store.heartbeat(this.options.owner, task!.id, runId, this.now())) controller.abort(); }
          catch { controller.abort(); }
          finally { checking = false; }
        };
        const changed = () => { void check(); };
        if (typeof window !== 'undefined') window.addEventListener(GOAL_TASK_EVENT, changed);
        const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(GOAL_TASK_CHANNEL);
        if (channel) channel.onmessage = changed;
        const heartbeat = setInterval(changed, this.options.heartbeatMs || 30_000);
        const timeout = setTimeout(() => controller.abort(), Math.max(1, task.maxMinutes * 60_000 - task.elapsedMs));
        let onAbort: (() => void) | undefined;
        const aborted = new Promise<never>((_, reject) => {
          onAbort = () => reject(new DOMException('任务已中断', 'AbortError'));
          if (controller.signal.aborted) onAbort(); else controller.signal.addEventListener('abort', onAbort, { once: true });
        });
        try {
          while (!controller.signal.aborted && task.status === 'running') {
            if (!task.rounds.length || task.rounds.at(-1)?.verdict) {
              const reserved = await this.options.store.reserveCall(this.options.owner, task.id, runId, this.now(), 'work');
              if (!reserved) break;
              task = reserved;
              const answer = await Promise.race([this.options.work(task, controller.signal), aborted]);
              if (controller.signal.aborted) break;
              const saved = await this.options.store.appendAnswer(this.options.owner, task.id, runId, answer, this.now());
              if (!saved) throw new GoalExecutionError('模型没有返回可保存的回答。');
              task = saved;
            }
            const reserved = await this.options.store.reserveCall(this.options.owner, task.id, runId, this.now(), 'judge');
            if (!reserved) break;
            task = reserved;
            const verdict = await Promise.race([this.options.judge(task, controller.signal), aborted]);
            if (controller.signal.aborted) break;
            const saved = await this.options.store.recordVerdict(this.options.owner, task.id, runId, verdict, this.now());
            if (!saved) throw new GoalExecutionError('模型自检格式无效，已保留回答。');
            task = saved;
            if (task.status !== 'running') this.options.onFinished?.(task);
          }
          if (controller.signal.aborted) await this.options.store.interrupt(this.options.owner, task.id, runId, '任务已中断，可手动继续。', this.now());
        } catch (error) {
          const reason = controller.signal.aborted ? '任务已中断，可手动继续。'
            : error instanceof GoalExecutionError ? error.message : '模型请求未完成，请检查配置与网络后继续。';
          await this.options.store.interrupt(this.options.owner, task.id, runId, reason, this.now());
        } finally {
          clearInterval(heartbeat); clearTimeout(timeout);
          if (onAbort) controller.signal.removeEventListener('abort', onAbort);
          if (typeof window !== 'undefined') window.removeEventListener(GOAL_TASK_EVENT, changed);
          channel?.close(); this.active.delete(controller);
        }
      }, slot);
  }
}
