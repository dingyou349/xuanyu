import { ApiError, localServiceRequest } from "../api";
import { canonicalSourceValue } from "../ai/sourceIdentity";
import { getLocalStorageIdentity, probeLocalStorage } from "../storage/serviceStorage";
import {
  type UserProfile,
  getProfilesForSync,
  saveStoredProfiles,
  setProfilePersistenceHook,
  withProfileStorageLock,
} from "./profileManager";

const LINK_KEY = "horosa.profiles.sqliteLinked.v1";
const LAST_ID_KEY = "horosa.profiles.sqliteIdentity.v2";
const BASE_PREFIX = "horosa.profiles.sqliteBaseline.v2:";
const PENDING_KEY = "horosa.profiles.pendingSync.v2";

type PendingProfiles = { identity: string | null; base: UserProfile[] | null; local: UserProfile[] };
let linked = false;
let linking = false;
let applyingRemote = false;
let linkedIdentity: string | null = null;
let pushQueue: Promise<unknown> = Promise.resolve();
let hydrationWork: Promise<boolean> | null = null;
let lastError: string | null = null;

function report(detail: Record<string, unknown>): void {
  if (typeof window === "undefined") return;
  try { window.dispatchEvent(new CustomEvent("horosa:profile-storage", { detail })); } catch {}
}

function storage(): Storage {
  const store = globalThis.localStorage;
  if (!store) throw new Error("浏览器存储不可用，无法安全记录待同步资料");
  return store;
}

function profilesFrom(value: unknown): UserProfile[] {
  if (!Array.isArray(value)) throw new Error("生辰档案数据格式无效，未进行同步");
  const seen = new Set<string>();
  for (const profile of value) {
    if (!profile || typeof profile !== "object" || typeof profile.id !== "string" || !profile.id || seen.has(profile.id)) {
      throw new Error("生辰档案编号无效或重复，未进行同步");
    }
    seen.add(profile.id);
  }
  return value as UserProfile[];
}

function readBaseline(identity: string): UserProfile[] | null {
  const raw = storage().getItem(BASE_PREFIX + identity);
  if (!raw) return null;
  try { return profilesFrom(JSON.parse(raw)); }
  catch { throw new Error("上次同步记录无法读取，已保留浏览器及数据库资料"); }
}

function readPending(): PendingProfiles | null {
  const raw = storage().getItem(PENDING_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || (parsed.identity !== null && typeof parsed.identity !== "string")) throw new Error();
    return {
      identity: parsed.identity,
      base: parsed.base === null ? null : profilesFrom(parsed.base),
      local: profilesFrom(parsed.local),
    };
  } catch { throw new Error("待同步资料记录无法读取，已保留两端资料"); }
}

// The server fills these optional fields when reading them back. Preserve all
// other properties in the comparison so an unrepresentable local field cannot
// be silently discarded by synchronization.
function comparable(profile: UserProfile | undefined): string | null {
  if (!profile) return null;
  return canonicalSourceValue({
    ...profile,
    category: profile.category ?? "",
    cityName: profile.cityName ?? "",
    isDst: profile.isDst ?? false,
    notes: profile.notes ?? "",
  });
}
function sameProfiles(left: UserProfile[], right: UserProfile[]): boolean {
  return left.length === right.length && left.every((p, i) => comparable(p) === comparable(right[i]));
}

/** Three-way merge: only apply an edit/delete when the other side still has
 * the saved baseline. Concurrent changes to the same profile remain a conflict. */
