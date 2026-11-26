import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  computeNextRun,
  createScheduler,
  normalizeSchedule,
  type HeadlessTask,
  type TaskExecutor,
} from "../src/headless/scheduler.js";
import { createLocalStore, type LocalStore } from "../src/headless/store.js";
import type { LocalTool } from "../src/headless/toolTypes.js";
import { taskTools } from "../src/headless/tools/tasks.js";

describe("v3.15 headless tasks", () => {
  let directory: string;
  let store: LocalStore;
  let clock: Date;
  const connections: LocalStore[] = [];
  const schedulers: ReturnType<typeof createScheduler>[] = [];
  const now = () => clock;

  async function connect() {
    const connection = await createLocalStore(directory);
    connections.push(connection);
    return connection;
  }

  function scheduler(options: Partial<Parameters<typeof createScheduler>[0]> = {}) {
    const execute = vi.fn<TaskExecutor>().mockResolvedValue({ ok: true, summary: "Synthetic reminder" });
    const service = createScheduler({ store, now, execute, enabled: true, ...options });
    schedulers.push(service);
    return { service, execute };
  }

  function call(name: string, args: Record<string, unknown>) {
    const tool = taskTools.find((item) => item.name === name);
    if (!tool) throw new Error(`Missing task tool ${name}`);
    const noOutbound = () => Promise.reject(new Error("Task tools must stay local"));
    const context: Parameters<LocalTool["run"]>[1] = {
      store,
      now,
      schedulerEnabled: true,
      goalTasksEnabled: true,
      signal: new AbortController().signal,
      progress: vi.fn(),
      core: noOutbound,
      requestCore: noOutbound,
      web: noOutbound,
      invokeTool: noOutbound,
      source: () => ({}),
      techniques: () => [{ key: "synthetic", label: "Synthetic technique", chart: true, case: true, compute: true }],
      privateRead: true,
      exportDocuments: false,
      clientName: "synthetic",
    };
    return tool.run(args, context);
  }

  async function create(args: Record<string, unknown> = {}) {
    const result = await call("schedule_task", {
      kind: "zeri-reminder",
      schedule: { type: "once", at: new Date(clock.getTime() + 60_000).toISOString() },
      ...args,
    });
    expect(result).toMatchObject({ ok: true, data: { status: "paused", awaitingUserStart: true } });
    return (result as { data: { taskId: string } }).data.taskId;
  }

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), "horosa-headless-scheduler-"));
    store = await connect();
    clock = new Date(2026, 9, 7, 8, 0);
  });

  afterEach(async () => {
    for (const service of schedulers.splice(0)) await service.stop();
    for (const connection of connections.splice(0)) await connection.close();
    await rm(directory, { recursive: true, force: true });
  });

  it("computes strictly future slots using local wall time and clamps month days at 28", () => {
    expect(normalizeSchedule({ type: "monthly", time: "08:00", day: 31 }))
      .toEqual({ type: "monthly", time: "08:00", day: 28 });
    expect(normalizeSchedule({ type: "weekly", time: "8:00", weekday: 3 })).toBeNull();
    expect(normalizeSchedule({ type: "once", at: "2026-02-30 08:00" })).toBeNull();
    expect(computeNextRun({ type: "daily", time: "08:00" }, clock))
      .toEqual(new Date(2026, 9, 8, 8, 0).toISOString());
    expect(computeNextRun({ type: "weekly", time: "08:00", weekday: 3 }, clock))
      .toEqual(new Date(2026, 9, 14, 8, 0).toISOString());
    expect(computeNextRun({ type: "monthly", time: "08:00", day: 28 }, clock))
      .toEqual(new Date(2026, 9, 28, 8, 0).toISOString());
    expect(computeNextRun({ type: "once", at: clock.toISOString() }, clock)).toBeNull();
  });

  it("requires explicit resume and preserves the v3.15 pause and cancel tool contract", async () => {
    const { service, execute } = scheduler();
    const taskId = await create({ schedule: { type: "daily", time: "08:01" } });
    expect(await call("control_task", { taskId, action: "resume" })).toMatchObject({
      ok: false, code: "E_ARGS_INVALID",
    });
    expect(await service.manual(taskId, "run")).toMatchObject({ ok: false, status: "paused" });
    clock = new Date(2026, 9, 7, 8, 5);
    expect(await service.tick()).toMatchObject({ due: 0, ran: 0 });
    expect(execute).not.toHaveBeenCalled();
    expect(await service.manual(taskId, "resume")).toMatchObject({
      ok: true, status: "scheduled", nextRunAt: new Date(2026, 9, 8, 8, 1).toISOString(),
    });
    expect(await call("control_task", { taskId, action: "pause" })).toMatchObject({
      ok: true, data: { taskId, action: "pause", status: "paused", changed: true },
    });
    expect(await call("control_task", { taskId, action: "pause" })).toMatchObject({
      ok: true, data: { status: "paused", changed: false },
    });
    expect(await call("control_task", { taskId, action: "cancel" })).toMatchObject({
      ok: true, data: { status: "cancelled", changed: true },
    });
    expect(await call("control_task", { taskId, action: "cancel" })).toMatchObject({
      ok: true, data: { status: "cancelled", changed: false },
    });
    expect(await service.manual(taskId, "resume")).toMatchObject({ ok: false, status: "cancelled" });
    expect(await call("control_task", { taskId: "missing", action: "cancel" })).toMatchObject({
      ok: false, code: "E_TASK_NOT_FOUND",
    });
  });

  it("persists pending tasks across an actual store reopen and honors both missed policies", async () => {
    const first = scheduler().service;
    const paused = await create();
    const skipped = await create();
    const caughtUp = await create({
      schedule: { type: "daily", time: "08:01" },
      missedPolicy: "catch-up",
    });
    await first.manual(skipped, "resume");
    await first.manual(caughtUp, "resume");
    await store.close();
    store = await connect();
    clock = new Date(2026, 9, 10, 8, 5);
    const { service, execute } = scheduler();
    expect(await service.tick()).toEqual({ enabled: true, due: 2, ran: 1, skipped: 1, busy: false });
    expect(execute).toHaveBeenCalledWith(
      expect.objectContaining({ id: caughtUp }),
      expect.objectContaining({ trigger: "catch-up" }),
    );
    expect(store.read<HeadlessTask>("tasks", paused)?.status).toBe("paused");
    expect(store.read<HeadlessTask>("tasks", skipped)?.status).toBe("done");
    expect(store.read<HeadlessTask>("tasks", caughtUp)).toMatchObject({
      status: "scheduled", nextRunAt: new Date(2026, 9, 11, 8, 1).toISOString(),
    });
    expect(await service.tick()).toMatchObject({ ran: 0, due: 0 });
  });

  it("retains catch-up decisions across a backed up queue and still skips missed work", async () => {
    const first = scheduler();
    const earliest = await create({
      schedule: { type: "once", at: new Date(2026, 9, 7, 8, 1).toISOString() },
      missedPolicy: "catch-up",
    });
    const skipped = await create({ schedule: { type: "once", at: new Date(2026, 9, 7, 8, 2).toISOString() } });
    const queued = await create({
      schedule: { type: "once", at: new Date(2026, 9, 7, 8, 3).toISOString() },
      missedPolicy: "catch-up",
    });
    for (const taskId of [earliest, skipped, queued]) await first.service.manual(taskId, "resume");
    clock = new Date(2026, 9, 7, 9, 0);
    expect(await first.service.tick()).toMatchObject({ due: 3, ran: 1, skipped: 1 });
    expect(first.execute).toHaveBeenCalledWith(
      expect.objectContaining({ id: earliest }), expect.objectContaining({ trigger: "catch-up" }),
    );
    expect(store.read<HeadlessTask>("tasks", skipped)?.status).toBe("done");
    await store.close();
    store = await connect();
    const resumed = scheduler();
    expect(await resumed.service.tick()).toMatchObject({ due: 1, ran: 1, skipped: 0 });
    expect(resumed.execute).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ id: queued }), expect.objectContaining({ trigger: "catch-up" }),
    );
  });

  it("remembers when a second job became due during a long resident run", async () => {
    let finish!: (value: { ok: true }) => void;
    const execute = vi.fn<TaskExecutor>()
      .mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }))
      .mockResolvedValue({ ok: true });
    const { service } = scheduler({ execute });
    const first = await create();
    const queued = await create({ schedule: { type: "once", at: new Date(2026, 9, 7, 8, 2).toISOString() } });
    await service.manual(first, "resume");
    await service.manual(queued, "resume");
    clock = new Date(2026, 9, 7, 8, 1);
    const inFlight = service.tick();
    await vi.waitFor(() => expect(execute).toHaveBeenCalledOnce());
    clock = new Date(2026, 9, 7, 8, 2);
    expect(await service.tick()).toMatchObject({ busy: true, ran: 0 });
    clock = new Date(2026, 9, 7, 8, 10);
    finish({ ok: true });
    await inFlight;
    expect(await service.tick()).toMatchObject({ ran: 1, skipped: 0 });
    expect(execute).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: queued }), expect.objectContaining({ trigger: "timer" }),
    );
  });

  it("claims each slot once across connections and delivers cancelled tasks no late result", async () => {
    let finish!: (value: { ok: true; summary: string }) => void;
    const blocked = vi.fn<TaskExecutor>().mockImplementation(() => new Promise((resolve) => {
      finish = resolve;
    }));
    const first = scheduler({ execute: blocked }).service;
    const second = scheduler({ store: await connect() });
    const taskId = await create();
    await first.manual(taskId, "resume");
    clock = new Date(2026, 9, 7, 8, 1);

    const inFlight = first.tick();
    await vi.waitFor(() => expect(blocked).toHaveBeenCalledOnce());
    expect(await second.service.tick()).toMatchObject({ busy: true, ran: 0 });
    expect(await second.service.manual(taskId, "run")).toMatchObject({ ok: false, code: "E_LIMIT", busy: true });
    expect(second.execute).not.toHaveBeenCalled();
    expect(await call("control_task", { taskId, action: "pause" })).toMatchObject({
      ok: false, code: "E_ARGS_INVALID",
    });
    expect(await call("control_task", { taskId, action: "cancel" })).toMatchObject({
      ok: true, data: { status: "cancelled", changed: true },
    });
    expect(blocked.mock.calls[0]?.[1].signal.aborted).toBe(true);
    finish({ ok: true, summary: "late private result" });
    await inFlight;
    expect(store.read<HeadlessTask>("tasks", taskId)).toMatchObject({ status: "cancelled", result: null });
    expect(store.list("taskRuns")).toEqual([expect.objectContaining({ taskId, status: "cancelled" })]);
  });

  it("recovers orphaned recurring work while leaving a one-time run interrupted", async () => {
    const recurring = await create({ schedule: { type: "daily", time: "08:01" } });
    const once = await create();
    const orphanTime = new Date(2026, 9, 7, 8, 1).toISOString();
    await store.update((draft) => {
      const tasks = draft.tasks!;
      for (const taskId of [recurring, once]) {
        tasks[taskId] = {
          ...(tasks[taskId] as HeadlessTask),
          status: "running",
          lastRunAt: orphanTime,
          activeRun: { runId: `lost-${taskId}`, pid: process.pid, leaseUntil: Date.parse(orphanTime) },
        };
      }
    });
    await store.close();
    store = await connect();
    clock = new Date(2026, 9, 7, 9, 0);
    const { service, execute } = scheduler();
    expect(await service.recover()).toBe(2);
    expect(await service.recover()).toBe(0);
    expect(store.read<HeadlessTask>("tasks", recurring)).toMatchObject({
      status: "scheduled", nextRunAt: new Date(2026, 9, 8, 8, 1).toISOString(),
    });
    expect(store.read<HeadlessTask>("tasks", once)?.status).toBe("interrupted");
    expect(await service.manual(once, "resume")).toMatchObject({ ok: true, status: "done" });
    expect(execute).not.toHaveBeenCalled();
  });

  it("runs due jobs on a resident timer without an explicit tick and gates model execution", async () => {
    const { service, execute } = scheduler({ intervalMs: 25, firstDelayMs: 5 });
    const model = await create({ kind: "custom-prompt", prompt: "Synthetic prompt" });
    const reminder = await create();
    await service.manual(model, "resume");
    await service.manual(reminder, "resume");
    expect(await service.manual(model, "run")).toMatchObject({ ok: false, code: "E_TOOL_DISABLED" });
    expect(execute).not.toHaveBeenCalled();
    clock = new Date(2026, 9, 7, 8, 1);
    await service.start();
    await vi.waitFor(() => expect(store.read<HeadlessTask>("tasks", reminder)?.status).toBe("done"));
    expect(store.read<HeadlessTask>("tasks", model)?.status).toBe("failed");
    expect(execute).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ id: reminder }),
      expect.objectContaining({ trigger: "timer" }),
    );
  });

  it("times out an unresponsive job and persists its failure and local notification", async () => {
    const execute = vi.fn<TaskExecutor>().mockImplementation(() => new Promise(() => {}));
    const { service } = scheduler({ execute, hopTimeoutMs: 25 });
    const taskId = await create();
    await service.manual(taskId, "resume");
    clock = new Date(2026, 9, 7, 8, 1);
    expect(await service.tick()).toMatchObject({ ran: 1 });
    expect(execute.mock.calls[0]?.[1].signal.aborted).toBe(true);
    expect(store.read<HeadlessTask>("tasks", taskId)).toMatchObject({
      status: "failed", result: { ok: false, error: "任务执行超时" },
    });
    expect(store.list("taskRuns")).toEqual([expect.objectContaining({ taskId, status: "failed" })]);
    expect(store.list("taskNotices")).toEqual([expect.objectContaining({ taskId, level: "warn" })]);
  });

  it("interrupts active work on shutdown and preserves the recurring task for the next process", async () => {
    const execute = vi.fn<TaskExecutor>().mockImplementation(() => new Promise(() => {}));
    const { service } = scheduler({ execute });
    const taskId = await create({ schedule: { type: "daily", time: "08:01" } });
    await service.manual(taskId, "resume");
    clock = new Date(2026, 9, 7, 8, 1);
    const inFlight = service.tick();
    await vi.waitFor(() => expect(execute).toHaveBeenCalledOnce());
    await service.stop();
    await inFlight;
    expect(execute.mock.calls[0]?.[1].signal.aborted).toBe(true);
    await store.close();
    store = await connect();
    expect(store.read<HeadlessTask>("tasks", taskId)).toMatchObject({
      status: "scheduled", nextRunAt: new Date(2026, 9, 8, 8, 1).toISOString(), activeRun: null,
    });
    expect(store.list("taskRuns")).toEqual([expect.objectContaining({ taskId, status: "interrupted" })]);
  });

  it("runs only a manually started resident goal and pauses its live controller", async () => {
    const execute = vi.fn<TaskExecutor>().mockImplementation(() => new Promise(() => {}));
    const { service } = scheduler({ execute, allowModel: true, goalEnabled: true });
    const created = await call("create_goal_task", {
      goal: "Synthetic long-running goal",
      successCriteria: "The result is ready",
      budget: { maxTurns: 2 },
      sourceCid: "synthetic-only",
      techniques: ["synthetic"],
      autoStart: true,
    });
    expect(created).toMatchObject({
      ok: true, data: { status: "queued", autoStart: false, awaitingUserStart: true, budget: { maxTurns: 2 } },
    });
    const taskId = (created as { data: { taskId: string } }).data.taskId;
    expect(await call("control_task", { action: "pause", taskId })).toMatchObject({
      ok: false, code: "E_ARGS_INVALID",
    });
    expect(await service.manual(taskId, "start")).toMatchObject({ ok: false, code: "E_TOOL_DISABLED" });
    await service.start();
    expect(execute).not.toHaveBeenCalled();
    expect(await service.manual(taskId, "start")).toMatchObject({ ok: true, status: "running", started: true });
    await vi.waitFor(() => expect(execute).toHaveBeenCalledOnce());
    expect(execute.mock.calls[0]?.[0].spec).toMatchObject({ sourceCid: "synthetic-only", techniques: ["synthetic"] });
    expect(await call("control_task", { taskId, action: "pause" })).toMatchObject({
      ok: true, data: { status: "paused", changed: true },
    });
    expect(execute.mock.calls[0]?.[1].signal.aborted).toBe(true);
    expect(store.list("taskRuns")).toEqual([expect.objectContaining({ taskId, status: "paused" })]);
  });

  it("persists progress and waiting state across restart and fences stale goal checkpoints", async () => {
    const usage = { turns: 2, calls: 4, costUsd: null, costUnpriced: true, measuredCostUsd: 0 };
    const execute = vi.fn<TaskExecutor>().mockImplementation(async (_task, { progress }) => {
      await progress({ phase: "judge", verdict: "blocked", draft: "The partial deliverable", spent: usage });
      return { ok: false, outcome: "waiting", spent: usage, error: "Missing a fact" };
    });
    const first = scheduler({ execute, allowModel: true, goalEnabled: true }).service;
    const created = await call("create_goal_task", { goal: "Synthetic goal" });
    const taskId = (created as { data: { taskId: string } }).data.taskId;
    await first.start();
    await first.manual(taskId, "start");
    await vi.waitFor(() => expect(store.read<HeadlessTask>("tasks", taskId)?.status).toBe("waiting"));
    expect(await call("get_task", { taskId })).toMatchObject({
      ok: true, data: { taskId, status: "waiting", progress: 25, spent: usage },
    });
    expect(store.list("taskRuns")).toEqual([expect.objectContaining({ taskId, status: "waiting" })]);
    await first.stop();
    await store.close();
    store = await connect();

    const second = scheduler({ allowModel: true, goalEnabled: true });
    await second.service.start();
    expect(store.read<HeadlessTask>("tasks", taskId)?.status).toBe("waiting");
    expect(await second.service.manual(taskId, "resume")).toMatchObject({ ok: true, started: true });
    await vi.waitFor(() => expect(second.execute).toHaveBeenCalledWith(
      expect.objectContaining({ spent: { ...usage, wallMs: 0 }, draft: "The partial deliverable" }), expect.anything(),
    ));
    const obsoleteProgress = execute.mock.calls[0]![1].progress;
    await expect(obsoleteProgress({ phase: "generate", draft: "Stale draft", spent: usage })).rejects.toThrow();
    expect(store.read<HeadlessTask>("tasks", taskId)).toMatchObject({ spent: usage, draft: "The partial deliverable" });
  });

  it("charges cumulative active wall time for a goal across pause and manual resume", async () => {
    const execute = vi.fn<TaskExecutor>().mockImplementation(() => new Promise(() => {}));
    const { service } = scheduler({ execute, allowModel: true, goalEnabled: true });
    const created = await call("create_goal_task", { goal: "Synthetic wall-time budget", budget: { maxWallMinutes: 1 } });
    const taskId = (created as { data: { taskId: string } }).data.taskId;
    await service.start();
    await service.manual(taskId, "start");
    await vi.waitFor(() => expect(execute).toHaveBeenCalledOnce());
    clock = new Date(clock.getTime() + 59_900);
    await service.manual(taskId, "pause");
    expect(store.read<HeadlessTask>("tasks", taskId)).toMatchObject({ status: "paused", spent: { wallMs: 59_900 } });

    clock = new Date(clock.getTime() + 60 * 60 * 1000);
    await service.manual(taskId, "resume");
    await vi.waitFor(() => expect(execute).toHaveBeenCalledTimes(2));
    clock = new Date(clock.getTime() + 100);
    await vi.waitFor(() => expect(store.read<HeadlessTask>("tasks", taskId)?.status).toBe("failed"));
    expect(store.read<HeadlessTask>("tasks", taskId)).toMatchObject({
      spent: { wallMs: 60_000 }, result: { ok: false, error: "目标任务已用尽时长预算" },
    });
  });

  it("recovers a durably verified goal without dispatching another provider request", async () => {
    const created = await call("create_goal_task", { goal: "Durably verified synthetic goal" });
    const taskId = (created as { data: { taskId: string } }).data.taskId;
    const at = clock.toISOString();
    await store.update((draft) => {
      const task = draft.tasks![taskId] as Extract<HeadlessTask, { kind: "goal" }>;
      task.status = "running";
      task.goalCheckpoint = { phase: "done", reason: "All criteria are met" };
      task.draft = "The verified deliverable";
      task.spent = { turns: 1, calls: 2, costUsd: 0, measuredCostUsd: 0, costUnpriced: false, wallMs: 2000 };
      task.activeRun = { runId: "lost-verified-run", pid: process.pid, leaseUntil: clock.getTime() };
      draft.taskRuns = { "lost-verified-run": {
        id: "lost-verified-run", taskId, status: "running", startedAt: at, finishedAt: null, priorGoalWallMs: 0,
      } };
    });
    clock = new Date(clock.getTime() + 86_400_000);
    const { service, execute } = scheduler({ goalEnabled: true });
    expect(await service.recover()).toBe(1);
    expect(execute).not.toHaveBeenCalled();
    expect(store.read<HeadlessTask>("tasks", taskId)).toMatchObject({
      status: "done", progress: 100, spent: { wallMs: 2000 },
      result: { ok: true, content: "The verified deliverable", summary: "All criteria are met" },
    });
    expect(store.list("taskRuns")).toMatchObject([{ status: "done" }]);
  });

  it("uses observed wall time for an orphaned generation and privately retains its pending judge checkpoint", async () => {
    const created = await call("create_goal_task", { goal: "Synthetic goal waiting for its judge" });
    const taskId = (created as { data: { taskId: string } }).data.taskId;
    const at = clock.toISOString();
    await store.update((draft) => {
      const task = draft.tasks![taskId] as Extract<HeadlessTask, { kind: "goal" }>;
      task.status = "running";
      task.goalCheckpoint = { phase: "judge", selectedFacts: "Secret mounted facts" };
      task.draft = "A partial draft";
      task.spent = { turns: 1, calls: 1, costUsd: null, measuredCostUsd: 0, costUnpriced: true, wallMs: 500 };
      task.activeRun = { runId: "lost-generation", pid: process.pid, leaseUntil: clock.getTime() + 90_000 };
      draft.taskRuns = { "lost-generation": {
        id: "lost-generation", taskId, status: "running", startedAt: at, finishedAt: null, priorGoalWallMs: 0,
      } };
    });
    clock = new Date(clock.getTime() + 86_400_000);
    const { service } = scheduler();
    expect(await service.recover()).toBe(1);
    expect(store.read<HeadlessTask>("tasks", taskId)).toMatchObject({
      status: "interrupted", spent: { wallMs: 500 }, goalCheckpoint: { phase: "judge" }, draft: "A partial draft",
    });
    expect(JSON.stringify(await call("get_task", { taskId }))).not.toContain("Secret mounted facts");
  });

  it("keeps task listings and bounded details free of the private execution spec", async () => {
    const execute = vi.fn<TaskExecutor>().mockResolvedValue({ ok: true, content: "test result ".repeat(100) });
    const { service } = scheduler({ allowModel: true, execute });
    const taskId = await create({
      kind: "custom-prompt",
      prompt: "synthetic private prompt",
      sourceCid: "synthetic-only",
      title: "Synthetic scheduled result",
      notify: false,
    });
    await service.manual(taskId, "resume");
    expect(await service.manual(taskId, "run")).toMatchObject({ ok: true });
    const listed = await call("list_tasks", { status: "active", limit: 1 });
    expect(listed).toMatchObject({
      ok: true, data: { items: [{ taskId, kind: "scheduled", title: "Synthetic scheduled result" }], total: 1, nextOffset: null },
    });
    const detail = await call("get_task", { taskId, logLines: 0, resultChars: 200 });
    expect(detail).toMatchObject({ ok: true, data: { taskId, log: [], resultTruncated: true, resultChars: 1200 } });
    expect(JSON.stringify(detail)).not.toContain("synthetic private prompt");
    expect(JSON.stringify(detail)).not.toContain("synthetic-only");
    expect(store.list("taskNotices")).toHaveLength(0);
  });
});
