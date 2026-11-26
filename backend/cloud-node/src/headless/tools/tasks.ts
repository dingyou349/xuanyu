import {
  computeNextRun,
  controlTask,
  DEFAULT_DAYS_AHEAD,
  DEFAULT_TASK_BUDGET,
  describeSchedule,
  isTerminalTask,
  newTaskBase,
  normalizeSchedule,
  saveNewTask,
  SCHEDULED_KINDS,
  SCHEDULED_LABELS,
  SCHEDULE_TYPES,
  TASK_STATUSES,
  type GoalTask,
  type HeadlessTask,
  type ScheduledTask,
} from "../scheduler.js";
import { HeadlessError, type LocalTool, type ToolArgs, type ToolContext } from "../toolTypes.js";

const taskIdSchema = { type: "string", minLength: 1, maxLength: 80 };
const taskKinds = ["scheduled", "goal", "scan"];
const controls = ["pause", "cancel"];
const mountProperties = {
  sourceCid: { type: "string", pattern: "^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$", maxLength: 80 },
  techniques: { type: "array", maxItems: 6, items: { type: "string", minLength: 1, maxLength: 80 } },
};
const invalid = (message: string) => ({ ok: false as const, code: "E_ARGS_INVALID", message });

function mountSpec(args: ToolArgs, context: ToolContext) {
  const techniques = Array.isArray(args.techniques) ? args.techniques : [];
  if (techniques.length) {
    const available = new Set(context.techniques().map((item) => item.key));
    if (techniques.length > 6 || !techniques.every((item) => typeof item === "string" && available.has(item))) {
      throw new HeadlessError(422, "E_ARGS_INVALID", "包含无法挂载的技法");
    }
  }
  return {
    sourceCid: typeof args.sourceCid === "string" ? args.sourceCid : null,
    techniques: techniques as string[],
  };
}

function summarizeTask(task: HeadlessTask) {
  return {
    taskId: task.id,
    kind: task.kind,
    title: task.title,
    status: task.status,
    progress: task.progress,
    origin: task.origin,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
    nextRunAt: task.nextRunAt,
    lastRunAt: task.lastRunAt,
  };
}

const listTasksTool: LocalTool = {
  name: "list_tasks",
  title: "列出后台任务",
  description: "列出本机后台任务的状态、进度和运行时间。可按类别和状态分页筛选。",
  level: "read",
  private: true,
  inputSchema: {
    type: "object",
    additionalProperties: false,
    properties: {
      kind: { type: "string", enum: taskKinds },
      status: { type: "string", enum: [...TASK_STATUSES, "active", "terminal"] },
      limit: { type: "integer", minimum: 1, maximum: 50, default: 20 },
      offset: { type: "integer", minimum: 0, default: 0 },
    },
  },
  run(args, { store }) {
    const limit = typeof args.limit === "number" ? args.limit : 20;
    const offset = typeof args.offset === "number" ? args.offset : 0;
    const filtered = store.list<HeadlessTask>("tasks")
      .filter((task) => {
        if (args.kind && task.kind !== args.kind) return false;
        if (args.status === "active") return !isTerminalTask(task.status);
        if (args.status === "terminal") return isTerminalTask(task.status);
        return !args.status || task.status === args.status;
      })
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
    const items = filtered.slice(offset, offset + limit).map(summarizeTask);
    const next = offset + items.length;
    return { ok: true, data: { items, total: filtered.length, offset, nextOffset: next < filtered.length ? next : null } };
  },
};