function mergeProfiles(base: UserProfile[], local: UserProfile[], remote: UserProfile[]): UserProfile[] {
  profilesFrom(base); profilesFrom(local); profilesFrom(remote);
  const baseMap = new Map(base.map((p) => [p.id, p]));
  const localMap = new Map(local.map((p) => [p.id, p]));
  const remoteMap = new Map(remote.map((p) => [p.id, p]));
  const merged = new Map<string, UserProfile>();
  for (const id of new Set([...baseMap.keys(), ...localMap.keys(), ...remoteMap.keys()])) {
    const before = baseMap.get(id), here = localMap.get(id), there = remoteMap.get(id);
    const b = comparable(before), l = comparable(here), r = comparable(there);
    let chosen: UserProfile | undefined;
    if (l === b) chosen = there;
    else if (r === b || l === r) chosen = here;
    else throw new Error("浏览器与本机数据库的生辰档案存在冲突，两份资料已保留，未自动覆盖");
    if (chosen) merged.set(id, chosen);
  }

  const shared = new Set(base.filter((p) => localMap.has(p.id) && remoteMap.has(p.id) && merged.has(p.id)).map((p) => p.id));
  const order = (rows: UserProfile[]) => rows.filter((p) => shared.has(p.id)).map((p) => p.id).join("\u0000");
  const originalOrder = order(base), localOrder = order(local), remoteOrder = order(remote);
  if (localOrder !== originalOrder && remoteOrder !== originalOrder && localOrder !== remoteOrder) {
    throw new Error("浏览器与本机数据库的档案顺序均已更改，未自动覆盖");
  }
  const primary = localOrder !== originalOrder ? local : remote;
  const ordered: UserProfile[] = [];
  const seen = new Set<string>();
  for (const item of [...primary, ...local, ...remote]) {
    const value = merged.get(item.id);
    if (value && !seen.has(item.id)) { ordered.push(value); seen.add(item.id); }
  }
  if (!ordered.length) throw new Error("同步后将没有生辰档案，已保留两端资料");
  return ordered;
}

const PROFILE_FIELDS = new Set([
  "id", "name", "gender", "category", "date", "time", "zone", "longitude", "latitude",
  "cityName", "isDst", "notes", "createdAt", "updatedAt",
]);
function ensureRepresentable(profiles: UserProfile[]): void {
  if (profiles.some((p) => Object.keys(p).some((key) => !PROFILE_FIELDS.has(key) && (p as any)[key] !== undefined))) {
    throw new Error("浏览器档案含数据库无法保存的额外字段，已保留原资料，未自动同步");
  }
}

function rememberFailure(failure: unknown): void {
  lastError = failure instanceof Error ? failure.message : String(failure);
  report({ mode: linked ? "sqlite" : "indexeddb", synced: false, error: lastError });
}

function recordPending(profiles: UserProfile[], savedLocally: boolean): void {
  if (applyingRemote) return;
  try {
    const store = storage();
    if (!linked && !linking && store.getItem(LINK_KEY) !== "1") return;
    const identity = linkedIdentity ?? store.getItem(LAST_ID_KEY);
    const prior = readPending();
    if (prior?.identity && identity && prior.identity !== identity) {
      throw new Error("待同步资料属于另一本机数据库，已保留原记录，未自动切换");
    }
    const base = prior?.base ?? (identity ? readBaseline(identity) : null);
    store.setItem(PENDING_KEY, JSON.stringify({ identity, base, local: profiles } satisfies PendingProfiles));
    if (!savedLocally) throw new Error("浏览器存储不可用，当前资料仅保留在本页面");
    if (linked && linkedIdentity) enqueueSync(linkedIdentity);
  } catch (failure) { rememberFailure(failure); }
}
setProfilePersistenceHook(recordPending);

