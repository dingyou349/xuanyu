export interface TaskChannelSpec { readonly event: string; readonly channel: string }
export interface TaskNotice {
  id: string; owner: string; taskId: string; title: string; body: string;
  level: 'success' | 'warning'; createdAt: number; read: boolean;
}
const TASK_NOTICE_LIMIT = 500;
export function validTaskOwner(owner: string): boolean { return typeof owner === 'string' && owner.length > 0 && owner.length <= 256; }

function announceTaskChange(spec: TaskChannelSpec, detail?: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(detail === undefined ? new CustomEvent(spec.event) : new CustomEvent(spec.event, { detail }));
  if (typeof BroadcastChannel !== 'undefined') {
    const channel = new BroadcastChannel(spec.channel);
    channel.postMessage(detail ?? 'changed'); channel.close();
  }
}

export function subscribeTaskChannels(specs: readonly TaskChannelSpec[], onChange: (event?: Event | MessageEvent) => void): () => void {
  const hasWindow = typeof window !== 'undefined', channels: BroadcastChannel[] = [];
  for (const spec of specs) {
    if (hasWindow) window.addEventListener(spec.event, onChange);
    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel(spec.channel); channel.onmessage = onChange; channels.push(channel);
    }
  }
  let disposed = false;
  return () => {
    if (disposed) return;
    disposed = true;
    if (hasWindow) for (const spec of specs) window.removeEventListener(spec.event, onChange);
    for (const channel of channels) channel.close();
  };
}

export function sortTaskNotices<T extends Pick<TaskNotice, 'createdAt' | 'id'>>(rows: T[]): T[] {
  return rows.sort((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id));
}

export function putAndPruneTaskNotice(store: IDBObjectStore, notice: TaskNotice, limit = TASK_NOTICE_LIMIT): void {
  store.put(notice);
  const all = store.getAll();
  all.onsuccess = () => {
    const owned = sortTaskNotices((all.result as TaskNotice[]).filter(item => item?.owner === notice.owner));
    for (const old of owned.slice(limit)) store.delete(old.id);
  };
}

export interface TaskIdbConfig {
  version: number; stores: readonly { name: string; keyPath: string }[];
  openError: string; blockedError: string; abortError: string;
  channelSpec: TaskChannelSpec; defaultDetail?: string;
}

export abstract class TaskIdbStoreBase<TTask extends { id: string; owner: string; updatedAt: number }> {
  private opened: Promise<IDBDatabase> | null = null;
  constructor(protected readonly factory: IDBFactory = globalThis.indexedDB, protected readonly database: string, protected readonly config: TaskIdbConfig) {}

  protected open(): Promise<IDBDatabase> {
    if (this.opened) return this.opened;
    this.opened = new Promise<IDBDatabase>((resolve, reject) => {
      if (!this.factory) { reject(Error('浏览器存储不可用')); return; }
      const request = this.factory.open(this.database, this.config.version);
      request.onupgradeneeded = () => {
        for (const store of this.config.stores)
          if (!request.result.objectStoreNames.contains(store.name)) request.result.createObjectStore(store.name, { keyPath: store.keyPath });
      };
      request.onsuccess = () => { request.result.onversionchange = () => { request.result.close(); this.opened = null; }; resolve(request.result); };
      request.onerror = () => reject(request.error || Error(this.config.openError));
      request.onblocked = () => reject(Error(this.config.blockedError));
    }).catch(error => { this.opened = null; throw error; });
    return this.opened;
  }

  protected async transact<T>(stores: string[], mode: IDBTransactionMode, action: (transaction: IDBTransaction, setResult: (value: T) => void) => void): Promise<T> {
    const db = await this.open();
    return new Promise<T>((resolve, reject) => {
      let result: T;
      const tx = db.transaction(stores, mode);
      tx.oncomplete = () => resolve(result!);
      tx.onabort = () => reject(tx.error || Error(this.config.abortError));
      tx.onerror = () => { /* onabort carries the transaction failure */ };
      try { action(tx, value => { result = value; }); }
      catch (error) { try { tx.abort(); } catch { /* already inactive */ } reject(error); }
    });
  }