const getTaskTool: LocalTool = {
  name: "get_task",
  title: "读取后台任务",
  description: "读取一个后台任务的状态、预算、日志与结果。使用 list_tasks 获取任务编号。",
  level: "read",
  private: true,
  inputSchema: {
    type: "object",
    additionalProperties: false,
    required: ["taskId"],
    properties: {
      taskId: taskIdSchema,
      logLines: { type: "integer", minimum: 0, maximum: 200, default: 20 },
      resultChars: { type: "integer", minimum: 200, maximum: 50_000, default: 4000 },
    },
  },
  run(args, { store }) {
    const task = store.read<HeadlessTask>("tasks", String(args.taskId));
    if (!task) return { ok: false, code: "E_TASK_NOT_FOUND", message: "没有这个后台任务" };
    const fullResult = task.result?.content ?? (task.result ? JSON.stringify(task.result) : "");
    const resultChars = typeof args.resultChars === "number" ? args.resultChars : 4000;
    const logLines = typeof args.logLines === "number" ? args.logLines : 20;
    const truncated = fullResult.length > resultChars;
    return {
      ok: true,
      data: {
        ...summarizeTask(task),
        budget: task.budget,
        spent: task.kind === "goal" ? task.spent ?? null : null,
        ...(task.kind === "scheduled" ? { missedPolicy: task.missedPolicy } : {}),
        conversationId: task.result?.conversationId ?? null,
        instructions: [],
        result: truncated
          ? `${fullResult.slice(0, resultChars)}\n[truncated: 剩余 ${fullResult.length - resultChars} 字符]`
          : fullResult,
        resultChars: fullResult.length,
        resultTruncated: truncated,
        log: logLines > 0 ? task.log.slice(-logLines).map((entry) => `${entry.at} ${entry.text}`) : [],
        logTotal: task.log.length,
      },
    };
  },
};

const scheduleTaskTool: LocalTool = {
  name: "schedule_task",
  title: "新建定时任务",
  description: "创建每日简报、每月流年、自定义提示词或择日方案到期提醒。任务初始暂停，需手动继续排期。",
  level: "additive",
  enabled: (context) => context.schedulerEnabled,
  timeoutMs: 15_000,
  inputSchema: {
    type: "object",
    additionalProperties: false,
    required: ["kind", "schedule"],
    properties: {
      kind: { type: "string", enum: SCHEDULED_KINDS },
      title: { type: "string", maxLength: 80 },
      schedule: {
        type: "object",
        additionalProperties: false,
        required: ["type"],
        properties: {
          type: { type: "string", enum: SCHEDULE_TYPES },
          time: { type: "string", pattern: "^(?:[01][0-9]|2[0-3]):[0-5][0-9]$" },
          weekday: { type: "integer", minimum: 0, maximum: 6 },
          day: { type: "integer", minimum: 1, maximum: 31 },
          at: { type: "string", maxLength: 40 },
        },
      },
      ...mountProperties,
      prompt: { type: "string", maxLength: 2000 },
      missedPolicy: { type: "string", enum: ["skip", "catch-up"], default: "skip" },
      notify: { type: "boolean", default: true },
      daysAhead: { type: "integer", minimum: 1, maximum: 30, default: DEFAULT_DAYS_AHEAD },
    },
  },
  async run(args, context) {
    if (!context.schedulerEnabled) return { ok: false, code: "E_TOOL_DISABLED", message: "定时任务开关未启用" };
    const kind = args.kind as ScheduledTask["spec"]["kind"];
    if (!SCHEDULED_KINDS.includes(kind)) return invalid("定时任务类型无效");
    const now = context.now();
    const schedule = normalizeSchedule(args.schedule);
    const nextRunAt = schedule && computeNextRun(schedule, now);
    if (!schedule || !nextRunAt) return { ok: false, code: "E_SCHEDULE_INVALID", message: "排期无效或已过期" };
    const prompt = typeof args.prompt === "string" ? args.prompt : "";
    if (kind === "custom-prompt" && !prompt.trim()) return invalid("自定义任务需要提示词");
    const title = (typeof args.title === "string" && args.title.trim()) || SCHEDULED_LABELS[kind];
    const task: ScheduledTask = {
      ...newTaskBase(now, title),
      kind: "scheduled",
      status: "paused",
      nextRunAt,
      missedPolicy: args.missedPolicy === "catch-up" ? "catch-up" : "skip",
      notify: args.notify !== false,
      spec: {
        ...mountSpec(args, context),
        kind,
        schedule,
        prompt,
        daysAhead: typeof args.daysAhead === "number" ? args.daysAhead : DEFAULT_DAYS_AHEAD,
      },
    };
    await saveNewTask(context.store, task, context.signal);
    return {
      ok: true,
      data: {
        taskId: task.id,
        title,
        kind,
        status: task.status,
        schedule: describeSchedule(schedule),
        nextRunAt,
        missedPolicy: task.missedPolicy,
        awaitingUserStart: true,
      },
      summary: `已创建定时任务「${title}」，等待手动继续排期`,
    };
  },
};

