import { GOAL_TASK_CHANNEL, GOAL_TASK_EVENT, type GoalTaskStore } from './goalTaskStore';
import { SCHEDULED_TASK_CHANNEL, SCHEDULED_TASK_EVENT, type ScheduledNotice, type ScheduledTaskStore } from './scheduledTaskStore';

export const DESKTOP_TASK_PREF_EVENT = 'horosa:desktop-task-notification-preference';
const KEY_PREFIX = 'horosa-ai-desktop-notifications-v1:';
const LOCK_PREFIX = 'horosa-ai-desktop-notifications:';

export interface DesktopNotificationEnvironment {
  storage: Pick<Storage, 'getItem' | 'setItem'>;
  permission: () => NotificationPermission;
  requestPermission: () => Promise<NotificationPermission>;
  show: (title: string, body: string) => void;
  withLock: <T>(name: string, work: () => Promise<T>) => Promise<T>;
  now: () => number;
  isCurrent: () => boolean;
}

interface Preference {
  version: 1; enabled: boolean; since: number; seen: string[]; recent: number[]; last: Record<string, number>;
}
const empty = (): Preference => ({ version: 1, enabled: false, since: 0, seen: [], recent: [], last: {} });
const keyFor = (owner: string) => KEY_PREFIX + encodeURIComponent(owner);
const lockFor = (owner: string) => LOCK_PREFIX + encodeURIComponent(owner);
function validOwner(owner: string) { return typeof owner === 'string' && owner.length > 0 && owner.length <= 256; }
function readPreference(owner: string, env: DesktopNotificationEnvironment): Preference {
  const raw = env.storage.getItem(keyFor(owner));
  if (!raw) return empty();
  const value: unknown = JSON.parse(raw);
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('系统通知设置无法读取。');
  const item = value as Partial<Preference>;
  if (item.version !== 1 || typeof item.enabled !== 'boolean' || !Number.isFinite(item.since)
    || !Array.isArray(item.seen) || !item.seen.every(id => typeof id === 'string')
    || !Array.isArray(item.recent) || !item.recent.every(Number.isFinite)
    || !item.last || typeof item.last !== 'object' || Array.isArray(item.last)
    || !Object.values(item.last).every(Number.isFinite)) throw Error('系统通知设置无法读取。');
  return item as Preference;
}
function savePreference(owner: string, env: DesktopNotificationEnvironment, value: Preference) {
  env.storage.setItem(keyFor(owner), JSON.stringify(value));
}
function announce() {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(DESKTOP_TASK_PREF_EVENT));
}

/** No permission is requested until the user enables the setting. */
export async function setDesktopTaskNotifications(owner: string, enabled: boolean, env: DesktopNotificationEnvironment): Promise<boolean> {
  if (!validOwner(owner) || !env.isCurrent()) return false;
  if (enabled && env.permission() !== 'granted' && await env.requestPermission() !== 'granted') return false;
  if (!env.isCurrent()) return false;
  const changed = await env.withLock(lockFor(owner), async () => {
    if (!env.isCurrent() || (enabled && env.permission() !== 'granted')) return false;
    const previous = readPreference(owner, env);
    const next = enabled && !previous.enabled ? { ...empty(), enabled: true, since: env.now() } : { ...previous, enabled };
    savePreference(owner, env, next); return true;
  });
  if (changed) announce();
  return changed;
}

export function desktopTaskNotificationsEnabled(owner: string, env: DesktopNotificationEnvironment): boolean {
  return validOwner(owner) && env.isCurrent() && env.permission() === 'granted' && readPreference(owner, env).enabled;
}

export async function sendDesktopTestNotification(owner: string, env: DesktopNotificationEnvironment): Promise<boolean> {
  if (!validOwner(owner) || !env.isCurrent()) return false;
  return env.withLock(lockFor(owner), async () => {
    if (!desktopTaskNotificationsEnabled(owner, env)) return false;
    env.show('玄语 任务提醒', '系统通知已接通。');
    return true;
  });
}

export function browserDesktopNotificationEnvironment(isCurrent: () => boolean): DesktopNotificationEnvironment | null {
  if (typeof window === 'undefined' || typeof Notification === 'undefined' || !navigator.locks?.request) return null;
  try {
    const storage = window.localStorage;
    return { storage, permission: () => Notification.permission, requestPermission: () => Notification.requestPermission(),
      show: (title, body) => { new Notification(title, { body }); },
      withLock: (name, work) => navigator.locks.request(name, () => work()), now: Date.now, isCurrent };
  } catch { return null; }
}