async function synchronize(identity: string, signal: AbortSignal): Promise<void> {
  const store = storage();
  const previousIdentity = store.getItem(LAST_ID_KEY);
  const pending = readPending();
  if ((previousIdentity && previousIdentity !== identity) || (pending?.identity && pending.identity !== identity)) {
    throw new Error("检测到不同的本机数据库；浏览器原资料仍保留，未自动覆盖或迁移");
  }
  const remote = profilesFrom(await localServiceRequest("/profiles", "GET", undefined, signal));
  const initialCache = getProfilesForSync();
  // Do not seed example profiles into a pre-existing database on a fresh browser.
  const local = profilesFrom(!initialCache.hasStored && !pending && remote.length ? remote : initialCache.profiles);
  const base = pending?.base ?? readBaseline(identity);
  const wasLinked = store.getItem(LINK_KEY) === "1";
  // Old releases did not keep a baseline. A difference might be an offline
  // edit or deletion, so neither side may be assumed to be newer.
  if (!base && wasLinked && !sameProfiles(local, remote)) {
    throw new Error("无法判断旧版浏览器与数据库资料的修改顺序，两份资料已保留，未自动覆盖");
  }
  const merged = mergeProfiles(base ?? [], local, remote);
  ensureRepresentable(merged);
  let saved = remote;
  if (!sameProfiles(merged, remote)) {
    // A separate endpoint makes an older service fail closed (404) instead of
    // ignoring an expected-version field on its legacy PUT handler.
    try {
      saved = profilesFrom(await localServiceRequest("/profiles/compare-and-swap", "POST", {
        expected: remote,
        profiles: merged,
      }, signal));
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 404) {
        throw new Error("本机服务尚不支持安全同步；请重启升级后的服务，浏览器资料仍保留");
      }
      throw failure;
    }
  }
  store.setItem(BASE_PREFIX + identity, JSON.stringify(saved));
  store.setItem(LAST_ID_KEY, identity);
  store.setItem(LINK_KEY, "1");
  const currentCache = getProfilesForSync();
  const now = profilesFrom(currentCache.profiles);
  if (currentCache.hasStored === initialCache.hasStored && sameProfiles(now, initialCache.profiles)) {
    applyingRemote = true;
    try {
      if (!saveStoredProfiles(saved)) {
        saveStoredProfiles(local);
        throw new Error("浏览器资料写入失败，已保留原资料；请恢复存储后重试");
      }
    } finally { applyingRemote = false; }
    store.removeItem(PENDING_KEY);
  } else {
    // A newer edit arrived while the request was in flight; never replace it.
    store.setItem(PENDING_KEY, JSON.stringify({ identity, base: saved, local: now } satisfies PendingProfiles));
  }
}

async function lockedSynchronize(identity: string): Promise<void> {
  // A stalled service must not hold up profile edits in every tab indefinitely.
  await withProfileStorageLock(async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try { await synchronize(identity, controller.signal); }
    finally { clearTimeout(timer); }
  }, true);
}

function enqueueSync(identity: string): void {
  pushQueue = pushQueue.then(async () => {
    if (!linked || linkedIdentity !== identity) return;
    await lockedSynchronize(identity);
    lastError = null;
    report({ mode: "sqlite", synced: true });
    window.dispatchEvent(new CustomEvent("horosa:profiles_changed"));
  }).catch(rememberFailure);
}

/** Keep offline browser edits and reconcile them against the last acknowledged
 * SQLite version. The old endpoint is never used for an unconditional push. */
export function hydrateProfilesFromBackend(): Promise<boolean> {
  if (hydrationWork) return hydrationWork;
  hydrationWork = (async () => {
    linking = true;
    try {
      if (!(await probeLocalStorage())) {
        const store = storage();
        if (store.getItem(LINK_KEY) === "1") {
          lastError = "本机数据库暂不可用；当前修改保存在浏览器，服务恢复后重新加载以安全同步";
          report({ mode: "indexeddb", synced: false, error: lastError });
        }
        return false;
      }
      const identity = getLocalStorageIdentity() ?? "default";
      linkedIdentity = identity;
      await lockedSynchronize(identity);
      linked = true;
      lastError = null;
      report({ mode: "sqlite", linked: true, synced: true });
      if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("horosa:profiles_changed"));
      if (readPending()) enqueueSync(identity);
      return true;
    } catch (failure) {
      linked = false;
      rememberFailure(failure);
      return false;
    } finally { linking = false; }
  })().finally(() => { hydrationWork = null; });
  return hydrationWork;
}

export function isProfileBackendLinked(): boolean { return linked; }
export function getProfileBackendError(): string | null { return lastError; }
export function flushProfilesToBackend(): void {
  if (linked && linkedIdentity) enqueueSync(linkedIdentity);
  else void hydrateProfilesFromBackend();
}

if (typeof window !== "undefined") window.addEventListener("online", flushProfilesToBackend);
