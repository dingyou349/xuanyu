import { randomUUID } from "node:crypto";
import type { GoalCheckpoint, GoalProgress, GoalSpending } from "./goalExecution.js";
import { ensureCollection, type LocalCollections, type LocalStore } from "./store.js";

export const TASK_STATUSES = [
  "queued", "scheduled", "running", "paused", "waiting", "done", "failed", "cancelled", "interrupted",
] as const;
export const SCHEDULED_KINDS = ["daily-brief", "monthly-fortune", "custom-prompt", "zeri-reminder"] as const;
export const SCHEDULE_TYPES = ["daily", "weekly", "monthly", "once"] as const;
export const SCHEDULED_LABELS: Record<ScheduledKind, string> = {
  "daily-brief": "每日简报",
  "monthly-fortune": "每月流年/月运",
  "custom-prompt": "自定义提示词",
  "zeri-reminder": "择日到期提醒",
};
export const DEFAULT_TASK_BUDGET = { maxTurns: 8, maxCalls: 64, maxCostUsd: 2, maxWallMinutes: 20 };
export const DEFAULT_DAYS_AHEAD = 7;

type TaskStatus = typeof TASK_STATUSES[number];
type ScheduledKind = typeof SCHEDULED_KINDS[number];
type Trigger = "timer" | "catch-up" | "manual";
type MissedPolicy = "skip" | "catch-up";
type TaskBudget = typeof DEFAULT_TASK_BUDGET;
type Schedule =
  | { type: "once"; at: string }
  | { type: "daily"; time: string }
  | { type: "weekly"; time: string; weekday: number }
  | { type: "monthly"; time: string; day: number };

export type TaskExecutionResult = {
  ok: boolean;
  summary?: string;
  content?: string;
  error?: string;
  conversationId?: string;
  spent?: GoalSpending;
  outcome?: "done" | "waiting" | "failed";
};

type TaskResult = TaskExecutionResult & { at: string };
type RunLease = { runId: string; pid: number; leaseUntil: number };
type TaskLog = { at: string; text: string };

type TaskBase = {
  id: string;
  status: TaskStatus;
  title: string;
  origin: string;
  createdAt: string;
  updatedAt: string;
  nextRunAt: string | null;
  lastRunAt: string | null;
  awaitingUserStart: boolean;
  progress: number;
  notify: boolean;
  budget: TaskBudget;
  log: TaskLog[];
  result: TaskResult | null;
  activeRun: RunLease | null;
};

type MountSpec = { sourceCid: string | null; techniques: string[] };
export type ScheduledTask = TaskBase & {
  kind: "scheduled";
  missedPolicy: MissedPolicy;
  pendingSlot?: { at: string; trigger: Exclude<Trigger, "manual"> };
  spec: MountSpec & { kind: ScheduledKind; schedule: Schedule; prompt: string; daysAhead: number };
};
export type GoalTask = TaskBase & {
  kind: "goal";
  spent?: GoalSpending;
  draft?: string;
  goalCheckpoint?: GoalCheckpoint;
  spec: MountSpec & { kind: "goal"; goal: string; successCriteria: string };
};
type ScanTask = TaskBase & { kind: "scan"; spec: { kind: "scan" } };
export type HeadlessTask = ScheduledTask | GoalTask | ScanTask;

export type TaskExecutor = (
  task: ScheduledTask | GoalTask,
  context: {
    now: Date;
    signal: AbortSignal;
    trigger: Trigger;
    runId: string;
    progress: (state: GoalProgress) => Promise<void>;
  },
) => Promise<TaskExecutionResult>;

type TaskRun = {
  id: string;
  taskId: string;
  trigger: Trigger;
  scheduledFor: string | null;
  startedAt: string;
  finishedAt: string | null;
  priorGoalWallMs?: number;
  status: "running" | "done" | "failed" | "waiting" | "paused" | "cancelled" | "interrupted";
};

type TaskRecords = Record<string, HeadlessTask>;
type RunRecords = Record<string, TaskRun>;
type Claim = { task: ScheduledTask | GoalTask; run: TaskRun };