type Notice = ScheduledNotice & { source: 'scheduled' | 'goal' };
type NoticeStore = Pick<ScheduledTaskStore, 'listNotices'> | Pick<GoalTaskStore, 'listNotices'>;

/** A shared browser lock serializes delivery across tabs; durable records remain in the task center. */
export class DesktopTaskNotifier {
  private started = false;
  private stopped = false;
  private busy = false;
  private pending = false;
  private channels: BroadcastChannel[] = [];
  constructor(private readonly owner: string, private readonly scheduled: NoticeStore, private readonly goals: NoticeStore,
    private readonly env: DesktopNotificationEnvironment, private readonly onError?: () => void) {}

  async scan(): Promise<void> {
    if (this.stopped || !validOwner(this.owner) || !this.env.isCurrent()) return;
    await this.env.withLock(lockFor(this.owner), async () => {
      if (this.stopped || !this.env.isCurrent() || this.env.permission() !== 'granted') return;
      let preference = readPreference(this.owner, this.env);
      if (!preference.enabled) return;
      const [scheduled, goals] = await Promise.allSettled([this.scheduled.listNotices(this.owner), this.goals.listNotices(this.owner)]);
      if (this.stopped || !this.env.isCurrent() || this.env.permission() !== 'granted') return;
      const rows: Notice[] = [
        ...(scheduled.status === 'fulfilled' ? scheduled.value.map(item => ({ ...item, source: 'scheduled' as const })) : []),
        ...(goals.status === 'fulfilled' ? goals.value.map(item => ({ ...item, source: 'goal' as const })) : []),
      ].filter(item => !item.read && item.createdAt >= preference.since)
        .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
      for (const row of rows) {
        if (this.stopped || !this.env.isCurrent() || this.env.permission() !== 'granted') return;
        const id = JSON.stringify([row.source, row.id]);
        if (preference.seen.includes(id)) continue;
        const now = this.env.now(), recent = preference.recent.filter(at => at > now - 60_000 && at <= now);
        const last = Object.fromEntries(Object.entries(preference.last).filter(([, at]) => at > now - 10_000 && at <= now));
        const dedupeKey = JSON.stringify([row.source, row.taskId, row.level]);
        const duplicate = Number.isFinite(last[dedupeKey]);
        const deliver = recent.length < 6 && !duplicate;
        preference = { ...preference, seen: [...preference.seen, id].slice(-1000), recent: deliver ? [...recent, now] : recent,
          last: deliver ? { ...last, [dedupeKey]: now } : last };
        // Persist before emitting: two tabs cannot show the same event twice.
        savePreference(this.owner, this.env, preference);
        if (!deliver) continue;
        try {
          const subject = row.source === 'goal' ? '目标任务' : '定时任务';
          this.env.show('玄语 任务提醒', `${subject}${row.level === 'success' ? '有新结果' : '需要查看'}，请打开任务中心。`);
        } catch {
          savePreference(this.owner, this.env, { ...preference, enabled: false });
          announce(); this.onError?.(); return;
        }
      }
    });
  }

  private changed = () => {
    if (this.stopped) return;
    if (this.busy) { this.pending = true; return; }
    this.busy = true;
    void this.scan().catch(() => this.onError?.()).finally(() => {
      this.busy = false;
      if (this.pending && !this.stopped) { this.pending = false; this.changed(); }
    });
  };
  private storageChanged = (event: StorageEvent) => {
    if (event.key === null || event.key === keyFor(this.owner)) this.changed();
  };

  start(): void {
    if (this.started || this.stopped) return;
    this.started = true;
    if (typeof window !== 'undefined') {
      window.addEventListener(SCHEDULED_TASK_EVENT, this.changed); window.addEventListener(GOAL_TASK_EVENT, this.changed);
      window.addEventListener(DESKTOP_TASK_PREF_EVENT, this.changed); window.addEventListener('storage', this.storageChanged);
    }
    if (typeof BroadcastChannel !== 'undefined') {
      this.channels = [new BroadcastChannel(SCHEDULED_TASK_CHANNEL), new BroadcastChannel(GOAL_TASK_CHANNEL)];
      this.channels.forEach(channel => { channel.onmessage = this.changed; });
    }
    this.changed();
  }

  stop(): void {
    this.stopped = true;
    if (typeof window !== 'undefined') {
      window.removeEventListener(SCHEDULED_TASK_EVENT, this.changed); window.removeEventListener(GOAL_TASK_EVENT, this.changed);
      window.removeEventListener(DESKTOP_TASK_PREF_EVENT, this.changed); window.removeEventListener('storage', this.storageChanged);
    }
    this.channels.forEach(channel => channel.close()); this.channels = [];
  }
}