  protected announce(detail = this.config.defaultDetail): void { announceTaskChange(this.config.channelSpec, detail); }

  async list(owner: string): Promise<TTask[]> {
    if (!validTaskOwner(owner)) return [];
    return this.transact<TTask[]>(['tasks'], 'readonly', (tx, set) => {
      const request = tx.objectStore('tasks').getAll();
      request.onsuccess = () => set((request.result as TTask[]).filter(task => task?.owner === owner).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)));
    });
  }

  async listNotices(owner: string): Promise<TaskNotice[]> {
    if (!validTaskOwner(owner)) return [];
    return this.transact<TaskNotice[]>(['notices'], 'readonly', (tx, set) => {
      const request = tx.objectStore('notices').getAll();
      request.onsuccess = () => set(sortTaskNotices((request.result as TaskNotice[]).filter(item => item?.owner === owner)));
    });
  }

  async markNoticeRead(owner: string, id: string | 'all'): Promise<boolean> {
    if (!validTaskOwner(owner)) return false;
    const changed = await this.transact<boolean>(['notices'], 'readwrite', (tx, set) => {
      set(false);
      const notices = tx.objectStore('notices'), request = id === 'all' ? notices.getAll() : notices.get(id);
      request.onsuccess = () => {
        const rows = id === 'all' ? request.result as TaskNotice[] : [request.result as TaskNotice | undefined];
        let updated = false;
        for (const notice of rows) if (notice && notice.owner === owner && !notice.read) { notices.put({ ...notice, read: true }); updated = true; }
        set(updated);
      };
    });
    if (changed) this.announce();
    return changed;
  }

  protected async transitionTask(owner: string, id: string, update: (task: TTask) => boolean): Promise<boolean> {
    const changed = await this.transact<boolean>(['tasks'], 'readwrite', (tx, set) => {
      set(false);
      const tasks = tx.objectStore('tasks'), request = tasks.get(id);
      request.onsuccess = () => {
        const task = request.result as TTask | undefined;
        if (!task || task.owner !== owner || !update(task)) return;
        tasks.put(task); set(true);
      };
    });
    if (changed) this.announce();
    return changed;
  }
}

export async function requestBrowserLock(name: string, work: () => Promise<void>): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.locks?.request) return false;
  let acquired = false;
  await navigator.locks.request(name, { ifAvailable: true }, async lock => { if (!lock) return; acquired = true; await work(); });
  return acquired;
}

export function createTaskLeaseMonitor(options: { spec: TaskChannelSpec; heartbeat: () => Promise<boolean>; heartbeatMs: number; timeoutMs: number }) {
  const controller = new AbortController();
  let checking = false;
  const changed = () => {
    if (checking || controller.signal.aborted) return;
    checking = true;
    void options.heartbeat().then(ok => { if (!ok) controller.abort(); }, () => controller.abort()).finally(() => { checking = false; });
  };
  const unsubscribe = subscribeTaskChannels([options.spec], changed);
  const heartbeat = setInterval(changed, options.heartbeatMs), timeout = setTimeout(() => controller.abort(), options.timeoutMs);
  let onAbort: (() => void) | undefined;
  const aborted = new Promise<never>((_, reject) => {
    onAbort = () => reject(new DOMException('任务已中断', 'AbortError'));
    if (controller.signal.aborted) onAbort(); else controller.signal.addEventListener('abort', onAbort, { once: true });
  });
  aborted.catch(() => {});
  const dispose = () => { clearInterval(heartbeat); clearTimeout(timeout); if (onAbort) controller.signal.removeEventListener('abort', onAbort); unsubscribe(); };
  return { controller, aborted, dispose };
}