const TICK_INTERVAL_MS = 60_000;
const RUNNER_HEARTBEAT_MS = 30_000;
const RUNNER_STALE_MS = 90_000;
const GOAL_WALL_BUDGET = "目标任务已用尽时长预算";
const TASK_LOG_LIMIT = 200;
const TASK_RESULT_LIMIT = 50_000;
const TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const ONCE_DATE = /^(\d{4})-(\d{2})-(\d{2})[ T](?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-](?:[01]\d|2[0-3]):?[0-5]\d)?$/;
const METADATA_KEY = "tick";
const SCHEDULER_COLLECTION = "taskScheduler";
const TASK_COLLECTION = "tasks";
const RUN_COLLECTION = "taskRuns";
const NOTICE_COLLECTION = "taskNotices";

class GoalWallBudgetError extends Error {}

// The resident server and one-off commands can open separate connections to this local database.
const liveRuns = new Map<string, AbortController>();

export function normalizeSchedule(input: unknown): Schedule | null {
  if (!input || typeof input !== "object") return null;
  const value = input as Record<string, unknown>;
  if (value.type === "once") {
    if (typeof value.at !== "string") return null;
    const at = value.at.trim();
    const match = ONCE_DATE.exec(at);
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const calendar = new Date(0);
    calendar.setUTCFullYear(year, month - 1, day);
    if (calendar.getUTCFullYear() !== year || calendar.getUTCMonth() !== month - 1 || calendar.getUTCDate() !== day) {
      return null;
    }
    const timestamp = Date.parse(at.replace(" ", "T"));
    return Number.isFinite(timestamp) ? { type: "once", at: new Date(timestamp).toISOString() } : null;
  }
  if (typeof value.time !== "string" || !TIME.test(value.time)) return null;
  const time = value.time;
  if (value.type === "daily") return { type: "daily", time };
  if (value.type === "weekly" && typeof value.weekday === "number"
    && Number.isInteger(value.weekday) && value.weekday >= 0 && value.weekday <= 6) {
    return { type: "weekly", time, weekday: value.weekday };
  }
  if (value.type === "monthly" && typeof value.day === "number"
    && Number.isInteger(value.day) && value.day >= 1 && value.day <= 31) {
    return { type: "monthly", time, day: Math.min(value.day, 28) };
  }
  return null;
}

// v3.15 recurrence uses the local calendar so a daily task keeps its wall time through DST.
export function computeNextRun(input: unknown, from: Date): string | null {
  const schedule = normalizeSchedule(input);
  const at = from.getTime();
  if (!schedule || !Number.isFinite(at)) return null;
  if (schedule.type === "once") return Date.parse(schedule.at) > at ? schedule.at : null;

  const hour = Number(schedule.time.slice(0, 2));
  const minute = Number(schedule.time.slice(3));
  const year = from.getFullYear();
  const month = from.getMonth();
  const day = from.getDate();
  if (schedule.type === "monthly") {
    const candidate = new Date(year, month, schedule.day, hour, minute);
    return (candidate.getTime() > at ? candidate : new Date(year, month + 1, schedule.day, hour, minute)).toISOString();
  }
  const offset = schedule.type === "weekly" ? (schedule.weekday - from.getDay() + 7) % 7 : 0;
  const repeat = schedule.type === "weekly" ? 7 : 1;
  const candidate = new Date(year, month, day + offset, hour, minute);
  return (candidate.getTime() > at ? candidate : new Date(year, month, day + offset + repeat, hour, minute)).toISOString();
}