const budgetProperties = {
  maxTurns: { type: "integer", minimum: 1, maximum: 20 },
  maxCalls: { type: "integer", minimum: 1, maximum: 200 },
  maxCostUsd: { type: "number", minimum: 0.1, maximum: 50 },
  maxWallMinutes: { type: "integer", minimum: 1, maximum: 120 },
};

const createGoalTaskTool: LocalTool = {
  name: "create_goal_task",
  title: "新建目标任务",
  description: "创建带完成判据与预算的后台目标任务。任务进入队列，等待人工启动。",
  level: "additive",
  enabled: (context) => context.goalTasksEnabled,
  timeoutMs: 15_000,
  inputSchema: {
    type: "object",
    additionalProperties: false,
    required: ["goal"],
    properties: {
      goal: { type: "string", minLength: 1, maxLength: 2000 },
      successCriteria: { type: "string", maxLength: 1000 },
      budget: { type: "object", additionalProperties: false, properties: budgetProperties },
      ...mountProperties,
      autoStart: { type: "boolean", default: true },
    },
  },
  async run(args, context) {
    if (!context.goalTasksEnabled) return { ok: false, code: "E_TOOL_DISABLED", message: "目标任务开关未启用" };
    const goal = typeof args.goal === "string" ? args.goal.trim() : "";
    if (!goal) return invalid("目标任务需要目标");
    const title = goal.slice(0, 40);
    const budget = { ...DEFAULT_TASK_BUDGET, ...(args.budget as Partial<typeof DEFAULT_TASK_BUDGET> | undefined) };
    const task: GoalTask = {
      ...newTaskBase(context.now(), title),
      kind: "goal",
      budget,
      spec: {
        ...mountSpec(args, context),
        kind: "goal",
        goal,
        successCriteria: typeof args.successCriteria === "string" ? args.successCriteria : "",
      },
    };
    await saveNewTask(context.store, task, context.signal);
    return {
      ok: true,
      data: { taskId: task.id, status: task.status, title, budget, autoStart: false, awaitingUserStart: true },
      summary: `已创建目标任务「${title}」，等待手动启动`,
    };
  },
};

const controlTaskTool: LocalTool = {
  name: "control_task",
  title: "暂停或取消后台任务",
  description: "暂停已排期的定时任务或运行中的目标任务。可取消未结束的任务，取消后进入终态。",
  level: "additive",
  inputSchema: {
    type: "object",
    additionalProperties: false,
    required: ["taskId", "action"],
    properties: { taskId: taskIdSchema, action: { type: "string", enum: controls } },
  },
  outputSchema: {
    type: "object",
    required: ["taskId", "action", "status"],
    properties: {
      taskId: { type: "string" },
      action: { type: "string" },
      status: { type: "string" },
      changed: { type: "boolean" },
    },
  },
  async run(args, context) {
    const taskId = typeof args.taskId === "string" ? args.taskId : "";
    const action = args.action;
    if (!taskId || taskId.length > 80 || (action !== "pause" && action !== "cancel")) {
      return invalid("任务控制需要任务编号及 pause 或 cancel");
    }
    const result = await controlTask(context.store, taskId, action, context.now(), context.signal);
    if (!result.ok) return result;
    return {
      ok: true,
      data: { taskId, action, status: result.task.status, changed: result.changed },
      summary: result.changed ? (action === "pause" ? "已暂停任务，等待手动继续" : "已取消任务") : "任务已处于所需状态",
    };
  },
};

export const taskTools: readonly LocalTool[] = [
  listTasksTool, getTaskTool, scheduleTaskTool, createGoalTaskTool, controlTaskTool,
];
