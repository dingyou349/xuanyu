import type { ChatMessage, ChatSession } from "../aiModelService";
import { createAiWorkspaceId } from "./aiWorkspaceStore";

function sanitizeModelInfoForCloud(info: ChatMessage["modelInfo"]): ChatMessage["modelInfo"] {
  if (!info || info.provider !== "custom") return info;
  const { providerId: _providerId, providerName: _providerName, providerIcon: _providerIcon, ...safe } = info;
  return safe;
}

/**
 * Strip local-only custom provider identity (`providerId`, `providerName`, `providerIcon`)
 * before any conversation snapshot is sent to cloud sync. Custom provider configs, API keys,
 * endpoints, upstream catalogs, and quotas remain strictly offline on the user's device.
 */
function sanitizeSessionForCloudSync(session: ChatSession): ChatSession {
  const copy = structuredClone(session);
  copy.messages = copy.messages.map((msg) => {
    const nextMsg = { ...msg };
    if (nextMsg.modelInfo?.provider === "custom") {
      nextMsg.modelInfo = sanitizeModelInfoForCloud(nextMsg.modelInfo);
    }
    if (Array.isArray(nextMsg.variants)) {
      nextMsg.variants = nextMsg.variants.map((variant) =>
        variant.modelInfo?.provider === "custom"
          ? { ...variant, modelInfo: sanitizeModelInfoForCloud(variant.modelInfo) }
          : variant,
      );
    }
    return nextMsg;
  });
  return copy;
}

type RemoteConversation = { revision: number; session: ChatSession };
export interface ConversationTransport {
  list(): Promise<RemoteConversation[]>;
  save(session: ChatSession, expectedRevision: number): Promise<RemoteConversation>;
}
type Attempt = { revision: number; session: ChatSession; guardIds?: string[] };
type Entry = RemoteConversation & { pending: boolean; attempt?: Attempt; importedFrom?: string; guardIds?: string[] };
type Guard = { session: ChatSession; revision: number; baseSession: ChatSession | null; parent?: string };
type ConversationStorage = Pick<Storage, "getItem" | "setItem"> & {
  keys?: () => string[];
  removeItem?: (key: string) => void;
};
export type ConversationSyncStatus = "idle" | "syncing" | "synced" | "offline" | "storage-error" | "limit-reached" | "cloud-full";
export interface ConversationSyncSnapshot {
  sessions: ChatSession[];
  pendingCount: number;
  status: ConversationSyncStatus;
  conflictCount: number;
}

function clone<T>(value: T): T { return structuredClone(value); }
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    const object = value as Record<string, unknown>;
    return `{${Object.keys(object).sort().filter(key => object[key] !== undefined)
      .map(key => `${JSON.stringify(key)}:${canonical(object[key])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}
function validSession(value: unknown): value is ChatSession {
  if (!value || typeof value !== "object") return false;
  const candidate = value as ChatSession;
  return typeof candidate.id === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(candidate.id)
    && typeof candidate.title === "string" && typeof candidate.createdAt === "number"
    && typeof candidate.updatedAt === "number" && Array.isArray(candidate.messages);
}
function validRemote(value: unknown): value is RemoteConversation {
  if (!value || typeof value !== "object") return false;
  const row = value as RemoteConversation;
  return Number.isSafeInteger(row.revision) && row.revision > 0 && validSession(row.session);
}

/** A per-account durable outbox. The anonymous v2 key is never changed by this class. */
export class AiConversationSync {
  private readonly key: string;
  private entries: Entry[] = [];
  private persistedEntries: Entry[] = [];
  private status: ConversationSyncStatus = "idle";
  private conflictCount = 0;
  private storageFailed = false;
  private work: Promise<void> | null = null;
  private disposed = false;
  private listeners = new Set<() => void>();
  private redirected = new Map<string, string>();

