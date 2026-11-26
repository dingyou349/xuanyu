import { createAiWorkspaceId } from './aiWorkspaceStore';
import { SCHEDULED_TASK_CHANNEL, SCHEDULED_TASK_EVENT, ScheduledTaskStore, TASK_TICK_MS, type ScheduledTask } from './scheduledTaskStore';

export type TaskLock = (owner: string, work: () => Promise<void>) => Promise<boolean>;
export const browserTaskLock: TaskLock = async (owner, work) => {
  if (typeof navigator === 'undefined' || !navigator.locks?.request) return false;
  let acquired = false;
  await navigator.locks.request(`horosa-ai-scheduler:${owner}`, { ifAvailable: true }, async lock => {
    if (!lock) return;
    acquired = true; await work();
  });
  return acquired;
};

/** Only errors deliberately constructed by our code may be shown in task records. */
export class ScheduledExecutionError extends Error {}

interface Options {
  store: ScheduledTaskStore;
  owner: string;
  execute: (task: ScheduledTask, signal: AbortSignal) => Promise<string | { text: string; question: string }>;
  withLock?: TaskLock;
  now?: () => number;
  newRunId?: () => string;
  heartbeatMs?: number;
  timeoutMs?: number;
  onError?: () => void;
  onFinished?: (task: ScheduledTask, ok: boolean) => void;
}

export class ScheduledTaskRunner {
  private stopped = false;
  private started = false;
  private timer: ReturnType<typeof setInterval> | null = null;
  private channel: BroadcastChannel | null = null;
  private active: { controller: AbortController; task: ScheduledTask; runId: string } | null = null;
  private revision = 0;
  private kickPending = false;
  private readonly now: () => number;
  private readonly withLock: TaskLock;
  private readonly newRunId: () => string;

  constructor(private readonly options: Options) {
    this.now = options.now || Date.now;
    this.withLock = options.withLock || browserTaskLock;
    this.newRunId = options.newRunId || (() => createAiWorkspaceId('scheduled-run'));
  }

  private changed = (event?: Event | MessageEvent) => {
    if ((event instanceof CustomEvent && event.detail === 'run-now') || (event instanceof MessageEvent && event.data === 'run-now'))
      this.kickPending = true;
    void this.refreshEnabled();
  };
  private async refreshEnabled() {
    const revision = ++this.revision;
    try {
      const enabled = await this.options.store.isEnabled(this.options.owner);
      if (this.stopped || revision !== this.revision) return;
      if (!enabled) {
        if (this.timer) clearInterval(this.timer);
        this.timer = null; this.kickPending = false; this.active?.controller.abort(); return;
      }
      if (!this.timer) {
        this.timer = setInterval(() => { void this.tick().catch(() => this.options.onError?.()); }, TASK_TICK_MS);
        this.kickPending = true;
      }
      if (this.kickPending) {
        this.kickPending = false;
        void this.tick().catch(() => this.options.onError?.());
      }
    } catch { if (!this.stopped) this.options.onError?.(); }
  }

  start(): void {
    if (this.started || this.stopped) return;
    this.started = true;
    if (typeof window !== 'undefined') window.addEventListener(SCHEDULED_TASK_EVENT, this.changed);
    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(SCHEDULED_TASK_CHANNEL);
      this.channel.onmessage = this.changed;
    }
    void this.refreshEnabled();
  }

  stop(): void {
    if (this.stopped) return;
    this.stopped = true; this.revision++;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (typeof window !== 'undefined') window.removeEventListener(SCHEDULED_TASK_EVENT, this.changed);
    this.channel?.close(); this.channel = null;
    this.active?.controller.abort();
  }

  async tick(): Promise<boolean> {
    if (this.stopped) return false;
    return this.withLock(this.options.owner, async () => {
      if (this.stopped) return;
      const runId = this.newRunId();
      const task = await this.options.store.claimDue(this.options.owner, this.now(), runId);
      if (!task) return;
      if (this.stopped) { await this.options.store.interrupt(this.options.owner, task.id, runId, this.now()); return; }
      const controller = new AbortController();
      this.active = { controller, task, runId };
      let checking = false;
      const check = async () => {
        if (checking || controller.signal.aborted) return;
        checking = true;
        try {
          if (!await this.options.store.heartbeat(this.options.owner, task.id, runId, this.now())) controller.abort();
        } catch { controller.abort(); }
        finally { checking = false; }
      };
      const changed = () => { void check(); };
      if (typeof window !== 'undefined') window.addEventListener(SCHEDULED_TASK_EVENT, changed);
      const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(SCHEDULED_TASK_CHANNEL);
      if (channel) channel.onmessage = changed;
      const heartbeat = setInterval(changed, this.options.heartbeatMs || 30_000);
      const timeout = setTimeout(() => controller.abort(), this.options.timeoutMs || 10 * 60_000);
      let onAbort: (() => void) | undefined;
      const aborted = new Promise<never>((_, reject) => {
        onAbort = () => reject(new DOMException('任务已中断', 'AbortError'));
        if (controller.signal.aborted) onAbort(); else controller.signal.addEventListener('abort', onAbort, { once: true });
      });
      try {
        const output = await Promise.race([this.options.execute(task, controller.signal), aborted]);
        if (controller.signal.aborted) await this.options.store.interrupt(this.options.owner, task.id, runId, this.now());
        else if (await this.options.store.finish(this.options.owner, task.id, runId, typeof output === 'string'
          ? { ok: true, text: output } : { ok: true, text: output.text, question: output.question }, this.now()))
          this.options.onFinished?.(task, true);
      } catch (error) {
        if (controller.signal.aborted || (typeof error === 'object' && error !== null && 'name' in error && error.name === 'AbortError'))
          await this.options.store.interrupt(this.options.owner, task.id, runId, this.now());
        else if (await this.options.store.finish(this.options.owner, task.id, runId, {
          ok: false, text: error instanceof ScheduledExecutionError ? error.message : '模型请求未完成，请检查配置与网络。',
        }, this.now())) this.options.onFinished?.(task, false);
      } finally {
        clearInterval(heartbeat); clearTimeout(timeout);
        if (onAbort) controller.signal.removeEventListener('abort', onAbort);
        if (typeof window !== 'undefined') window.removeEventListener(SCHEDULED_TASK_EVENT, changed);
        channel?.close();
        if (this.active?.runId === runId) this.active = null;
      }
    });
  }
}
