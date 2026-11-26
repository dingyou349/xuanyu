// The budget reserves capacity for charts; malformed values must never remove the cap.
function normalizeLimit(limit: number) {
  return Number.isFinite(limit) ? Math.max(0, Math.min(3, Math.floor(limit))) : 0;
}

/** A lease represents permission to create one decorative WebGL context. */
export interface GlassLease {
  release(): void;
  contextLost(): void;
  setEvictable(evictable: boolean): void;
  setPriority(priority: number): void;
}

interface Request {
  priority: number;
  evictable: boolean;
  onRevoke: () => void;
}

export class LiquidGlassContextManager {
  private readonly leases = new Set<{ request: Request; lease: GlassLease }>();
  private created = 0;
  private disposed = 0;
  private lost = 0;
  private limit: number;
  private locked = false;
  private notificationPending = false;
  private readonly availabilityListeners = new Set<() => void>();

  constructor(limit: number) { this.limit = normalizeLimit(limit); }

  subscribeAvailability(listener: () => void): () => void {
    this.availabilityListeners.add(listener);
    return () => { this.availabilityListeners.delete(listener); };
  }

  private notifyAvailability() {
    if (this.notificationPending) return;
    this.notificationPending = true;
    // Never let a listener acquire a lease in the middle of an eviction.
    queueMicrotask(() => {
      this.notificationPending = false;
      for (const listener of this.availabilityListeners) {
        try { listener(); } catch { /* one consumer must not block another */ }
      }
    });
  }

  private revoke(state: { request: Request; lease: GlassLease }) {
    state.lease.release();
    try { state.request.onRevoke(); } catch { /* continue enforcing the budget */ }
  }

  private enforceLimit() {
    if (this.locked) return;
    this.locked = true;
    try {
      while (this.leases.size > this.limit) {
        const victim = [...this.leases].sort((a, b) =>
          Number(b.request.evictable) - Number(a.request.evictable) || a.request.priority - b.request.priority,
        )[0];
        this.revoke(victim);
      }
    } finally {
      this.locked = false;
    }
  }

  setLimit(limit: number) {
    const previous = this.limit;
    this.limit = normalizeLimit(limit);
    this.enforceLimit();
    if (this.limit > previous) this.notifyAvailability();
  }

  acquire(request: Request): GlassLease | null {
    if (this.locked) return null;
    this.locked = true;
    try {
      if (this.leases.size >= this.limit) {
        const victim = [...this.leases]
          .filter(({ request: current }) => current.evictable && current.priority < request.priority)
          .sort((a, b) => a.request.priority - b.request.priority)[0];
        if (!victim) return null;
        this.revoke(victim);
      }
      // A revoke callback may have reduced the limit.
      if (this.leases.size >= this.limit) return null;
      const state = { request: { ...request }, lease: null as unknown as GlassLease };
      const release = () => {
        if (!this.leases.delete(state)) return false;
        this.disposed++;
        this.notifyAvailability();
        return true;
      };
      state.lease = {
        release: () => { release(); },
        contextLost: () => { if (release()) this.lost++; },
        setEvictable: (evictable) => { state.request.evictable = evictable; },
        setPriority: (priority) => { state.request.priority = priority; },
      };
      this.leases.add(state);
      this.created++;
      return state.lease;
    } finally {
      this.locked = false;
      this.enforceLimit();
    }
  }

  stats() {
    return { active: this.leases.size, created: this.created, disposed: this.disposed, contextLost: this.lost };
  }
}

let sharedManager: LiquidGlassContextManager | undefined;

/** Budget leaves room for existing chart/3D contexts; it does not count them. */
export function getGlassContextManager(): LiquidGlassContextManager {
  if (!sharedManager) {
    const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
    const compact = window.matchMedia?.("(max-width: 767px)");
    const capacity = () => compact?.matches || (memory !== undefined && memory <= 4) ? 2 : 3;
    sharedManager = new LiquidGlassContextManager(capacity());
    const update = () => sharedManager?.setLimit(capacity());
    if (compact?.addEventListener) compact.addEventListener("change", update);
    else compact?.addListener(update);
  }
  return sharedManager;
}
