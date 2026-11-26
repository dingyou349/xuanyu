/** Schedules are local clock times; monthly schedules deliberately stop at day 28. */
export type TaskSchedule =
  | { type: 'once'; at: number }
  | { type: 'daily'; time: string }
  | { type: 'weekly'; time: string; weekday: number }
  | { type: 'monthly'; time: string; day: number };
export type MissedPolicy = 'skip' | 'catch-up';

export function normalizeSchedule(input: unknown): TaskSchedule | null {
  if (!input || typeof input !== 'object') return null;
  const value = input as Record<string, unknown>;
  if (value.type === 'once') {
    return typeof value.at === 'number' && Number.isFinite(value.at) && !Number.isNaN(new Date(value.at).getTime())
      ? { type: 'once', at: value.at } : null;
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
  if (!schedule || Number.isNaN(date.getTime())) return null;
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