export function describeSchedule(schedule: Schedule): string {
  if (schedule.type === "daily") return `每天 ${schedule.time}`;
  if (schedule.type === "weekly") return `每周${"日一二三四五六".charAt(schedule.weekday)} ${schedule.time}`;
  if (schedule.type === "monthly") return `每月 ${schedule.day} 日 ${schedule.time}`;
  const date = new Date(schedule.at);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `仅一次 ${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function isTerminalTask(status: TaskStatus): boolean {
  return status === "done" || status === "failed" || status === "cancelled";
}

function taskRecords(draft: LocalCollections): TaskRecords {
  return ensureCollection(draft, TASK_COLLECTION) as TaskRecords;
}

function runRecords(draft: LocalCollections): RunRecords {
  return ensureCollection(draft, RUN_COLLECTION) as RunRecords;
}

function findTask(tasks: TaskRecords, id: string): HeadlessTask | undefined {
  return Object.hasOwn(tasks, id) ? tasks[id] : undefined;
}

export function newTaskBase(now: Date, title: string, origin = "mcp"): TaskBase {
  const at = now.toISOString();
  return {
    id: randomUUID(),
    status: "queued",
    title,
    origin,
    createdAt: at,
    updatedAt: at,
    nextRunAt: null,
    lastRunAt: null,
    awaitingUserStart: true,
    progress: 0,
    notify: true,
    budget: { ...DEFAULT_TASK_BUDGET },
    log: [],
    result: null,
    activeRun: null,
  };
}

export async function saveNewTask<T extends HeadlessTask>(store: LocalStore, task: T, signal?: AbortSignal): Promise<T> {
  return store.update((draft) => {
    signal?.throwIfAborted();
    taskRecords(draft)[task.id] = task;
    return task;
  });
}

function appendLog(task: HeadlessTask, at: string, line: string): void {
  task.updatedAt = at;
  task.log = [...task.log, { at, text: line }].slice(-TASK_LOG_LIMIT);
}

function stampGoalWallTime(task: GoalTask, run: TaskRun, end: number): void {
  if (!task.spent) task.spent = { turns: 0, calls: 0, costUsd: 0, measuredCostUsd: 0, costUnpriced: false };
  const elapsed = end - Date.parse(run.startedAt);
  task.spent.wallMs = Math.max(task.spent.wallMs ?? 0, (run.priorGoalWallMs ?? 0) + Math.max(0, elapsed));
}

function finishRun(
  task: HeadlessTask, runs: RunRecords, status: TaskRun["status"], at: string, orphaned = false,
): string | undefined {
  const runId = task.activeRun?.runId;
  const run = runId ? runs[runId] : undefined;
  if (run) {
    if (task.kind === "goal" && !orphaned) {
      const cutoff = task.activeRun?.leaseUntil ?? Date.parse(at);
      stampGoalWallTime(task, run, Math.min(Date.parse(at), cutoff));
    }
    run.status = status;
    run.finishedAt = at;
  }
  task.activeRun = null;
  return runId;
}

type TaskFailure = { ok: false; code: string; message: string; status?: TaskStatus; busy?: boolean };
type ChangedTask = { ok: true; task: HeadlessTask; changed: boolean };
type ManualSuccess = ChangedTask & {
  taskId: string;
  status: TaskStatus;
  nextRunAt: string | null;
  resident: boolean;
  started?: boolean;
  result?: TaskResult | null;
};
type ManualResult = TaskFailure | ManualSuccess;

const taskNotFound = (id: string): TaskFailure =>
  ({ ok: false, code: "E_TASK_NOT_FOUND", message: `没有这个任务 ${id}` });
const taskBusy = (): TaskFailure =>
  ({ ok: false, code: "E_LIMIT", message: "另一项定时任务正在执行", busy: true });
const taskDisabled = (message: string): TaskFailure => ({ ok: false, code: "E_TOOL_DISABLED", message });
const taskTransition = (status: TaskStatus, message: string): TaskFailure =>
  ({ ok: false, code: "E_TASK_TRANSITION", message, status });

export async function controlTask(
  store: LocalStore, id: string, action: "pause" | "cancel", now: Date, signal?: AbortSignal,
): Promise<TaskFailure | ChangedTask> {
  const at = now.toISOString();
  const changed = await store.update((draft) => {
    signal?.throwIfAborted();
    const task = findTask(taskRecords(draft), id);
    if (!task) return { response: taskNotFound(id) };
    if (isTerminalTask(task.status) || (action === "pause" && ["paused", "interrupted"].includes(task.status))) {
      return { response: { ok: true as const, task, changed: false } };
    }
    if (action === "pause") {
      const runningGoal = task.kind === "goal" && task.status === "running"
        && Boolean(task.activeRun && liveRuns.has(task.activeRun.runId));
      if (!runningGoal && !(task.kind === "scheduled" && task.status === "scheduled")) {
        return { response: {
          ok: false as const,
          code: "E_ARGS_INVALID",
          message: `任务此刻（${task.status}）不能暂停，可使用 cancel 取消`,
        } };
      }
    }
    const status = action === "cancel" ? "cancelled" : "paused";
    const runId = finishRun(task, runRecords(draft), status, at);
    task.status = status;
    if (task.kind === "scheduled") delete task.pendingSlot;
    if (status === "cancelled") {
      task.nextRunAt = null;
      task.awaitingUserStart = false;
    }
    appendLog(task, at, status === "paused" ? "已暂停，等待手动继续" : "已取消");
    return { response: { ok: true as const, task, changed: true }, runId };
  });
  if (changed.runId) liveRuns.get(changed.runId)?.abort();
  return changed.response;
}

function processIsAlive(pid: number): boolean {
  if (!Number.isSafeInteger(pid) || pid <= 0) return false;
  if (pid === process.pid) return true;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code !== "ESRCH";
  }
}

function writeNotice(
  draft: LocalCollections, id: string, task: HeadlessTask, at: string,
  level: "success" | "warn", title: string, body: string, conversationId?: string,
): void {
  if (!task.notify) return;
  ensureCollection(draft, NOTICE_COLLECTION)[id] = {
    id, taskId: task.id, level, title, body: body.slice(0, 200), at,
    ...(conversationId ? { link: { conversationId } } : {}),
  };
}

function recoverVerifiedGoal(task: GoalTask, draft: LocalCollections, runs: RunRecords, at: string): boolean {
  const checkpoint = task.goalCheckpoint;
  if (checkpoint?.phase !== "done" || !task.draft) return false;
  const runId = finishRun(task, runs, "done", at, true);
  task.status = "done";
  task.progress = 100;
  task.result = { ok: true, content: task.draft, summary: checkpoint.reason, at: task.lastRunAt ?? at };
  delete task.goalCheckpoint;
  appendLog(task, at, "已恢复通过自检的结果");
  if (runId) writeNotice(draft, runId, task, at, "success", task.title, checkpoint.reason);
  return true;
}

function interruptTasks(draft: LocalCollections, now: Date, ownedRuns?: ReadonlySet<string>): number {
  const at = now.toISOString();
  const runs = runRecords(draft);
  let interrupted = 0;
  for (const task of Object.values(taskRecords(draft))) {
    if (task.status !== "running" && (task.status !== "waiting" || !task.activeRun)) continue;
    const lease = task.activeRun;
    if (ownedRuns) {
      if (!lease || !ownedRuns.has(lease.runId)) continue;
    } else if (lease && lease.leaseUntil > now.getTime() && processIsAlive(lease.pid)) {
      continue;
    }

    if (task.kind === "goal" && recoverVerifiedGoal(task, draft, runs, at)) {
      interrupted += 1;
      continue;
    }
    const next = task.kind === "scheduled" && task.spec.schedule.type !== "once"
      ? computeNextRun(task.spec.schedule, now)
      : null;
    const runId = finishRun(task, runs, "interrupted", at, !ownedRuns);
    task.status = next ? "scheduled" : "interrupted";
    if (next) {
      task.nextRunAt = next;
      if (runId) writeNotice(draft, runId, task, at, "warn", "定时任务上次运行被中断", `${task.title}已按排期重排`);
    }
    appendLog(task, at, next ? "上次运行中断，已重新排期" : "上次运行中断，可手动继续或取消");
    interrupted += 1;
  }
  return interrupted;
}

function claimTask(
  task: ScheduledTask | GoalTask, runs: RunRecords, now: Date, trigger: Trigger,
): Claim {
  const runId = randomUUID();
  const at = now.toISOString();
  const run: TaskRun = {
    id: runId, taskId: task.id, trigger, startedAt: at, finishedAt: null, status: "running",
    scheduledFor: trigger === "manual" ? null : task.nextRunAt,
    ...(task.kind === "goal" ? { priorGoalWallMs: task.spent?.wallMs ?? 0 } : {}),
  };
  task.status = "running";
  if (task.kind === "scheduled") delete task.pendingSlot;
  task.lastRunAt = at;
  task.awaitingUserStart = false;
  if (task.kind === "scheduled") task.progress = 0;
  task.activeRun = { runId, pid: process.pid, leaseUntil: now.getTime() + RUNNER_STALE_MS };
  const source = trigger === "manual" ? "手动" : trigger === "catch-up" ? "补跑" : "到点";
  appendLog(task, at, `开始运行（${source}）`);
  runs[runId] = run;
  return { task, run };
}

const hasActiveSchedule = (tasks: TaskRecords) =>
  Object.values(tasks).some((task) => task.kind === "scheduled" && task.status === "running");

export const MANUAL_TASK_ACTIONS = ["resume", "start", "run", "pause", "cancel"] as const;
type ManualAction = typeof MANUAL_TASK_ACTIONS[number];
type Switch = boolean | (() => boolean);
type SchedulerOptions = {
  store: LocalStore;
  execute: TaskExecutor;
  now?: () => Date;
  enabled?: Switch;
  goalEnabled?: Switch;
  allowModel?: boolean | ((task: ScheduledTask | GoalTask) => boolean);
  intervalMs?: number;
  firstDelayMs?: number;
  hopTimeoutMs?: number;
  onError?: (error: unknown) => void;
};
type TickResult = { enabled: boolean; due: number; ran: number; skipped: number; busy: boolean };

const positiveMs = (value: number | undefined, fallback: number) =>
  value !== undefined && Number.isFinite(value) && value > 0 ? value : fallback;
const clip = (value: unknown, size: number) => typeof value === "string" ? value.slice(0, size) : undefined;

export function createScheduler(options: SchedulerOptions) {
  const { store, execute, onError } = options;
  const now = options.now ?? (() => new Date());
  const intervalMs = positiveMs(options.intervalMs, TICK_INTERVAL_MS);
  const firstDelayMs = options.firstDelayMs === 0 ? 0 : positiveMs(options.firstDelayMs, 3000);
  const enabled = () => typeof options.enabled === "function" ? options.enabled() : options.enabled === true;
  const goalEnabled = () => typeof options.goalEnabled === "function" ? options.goalEnabled() : options.goalEnabled === true;
  const canExecute = (task: ScheduledTask | GoalTask) => {
    if (task.kind === "scheduled" && task.spec.kind === "zeri-reminder") return true;
    return typeof options.allowModel === "function" ? options.allowModel(task) : options.allowModel === true;
  };
  const modelDisabled = () => taskDisabled("此任务需要模型，需先启用无头分析");
  const operations = new Set<Promise<unknown>>();
  const ownedRuns = new Set<string>();
  let running = false;
  let generation = 0;
  let firstTimer: NodeJS.Timeout | undefined;
  let periodicTimer: NodeJS.Timeout | undefined;
  let last: (TickResult & { at: string }) | null = null;

  function track<T>(operation: Promise<T>): Promise<T> {
    operations.add(operation);
    const remove = () => operations.delete(operation);
    void operation.then(remove, remove);
    return operation;
  }

  function recover(): Promise<number> {
    return store.update((draft) => interruptTasks(draft, now()));
  }

  function activeTask(claim: Claim): HeadlessTask | undefined {
    return store.read<HeadlessTask>(TASK_COLLECTION, claim.task.id);
  }

  async function renew(claim: Claim): Promise<boolean> {
    return store.update((draft) => {
      const task = findTask(taskRecords(draft), claim.task.id);
      const timestamp = now().getTime();
      if (task?.activeRun?.runId !== claim.run.id || task.activeRun.leaseUntil <= timestamp) return false;
      task.activeRun.leaseUntil = timestamp + RUNNER_STALE_MS;
      if (task.kind === "goal") stampGoalWallTime(task, claim.run, timestamp);
      return true;
    });
  }

  async function checkpointGoal(claim: Claim, signal: AbortSignal, state: GoalProgress): Promise<void> {
    await store.update((draft) => {
      signal.throwIfAborted();
      const task = findTask(taskRecords(draft), claim.task.id);
      const at = now();
      if (task?.kind !== "goal" || task.status !== "running" || task.activeRun?.runId !== claim.run.id
        || task.activeRun.leaseUntil <= at.getTime()) {
        throw Error("目标任务已停止");
      }
      task.spent = { ...state.spent, wallMs: task.spent?.wallMs };
      stampGoalWallTime(task, claim.run, at.getTime());
      if ((task.spent.wallMs ?? 0) >= task.budget.maxWallMinutes * 60_000) return false;
      task.progress = Math.min(95, Math.round(state.spent.turns / task.budget.maxTurns * 100));
      if (state.draft !== undefined) task.draft = state.draft.slice(0, TASK_RESULT_LIMIT);
      if (state.checkpoint) task.goalCheckpoint = state.checkpoint;
      if (state.checkpoint === null) delete task.goalCheckpoint;
      if (state.verdict) {
        const labels = { done: "达成", continue: "继续", blocked: "需要介入", invalid: "判定无效" };
        appendLog(task, at.toISOString(), `第 ${state.spent.turns} 轮自检 · ${labels[state.verdict]}`);
      } else {
        task.updatedAt = at.toISOString();
      }
      return true;
    }).then((withinBudget) => {
      if (!withinBudget) throw new GoalWallBudgetError();
    });
  }

  function complete(claim: Claim, result: TaskExecutionResult): Promise<HeadlessTask | undefined> {
    return store.update((draft) => {
      const task = findTask(taskRecords(draft), claim.task.id);
      if (!task || task.activeRun?.runId !== claim.run.id || task.status !== "running") return task;
      const at = now().toISOString();
      const next = task.kind === "scheduled"
        ? computeNextRun(task.spec.schedule, new Date(claim.run.startedAt))
        : null;
      if (task.kind === "goal" && result.spent) task.spent = { ...result.spent, wallMs: task.spent?.wallMs };
      const run = task.activeRun;
      if (task.kind === "goal") {
        stampGoalWallTime(task, claim.run, Math.min(Date.parse(at), run.leaseUntil));
        if (result.ok && (task.spent?.wallMs ?? 0) >= task.budget.maxWallMinutes * 60_000) {
          result = { ...result, ok: false, outcome: "failed", error: GOAL_WALL_BUDGET };
        }
      }
      const status = result.ok ? "done" : task.kind === "goal" && result.outcome === "waiting" ? "waiting" : "failed";
      finishRun(task, runRecords(draft), status, at);
      task.status = next ? "scheduled" : status;
      task.nextRunAt = next;
      if (result.ok || task.kind === "scheduled") task.progress = result.ok ? 100 : 0;
      if (task.kind === "goal") delete task.goalCheckpoint;
      task.result = {
        ok: result.ok,
        at: claim.run.startedAt,
        summary: clip(result.summary, 400),
        content: clip(result.content, TASK_RESULT_LIMIT),
        error: clip(result.error, 400),
        conversationId: clip(result.conversationId, 120),
      };
      const note = result.ok ? task.result.summary || "已完成" : task.result.error || "执行失败";
      appendLog(task, at, note);
      writeNotice(draft, claim.run.id, task, at, result.ok ? "success" : "warn", task.title, note, task.result.conversationId);
      return task;
    });
  }

  async function runClaim(claim: Claim, currentGeneration: number): Promise<HeadlessTask | undefined> {
    if (currentGeneration !== generation) {
      await store.update((draft) => interruptTasks(draft, now(), new Set([claim.run.id])));
      return activeTask(claim);
    }
    const controller = new AbortController();
    ownedRuns.add(claim.run.id);
    liveRuns.set(claim.run.id, controller);
    const stop = (reason: string) => controller.abort(reason);
    const heartbeat = setInterval(() => {
      void renew(claim).then((active) => {
        if (!active) stop("运行已结束");
      }, (error) => {
        stop("任务运行记录无法续期");
        onError?.(error);
      });
    }, RUNNER_HEARTBEAT_MS);
    const limit = claim.task.budget.maxWallMinutes * 60_000;
    const remaining = claim.task.kind === "goal"
      ? limit - (claim.run.priorGoalWallMs ?? 0) - Math.max(0, now().getTime() - Date.parse(claim.run.startedAt))
      : limit;
    const timeoutMs = Math.min(positiveMs(options.hopTimeoutMs, limit), remaining);
    const timeoutMessage = claim.task.kind === "goal" && timeoutMs === remaining ? GOAL_WALL_BUDGET : "任务执行超时";
    const timeout = setTimeout(() => stop(timeoutMessage), Math.max(1, timeoutMs));
    heartbeat.unref();
    timeout.unref();

    try {
      const current = activeTask(claim);
      if (current?.activeRun?.runId !== claim.run.id) return current;
      if (!canExecute(claim.task)) return await complete(claim, { ok: false, error: modelDisabled().message });
      if (timeoutMs <= 0) return await complete(claim, { ok: false, error: timeoutMessage });
      const aborted = new Promise<TaskExecutionResult>((resolve) => {
        controller.signal.addEventListener("abort", () => {
          const reason = controller.signal.reason;
          resolve({ ok: false, error: typeof reason === "string" ? reason : "任务已停止" });
        }, { once: true });
      });
      const execution = Promise.resolve().then(async () => {
        controller.signal.throwIfAborted();
        const result = await execute(claim.task, {
          now: new Date(claim.run.startedAt),
          signal: controller.signal,
          trigger: claim.run.trigger,
          runId: claim.run.id,
          progress: (state) => checkpointGoal(claim, controller.signal, state),
        });
        return result && typeof result.ok === "boolean" ? result : { ok: false, error: "任务未返回有效结果" };
      }).catch((error): TaskExecutionResult => ({
        ok: false, error: error instanceof GoalWallBudgetError ? GOAL_WALL_BUDGET : "任务执行失败",
      }));
      return await complete(claim, await Promise.race([execution, aborted]));
    } finally {
      clearInterval(heartbeat);
      clearTimeout(timeout);
      liveRuns.delete(claim.run.id);
      ownedRuns.delete(claim.run.id);
    }
  }

  async function runTick(): Promise<TickResult> {
    const result: TickResult = { enabled: enabled(), due: 0, ran: 0, skipped: 0, busy: false };
    const currentGeneration = generation;
    const at = now();
    const atIso = at.toISOString();
    if (!result.enabled) {
      last = { ...result, at: atIso };
      return result;
    }
    const timestamp = at.getTime();
    const claim = await store.update((draft) => {
      interruptTasks(draft, at);
      const tasks = taskRecords(draft);
      result.busy = hasActiveSchedule(tasks);
      const metadata = ensureCollection(draft, SCHEDULER_COLLECTION);
      const lastTickAt = typeof metadata[METADATA_KEY] === "number" ? metadata[METADATA_KEY] : null;
      metadata[METADATA_KEY] = timestamp;
      const due = Object.values(tasks)
        .filter((task): task is ScheduledTask => task.kind === "scheduled" && task.status === "scheduled"
          && task.nextRunAt !== null && Date.parse(task.nextRunAt) <= timestamp)
        .sort((left, right) => Date.parse(left.nextRunAt!) - Date.parse(right.nextRunAt!)
          || right.updatedAt.localeCompare(left.updatedAt));
      result.due = due.length;

      let selected: Claim | undefined;
      for (const task of due) {
        const slot = task.nextRunAt!;
        const dueAt = Date.parse(slot);
        const pending = task.pendingSlot?.at === slot ? task.pendingSlot.trigger : undefined;
        const missed = !pending && timestamp - dueAt > 2 * intervalMs && (lastTickAt === null || lastTickAt < dueAt);
        if (missed && task.missedPolicy === "skip") {
          const next = computeNextRun(task.spec.schedule, at);
          if (!next) {
            task.status = "done";
            task.result = { ok: true, summary: "错过且不补跑（仅一次）", at: atIso };
          }
          appendLog(task, atIso, `错过 ${task.nextRunAt} 的运行，已按策略跳过`);
          task.nextRunAt = next;
          result.skipped += 1;
          continue;
        }
        const trigger = pending ?? (missed ? "catch-up" : "timer");
        if (!result.busy && !selected) {
          selected = claimTask(task, runRecords(draft), at, trigger);
        } else {
          // Persist the decision before advancing the heartbeat, including during a catch-up backlog.
          task.pendingSlot = { at: slot, trigger };
        }
      }
      result.ran = selected ? 1 : 0;
      return selected;
    });
    if (claim) await runClaim(claim, currentGeneration);
    if (!result.busy) last = { ...result, at: atIso };
    return result;
  }

  function tick() {
    return track(runTick());
  }

  async function start(): Promise<boolean> {
    if (running) return true;
    running = true;
    const currentGeneration = generation;
    try {
      await track(recover());
      if (!running || currentGeneration !== generation) return false;
      const fire = () => {
        void tick().catch((error) => onError?.(error));
      };
      firstTimer = setTimeout(fire, firstDelayMs);
      firstTimer.unref();
      periodicTimer = setInterval(fire, intervalMs);
      periodicTimer.unref();
      return true;
    } catch (error) {
      if (currentGeneration === generation) running = false;
      throw error;
    }
  }

  async function stop(): Promise<void> {
    running = false;
    generation += 1;
    clearTimeout(firstTimer);
    clearInterval(periodicTimer);
    const active = new Set(ownedRuns);
    try {
      if (active.size > 0) await store.update((draft) => interruptTasks(draft, now(), active));
    } finally {
      for (const runId of active) liveRuns.get(runId)?.abort();
      await Promise.allSettled([...operations]);
    }
  }

  const manualSuccess = (task: HeadlessTask, changed: boolean): ManualSuccess =>
    ({ ok: true, changed, task, taskId: task.id, status: task.status, nextRunAt: task.nextRunAt, resident: running });

  async function runManual(id: string, action: ManualAction): Promise<ManualResult> {
    if (!MANUAL_TASK_ACTIONS.includes(action)) return { ok: false, code: "E_ARGS_INVALID", message: "任务操作无效" };
    const at = now();
    const currentGeneration = generation;
    if (action === "pause" || action === "cancel") {
      const result = await controlTask(store, id, action, at);
      return result.ok ? manualSuccess(result.task, result.changed) : result;
    }
    const prepared = await store.update((draft) => {
      interruptTasks(draft, at);
      const tasks = taskRecords(draft);
      const task = findTask(tasks, id);
      if (!task) return { error: taskNotFound(id) };
      if (task.kind === "scheduled") {
        if (!enabled()) return { error: taskDisabled("定时任务开关未启用") };
        if (action === "resume") {
          if (task.status !== "paused" && task.status !== "interrupted") {
            return { error: taskTransition(task.status, "任务此刻无法继续排期") };
          }
          const next = computeNextRun(task.spec.schedule, at);
          task.status = next ? "scheduled" : "done";
          task.nextRunAt = next;
          delete task.pendingSlot;
          task.awaitingUserStart = false;
          if (!next) task.result = { ok: true, summary: "排期已过期（仅一次）", at: at.toISOString() };
          appendLog(task, at.toISOString(), next ? `继续运行，下次 ${next}` : "排期已过期（仅一次）");
          return { resumed: task };
        }
        if (action === "run" && hasActiveSchedule(tasks)) return { error: taskBusy() };
        if (action !== "run" || task.status !== "scheduled") {
          return { error: taskTransition(task.status, "已排期的定时任务可立即运行") };
        }
      } else {
        if (task.kind !== "goal" || action === "run") {
          return { error: taskTransition(task.status, "目标任务可通过 start 开始或继续") };
        }
        if (!goalEnabled()) return { error: taskDisabled("目标任务开关未启用") };
        if (!running) return { error: taskDisabled("目标任务需要常驻服务") };
        if (!["queued", "paused", "interrupted", "waiting"].includes(task.status)) {
          return { error: taskTransition(task.status, "任务此刻无法开始") };
        }
      }
      if (!canExecute(task)) return { error: modelDisabled() };
      return { claim: claimTask(task, runRecords(draft), at, "manual") };
    });
    if (prepared.error) return prepared.error;
    if (prepared.resumed) return manualSuccess(prepared.resumed, true);
    const claim = prepared.claim;
    const operation = track(runClaim(claim, currentGeneration));
    if (running) {
      void operation.catch((error) => onError?.(error));
      return { ...manualSuccess(claim.task, true), started: true };
    }
    const task = await operation;
    if (!task) return taskNotFound(id);
    return { ...manualSuccess(task, true), result: task.result };
  }

  return {
    start,
    stop,
    recover,
    tick,
    manual: (id: string, action: ManualAction) => track(runManual(id, action)),
    status() {
      const lastTick = store.read<number>(SCHEDULER_COLLECTION, METADATA_KEY);
      return {
        running, enabled: enabled(), goalTasks: goalEnabled(), intervalMs, last,
        lastTickAt: typeof lastTick === "number" ? new Date(lastTick).toISOString() : null,
      };
    },
  };
}