  constructor(
    owner: string,
    private readonly storage: ConversationStorage,
    private readonly transport: ConversationTransport | undefined,
    private readonly newId: () => string = () => createAiWorkspaceId("conversation"),
  ) {
    this.key = `xuanyu.ai.sessions.account.v1.${encodeURIComponent(owner)}`;
    try {
      this.entries = this.readEntries();
      this.persistedEntries = clone(this.entries);
    } catch {
      // Do not overwrite an unreadable cache with an empty one.
      this.storageFailed = true;
      this.status = "storage-error";
    }
  }

  private readEntries(): Entry[] {
    const raw = this.storage.getItem(this.key);
    const value = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(value) || !value.every((item: Entry) => validSession(item?.session)
        && Number.isSafeInteger(item.revision) && item.revision >= 0 && typeof item.pending === "boolean"))
      throw new Error("invalid local conversation cache");
    return this.recoverGuards(value);
  }

  private guardKey(id: string): string { return `${this.key}.pending.${id}`; }

  /** Immutable write-ahead records survive interleaved localStorage writes. */
  private recoverGuards(entries: Entry[]): Entry[] {
    if (!this.storage.keys) return entries;
    const prefix = this.guardKey("");
    const guards = new Map<string, Guard>();
    for (const key of this.storage.keys().filter(key => key.startsWith(prefix))) {
      const id = key.slice(prefix.length), raw = this.storage.getItem(key);
      if (!raw) continue;
      const guard = JSON.parse(raw) as Guard;
      if (!id || !validSession(guard?.session) || !Number.isSafeInteger(guard.revision) || guard.revision < 0
          || (guard.baseSession !== null && !validSession(guard.baseSession))
          || (guard.parent !== undefined && typeof guard.parent !== "string"))
        throw new Error("invalid pending conversation record");
      guards.set(id, guard);
    }
    const parents = new Set([...guards.values()].map(guard => guard.parent).filter(Boolean));
    for (const [id, guard] of guards) {
      if (parents.has(id) || entries.some(entry => entry.guardIds?.includes(id))) continue;
      const chain: string[] = [];
      let current: string | undefined = id;
      while (current && !chain.includes(current)) { chain.unshift(current); current = guards.get(current)?.parent; }
      const index = entries.findIndex(entry => (guard.parent && entry.guardIds?.includes(guard.parent))
        || entry.session.id === guard.session.id);
      if (index < 0) {
        entries.push({ session: clone(guard.session), revision: guard.revision, pending: true, guardIds: chain });
        continue;
      }
      const existing = entries[index];
      if (canonical(existing.session) === canonical(guard.session)) {
        if (!existing.pending && existing.revision > guard.revision) this.removeGuards(chain);
        else existing.guardIds = [...new Set([...(existing.guardIds || []), ...chain])];
      } else if (guard.baseSession && canonical(existing.session) === canonical(guard.baseSession)) {
        entries[index] = { ...existing, session: clone(guard.session), pending: true,
          guardIds: [...new Set([...(existing.guardIds || []), ...chain])] };
      } else {
        let copyId = `conflict-${id}`.slice(0, 128), suffix = 1;
        while (entries.some(entry => entry.session.id === copyId)) copyId = `conflict-${id}`.slice(0, 118) + `-${suffix++}`;
        entries.unshift({ session: { ...clone(guard.session), id: copyId,
          title: `${guard.session.title.slice(0, 184)}（冲突副本）` }, revision: 0, pending: true, guardIds: chain });
      }
    }
    return entries;
  }

  private removeGuards(ids: string[]): void {
    if (!this.storage.removeItem) return;
    for (const id of ids) {
      try { this.storage.removeItem(this.guardKey(id)); } catch { /* A later read can retry cleanup. */ }
    }
  }

  /** Adopt writes from another tab before using its snapshot in the UI. */
  refreshLocal(key: string | null): void {
    if ((key !== null && key !== this.key && !key.startsWith(this.guardKey(""))) || this.storageFailed) return;
    try {
      const latest = this.readEntries();
      if (canonical(latest) === canonical(this.entries)) return;
      this.entries = latest;
      this.persistedEntries = clone(latest);
    } catch {
      this.storageFailed = true;
      this.status = "storage-error";
    }
    this.notify();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  resume(): void { this.disposed = false; }
  dispose(): void { this.disposed = true; this.listeners.clear(); }
  resolveId(id: string): string { return this.redirected.get(id) ?? id; }
  clearRedirect(id: string): void { this.redirected.delete(id); }
  snapshot(): ConversationSyncSnapshot {
    return { sessions: this.entries.map(item => item.session),
      pendingCount: this.entries.filter(item => item.pending).length,
      status: this.status, conflictCount: this.conflictCount };
  }
  private notify(): void { if (!this.disposed) this.listeners.forEach(listener => listener()); }
  private persist(): boolean {
    if (this.storageFailed) return false;
    try {
      const disk = this.readEntries();
      const previous = new Map(this.persistedEntries.map(entry => [entry.session.id, entry]));
      const local = new Map(this.entries.map(entry => [entry.session.id, entry]));
      const external = new Map(disk.map(entry => [entry.session.id, entry]));
      const ids = new Set([...local.keys(), ...external.keys()]);
      const merged: Entry[] = [];
      const same = (a: unknown, b: unknown) => canonical(a) === canonical(b);
      const changedEntry = (edited: Entry, other: Entry): Entry => {
        // A different tab may have received confirmation for the shared base
        // while this tab made a new edit based on that same content.
        if (!other.pending && other.revision > edited.revision) {
          const next = { ...edited, revision: other.revision, pending: true };
          delete next.attempt;
          return next;
        }
        return edited;
      };
      for (const id of ids) {
        const base = previous.get(id), ours = local.get(id), theirs = external.get(id);
        if (!ours) { if (theirs) merged.push(theirs); continue; }
        if (!theirs) { merged.push(ours); continue; }
        if (same(ours, base)) { merged.push(theirs); continue; }
        if (same(theirs, base) || same(ours, theirs)) { merged.push(ours); continue; }
        if (same(ours.session, theirs.session)) {
          const newest = ours.revision > theirs.revision ? ours : theirs;
          const guardIds = [...new Set([...(ours.guardIds || []), ...(theirs.guardIds || [])])];
          merged.push({ ...newest, ...(guardIds.length ? { guardIds } : {}) });
          continue;
        }
        if (base && same(ours.session, base.session)) {
          merged.push(changedEntry(theirs, ours));
          continue;
        }
        if (base && same(theirs.session, base.session)) {
          merged.push(changedEntry(ours, theirs));
          continue;
        }
        // Both tabs edited the same base: keep the external entry and save the
        // local branch as a separate conversation, as with a server conflict.
        merged.push(theirs);
        const baseId = this.newId();
        let copyId = baseId, suffix = 1;
        while (ids.has(copyId)) copyId = `${baseId.slice(0, 118)}-${suffix++}`;
        ids.add(copyId);
        const copy: Entry = { ...ours, revision: 0, pending: true,
          session: { ...clone(ours.session), id: copyId,
            title: `${ours.session.title.slice(0, 184)}（冲突副本）` } };
        delete copy.attempt;
        merged.push(copy);
        this.redirected.set(id, copyId);
        this.conflictCount++;
      }
      const leaves = new Set<string>();
      this.entries = merged.filter(entry => {
        const leaf = entry.guardIds?.at(-1);
        if (!leaf) return true;
        if (leaves.has(leaf)) return false;
        leaves.add(leaf);
        return true;
      });
      const value = JSON.stringify(this.entries);
      if (value !== this.storage.getItem(this.key)) this.storage.setItem(this.key, value);
      this.persistedEntries = clone(this.entries);
      return true;
    }
    catch { this.storageFailed = true; this.status = "storage-error"; return false; }
  }
  private freshId(): string {
    const base = this.newId();
    let id = base, index = 1;
    while (this.entries.some(item => item.session.id === id)) id = `${base.slice(0, 118)}-${index++}`;
    return id;
  }

  /** Returns whether the edit has at least one durable local copy. */
  save(session: ChatSession): boolean {
    if (!validSession(session)) throw new Error("invalid conversation");
    if (this.storageFailed) return false;
    const before = clone(this.entries);
    const previous = this.entries.find(item => item.session.id === session.id);
    let guardId: string | undefined;
    if (this.storage.keys && this.storage.removeItem) {
      guardId = createAiWorkspaceId("write");
      const guard: Guard = { session: clone(session), revision: previous?.revision ?? 0,
        baseSession: previous ? clone(previous.session) : null,
        ...(previous?.guardIds?.length ? { parent: previous.guardIds[previous.guardIds.length - 1] } : {}) };
      try { this.storage.setItem(this.guardKey(guardId), JSON.stringify(guard)); }
      catch { this.storageFailed = true; this.status = "storage-error"; this.notify(); return false; }
    }
    const updated: Entry = { revision: previous?.revision ?? 0, session: clone(session),
      pending: true, ...(previous?.attempt ? { attempt: previous.attempt } : {}),
      ...(previous?.importedFrom ? { importedFrom: previous.importedFrom } : {}),
      ...(guardId ? { guardIds: [...(previous?.guardIds || []), guardId] } : {}) };
    this.entries = [updated, ...this.entries.filter(item => item.session.id !== session.id)];
    const indexSaved = this.persist();
    // The newest guard can recover this edit even if another tab overwrites the index.
    if (indexSaved && guardId && !this.transport) this.removeGuards(previous?.guardIds || []);
    // The guard is already a durable write-ahead copy. If the index write
    // fails, deleting it here would lose the only copy after a reload.
    if (!indexSaved && !guardId) this.entries = before;
    this.notify();
    return indexSaved || Boolean(guardId);
  }

  importAnonymous(sessions: ChatSession[]): void {
    for (const session of sessions) {
      if (!validSession(session) || this.entries.some(item => item.importedFrom === session.id)) continue;
      const id = this.freshId();
      this.save({ ...clone(session), id, title: `${session.title.slice(0, 185)}（本机导入）` });
      const imported = this.entries.find(item => item.session.id === id);
      if (imported) imported.importedFrom = session.id;
      this.persist(); this.notify();
    }
  }
  countImportable(sessions: ChatSession[]): number {
    return sessions.filter(session => validSession(session)
      && !this.entries.some(item => item.importedFrom === session.id)).length;
  }

  synchronize(): Promise<void> {
    if (!this.transport || this.disposed || this.storageFailed) return Promise.resolve();
    if (this.work) return this.work;
    this.work = this.run(this.transport).finally(() => { this.work = null; });
    return this.work;
  }

  /** Refresh remote changes only when there is no local write waiting to be sent. */
  refreshIfIdle(): Promise<void> {
    if (this.work || this.disposed || this.entries.some(item => item.pending)) return Promise.resolve();
    return this.synchronize();
  }

  private async run(transport: ConversationTransport): Promise<void> {
    this.status = "syncing"; this.notify();
    try {
      await this.refresh(transport);
      let conflicts = 0;
      const blocked = new Set<string>();
      let blockedStatus: "limit-reached" | "cloud-full" | null = null;
      while (!this.disposed && !this.storageFailed) {
        const next = this.entries.find(item => item.pending && !blocked.has(item.session.id));
        if (!next) break;
        const sent = sanitizeSessionForCloudSync(next.session), revision = next.revision;
        const sentGuardIds = [...(next.guardIds || [])];
        next.attempt = { revision, session: sent, ...(next.guardIds ? { guardIds: [...next.guardIds] } : {}) };
        if (!this.persist()) break;
        try {
          const result = await transport.save(sent, revision);
          if (this.disposed) return;
          if (!validRemote(result) || result.session.id !== sent.id || result.revision !== revision + 1
              || canonical(result.session) !== canonical(sent)) throw new Error("invalid saved conversation");
          const latest = this.entries.find(item => item.session.id === sent.id);
          if (latest) {
            const acknowledgedGuards = sentGuardIds;
            latest.revision = result.revision;
            latest.pending = canonical(sanitizeSessionForCloudSync(latest.session)) !== canonical(sent);
            delete latest.attempt;
            if (latest.guardIds) latest.guardIds = latest.guardIds.filter(id => !acknowledgedGuards.includes(id));
            if (this.persist()) this.removeGuards(acknowledgedGuards);
            this.notify();
          }
        } catch (error) {
          if (this.disposed) return;
          const status = (error as { status?: number })?.status;
          const code = (error as { code?: string })?.code;
          if (status === 413 || status === 507 || code === "AI_HISTORY_LIMIT_REACHED" || code === "AI_HISTORY_CAPACITY_REACHED") {
            blocked.add(sent.id);
            blockedStatus = status === 507 || code === "AI_HISTORY_CAPACITY_REACHED" ? "cloud-full" : "limit-reached";
            continue;
          }
          if ((error as { status?: number })?.status !== 409 || ++conflicts > 3) throw error;
          await this.refresh(transport);
        }
      }
      if (!this.disposed && !this.storageFailed) this.status = blockedStatus ?? "synced";
    } catch {
      if (!this.disposed && !this.storageFailed) this.status = "offline";
    }
    this.notify();
  }

  private async refresh(transport: ConversationTransport): Promise<void> {
    const rows = await transport.list();
    if (this.disposed) return;
    if (!Array.isArray(rows) || !rows.every(validRemote)
        || new Set(rows.map(row => row.session.id)).size !== rows.length) throw new Error("invalid conversation list");
    const acknowledgedGuards: string[] = [];
    for (const remote of rows) {
      const index = this.entries.findIndex(item => item.session.id === remote.session.id);
      if (index < 0) {
        this.entries.push({ ...clone(remote), pending: false });
        continue;
      }
      const local = this.entries[index];
      if (!local.pending) {
        if (canonical(sanitizeSessionForCloudSync(local.session)) === canonical(remote.session)) {
          local.revision = remote.revision;
        } else {
          this.entries[index] = { ...clone(remote), pending: false,
            ...(local.importedFrom ? { importedFrom: local.importedFrom } : {}) };
        }
      } else if (local.revision === remote.revision) {
        // The server has not changed since this edit's base revision.
      } else if (local.attempt && remote.revision === local.attempt.revision + 1
          && canonical(remote.session) === canonical(local.attempt.session)) {
        // A response was lost after the server applied our last write.
        local.revision = remote.revision;
        local.pending = canonical(sanitizeSessionForCloudSync(local.session)) !== canonical(remote.session);
        const confirmed = local.attempt.guardIds || [];
        if (local.guardIds) local.guardIds = local.guardIds.filter(id => !confirmed.includes(id));
        delete local.attempt;
        acknowledgedGuards.push(...confirmed);
      } else {
        // Never overwrite another device's update: keep a separately named copy.
        const copy = { ...clone(local.session), id: this.freshId(),
          title: `${local.session.title.slice(0, 184)}（冲突副本）` };
        this.entries[index] = { ...clone(remote), pending: false };
        this.entries.unshift({ session: copy, revision: 0, pending: true,
          ...(local.importedFrom ? { importedFrom: local.importedFrom } : {}),
          ...(local.guardIds ? { guardIds: local.guardIds } : {}) });
        this.redirected.set(local.session.id, copy.id);
        this.conflictCount++;
      }
    }
    if (this.persist()) this.removeGuards(acknowledgedGuards);
    this.notify();
  }
}
