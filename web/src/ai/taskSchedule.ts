import type { RecordType } from '../archive/types';
import { PI_TOOL_NAME } from './piModelMessages';

/** Schedules are local clock times; monthly schedules deliberately stop at day 28. */
export type TaskSchedule =
  | { type: 'once'; at: number }
  | { type: 'daily'; time: string }
  | { type: 'weekly'; time: string; weekday: number }
  | { type: 'monthly'; time: string; day: number }
  | { type: 'event'; event: ScheduledTrigger; recordType?: RecordType };
export type MissedPolicy = 'skip' | 'catch-up';
export const SCHEDULED_TRIGGER_LABELS = {
  'record-saved': '本机档案保存',
  'chat-completed': '问策回复完成',
  'app-start': '软件启动',
  'tool-after': '问策工具结果已获准使用',
  'task-done': '任务成功完成',
};
export type ScheduledTrigger = keyof typeof SCHEDULED_TRIGGER_LABELS;
export type TaskTrigger = { trigger: 'record-saved'; recordType?: RecordType } | { trigger: Exclude<ScheduledTrigger, 'record-saved'> };
export const TASK_TRIGGER_EVENT = 'xuanyu:ai-task-trigger';
export const TOOL_DENIAL_CHANGED_EVENT = 'xuanyu:ai-tool-denial-changed';
export const toolDenialKey = (owner: string) => `xuanyu.ai.tool-denial.v1:${owner}`;

export function readDeniedTools(owner: string): string[] {
  try {
    const tools: unknown = JSON.parse(localStorage.getItem(toolDenialKey(owner)) ?? '[]');
    return Array.isArray(tools) ? tools.filter((tool): tool is string => typeof tool === 'string' && PI_TOOL_NAME.test(tool)) : [];
  } catch { return []; }
}

export function saveDeniedTools(owner: string, input: string): string[] {
  const tools = [...new Set(input.split(/[\s,，]+/u).filter(Boolean))];
  if (tools.length > 32 || tools.some(tool => !PI_TOOL_NAME.test(tool))) throw Error('请输入有效的工具标识，最多 32 项。');
  if (tools.length) localStorage.setItem(toolDenialKey(owner), JSON.stringify(tools));
  else localStorage.removeItem(toolDenialKey(owner));
  window.dispatchEvent(new Event(TOOL_DENIAL_CHANGED_EVENT));
  return tools;
}

function isScheduledTrigger(value: unknown): value is ScheduledTrigger {
  return typeof value === 'string' && Object.hasOwn(SCHEDULED_TRIGGER_LABELS, value);
}

export function readTaskTrigger(value: unknown): TaskTrigger | null {
  if (!value || typeof value !== 'object') return null;
  const { trigger, recordType } = value as Record<string, unknown>;
  if (!isScheduledTrigger(trigger)) return null;
  if (trigger !== 'record-saved' || recordType === undefined) return { trigger };
  return recordType === 'chart' || recordType === 'case' ? { trigger, recordType } : null;
}

/** Trigger metadata carries neither the saved record nor the conversation. */
export function publishTaskTrigger(input: ScheduledTrigger | TaskTrigger, generation: number) {
  const trigger = readTaskTrigger(typeof input === 'string' ? { trigger: input } : input);
  if (trigger && typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(TASK_TRIGGER_EVENT, { detail: { ...trigger, generation } }));
}

export function normalizeSchedule(input: unknown): TaskSchedule | null {
  if (!input || typeof input !== 'object') return null;
  const value = input as Record<string, unknown>;
  if (value.type === 'once') {
    return typeof value.at === 'number' && Number.isFinite(value.at) && !Number.isNaN(new Date(value.at).getTime())
      ? { type: 'once', at: value.at } : null;
  }
  if (value.type === 'event') {
    if (!isScheduledTrigger(value.event)) return null;
    if (value.recordType === undefined) return { type: 'event', event: value.event };
    return value.event === 'record-saved' && (value.recordType === 'chart' || value.recordType === 'case')
      ? { type: 'event', event: value.event, recordType: value.recordType } : null;
  }
  if (value.type !== 'daily' && value.type !== 'weekly' && value.type !== 'monthly') return null;
  if (typeof value.time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value.time)) return null;
  if (value.type === 'daily') return { type: 'daily', time: value.time };
  if (value.type === 'weekly') return typeof value.weekday === 'number' && Number.isInteger(value.weekday) && value.weekday >= 0 && value.weekday <= 6
    ? { type: 'weekly', time: value.time, weekday: value.weekday } : null;
  return typeof value.day === 'number' && Number.isInteger(value.day) && value.day >= 1 && value.day <= 28
    ? { type: 'monthly', time: value.time, day: value.day } : null;
}

export function computeNextRun(input: unknown, from: Date | number = Date.now()): number | null {
  const schedule = normalizeSchedule(input), date = new Date(from);
  if (!schedule || schedule.type === 'event' || Number.isNaN(date.getTime())) return null;
  if (schedule.type === 'once') return schedule.at > date.getTime() ? schedule.at : null;
  const [hour, minute] = schedule.time.split(':').map(Number);
  const year = date.getFullYear(), month = date.getMonth(), day = date.getDate();
  if (schedule.type === 'daily') {
    let next = new Date(year, month, day, hour, minute);
    if (next.getTime() <= date.getTime()) next = new Date(year, month, day + 1, hour, minute);
    return next.getTime();
  }
  if (schedule.type === 'weekly') {
    for (let offset = 0; offset <= 7; offset++) {
      const next = new Date(year, month, day + offset, hour, minute);
      if (next.getDay() === schedule.weekday && next.getTime() > date.getTime()) return next.getTime();
    }
    return null;
  }
  let next = new Date(year, month, schedule.day, hour, minute);
  if (next.getTime() <= date.getTime()) next = new Date(year, month + 1, schedule.day, hour, minute);
  return next.getTime();
}

export function decideMissed(due: number, now: number, lastTick: number | null, interval: number, policy: MissedPolicy): 'wait' | 'run' | 'skip' | 'catch-up' {
  if (due > now) return 'wait';
  if (now - due <= interval * 2 || (lastTick !== null && lastTick >= due)) return 'run';
  return policy === 'catch-up' ? 'catch-up' : 'skip';
}
